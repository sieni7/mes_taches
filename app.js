(() => {
  "use strict";

  const Core = window.TodoCore;
  if (!Core) {
    console.error("TodoCore introuvable : core.js doit être chargé avant app.js.");
    return;
  }

  const Theme = window.TodoTheme;
  const STORAGE_KEY = "taches.v1";
  const SORT_KEY = "taches.tri.v1";
  const FILTER_KEY = "taches.filtre.v1";
  const GROUPS_KEY = "taches.groupes.v1";
  const SETTINGS_KEY = "taches.parametres.v1";
  const APP_VERSION = "2.2.0";
  const LOCK_NAME = "taches.store";
  const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
  // ---------------------------------------------------------------------------
  // BL-04-N1 — Taxonomie centralisée des motifs
  // ---------------------------------------------------------------------------
  // REASONS est le REGISTRE UNIQUE des motifs : aucun littéral de motif n'est
  // écrit ailleurs dans app.js (contrôlé par tests/d1-reasons.test.js).
  //
  // Choix explicite, motif par motif, pour les douze motifs internes :
  //   storage-unavailable   → intégré à REASONS (public   → message dédié)
  //   storage-quota         → intégré à REASONS (public   → message dédié)
  //   invalid-state         → intégré à REASONS (public   → message dédié)
  //   business-refusal      → intégré à REASONS (public   → message dédié)
  //   mutator-error         → intégré à REASONS (interne  → message générique)
  //   validation-failed     → intégré à REASONS (interne  → message générique)
  //   lock-unavailable      → intégré à REASONS (public   → constante centrale
  //                           obligatoire, jamais de littéral)
  //   memory-divergent      → intégré à REASONS (accompagne un succès
  //                           persisté, jamais un échec : son message
  //                           d'échec reste le message générique)
  //   internal-error        → intégré à REASONS (interne  → message générique)
  //   no-edit-in-progress   → intégré à REASONS (interne  → message générique)
  //   invalid-value         → intégré à REASONS (interne  → porté par le
  //                           message inline de l'éditeur)
  //   invalid-mutator       → CONVERSION : commit() ne retourne jamais ce
  //                           code, il le requalifie en internal-error avant
  //                           sa sortie (détail conservé par console.warn).
  const REASONS = Object.freeze({
    STORAGE_UNAVAILABLE: "storage-unavailable",
    STORAGE_QUOTA: "storage-quota",
    INVALID_STATE: "invalid-state",
    BUSINESS_REFUSAL: "business-refusal",
    MUTATOR_ERROR: "mutator-error",
    VALIDATION_FAILED: "validation-failed",
    LOCK_UNAVAILABLE: "lock-unavailable",
    MEMORY_DIVERGENT: "memory-divergent",
    INTERNAL_ERROR: "internal-error",
    NO_EDIT_IN_PROGRESS: "no-edit-in-progress",
    INVALID_VALUE: "invalid-value",
    INVALID_MUTATOR: "invalid-mutator",
  });

  // Motifs publics : seuls ceux-ci possèdent un message dédié. Tout autre
  // motif reçoit le message générique, quelle que soit son origine.
  // storage-unavailable reste public : le stockage indisponible (lecture ou
  // écriture) est un incident utilisateur-facing et non un motif interne ; son
  // message dédié est celui qui existait avant l'audit, afin de ne pas
  // modifier le comportement observable des tests existants.
  const PUBLIC_REASONS = Object.freeze([
    REASONS.BUSINESS_REFUSAL,
    REASONS.STORAGE_QUOTA,
    REASONS.INVALID_STATE,
    REASONS.LOCK_UNAVAILABLE,
    REASONS.STORAGE_UNAVAILABLE,
  ]);

  const GENERIC_FAILURE_MESSAGE =
    "L’action n’a pas pu être terminée. Vos données sont inchangées.";
  // Message d'échec propre à l'éditeur (B-03). Il est nommé ici pour ne pas
  // laisser de littéral d'erreur dispersé dans le code : l'éditeur annonce
  // toujours cet échec d'enregistrement, quel que soit le motif sous-jacent
  // (quota, stockage indisponible, erreur interne), et le bandeau porte le
  // détail (voir commit(), étape 6).
  const EDIT_SAVE_FAILED_MESSAGE =
    "Sauvegarde impossible : la modification n’a pas été enregistrée.";
  const FILTERS = ["all", "active", "done"];
  const SORTS = ["manual", "new", "old", "todo"];
  const SORT_LABELS = {
    manual: "Mon ordre",
    new: "Plus récentes",
    old: "Plus anciennes",
    todo: "À faire d’abord",
  };

  const form = document.getElementById("task-form");
  const formButton = form.querySelector(".form__button");
  const input = document.getElementById("task-input");
  const formError = document.getElementById("form-error");
  const list = document.getElementById("task-list");
  const empty = document.getElementById("empty");
  const emptyText = document.getElementById("empty-text");
  const emptySub = document.getElementById("empty-sub");
  const counter = document.getElementById("counter");
  const filters = document.getElementById("filters");
  const sortTrigger = document.getElementById("sort-trigger");
  const sortValue = document.getElementById("sort-value");
  const sortMenu = document.getElementById("sort-menu");
  const sortNote = document.getElementById("sort-note");
  const sortNoteText = sortNote.querySelector("span");
  const sortReset = document.getElementById("sort-reset");
  const search = document.getElementById("search");
  const searchClear = document.getElementById("search-clear");
  const searchStatus = document.getElementById("search-status");
  const clearDone = document.getElementById("clear-done");
  const shortcutsOpen = document.getElementById("shortcuts-open");
  const shortcutsDialog = document.getElementById("shortcuts-dialog");
  const shortcutsClose = document.getElementById("shortcuts-close");
  const settingsOpen = document.getElementById("settings-open");
  const settingsDialog = document.getElementById("settings-dialog");
  const settingsClose = document.getElementById("settings-close");
  const settingsTheme = document.getElementById("settings-theme");
  const settingsAccent = document.getElementById("settings-accent");
  const settingsDensity = document.getElementById("settings-density");
  const settingsFontScale = document.getElementById("settings-font-scale");
  const settingsShowProgress = document.getElementById("settings-show-progress");
  const settingsAfterAdd = document.getElementById("settings-after-add");
  const settingsConfirmDelete = document.getElementById("settings-confirm-delete");
  const settingsImport = document.getElementById("settings-import");
  const settingsImportFile = document.getElementById("settings-import-file");
  const settingsImportPanel = document.getElementById("settings-import-panel");
  const settingsImportSummary = document.getElementById("settings-import-summary");
  const settingsImportMerge = document.getElementById("settings-import-merge");
  const settingsImportReplace = document.getElementById("settings-import-replace");
  const settingsImportCancel = document.getElementById("settings-import-cancel");
  const settingsImportWarning = document.getElementById("settings-import-warning");
  const settingsImportError = document.getElementById("settings-import-error");
  const settingsExport = document.getElementById("settings-export");
  const settingsShortcuts = document.getElementById("settings-shortcuts");
  const settingsVersion = document.getElementById("settings-version");
  const settingsCount = document.getElementById("settings-count");
  const settingsStorage = document.getElementById("settings-storage");
  const settingsStatus = document.getElementById("settings-status");
  const settingsReset = document.getElementById("settings-reset");
  const settingsResetConfirm = document.getElementById("settings-reset-confirm");
  const settingsResetYes = document.getElementById("settings-reset-yes");
  const settingsResetCancel = document.getElementById("settings-reset-cancel");
  const settingsUndo = document.getElementById("settings-undo");
  const settingsUndoText = document.getElementById("settings-undo-text");
  const settingsUndoButton = document.getElementById("settings-undo-button");
  const themeOptions = document.getElementById("theme-options");
  const dateEl = document.getElementById("date");
  const progress = document.getElementById("progress");
  const progressBar = document.getElementById("progress-bar");
  const progressLabel = document.getElementById("progress-label");
  const storageBanner = document.getElementById("storage-banner");
  const storageMessage = document.getElementById("storage-message");
  const storageRetry = document.getElementById("storage-retry");
  const storageExport = document.getElementById("storage-export");
  const confirmDialog = document.getElementById("confirm-dialog");
  const confirmTitle = document.getElementById("confirm-title");
  const confirmNote = document.getElementById("confirm-note");
  const confirmNo = document.getElementById("confirm-no");
  const confirmYes = document.getElementById("confirm-yes");
  const toast = document.getElementById("toast");
  const toastText = document.getElementById("toast-text");
  const toastAction = document.getElementById("toast-action");
  const toastClose = document.getElementById("toast-close");
  const live = document.getElementById("live");

  const CHECK_ICON =
    '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">' +
    '<path d="M3 7.3 5.8 10.1 11 4.1" stroke="currentColor" stroke-width="2.2" ' +
    'stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const PENCIL_ICON =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z" stroke="currentColor" ' +
    'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="m13.5 7.5 3 3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

  const CHEVRON_ICON =
    '<svg class="group__chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<path d="m9 6 6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
    'stroke-linejoin="round"/></svg>';

  let tasks = [];
  let filter = loadChoice(FILTER_KEY, FILTERS, "all");
  let sort = loadChoice(SORT_KEY, SORTS, "manual");
  let groupsCollapsed = loadGroups();
  let query = "";
  let storageError = "";
  let storageBroken = false;
  let memoryDivergent = false;
  let pendingStorageRefresh = false;
  let history = [];
  let draggedId = null;
  let overId = null;
  let overAfter = false;
  let openMenuId = null;
  let editingId = null;
  let editDraft = { id: null, value: "" };
  let editError = null;
  // BL-05 : suivi des révisions du brouillon d'édition. Chaque modification
  // RÉELLE du brouillon crée une nouvelle révision. Une sauvegarde capture la
  // révision au démarrage et ne se termine que lorsque la dernière révision
  // est persistée : une saisie pendant l'attente du verrou n'est jamais perdue.
  let editRevision = 0;
  let editSavedRevision = 0;
  let editSaveInFlight = null;
  let onToastAction = null;
  let toastTimer = null;
  let hideTimer = null;
  let toastRemaining = 0;
  let toastStartedAt = 0;
  let toastPaused = false;
  let dateTimer = null;
  let themePreference = Theme ? Theme.read() : "auto";
  let settings = loadSettings();
  let shortcutsReturnFocus = null;
  let resetSnapshot = null;
  let pendingConfirm = null;
  let pendingImport = null;
  let pendingReplace = false;
  let importRunning = false;

  const cssEscape = (value) =>
    window.CSS && typeof CSS.escape === "function"
      ? CSS.escape(String(value))
      : String(value).replace(/["\\]/g, "\\$&");

  function loadChoice(key, allowed, fallback) {
    try {
      const value = localStorage.getItem(key);
      return allowed.includes(value) ? value : fallback;
    } catch {
      return fallback;
    }
  }

  function persist(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Le bandeau de stockage couvre déjà les échecs d'écriture des tâches.
    }
  }

  function loadGroups() {
    try {
      const raw = localStorage.getItem(GROUPS_KEY);
      const data = raw ? JSON.parse(raw) : null;
      return {
        active: Boolean(data && data.active),
        done: Boolean(data && data.done),
      };
    } catch {
      return { active: false, done: false };
    }
  }

  function persistGroups() {
    persist(GROUPS_KEY, JSON.stringify(groupsCollapsed));
  }

  function storageAvailable() {
    try {
      const key = "__taches_test__";
      localStorage.setItem(key, "1");
      localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  function readStore() {
    let raw;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch {
      return {
        tasks: null,
        raw: null,
        error: "Impossible de lire les tâches enregistrées.",
        reason: REASONS.STORAGE_UNAVAILABLE,
      };
    }
    if (!raw) return { tasks: [], raw: raw || "", error: "", reason: null };
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return {
          tasks: null,
          raw,
          error: "Données enregistrées illisibles — structure inattendue.",
          reason: REASONS.INVALID_STATE,
        };
      }
      const inspection = Core.inspectStoredTasks(parsed);
      if (!inspection.ok) {
        return {
          tasks: null,
          raw,
          error: "Données enregistrées suspectes — aucune modification n’a été appliquée. Exportez le brut pour le récupérer.",
          reason: REASONS.INVALID_STATE,
          detail: inspection,
        };
      }
      return { tasks: parsed.map((task) => ({ ...task })), raw, error: "", reason: null };
    } catch {
      return {
        tasks: null,
        raw,
        error: "Données enregistrées illisibles — contenu JSON invalide.",
        reason: REASONS.INVALID_STATE,
      };
    }
  }

  function isQuotaError(error) {
    if (!error) return false;
    return (
      error.name === "QuotaExceededError" ||
      error.code === 22 ||
      /quota|espace[^a-z]*plein/i.test(String(error.message || ""))
    );
  }

  function writeStore(nextTasks) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextTasks));
      return { ok: true, persisted: true, reason: null };
    } catch (error) {
      // B-08 : le motif est porté par writeStore lui-même ; il n'est jamais
      // requalifié plus haut en « verrou indisponible ».
      return {
        ok: false,
        persisted: false,
        reason: isQuotaError(error) ? REASONS.STORAGE_QUOTA : REASONS.STORAGE_UNAVAILABLE,
        error,
      };
    }
  }

  function saveFailedMessage() {
    return "Sauvegarde impossible — vos changements risquent d’être perdus.";
  }

  // Rendu de transaction : une exception de rendu ne peut pas requalifier
  // l'issue de la transaction (B-08). L'écriture éventuellement déjà faite
  // reste faite : ok === true ⇒ persisted === true est préservé.
  function safeRender() {
    try {
      render();
    } catch (error) {
      console.warn("Echec du rendu apres transaction", error);
    }
  }

  function committed(result) {
    return Boolean(result) && result.ok === true && result.persisted === true;
  }

  // BL-04-N1 : correspondance motif → message. Les seuls motifs publics ont
  // un message dédié ; tous les autres (internes) reçoivent le message
  // générique exact. Ce message ne dépend d'aucun état : il ne peut donc
  // jamais annoncer à tort une réussite.
  function failureMessage(reason) {
    if (reason === REASONS.BUSINESS_REFUSAL) {
      return "Action impossible : la tâche visée n’existe plus.";
    }
    if (reason === REASONS.STORAGE_QUOTA) {
      return "Stockage plein : exportez vos tâches, puis libérez de l’espace.";
    }
    if (reason === REASONS.INVALID_STATE) {
      return "Données enregistrées illisibles : action impossible.";
    }
    if (reason === REASONS.LOCK_UNAVAILABLE) {
      return "Action impossible : le verrou de stockage est indisponible.";
    }
    if (reason === REASONS.STORAGE_UNAVAILABLE) {
      return "Action impossible : la sauvegarde a échoué.";
    }
    return GENERIC_FAILURE_MESSAGE;
  }

  function announceCommitFailure(result) {
    announce(failureMessage(result && result.reason));
  }

  // BL-04-N1 : contrat de taxonomie exposé en lecture seule à la recette.
  // Table de constantes et fonction pure : aucun état, aucune écriture, aucune
  // action possible depuis cet objet.
  window.TodoReasons = Object.freeze({
    reasons: REASONS,
    publicReasons: PUBLIC_REASONS,
    genericMessage: GENERIC_FAILURE_MESSAGE,
    messageFor: failureMessage,
  });

  function guardAsync(label, promise) {
    if (!promise || typeof promise.catch !== "function") return promise;
    return promise.catch((error) => {
      console.warn(`Echec asynchrone (${label})`, error);
      announce("Action impossible : une erreur interne est survenue.");
      safeRender();
    });
  }

  function setStorageProblem(message) {
    // BL-04-N2 : pose ou met à jour le bandeau. Indépendant de memoryDivergent.
    storageError = message;
    storageBroken = true;
    storageMessage.textContent = message;
    storageBanner.hidden = false;
  }

  // BL-04-N2 : SEUL chemin de retrait du bandeau. Il n'est appelé qu'après une
  // réussite réellement persistée (commit, étape 8) ou après une réessai
  // confirmée. Aucun échec, aucune divergence ne passe par ici.
  function clearStorageProblem() {
    storageError = "";
    storageBroken = false;
    storageBanner.hidden = true;
  }

  function tasksEqual(left, right) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) {
      return false;
    }
    return left.every((task, index) => {
      const other = right[index];
      return (
        task.id === other.id &&
        task.text === other.text &&
        task.done === other.done &&
        task.createdAt === other.createdAt
      );
    });
  }

  function setMemoryDivergent(message) {
    // BL-04-N2 : la divergence ne fait que CHANGER LE TEXTE du bandeau.
    // Elle l'affiche s'il est masqué, mais ne peut jamais le supprimer, ni
    // empêcher un échec d'écriture de le mettre à jour ensuite.
    memoryDivergent = true;
    storageError = message;
    storageMessage.textContent = message;
    storageBanner.hidden = false;
  }

  async function commit(mutator, options = {}) {
    // R1 : Contrat transactionnel D1.
    // Ordre strict : verrou -> relecture -> divergence -> mutation ->
    // validation -> ecriture -> publication -> bandeau -> rendu.
    // Aucun fallback hors verrou. Aucun "mode memoire qui simule le succes".
    const validate =
      options && typeof options.validate === "function" ? options.validate : null;

    // DECISION 1 : Web Locks indisponible -> refus instantane.
    if (!navigator.locks || typeof navigator.locks.request !== "function") {
      return { ok: false, persisted: false, reason: REASONS.LOCK_UNAVAILABLE };
    }

    // 1. Demander l'acces au verrou et executer la transaction.
    try {
      const result = await navigator.locks.request(LOCK_NAME, async () => {
        // Tout le corps de transaction est enfermé : aucune erreur interne
        // (relecture, mutation, validation, écriture, rendu) ne doit être
        // requalifiée en « verrou indisponible » (B-08).
        try {
          // 2. Dans le callback du verrou, relire l'Etat courant du stockage.
          const latest = readStore();
          if (latest.tasks === null) {
            setStorageProblem(latest.error || "Lecture impossible.");
            safeRender();
            return {
              ok: false,
              persisted: false,
              reason: latest.reason || REASONS.STORAGE_UNAVAILABLE,
            };
          }
          const base = latest.tasks;

          // 3. B-07 : on repart d'un état neutre ; la détection suivante
          //    remet le drapeau à true seulement si une divergence existe.
          memoryDivergent = false;
          if (!tasksEqual(tasks, base)) {
            setMemoryDivergent("Divergence mémoire/stockage détectée en transaction.");
          }
          // Le mutateur travaille sur des copies. L'état canonique relu et
          // l'état publié ne changent pas tant que l'écriture n'a pas réussi.
          const working = base.map((task) => ({ ...task }));
          const publishBaseIfDivergent = () => {
            if (memoryDivergent) tasks = base;
          };

          // 4. Appliquer le mutateur sur cet Etat relu.
          let next;
          try {
            next = mutator(working);
          } catch (error) {
            // B-08 : un mutateur qui échoue n'est pas un problème de verrou.
            console.warn("Echec du mutateur de la transaction", error);
            publishBaseIfDivergent();
            safeRender();
            return { ok: false, persisted: false, reason: REASONS.MUTATOR_ERROR };
          }
          if (next === null) {
            // Refus métier explicite : aucun mutateur invalide, aucune écriture.
            publishBaseIfDivergent();
            safeRender();
            return { ok: false, persisted: false, reason: REASONS.BUSINESS_REFUSAL };
          }
          if (!Array.isArray(next)) {
            // BL-04-N1 : CONVERSION avant la sortie de commit(). Le code
            // interne « invalid-mutator » n'est jamais retourné : il est
            // journalisé puis requalifié en motif centralisé internal-error.
            console.warn(`Mutateur invalide de la transaction (${REASONS.INVALID_MUTATOR})`);
            publishBaseIfDivergent();
            safeRender();
            return { ok: false, persisted: false, reason: REASONS.INTERNAL_ERROR };
          }

          // 5. B-05 : garde de validation SOUS VERROU, avant toute écriture.
          if (validate) {
            let verdict = null;
            try {
              verdict = validate(base, next);
            } catch (error) {
              console.warn("Echec de la validation de la transaction", error);
              publishBaseIfDivergent();
              safeRender();
              return { ok: false, persisted: false, reason: REASONS.VALIDATION_FAILED };
            }
            if (verdict) {
              publishBaseIfDivergent();
              safeRender();
              return {
                ok: false,
                persisted: false,
                reason: verdict.reason || REASONS.VALIDATION_FAILED,
                detail: verdict.detail || null,
              };
            }
          }

          // 6. Sérialiser et écrire.
          const writeResult = writeStore(next);
          if (!writeResult.ok || !writeResult.persisted) {
            const reason =
              (writeResult && writeResult.reason) || REASONS.STORAGE_UNAVAILABLE;
            // BL-04-N2 : TOUTE écriture échouée pose ou met à jour le bandeau,
            // indépendamment de memoryDivergent. La divergence a pu changer le
            // texte plus tôt dans la transaction, mais elle ne peut jamais
            // empêcher l'échec d'écriture d'être signalé, ni supprimer le
            // bandeau.
            setStorageProblem(
              reason === REASONS.STORAGE_QUOTA
                ? "Stockage plein — la modification n’a pas été enregistrée. Exportez vos tâches pour les sécuriser."
                : saveFailedMessage()
            );
            // En cas de divergence, ne publier que l'état déjà persisté.
            publishBaseIfDivergent();
            safeRender();
            return { ok: false, persisted: false, reason };
          }

          // 7. B-01 : la publication n'a lieu qu'après persistance confirmee.
          //    L invariant D1-B : ok === true => persisted === true, sans exception.
          tasks = next;

          // 8. B-07 / BL-04-N2 : le bandeau n'est retiré QU'ICI, c'est-à-dire
          //    seulement après une réussite réellement persistée. Un succès en
          //    présence de divergence resynchronise mais conserve le bandeau ;
          //    un succès sans divergence relève le problème de sauvegarde
          //    antérieur. Aucun autre chemin du fichier ne masque le bandeau.
          if (memoryDivergent) {
            announce("Données resynchronisées depuis le stockage.");
          } else if (storageError) {
            clearStorageProblem();
          }

          // 9. Rendu : il ne peut pas modifier l'issue de la transaction.
          safeRender();
          // Le motif memory-divergent accompagne un succès persisté : il
          // signale une resynchronisation, jamais un échec d'écriture.
          return {
            ok: true,
            persisted: true,
            reason: memoryDivergent ? REASONS.MEMORY_DIVERGENT : null,
          };
        } catch (error) {
          // B-08 : échec interne authentifié, distinct du verrou.
          console.warn("Echec interne de la transaction de stockage", error);
          safeRender();
          return { ok: false, persisted: false, reason: REASONS.INTERNAL_ERROR };
        }
      });
      // Le résultat est celui renvoyé par le callback du verrou via la promesse.
      return result;
    } catch (error) {
      // L'acquisition du verrou a échoué : SEUL ce cas est « verrou ».
      // Aucun exécuteur de secours hors verrou.
      console.warn("Echec du verrou de stockage", error);
      return { ok: false, persisted: false, reason: REASONS.LOCK_UNAVAILABLE };
    }
  }

  function announce(message) {
    live.textContent = "";
    window.setTimeout(() => {
      live.textContent = message;
    }, 30);
  }

  function themeName(preference) {
    if (preference === "dark") return "Sombre";
    if (preference === "light") return "Clair";
    return "Auto";
  }

  function syncThemeButtons() {
    for (const button of themeOptions.querySelectorAll("[data-theme-choice]")) {
      const active = button.dataset.themeChoice === themePreference;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  }

  function selectTheme(preference, options = {}) {
    if (!Theme || !Theme.CHOICES.includes(preference)) return;
    themePreference = Theme.set(preference);
    syncThemeButtons();
    syncSettingsTheme();
    if (!options.quiet) announce(`Thème : ${themeName(themePreference)}.`);
  }

  function syncSettingsTheme() {
    for (const radio of settingsTheme.querySelectorAll('input[name="settings-theme"]')) {
      radio.checked = radio.value === themePreference;
    }
  }

  const ACCENT_NAMES = {
    indigo: "Indigo",
    ocean: "Océan",
    sapin: "Sapin",
    prune: "Prune",
    terracotta: "Terracotta",
    rose: "Rose",
  };

  function syncSettingsAccent() {
    for (const radio of settingsAccent.querySelectorAll('input[name="settings-accent"]')) {
      radio.checked = radio.value === settings.accent;
    }
  }

  function selectAccent(accent) {
    if (!Core.ACCENTS.includes(accent)) return;
    saveSettings({ ...settings, accent });
    syncSettingsAccent();
    announce(`Couleur d’accent : ${ACCENT_NAMES[accent]}.`);
  }

  const DENSITY_NAMES = {
    comfortable: "Confortable",
    compact: "Compact",
  };

  function syncSettingsAppearance() {
    for (const radio of settingsDensity.querySelectorAll('input[name="settings-density"]')) {
      radio.checked = radio.value === settings.density;
    }
    for (const radio of settingsFontScale.querySelectorAll('input[name="settings-font-scale"]')) {
      radio.checked = radio.value === String(settings.fontScale);
    }
    for (const radio of settingsAfterAdd.querySelectorAll('input[name="settings-after-add"]')) {
      radio.checked = radio.value === settings.afterAdd;
    }
    settingsShowProgress.checked = settings.showProgress;
    settingsConfirmDelete.checked = settings.confirmDelete;
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return Core.normalizeSettings(raw ? JSON.parse(raw) : null);
    } catch {
      return Core.normalizeSettings(null);
    }
  }

  function saveSettings(next) {
    settings = Core.normalizeSettings(next);
    persist(SETTINGS_KEY, JSON.stringify(settings));
    if (Theme && typeof Theme.applyAccent === "function") {
      Theme.applyAccent(settings.accent);
    }
    if (Theme && typeof Theme.applyAppearance === "function") {
      Theme.applyAppearance(settings);
    }
    render();
    return settings;
  }

  function syncSettingsInfo() {
    settingsVersion.textContent = APP_VERSION;
    settingsCount.textContent = String(tasks.length);

    let label = "OK";
    if (storageBroken) label = "Erreur d’écriture";
    else if (!storageAvailable()) label = "Indisponible";
    settingsStorage.textContent = label;
  }

  function setSettingsStatus(message) {
    settingsStatus.textContent = "";
    window.setTimeout(() => {
      settingsStatus.textContent = message;
    }, 30);
  }

  function showResetConfirm() {
    settingsReset.hidden = true;
    settingsResetConfirm.hidden = false;
    requestAnimationFrame(() => settingsResetCancel.focus({ preventScroll: true }));
  }

  function hideResetConfirm() {
    settingsResetConfirm.hidden = true;
    settingsReset.hidden = false;
  }

  function showSettingsUndo(message) {
    settingsUndo.hidden = false;
    settingsUndoText.textContent = message;
  }

  function hideSettingsUndo() {
    settingsUndo.hidden = true;
    resetSnapshot = null;
  }

  function resetSettings() {
    resetSnapshot = { theme: themePreference, settings: { ...settings } };
    hideResetConfirm();
    settingsReset.focus({ preventScroll: true });
    saveSettings(Core.SETTINGS_DEFAULTS);
    selectTheme("auto", { quiet: true });
    syncSettingsAccent();
    syncSettingsAppearance();
    syncSettingsInfo();
    setSettingsStatus("Réglages réinitialisés.");
    announce("Réglages réinitialisés.");
    showSettingsUndo("Réglages réinitialisés.");
  }

  function undoResetSettings() {
    if (!resetSnapshot) return;
    const snapshot = resetSnapshot;
    saveSettings(snapshot.settings);
    selectTheme(snapshot.theme, { quiet: true });
    syncSettingsAccent();
    syncSettingsAppearance();
    syncSettingsInfo();
    setSettingsStatus("Réinitialisation annulée.");
    announce("Réinitialisation annulée.");
    hideSettingsUndo();
    settingsReset.focus({ preventScroll: true });
  }

  function openSettings() {
    if (settingsDialog.open || confirmDialog.open) return;
    hideResetConfirm();
    hideSettingsUndo();
    syncSettingsTheme();
    syncSettingsAccent();
    syncSettingsAppearance();
    syncSettingsInfo();
    settingsDialog.showModal();
    requestAnimationFrame(() => settingsClose.focus({ preventScroll: true }));
  }

  function openShortcuts(trigger) {
    if (shortcutsDialog.open || confirmDialog.open) return;
    shortcutsReturnFocus = trigger instanceof HTMLElement ? trigger : null;
    shortcutsDialog.showModal();
    requestAnimationFrame(() => shortcutsClose.focus({ preventScroll: true }));
  }

  function sortOptions() {
    return Array.from(sortMenu.querySelectorAll("[data-sort]"));
  }

  function syncSortControl() {
    sortValue.textContent = SORT_LABELS[sort] || SORT_LABELS.manual;
    for (const option of sortOptions()) {
      const selected = option.dataset.sort === sort;
      option.classList.toggle("is-selected", selected);
      option.setAttribute("aria-selected", String(selected));
    }
  }

  function openSortMenu(fromEnd) {
    if (!sortMenu.hidden) return;
    closeMenu(false);
    sortMenu.hidden = false;
    sortTrigger.setAttribute("aria-expanded", "true");
    const options = sortOptions();
    const selected = options.find((option) => option.dataset.sort === sort);
    const target = fromEnd ? options[options.length - 1] : selected || options[0];
    if (target) target.focus({ preventScroll: true });
  }

  function closeSortMenu(focusTrigger) {
    if (sortMenu.hidden) return;
    sortMenu.hidden = true;
    sortTrigger.setAttribute("aria-expanded", "false");
    if (focusTrigger) sortTrigger.focus({ preventScroll: true });
  }

  function selectSort(value) {
    if (!SORTS.includes(value)) return;
    sort = value;
    persist(SORT_KEY, sort);
    closeSortMenu(true);
    render();
    announce(`Tri : ${SORT_LABELS[sort]}.`);
  }

  function truncate(text, max = 60) {
    const value = String(text);
    return value.length > max ? `${value.slice(0, max - 1)}…` : value;
  }

  function recordHistory(entry) {
    const item = {
      id: Core.makeId(),
      label: entry.label,
      inverse: entry.inverse,
      undone: false,
    };
    history.push(item);
    if (history.length > 25) history.shift();
    return item;
  }

  async function undoEntry(entryId) {
    const entry = history.find((item) => item.id === entryId && !item.undone);
    if (!entry) return;
    const result = await commit((current) => entry.inverse(current));
    if (!committed(result)) {
      announce("Annulation impossible : cette action ne peut plus être défaite.");
      return;
    }
    // result.persisted is always true when result.ok is true (invariant D1-B).
    entry.undone = true;
    if (toast.dataset.entryId === entry.id) hideToast();
    announce(`Annulé : ${entry.label}.`);
  }

  function undoLast() {
    for (let index = history.length - 1; index >= 0; index -= 1) {
      if (!history[index].undone) {
        return undoEntry(history[index].id);
      }
    }
    return null;
  }

  function startToastTimer(ms) {
    window.clearTimeout(toastTimer);
    toastRemaining = ms;
    toastStartedAt = Date.now();
    if (ms > 0) toastTimer = window.setTimeout(hideToast, ms);
  }

  function pauseToast() {
    if (toast.hidden || toastPaused) return;
    toastPaused = true;
    window.clearTimeout(toastTimer);
    toastRemaining = Math.max(0, toastRemaining - (Date.now() - toastStartedAt));
  }

  function resumeToast() {
    if (!toastPaused) return;
    toastPaused = false;
    if (toastRemaining <= 0) {
      hideToast();
      return;
    }
    toastStartedAt = Date.now();
    toastTimer = window.setTimeout(hideToast, toastRemaining);
  }

  function hideToast() {
    toast.classList.remove("is-visible");
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      toast.hidden = true;
      onToastAction = null;
      toast.dataset.entryId = "";
    }, 200);
    toastPaused = false;
  }

  function showToast(message, actionLabel, action, entryId, duration = 8000) {
    if (!toast.hidden && onToastAction && !action) return;
    window.clearTimeout(toastTimer);
    window.clearTimeout(hideTimer);
    toastText.textContent = message;
    onToastAction = action || null;
    toastAction.hidden = !actionLabel;
    toastAction.textContent = actionLabel || "";
    toast.hidden = false;
    toastPaused = false;
    toast.dataset.entryId = entryId || "";
    requestAnimationFrame(() => toast.classList.add("is-visible"));
    startToastTimer(duration);
  }

  function showFormError(message) {
    formError.textContent = message;
    formError.hidden = false;
    input.classList.add("is-invalid");
    window.setTimeout(() => input.classList.remove("is-invalid"), 400);
  }

  function clearFormError() {
    formError.hidden = true;
    formError.textContent = "";
  }

  async function addTask(text) {
    // B-05 : aucun test de doublon hors verrou. Le contrôle est réalisé par
    // validate() sous le verrou, sur l'état relu du stockage.

    const task = {
      id: Core.makeId(),
      text,
      done: false,
      createdAt: Date.now(),
    };

    if (settings.afterAdd === "show-all" && filter === "done") {
      filter = "all";
      persist(FILTER_KEY, filter);
    }

    const result = await commit((current) => [task, ...current], {
      // B-05 : le doublon est tranché SOUS VERROU sur l'état relu, pas sur
      // la mémoire locale qui peut être en retard sur un autre onglet.
      validate: (base, next) => {
        const key = Core.normalizeForSearch(text);
        const duplicate = next.some(
          (item) => item.id !== task.id && Core.normalizeForSearch(item.text) === key
        );
        return duplicate
          ? { reason: REASONS.BUSINESS_REFUSAL, detail: "duplicate" }
          : null;
      },
    });
    if (!committed(result)) {
      if (
        result &&
        result.reason === REASONS.BUSINESS_REFUSAL &&
        result.detail === "duplicate"
      ) {
        showFormError("Cette tâche existe déjà.");
        input.select();
      } else {
        announceCommitFailure(result);
      }
      return false;
    }

    recordHistory({
      label: `Ajout de « ${truncate(text, 30)} »`,
      inverse: (current) => current.filter((item) => item.id !== task.id),
    });

    if (settings.afterAdd === "stay" && filter === "done") {
      showToast("Ajoutée, mais masquée par le filtre Terminées.", null, null, null, 6000);
      announce(`Tâche ajoutée, mais masquée par le filtre Terminées : ${text}`);
    } else {
      announce(`Tâche ajoutée : ${text}`);
    }
    return true;
  }

  async function toggleTask(id) {
    // BL-03 : l'état cible est calculé depuis l'état relu SOUS VERROU. Un
    // snapshot mémoire antérieur ne peut ni écraser une bascule concurrente
    // ni produire un inverse d'annulation faux.
    let before = null;
    let nextDone = null;

    const result = await commit((current) => {
      const target = current.find((task) => task.id === id);
      if (!target) return null;
      before = { ...target };
      nextDone = !target.done;
      return current.map((task) => (task.id === id ? { ...task, done: nextDone } : task));
    });
    if (!committed(result)) {
      if (result && result.reason === REASONS.BUSINESS_REFUSAL) {
        announce("Cette tâche n’existe plus dans le stockage.");
        refreshFromStorage();
        return;
      }
      announceCommitFailure(result);
      return;
    }

    recordHistory({
      label: nextDone
        ? `Tâche terminée : « ${truncate(before.text, 30)} »`
        : `Tâche à faire : « ${truncate(before.text, 30)} »`,
      inverse: (current) =>
        current.map((task) => (task.id === id ? { ...task, done: before.done } : task)),
    });
    announce(nextDone ? `Terminée : ${before.text}` : `À faire : ${before.text}`);
  }

  function askConfirm({ title, note, confirmLabel, onConfirm, returnFocus }) {
    pendingConfirm = { onConfirm, returnFocus };
    confirmTitle.textContent = title;
    confirmNote.textContent = note;
    confirmYes.textContent = confirmLabel;
    confirmDialog.returnValue = "";
    confirmDialog.showModal();
    requestAnimationFrame(() => confirmNo.focus({ preventScroll: true }));
  }

  function deleteTask(id) {
    const task = tasks.find((entry) => entry.id === id);
    if (!task) return;

    if (!settings.confirmDelete) {
      guardAsync("suppression", performDelete(id));
      return;
    }

    const menuButton = list.querySelector(`.item[data-id="${cssEscape(id)}"] .item__more`);
    askConfirm({
      title: `Supprimer « ${truncate(task.text)} » ?`,
      note: "Cette action peut être annulée juste après.",
      confirmLabel: "Supprimer",
      onConfirm: () => performDelete(id),
      returnFocus: menuButton,
    });
  }

  async function performDelete(id) {
    // BL-03 : la tâche supprimée et son index sont capturés sous verrou.
    let removed = null;
    let removedIndex = -1;

    const result = await commit((current) => {
      const index = current.findIndex((task) => task.id === id);
      if (index === -1) return null;
      removed = { ...current[index] };
      removedIndex = index;
      return current.filter((task) => task.id !== id);
    });
    if (!committed(result)) {
      if (result && result.reason === REASONS.BUSINESS_REFUSAL) {
        announce("Cette tâche n’existe plus dans le stockage.");
        refreshFromStorage();
        return;
      }
      announceCommitFailure(result);
      return;
    }

    const entry = recordHistory({
      label: `Suppression de « ${truncate(removed.text, 30)} »`,
      inverse: (current) => Core.insertAt(current, removed, removedIndex),
    });

    announce(`Tâche supprimée : ${removed.text}. Ctrl+Z pour annuler.`);
    showToast(
      `« ${truncate(removed.text)} » supprimée.`,
      "Annuler",
      () => undoEntry(entry.id),
      entry.id
    );
  }

  async function performClearDone() {
    // BL-03 : les tâches réellement supprimées, leur ordre et leur index sont
    // déterminés sous verrou sur l'état relu. L'historique d'annulation décrit
    // donc exactement ce qui a été retiré, sans snapshot mémoire périmé.
    let removed = [];

    const result = await commit((current) => {
      const targets = [];
      current.forEach((task, index) => {
        if (task.done) targets.push({ task: { ...task }, index });
      });
      if (targets.length === 0) {
        removed = [];
        return null;
      }
      removed = targets;
      return current.filter((task) => !task.done);
    });
    if (!committed(result)) {
      if (result && result.reason === REASONS.BUSINESS_REFUSAL) {
        announce("Aucune tâche terminée à effacer dans le stockage.");
        refreshFromStorage();
        return;
      }
      announceCommitFailure(result);
      return;
    }

    const entry = recordHistory({
      label: `Effacement de ${Core.plural(removed.length, "tâche terminée", "tâches terminées")}`,
      inverse: (current) => {
        let next = current.slice();
        for (const item of removed.slice().sort((a, b) => a.index - b.index)) {
          next = Core.insertAt(next, item.task, item.index);
        }
        return next;
      },
    });

    const label = Core.plural(removed.length, "tâche effacée", "tâches effacées");
    announce(`${label}. Ctrl+Z pour annuler.`);
    showToast(`${label}.`, "Annuler", () => undoEntry(entry.id), entry.id);

    if (clearDone.hidden) input.focus({ preventScroll: true });
    else clearDone.focus({ preventScroll: true });
  }

  function canReorder() {
    return sort === "manual" && filter === "all" && !query.trim();
  }

  async function moveTaskTo(dragged, target, after) {
    if (!canReorder()) return;
    // BL-03 : l'ordre d'annulation est lui aussi capturé sous verrou.
    let beforeIds = null;
    const result = await commit((current) => {
      beforeIds = current.map((task) => task.id);
      return Core.moveTask(current, dragged, target, after);
    });
    if (!committed(result)) {
      announceCommitFailure(result);
      return;
    }
    recordHistory({
      label: "Déplacement d’une tâche",
      inverse: (current) => Core.reorderByIds(current, beforeIds),
    });
    const element = list.querySelector(`.item[data-id="${cssEscape(dragged)}"]`);
    const sectionList = element ? element.closest(".list") : null;
    const siblings = sectionList ? Array.from(sectionList.querySelectorAll(".item")) : [];
    const position = element ? siblings.indexOf(element) : -1;
    announce(
      position >= 0
        ? `Déplacée en position ${position + 1} sur ${siblings.length}.`
        : "Tâche déplacée."
    );
  }

  async function moveWithinSection(item, direction) {
    const sectionList = item.closest(".list");
    if (!sectionList) return;
    const items = Array.from(sectionList.querySelectorAll(".item"));
    const index = items.indexOf(item);
    const neighbor = items[index + direction];
    if (!neighbor) {
      announce(
        direction < 0
          ? "Déjà en première position de cette section."
          : "Déjà en dernière position de cette section."
      );
      return;
    }
    await moveTaskTo(item.dataset.id, neighbor.dataset.id, direction > 0);
  }

  function refreshFromStorage() {
    if (storageBroken) return;
    const latest = readStore();
    if (latest.tasks) {
      // B-07 : détecter divergence entre mémoire et stockage
      if (!tasksEqual(tasks, latest.tasks)) {
        setMemoryDivergent("Divergence mémoire/stockage détectée — réinitialisation.");
        // Source canonique : le stockage l'emporte ; on resynchronise.
        tasks = latest.tasks;
        pendingStorageRefresh = false;
      }
    }
    else if (latest.error) setStorageProblem(latest.error);
    pendingStorageRefresh = false;
  }

  async function performSaveEdit() {
    if (!editingId) {
      return { ok: false, persisted: false, reason: REASONS.NO_EDIT_IN_PROGRESS };
    }
    const id = editingId;
    const editor = list.querySelector(
      `.item[data-id="${cssEscape(id)}"] .item__editor`
    );
    // BL-05 : valeur ET révision du brouillon sont capturées au démarrage de
    // la sauvegarde. Le brouillon n'est retenu que s'il appartient bien à la
    // tâche en cours d'édition (vérification de l'id de tâche).
    const revision = editRevision;
    const draft = editDraft.id === id ? editDraft.value : null;
    const raw = draft !== null ? draft : editor ? editor.value : "";
    const value = raw.trim();

    if (!value) {
      editError = { id, message: "Le texte ne peut pas être vide." };
      return { ok: false, persisted: false, reason: REASONS.INVALID_VALUE };
    }

    // B-06 : l'ancien texte est capturé dans la closure du mutateur, sous
    // verrou, pour construire l'entrée d'annulation correspondante.
    let previousText = null;

    const result = await commit(
      (current) => {
        const idx = current.findIndex((item) => item.id === id);
        if (idx === -1) return current;
        previousText = current[idx].text;
        current[idx].text = value;
        return current;
      },
      {
        // B-05 : doublon et tâche absente sont tranchés SOUS VERROU sur
        // l'état relu du stockage, avant toute écriture.
        validate: (base, next) => {
          const target = next.find((item) => item.id === id);
          if (!target) {
            return { reason: REASONS.BUSINESS_REFUSAL, detail: "task-not-found" };
          }
          const key = Core.normalizeForSearch(value);
          const duplicate = next.some(
            (item) => item.id !== id && Core.normalizeForSearch(item.text) === key
          );
          return duplicate
            ? { reason: REASONS.BUSINESS_REFUSAL, detail: "duplicate" }
            : null;
        },
      }
    );

    if (!committed(result)) {
      const reason = (result && result.reason) || REASONS.STORAGE_UNAVAILABLE;
      if (reason === REASONS.BUSINESS_REFUSAL && result.detail === "duplicate") {
        editError = { id, message: "Cette tâche existe déjà." };
      } else if (
        reason === REASONS.BUSINESS_REFUSAL &&
        result.detail === "task-not-found"
      ) {
        // La tâche n'existe plus : on referme l'édition sans rien inventer.
        editingId = null;
        editDraft = { id: null, value: "" };
        editError = null;
        pendingStorageRefresh = false;
      } else if (reason !== REASONS.INVALID_VALUE) {
        // B-03 : l'échec est annoncé. Le bandeau est posé par commit (B-02)
        // et la saisie reste en place pour permettre une nouvelle tentative.
        announce(EDIT_SAVE_FAILED_MESSAGE);
      }
      safeRender();
      return { ok: false, persisted: false, reason };
    }

    // B-06 : une édition persistée devient annulable par Ctrl+Z.
    if (previousText !== null && previousText !== value) {
      recordHistory({
        label: `Modification de « ${truncate(previousText, 30)} »`,
        inverse: (current) =>
          current.map((item) => (item.id === id ? { ...item, text: previousText } : item)),
      });
    }

    // BL-05 : la valeur persistée correspond à la révision capturée au
    // démarrage de cette sauvegarde.
    editSavedRevision = revision;

    // B-01 : la publication a été faite par commit lui-même, uniquement
    // après persistance confirmée. On ne republie jamais un état stale.
    // BL-05 : l'éditeur ne se referme qu'après persistance de la DERNIÈRE
    // révision du brouillon. Une saisie survenue pendant la sauvegarde laisse
    // le brouillon ouvert : runEditSaveLoop() enchaîne alors une écriture
    // séquentielle suivante avec la valeur la plus récente.
    if (editDraft.id === id && editRevision === revision) {
      editingId = null;
      editDraft = { id: null, value: "" };
      editError = null;
      pendingStorageRefresh = false;
    }
    return { ok: true, persisted: true, reason: null };
  }

  // BL-05 : sauvegarde séquentielle du brouillon. Chaque écriture attend la
  // précédente — aucune écriture concurrente non sérialisée — et la boucle ne
  // s'arrête que lorsque la dernière révision est persistée, que l'édition est
  // terminée, ou que la sauvegarde a échoué (l'échec n'est jamais relancé
  // automatiquement : il reste visible et relançable par l'utilisateur).
  async function runEditSaveLoop() {
    let result = await performSaveEdit();
    while (
      result &&
      result.ok === true &&
      editingId &&
      editRevision !== editSavedRevision
    ) {
      result = await performSaveEdit();
    }
    return result;
  }

  function saveEditSync() {
    // BL-05 : un seul enregistrement d'édition en vol. Enter, focusout, clic
    // sur Enregistrer ou pointerdown partagent la même promesse ; les
    // doubles événements ne produisent donc jamais deux écritures.
    if (!editSaveInFlight) {
      editSaveInFlight = runEditSaveLoop().finally(() => {
        editSaveInFlight = null;
      });
    }
    return editSaveInFlight;
  }

  async function startEdit(task) {
    if (editingId) {
      const result = await saveEditSync();
      if (result.ok === false) {
        render();
        requestAnimationFrame(() => {
          const editor = list.querySelector(
            `.item[data-id="${cssEscape(editingId)}"] .item__editor`
          );
          if (editor) editor.focus({ preventScroll: true });
        });
        return;
      }
    }
    editingId = task.id;
    editDraft = { id: task.id, value: task.text };
    editError = null;
    openMenuId = null;
    render();
    requestAnimationFrame(() => {
      const editor = list.querySelector(
        `.item[data-id="${cssEscape(task.id)}"] .item__editor`
      );
      if (editor) {
        editor.focus({ preventScroll: true });
        editor.select();
      }
    });
  }

  function cancelEdit() {
    editingId = null;
    editDraft = { id: null, value: "" };
    editError = null;
    if (pendingStorageRefresh) refreshFromStorage();
    render();
  }

  async function commitEdit() {
    const result = await saveEditSync();
    if (pendingStorageRefresh) refreshFromStorage();
    safeRender();
    // B-04 : on teste la valeur booléenne, jamais l'objet résultat.
    if (result && result.ok === false && editError) {
      const editor = list.querySelector(
        `.item[data-id="${cssEscape(editError.id)}"] .item__editor`
      );
      if (editor) editor.focus({ preventScroll: true });
    }
  }

  function appendHighlighted(element, text) {
    const needle = Core.normalizeForSearch(query.trim());
    element.textContent = "";
    if (!needle) {
      element.textContent = text;
      return;
    }

    const normalized = [];
    const map = [];
    for (let index = 0; index < text.length; index += 1) {
      const pieces = Core.normalizeForSearch(text[index]);
      for (const piece of pieces) {
        normalized.push(piece);
        map.push(index);
      }
    }
    const haystack = normalized.join("");

    let found = haystack.indexOf(needle);
    if (found === -1) {
      element.textContent = text;
      return;
    }

    let cursor = 0;
    while (found !== -1) {
      const start = map[found];
      const end = map[found + needle.length - 1] + 1;
      if (start > cursor) element.append(text.slice(cursor, start));
      const mark = document.createElement("mark");
      mark.textContent = text.slice(start, end);
      element.append(mark);
      cursor = end;
      found = haystack.indexOf(needle, found + needle.length);
    }
    if (cursor < text.length) element.append(text.slice(cursor));
  }

  function makeIconButton(className, label, focusRole, innerHTML) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.dataset.focusRole = focusRole;
    button.setAttribute("aria-label", label);
    button.innerHTML = innerHTML;
    return button;
  }

  function buildItem(task, position, sectionSize) {
    const isEditing = task.id === editingId;
    const li = document.createElement("li");
    li.className = "item" + (task.done ? " is-done" : "") + (isEditing ? " is-editing" : "");
    li.dataset.id = task.id;
    li.draggable = canReorder() && !isEditing;

    const handle = document.createElement("span");
    handle.className = "item__handle" + (canReorder() ? "" : " is-locked");
    handle.setAttribute("aria-hidden", "true");
    handle.textContent = "⠿";

    const check = document.createElement("button");
    check.type = "button";
    check.className = "item__check";
    check.dataset.focusRole = "check";
    check.setAttribute("aria-pressed", String(task.done));
    check.setAttribute(
      "aria-label",
      task.done ? `Marquer à faire : ${task.text}` : `Marquer terminée : ${task.text}`
    );
    check.disabled = isEditing;
    const checkVisual = document.createElement("span");
    checkVisual.className = "item__check-visual";
    checkVisual.innerHTML = CHECK_ICON;
    check.append(checkVisual);

    const body = document.createElement("div");
    body.className = "item__body";

    if (isEditing) {
      const row = document.createElement("div");
      row.className = "item__edit-row";

      const editor = document.createElement("input");
      editor.className = "item__editor";
      editor.type = "text";
      editor.maxLength = 120;
      editor.value = editDraft.id === task.id ? editDraft.value : task.text;
      editor.setAttribute("aria-label", "Modifier la tâche");
      editor.dataset.focusRole = "editor";

      const save = makeIconButton(
        "icon-button item__edit-save",
        "Enregistrer la modification",
        "edit-save",
        CHECK_ICON
      );
      const cancel = makeIconButton(
        "icon-button item__edit-cancel",
        "Annuler la modification",
        "edit-cancel",
        '<span aria-hidden="true">✕</span>'
      );

      row.append(editor, save, cancel);

      const error = document.createElement("p");
      error.className = "item__error";
      error.setAttribute("role", "alert");
      if (editError && editError.id === task.id) {
        error.textContent = editError.message;
      } else {
        error.hidden = true;
      }

      body.append(row, error);

      editor.addEventListener("input", () => {
        // BL-05 : seule une modification RÉELLE du brouillon crée une
        // nouvelle révision. C'est elle qui signale, en fin de sauvegarde,
        // qu'une saisie est survenue pendant l'attente du verrou.
        if (editDraft.id !== task.id || editDraft.value !== editor.value) {
          editRevision += 1;
        }
        editDraft = { id: task.id, value: editor.value };
        if (editError && editError.id === task.id) {
          editError = null;
          error.hidden = true;
          error.textContent = "";
        }
      });

      editor.addEventListener("keydown", async (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          await guardAsync("validation de l’édition", commitEdit());
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          cancelEdit();
        }
      });

      save.addEventListener("click", async () => {
        await guardAsync("validation de l’édition", commitEdit());
      });
      cancel.addEventListener("click", cancelEdit);

      li.addEventListener("focusout", (event) => {
        if (editingId !== task.id) return;
        const next = event.relatedTarget;
        if (next && li.contains(next)) return;
        window.setTimeout(async () => {
          if (editingId !== task.id) return;
          try {
            const result = await saveEditSync();
            if (pendingStorageRefresh) refreshFromStorage();
            safeRender();
            // B-04 : test booléen explicite sur l'objet résultat.
            if (result && result.ok === false && editError) {
              const editor = list.querySelector(
                `.item[data-id="${cssEscape(editError.id)}"] .item__editor`
              );
              if (editor) editor.focus({ preventScroll: true });
            }
          } catch (error) {
            console.warn("Echec de la sauvegarde à la perte de focus", error);
            announce("Sauvegarde impossible : une erreur interne est survenue.");
            safeRender();
          }
        }, 0);
      });
    } else {
      const text = document.createElement("span");
      text.className = "item__text";
      text.dataset.focusRole = "text";
      text.tabIndex = -1;
      text.title = "Double-clic pour modifier";
      appendHighlighted(text, task.text);

      const when = document.createElement("span");
      when.className = "item__date";
      when.textContent = Core.formatDate(task.createdAt);

      body.append(text, when);
    }

    li.append(handle, check, body);

    if (!isEditing) {
      const actions = document.createElement("div");
      actions.className = "item__actions";

      const edit = makeIconButton(
        "icon-button item__edit",
        `Modifier : ${task.text}`,
        "edit",
        PENCIL_ICON
      );

      const more = document.createElement("button");
      more.type = "button";
      more.className = "icon-button item__more";
      more.dataset.focusRole = "more";
      more.setAttribute("aria-label", `Actions pour : ${task.text}`);
      more.setAttribute("aria-haspopup", "menu");
      more.setAttribute("aria-expanded", "false");
      more.setAttribute("aria-controls", `menu-${task.id}`);
      more.textContent = "⋯";

      actions.append(edit, more);
      li.append(actions);

      const menu = document.createElement("div");
      menu.className = "item__menu";
      menu.id = `menu-${task.id}`;
      menu.setAttribute("role", "menu");
      menu.setAttribute("aria-label", `Actions pour « ${task.text} »`);
      menu.hidden = true;

      const disabledReorder = !canReorder();
      const atStart = Number.isInteger(position) && position <= 0;
      const atEnd = Number.isInteger(sectionSize) && position >= sectionSize - 1;
      const upDisabled = disabledReorder || atStart;
      const downDisabled = disabledReorder || atEnd;
      const reorderTitle = disabledReorder
        ? "Disponible en vue Toutes, sans recherche, tri Mon ordre."
        : "";

      const up = document.createElement("button");
      up.type = "button";
      up.setAttribute("role", "menuitem");
      up.dataset.action = "up";
      up.dataset.focusRole = "menu-action";
      up.textContent = "Monter";
      up.disabled = upDisabled;
      if (reorderTitle) up.title = reorderTitle;

      const down = document.createElement("button");
      down.type = "button";
      down.setAttribute("role", "menuitem");
      down.dataset.action = "down";
      down.dataset.focusRole = "menu-action";
      down.textContent = "Descendre";
      down.disabled = downDisabled;
      if (reorderTitle) down.title = reorderTitle;

      const remove = document.createElement("button");
      remove.type = "button";
      remove.setAttribute("role", "menuitem");
      remove.dataset.action = "delete";
      remove.dataset.focusRole = "menu-action";
      remove.className = "is-danger";
      remove.textContent = "Supprimer";

      menu.append(up, down, remove);
      li.append(menu);

      menu.addEventListener("focusout", (event) => {
        if (openMenuId !== task.id) return;
        const next = event.relatedTarget;
        if (next && (menu.contains(next) || next.closest(".item__more"))) return;
        closeMenu(false);
      });
    }

    return li;
  }

  function buildSection(key, label, items) {
    const section = document.createElement("section");
    section.className = "group";
    section.dataset.group = key;

    const heading = document.createElement("h2");
    heading.className = "group__heading";

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "group__toggle";
    toggle.dataset.group = key;
    toggle.dataset.focusRole = "group-toggle";
    toggle.id = `group-${key}-toggle`;
    const collapsed = Boolean(groupsCollapsed[key]);
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggle.setAttribute("aria-controls", `group-${key}-list`);

    const icon = document.createElement("span");
    icon.className = "group__icon";
    icon.innerHTML = CHEVRON_ICON;

    const text = document.createElement("span");
    text.className = "group__label";
    text.textContent = label;

    const count = document.createElement("span");
    count.className = "group__count";
    count.textContent = String(items.length);

    toggle.append(icon, text, count);
    heading.append(toggle);
    section.append(heading);

    const ul = document.createElement("ul");
    ul.className = "list";
    ul.id = `group-${key}-list`;
    ul.setAttribute("aria-labelledby", toggle.id);
    ul.hidden = collapsed;
    ul.append(...items.map((task, index) => buildItem(task, index, items.length)));
    section.append(ul);

    return section;
  }

  function buildListContent(shown) {
    if (query.trim() || filter !== "all") {
      const section = document.createElement("section");
      section.className = "group group--flat";
      const ul = document.createElement("ul");
      ul.className = "list";
      ul.append(...shown.map((task, index) => buildItem(task, index, shown.length)));
      section.append(ul);
      return [section];
    }

    const active = shown.filter((task) => !task.done);
    const done = shown.filter((task) => task.done);
    const sections = [];
    if (active.length > 0) sections.push(buildSection("active", "À faire", active));
    if (done.length > 0) sections.push(buildSection("done", "Terminées", done));
    return sections;
  }

  function captureFocus() {
    const active = document.activeElement;
    if (!active || !(active instanceof HTMLElement) || !list.contains(active)) return null;
    const item = active.closest(".item");
    const group = active.closest(".group__toggle");
    return {
      id: item ? item.dataset.id : null,
      group: group ? group.dataset.group : null,
      role: active.dataset.focusRole || null,
      oldIds: Array.from(list.querySelectorAll(".item")).map((element) => element.dataset.id),
    };
  }

  function findByRole(id, role) {
    if (!id) return null;
    const item = list.querySelector(`.item[data-id="${cssEscape(id)}"]`);
    if (!item) return null;
    if (role) {
      const control = item.querySelector(`[data-focus-role="${cssEscape(role)}"]`);
      if (control) return control;
    }
    return item.querySelector('[data-focus-role="check"]') || item;
  }

  function restoreFocus(snapshot) {
    if (!snapshot) return;

    if (snapshot.role === "group-toggle" && snapshot.group) {
      const toggle = list.querySelector(
        `.group__toggle[data-group="${cssEscape(snapshot.group)}"]`
      );
      if (toggle) {
        toggle.focus({ preventScroll: true });
        return;
      }
    }

    let role = snapshot.role;
    if (role === "edit") role = "editor";
    if (role === "text" && editingId) role = "editor";
    if (role === "editor" || role === "edit-save" || role === "edit-cancel") {
      role = editingId ? "editor" : "text";
    }
    if (role === "menu-action") role = "more";

    let target = findByRole(snapshot.id, role);

    if (!target) {
      const index = snapshot.oldIds.indexOf(snapshot.id);
      if (index !== -1) {
        for (let next = index + 1; next < snapshot.oldIds.length; next += 1) {
          target = findByRole(snapshot.oldIds[next], "check");
          if (target) break;
        }
        if (!target) {
          for (let previous = index - 1; previous >= 0; previous -= 1) {
            target = findByRole(snapshot.oldIds[previous], "check");
            if (target) break;
          }
        }
      }
    }

    if (!target && snapshot.id) target = findByRole(snapshot.id, "text");

    if (target) target.focus({ preventScroll: true });
    else if (snapshot.oldIds.length > 0) input.focus({ preventScroll: true });
  }

  function render() {
    const snapshot = captureFocus();
    openMenuId = null;

    list.classList.remove("list--refresh");
    void list.offsetWidth;
    list.classList.add("list--refresh");

    const shown = Core.visibleTasks(tasks, { sort, filter, query });
    const totals = Core.counts(tasks, query);
    const hasQuery = Boolean(query.trim());

    for (const button of filters.querySelectorAll(".filters__button")) {
      const key = button.dataset.filter;
      const active = key === filter;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
      const count = button.querySelector(".filters__count");
      if (count) count.textContent = String(totals[key] || 0);
    }

    syncSortControl();
    const reorderBlocked = sort === "manual" && (filter !== "all" || hasQuery);
    sortNote.hidden = sort === "manual" && !reorderBlocked;
    if (sort !== "manual") {
      sortNoteText.textContent = "Le réordonnancement est disponible dans le tri « Mon ordre ».";
      sortReset.hidden = false;
    } else if (reorderBlocked) {
      sortNoteText.textContent =
        "Le réordonnancement est disponible dans la vue « Toutes », sans recherche.";
      sortReset.hidden = true;
    }

    if (search.value !== query) search.value = query;
    searchClear.hidden = !hasQuery;

    const status = hasQuery
      ? `${Core.plural(shown.length, "résultat", "résultats")} pour « ${query.trim()} »`
      : "";
    if (searchStatus.textContent !== status) searchStatus.textContent = status;

    list.replaceChildren(...buildListContent(shown));

    if (shown.length > 0) {
      empty.hidden = true;
    } else {
      empty.hidden = false;
      if (tasks.length === 0) {
        emptyText.textContent = "Aucune tâche pour le moment.";
        emptySub.textContent = "Ajoutez-en une ci-dessus.";
      } else if (hasQuery) {
        emptyText.textContent = `Aucun résultat pour « ${query.trim()} ».`;
        emptySub.textContent = "Essayez un autre terme ou effacez la recherche.";
      } else if (filter === "active") {
        emptyText.textContent = "Tout est fait.";
        emptySub.textContent = "Bravo, aucune tâche en attente.";
      } else if (filter === "done") {
        emptyText.textContent = "Aucune tâche terminée.";
        emptySub.textContent = "Cochez une tâche pour la voir ici.";
      } else {
        emptyText.textContent = "Aucune tâche à afficher.";
        emptySub.textContent = "Modifiez le filtre ou la recherche.";
      }
    }

    const total = tasks.length;
    const done = tasks.filter((task) => task.done).length;
    const left = total - done;

    counter.textContent =
      total === 0
        ? "0 tâche"
        : `${Core.plural(total, "tâche", "tâches")} · ${left} à faire`;

    clearDone.hidden = done === 0;

    progress.hidden = total === 0 || !settings.showProgress;
    const percent =
      total === 0 ? 0 : done === total ? 100 : Math.floor((done / total) * 100);
    progressBar.value = percent;
    progressBar.textContent = `${percent} %`;
    progressLabel.textContent = `${percent} %`;

    document.title =
      total === 0
        ? "Mes tâches"
        : left === 0
          ? "Tout est fait · Mes tâches"
          : `${left} à faire · Mes tâches`;

    try {
      if (typeof navigator.setAppBadge === "function") {
        const result =
          left > 0
            ? navigator.setAppBadge(left)
            : typeof navigator.clearAppBadge === "function"
              ? navigator.clearAppBadge()
              : null;
        if (result && typeof result.catch === "function") result.catch(() => {});
      }
    } catch {
      // API optionnelle.
    }

    restoreFocus(snapshot);
  }

  function updateHeaderDate() {
    const now = new Date();
    const raw = now.toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    dateEl.textContent = raw.charAt(0).toUpperCase() + raw.slice(1);

    window.clearTimeout(dateTimer);
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      5
    );
    dateTimer = window.setTimeout(() => {
      updateHeaderDate();
      render();
    }, Math.max(1000, nextMidnight.getTime() - now.getTime()));
  }

  function exportTasks() {
    const stored = readStore();
    const raw = stored.raw;
    if (stored.tasks === null && raw === null) {
      const message = "Export impossible : le stockage n'est pas lisible.";
      setStorageProblem(message);
      announce(message);
      return false;
    }
    const exportingRaw = stored.tasks === null && typeof raw === "string" && raw.length > 0;
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      tasks: exportingRaw ? undefined : tasks,
    };
    const content = exportingRaw ? raw : JSON.stringify(payload, null, 2);
    const blob = new Blob([content], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const date = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = exportingRaw ? `taches-brut-${date}.json` : `taches-${date}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce(exportingRaw ? "Export brut des tâches téléchargé." : "Export des tâches téléchargé.");
    return true;
  }

  function readFileText(file) {
    if (typeof file.text === "function") return file.text();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result == null ? "" : reader.result));
      reader.onerror = () => reject(reader.error || new Error("Lecture impossible"));
      reader.readAsText(file);
    });
  }

  function resetImportPanel() {
    pendingImport = null;
    pendingReplace = false;
    settingsImportFile.value = "";
    settingsImportPanel.hidden = true;
    settingsImportSummary.hidden = false;
    settingsImportSummary.textContent = "";
    settingsImportMerge.hidden = false;
    settingsImportMerge.disabled = false;
    settingsImportMerge.textContent = "Fusionner";
    settingsImportReplace.hidden = false;
    settingsImportReplace.disabled = false;
    settingsImportReplace.textContent = "Remplacer";
    settingsImportWarning.hidden = true;
    settingsImportError.hidden = true;
    settingsImportError.textContent = "";
  }

  function closeImportPanel(focus) {
    resetImportPanel();
    if (focus) settingsImport.focus({ preventScroll: true });
  }

  function showImportError(message) {
    pendingImport = null;
    pendingReplace = false;
    settingsImportFile.value = "";
    settingsImportPanel.hidden = false;
    settingsImportSummary.hidden = true;
    settingsImportMerge.hidden = true;
    settingsImportReplace.hidden = true;
    settingsImportWarning.hidden = true;
    settingsImportError.textContent = message;
    settingsImportError.hidden = false;
    announce(message);
    setSettingsStatus(message);
    settingsImportCancel.focus({ preventScroll: true });
  }

  function showImportPanel(added, ignored) {
    settingsImportPanel.hidden = false;
    settingsImportSummary.hidden = false;
    settingsImportMerge.hidden = false;
    settingsImportReplace.hidden = false;
    settingsImportMerge.disabled = false;
    settingsImportReplace.disabled = false;
    settingsImportMerge.textContent = added > 0 ? `Fusionner (${added})` : "Fusionner";
    settingsImportReplace.textContent = "Remplacer";
    settingsImportWarning.hidden = true;
    settingsImportError.hidden = true;
    settingsImportError.textContent = "";
    settingsImportMerge.focus({ preventScroll: true });
    setSettingsStatus(
      added > 0
        ? `${Core.plural(added, "tâche à ajouter", "tâches à ajouter")} par fusion, ${Core.plural(
            ignored,
            "doublon ignoré",
            "doublons ignorés"
          )}.`
        : "Aucune nouvelle tâche : toutes sont déjà présentes."
    );
  }

  async function readImportFile(file) {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      showImportError("Fichier trop volumineux (max 2 Mo).");
      return;
    }

    let text;
    try {
      text = await readFileText(file);
    } catch {
      showImportError("Lecture du fichier impossible.");
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      showImportError("Fichier JSON invalide.");
      return;
    }

    const payload = Core.normalizeImportPayload(parsed);
    if (!payload) {
      showImportError("Format non reconnu : tableau de tâches ou objet { tasks } attendu.");
      return;
    }

    const imported = Core.normalizeTasks(payload);
    if (imported.length === 0) {
      showImportError("Aucune tâche valide dans ce fichier.");
      return;
    }
    if (imported.length > Core.IMPORT_MAX_TASKS) {
      showImportError("Trop de tâches (max 10 000).");
      return;
    }

    const preview = Core.mergeTasks(tasks, imported);
    pendingImport = { tasks: imported, fileName: file.name };
    pendingReplace = false;
    settingsImportFile.value = "";
    settingsImportSummary.textContent = `${Core.plural(
      imported.length,
      "tâche valide",
      "tâches valides"
    )} · ${Core.plural(
      preview.ignored,
      "doublon",
      "doublons"
    )} avec la liste actuelle.`;
    showImportPanel(preview.added, preview.ignored);
  }

  async function performImport(mode) {
    if (!pendingImport || importRunning) return;
    const source = pendingImport.tasks;
    const fileName = pendingImport.fileName;

    if (mode === "replace" && !pendingReplace) {
      pendingReplace = true;
      settingsImportWarning.hidden = false;
      settingsImportReplace.textContent = `Confirmer le remplacement (${Core.plural(
        source.length,
        "tâche",
        "tâches"
      )})`;
      settingsImportReplace.focus({ preventScroll: true });
      return;
    }

    importRunning = true;
    settingsImportMerge.disabled = true;
    settingsImportReplace.disabled = true;

    if (mode === "replace") {
      let previous = [];
      const result = await commit((current) => {
        previous = current.map((task) => ({ ...task }));
        return source.map((task) => ({ ...task }));
      });
      importRunning = false;
      if (!committed(result)) {
        settingsImportMerge.disabled = false;
        settingsImportReplace.disabled = false;
        announce("Import impossible : la sauvegarde a échoué.");
        return;
      }

      const count = source.length;
      const entry = recordHistory({
        label: `Remplacement par ${Core.plural(count, "tâche importée", "tâches importées")}`,
        inverse: () => previous.map((task) => ({ ...task })),
      });
      resetImportPanel();
      const label = Core.plural(count, "tâche importée", "tâches importées");
      announce(`${label} depuis ${fileName}. Ctrl+Z pour annuler.`);
      setSettingsStatus(`${label}.`);
      showToast(`${label}.`, "Annuler", () => undoEntry(entry.id), entry.id);
      settingsImport.focus({ preventScroll: true });
      return;
    }

    let result = null;
    let addedIds = [];
    const resultCommit = await commit((current) => {
      const baseIds = new Set(current.map((task) => task.id));
      result = Core.mergeTasks(current, source);
      addedIds = result.tasks
        .filter((task) => !baseIds.has(task.id))
        .map((task) => task.id);
      return result.tasks;
    });
    importRunning = false;
    if (!committed(resultCommit)) {
      settingsImportMerge.disabled = false;
      settingsImportReplace.disabled = false;
      announce("Import impossible : la sauvegarde a échoué.");
      return;
    }

    const count = result.added;
    const ignored = result.ignored;
    resetImportPanel();

    if (count === 0) {
      announce("Aucune tâche ajoutée : toutes sont déjà présentes.");
      setSettingsStatus("Aucune tâche ajoutée : toutes sont déjà présentes.");
      settingsImport.focus({ preventScroll: true });
      return;
    }

    const added = new Set(addedIds);
    const entry = recordHistory({
      label: `Import de ${Core.plural(count, "tâche", "tâches")}`,
      inverse: (current) => current.filter((task) => !added.has(task.id)),
    });
    const label = Core.plural(count, "tâche importée", "tâches importées");
    announce(
      `${label} depuis ${fileName}${
        ignored > 0 ? `, ${Core.plural(ignored, "doublon ignoré", "doublons ignorés")}` : ""
      }. Ctrl+Z pour annuler.`
    );
    setSettingsStatus(`${label}.`);
    showToast(`${label}.`, "Annuler", () => undoEntry(entry.id), entry.id);
    settingsImport.focus({ preventScroll: true });
  }

  function closeMenu(focusButton) {
    if (!openMenuId) return;
    const item = list.querySelector(`.item[data-id="${cssEscape(openMenuId)}"]`);
    if (item) {
      const menu = item.querySelector(".item__menu");
      const more = item.querySelector(".item__more");
      if (menu) menu.hidden = true;
      if (more) {
        more.setAttribute("aria-expanded", "false");
        if (focusButton) more.focus({ preventScroll: true });
      }
    }
    openMenuId = null;
  }

  function openMenu(id) {
    closeMenu(false);
    const item = list.querySelector(`.item[data-id="${cssEscape(id)}"]`);
    if (!item) return;
    const menu = item.querySelector(".item__menu");
    const more = item.querySelector(".item__more");
    if (!menu || !more) return;
    openMenuId = id;
    menu.hidden = false;
    more.setAttribute("aria-expanded", "true");
    const first = menu.querySelector('[role="menuitem"]:not([disabled])');
    if (first) first.focus({ preventScroll: true });
  }

  function toggleMenu(id) {
    if (openMenuId === id) closeMenu(true);
    else openMenu(id);
  }

  function toggleGroup(key, button) {
    groupsCollapsed[key] = !groupsCollapsed[key];
    persistGroups();
    const section = button.closest(".group");
    const ul = section ? section.querySelector(".list") : null;
    if (ul) ul.hidden = groupsCollapsed[key];
    button.setAttribute("aria-expanded", String(!groupsCollapsed[key]));
  }

  // --- Écouteurs -------------------------------------------------------

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) {
      input.focus();
      return;
    }
    clearFormError();
    try {
      if (await addTask(text)) {
        input.value = "";
        input.focus();
        formButton.classList.add("is-success");
        window.setTimeout(() => formButton.classList.remove("is-success"), 600);
      }
    } catch (error) {
      console.warn("Echec asynchrone de l’ajout", error);
      announce("Action impossible : une erreur interne est survenue.");
      safeRender();
    }
  });

  input.addEventListener("input", clearFormError);

  filters.addEventListener("click", (event) => {
    const button = event.target.closest(".filters__button");
    if (!button) return;
    filter = button.dataset.filter;
    persist(FILTER_KEY, filter);
    render();
    announce(`Filtre : ${button.textContent.replace(/\d+/g, "").trim()}`);
  });

  sortTrigger.addEventListener("click", () => {
    if (sortMenu.hidden) openSortMenu(false);
    else closeSortMenu(false);
  });

  sortTrigger.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openSortMenu(event.key === "ArrowUp");
    }
  });

  sortMenu.addEventListener("click", (event) => {
    const option = event.target.closest("[data-sort]");
    if (option) selectSort(option.dataset.sort);
  });

  sortMenu.addEventListener("keydown", (event) => {
    const options = sortOptions();
    const index = options.indexOf(document.activeElement);

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = (index + step + options.length) % options.length;
      options[next].focus({ preventScroll: true });
      return;
    }

    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const target = event.key === "Home" ? options[0] : options[options.length - 1];
      if (target) target.focus({ preventScroll: true });
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (index >= 0) selectSort(options[index].dataset.sort);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeSortMenu(true);
      return;
    }

    if (event.key === "Tab") closeSortMenu(false);
  });

  sortReset.addEventListener("click", () => {
    sort = "manual";
    persist(SORT_KEY, sort);
    render();
    announce("Tri manuel rétabli.");
  });

  search.addEventListener("input", () => {
    query = search.value;
    render();
  });

  searchClear.addEventListener("click", () => {
    query = "";
    search.value = "";
    render();
    search.focus();
  });

  themeOptions.addEventListener("click", (event) => {
    const button = event.target.closest("[data-theme-choice]");
    if (button) selectTheme(button.dataset.themeChoice);
  });

  settingsTheme.addEventListener("change", (event) => {
    const radio = event.target.closest('input[name="settings-theme"]');
    if (radio) selectTheme(radio.value);
  });

  settingsAccent.addEventListener("change", (event) => {
    const radio = event.target.closest('input[name="settings-accent"]');
    if (radio) selectAccent(radio.value);
  });

  settingsDensity.addEventListener("change", (event) => {
    const radio = event.target.closest('input[name="settings-density"]');
    if (!radio) return;
    saveSettings({ ...settings, density: radio.value });
    announce(`Densité : ${DENSITY_NAMES[settings.density]}.`);
  });

  settingsFontScale.addEventListener("change", (event) => {
    const radio = event.target.closest('input[name="settings-font-scale"]');
    if (!radio) return;
    saveSettings({ ...settings, fontScale: Number(radio.value) });
    announce(`Taille du texte : ${settings.fontScale} %.`);
  });

  settingsShowProgress.addEventListener("change", () => {
    saveSettings({ ...settings, showProgress: settingsShowProgress.checked });
    announce(
      settings.showProgress
        ? "Barre de progression affichée."
        : "Barre de progression masquée."
    );
  });

  settingsAfterAdd.addEventListener("change", (event) => {
    const radio = event.target.closest('input[name="settings-after-add"]');
    if (!radio) return;
    saveSettings({ ...settings, afterAdd: radio.value });
    announce(
      settings.afterAdd === "stay"
        ? "Après l’ajout : rester sur le filtre courant."
        : "Après l’ajout : tout afficher."
    );
  });

  settingsConfirmDelete.addEventListener("change", () => {
    saveSettings({ ...settings, confirmDelete: settingsConfirmDelete.checked });
    announce(
      settings.confirmDelete
        ? "Confirmation avant suppression activée."
        : "Confirmation avant suppression désactivée."
    );
  });

  settingsOpen.addEventListener("click", openSettings);

  settingsDialog.addEventListener("click", (event) => {
    if (event.target === settingsDialog) settingsDialog.close("cancel");
  });

  settingsDialog.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!settingsImportPanel.hidden) {
      event.preventDefault();
      closeImportPanel(true);
      return;
    }
    if (!settingsResetConfirm.hidden) {
      event.preventDefault();
      hideResetConfirm();
      settingsReset.focus({ preventScroll: true });
    }
  });

  settingsDialog.addEventListener("close", () => {
    resetImportPanel();
    hideResetConfirm();
    hideSettingsUndo();
    settingsOpen.focus({ preventScroll: true });
  });

  settingsExport.addEventListener("click", () => {
    const exported = exportTasks();
    setSettingsStatus(
      exported
        ? "Export des tâches téléchargé."
        : "Export impossible : le stockage n'est pas lisible."
    );
  });
  settingsShortcuts.addEventListener("click", () => openShortcuts(settingsShortcuts));
  settingsReset.addEventListener("click", showResetConfirm);
  settingsResetCancel.addEventListener("click", () => {
    hideResetConfirm();
    settingsReset.focus({ preventScroll: true });
  });
  settingsResetYes.addEventListener("click", resetSettings);
  settingsUndoButton.addEventListener("click", undoResetSettings);

  settingsImport.addEventListener("click", () => settingsImportFile.click());

  settingsImportFile.addEventListener("change", () => {
    const file = settingsImportFile.files && settingsImportFile.files[0];
    guardAsync("lecture du fichier d’import", readImportFile(file));
  });

  settingsImportMerge.addEventListener("click", () =>
    guardAsync("import fusion", performImport("merge"))
  );
  settingsImportReplace.addEventListener("click", () =>
    guardAsync("import remplacement", performImport("replace"))
  );
  settingsImportCancel.addEventListener("click", () => closeImportPanel(true));

  shortcutsOpen.addEventListener("click", () => openShortcuts(shortcutsOpen));

  shortcutsDialog.addEventListener("click", (event) => {
    if (event.target === shortcutsDialog) shortcutsDialog.close("cancel");
  });

  shortcutsDialog.addEventListener("close", () => {
    const target =
      shortcutsReturnFocus && shortcutsReturnFocus.isConnected
        ? shortcutsReturnFocus
        : shortcutsOpen;
    shortcutsReturnFocus = null;
    target.focus({ preventScroll: true });
  });

  clearDone.addEventListener("click", () => {
    const count = tasks.filter((task) => task.done).length;
    if (count === 0) return;
    askConfirm({
      title: `Effacer ${Core.plural(count, "tâche terminée", "tâches terminées")} ?`,
      note: "Cette action peut être annulée juste après.",
      confirmLabel: "Effacer",
      onConfirm: performClearDone,
      returnFocus: clearDone,
    });
  });

  confirmDialog.addEventListener("click", (event) => {
    if (event.target === confirmDialog) confirmDialog.close("cancel");
  });

  confirmDialog.addEventListener("close", () => {
    const pending = pendingConfirm;
    pendingConfirm = null;
    if (confirmDialog.returnValue === "confirm" && pending) {
      guardAsync("confirmation", pending.onConfirm());
      return;
    }
    const target = pending && pending.returnFocus;
    if (target && target.isConnected) target.focus({ preventScroll: true });
    else if (!clearDone.hidden) clearDone.focus({ preventScroll: true });
    else input.focus({ preventScroll: true });
  });

  storageRetry.addEventListener("click", async () => {
    // R3 : ce bouton resynchronise l'application avec l'état réellement enregistré.
    // Il ne rejoue jamais la mutation qui a échoué.
    try {
      const result = await commit((current) => {
        // current est le tableau de tâches lu depuis le stockage par commit.
        // On veut ré-exécuter l'écriture avec l'état lu.
        // writeStore attend un tableau ; on retourne current tel quel.
        return current;
      });
      if (result.ok && result.persisted) {
        clearStorageProblem();
        announce("Resynchronisation réussie.");
      } else {
        // Nouveau échec : motif storage-retry-failed
        setStorageProblem("Sauvegarde toujours impossible — exportez vos tâches.");
        announce("La sauvegarde a échoué à nouveau. Vos données sont sécurisées en export.");
      }
    } catch (error) {
      // Verrou indisponible pendant le retry
      console.warn("Échec du stockage en retry", error);
      setStorageProblem("Verrou indisponible pour la réessai.");
      announce("La sauvegarde a échoué. Verrou indisponible.");
    }
  });

  storageExport.addEventListener("click", exportTasks);

  toast.addEventListener("mouseenter", pauseToast);
  toast.addEventListener("mouseleave", resumeToast);
  toast.addEventListener("focusin", pauseToast);
  toast.addEventListener("focusout", (event) => {
    if (!toast.contains(event.relatedTarget)) resumeToast();
  });

  toastAction.addEventListener("click", () => {
    const action = onToastAction;
    onToastAction = null;
    hideToast();
    if (action) guardAsync("action du toast", action());
  });

  toastClose.addEventListener("click", () => {
    onToastAction = null;
    hideToast();
  });

  list.addEventListener("click", (event) => {
    const groupToggle = event.target.closest(".group__toggle");
    if (groupToggle) {
      toggleGroup(groupToggle.dataset.group, groupToggle);
      return;
    }

    const item = event.target.closest(".item");
    if (!item) return;
    const id = item.dataset.id;

    if (event.target.closest(".item__check")) {
      guardAsync("bascule", toggleTask(id));
      return;
    }
    if (event.target.closest(".item__edit")) {
      const task = tasks.find((entry) => entry.id === id);
      if (task) guardAsync("ouverture de l’édition", startEdit(task));
      return;
    }
    if (event.target.closest(".item__more")) {
      toggleMenu(id);
      return;
    }

    const action = event.target.closest("[data-action]");
    if (action && item.querySelector(".item__menu")?.contains(action)) {
      event.preventDefault();
      closeMenu(false);
      if (action.dataset.action === "up") {
        guardAsync("déplacement", moveWithinSection(item, -1));
      } else if (action.dataset.action === "down") {
        guardAsync("déplacement", moveWithinSection(item, 1));
      } else if (action.dataset.action === "delete") {
        deleteTask(id);
      }
    }
  });

  list.addEventListener("dblclick", (event) => {
    const text = event.target.closest(".item__text");
    if (!text) return;
    const item = text.closest(".item");
    const task = item ? tasks.find((entry) => entry.id === item.dataset.id) : null;
    if (task) guardAsync("ouverture de l’édition", startEdit(task));
  });

  list.addEventListener("keydown", (event) => {
    if (openMenuId) {
      const menu = event.target.closest(".item__menu");
      if (menu) {
        const items = Array.from(
          menu.querySelectorAll('[role="menuitem"]:not([disabled])')
        );
        const current = items.indexOf(document.activeElement);
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const direction = event.key === "ArrowDown" ? 1 : -1;
          const next = (current + direction + items.length) % items.length;
          if (items[next]) items[next].focus();
          return;
        }
        if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          const target = event.key === "Home" ? items[0] : items[items.length - 1];
          if (target) target.focus();
          return;
        }
      }
    }

    if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      const item = event.target.closest(".item");
      if (item && !event.target.closest(".item__editor")) {
        event.preventDefault();
        guardAsync(
          "déplacement",
          moveWithinSection(item, event.key === "ArrowUp" ? -1 : 1)
        );
      }
      return;
    }

    if (event.target.matches(".item__text") && (event.key === "Enter" || event.key === "F2")) {
      event.preventDefault();
      const item = event.target.closest(".item");
      const task = item ? tasks.find((entry) => entry.id === item.dataset.id) : null;
      if (task) guardAsync("ouverture de l’édition", startEdit(task));
    }
  });

  list.addEventListener("dragstart", (event) => {
    const item = event.target.closest(".item");
    if (!item) return;
    if (!canReorder()) {
      event.preventDefault();
      announce("Passez à la vue Toutes, sans recherche, tri Mon ordre pour réordonner.");
      return;
    }
    closeMenu(false);
    draggedId = item.dataset.id;
    item.classList.add("is-dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", draggedId);
  });

  list.addEventListener("dragover", (event) => {
    if (!draggedId) return;
    const item = event.target.closest(".item");
    if (!item) return;
    event.preventDefault();
    const box = item.getBoundingClientRect();
    overAfter = event.clientY - box.top > box.height / 2;
    if (overId !== item.dataset.id) {
      if (overId) {
        const previous = list.querySelector(
          `.item[data-id="${cssEscape(overId)}"]`
        );
        if (previous) previous.classList.remove("is-over-before", "is-over-after");
      }
      overId = item.dataset.id;
    }
    item.classList.toggle("is-over-before", !overAfter);
    item.classList.toggle("is-over-after", overAfter);
  });

  list.addEventListener("drop", (event) => {
    if (!draggedId) return;
    event.preventDefault();
    const item = event.target.closest(".item");
    if (item && item.dataset.id !== draggedId) {
      guardAsync("déplacement", moveTaskTo(draggedId, item.dataset.id, overAfter));
    }
    draggedId = null;
    overId = null;
    for (const element of list.querySelectorAll(".item")) {
      element.classList.remove("is-over-before", "is-over-after", "is-dragging");
    }
  });

  list.addEventListener("dragend", () => {
    draggedId = null;
    overId = null;
    for (const element of list.querySelectorAll(".item")) {
      element.classList.remove("is-over-before", "is-over-after", "is-dragging");
    }
  });

  document.addEventListener(
    "pointerdown",
    (event) => {
      if (openMenuId && !event.target.closest(".item__menu") && !event.target.closest(".item__more")) {
        closeMenu(false);
      }

      if (editingId) {
        const item = list.querySelector(
          `.item[data-id="${cssEscape(editingId)}"]`
        );
        if (!(item && item.contains(event.target))) {
          // B-04 : sauvegarde asynchrone sans promesse non traitée ; un
          // échec reste visible (bandeau + saisie conservée) et le rendu
          // n'est jamais déclenché par une promesse rejetée.
          void (async () => {
            try {
              await saveEditSync();
            } catch (error) {
              console.warn("Echec de la sauvegarde au changement de cible", error);
            } finally {
              if (pendingStorageRefresh) refreshFromStorage();
              safeRender();
            }
          })();
        }
      }
    },
    true
  );

  document.addEventListener("click", (event) => {
    if (!sortMenu.hidden && !event.target.closest(".sort")) closeSortMenu(false);
    if (!editingId && list.querySelector(".item__editor")) render();
  });

  document.addEventListener("keydown", (event) => {
    if (confirmDialog.open || shortcutsDialog.open || settingsDialog.open) return;

    const target = event.target;
    const inField =
      target instanceof HTMLElement &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable);

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      search.focus();
      search.select();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !inField) {
      event.preventDefault();
      guardAsync("annulation", undoLast());
      return;
    }

    if (
      event.key === "?" &&
      !inField &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      openShortcuts();
      return;
    }

    if (event.key === "/" && !inField) {
      event.preventDefault();
      input.focus();
      input.select();
      return;
    }

    if (event.key === "Escape") {
      if (!sortMenu.hidden) {
        closeSortMenu(true);
        return;
      }
      if (openMenuId) {
        closeMenu(true);
        return;
      }
      if (target === search && query) {
        query = "";
        search.value = "";
        render();
        return;
      }
      if (target === input && input.value) {
        input.value = "";
        clearFormError();
        return;
      }
      hideToast();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    updateHeaderDate();
    if (!editingId) render();
  });

  window.addEventListener("storage", (event) => {
    if (Theme && (event.key === Theme.KEY || event.key === null)) {
      themePreference = Theme.read();
      Theme.apply(themePreference);
      syncThemeButtons();
      syncSettingsTheme();
      if (event.key === Theme.KEY) return;
    }
    if (event.key === SETTINGS_KEY || event.key === null) {
      settings = loadSettings();
      syncSettingsTheme();
      syncSettingsAccent();
      syncSettingsAppearance();
      if (Theme && typeof Theme.applyAccent === "function") {
        Theme.applyAccent(settings.accent);
      }
      if (Theme && typeof Theme.applyAppearance === "function") {
        Theme.applyAppearance(settings);
      }
      syncSettingsInfo();
      if (event.key === SETTINGS_KEY) return;
    }
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    if (editingId) {
      pendingStorageRefresh = true;
      return;
    }
    const latest = readStore();
    if (latest.tasks === null) {
      setStorageProblem(
        latest.error || "Les données d’un autre onglet sont illisibles — aucune modification n’a été appliquée."
      );
      announce("Données externes suspectes : aucune modification appliquée.");
      return;
    }
    tasks = latest.tasks;
    render();
  });

  // --- Démarrage -------------------------------------------------------

  const initial = readStore();
  tasks = initial.tasks || [];
  if (initial.error) setStorageProblem(initial.error);
  if (!storageAvailable() && !storageError) {
    setStorageProblem("Le stockage local est indisponible — vos changements risquent d’être perdus.");
  }

  updateHeaderDate();
  syncThemeButtons();
  syncSettingsTheme();
  syncSettingsAccent();
  syncSettingsAppearance();
  syncSettingsInfo();
  render();

  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {
        // L'application reste utilisable sans service worker.
      });
    });
  }
})();
