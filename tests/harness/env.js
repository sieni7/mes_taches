"use strict";

/**
 * Harness D1 — exécute le VRAI app.js (et core.js / theme.js) dans une VM
 * Node.js, avec un DOM reconstruit à partir d'index.html.
 *
 * Aucune logique métier n'est réimplémentée ici : seules les API navigateur
 * consommées par app.js sont simulées (localStorage, Web Locks, Blob/URL,
 * FileReader, matchMedia, timers, requestAnimationFrame, <dialog>, ...).
 */

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { inspect } = require("node:util");
const dom = require("./dom");

const ROOT = path.resolve(__dirname, "..", "..");
const PATHS = {
  index: path.join(ROOT, "index.html"),
  core: path.join(ROOT, "core.js"),
  theme: path.join(ROOT, "theme.js"),
  app: path.join(ROOT, "app.js"),
};

const STORAGE_KEY = "taches.v1";
const LOCK_NAME = "taches.store";

const READ_SOURCES = {
  index: fs.readFileSync(PATHS.index, "utf8"),
  core: fs.readFileSync(PATHS.core, "utf8"),
  theme: fs.readFileSync(PATHS.theme, "utf8"),
  app: fs.readFileSync(PATHS.app, "utf8"),
};

// Les rejets de promesses non traités sont collectés (jamais perdus) puis
// assertés par un test complémentaire.
const unhandledRejections = [];
process.on("unhandledRejection", (reason) => {
  unhandledRejections.push(reason);
});

if (!process.env.HARNESS_VERBOSE) {
  // Sans cette option, la console de l'application est interceptée.
}

// ---------------------------------------------------------------------------
// localStorage simulé
// ---------------------------------------------------------------------------
function createStorage() {
  const map = new Map();
  const state = {
    failWrites: false,
    writeFailure: "unavailable",
    failReads: false,
    reads: 0,
    writes: [],
  };

  return {
    state,
    map,
    getItem(key) {
      state.reads += 1;
      if (state.failReads) throw new Error("SecurityError : lecture refusée");
      const name = String(key);
      return map.has(name) ? map.get(name) : null;
    },
    setItem(key, value) {
      if (state.failWrites) {
        if (state.writeFailure === "quota") {
          const error = new Error("QuotaExceededError : écriture refusée");
          error.name = "QuotaExceededError";
          error.code = 22;
          throw error;
        }
        throw new Error("SecurityError : écriture refusée");
      }
      const name = String(key);
      map.set(name, String(value));
      state.writes.push({ key: name, value: String(value) });
    },
    removeItem(key) {
      map.delete(String(key));
    },
    clear() {
      map.clear();
    },
    key(index) {
      const keys = Array.from(map.keys());
      return index in keys ? keys[index] : null;
    },
    get length() {
      return map.size;
    },
  };
}

// ---------------------------------------------------------------------------
// Web Locks simulé (sérialisation réelle par nom de verrou)
// ---------------------------------------------------------------------------
function createLocks() {
  let tail = Promise.resolve();
  const held = new Set();

  return {
    get held() {
      return Array.from(held);
    },
    request(name, callback) {
      const run = tail.then(async () => {
        const lockName = String(name);
        held.add(lockName);
        try {
          return await callback({ name: lockName, mode: "exclusive" });
        } finally {
          held.delete(lockName);
        }
      });
      tail = run.then(
        () => undefined,
        () => undefined
      );
      return run;
    },
  };
}

// ---------------------------------------------------------------------------
// Blob / URL / FileReader / File
// ---------------------------------------------------------------------------
const blobRegistry = new Map();
let blobCounter = 0;

class FakeBlob {
  constructor(parts = [], options = {}) {
    this.parts = parts.map((part) => String(part));
    this.type = (options && options.type) || "";
    this.size = Buffer.byteLength(this.parts.join(""), "utf8");
  }

  async text() {
    return this.parts.join("");
  }

  async arrayBuffer() {
    return Buffer.from(this.parts.join(""), "utf8");
  }
}

const NodeURL = require("node:url").URL;

function FakeURL(...args) {
  return new NodeURL(...args);
}
FakeURL.createObjectURL = function createObjectURL(blob) {
  blobCounter += 1;
  const url = `blob:harness/${blobCounter}`;
  blobRegistry.set(url, blob);
  return url;
};
FakeURL.revokeObjectURL = function revokeObjectURL(url) {
  blobRegistry.delete(url);
};
FakeURL.canParse = NodeURL.canParse;
FakeURL.parse = NodeURL.parse;

class FakeFileReader {
  constructor() {
    this.result = null;
    this.error = null;
    this.onload = null;
    this.onerror = null;
    this.onabort = null;
  }

  readAsText(file) {
    Promise.resolve()
      .then(() => {
        if (file && typeof file.text === "function") return file.text();
        if (file && typeof file.content === "string") return file.content;
        return "";
      })
      .then(
        (text) => {
          this.result = text;
          if (typeof this.onload === "function") this.onload({ target: this });
        },
        (error) => {
          this.error = error;
          if (typeof this.onerror === "function") this.onerror({ target: this });
        }
      );
  }
}

class FakeFile {
  constructor(content, name, options = {}) {
    this.content = String(content);
    this.name = String(name);
    this.type = (options && options.type) || "application/json";
    this.size = Buffer.byteLength(this.content, "utf8");
    this.lastModified = Date.now();
  }

  async text() {
    return this.content;
  }

  async arrayBuffer() {
    return Buffer.from(this.content, "utf8");
  }
}

// ---------------------------------------------------------------------------
// Fabrication de l'application
// ---------------------------------------------------------------------------
function createApp(options = {}) {
  const storage = options.storage || createStorage();
  const locks = options.locks || createLocks();

  const errors = [];
  const logs = [];
  const warns = [];
  const recordError = (error) => {
    errors.push(error);
    if (process.env.HARNESS_VERBOSE) {
      // eslint-disable-next-line no-console
      console.error("[harness]", error);
    }
  };
  dom.setListenerErrorHandler(recordError);

  const formatArgs = (args) =>
    args
      .map((arg) => (typeof arg === "string" ? arg : inspect(arg, { depth: 6 })))
      .join(" ");

  const pushLog = (level, target) => (...args) => {
    const message = formatArgs(args);
    target.push({ level, message });
    if (process.env.HARNESS_VERBOSE) {
      // eslint-disable-next-line no-console
      console[level === "warn" || level === "error" ? level : "log"](`[${level}]`, message);
    }
  };

  const consoleApi = {
    log: pushLog("log", logs),
    info: pushLog("info", logs),
    debug: pushLog("debug", logs),
    trace: pushLog("trace", logs),
    dir: pushLog("dir", logs),
    warn: pushLog("warn", warns),
    error: pushLog("error", warns),
  };

  // --- timers virtuels déterministes ------------------------------------
  let clock = 0;
  let nextTimerId = 1;
  const timers = new Map();
  const rafQueue = [];

  const flushMicrotasks = () => new Promise((resolve) => setImmediate(resolve));

  function runRaf() {
    if (rafQueue.length === 0) return;
    const pending = rafQueue.splice(0, rafQueue.length);
    for (const item of pending) {
      try {
        item.callback(clock);
      } catch (error) {
        recordError(error);
      }
    }
  }

  async function runDueTimers(target) {
    for (;;) {
      let chosenId = null;
      let chosenAt = Infinity;
      for (const [id, timer] of timers) {
        if (timer.at <= target && timer.at < chosenAt) {
          chosenAt = timer.at;
          chosenId = id;
        }
      }
      if (chosenId === null) break;
      const timer = timers.get(chosenId);
      timers.delete(chosenId);
      if (clock < timer.at) clock = timer.at;
      if (timer.interval) {
        timers.set(chosenId, { ...timer, at: timer.at + timer.interval });
      }
      try {
        timer.handler(...timer.args);
      } catch (error) {
        recordError(error);
      }
      await flushMicrotasks();
    }
  }

  function vSetTimeout(handler, delay, ...args) {
    const id = nextTimerId;
    nextTimerId += 1;
    timers.set(id, {
      handler,
      args,
      at: clock + Math.max(0, Number(delay) || 0),
      interval: 0,
    });
    return id;
  }

  function vSetInterval(handler, delay, ...args) {
    const id = nextTimerId;
    nextTimerId += 1;
    const interval = Math.max(1, Number(delay) || 1);
    timers.set(id, { handler, args, at: clock + interval, interval });
    return id;
  }

  function vClearTimeout(id) {
    timers.delete(id);
  }

  function vRequestAnimationFrame(callback) {
    const id = nextTimerId;
    nextTimerId += 1;
    rafQueue.push({ id, callback });
    return id;
  }

  function vCancelAnimationFrame(id) {
    const index = rafQueue.findIndex((item) => item.id === id);
    if (index !== -1) rafQueue.splice(index, 1);
  }

  async function tick(ms = 0) {
    const target = clock + Math.max(0, Number(ms) || 0);
    for (let round = 0; round < 4; round += 1) {
      await flushMicrotasks();
      runRaf();
      await runDueTimers(target);
    }
    if (clock < target) clock = target;
    await flushMicrotasks();
    runRaf();
    await flushMicrotasks();
  }

  const settle = () => tick(0);

  // --- DOM reconstruit depuis index.html ---------------------------------
  const document = dom.buildDocument(READ_SOURCES.index);

  // --- cible "window" (les écouteurs window.* y sont raccordés) ----------
  const windowTarget = new dom.EventTarget();

  const locationObject = {
    protocol: "https:",
    href: "https://localhost/",
    origin: "https://localhost",
    hostname: "localhost",
    port: "",
    pathname: "/",
    search: "",
    hash: "",
    reload() {},
    assign() {},
    replace() {},
  };

  const navigatorObject = {
    locks,
    userAgent: "harness-d1",
    language: "fr-FR",
    languages: ["fr-FR"],
    onLine: true,
    // Pas de serviceWorker : la branche d'enregistrement de sw.js est ignorée.
  };

  const sandbox = {
    console: consoleApi,
    setTimeout: vSetTimeout,
    clearTimeout: vClearTimeout,
    setInterval: vSetInterval,
    clearInterval: vClearTimeout,
    setImmediate: (callback) => setImmediate(callback),
    queueMicrotask: (callback) => queueMicrotask(callback),
    requestAnimationFrame: vRequestAnimationFrame,
    cancelAnimationFrame: vCancelAnimationFrame,
    crypto: globalThis.crypto,
    TextEncoder,
    TextDecoder,
    AbortController,
    localStorage: storage,
    navigator: navigatorObject,
    location: locationObject,
    document,
    HTMLElement: dom.HTMLElement,
    Event: dom.Event,
    Node: dom.Node,
    Blob: FakeBlob,
    URL: FakeURL,
    FileReader: FakeFileReader,
    File: FakeFile,
    performance: { now: () => clock },
  };

  const context = vm.createContext(sandbox, { name: "mes-taches-harness" });
  vm.runInContext("globalThis.window = globalThis;", context, {
    filename: "harness-window.js",
  });
  // window === globalThis : les écouteurs `window.addEventListener` sont
  // délégués à la cible d'événements de la fenêtre (même registre que
  // document.defaultView, sur lequel le harness déclenche `storage`).
  sandbox.addEventListener = windowTarget.addEventListener.bind(windowTarget);
  sandbox.removeEventListener = windowTarget.removeEventListener.bind(windowTarget);
  sandbox.dispatchEvent = windowTarget.dispatchEvent.bind(windowTarget);

  const load = (source, filename) =>
    vm.runInContext(source, context, { filename, displayErrors: true });

  load(READ_SOURCES.core, "core.js");
  load(READ_SOURCES.theme, "theme.js");
  load(READ_SOURCES.app, "app.js");

  document.defaultView = windowTarget;

  // --- API de test -------------------------------------------------------
  const byId = (id) => document.getElementById(id);
  const query = (selector) => document.querySelector(selector);
  const queryAll = (selector) => document.querySelectorAll(selector);

  function fire(target, type, init = {}) {
    const event = new dom.Event(type, init);
    dom.fire(target, event);
    return event;
  }

  async function addTask(text) {
    const input = byId("task-input");
    input.value = text;
    fire(byId("task-form"), "submit", { bubbles: true, cancelable: true });
    await tick(80);
  }

  function storageTasks() {
    const raw = storage.map.get(STORAGE_KEY);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch (error) {
      recordError(error);
      return null;
    }
  }

  function writeCount(key = STORAGE_KEY) {
    return storage.state.writes.filter((write) => write.key === key).length;
  }

  function itemElements() {
    return queryAll(".item");
  }

  function itemTexts() {
    return queryAll(".item__text").map((element) => element.textContent);
  }

  function itemByText(text) {
    return (
      itemElements().find((element) => {
        const label = element.querySelector(".item__text");
        return label && label.textContent === text;
      }) || null
    );
  }

  function banner() {
    const element = byId("storage-banner");
    return {
      visible: !element.hidden,
      message: byId("storage-message").textContent.trim(),
    };
  }

  function live() {
    return byId("live").textContent;
  }

  function toast() {
    return {
      visible: !byId("toast").hidden,
      message: byId("toast-text").textContent,
    };
  }

  async function undo() {
    fire(document.body, "keydown", { key: "z", ctrlKey: true, bubbles: true, cancelable: true });
    await tick(80);
  }

  function externalWrite(key, value, { dispatch = true } = {}) {
    storage.map.set(String(key), String(value));
    if (dispatch) {
      const event = new dom.Event("storage", {
        key: String(key),
        newValue: String(value),
        oldValue: null,
      });
      dom.fire(windowTarget, event);
    }
  }

  return {
    // environnement
    context,
    window: windowTarget,
    document,
    storage,
    locks,
    console: consoleApi,
    logs,
    warns,
    errors,
    sources: READ_SOURCES,
    paths: PATHS,
    storageKey: STORAGE_KEY,
    lockName: LOCK_NAME,
    blobRegistry,
    get core() {
      return sandbox.TodoCore;
    },
    get theme() {
      return sandbox.TodoTheme;
    },

    // horloge
    tick,
    settle,
    now: () => clock,
    pendingTimers: () => timers.size,

    // sélecteurs
    byId,
    query,
    queryAll,
    $: query,
    $$: queryAll,

    // actions
    fire,
    click(element) {
      const target = typeof element === "string" ? query(element) : element;
      if (!target) throw new Error(`Élément introuvable : ${String(element)}`);
      target.click();
    },
    setValue(element, value) {
      if (typeof element === "string") element = query(element);
      element.value = value;
      fire(element, "input", { bubbles: true });
      return element;
    },
    addTask,
    undo,
    externalWrite,
    makeFile(content, name) {
      return new FakeFile(content, name);
    },
    setFailWrites(value, failure = "unavailable") {
      storage.state.failWrites = Boolean(value);
      storage.state.writeFailure = failure;
    },
    setFailReads(value) {
      storage.state.failReads = Boolean(value);
    },
    removeLocks() {
      delete navigatorObject.locks;
    },
    restoreLocks() {
      navigatorObject.locks = locks;
    },

    // observations
    storageTasks,
    writeCount,
    itemElements,
    itemTexts,
    itemByText,
    banner,
    live,
    toast,
    counter: () => byId("counter").textContent,
    emptyVisible: () => !byId("empty").hidden,
    formError: () => ({
      visible: !byId("form-error").hidden,
      message: byId("form-error").textContent,
    }),
    warningsMatching(pattern) {
      return warns.filter((entry) => pattern.test(entry.message));
    },
    logsMatching(pattern) {
      return logs.filter((entry) => pattern.test(entry.message));
    },
  };
}

module.exports = {
  createApp,
  createStorage,
  createLocks,
  STORAGE_KEY,
  LOCK_NAME,
  PATHS,
  READ_SOURCES,
  unhandledRejections,
  FakeFile,
};
