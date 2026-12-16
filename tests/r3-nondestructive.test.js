"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  createApp,
  createStorage,
  STORAGE_KEY,
} = require("./harness/env.js");

const task = (overrides = {}) => ({
  id: "task-1",
  text: "Alpha",
  done: false,
  createdAt: 1767225600000,
  ...overrides,
});

async function bootRaw(raw) {
  const storage = createStorage();
  storage.map.set(STORAGE_KEY, raw);
  const app = createApp({ storage });
  await app.tick(30);
  return { app, storage };
}

test("la validation du stockage refuse les données qui seraient transformées", () => {
  const Core = require("../core.js");
  const cases = [
    [task({ text: " Alpha " }), "text"],
    [task({ done: 1 }), "done"],
    [task({ createdAt: "1767225600000" }), "createdAt"],
    [{ ...task(), extra: "conservé dans le brut" }, "unknown-field"],
    [task({ id: "" }), "id"],
  ];

  for (const [value, reason] of cases) {
    assert.deepEqual(Core.inspectStoredTasks([value]), { ok: false, reason, index: 0 });
  }

  assert.deepEqual(
    Core.inspectStoredTasks([task(), task({ id: "task-1", text: "Beta" })]),
    { ok: false, reason: "duplicate-id", index: 1 }
  );
});

test("un état suspect est bloqué sans réécriture et le brut reste inchangé", async () => {
  const raw = JSON.stringify([
    task(),
    { ...task({ id: "task-1", text: "Beta" }), source: "inconnu" },
  ]);
  const { app, storage } = await bootRaw(raw);

  assert.equal(storage.map.get(STORAGE_KEY), raw);
  assert.equal(app.writeCount(), 0);
  assert.deepEqual(app.itemTexts(), []);
  assert.equal(app.banner().visible, true);
  assert.match(app.banner().message, /suspectes|aucune modification|brut/i);

  await app.addTask("Gamma");
  assert.equal(storage.map.get(STORAGE_KEY), raw);
  assert.equal(app.writeCount(), 0);
});

test("un doublon d’identifiant reçu par storage ne remplace pas la vue ni le brut", async () => {
  const valid = [task()];
  const { app, storage } = await bootRaw(JSON.stringify(valid));
  const raw = JSON.stringify([task(), task({ id: "task-1", text: "Beta" })]);

  app.externalWrite(STORAGE_KEY, raw);
  await app.tick(30);

  assert.deepEqual(app.itemTexts(), ["Alpha"]);
  assert.equal(storage.map.get(STORAGE_KEY), raw);
  assert.match(app.banner().message, /suspectes|illisibles/i);
});

test("l’export est bloqué lorsque localStorage ne peut pas être lu", async () => {
  const storage = createStorage();
  storage.state.failReads = true;
  const app = createApp({ storage });
  await app.tick(30);
  const blobsBefore = app.blobRegistry.size;

  app.click("#storage-export");
  await app.tick(30);

  const message = "Export impossible : le stockage n'est pas lisible.";
  assert.equal(app.blobRegistry.size, blobsBefore, "aucun fichier ne doit être créé");
  assert.equal(app.banner().message, message, "le bandeau doit expliquer le blocage");
  assert.equal(app.live(), message, "l’échec doit être annoncé, jamais un succès");
});

test("l’export proposé sur un état suspect contient le brut exact", async () => {
  const raw = JSON.stringify([{ ...task(), extra: { untouched: true } }]);
  const { app } = await bootRaw(raw);

  app.click("#storage-export");
  const blobs = [...app.blobRegistry.values()];
  assert.equal(blobs.length, 1);
  assert.equal(await blobs[0].text(), raw);
});

test("#settings-export n’annonce pas de succès si le stockage est illisible", async () => {
  const storage = createStorage();
  storage.state.failReads = true;
  const app = createApp({ storage });
  await app.tick(30);

  let blobCreations = 0;
  app.context.Blob = class CountedBlob {
    constructor() {
      blobCreations += 1;
    }
  };
  let downloadClicks = 0;
  const createElement = app.document.createElement.bind(app.document);
  app.document.createElement = (tagName) => {
    const element = createElement(tagName);
    if (String(tagName).toLowerCase() === "a") {
      const click = element.click.bind(element);
      element.click = (...args) => {
        downloadClicks += 1;
        return click(...args);
      };
    }
    return element;
  };
  const blobUrlsBefore = app.blobRegistry.size;

  app.click("#settings-open");
  app.click("#settings-export");
  await app.tick(30);

  const message = "Export impossible : le stockage n'est pas lisible.";
  assert.equal(blobCreations, 0, "aucun Blob ne doit être créé");
  assert.equal(downloadClicks, 0, "aucun téléchargement ne doit être déclenché");
  assert.equal(app.blobRegistry.size, blobUrlsBefore, "aucune URL de fichier ne doit être créée");
  assert.equal(app.byId("settings-status").textContent, message);
  assert.equal(app.banner().message, message);
  assert.equal(app.live(), message, "le message d’échec doit être annoncé");
  assert.doesNotMatch(app.byId("settings-status").textContent, /Export des tâches téléchargé\./);
});
