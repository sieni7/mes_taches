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
  let rawStorageSnapshot = null;
  let rawRecoveryExported = false;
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

  function validateStoredTasks(input) {
    if (!Array.isArray(input)) {
      return { ok: false, error: "Le stockage ne contient pas une liste de tâches." };
    }

    const allowedKeys = new Set(["id", "text", "done", "createdAt"]);
    const seenIds = new Set();
    const validated = [];

    for (let index = 0; index < input.length; index += 1) {
      const item = input[index];
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return { ok: false, error: `Entrée ${index + 1} invalide : objet attendu.` };
      }

      if (Object.keys(item).some((key) => !allowedKeys.has(key))) {
        return { ok: false, error: `Entrée ${index + 1} invalide : champ non reconnu.` };
      }
      if (
        typeof item.id !== "string" ||
        !item.id.trim() ||
        item.id !== item.id.trim() ||
        seenIds.has(item.id)
      ) {
        return { ok: false, error: `Entrée ${index + 1} invalide : identifiant absent ou dupliqué.` };
      }
      if (
        typeof item.text !== "string" ||
        !item.text.trim() ||
        item.text !== item.text.trim()
      ) {
        return { ok: false, error: `Entrée ${index + 1} invalide : texte absent ou non normalisé.` };
      }
      if (typeof item.done !== "boolean") {
        return { ok: false, error: `Entrée ${index + 1} invalide : état terminé non booléen.` };
      }
      if (
        typeof item.createdAt !== "number" ||
        !Number.isFinite(item.createdAt) ||
        item.createdAt <= 0
      ) {
        return { ok: false, error: `Entrée ${index + 1} invalide : date de création incorrecte.` };
      }

      seenIds.add(item.id);
      validated.push({
        id: item.id,
        text: item.text,
        done: item.done,
        createdAt: item.createdAt,
      });
    }

    return { ok: true, tasks: validated };
  }

  function readStore() {
    const previousRaw = rawStorageSnapshot;
    rawStorageSnapshot = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) {
        rawRecoveryExported = false;
        return { tasks: [], error: "", raw: null };
      }

      if (raw !== previousRaw) rawRecoveryExported = false;
      rawStorageSnapshot = raw;
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return {
          tasks: null,
          error: "Les données enregistrées ne sont pas un JSON valide. Elles ont été préservées.",
          raw,
        };
      }

      const validation = validateStoredTasks(parsed);
      if (!validation.ok) {
        return {
          tasks: null,
          error: `${validation.error} Les données brutes ont été préservées ; aucune écriture n'est autorisée.`,
          raw,
        };
      }

      rawStorageSnapshot = null;
      rawRecoveryExported = false;
      return { tasks: validation.tasks, error: "", raw: null };
    } catch {
      rawStorageSnapshot = null;
      rawRecoveryExported = false;
      return {
        tasks: null,
        error: "Impossible de lire les tâches enregistrées. Aucune écriture n'est autorisée.",
        raw: null,
      };
    }
  }

  function writeStore(nextTasks) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextTasks));
      return { ok: true, persisted: true, reason: null };
    } catch (error) {
      // B-08 : le motif est porté par writeStore lui-même ; il n'est jamais
      // requalifié plus haut en « verrou indisponible ».
      return { ok: false, persisted: false, reason: "storage-unavailable", error };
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

  function setStorageProblem(message) {
    storageError = message;
    storageBroken = true;
    storageMessage.textContent = message;
    storageBanner.hidden = false;
  }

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
    memoryDivergent = true;
    storageError = message;
    storageMessage.textContent = message;
    storageBanner.hidden = false;
  }

  function clearMemoryDivergent() {
    memoryDivergent = false;
    storageError = "";
    storageBanner.hidden = true;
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
      return { ok: false, persisted: false, reason: "lock-unavailable" };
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
            return { ok: false, persisted: false, reason: "storage-unavailable" };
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
            return { ok: false, persisted: false, reason: "mutator-failed" };
          }
          if (!Array.isArray(next)) {
            publishBaseIfDivergent();
            safeRender();
            return { ok: false, persisted: false, reason: "invalid-mutator" };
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
              return { ok: false, persisted: false, reason: "validation-failed" };
            }
            if (verdict) {
              publishBaseIfDivergent();
              safeRender();
              return {
                ok: false,
                persisted: false,
                reason: verdict.reason || "validation-failed",
              };
            }
          }

          // 6. Sérialiser et écrire.
          const writeResult = writeStore(next);
          if (!writeResult.ok || !writeResult.persisted) {
            // B-02 : un échec d'écriture POSE le bandeau, il ne l'efface pas.
            if (!memoryDivergent) setStorageProblem(saveFailedMessage());
            // En cas de divergence, ne publier que l'état déjà persisté.
            publishBaseIfDivergent();
            safeRender();
            return {
              ok: false,
              persisted: false,
              reason: (writeResult && writeResult.reason) || "storage-unavailable",
            };
          }

          // 7. B-01 : la publication n'a lieu qu'après persistance confirmee.
          //    L invariant D1-B : ok === true => persisted === true, sans exception.
          tasks = next;

          // 8. B-07 / B-02 : le bandeau de divergence survit au succes ; un
          //    problème de sauvegarde antérieur n'est levé qu'ici.
          if (memoryDivergent) {
            announce("Données resynchronisées depuis le stockage.");
          } else if (storageError) {
            clearStorageProblem();
          }

          // 9. Rendu : il ne peut pas modifier l'issue de la transaction.
          safeRender();
          return { ok: true, persisted: true, reason: null };
        } catch (error) {
          // B-08 : échec interne authentifié, distinct du verrou.
          console.warn("Echec interne de la transaction de stockage", error);
          safeRender();
          return { ok: false, persisted: false, reason: "internal-error" };
        }
      });
      // Le résultat est celui renvoyé par le callback du verrou via la promesse.
      return result;
    } catch (error) {
      // L'acquisition du verrou a échoué : SEUL ce cas est « verrou ».
      // Aucun exécuteur de secours hors verrou.
      console.warn("Echec du verrou de stockage", error);
      return { ok: false, persisted: false, reason: "lock-unavailable" };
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
        undoEntry(history[index].id);
        return;
      }
    }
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
        return duplicate ? { reason: "duplicate" } : null;
      },
    });
    if (!committed(result)) {
      if (result && result.reason === "duplicate") {
        showFormError("Cette tâche existe déjà.");
        input.select();
      } else {
        announce("Action impossible : la sauvegarde a échoué.");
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
    const before = tasks.find((task) => task.id === id);
    if (!before) return;
    const nextDone = !before.done;

    const result = await commit((current) => {
      if (!current.some((task) => task.id === id)) return null;
      return current.map((task) => (task.id === id ? { ...task, done: nextDone } : task));
    });
    if (!committed(result)) {
      announce("Action impossible : la sauvegarde a échoué.");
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
      performDelete(id);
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
    const index = tasks.findIndex((task) => task.id === id);
    if (index === -1) return;
    const removed = { ...tasks[index] };

    const result = await commit((current) => {
      if (!current.some((task) => task.id === id)) return null;
      return current.filter((task) => task.id !== id);
    });
    if (!committed(result)) {
      announce("Action impossible : la sauvegarde a échoué.");
      return;
    }

    const entry = recordHistory({
      label: `Suppression de « ${truncate(removed.text, 30)} »`,
      inverse: (current) => Core.insertAt(current, removed, index),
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
    const removed = [];
    tasks.forEach((task, index) => {
      if (task.done) removed.push({ task: { ...task }, index });
    });
    if (removed.length === 0) return;

    const result = await commit((current) => current.filter((task) => !task.done));
    if (!committed(result)) {
      announce("Action impossible : la sauvegarde a échoué.");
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
    const beforeIds = tasks.map((task) => task.id);
    const result = await commit((current) => Core.moveTask(current, dragged, target, after));
    if (!committed(result)) {
      announce("Action impossible : la sauvegarde a échoué.");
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

async function saveEditSync() {
    if (!editingId) return { ok: false, persisted: false, reason: "no-edit-in-progress" };
    const id = editingId;
    const editor = list.querySelector(
      `.item[data-id="${cssEscape(id)}"] .item__editor`
    );
    const raw = editDraft.id === id ? editDraft.value : editor ? editor.value : "";
    const value = raw.trim();

    if (!value) {
      editError = { id, message: "Le texte ne peut pas être vide." };
      return { ok: false, persisted: false, reason: "invalid-value" };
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
          if (!target) return { reason: "task-not-found" };
          const key = Core.normalizeForSearch(value);
          const duplicate = next.some(
            (item) => item.id !== id && Core.normalizeForSearch(item.text) === key
          );
          return duplicate ? { reason: "duplicate" } : null;
        },
      }
    );

    if (!committed(result)) {
      const reason = (result && result.reason) || "storage-unavailable";
      if (reason === "duplicate") {
        editError = { id, message: "Cette tâche existe déjà." };
      } else if (reason === "task-not-found") {
        // La tâche n'existe plus : on referme l'édition sans rien inventer.
        editingId = null;
        editDraft = { id: null, value: "" };
        editError = null;
        pendingStorageRefresh = false;
      } else if (reason !== "invalid-value") {
        // B-03 : l'échec est annoncé. Le bandeau est posé par commit (B-02)
        // et la saisie reste en place pour permettre une nouvelle tentative.
        announce("Sauvegarde impossible : la modification n’a pas été enregistrée.");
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

    // B-01 : la publication a été faite par commit lui-même, uniquement
    // après persistance confirmée. On ne republie jamais un état stale.
    editingId = null;
    editDraft = { id: null, value: "" };
    editError = null;
    pendingStorageRefresh = false;
    return { ok: true, persisted: true, reason: null };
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
        editDraft = { id: task.id, value: editor.value };
        if (editError && editError.id === task.id) {
          editError = null;
          error.hidden = true;
          error.textContent = "";
        }
      });

      editor.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          commitEdit();
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          cancelEdit();
        }
      });

      save.addEventListener("click", async () => {
      await commitEdit();
    });
      cancel.addEventListener("click", cancelEdit);

      li.addEventListener("focusout", async (event) => {
        if (editingId !== task.id) return;
        const next = event.relatedTarget;
        if (next && li.contains(next)) return;
        window.setTimeout(async () => {
          if (editingId !== task.id) return;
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

  function exportTasks(options = {}) {
    const recovery = Boolean(options && options.recovery);
    const latest = readStore();

    if (!recovery && latest.tasks === null) {
      const message = latest.error || "Export impossible : stockage illisible.";
      setStorageProblem(message);
      announce("Export impossible : les données enregistrées ne sont pas lisibles.");
      return { ok: false, reason: "storage-invalid", message };
    }

    let payload;
    let prefix = "taches";
    if (recovery) {
      const raw = typeof latest.raw === "string" ? latest.raw : rawStorageSnapshot;
      if (latest.tasks !== null || typeof raw !== "string") {
        const message = "Aucune copie brute récupérable n'est disponible.";
        announce(message);
        setSettingsStatus(message);
        return { ok: false, reason: "recovery-unavailable", message };
      }
      payload = {
        format: "mes-taches-raw-recovery",
        version: 1,
        exportedAt: new Date().toISOString(),
        storageKey: STORAGE_KEY,
        raw,
        warning: "Copie brute non validée : ce fichier n'est pas directement réimportable.",
      };
      prefix = "taches-recuperation";
    } else {
      payload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        tasks: latest.tasks,
      };
    }

    let url = null;
    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const date = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `${prefix}-${date}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      if (url) URL.revokeObjectURL(url);
      const message = "La génération du fichier d'export a échoué.";
      announce(message);
      setSettingsStatus(message);
      return { ok: false, reason: "export-generation-failed", message, error };
    }

    if (recovery) {
      rawRecoveryExported = true;
      const message = "Copie brute téléchargée. Elle n'est pas directement réimportable.";
      announce(message);
      setSettingsStatus(message);
    } else {
      announce("Export des tâches téléchargé.");
    }
    return { ok: true, recovery };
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

  function validateImportTasks(source) {
    const accepted = [];
    const rejected = [];
    const seenIds = new Set();
    let convertedCount = 0;
    const allowedKeys = new Set(["id", "text", "done", "createdAt"]);

    source.forEach((raw, index) => {
      const reject = (reason) => rejected.push({ index: index + 1, reason });
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        reject("objet attendu");
        return;
      }
      if (Object.keys(raw).some((key) => !allowedKeys.has(key))) {
        reject("champ non reconnu");
        return;
      }
      if (typeof raw.text !== "string" || !raw.text.trim()) {
        reject("texte absent ou invalide");
        return;
      }
      if (typeof raw.done !== "boolean") {
        reject("état terminé non booléen");
        return;
      }
      if (
        typeof raw.createdAt !== "number" ||
        !Number.isFinite(raw.createdAt) ||
        raw.createdAt <= 0
      ) {
        reject("date de création absente ou invalide");
        return;
      }
      if (
        raw.id != null &&
        (typeof raw.id !== "string" || !raw.id.trim() || raw.id !== raw.id.trim())
      ) {
        reject("identifiant invalide");
        return;
      }

      const text = raw.text.trim();
      if (text !== raw.text) convertedCount += 1;

      let id = raw.id || Core.makeId();
      if (!raw.id) convertedCount += 1;
      if (seenIds.has(id)) {
        id = Core.makeId();
        convertedCount += 1;
      }
      seenIds.add(id);
      accepted.push({ id, text, done: raw.done, createdAt: raw.createdAt });
    });

    return {
      sourceCount: source.length,
      accepted,
      rejected,
      convertedCount,
    };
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
    if (payload.length > Core.IMPORT_MAX_TASKS) {
      showImportError("Trop d'entrées dans le fichier (max 10 000).");
      return;
    }

    const diagnostics = validateImportTasks(payload);
    if (diagnostics.accepted.length === 0) {
      const detail = diagnostics.rejected[0]
        ? ` Première erreur : entrée ${diagnostics.rejected[0].index}, ${diagnostics.rejected[0].reason}.`
        : "";
      showImportError(
        `Aucune tâche importable : ${diagnostics.sourceCount} source, 0 acceptée, ${diagnostics.rejected.length} rejetée.${detail}`
      );
      return;
    }

    const imported = diagnostics.accepted;
    const preview = Core.mergeTasks(tasks, imported);
    pendingImport = {
      tasks: imported,
      fileName: file.name,
      diagnostics: {
        sourceCount: diagnostics.sourceCount,
        acceptedCount: imported.length,
        rejectedCount: diagnostics.rejected.length,
        convertedCount: diagnostics.convertedCount,
        rejected: diagnostics.rejected,
      },
    };
    pendingReplace = false;
    settingsImportFile.value = "";
    const rejectionDetails = diagnostics.rejected
      .slice(0, 3)
      .map((item) => `#${item.index} : ${item.reason}`)
      .join(" ; ");
    const remainingRejected = diagnostics.rejected.length - Math.min(3, diagnostics.rejected.length);
    settingsImportSummary.textContent =
      `${diagnostics.sourceCount} source · ${imported.length} acceptée(s) · ` +
      `${diagnostics.rejected.length} rejetée(s) · ${diagnostics.convertedCount} conversion(s) · ` +
      `${Core.plural(preview.ignored, "doublon", "doublons")} avec la liste actuelle.` +
      (rejectionDetails ? ` Détails : ${rejectionDetails}` : "") +
      (remainingRejected > 0 ? ` · ${remainingRejected} autre(s) rejet(s).` : "");
    showImportPanel(preview.added, preview.ignored);
  }

  async function recoverInvalidStoreWithImport(source) {
    if (typeof rawStorageSnapshot !== "string" || !rawRecoveryExported) {
      return {
        ok: false,
        reason: "recovery-export-required",
        message: "Exportez d'abord la copie brute de récupération avant de remplacer ces données.",
      };
    }
    if (!navigator.locks || typeof navigator.locks.request !== "function") {
      return {
        ok: false,
        reason: "lock-unavailable",
        message: "Récupération impossible : verrou de stockage indisponible.",
      };
    }

    try {
      return await navigator.locks.request(LOCK_NAME, async () => {
        let currentRaw;
        try {
          currentRaw = localStorage.getItem(STORAGE_KEY);
        } catch {
          return {
            ok: false,
            reason: "storage-unavailable",
            message: "Récupération impossible : lecture du stockage refusée.",
          };
        }
        if (currentRaw !== rawStorageSnapshot) {
          rawRecoveryExported = false;
          return {
            ok: false,
            reason: "storage-changed",
            message: "Le stockage a changé depuis la copie de récupération. Exportez une nouvelle copie avant de réessayer.",
          };
        }

        const writeResult = writeStore(source);
        if (!writeResult.ok || !writeResult.persisted) {
          return {
            ok: false,
            reason: "storage-unavailable",
            message: "La restauration n'a pas pu être enregistrée. Les données brutes sont toujours préservées.",
          };
        }

        tasks = source.map((task) => ({ ...task }));
        rawStorageSnapshot = null;
        rawRecoveryExported = false;
        history = [];
        hideToast();
        clearStorageProblem();
        safeRender();
        return { ok: true, persisted: true, reason: null };
      });
    } catch {
      return {
        ok: false,
        reason: "lock-unavailable",
        message: "Récupération impossible : acquisition du verrou échouée.",
      };
    }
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

    if (mode === "replace" && storageBroken && typeof rawStorageSnapshot === "string") {
      const recoveryResult = await recoverInvalidStoreWithImport(source);
      importRunning = false;
      if (!recoveryResult.ok) {
        settingsImportMerge.disabled = false;
        settingsImportReplace.disabled = false;
        announce(recoveryResult.message || "Récupération impossible.");
        setSettingsStatus(recoveryResult.message || "Récupération impossible.");
        return;
      }

      const count = source.length;
      const label = Core.plural(count, "tâche restaurée", "tâches restaurées");
      resetImportPanel();
      announce(`${label} depuis ${fileName}. La copie brute reste disponible séparément.`);
      setSettingsStatus(`${label}. Copie brute exportée avant remplacement.`);
      settingsImport.focus({ preventScroll: true });
      return;
    }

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
    if (await addTask(text)) {
      input.value = "";
      input.focus();
      formButton.classList.add("is-success");
      window.setTimeout(() => formButton.classList.remove("is-success"), 600);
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
    const result = exportTasks();
    if (result.ok) setSettingsStatus("Export des tâches téléchargé.");
    else setSettingsStatus(result.message || "Export impossible.");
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
    readImportFile(file);
  });

  settingsImportMerge.addEventListener("click", () => performImport("merge"));
  settingsImportReplace.addEventListener("click", () => performImport("replace"));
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
      pending.onConfirm();
      return;
    }
    const target = pending && pending.returnFocus;
    if (target && target.isConnected) target.focus({ preventScroll: true });
    else if (!clearDone.hidden) clearDone.focus({ preventScroll: true });
    else input.focus({ preventScroll: true });
  });

storageRetry.addEventListener("click", async () => {
    // D1-C : storageRetry passe par le mécanisme transactionnel commun.
    // On relit l'état réellement enregistré avant toute nouvelle tentative via commit.
    try {
      const result = await commit((current) => {
        // current est le tableau de tâches lu depuis le stockage par commit.
        // On veut ré-exécuter l'écriture avec l'état lu.
        // writeStore attend un tableau ; on retourne current tel quel.
        return current;
      });
      if (result.ok && result.persisted) {
        clearStorageProblem();
        announce("Sauvegarde rétablie.");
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

  storageExport.addEventListener("click", () => {
    exportTasks({ recovery: true });
  });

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
    if (action) action();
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
      toggleTask(id);
      return;
    }
    if (event.target.closest(".item__edit")) {
      const task = tasks.find((entry) => entry.id === id);
      if (task) startEdit(task);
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
      if (action.dataset.action === "up") moveWithinSection(item, -1);
      else if (action.dataset.action === "down") moveWithinSection(item, 1);
      else if (action.dataset.action === "delete") deleteTask(id);
    }
  });

  list.addEventListener("dblclick", (event) => {
    const text = event.target.closest(".item__text");
    if (!text) return;
    const item = text.closest(".item");
    const task = item ? tasks.find((entry) => entry.id === item.dataset.id) : null;
    if (task) startEdit(task);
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
        moveWithinSection(item, event.key === "ArrowUp" ? -1 : 1);
      }
      return;
    }

    if (event.target.matches(".item__text") && (event.key === "Enter" || event.key === "F2")) {
      event.preventDefault();
      const item = event.target.closest(".item");
      const task = item ? tasks.find((entry) => entry.id === item.dataset.id) : null;
      if (task) startEdit(task);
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
      moveTaskTo(draggedId, item.dataset.id, overAfter);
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
      undoLast();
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
    if (event.newValue === null) {
      rawStorageSnapshot = null;
      rawRecoveryExported = false;
      tasks = [];
      clearStorageProblem();
      render();
      return;
    }
    rawStorageSnapshot = event.newValue;
    rawRecoveryExported = false;
    try {
      const parsed = JSON.parse(event.newValue);
      const validation = validateStoredTasks(parsed);
      if (!validation.ok) {
        setStorageProblem(`${validation.error} Les données brutes ont été préservées ; aucune écriture n'est autorisée.`);
        return;
      }
      rawStorageSnapshot = null;
      rawRecoveryExported = false;
      tasks = validation.tasks;
      clearStorageProblem();
      render();
    } catch {
      setStorageProblem("Les données d’un autre onglet sont illisibles. Les données brutes ont été préservées.");
    }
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
