"use strict";

/**
 * D1 — 20 scénarios d'exécution (S01…S20) exécutant le VRAI app.js dans le
 * harness VM (`tests/harness/`).
 *
 * Chaque scénario expose : précondition / action / attendu / obtenu / statut.
 * Un scénario qui lève une exception est compté FAIL (jamais PASS).
 */

const { scenario } = require("./harness/report.js");
const { createApp, createStorage, STORAGE_KEY } = require("./harness/env.js");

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

function arraysEqual(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

async function boot(options = {}) {
  const app = createApp(options);
  await app.tick(30);
  return app;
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
  if (!item) throw new Error(`Tâche introuvable dans la liste : ${text}`);
  app.click(item.querySelector(".item__check"));
  await app.tick(80);
}

async function openMenu(app, text) {
  const item = app.itemByText(text);
  if (!item) throw new Error(`Tâche introuvable dans la liste : ${text}`);
  app.click(item.querySelector(".item__more"));
  await app.tick(30);
  return item;
}

async function menuAction(app, item, action) {
  const button = item.querySelector(`[data-action="${action}"]`);
  if (!button) throw new Error(`Action absente du menu : ${action}`);
  app.click(button);
  await app.tick(80);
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

// ---------------------------------------------------------------------------
// S01 — Contrat D1 : publication mémoire + persistance (B-01)
// ---------------------------------------------------------------------------
scenario(
  "S01",
  "Ajout réussi : la mutation est publiée en mémoire ET persistée",
  {
    precondition: "Application démarrée sur un stockage vide, aucun bandeau actif.",
    action: "Saisir « Acheter du lait » puis soumettre le formulaire.",
    expected:
      "ok === true ⇒ persisted === true : la tâche figure dans localStorage, dans la liste rendue, le bandeau reste masqué et l'ajout est annoncé.",
  },
  async () => {
    const app = await boot();
    await app.addTask("Acheter du lait");

    const stored = app.storageTasks();
    const texts = app.itemTexts();
    const banner = app.banner();
    const actual =
      `stockage=${JSON.stringify(stored.map((task) => task.text))} ; ` +
      `liste=${JSON.stringify(texts)} ; bandeau=${banner.visible} ; annonce="${app.live()}"`;

    const ok =
      stored.length === 1 &&
      stored[0].text === "Acheter du lait" &&
      texts.length === 1 &&
      texts[0] === "Acheter du lait" &&
      !banner.visible &&
      /Tâche ajoutée/.test(app.live());

    return { ok, actual, reason: ok ? "" : "la publication mémoire ou la persistance n'est pas cohérente" };
  }
);

// ---------------------------------------------------------------------------
// S02 — Échec d'écriture sur ajout : aucun faux succès (B-01/B-02/B-03)
// ---------------------------------------------------------------------------
scenario(
  "S02",
  "Ajout avec écriture en échec : aucun faux succès",
  {
    precondition: "Application démarrée, stockage fonctionnel puis rendu en échec d'écriture.",
    action: "Soumettre « Tâche fantôme » alors que localStorage.setItem lève une exception.",
    expected:
      "Rien n'est publié ni persisté, le bandeau d'échec est visible, la saisie est conservée et aucune annonce de succès n'est émise.",
  },
  async () => {
    const app = await boot();
    app.setFailWrites(true);
    await app.addTask("Tâche fantôme");

    const stored = app.storageTasks();
    const texts = app.itemTexts();
    const banner = app.banner();
    const inputValue = app.byId("task-input").value;
    const actual =
      `stockage=${JSON.stringify(stored.map((task) => task.text))} ; ` +
      `liste=${JSON.stringify(texts)} ; bandeau=${banner.visible} ; ` +
      `saisie="${inputValue}" ; annonce="${app.live()}"`;

    const ok =
      stored.length === 0 &&
      texts.length === 0 &&
      banner.visible &&
      inputValue === "Tâche fantôme" &&
      !/Tâche ajoutée/.test(app.live());

    return { ok, actual, reason: ok ? "" : "faux succès ou bandeau absent après échec d'écriture" };
  }
);

// ---------------------------------------------------------------------------
// S03 — Bandeau conservé sur échec (B-02)
// ---------------------------------------------------------------------------
scenario(
  "S03",
  "Le bandeau de stockage n'est pas effacé par un échec d'écriture",
  {
    precondition:
      "Une erreur de lecture du stockage a été signalée : le bandeau est visible.",
    action:
      "Rétablir la lecture, faire échouer une écriture (bascule de tâche), puis rétablir l'écriture et réessayer.",
    expected:
      "Le bandeau reste visible après l'échec d'écriture et ne disparaît qu'après une écriture réussie.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);

    app.setFailReads(true);
    await toggle(app, "Alpha");
    const afterRead = app.banner();

    app.setFailReads(false);
    app.setFailWrites(true);
    await toggle(app, "Alpha");
    const afterWrite = app.banner();

    app.setFailWrites(false);
    await toggle(app, "Alpha");
    const afterSuccess = app.banner();

    const actual =
      `bandeau après échec de lecture=${afterRead.visible} ; ` +
      `après échec d'écriture=${afterWrite.visible} ; ` +
      `après écriture réussie=${afterSuccess.visible}`;

    const ok = afterRead.visible && afterWrite.visible && !afterSuccess.visible;
    return { ok, actual, reason: ok ? "" : "le bandeau a été effacé par un échec" };
  }
);

// ---------------------------------------------------------------------------
// S04 — Bascule en échec : pas de faux succès ni d'historique fantôme (B-03)
// ---------------------------------------------------------------------------
scenario(
  "S04",
  "Bascule en échec : ni changement d'état, ni annonce « Terminée », ni entrée d'historique",
  {
    precondition: "Une tâche « Alpha » a été ajoutée avec succès (historique : un ajout).",
    action:
      "Faire échouer l'écriture puis cocher la tâche ; rétablir l'écriture puis annuler (Ctrl+Z).",
    expected:
      "La tâche reste à faire en mémoire et en stockage, aucune annonce « Terminée », et Ctrl+Z annule le dernier VRAI ajout (« Annulé : Ajout ») et non un basculement inexistant.",
  },
  async () => {
    const app = await boot();
    await app.addTask("Alpha");

    app.setFailWrites(true);
    await toggle(app, "Alpha");
    const banner = app.banner();
    const liveAfterFailure = app.live();
    const storedAfterFailure = app.storageTasks();
    const listAfterFailure = app.itemTexts();

    app.setFailWrites(false);
    await app.undo();
    const liveAfterUndo = app.live();
    const storedAfterUndo = app.storageTasks();

    const actual =
      `bandeau=${banner.visible} ; stockage=${JSON.stringify(storedAfterFailure)} ; ` +
      `liste=${JSON.stringify(listAfterFailure)} ; annonce échec="${liveAfterFailure}" ; ` +
      `annonce annulation="${liveAfterUndo}" ; stockage après Ctrl+Z=${JSON.stringify(
        storedAfterUndo.map((task) => task.text)
      )}`;

    const ok =
      banner.visible &&
      storedAfterFailure.length === 1 &&
      storedAfterFailure[0].done === false &&
      listAfterFailure.length === 1 &&
      !/Terminée/.test(liveAfterFailure) &&
      /Annulé : Ajout/.test(liveAfterUndo) &&
      storedAfterUndo.length === 0;

    return { ok, actual, reason: ok ? "" : "faux succès ou entrée d'historique fantôme" };
  }
);

// ---------------------------------------------------------------------------
// S05 — Effacement des terminées en échec (B-03)
// ---------------------------------------------------------------------------
scenario(
  "S05",
  "Effacement des terminées en échec : rien n'est effacé ni annoncé",
  {
    precondition: "Deux tâches « Alpha » (terminée) et « Beta » (à faire).",
    action:
      "Faire échouer l'écriture, ouvrir la confirmation et confirmer « Effacer ».",
    expected:
      "Les deux tâches subsistent en stockage et en liste, aucun toast ni annonce d'effacement, bandeau d'échec visible.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha", true), makeTask("Beta")]);

    app.setFailWrites(true);
    app.click("#clear-done");
    await app.tick(40);
    app.click("#confirm-yes");
    await app.tick(120);

    const stored = app.storageTasks();
    const texts = app.itemTexts();
    const toast = app.toast();
    const banner = app.banner();
    const actual =
      `stockage=${JSON.stringify(stored.map((task) => task.text))} ; ` +
      `liste=${JSON.stringify(texts)} ; toast="${toast.message}" ; ` +
      `annonce="${app.live()}" ; bandeau=${banner.visible}`;

    const ok =
      stored.length === 2 &&
      texts.length === 2 &&
      !/effacée/i.test(toast.message) &&
      !/effacée/i.test(app.live()) &&
      banner.visible;

    return { ok, actual, reason: ok ? "" : "effacement annoncé ou effectué malgré l'échec" };
  }
);

// ---------------------------------------------------------------------------
// S06 — Déplacement en échec (B-03)
// ---------------------------------------------------------------------------
scenario(
  "S06",
  "Déplacement en échec : l'ordre est inchangé et rien n'est annoncé comme déplacé",
  {
    precondition: "Trois tâches « Alpha », « Beta », « Gamma » dans cet ordre.",
    action:
      "Faire échouer l'écriture, ouvrir le menu d'actions de « Alpha » et cliquer sur « Descendre ».",
    expected:
      "L'ordre Alpha, Beta, Gamma est conservé, aucune annonce « Déplacée », bandeau d'échec visible.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha"), makeTask("Beta"), makeTask("Gamma")]);
    const before = app.storageTasks().map((task) => task.text);

    app.setFailWrites(true);
    const item = await openMenu(app, "Alpha");
    await menuAction(app, item, "down");

    const after = app.storageTasks().map((task) => task.text);
    const banner = app.banner();
    const actual =
      `ordre avant=${JSON.stringify(before)} ; ordre après=${JSON.stringify(after)} ; ` +
      `annonce="${app.live()}" ; bandeau=${banner.visible}`;

    const ok = arraysEqual(before, after) && !/Déplacée/.test(app.live()) && banner.visible;
    return { ok, actual, reason: ok ? "" : "déplacement annoncé ou appliqué malgré l'échec" };
  }
);

// ---------------------------------------------------------------------------
// S07 — Doublons validés hors verrou (B-05)
// ---------------------------------------------------------------------------
scenario(
  "S07",
  "Ajout concurrent : le doublon est détecté sous verrou, pas seulement en mémoire",
  {
    precondition:
      "« Alpha » est en édition ; un autre onglet ajoute « Appeler » au stockage (événement storage) — la mémoire locale ignore encore « Appeler ».",
    action: "Soumettre une nouvelle tâche « Appeler » depuis ce onglet.",
    expected:
      "Un seul exemplaire de « Appeler » en stockage et en liste, et le formulaire signale le doublon.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");

    const external = [
      makeTask("Appeler", false, "id-ext-appeler"),
      ...app.storageTasks(),
    ];
    app.externalWrite(STORAGE_KEY, JSON.stringify(external));

    await app.addTask("Appeler");

    const stored = app.storageTasks().filter((task) => task.text === "Appeler");
    const formError = app.formError();

    // Refermer l'édition : le rafraîchissement différé (event storage) est
    // alors appliqué, la liste reflète l'état du stockage.
    const editor = app.query(".item__editor");
    if (editor) {
      const cancel = editor.parentNode.querySelector(".item__edit-cancel");
      if (cancel) app.click(cancel);
      await app.tick(60);
    }
    const shown = app.itemTexts().filter((text) => text === "Appeler");

    const actual =
      `stockage "Appeler"=${stored.length} ; liste "Appeler"=${shown.length} ; ` +
      `erreur formulaire=${formError.visible} ("${formError.message}")`;

    const ok = stored.length === 1 && shown.length === 1 && formError.visible;
    return { ok, actual, reason: ok ? "" : "doublon persisté hors verrou" };
  }
);

// ---------------------------------------------------------------------------
// S08 — Édition persistée puis annulable (B-06)
// ---------------------------------------------------------------------------
scenario(
  "S08",
  "Une édition réussie est persistée et annulable par Ctrl+Z",
  {
    precondition: "Une tâche « Alpha » existe.",
    action: "Modifier « Alpha » en « Alpha modifiée », enregistrer (Enter), puis Ctrl+Z.",
    expected:
      "Le texte est publié et persisté, puis Ctrl+Z restaure « Alpha » en mémoire et en stockage.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha modifiée");
    const editor = app.query(".item__editor");
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    await app.tick(100);

    const storedAfter = app.storageTasks()[0].text;
    const listAfter = app.itemTexts()[0];

    await app.undo();
    const storedUndo = app.storageTasks()[0] ? app.storageTasks()[0].text : "(vide)";
    const listUndo = app.itemTexts()[0] || "(vide)";

    const actual =
      `stockage="${storedAfter}" ; liste="${listAfter}" ; ` +
      `après Ctrl+Z stockage="${storedUndo}" liste="${listUndo}"`;

    const ok =
      storedAfter === "Alpha modifiée" &&
      listAfter === "Alpha modifiée" &&
      storedUndo === "Alpha" &&
      listUndo === "Alpha";

    return { ok, actual, reason: ok ? "" : "édition non publiée ou non annulable (B-06)" };
  }
);

// ---------------------------------------------------------------------------
// S09 — Divergence mémoire/stockage (B-07)
// ---------------------------------------------------------------------------
scenario(
  "S09",
  "Divergence mémoire/stockage : bandeau conservé, mémoire resynchronisée, annonce du reprise",
  {
    precondition:
      "« Alpha » est en édition ; un autre onglet ajoute « Beta » au stockage (événement storage) pendant l'édition.",
    action: "Enregistrer l'édition (« Alpha » → « Alpha modifiée »), puis effectuer une nouvelle transaction.",
    expected:
      "Le bandeau de divergence reste visible après la transaction, la liste affiche « Alpha modifiée » ET « Beta », la resynchronisation est annoncée, et la transaction suivante délie le bandeau.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");

    const external = [makeTask("Beta", false, "id-ext-beta"), ...app.storageTasks()];
    app.externalWrite(STORAGE_KEY, JSON.stringify(external));

    await typeInEditor(app, "Alpha modifiée");
    const editor = app.query(".item__editor");
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    await app.tick(100);

    const bannerAfter = app.banner();
    const textsAfter = app.itemTexts();
    const storedAfter = app.storageTasks().map((task) => task.text);
    const liveAfter = app.live();

    await app.addTask("Gamma");
    const bannerLater = app.banner();

    const actual =
      `bandeau après transaction=${bannerAfter.visible} ("${bannerAfter.message}") ; ` +
      `liste=${JSON.stringify(textsAfter)} ; stockage=${JSON.stringify(storedAfter)} ; ` +
      `annonce="${liveAfter}" ; bandeau après transaction suivante=${bannerLater.visible}`;

    const ok =
      bannerAfter.visible &&
      textsAfter.includes("Alpha modifiée") &&
      textsAfter.includes("Beta") &&
      storedAfter.includes("Alpha modifiée") &&
      storedAfter.includes("Beta") &&
      /divergence|repris|stockage/i.test(liveAfter) &&
      !bannerLater.visible;

    return { ok, actual, reason: ok ? "" : "bandeau effacé au succès ou mémoire non publiée (B-07)" };
  }
);

// ---------------------------------------------------------------------------
// S10 — Motif d'échec : exception du mutateur (B-08)
// ---------------------------------------------------------------------------
scenario(
  "S10",
  "Exception du mutateur : l'échec n'est pas requalifié en « verrou indisponible »",
  {
    precondition:
      "Trois tâches ; le double de test remplace TodoCore.moveTask par un mutateur qui lève une exception.",
    action: "Ouvrir le menu d'actions de « Alpha » (1re position) et cliquer sur « Descendre ».",
    expected:
      "Aucun avertissement n'attribue l'échec au verrou, aucun déplacement n'est annoncé réussi, l'ordre est inchangé.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha"), makeTask("Beta"), makeTask("Gamma")]);
    const before = app.storageTasks().map((task) => task.text);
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

    const lockWarnings = app.warningsMatching(/verrou/i);
    const after = app.storageTasks().map((task) => task.text);
    const actual =
      `avertissements "verrou"=${lockWarnings.length}` +
      `${lockWarnings.length ? ` (${lockWarnings.map((w) => w.message).join(" | ")})` : ""} ; ` +
      `annonce="${app.live()}" ; ordre=${JSON.stringify(after)}`;

    const ok = lockWarnings.length === 0 && !/Déplacée/.test(app.live()) && arraysEqual(before, after);
    return { ok, actual, reason: ok ? "" : "échec requalifié en lock-unavailable (B-08)" };
  }
);

// ---------------------------------------------------------------------------
// S11 — Clic hors de la tâche pendant l'édition (B-04)
// ---------------------------------------------------------------------------
scenario(
  "S11",
  "Pointerdown hors de la tâche : sauvegarde publiée, et échec signalé sans perte de saisie",
  {
    precondition: "« Alpha » est en édition avec le texte « Alpha modifié ».",
    action:
      "Phase 1 : un pointerdown survient hors de la tâche (écriture OK). Phase 2 : même action avec écriture en échec.",
    expected:
      "Phase 1 : le texte est publié et rendu. Phase 2 : bandeau d'échec visible, l'éditeur conserve la saisie, le stockage n'est pas modifié.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);

    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha modifié");
    app.fire(app.document.body, "pointerdown", { bubbles: true, cancelable: true });
    await app.tick(100);
    const storedPhase1 = app.storageTasks()[0].text;
    const listPhase1 = app.itemTexts()[0];

    await startEdit(app, "Alpha modifié");
    await typeInEditor(app, "Alpha modifié 2");
    app.setFailWrites(true);
    app.fire(app.document.body, "pointerdown", { bubbles: true, cancelable: true });
    await app.tick(100);
    const bannerPhase2 = app.banner();
    const editorPhase2 = app.query(".item__editor");
    const storedPhase2 = app.storageTasks()[0].text;

    const actual =
      `phase1 stockage="${storedPhase1}" liste="${listPhase1}" ; ` +
      `phase2 bandeau=${bannerPhase2.visible} éditeur=${editorPhase2 ? `"${editorPhase2.value}"` : "absent"} ` +
      `stockage="${storedPhase2}"`;

    const ok =
      storedPhase1 === "Alpha modifié" &&
      listPhase1 === "Alpha modifié" &&
      bannerPhase2.visible &&
      Boolean(editorPhase2) &&
      editorPhase2.value === "Alpha modifié 2" &&
      storedPhase2 === "Alpha modifié";

    return { ok, actual, reason: ok ? "" : "sauvegarde non publiée ou échec non signalé (B-04)" };
  }
);

// ---------------------------------------------------------------------------
// S12 — Perte de focus (focusout) : sauvegarde asynchrone (SYN-2 / B-04)
// ---------------------------------------------------------------------------
scenario(
  "S12",
  "Perte de focus de l'éditeur : la sauvegarde asynchrone publie et persiste",
  {
    precondition: "« Alpha » est en édition avec le texte « Alpha modifié ».",
    action: "Émettre un focusout sur l'éditeur (le focus sort de la tâche).",
    expected:
      "Le fichier se charge sans erreur de syntaxe, le texte est persisté, publié et l'éditeur est refermé.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha modifié");
    const editor = app.query(".item__editor");
    app.fire(editor, "focusout", { bubbles: true, relatedTarget: app.document.body });
    await app.tick(120);

    const stored = app.storageTasks()[0].text;
    const list = app.itemTexts()[0];
    const editorAfter = app.query(".item__editor");
    const actual =
      `stockage="${stored}" ; liste="${list}" ; éditeur ouvert=${Boolean(editorAfter)} ; ` +
      `erreurs écouteur=${app.errors.length}`;

    const ok = stored === "Alpha modifié" && list === "Alpha modifié" && !editorAfter && app.errors.length === 0;
    return { ok, actual, reason: ok ? "" : "sauvegarde focusout non appliquée (SYN-2/B-04)" };
  }
);

// ---------------------------------------------------------------------------
// S13 — Double sauvegarde (Enter puis focusout)
// ---------------------------------------------------------------------------
scenario(
  "S13",
  "Enter puis focusout : une seule écriture, un seul état publié",
  {
    precondition: "« Alpha » est en édition avec le texte « Alpha modifié ».",
    action: "Enregistrer avec Enter puis émettre immédiatement un focusout.",
    expected: "Exactement une écriture de taches.v1, texte publié et persisté une seule fois.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");
    await typeInEditor(app, "Alpha modifié");
    const before = app.writeCount();

    const editor = app.query(".item__editor");
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    app.fire(editor, "focusout", { bubbles: true, relatedTarget: app.document.body });
    await app.tick(150);

    const writes = app.writeCount() - before;
    const stored = app.storageTasks()[0].text;
    const list = app.itemTexts()[0];
    const actual = `écritures=${writes} ; stockage="${stored}" ; liste="${list}"`;

    const ok = writes === 1 && stored === "Alpha modifié" && list === "Alpha modifié";
    return { ok, actual, reason: ok ? "" : "double écriture ou publication absente" };
  }
);

// ---------------------------------------------------------------------------
// S14 — Concurrence : deux transactions simultanées
// ---------------------------------------------------------------------------
scenario(
  "S14",
  "Deux transactions simultanées : le verrou les sérialise et les deux persistent",
  {
    precondition: "Deux tâches « Alpha » et « Beta », toutes deux à faire.",
    action: "Cliquer sur les deux cases de coche sans attendre la fin de la première transaction.",
    expected:
      "Les deux basculements sont persistés et publiés : 2 tâches terminées en stockage et 2 éléments « is-done » en liste.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha"), makeTask("Beta")]);

    const first = app.itemByText("Alpha");
    const second = app.itemByText("Beta");
    app.click(first.querySelector(".item__check"));
    app.click(second.querySelector(".item__check"));
    await app.tick(200);

    const stored = app.storageTasks();
    const doneInStorage = stored.filter((task) => task.done).length;
    const doneInDom = app.itemElements().filter((element) => element.classList.contains("is-done")).length;
    const actual =
      `stockage terminées=${doneInStorage}/${stored.length} ; ` +
      `liste is-done=${doneInDom}/${app.itemElements().length} ; annonce="${app.live()}"`;

    const ok = stored.length === 2 && doneInStorage === 2 && doneInDom === 2;
    return { ok, actual, reason: ok ? "" : "transaction perdue ou mémoire non publiée" };
  }
);

// ---------------------------------------------------------------------------
// S15 — Erreur de rendu pendant la transaction (B-08)
// ---------------------------------------------------------------------------
scenario(
  "S15",
  "Exception de rendu en transaction : pas de faux « verrou indisponible »",
  {
    precondition:
      "Une tâche « Alpha » existe ; le double de test remplace TodoCore.visibleTasks par une fonction qui lève une exception.",
    action: "Cliquer sur la case de coche de « Alpha ».",
    expected:
      "L'écriture reste faite (ok ⇒ persisted), et aucun avertissement n'attribue l'échec au verrou.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const core = app.context.TodoCore;
    const original = core.visibleTasks;

    core.visibleTasks = function explodingRender() {
      throw new Error("rendu-explosé");
    };
    try {
      app.click(app.query('.item[data-id="id-Alpha"] .item__check'));
      await app.tick(120);
    } finally {
      core.visibleTasks = original;
    }

    const lockWarnings = app.warningsMatching(/verrou/i);
    const stored = app.storageTasks();
    const actual =
      `avertissements "verrou"=${lockWarnings.length}` +
      `${lockWarnings.length ? ` (${lockWarnings.map((w) => w.message).join(" | ")})` : ""} ; ` +
      `stockage=${JSON.stringify(stored.map((task) => ({ text: task.text, done: task.done })))}`;

    const ok = lockWarnings.length === 0 && stored.length === 1 && stored[0].done === true;
    return { ok, actual, reason: ok ? "" : "rendu requalifié en lock-unavailable (B-08)" };
  }
);

// ---------------------------------------------------------------------------
// S16 — Récupération après échec (#storage-retry)
// ---------------------------------------------------------------------------
scenario(
  "S16",
  "Resynchronisation : le bandeau apparaît à l'échec et disparaît après « Resynchroniser »",
  {
    precondition: "Une tâche « Alpha » existe ; l'écriture échoue.",
    action: "Bascule en échec, puis rétablir l'écriture et cliquer sur « Resynchroniser ».",
    expected:
      "Bandeau visible pendant l'échec, masqué après la resynchronisation, et « Resynchronisation réussie. » annoncée.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);

    app.setFailWrites(true);
    await toggle(app, "Alpha");
    const during = app.banner();

    app.setFailWrites(false);
    app.click("#storage-retry");
    await app.tick(150);
    const after = app.banner();
    const live = app.live();

    const actual =
      `pendant l'échec bandeau=${during.visible} ("${during.message}") ; ` +
      `après Resynchroniser bandeau=${after.visible} ; annonce="${live}"`;

    const ok = during.visible && !after.visible && /Resynchronisation réussie/.test(live);
    return { ok, actual, reason: ok ? "" : "bandeau absent à l'échec ou resynchronisation non annoncée" };
  }
);

// ---------------------------------------------------------------------------
// S17 — Messages : une suppression échouée n'affirme pas sa réussite
// ---------------------------------------------------------------------------
scenario(
  "S17",
  "Suppression en échec : aucun toast ni annonce de suppression réussie",
  {
    precondition: "Une tâche « Alpha » existe ; l'écriture échoue.",
    action: "Ouvrir le menu d'actions de « Alpha » et cliquer sur « Supprimer ».",
    expected:
      "La tâche subsiste, aucun toast « supprimée », aucune annonce « Tâche supprimée », bandeau d'échec visible.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    app.setFailWrites(true);

    const item = await openMenu(app, "Alpha");
    await menuAction(app, item, "delete");

    const stored = app.storageTasks();
    const texts = app.itemTexts();
    const toast = app.toast();
    const banner = app.banner();
    const actual =
      `stockage=${JSON.stringify(stored.map((task) => task.text))} ; liste=${JSON.stringify(texts)} ; ` +
      `toast="${toast.message}" ; annonce="${app.live()}" ; bandeau=${banner.visible}`;

    const ok =
      stored.length === 1 &&
      texts.length === 1 &&
      !/supprimée/i.test(toast.message) &&
      !/Tâche supprimée/.test(app.live()) &&
      banner.visible;

    return { ok, actual, reason: ok ? "" : "suppression annoncée malgré l'échec" };
  }
);

// ---------------------------------------------------------------------------
// S18 — Rechargement : l'état persisté est relu à l'identique
// ---------------------------------------------------------------------------
scenario(
  "S18",
  "Rechargement : la liste affichée après rechargement est identique à l'état persisté",
  {
    precondition: "Application vide, deux tâches ajoutées : « Alpha » puis « Beta ».",
    action: "Comparer la liste de l'instance courante, le contenu de localStorage et la liste d'une nouvelle instance.",
    expected:
      "Les trois vues sont identiques et ordonnées : la mémoire publiée après écriture égale le stockage.",
  },
  async () => {
    const app1 = await boot();
    await app1.addTask("Alpha");
    await app1.addTask("Beta");

    const stored = app1.storageTasks().map((task) => task.text);
    const list1 = app1.itemTexts();

    const app2 = await boot({ storage: app1.storage });
    const list2 = app2.itemTexts();

    const actual =
      `instance1=${JSON.stringify(list1)} ; stockage=${JSON.stringify(stored)} ; ` +
      `instance2=${JSON.stringify(list2)}`;

    const ok =
      stored.length === 2 &&
      arraysEqual(list1, stored) &&
      arraysEqual(list2, stored) &&
      arraysEqual(list1, list2);

    return { ok, actual, reason: ok ? "" : "mémoire publiée ≠ stockage (B-01)" };
  }
);

// ---------------------------------------------------------------------------
// S19 — La réconciliation compare le contenu, pas seulement le nombre d'objets
// ---------------------------------------------------------------------------
scenario(
  "S19",
  "Une modification externe à cardinalité égale est réconciliée après édition",
  {
    precondition:
      "« Alpha » est en édition ; un autre onglet modifie son texte et son état sans changer le nombre de tâches.",
    action: "Annuler l'édition locale pour déclencher la relecture du stockage.",
    expected:
      "La liste affiche « Alpha externe » terminée, le stockage et l'interface concordent, et la divergence est signalée.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");

    const external = [makeTask("Alpha externe", true, "id-Alpha")];
    app.externalWrite(STORAGE_KEY, JSON.stringify(external));
    app.click(".item__edit-cancel");
    await app.tick(100);

    const stored = app.storageTasks();
    const shown = app.itemTexts();
    const done = app.itemElements().some((element) => element.classList.contains("is-done"));
    const banner = app.banner();
    const actual =
      `stockage=${JSON.stringify(stored.map((task) => `${task.text}:${task.done}`))} ; ` +
      `liste=${JSON.stringify(shown)} ; terminée=${done} ; bandeau=${banner.visible}`;
    const ok =
      stored.length === 1 &&
      stored[0].text === "Alpha externe" &&
      stored[0].done === true &&
      shown.length === 1 &&
      shown[0] === "Alpha externe" &&
      done &&
      banner.visible;

    return { ok, actual, reason: ok ? "" : "la divergence à cardinalité égale n'a pas été détectée" };
  }
);

// ---------------------------------------------------------------------------
// S20 — Une édition échouée ne publie jamais son brouillon dans tasks
// ---------------------------------------------------------------------------
scenario(
  "S20",
  "Après divergence et échec d'écriture, l'édition reste un brouillon non publié",
  {
    precondition:
      "« Alpha » est en édition ; le stockage externe ajoute « Beta » sans événement local ; l'écriture va échouer.",
    action:
      "Tenter d'enregistrer « Alpha non persistée », puis annuler l'édition et comparer l'interface au stockage.",
    expected:
      "Après l'échec puis l'annulation sans refresh externe, l'interface montre uniquement Alpha et Beta tels qu'ils sont persistés, jamais le brouillon.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    await startEdit(app, "Alpha");

    const external = [...app.storageTasks(), makeTask("Beta", false, "id-Beta")];
    // Ne pas émettre storage : on teste l'écart détecté par commit() pendant
    // la relecture, sans qu'un refresh asynchrone puisse masquer une fuite.
    app.externalWrite(STORAGE_KEY, JSON.stringify(external), { dispatch: false });
    await typeInEditor(app, "Alpha non persistée");
    app.setFailWrites(true);

    const editor = app.query(".item__editor");
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    await app.tick(150);

    const draftAfterFailure = app.query(".item__editor");
    const draftPreserved = Boolean(
      draftAfterFailure && draftAfterFailure.value === "Alpha non persistée"
    );
    if (draftAfterFailure) {
      app.fire(draftAfterFailure, "keydown", { key: "Escape", bubbles: true, cancelable: true });
    }
    await app.tick(100);

    const storedTexts = app.storageTasks().map((task) => task.text).sort();
    const shownTexts = app.itemTexts().sort();
    const banner = app.banner();
    const actual =
      `brouillon conservé=${draftPreserved} ; stockage=${JSON.stringify(storedTexts)} ; ` +
      `liste après annulation=${JSON.stringify(shownTexts)} ; bandeau=${banner.visible}`;
    const ok =
      draftPreserved &&
      JSON.stringify(storedTexts) === JSON.stringify(["Alpha", "Beta"]) &&
      JSON.stringify(shownTexts) === JSON.stringify(["Alpha", "Beta"]) &&
      banner.visible;

    return { ok, actual, reason: ok ? "" : "un état non persisté a été publié après l'échec d'écriture" };
  }
);
