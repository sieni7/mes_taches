"use strict";

/**
 * Consolidation D1 — BL-03, BL-04, BL-05.
 *
 * Tous les scénarios exécutent le VRAI app.js via tests/harness/env.js.
 * Chaque scénario expose précondition / action / attendu / obtenu / statut.
 */

const { scenario } = require("./harness/report.js");
const {
  createApp,
  createStorage,
  STORAGE_KEY,
  unhandledRejections,
} = require("./harness/env.js");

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

async function toggle(app, text) {
  const item = app.itemByText(text);
  if (!item) throw new Error(`Tâche introuvable : ${text}`);
  app.click(item.querySelector(".item__check"));
  await app.tick(120);
}

async function openMenu(app, text) {
  const item = app.itemByText(text);
  if (!item) throw new Error(`Tâche introuvable : ${text}`);
  app.click(item.querySelector(".item__more"));
  await app.tick(30);
  return item;
}

async function menuAction(app, item, action) {
  const button = item.querySelector(`[data-action="${action}"]`);
  if (!button) throw new Error(`Action absente : ${action}`);
  app.click(button);
  await app.tick(100);
}

async function startEdit(app, text) {
  const item = app.itemByText(text);
  if (!item) throw new Error(`Tâche introuvable : ${text}`);
  app.click(item.querySelector(".item__edit"));
  await app.tick(40);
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

function texts(tasks) {
  return tasks.map((task) => task.text);
}

// ---------------------------------------------------------------------------
// BL-03 — concurrence transactionnelle
// ---------------------------------------------------------------------------

scenario(
  "F01",
  "BL-03 — deux bascules concurrentes de la même tâche ne perdent pas la seconde",
  {
    precondition: "Une tâche « Alpha » à faire.",
    action: "Cliquer deux fois sur la même case sans attendre la fin de la première transaction.",
    expected:
      "Chaque transaction relit l'état sous verrou : deux bascules produisent exactement deux écritures et l'état final est « à faire ».",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();
    const check = app.itemByText("Alpha").querySelector(".item__check");

    app.click(check);
    app.click(check);
    await app.tick(300);

    const stored = app.storageTasks();
    const writes = app.writeCount() - before;
    const doneInDom = app.itemElements()[0].classList.contains("is-done");
    const actual =
      `écritures=${writes} ; stockage.done=${stored[0] ? stored[0].done : "absent"} ; ` +
      `liste is-done=${doneInDom} ; bandeau=${app.banner().visible}`;

    const ok = writes === 2 && stored.length === 1 && stored[0].done === false && !doneInDom;
    return { ok, actual, reason: ok ? "" : "une bascule concurrente a écrasé la précédente" };
  }
);

scenario(
  "F02",
  "BL-03 — deux bascules successives sans concurrence",
  {
    precondition: "Une tâche « Alpha » à faire.",
    action: "Cocher, attendre la fin de la transaction, puis décocher.",
    expected: "L'état final est « à faire », avec deux écritures persistées.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();

    await toggle(app, "Alpha");
    const afterFirst = app.storageTasks()[0].done;
    await toggle(app, "Alpha");
    const afterSecond = app.storageTasks()[0].done;

    const actual = `après 1re=${afterFirst} ; après 2e=${afterSecond} ; écritures=${
      app.writeCount() - before
    }`;
    const ok = afterFirst === true && afterSecond === false && app.writeCount() - before === 2;
    return { ok, actual, reason: ok ? "" : "les bascules successives ne sont pas persistées" };
  }
);

scenario(
  "F03",
  "BL-03 — tâche supprimée par un autre onglet avant la bascule",
  {
    precondition: "« Alpha » est encore affichée mais le stockage a été vidé sans événement local.",
    action: "Cliquer sur la case de « Alpha ».",
    expected:
      "Refus métier : aucune écriture, aucune annonce de réussite, mémoire resynchronisée sur le stockage.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();

    app.externalWrite(STORAGE_KEY, JSON.stringify([]), { dispatch: false });
    app.click(app.itemByText("Alpha").querySelector(".item__check"));
    await app.tick(160);

    const stored = app.storageTasks();
    const writes = app.writeCount() - before;
    const live = app.live();
    const actual =
      `écritures=${writes} ; stockage=${stored.length} ; liste=${app.itemTexts().length} ; ` +
      `annonce="${live}" ; bandeau="${app.banner().message}"`;

    const ok =
      writes === 0 &&
      stored.length === 0 &&
      app.itemTexts().length === 0 &&
      !/Terminée/.test(live) &&
      /n.existe plus/i.test(live);
    return { ok, actual, reason: ok ? "" : "la cible absente a été traitée comme un succès" };
  }
);

scenario(
  "F04",
  "BL-03 — ajout concurrent pendant l'effacement des terminées",
  {
    precondition: "« Alpha » terminée et « Beta » à faire.",
    action:
      "Confirmer l'effacement puis, avant la transaction, ajouter « Gamma » au stockage sans événement local.",
    expected:
      "Seule « Alpha » est effacée ; « Beta » et « Gamma » sont conservées, puis l'annulation restaure « Alpha ».",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha", true), makeTask("Beta")]);
    app.click("#clear-done");
    await app.tick(40);

    app.click("#confirm-yes");
    app.externalWrite(
      STORAGE_KEY,
      JSON.stringify([makeTask("Alpha", true), makeTask("Beta"), makeTask("Gamma")]),
      { dispatch: false }
    );
    await app.tick(240);

    const afterClear = texts(app.storageTasks());
    await app.undo();
    const afterUndo = texts(app.storageTasks());

    const actual =
      `après effacement=${JSON.stringify(afterClear)} ; ` +
      `après annulation=${JSON.stringify(afterUndo)}`;
    const ok =
      JSON.stringify(afterClear) === JSON.stringify(["Beta", "Gamma"]) &&
      JSON.stringify(afterUndo) === JSON.stringify(["Alpha", "Beta", "Gamma"]);
    return { ok, actual, reason: ok ? "" : "ajout concurrent perdu ou annulation incomplète" };
  }
);

scenario(
  "F05",
  "BL-03 — modification concurrente d'une tâche pendant le nettoyage",
  {
    precondition: "« Alpha » terminée et « Beta » à faire.",
    action:
      "Confirmer l'effacement puis, avant la transaction, renommer « Beta » en « Beta externe ».",
    expected:
      "« Alpha » est effacée, « Beta externe » est conservée sans être remplacée par le snapshot mémoire.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha", true), makeTask("Beta")]);
    app.click("#clear-done");
    await app.tick(40);

    app.click("#confirm-yes");
    app.externalWrite(
      STORAGE_KEY,
      JSON.stringify([makeTask("Alpha", true), makeTask("Beta externe")]),
      { dispatch: false }
    );
    await app.tick(240);

    const stored = texts(app.storageTasks());
    const actual = `stockage=${JSON.stringify(stored)} ; liste=${JSON.stringify(app.itemTexts())}`;
    const ok =
      JSON.stringify(stored) === JSON.stringify(["Beta externe"]) &&
      JSON.stringify(app.itemTexts()) === JSON.stringify(["Beta externe"]);
    return { ok, actual, reason: ok ? "" : "une modification concurrente a été écrasée" };
  }
);

scenario(
  "F06",
  "BL-03 — annulation après nettoyage : restauration exacte",
  {
    precondition: "« Alpha » et « Gamma » terminées, « Beta » à faire.",
    action: "Effacer les terminées puis annuler par Ctrl+Z.",
    expected:
      "Les trois tâches reviennent dans l'ordre initial avec leurs états terminée / à faire / terminée.",
  },
  async () => {
    const app = await bootWith([
      makeTask("Alpha", true),
      makeTask("Beta", false),
      makeTask("Gamma", true),
    ]);
    app.click("#clear-done");
    await app.tick(40);
    app.click("#confirm-yes");
    await app.tick(240);

    const afterClear = app.storageTasks().map((task) => `${task.text}:${task.done}`);
    await app.undo();
    const afterUndo = app.storageTasks().map((task) => `${task.text}:${task.done}`);

    const actual =
      `après effacement=${JSON.stringify(afterClear)} ; ` +
      `après annulation=${JSON.stringify(afterUndo)}`;
    const ok =
      JSON.stringify(afterClear) === JSON.stringify(["Beta:false"]) &&
      JSON.stringify(afterUndo) ===
        JSON.stringify(["Alpha:true", "Beta:false", "Gamma:true"]);
    return { ok, actual, reason: ok ? "" : "restauration non exacte après effacement" };
  }
);

// ---------------------------------------------------------------------------
// BL-04 — classification des erreurs
// ---------------------------------------------------------------------------

scenario(
  "F07",
  "BL-04 — quota dépassé : état antérieur conservé, message explicite, export disponible",
  {
    precondition: "« Alpha » à faire ; l'écriture échoue avec un QuotaExceededError.",
    action: "Cocher « Alpha », puis exporter les tâches.",
    expected:
      "Aucune publication, stockage inchangé, bandeau « stockage plein » et export contenant Alpha.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();

    app.setFailWrites(true, "quota");
    await toggle(app, "Alpha");

    const stored = app.storageTasks();
    const banner = app.banner();
    const liveDuringFailure = app.live();
    const writes = app.writeCount() - before;

    app.click("#storage-export");
    await app.tick(30);
    const blobs = Array.from(app.blobRegistry.values());
    const payload = blobs.length ? JSON.parse(await blobs[blobs.length - 1].text()) : null;

    const actual =
      `écritures=${writes} ; stockage.done=${stored[0].done} ; bandeau="${banner.message}" ; ` +
      `annonce="${liveDuringFailure}" ; export=${payload ? texts(payload.tasks).join(",") : "absent"}`;

    const ok =
      writes === 0 &&
      stored.length === 1 &&
      stored[0].done === false &&
      banner.visible &&
      /plein|quota|espace/i.test(banner.message) &&
      !/Terminée/.test(liveDuringFailure) &&
      payload &&
      payload.tasks.length === 1 &&
      payload.tasks[0].text === "Alpha";
    return { ok, actual, reason: ok ? "" : "quota non distingué ou état non préservé" };
  }
);

scenario(
  "F08",
  "BL-04 — stockage indisponible : échec générique, aucun faux succès",
  {
    precondition: "« Alpha » à faire ; l'écriture échoue avec une erreur de sécurité.",
    action: "Cocher « Alpha ».",
    expected:
      "Stockage inchangé, bandeau de sauvegarde générique, aucune annonce de réussite.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();

    app.setFailWrites(true, "unavailable");
    await toggle(app, "Alpha");

    const stored = app.storageTasks();
    const banner = app.banner();
    const live = app.live();
    const actual =
      `écritures=${app.writeCount() - before} ; stockage.done=${stored[0].done} ; ` +
      `bandeau="${banner.message}" ; annonce="${live}"`;

    const ok =
      app.writeCount() - before === 0 &&
      stored[0].done === false &&
      banner.visible &&
      /sauvegarde impossible/i.test(banner.message) &&
      !/plein|quota/i.test(banner.message) &&
      !/Terminée/.test(live);
    return { ok, actual, reason: ok ? "" : "indisponibilité générique mal classée" };
  }
);

scenario(
  "F09",
  "BL-04 — état invalide : JSON corrompu, aucune écriture",
  {
    precondition: "Le stockage contient un JSON invalide, l'interface montre encore « Alpha ».",
    action: "Cocher « Alpha ».",
    expected:
      "Aucune écriture, contenu corrompu intact, bandeau d'état illisible et aucune réussite annoncée.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();
    const corrupt = "{ ceci n'est pas du JSON";

    app.externalWrite(STORAGE_KEY, corrupt, { dispatch: false });
    app.click(app.itemByText("Alpha").querySelector(".item__check"));
    await app.tick(160);

    const raw = app.storage.map.get(STORAGE_KEY);
    const banner = app.banner();
    const live = app.live();
    const actual =
      `écritures=${app.writeCount() - before} ; brut intact=${raw === corrupt} ; ` +
      `bandeau="${banner.message}" ; annonce="${live}"`;

    const ok =
      app.writeCount() - before === 0 &&
      raw === corrupt &&
      banner.visible &&
      /illisible|invalide/i.test(banner.message) &&
      !/Terminée/.test(live);
    return { ok, actual, reason: ok ? "" : "état invalide non distingué ou écrasé" };
  }
);

scenario(
  "F10",
  "BL-04 — refus métier : tâche absente, pas de message de panne de sauvegarde",
  {
    precondition: "« Alpha » est encore affichée mais a été supprimée du stockage sans événement.",
    action: "Cocher « Alpha ».",
    expected:
      "Aucune écriture, refus métier explicite, resynchronisation sur le stockage, pas de faux succès.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();

    app.externalWrite(STORAGE_KEY, JSON.stringify([]), { dispatch: false });
    app.click(app.itemByText("Alpha").querySelector(".item__check"));
    await app.tick(160);

    const banner = app.banner();
    const live = app.live();
    const actual =
      `écritures=${app.writeCount() - before} ; stockage=${app.storageTasks().length} ; ` +
      `liste=${app.itemTexts().length} ; annonce="${live}" ; bandeau="${banner.message}"`;

    const ok =
      app.writeCount() - before === 0 &&
      app.storageTasks().length === 0 &&
      app.itemTexts().length === 0 &&
      /n.existe plus/i.test(live) &&
      !/sauvegarde a échoué/i.test(live) &&
      !/Terminée/.test(live);
    return { ok, actual, reason: ok ? "" : "refus métier présenté comme une panne technique" };
  }
);

scenario(
  "F11",
  "BL-04 — exception du mutateur : aucune écriture, aucun faux motif de verrou",
  {
    precondition: "Trois tâches ; TodoCore.moveTask est remplacé par un mutateur qui lève.",
    action: "Déplacer « Alpha » vers le bas depuis le menu.",
    expected:
      "Aucune écriture, ordre inchangé, avertissement de mutateur, aucun avertissement de verrou.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha"), makeTask("Beta"), makeTask("Gamma")]);
    const before = app.writeCount();
    const orderBefore = texts(app.storageTasks());
    const core = app.context.TodoCore;
    const original = core.moveTask;

    core.moveTask = function explodingMutator() {
      throw new Error("mutateur-explosé");
    };
    try {
      const item = await openMenu(app, "Alpha");
      await menuAction(app, item, "down");
    } finally {
      core.moveTask = original;
    }

    const orderAfter = texts(app.storageTasks());
    const actual =
      `écritures=${app.writeCount() - before} ; ordre=${JSON.stringify(orderAfter)} ; ` +
      `avertissements mutateur=${app.warningsMatching(/mutateur/i).length} ; ` +
      `avertissements verrou=${app.warningsMatching(/verrou/i).length}`;

    const ok =
      app.writeCount() - before === 0 &&
      JSON.stringify(orderBefore) === JSON.stringify(orderAfter) &&
      app.warningsMatching(/mutateur/i).length > 0 &&
      app.warningsMatching(/verrou/i).length === 0 &&
      !/Déplacée/.test(app.live());
    return { ok, actual, reason: ok ? "" : "exception du mutateur mal classée" };
  }
);

scenario(
  "F12",
  "BL-04 — verrou indisponible : refus immédiat sans écriture",
  {
    precondition: "« Alpha » à faire ; l'API Web Locks est retirée.",
    action: "Cocher « Alpha ».",
    expected:
      "Aucune écriture, stockage inchangé, annonce de verrou indisponible, aucun faux succès.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();

    app.removeLocks();
    await toggle(app, "Alpha");
    const stored = app.storageTasks();
    const live = app.live();
    const actual = `écritures=${app.writeCount() - before} ; stockage.done=${stored[0].done} ; annonce="${live}"`;

    app.restoreLocks();
    const ok =
      app.writeCount() - before === 0 &&
      stored[0].done === false &&
      /verrou|impossible/i.test(live) &&
      !/Terminée/.test(live);
    return { ok, actual, reason: ok ? "" : "verrou indisponible mal signalé" };
  }
);

scenario(
  "F13",
  "BL-04 — divergence mémoire/stockage à cardinalité égale",
  {
    precondition:
      "« Alpha » est en mémoire, le stockage contient « Alpha externe » (même nombre de tâches).",
    action: "Cocher la tâche affichée.",
    expected:
      "La divergence est détectée, la donnée du stockage sert de base, bandeau conservé et état final cohérent.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    app.externalWrite(
      STORAGE_KEY,
      JSON.stringify([makeTask("Alpha externe", false, "id-Alpha")]),
      { dispatch: false }
    );

    app.click(app.itemByText("Alpha").querySelector(".item__check"));
    await app.tick(160);

    const stored = app.storageTasks()[0];
    const banner = app.banner();
    const shown = app.itemTexts()[0];
    const actual =
      `stockage="${stored.text}:${stored.done}" ; liste="${shown}" ; ` +
      `bandeau=${banner.visible} ("${banner.message}")`;

    const ok =
      stored.text === "Alpha externe" &&
      stored.done === true &&
      shown === "Alpha externe" &&
      banner.visible;
    return { ok, actual, reason: ok ? "" : "divergence à cardinalité égale non réconciliée" };
  }
);

// ---------------------------------------------------------------------------
// BL-05 — gestion asynchrone
// ---------------------------------------------------------------------------

scenario(
  "F14",
  "BL-05 — deux Entrées sur le même éditeur : une seule écriture",
  {
    precondition: "« Alpha » est ouverte en édition avec « Alpha modifié ».",
    action: "Émettre deux keydown Enter immédiatement.",
    expected:
      "Une seule écriture, texte publié et persisté, éditeur refermé, aucune erreur d'écouteur.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha modifié");
    const before = app.writeCount();
    const rejectionsBefore = unhandledRejections.length;

    const editor = app.query(".item__editor");
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    await app.tick(240);

    const writes = app.writeCount() - before;
    const stored = app.storageTasks()[0].text;
    const shown = app.itemTexts()[0];
    const editorAfter = app.query(".item__editor");
    const newRejections = unhandledRejections.length - rejectionsBefore;
    const actual =
      `écritures=${writes} ; stockage="${stored}" ; liste="${shown}" ; ` +
      `éditeur=${editorAfter ? "ouvert" : "fermé"} ; rejets=${newRejections} ; erreurs=${app.errors.length}`;

    const ok =
      writes === 1 &&
      stored === "Alpha modifié" &&
      shown === "Alpha modifié" &&
      !editorAfter &&
      newRejections === 0 &&
      app.errors.length === 0;
    return { ok, actual, reason: ok ? "" : "double événement non sérialisé ou rejet non traité" };
  }
);

scenario(
  "F15",
  "BL-05 — clic pendant une sauvegarde d'édition",
  {
    precondition: "« Alpha » est en édition avec « Alpha modifié ».",
    action: "Cliquer sur Enregistrer puis déclencher un pointerdown hors de l'éditeur.",
    expected:
      "Les deux chemins partagent la même sauvegarde : une seule écriture, état publié, aucune erreur.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha modifié");
    const before = app.writeCount();

    app.click(".item__edit-save");
    app.fire(app.document.body, "pointerdown", { bubbles: true, cancelable: true });
    await app.tick(240);

    const writes = app.writeCount() - before;
    const stored = app.storageTasks()[0].text;
    const actual = `écritures=${writes} ; stockage="${stored}" ; erreurs=${app.errors.length}`;

    const ok = writes === 1 && stored === "Alpha modifié" && app.errors.length === 0;
    return { ok, actual, reason: ok ? "" : "clic concurrent a produit une double sauvegarde" };
  }
);

scenario(
  "F16",
  "BL-05 — Enter puis perte de focus pendant la sauvegarde",
  {
    precondition: "« Alpha » est en édition avec « Alpha modifié ».",
    action: "Émettre Enter puis focusout immédiatement.",
    expected: "Une seule écriture, état publié, éditeur refermé, aucune erreur.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha modifié");
    const before = app.writeCount();

    const editor = app.query(".item__editor");
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    app.fire(editor, "focusout", { bubbles: true, relatedTarget: app.document.body });
    await app.tick(240);

    const writes = app.writeCount() - before;
    const stored = app.storageTasks()[0].text;
    const actual = `écritures=${writes} ; stockage="${stored}" ; erreurs=${app.errors.length}`;

    const ok = writes === 1 && stored === "Alpha modifié" && app.errors.length === 0;
    return { ok, actual, reason: ok ? "" : "Enter + focusout a doublé la sauvegarde" };
  }
);

scenario(
  "F17",
  "BL-05 — échec de persistance pendant l'édition",
  {
    precondition: "« Alpha » est en édition avec « Alpha non enregistrée » et l'écriture échoue.",
    action: "Valider par Entrée, puis annuler avec Échap.",
    expected:
      "Stockage inchangé, brouillon conservé après l'échec, bandeau visible, aucun faux succès, puis interface restaurée.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha non enregistrée");
    app.setFailWrites(true, "unavailable");
    const before = app.writeCount();

    let editor = app.query(".item__editor");
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    await app.tick(160);

    const storedAfterFailure = app.storageTasks()[0].text;
    const banner = app.banner();
    const liveAfterFailure = app.live();
    editor = app.query(".item__editor");
    const draftPreserved = Boolean(editor && editor.value === "Alpha non enregistrée");
    if (editor) {
      app.fire(editor, "keydown", { key: "Escape", bubbles: true, cancelable: true });
    }
    await app.tick(100);

    const storedAfterCancel = app.storageTasks()[0].text;
    const shownAfterCancel = app.itemTexts()[0];
    const actual =
      `écritures=${app.writeCount() - before} ; stockage après échec="${storedAfterFailure}" ; ` +
      `brouillon=${draftPreserved} ; bandeau=${banner.visible} ; annonce="${liveAfterFailure}" ; ` +
      `après Échap stockage="${storedAfterCancel}" liste="${shownAfterCancel}"`;

    const ok =
      app.writeCount() - before === 0 &&
      storedAfterFailure === "Alpha" &&
      draftPreserved &&
      banner.visible &&
      /sauvegarde impossible/i.test(liveAfterFailure) &&
      !/Alpha non enregistrée/.test(liveAfterFailure) &&
      storedAfterCancel === "Alpha" &&
      shownAfterCancel === "Alpha";
    return { ok, actual, reason: ok ? "" : "échec d'édition non signalé ou brouillon perdu" };
  }
);

scenario(
  "F18",
  "BL-05 — séquence complète : zéro rejet non traité, zéro faux succès",
  {
    precondition: "Une tâche « Alpha » et un stockage fonctionnel.",
    action:
      "Ajouter, éditer, basculer, supprimer, annuler, ouvrir/fermer les réglages.",
    expected:
      "Aucune exception d'écouteur, aucun rejet non traité, état affiché identique au stockage.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const rejectionsBefore = unhandledRejections.length;
    const errorsBefore = app.errors.length;

    await app.addTask("Beta");
    await startEdit(app, "Beta");
    await typeInEditor(app, "Beta modifiée");
    const editor = app.query(".item__editor");
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    await app.tick(160);
    await toggle(app, "Alpha");
    const item = await openMenu(app, "Beta modifiée");
    await menuAction(app, item, "delete");
    await app.undo();
    app.click("#settings-open");
    await app.tick(40);
    app.click("#settings-close");
    await app.tick(240);

    const newRejections = unhandledRejections.slice(rejectionsBefore);
    const newErrors = app.errors.slice(errorsBefore);
    const stored = app
      .storageTasks()
      .map((task) => `${task.text}:${task.done}`)
      .sort();
    const shown = app
      .itemElements()
      .map((element) => {
        const text = element.querySelector(".item__text");
        return `${text ? text.textContent : "(sans texte)"}:${element.classList.contains("is-done")}`;
      })
      .sort();

    const actual =
      `rejets=${newRejections.length} ; erreurs=${newErrors.length} ; ` +
      `stockage=${JSON.stringify(stored)} ; liste=${JSON.stringify(shown)}`;
    const ok =
      newRejections.length === 0 &&
      newErrors.length === 0 &&
      JSON.stringify(stored) === JSON.stringify(shown);
    return { ok, actual, reason: ok ? "" : "rejet non traité, exception d'écouteur ou divergence" };
  }
);
