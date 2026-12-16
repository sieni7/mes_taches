"use strict";

/**
 * Post-audit D1 — Lot 1 / BL-04-N2 : bandeau d'échec indépendant de
 * memoryDivergent.
 *
 * Invariants vérifiés :
 *   - toute écriture échouée pose ou met à jour le bandeau, divergence ou non ;
 *   - la divergence peut changer le texte, jamais supprimer le bandeau ;
 *   - le bandeau n'est retiré qu'après une réussite réellement persistée ;
 *   - aucun succès n'est annoncé sans persistance confirmée.
 *
 * Tous les scénarios exécutent le VRAI app.js via tests/harness/env.js.
 */

const { scenario } = require("./harness/report.js");
const {
  createApp,
  createStorage,
  STORAGE_KEY,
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

/** Provoque une divergence mémoire/stockage sans événement storage. */
function diverge(app) {
  app.externalWrite(
    STORAGE_KEY,
    JSON.stringify([makeTask("Alpha"), makeTask("Beta")]),
    { dispatch: false }
  );
}

// ---------------------------------------------------------------------------
// N2-1 — Quota SANS divergence : bandeau posé avec le texte quota
// ---------------------------------------------------------------------------
scenario(
  "N2-1",
  "BL-04-N2 — quota sans divergence : bandeau posé avec le texte de quota",
  {
    precondition: "« Alpha » existe, aucune divergence ; l'écriture est refusée pour quota.",
    action: "Cocher « Alpha ».",
    expected:
      "Bandeau visible portant le message de quota, aucune écriture, aucun succès annoncé.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();

    app.setFailWrites(true, "quota");
    await toggle(app, "Alpha");

    const banner = app.banner();
    const live = app.live();
    const actual =
      `bandeau=${banner.visible} "${banner.message}" ; annonce="${live}" ; ` +
      `écritures=${app.writeCount() - before} ; stockage.done=${app.storageTasks()[0].done}`;

    const ok =
      banner.visible &&
      /plein|quota/i.test(banner.message) &&
      app.writeCount() - before === 0 &&
      app.storageTasks()[0].done === false &&
      !/rétablie|terminée/i.test(live);

    return { ok, actual, reason: ok ? "" : "bandeau absent ou faux succès après quota" };
  }
);

// ---------------------------------------------------------------------------
// N2-2 — Quota AVEC divergence : l'échec d'écriture reste signalé
// ---------------------------------------------------------------------------
scenario(
  "N2-2",
  "BL-04-N2 — quota avec divergence : le bandeau signale l'échec d'écriture",
  {
    precondition:
      "« Alpha » en mémoire ; le stockage contient « Alpha » + « Beta » sans événement ; écriture en quota.",
    action: "Ajouter « Gamma ».",
    expected:
      "Bandeau visible portant le message de quota (la divergence ne doit pas le remplacer), aucune écriture, aucun succès annoncé.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();
    diverge(app);

    app.setFailWrites(true, "quota");
    await app.addTask("Gamma");
    await app.tick(80);

    const banner = app.banner();
    const live = app.live();
    const actual =
      `bandeau=${banner.visible} "${banner.message}" ; annonce="${live}" ; ` +
      `écritures=${app.writeCount() - before}`;

    const ok =
      banner.visible &&
      /plein|quota/i.test(banner.message) &&
      app.writeCount() - before === 0 &&
      live !== "" &&
      !/rétablie/i.test(live);

    return {
      ok,
      actual,
      reason: ok ? "" : "l'échec d'écriture n'a pas été signalé en présence de divergence",
    };
  }
);

// ---------------------------------------------------------------------------
// N2-3 — Indisponibilité AVEC divergence : bandeau posé malgré la divergence
// ---------------------------------------------------------------------------
scenario(
  "N2-3",
  "BL-04-N2 — indisponibilité avec divergence : le bandeau signale l'échec d'écriture",
  {
    precondition:
      "« Alpha » en mémoire ; le stockage contient « Alpha » + « Beta » sans événement ; écriture indisponible.",
    action: "Ajouter « Gamma ».",
    expected:
      "Bandeau visible portant le message d'échec de sauvegarde, aucune écriture, aucun succès annoncé.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();
    diverge(app);

    app.setFailWrites(true, "unavailable");
    await app.addTask("Gamma");
    await app.tick(80);

    const banner = app.banner();
    const live = app.live();
    const actual =
      `bandeau=${banner.visible} "${banner.message}" ; annonce="${live}" ; ` +
      `écritures=${app.writeCount() - before}`;

    const ok =
      banner.visible &&
      /sauvegarde impossible/i.test(banner.message) &&
      app.writeCount() - before === 0 &&
      !/rétablie|ajoutée/i.test(live);

    return {
      ok,
      actual,
      reason: ok ? "" : "l'échec d'écriture n'a pas été signalé en présence de divergence",
    };
  }
);

// ---------------------------------------------------------------------------
// N2-4 — Nouvel essai ÉCHOUÉ : bandeau conservé et mis à jour, pas de succès
// ---------------------------------------------------------------------------
scenario(
  "N2-4",
  "BL-04-N2 — nouvel essai échoué : bandeau conservé et mis à jour, aucun succès annoncé",
  {
    precondition: "« Alpha » existe ; l'écriture échoue et le bandeau est visible.",
    action: "Cliquer sur « Resynchroniser » alors que l'écriture échoue encore.",
    expected:
      "Le bandeau reste visible avec un message d'échec mis à jour, la donnée persistée est inchangée, et aucun succès n'est annoncé.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();

    app.setFailWrites(true);
    await toggle(app, "Alpha");
    const first = app.banner();

    app.click("#storage-retry");
    await app.tick(200);
    const second = app.banner();
    const live = app.live();

    const actual =
      `1er essai : bandeau=${first.visible} "${first.message}" ; ` +
      `nouvel essai : bandeau=${second.visible} "${second.message}" ; annonce="${live}" ; ` +
      `écritures=${app.writeCount() - before} ; stockage.done=${app.storageTasks()[0].done}`;

    const ok =
      first.visible &&
      second.visible &&
      second.message !== "" &&
      app.writeCount() - before === 0 &&
      app.storageTasks()[0].done === false &&
      !/rétablie/i.test(live) &&
      !/terminée/i.test(live);

    return {
      ok,
      actual,
      reason: ok ? "" : "bandeau retiré ou succès annoncé alors que le nouvel essai a échoué",
    };
  }
);

// ---------------------------------------------------------------------------
// N2-5 — Nouvel essai RÉUSSI : retrait seulement après persistance confirmée
// ---------------------------------------------------------------------------
scenario(
  "N2-5",
  "BL-04-N2 — nouvel essai réussi : bandeau retiré seulement après persistance confirmée",
  {
    precondition: "« Alpha » existe ; l'écriture échoue et le bandeau est visible.",
    action: "Rétablir l'écriture puis cliquer sur « Resynchroniser ».",
    expected:
      "La persistance est confirmée, le bandeau disparaît, « Resynchronisation réussie. » est annoncé et l'état publié est cohérent avec le stockage.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();

    app.setFailWrites(true);
    await toggle(app, "Alpha");
    const first = app.banner();

    app.setFailWrites(false);
    app.click("#storage-retry");
    await app.tick(200);
    const after = app.banner();
    const live = app.live();

    const stored = app.storageTasks();
    const shown = app.itemTexts();
    const actual =
      `avant : bandeau=${first.visible} ; après : bandeau=${after.visible} ; annonce="${live}" ; ` +
      `écritures=${app.writeCount() - before} ; stockage=${JSON.stringify(stored.map((t) => `${t.text}:${t.done}`))} ; ` +
      `liste=${JSON.stringify(shown)}`;

    const ok =
      first.visible &&
      !after.visible &&
      /Resynchronisation réussie/.test(live) &&
      app.writeCount() - before >= 1 &&
      stored.length === 1 &&
      shown.length === 1;

    return {
      ok,
      actual,
      reason: ok ? "" : "bandeau non retiré après réussite, ou retiré sans persistance confirmée",
    };
  }
);
