"use strict";

/**
 * D1 — tests complémentaires au harness :
 * intégrité du harness, contrôles statiques, invariant D1-B, concurrence
 * élargie, stockage indisponible, verrou indisponible, messages, propreté
 * d'exécution.
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const vm = require("node:vm");

const {
  createApp,
  createStorage,
  STORAGE_KEY,
  PATHS,
  READ_SOURCES,
  unhandledRejections,
} = require("./harness/env.js");

function makeTask(text, done = false, id) {
  return { id: id || `id-${text}`, text, done, createdAt: Date.parse("2026-01-01T00:00:00Z") };
}

async function boot(options = {}) {
  const app = createApp(options);
  await app.tick(30);
  return app;
}

async function bootWith(tasks, options = {}) {
  const storage = options.storage || createStorage();
  if (tasks && tasks.length > 0) storage.map.set(STORAGE_KEY, JSON.stringify(tasks));
  const app = createApp({ ...options, storage });
  await app.tick(30);
  return app;
}

async function toggle(app, text) {
  const item = app.itemByText(text);
  assert.ok(item, `tâche absente de la liste : ${text}`);
  app.click(item.querySelector(".item__check"));
  await app.tick(80);
}

async function openMenu(app, text) {
  const item = app.itemByText(text);
  assert.ok(item, `tâche absente de la liste : ${text}`);
  app.click(item.querySelector(".item__more"));
  await app.tick(30);
  return item;
}

async function menuAction(app, item, action) {
  const button = item.querySelector(`[data-action="${action}"]`);
  assert.ok(button, `action absente : ${action}`);
  app.click(button);
  await app.tick(80);
}

function sha256(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

// ---------------------------------------------------------------------------
// C1 — marqueur parasite
// ---------------------------------------------------------------------------
test("C1 — app.js ne contient aucun marqueur /*REPLACE_END*/", () => {
  const source = fs.readFileSync(PATHS.app, "utf8");
  assert.ok(
    !source.includes("/*REPLACE_END*/"),
    "le marqueur /*REPLACE_END*/ est encore présent dans app.js"
  );
});

// ---------------------------------------------------------------------------
// C2 — syntaxe
// ---------------------------------------------------------------------------
test("C2 — app.js est syntaxiquement valide (node --check équivalent)", () => {
  const source = fs.readFileSync(PATHS.app, "utf8");
  assert.doesNotThrow(
    () => new vm.Script(source, { filename: "app.js" }),
    "app.js ne doit pas compiler : régression syntaxique"
  );
});

// ---------------------------------------------------------------------------
// C3 — invariant D1-B sur une séquence d'opérations
// ---------------------------------------------------------------------------
test("C3 — invariant D1-B : l'état affiché égale l'état persisté après CHAQUE opération", async () => {
  const app = await bootWith([makeTask("Alpha"), makeTask("Beta")]);

  const snapshot = (label) => {
    const stored = app
      .storageTasks()
      .map((task) => `${task.text}:${task.done}`)
      .sort();
    // Le rendu groupe les tâches (à faire puis terminées) : l'invariant D1-B
    // porte sur le CONTENU identique, pas sur l'ordre d'affichage.
    const shown = app
      .itemElements()
      .map((element) => {
        const text = element.querySelector(".item__text");
        return `${text ? text.textContent : "(sans texte)"}:${element.classList.contains("is-done")}`;
      })
      .sort();
    assert.deepEqual(
      shown,
      stored,
      `${label} : l'état affiché (${JSON.stringify(shown)}) diffère de l'état persisté (${JSON.stringify(stored)})`
    );
    assert.ok(!app.banner().visible, `${label} : un bandeau de stockage est actif`);
    return stored;
  };

  snapshot("démarrage");

  await toggle(app, "Alpha");
  snapshot("bascule de Alpha");

  await app.addTask("Gamma");
  snapshot("ajout de Gamma");

  await app.undo();
  snapshot("annulation de l'ajout");

  await toggle(app, "Beta");
  snapshot("bascule de Beta");

  app.click("#clear-done");
  await app.tick(40);
  app.click("#confirm-yes");
  await app.tick(150);
  snapshot("effacement des terminées");

  assert.equal(app.storageTasks().length, 0, "le stockage doit être vide après effacement");
});

// ---------------------------------------------------------------------------
// C4 — le harness exécute le vrai app.js
// ---------------------------------------------------------------------------
test("C4 — le harness exécute le VRAI app.js (aucune copie, aucune réimplémentation)", async () => {
  const onDisk = fs.readFileSync(PATHS.app, "utf8");

  assert.equal(
    READ_SOURCES.app,
    onDisk,
    "la source exécutée doit être octet à octet le app.js du dépôt"
  );
  assert.equal(sha256(READ_SOURCES.app), sha256(onDisk));

  // Aucune copie d'app.js n'est cachée dans tests/.
  const copies = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === "app.js") copies.push(full);
    }
  };
  walk(path.join(__dirname));
  assert.deepEqual(copies, [], `copies d'app.js détectées : ${copies.join(", ")}`);

  // Le fichier bien réel contient le contrat D1.
  assert.match(onDisk, /^\(\(\) => \{\r?\n\s*"use strict";/);
  assert.match(onDisk, /async function commit\(/);

  // Et l'application s'exécute réellement.
  const app = await boot();
  assert.equal(typeof app.core, "object");
  assert.equal(typeof app.core.moveTask, "function");
  assert.equal(app.document.title, "Mes tâches");
  assert.equal(app.byId("task-form") !== null, true);
});

// ---------------------------------------------------------------------------
// C5 — concurrence élargie : trois transactions simultanées
// ---------------------------------------------------------------------------
test("C5 — trois transactions simultanées sont sérialisées et toutes persistées", async () => {
  const app = await bootWith([makeTask("Alpha"), makeTask("Beta"), makeTask("Gamma")]);
  const before = app.writeCount();

  for (const text of ["Alpha", "Beta", "Gamma"]) {
    const item = app.itemByText(text);
    app.click(item.querySelector(".item__check"));
  }
  await app.tick(300);

  const stored = app.storageTasks();
  const doneInStorage = stored.filter((task) => task.done).length;
  const doneInDom = app.itemElements().filter((element) => element.classList.contains("is-done")).length;

  assert.equal(stored.length, 3, "aucune tâche ne doit être perdue");
  assert.equal(doneInStorage, 3, "les trois basculements doivent être persistés");
  assert.equal(doneInDom, 3, "les trois basculements doivent être publiés en mémoire");
  assert.equal(app.writeCount() - before, 3, "exactement une écriture par transaction");
});

// ---------------------------------------------------------------------------
// C6 — échec de lecture
// ---------------------------------------------------------------------------
test("C6 — échec de lecture : aucune écriture, mémoire inchangée, échec annoncé", async () => {
  const app = await bootWith([makeTask("Alpha")]);
  const writesBefore = app.writeCount();

  app.setFailReads(true);
  await toggle(app, "Alpha");

  const stored = app.storageTasks();
  const banner = app.banner();

  assert.equal(app.writeCount(), writesBefore, "aucune écriture ne doit être tentée");
  assert.equal(stored.length, 1);
  assert.equal(stored[0].done, false, "le stockage ne doit pas changer");
  assert.equal(app.itemTexts().length, 1, "la mémoire ne doit pas changer");
  assert.ok(banner.visible, "le bandeau doit signaler le problème de lecture");
  assert.match(banner.message, /lire|lecture/i);
  assert.ok(
    !/Terminée/.test(app.live()),
    `l'échec ne doit pas être annoncé comme un succès, obtenu : "${app.live()}"`
  );
  assert.match(app.live(), /impossible|échec|indisponible|réussi/i);
});

// ---------------------------------------------------------------------------
// C7 — messages et annonces
// ---------------------------------------------------------------------------
test("C7 — chaque aboutissement produit le message qui lui correspond", async () => {
  const app = await bootWith([makeTask("Alpha")]);

  await app.addTask("Beta");
  assert.match(app.live(), /Tâche ajoutée : Beta/, "annonce d'ajout absente");

  await toggle(app, "Alpha");
  assert.match(app.live(), /Terminée : Alpha/, "annonce de bascule absente");

  const item = await openMenu(app, "Beta");
  await menuAction(app, item, "delete");
  assert.match(app.live(), /Tâche supprimée : Beta/, "annonce de suppression absente");
  assert.ok(app.toast().visible, "le toast doit être affiché");
  assert.match(app.toast().message, /supprimée/, "le toast doit décrire la suppression");

  await app.undo();
  assert.match(app.live(), /Annulé : Suppression/, "annonce d'annulation absente");
  const restored = app.storageTasks();
  assert.equal(restored.length, 2, "l'annulation doit restaurer la tâche supprimée");
  assert.ok(
    restored.some((task) => task.text === "Beta"),
    "la tâche supprimée doit réapparaître dans le stockage"
  );
  assert.equal(app.itemTexts().length, 2, "la tâche supprimée doit réapparaître en liste");
});

// ---------------------------------------------------------------------------
// C8 — verrou indisponible
// ---------------------------------------------------------------------------
test("C8 — verrou indisponible : refus immédiat, aucune écriture, échec annoncé", async () => {
  const app = await bootWith([makeTask("Alpha")]);
  const writesBefore = app.writeCount();

  app.removeLocks();
  await toggle(app, "Alpha");

  const stored = app.storageTasks();
  assert.equal(app.writeCount(), writesBefore, "aucune écriture sans verrou");
  assert.equal(stored[0].done, false, "le stockage ne doit pas changer");
  assert.ok(!/Terminée/.test(app.live()), `pas de faux succès, obtenu : "${app.live()}"`);
  assert.match(app.live(), /impossible|indisponible|échec/i);

  app.restoreLocks();
  await toggle(app, "Alpha");
  assert.equal(app.storageTasks()[0].done, true, "le rétablissement du verrou doit permettre d'écrire");
});

// ---------------------------------------------------------------------------
// C9 — propreté d'exécution
// ---------------------------------------------------------------------------
test("C9 — aucune exception d'écouteur ni rejet de promesse non traité", async () => {
  const app = await bootWith([makeTask("Alpha")]);

  await app.addTask("Beta");
  await toggle(app, "Alpha");
  const item = await openMenu(app, "Beta");
  await menuAction(app, item, "delete");
  await app.undo();
  await app.click("#shortcuts-open");
  await app.tick(60);
  app.click("#shortcuts-close");
  await app.tick(60);
  await app.click("#settings-open");
  await app.tick(60);
  app.click("#settings-close");
  await app.tick(400);

  assert.deepEqual(
    app.errors.map((error) => (error && error.message) || String(error)),
    [],
    "une exception a été lancée dans un écouteur"
  );
  assert.deepEqual(
    unhandledRejections.map((error) => (error && error.message) || String(error)),
    [],
    "une promesse a été rejetée sans gestionnaire"
  );
});
