"use strict";

/**
 * Post-audit D1 — Lot 1 / BL-04-N1 : taxonomie centralisée des motifs.
 *
 * Deux niveaux de vérification :
 *   1. le REGISTRE (REASONS) et la table motif → message, exposés en lecture
 *      seule par app.js via `window.TodoReasons` ;
 *   2. le RÉSULTAT observable de l'application pour chaque motif atteignable
 *      depuis l'interface : écriture, bandeau et annonce.
 *
 * Tous les scénarios exécutent le VRAI app.js via tests/harness/env.js.
 */

const fs = require("node:fs");
const { scenario } = require("./harness/report.js");
const {
  createApp,
  createStorage,
  STORAGE_KEY,
  PATHS,
} = require("./harness/env.js");

// Message générique exact de BL-04-N1 (à ne jamais faire varier).
const GENERIC =
  "L’action n’a pas pu être terminée. Vos données sont inchangées.";

const DEDICATED = {
  "storage-unavailable": "Action impossible : la sauvegarde a échoué.",
  "business-refusal": "Action impossible : la tâche visée n’existe plus.",
  "storage-quota": "Stockage plein : exportez vos tâches, puis libérez de l’espace.",
  "invalid-state": "Données enregistrées illisibles : action impossible.",
  "lock-unavailable": "Action impossible : le verrou de stockage est indisponible.",
};

// Les douze motifs internes du périmètre BL-04-N1.
const ALL_REASONS = [
  "storage-unavailable",
  "storage-quota",
  "invalid-state",
  "business-refusal",
  "mutator-error",
  "validation-failed",
  "lock-unavailable",
  "memory-divergent",
  "internal-error",
  "no-edit-in-progress",
  "invalid-value",
  "invalid-mutator",
];

const PUBLIC_ONLY = [
  "business-refusal",
  "invalid-state",
  "lock-unavailable",
  "storage-quota",
  "storage-unavailable",
];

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
  await app.tick(120);
}

function texts(list) {
  return list.map((task) => task.text);
}

// ---------------------------------------------------------------------------
// M1 — Registre : les douze motifs et leur message
// ---------------------------------------------------------------------------
scenario(
  "M1",
  "BL-04-N1 — registre REASONS : 5 motifs publics dédiés, 7 motifs internes en message générique",
  {
    precondition: "Application démarrée ; window.TodoReasons expose le contrat en lecture seule.",
    action: "Interroger messageFor() pour chacun des douze motifs et comparer aux messages attendus.",
    expected:
      "Message générique exact pour tout motif non public ; les cinq messages publics sont littéralement ceux du contrat.",
  },
  async () => {
    const app = await bootWith([]);
    const api = app.context.TodoReasons;
    if (!api) {
      return { ok: false, actual: "window.TodoReasons absent", reason: "contrat non exposé" };
    }

    const problems = [];
    if (api.genericMessage !== GENERIC) {
      problems.push(`générique="${api.genericMessage}"`);
    }
    const publics = [...api.publicReasons].sort();
    if (JSON.stringify(publics) !== JSON.stringify(PUBLIC_ONLY)) {
      problems.push(`publics=${JSON.stringify(publics)}`);
    }
    const declared = Object.values(api.reasons);
    for (const reason of ALL_REASONS) {
      if (!declared.includes(reason)) problems.push(`absent du registre : ${reason}`);
      const expected = DEDICATED[reason] || GENERIC;
      const actual = api.messageFor(reason);
      if (actual !== expected) problems.push(`${reason}→"${actual}"`);
    }
    if (api.reasons.LOCK_UNAVAILABLE !== "lock-unavailable") {
      problems.push("constante lock-unavailable absente");
    }

    const actual =
      `motifs=${Object.keys(api.reasons).length} ; publics=${JSON.stringify(publics)} ; ` +
      `générique exact=${api.genericMessage === GENERIC} ; écarts=${JSON.stringify(problems)}`;

    return {
      ok: problems.length === 0 && Object.keys(api.reasons).length >= 12,
      actual,
      reason: problems.length ? `correspondance motif → message fausse : ${problems.join(", ")}` : "",
    };
  }
);

// ---------------------------------------------------------------------------
// M2 — Centralisation : aucun littéral de motif hors de REASONS
// ---------------------------------------------------------------------------
scenario(
  "M2",
  "BL-04-N1 — aucun littéral de motif hors du bloc REASONS dans app.js",
  {
    precondition: "app.js est lu depuis le disque.",
    action:
      "Rechercher chaque littéral des douze motifs et vérifier qu'il n'apparaît qu'à l'intérieur du bloc const REASONS.",
    expected:
      "Chaque littéral est strictement à l'intérieur du bloc REASONS ; « lock-unavailable » apparaît une seule fois ; le message générique est présent.",
  },
  async () => {
    const source = fs.readFileSync(PATHS.app, "utf8");
    const lines = source.split(/\r?\n/);
    const start = lines.findIndex((line) => /const REASONS = Object\.freeze\(\{/.test(line));
    const end = lines.findIndex((line, index) => index > start && /^\s*\}\);/.test(line));

    const escaped = ALL_REASONS.map((reason) => reason.replace(/-/g, "-")).join("|");
    const pattern = new RegExp(`"(${escaped})"`, "g");
    const outside = [];
    let lockCount = 0;
    lines.forEach((line, index) => {
      pattern.lastIndex = 0;
      let match = pattern.exec(line);
      while (match) {
        if (index < start || index > end) outside.push(`${index + 1}: ${match[1]}`);
        if (match[1] === "lock-unavailable") lockCount += 1;
        match = pattern.exec(line);
      }
    });

    const actual =
      `bloc REASONS=${start + 1}..${end + 1} ; littéraux hors bloc=${JSON.stringify(outside)} ; ` +
      `occurrences lock-unavailable=${lockCount} ; message générique présent=${source.includes(GENERIC)}`;

    const ok =
      start !== -1 &&
      end > start &&
      outside.length === 0 &&
      lockCount === 1 &&
      source.includes(GENERIC);

    return { ok, actual, reason: ok ? "" : "motif écrit en dehors du registre centralisé" };
  }
);

// ---------------------------------------------------------------------------
// M3 — storage-quota : message public dédié
// ---------------------------------------------------------------------------
scenario(
  "M3",
  "BL-04-N1 — storage-quota → résultat d'échec + message public dédié",
  {
    precondition: "« Alpha » existe ; l'écriture est refusée pour quota.",
    action: "Ajouter « Beta ».",
    expected:
      "Aucune écriture, échec annoncé avec le message quota dédié, bandeau de stockage plein visible.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    app.setFailWrites(true, "quota");
    await app.addTask("Beta");
    await app.tick(80);

    const live = app.live();
    const banner = app.banner();
    const actual =
      `annonces="${live}" ; bandeau=${banner.visible} "${banner.message}" ; ` +
      `écritures=${app.writeCount()} ; tâches=${app.storageTasks().length}`;

    const ok =
      live === DEDICATED["storage-quota"] &&
      banner.visible &&
      /plein/i.test(banner.message) &&
      app.writeCount() === 0 &&
      app.storageTasks().length === 1;

    return { ok, actual, reason: ok ? "" : "motif quota sans message public correspondant" };
  }
);

// ---------------------------------------------------------------------------
// M4 — storage-unavailable : message public dédié
// ---------------------------------------------------------------------------
scenario(
  "M4",
  "BL-04-N1 — storage-unavailable (public) → message dédié",
  {
    precondition: "« Alpha » existe ; l'écriture est refusée (indisponible).",
    action: "Ajouter « Beta ».",
    expected:
      "Aucune écriture, échec annoncé avec le message public dédié au stockage indisponible, bandeau d'échec visible.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    app.setFailWrites(true, "unavailable");
    await app.addTask("Beta");
    await app.tick(80);

    const live = app.live();
    const banner = app.banner();
    const actual =
      `annonces="${live}" ; bandeau=${banner.visible} ; écritures=${app.writeCount()}`;

    const ok =
      live === DEDICATED["storage-unavailable"] &&
      banner.visible &&
      app.writeCount() === 0 &&
      app.storageTasks().length === 1;

    return { ok, actual, reason: ok ? "" : "motif storage-unavailable mal exposé" };
  }
);

// ---------------------------------------------------------------------------
// M5 — invalid-state : message public dédié
// ---------------------------------------------------------------------------
scenario(
  "M5",
  "BL-04-N1 — invalid-state → résultat d'échec + message public dédié",
  {
    precondition: "Le stockage contient un JSON illisible.",
    action: "Ajouter « Beta ».",
    expected:
      "Aucune écriture, échec annoncé avec le message « données illisibles ».",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    app.externalWrite(STORAGE_KEY, "{ JSON illisible", { dispatch: false });
    await app.addTask("Beta");
    await app.tick(80);

    const live = app.live();
    const actual = `annonces="${live}" ; écritures=${app.writeCount()}`;

    const ok = live === DEDICATED["invalid-state"] && app.writeCount() === 0;

    return { ok, actual, reason: ok ? "" : "motif invalid-state mal exposé" };
  }
);

// ---------------------------------------------------------------------------
// M6 — lock-unavailable : constante centralisée + message public dédié
// ---------------------------------------------------------------------------
scenario(
  "M6",
  "BL-04-N1 — lock-unavailable (constante centralisée) → message public dédié",
  {
    precondition: "« Alpha » existe ; l'API Web Locks est retirée.",
    action: "Ajouter « Beta ».",
    expected:
      "Refus immédiat sans écriture, annoncé avec le message dédié au verrou (jamais le message générique).",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    app.removeLocks();
    await app.addTask("Beta");
    await app.tick(80);

    const live = app.live();
    const actual = `annonces="${live}" ; écritures=${app.writeCount()}`;

    const ok =
      live === DEDICATED["lock-unavailable"] &&
      live !== GENERIC &&
      app.writeCount() === 0;

    return { ok, actual, reason: ok ? "" : "motif verrou sans message public correspondant" };
  }
);

// ---------------------------------------------------------------------------
// M7 — mutator-error : message générique exact
// ---------------------------------------------------------------------------
scenario(
  "M7",
  "BL-04-N1 — mutator-error (interne) → message générique exact",
  {
    precondition: "Trois tâches ; TodoCore.moveTask est remplacé par un mutateur qui lève.",
    action: "Déplacer « Alpha » vers le bas depuis le menu.",
    expected:
      "Aucune écriture, aucun faux motif de verrou, annonce du message générique exact.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha"), makeTask("Beta"), makeTask("Gamma")]);
    const before = app.writeCount();
    const orderBefore = JSON.stringify(texts(app.storageTasks()));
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

    const live = app.live();
    const actual =
      `annonces="${live}" ; écritures=${app.writeCount() - before} ; ` +
      `ordre inchangé=${JSON.stringify(texts(app.storageTasks())) === orderBefore} ; ` +
      `avertissements verrou=${app.warningsMatching(/verrou/i).length}`;

    const ok =
      live === GENERIC &&
      app.writeCount() - before === 0 &&
      JSON.stringify(texts(app.storageTasks())) === orderBefore &&
      app.warningsMatching(/verrou/i).length === 0;

    return { ok, actual, reason: ok ? "" : "motif mutator-error sans message générique exact" };
  }
);

// ---------------------------------------------------------------------------
// M8 — validation-failed : message générique exact
// ---------------------------------------------------------------------------
scenario(
  "M8",
  "BL-04-N1 — validation-failed (interne) → message générique exact",
  {
    precondition:
      "« Alpha » existe ; TodoCore.normalizeForSearch lève uniquement pour le texte soumis.",
    action: "Ajouter « Beta à valider ».",
    expected:
      "Aucune écriture, aucun message de doublon, annonce du message générique exact.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();
    const core = app.context.TodoCore;
    const original = core.normalizeForSearch;

    core.normalizeForSearch = function explodingValidation(value) {
      if (value === "Beta à valider") throw new Error("validation-explosée");
      return original.call(core, value);
    };
    try {
      await app.addTask("Beta à valider");
      await app.tick(80);
    } finally {
      core.normalizeForSearch = original;
    }

    const live = app.live();
    const formError = app.formError();
    const actual =
      `annonces="${live}" ; erreur formulaire=${formError.visible} "${formError.message}" ; ` +
      `écritures=${app.writeCount() - before}`;

    const ok =
      live === GENERIC &&
      !formError.visible &&
      app.writeCount() - before === 0 &&
      app.storageTasks().length === 1;

    return { ok, actual, reason: ok ? "" : "motif validation-failed sans message générique exact" };
  }
);

// ---------------------------------------------------------------------------
// M9 — invalid-value : message inline de l'éditeur, jamais d'annonce générique
// ---------------------------------------------------------------------------
scenario(
  "M9",
  "BL-04-N1 — invalid-value (interne) → porté par l'éditeur, aucune annonce générique",
  {
    precondition: "« Alpha » est en édition.",
    action: "Saisir uniquement des espaces puis valider.",
    expected:
      "Aucune écriture, message inline « Le texte ne peut pas être vide. », et aucune annonce du message générique.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();
    await startEdit(app, "Alpha");
    const editor = app.query(".item__editor");
    app.setValue(editor, "   ");
    await app.tick(10);
    app.fire(editor, "keydown", { key: "Enter", bubbles: true, cancelable: true });
    await app.tick(160);

    const inline = app.query(".item__error");
    const live = app.live();
    const actual =
      `inline="${inline && !inline.hidden ? inline.textContent : "absent"}" ; ` +
      `annonces="${live}" ; écritures=${app.writeCount() - before} ; éditeur ouvert=${Boolean(
        app.query(".item__editor")
      )}`;

    const ok =
      Boolean(inline) &&
      inline.textContent === "Le texte ne peut pas être vide." &&
      !inline.hidden &&
      live !== GENERIC &&
      app.writeCount() - before === 0 &&
      Boolean(app.query(".item__editor"));

    return { ok, actual, reason: ok ? "" : "invalid-value mal exposé par l'éditeur" };
  }
);

// ---------------------------------------------------------------------------
// M10 — memory-divergent : accompagne un succès, jamais une annonce d'échec
// ---------------------------------------------------------------------------
scenario(
  "M10",
  "BL-04-N1 — memory-divergent accompagne un succès persisté, jamais une annonce d'échec",
  {
    precondition: "« Alpha » existe ; le stockage externe change sans événement storage.",
    action: "Cocher « Alpha ».",
    expected:
      "Écriture persistée, bandeau de divergence visible, annonce de resynchronisation, jamais le message générique d'échec.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const external = [{ ...makeTask("Alpha"), done: true }];
    app.externalWrite(STORAGE_KEY, JSON.stringify(external), { dispatch: false });

    app.click(app.itemByText("Alpha").querySelector(".item__check"));
    await app.tick(160);

    const banner = app.banner();
    const live = app.live();
    const stored = app.storageTasks();
    const actual =
      `annonces="${live}" ; bandeau=${banner.visible} "${banner.message}" ; ` +
      `stockage=${JSON.stringify(texts(stored))} terminée=${stored[0].done} ; ` +
      `liste=${JSON.stringify(app.itemTexts())}`;

    // Le stockage externe portait done:true ; l'écriture persistée de
    // l'application (done:false) prouve la persistance confirmée.
    const ok =
      stored.length === 1 &&
      stored[0].done === false &&
      banner.visible &&
      /divergence/i.test(banner.message) &&
      live !== GENERIC &&
      !/impossible|échec/i.test(live);

    return { ok, actual, reason: ok ? "" : "memory-divergent traité comme un échec" };
  }
);

// ---------------------------------------------------------------------------
// M11 — storage-unavailable en LECTURE : message public dédié, aucune écriture
// ---------------------------------------------------------------------------
scenario(
  "M11",
  "BL-04-N1 — storage-unavailable en lecture → message public dédié, aucune écriture",
  {
    precondition: "« Alpha » existe ; la lecture du stockage échoue.",
    action: "Cocher « Alpha ».",
    expected:
      "Aucune écriture, stockage intact, bandeau de lecture visible, annonce du message public dédié au stockage indisponible.",
  },
  async () => {
    const app = await bootWith([makeTask("Alpha")]);
    const before = app.writeCount();

    app.setFailReads(true);
    app.click(app.itemByText("Alpha").querySelector(".item__check"));
    await app.tick(160);

    const live = app.live();
    const banner = app.banner();
    const stored = app.storageTasks();
    const actual =
      `annonces="${live}" ; bandeau=${banner.visible} "${banner.message}" ; ` +
      `écritures=${app.writeCount() - before} ; stockage=${JSON.stringify(stored.map((t) => t.done))}`;

    const ok =
      live === DEDICATED["storage-unavailable"] &&
      banner.visible &&
      /lire|lecture/i.test(banner.message) &&
      app.writeCount() - before === 0 &&
      stored.length === 1 &&
      stored[0].done === false;

    return { ok, actual, reason: ok ? "" : "échec de lecture mal exposé par la taxonomie" };
  }
);
