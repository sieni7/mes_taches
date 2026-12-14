"use strict";

/**
 * Post-audit D1 — Lot 1 / BL-05 (BL-05-B1) et scénarios P0.
 *
 * Tous les scénarios exécutent le VRAI app.js via tests/harness/env.js.
 * Chaque scénario expose : précondition / action / attendu / obtenu / statut.
 *
 * BL-05-B1 : une saisie survenue pendant qu'une sauvegarde attend le verrou
 * `taches.store` ne doit JAMAIS être perdue. La sauvegarde doit suivre les
 * révisions du brouillon et ne refermer l'éditeur qu'après persistance de
 * la dernière révision.
 */

const { scenario } = require("./harness/report.js");
const {
  createApp,
  createStorage,
  STORAGE_KEY,
  unhandledRejections,
} = require("./harness/env.js");

// ---------------------------------------------------------------------------
// Utilitaires de préparation
// ---------------------------------------------------------------------------
function makeTask(text, done = false, id) {
  return {
    id: id || `id-${text}`,
    text,
    done,
    createdAt: Date.parse("2026-01-01T00:00:00Z"),
  };
}

async function bootWith(tasks, options = {}) {
  const storage = options.storage || createStorage();
  if (tasks && tasks.length > 0) {
    storage.map.set(STORAGE_KEY, JSON.stringify(tasks));
  }
  const app = createApp({ ...options, storage });
  await app.tick(30);
  return app;
}

async function startEdit(app, text) {
  const item = app.itemByText(text);
  if (!item) throw new Error(`Tâche introuvable dans la liste : ${text}`);
  app.click(item.querySelector(".item__edit"));
  await app.tick(30);
  const editor = app.query(".item__editor");
  if (!editor) throw new Error("L'éditeur ne s'est pas ouvert.");
  return editor;
}

async function typeInEditor(app, value) {
  const editor = app.query(".item__editor");
  if (!editor) throw new Error("Aucun éditeur ouvert.");
  app.setValue(editor, value);
  await app.tick(10);
  return editor;
}

async function pressEnter(app) {
  const editor = app.query(".item__editor");
  if (!editor) throw new Error("Aucun éditeur ouvert.");
  app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
  await app.tick(20);
}

/** Tient le verrou `taches.store` depuis une transaction concurrente. */
async function holdStoreLock(app) {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const held = app.locks.request(app.lockName, async () => {
    await gate;
  });
  await app.tick(20);
  if (!app.locks.held.includes(app.lockName)) {
    throw new Error("Le verrou taches.store n'a pas pu être tenu concurremment.");
  }
  return { release: () => release(), held };
}

function storedWriteTexts(app) {
  return app.storage.state.writes
    .filter((write) => write.key === STORAGE_KEY)
    .map((write) => JSON.parse(write.value).map((task) => task.text));
}

// ---------------------------------------------------------------------------
// P0-A — BL-05-B1 : une saisie pendant l'attente du verrou n'est pas perdue
// ---------------------------------------------------------------------------
scenario(
  "P0-A",
  "BL-05-B1 : saisie pendant l'attente du verrou → la dernière révision est persistée",
  {
    precondition:
      "« Alpha » est en édition ; le verrou taches.store est tenu par une transaction concurrente.",
    action:
      "Enregistrer « Alpha modifié », saisir « Alpha modifié + suite » pendant l'attente, valider une seconde fois, puis libérer le verrou.",
    expected:
      "La valeur finale « Alpha modifié + suite » est persistée ET publiée, et l'éditeur n'est refermé qu'après la persistance de cette dernière révision.",
  },
  async () => {
    const rejectionsBefore = unhandledRejections.length;
    const app = await bootWith([makeTask("Alpha")]);
    const lock = await holdStoreLock(app);

    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha modifié");
    await pressEnter(app); // sauvegarde en attente du verrou
    await typeInEditor(app, "Alpha modifié + suite"); // saisie pendant l'attente
    await pressEnter(app); // seconde validation

    lock.release();
    await lock.held;
    await app.tick(300);

    const stored = app.storageTasks()[0].text;
    const list = app.itemTexts()[0];
    const editor = app.query(".item__editor");
    const sequences = storedWriteTexts(app);
    const newRejections = unhandledRejections.length - rejectionsBefore;
    const actual =
      `stockage="${stored}" ; liste="${list}" ; éditeur ouvert=${Boolean(editor)}` +
      `${editor ? ` valeur="${editor.value}"` : ""} ; écritures=${JSON.stringify(sequences)}` +
      ` ; promesses rejetées=${newRejections} ; erreurs écouteur=${app.errors.length}`;

    const ok =
      stored === "Alpha modifié + suite" &&
      list === "Alpha modifié + suite" &&
      !editor &&
      newRejections === 0 &&
      app.errors.length === 0;

    return {
      ok,
      actual,
      reason: ok
        ? ""
        : "la saisie survenue pendant l'attente du verrou a été perdue (BL-05-B1)",
    };
  }
);

// ---------------------------------------------------------------------------
// P0-B — Deux saisies pendant l'attente : C final, B ne remplace pas C
// ---------------------------------------------------------------------------
scenario(
  "P0-B",
  "Deux saisies pendant l'attente du verrou : la valeur finale est C, B ne remplace jamais C",
  {
    precondition:
      "« Alpha » est en édition ; le verrou taches.store est tenu par une transaction concurrente.",
    action:
      "Enregistrer « Alpha modifié », puis saisir « Alpha modifié B » et « Alpha modifié C » pendant l'attente avant de libérer le verrou.",
    expected:
      "La dernière révision (C) est la valeur persistée et publiée ; l'éditeur est refermé après la persistance de C ; aucune écriture concurrente non sérialisée.",
  },
  async () => {
    const rejectionsBefore = unhandledRejections.length;
    const app = await bootWith([makeTask("Alpha")]);
    const lock = await holdStoreLock(app);

    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha modifié");
    await pressEnter(app);
    await typeInEditor(app, "Alpha modifié B");
    await typeInEditor(app, "Alpha modifié C");
    await pressEnter(app);

    lock.release();
    await lock.held;
    await app.tick(300);

    const sequences = storedWriteTexts(app);
    const stored = app.storageTasks()[0].text;
    const list = app.itemTexts()[0];
    const editor = app.query(".item__editor");
    const newRejections = unhandledRejections.length - rejectionsBefore;
    const actual =
      `stockage="${stored}" ; liste="${list}" ; éditeur ouvert=${Boolean(editor)}` +
      `${editor ? ` valeur="${editor.value}"` : ""} ; écritures=${JSON.stringify(sequences)}` +
      ` ; promesses rejetées=${newRejections}`;

    const ok =
      stored === "Alpha modifié C" &&
      list === "Alpha modifié C" &&
      !editor &&
      sequences.length > 0 &&
      sequences[sequences.length - 1][0] === "Alpha modifié C" &&
      newRejections === 0;

    return {
      ok,
      actual,
      reason: ok ? "" : "la valeur B a remplacé C ou la révision C n'a pas été persistée",
    };
  }
);

// ---------------------------------------------------------------------------
// P0-C — Échec de la dernière écriture : brouillon conservé, bandeau, retry
// ---------------------------------------------------------------------------
scenario(
  "P0-C",
  "Échec de la dernière écriture : éditeur ouvert, brouillon B conservé, bandeau visible, retry possible",
  {
    precondition:
      "« Alpha » est en édition ; le verrou est tenu ; la première écriture (valeur périmée) réussit, la seconde (avec B) échoue sur quota.",
    action:
      "Libérer le verrou, constater l'échec de la dernière écriture, puis relancer manuellement l'enregistrement avec un stockage redevenu disponible.",
    expected:
      "L'éditeur reste ouvert avec « Alpha modifié B », le brouillon n'est pas purgé, le bandeau est visible, aucune annonce de succès n'est émise, et un nouvel essai persiste B puis referme l'éditeur.",
  },
  async () => {
    const rejectionsBefore = unhandledRejections.length;
    const app = await bootWith([makeTask("Alpha")]);
    const lock = await holdStoreLock(app);

    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha modifié");
    await pressEnter(app);
    await typeInEditor(app, "Alpha modifié B");

    // La DERNIÈRE écriture du séquence échoue (quota) : la première réussit.
    const realSetItem = app.storage.setItem;
    let attempts = 0;
    app.storage.setItem = function failingSetItem(key, value) {
      attempts += 1;
      if (attempts === 2) {
        const error = new Error("QuotaExceededError : écriture refusée");
        error.name = "QuotaExceededError";
        error.code = 22;
        throw error;
      }
      return realSetItem.call(this, key, value);
    };

    lock.release();
    await lock.held;
    await app.tick(300);

    const editorAfterFailure = app.query(".item__editor");
    const draftPreserved = Boolean(
      editorAfterFailure && editorAfterFailure.value === "Alpha modifié B"
    );
    const bannerAfter = app.banner();
    const storedAfterFailure = app.storageTasks()[0].text;
    const liveAfter = app.live();
    const noSuccessAnnounce = liveAfter === "" || /impossible|échec/i.test(liveAfter);

    // Nouvel essai possible : le stockage redevient disponible.
    app.storage.setItem = realSetItem;
    if (editorAfterFailure) {
      app.fire(editorAfterFailure, "keydown", {
        key: "Enter",
        bubbles: true,
        cancelable: true,
      });
    }
    await app.tick(300);

    const editorAfterRetry = app.query(".item__editor");
    const storedAfterRetry = app.storageTasks()[0].text;
    const listAfterRetry = app.itemTexts()[0];
    const bannerAfterRetry = app.banner();
    const newRejections = unhandledRejections.length - rejectionsBefore;

    const actual =
      `après échec : éditeur=${editorAfterFailure ? `"${editorAfterFailure.value}"` : "absent"}` +
      ` stockage="${storedAfterFailure}" bandeau=${bannerAfter.visible}` +
      ` message="${bannerAfter.message}" annonce="${liveAfter}" ; écritures tentées=${attempts} ; ` +
      `après retry : éditeur ouvert=${Boolean(editorAfterRetry)} stockage="${storedAfterRetry}"` +
      ` liste="${listAfterRetry}" bandeau=${bannerAfterRetry.visible}` +
      ` ; promesses rejetées=${newRejections}`;

    const ok =
      draftPreserved &&
      storedAfterFailure === "Alpha modifié" &&
      bannerAfter.visible &&
      noSuccessAnnounce &&
      attempts === 2 &&
      !editorAfterRetry &&
      storedAfterRetry === "Alpha modifié B" &&
      listAfterRetry === "Alpha modifié B" &&
      !bannerAfterRetry.visible &&
      newRejections === 0;

    return {
      ok,
      actual,
      reason: ok
        ? ""
        : "l'échec de la dernière écriture n'a pas laissé l'éditeur, le brouillon et le bandeau en état récupérable",
    };
  }
);

// ---------------------------------------------------------------------------
// R1 — Événement rapide : double Entrée
// ---------------------------------------------------------------------------
scenario(
  "R1",
  "Double Entrée rapide : une seule écriture séquentielle",
  {
    precondition: "« Alpha » est en édition avec le texte « Alpha modifié ».",
    action: "Enchaîner deux Enter sans interruption.",
    expected: "Exactement une écriture de taches.v1, texte publié et persisté, éditeur refermé.",
  },
  async () => {
    const rejectionsBefore = unhandledRejections.length;
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha modifié");
    const before = app.writeCount();

    const editor = app.query(".item__editor");
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    await app.tick(300);

    const writes = app.writeCount() - before;
    const stored = app.storageTasks()[0].text;
    const editorAfter = app.query(".item__editor");
    const newRejections = unhandledRejections.length - rejectionsBefore;
    const actual = `écritures=${writes} ; stockage="${stored}" ; éditeur ouvert=${Boolean(editorAfter)} ; promesses rejetées=${newRejections}`;

    const ok =
      writes === 1 &&
      stored === "Alpha modifié" &&
      !editorAfter &&
      newRejections === 0;

    return { ok, actual, reason: ok ? "" : "double Entrée non sérialisée (BL-05)" };
  }
);

// ---------------------------------------------------------------------------
// R2 — Événement rapide : clic « Enregistrer » + Entrée
// ---------------------------------------------------------------------------
scenario(
  "R2",
  "Clic sur Enregistrer puis Entrée : une seule écriture séquentielle",
  {
    precondition: "« Alpha » est en édition avec le texte « Alpha modifié ».",
    action: "Cliquer sur le bouton Enregistrer puis appuyer sur Entrée dans le même tour.",
    expected: "Exactement une écriture de taches.v1, texte publié et persisté, éditeur refermé.",
  },
  async () => {
    const rejectionsBefore = unhandledRejections.length;
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha modifié");
    const before = app.writeCount();

    const editor = app.query(".item__editor");
    const save = editor.parentNode.querySelector(".item__edit-save");
    if (!save) throw new Error("Bouton Enregistrer introuvable.");
    app.click(save);
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    await app.tick(300);

    const writes = app.writeCount() - before;
    const stored = app.storageTasks()[0].text;
    const editorAfter = app.query(".item__editor");
    const newRejections = unhandledRejections.length - rejectionsBefore;
    const actual = `écritures=${writes} ; stockage="${stored}" ; éditeur ouvert=${Boolean(editorAfter)} ; promesses rejetées=${newRejections}`;

    const ok =
      writes === 1 &&
      stored === "Alpha modifié" &&
      !editorAfter &&
      newRejections === 0;

    return { ok, actual, reason: ok ? "" : "clic + clavier non sérialisés (BL-05)" };
  }
);

// ---------------------------------------------------------------------------
// R3 — Événement rapide : Enter puis focusout
// ---------------------------------------------------------------------------
scenario(
  "R3",
  "Enter puis perte de focus : une seule écriture séquentielle",
  {
    precondition: "« Alpha » est en édition avec le texte « Alpha modifié ».",
    action: "Enregistrer avec Enter puis émettre immédiatement un focusout hors de la tâche.",
    expected: "Exactement une écriture de taches.v1, texte publié et persisté, éditeur refermé.",
  },
  async () => {
    const rejectionsBefore = unhandledRejections.length;
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha modifié");
    const before = app.writeCount();

    const editor = app.query(".item__editor");
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    app.fire(editor, "focusout", { bubbles: true, relatedTarget: app.document.body });
    await app.tick(300);

    const writes = app.writeCount() - before;
    const stored = app.storageTasks()[0].text;
    const editorAfter = app.query(".item__editor");
    const newRejections = unhandledRejections.length - rejectionsBefore;
    const actual = `écritures=${writes} ; stockage="${stored}" ; éditeur ouvert=${Boolean(editorAfter)} ; promesses rejetées=${newRejections}`;

    const ok =
      writes === 1 &&
      stored === "Alpha modifié" &&
      !editorAfter &&
      newRejections === 0;

    return { ok, actual, reason: ok ? "" : "Enter + focusout non sérialisés (BL-05)" };
  }
);
