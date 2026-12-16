/* Logique pure partagée entre le navigateur et les tests Node. UMD, sans dépendance. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.TodoCore = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DAY = 86400000;

  function makeId() {
    try {
      if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
      }
    } catch {
      // Repli ci-dessous.
    }
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function normalizeForSearch(value) {
    return String(value == null ? "" : value)
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLocaleLowerCase("fr");
  }

  function normalizeTasks(input) {
    if (!Array.isArray(input)) return [];
    const seen = new Set();
    const tasks = [];

    for (const raw of input) {
      if (!raw || typeof raw.text !== "string") continue;
      const text = raw.text.trim();
      if (!text) continue;

      let id = raw.id == null ? "" : String(raw.id);
      while (!id || seen.has(id)) id = makeId();
      seen.add(id);

      const createdAt = Number(raw.createdAt);
      tasks.push({
        id,
        text,
        done: Boolean(raw.done),
        createdAt: Number.isFinite(createdAt) && createdAt > 0 ? createdAt : Date.now(),
      });
    }

    return tasks;
  }

  function inspectStoredTasks(input) {
    if (!Array.isArray(input)) {
      return { ok: false, reason: "structure", index: -1 };
    }

    const seen = new Set();
    const allowed = new Set(["id", "text", "done", "createdAt"]);
    for (let index = 0; index < input.length; index += 1) {
      const raw = input[index];
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return { ok: false, reason: "entry", index };
      }
      if (Object.keys(raw).some((key) => !allowed.has(key))) {
        return { ok: false, reason: "unknown-field", index };
      }
      if (typeof raw.id !== "string" || !raw.id) {
        return { ok: false, reason: "id", index };
      }
      if (seen.has(raw.id)) {
        return { ok: false, reason: "duplicate-id", index };
      }
      if (typeof raw.text !== "string" || !raw.text.trim() || raw.text !== raw.text.trim()) {
        return { ok: false, reason: "text", index };
      }
      if (typeof raw.done !== "boolean") {
        return { ok: false, reason: "done", index };
      }
      if (typeof raw.createdAt !== "number" || !Number.isFinite(raw.createdAt) || raw.createdAt <= 0) {
        return { ok: false, reason: "createdAt", index };
      }
      seen.add(raw.id);
    }

    return { ok: true, reason: null, index: -1 };
  }

  function plural(count, singular, pluralForm) {
    const value = Number(count) || 0;
    const word = value > 1 ? pluralForm || singular + "s" : singular;
    return `${value} ${word}`;
  }

  function dayStart(value) {
    const date = new Date(value);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  }

  function formatDate(timestamp, nowValue) {
    const now = new Date(nowValue == null ? Date.now() : nowValue);
    const date = new Date(Number(timestamp));
    if (Number.isNaN(date.getTime())) return "";

    const days = Math.round((dayStart(now) - dayStart(date)) / DAY);
    if (days === 0) return "aujourd'hui";
    if (days === 1) return "hier";
    if (days > 1 && days < 7) return `il y a ${days} jours`;

    const options = { day: "numeric", month: "short" };
    if (date.getFullYear() !== now.getFullYear()) options.year = "numeric";
    return date.toLocaleDateString("fr-FR", options);
  }

  function matchesQuery(text, query) {
    const needle = normalizeForSearch(query).trim();
    if (!needle) return true;
    return normalizeForSearch(text).includes(needle);
  }

  function orderedTasks(tasks, sort) {
    const copy = Array.isArray(tasks) ? tasks.slice() : [];
    if (sort === "new") copy.sort((a, b) => b.createdAt - a.createdAt);
    else if (sort === "old") copy.sort((a, b) => a.createdAt - b.createdAt);
    else if (sort === "todo") copy.sort((a, b) => Number(a.done) - Number(b.done));
    return copy;
  }

  function visibleTasks(tasks, options) {
    const opts = options || {};
    const filter = opts.filter || "all";
    const query = opts.query || "";
    return orderedTasks(tasks, opts.sort || "manual")
      .filter((task) => {
        if (filter === "active") return !task.done;
        if (filter === "done") return task.done;
        return true;
      })
      .filter((task) => matchesQuery(task.text, query));
  }

  function counts(tasks, query) {
    const matching = (Array.isArray(tasks) ? tasks : []).filter((task) =>
      matchesQuery(task.text, query)
    );
    return {
      all: matching.length,
      active: matching.filter((task) => !task.done).length,
      done: matching.filter((task) => task.done).length,
    };
  }

  function moveTask(tasks, draggedId, targetId, after) {
    if (!Array.isArray(tasks) || draggedId === targetId) return null;
    const copy = tasks.slice();
    const from = copy.findIndex((task) => task.id === draggedId);
    if (from === -1) return null;
    const [moved] = copy.splice(from, 1);
    let to = copy.findIndex((task) => task.id === targetId);
    if (to === -1) return null;
    if (after) to += 1;
    copy.splice(to, 0, moved);
    return copy;
  }

  function moveByOffset(tasks, id, offset) {
    if (!Array.isArray(tasks) || !Number.isFinite(offset) || offset === 0) return null;
    const copy = tasks.slice();
    const from = copy.findIndex((task) => task.id === id);
    if (from === -1) return null;
    const to = from + offset;
    if (to < 0 || to >= copy.length) return null;
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    return copy;
  }

  function reorderByIds(tasks, ids) {
    const list = Array.isArray(tasks) ? tasks.slice() : [];
    const byId = new Map(list.map((task) => [task.id, task]));
    const ordered = [];
    for (const id of Array.isArray(ids) ? ids : []) {
      const task = byId.get(id);
      if (task) {
        ordered.push(task);
        byId.delete(id);
      }
    }
    for (const task of list) {
      if (byId.has(task.id)) ordered.push(task);
    }
    return ordered;
  }

  function insertAt(tasks, task, index) {
    const copy = Array.isArray(tasks) ? tasks.slice() : [];
    if (copy.some((item) => item.id === task.id)) return copy;
    const at = Math.max(0, Math.min(Number(index) || 0, copy.length));
    copy.splice(at, 0, task);
    return copy;
  }

  const ACCENTS = Object.freeze([
    "indigo",
    "ocean",
    "sapin",
    "prune",
    "terracotta",
    "rose",
  ]);
  const DENSITIES = Object.freeze(["comfortable", "compact"]);
  const FONT_SCALES = Object.freeze([100, 112, 125]);
  const AFTER_ADD = Object.freeze(["stay", "show-all"]);

  const SETTINGS_DEFAULTS = Object.freeze({
    version: 1,
    accent: "indigo",
    density: "comfortable",
    fontScale: 100,
    showProgress: true,
    afterAdd: "show-all",
    confirmDelete: false,
  });

  function normalizeSettings(input) {
    const raw = input && typeof input === "object" ? input : {};
    const scale = Number(raw.fontScale);

    return {
      version: SETTINGS_DEFAULTS.version,
      accent: ACCENTS.includes(raw.accent) ? raw.accent : SETTINGS_DEFAULTS.accent,
      density: DENSITIES.includes(raw.density) ? raw.density : SETTINGS_DEFAULTS.density,
      fontScale: FONT_SCALES.includes(scale) ? scale : SETTINGS_DEFAULTS.fontScale,
      showProgress:
        typeof raw.showProgress === "boolean"
          ? raw.showProgress
          : SETTINGS_DEFAULTS.showProgress,
      afterAdd: AFTER_ADD.includes(raw.afterAdd)
        ? raw.afterAdd
        : SETTINGS_DEFAULTS.afterAdd,
      confirmDelete:
        typeof raw.confirmDelete === "boolean"
          ? raw.confirmDelete
          : SETTINGS_DEFAULTS.confirmDelete,
    };
  }

  const IMPORT_MAX_TASKS = 10000;

  function normalizeImportPayload(payload) {
    if (Array.isArray(payload)) return payload;
    if (payload && typeof payload === "object" && Array.isArray(payload.tasks)) {
      return payload.tasks;
    }
    return null;
  }

  function mergeTasks(existing, incoming) {
    const base = normalizeTasks(existing);
    const source = normalizeTasks(incoming);
    const seenTexts = new Set(base.map((task) => normalizeForSearch(task.text)));
    const usedIds = new Set(base.map((task) => task.id));
    const tasks = base.slice();
    let added = 0;
    let ignored = 0;

    for (const task of source) {
      const key = normalizeForSearch(task.text);
      if (seenTexts.has(key)) {
        ignored += 1;
        continue;
      }

      let id = task.id;
      while (usedIds.has(id)) id = makeId();
      usedIds.add(id);
      seenTexts.add(key);
      tasks.push({ ...task, id });
      added += 1;
    }

    return { tasks, added, ignored };
  }

  return {
    makeId,
    normalizeForSearch,
    normalizeTasks,
    inspectStoredTasks,
    plural,
    formatDate,
    matchesQuery,
    orderedTasks,
    visibleTasks,
    counts,
    moveTask,
    moveByOffset,
    reorderByIds,
    insertAt,
    ACCENTS,
    DENSITIES,
    FONT_SCALES,
    AFTER_ADD,
    SETTINGS_DEFAULTS,
    normalizeSettings,
    IMPORT_MAX_TASKS,
    normalizeImportPayload,
    mergeTasks,
  };
});
