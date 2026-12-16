"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

// Contrat maintenu indépendamment de APP_SHELL dans sw.js.
// "./" et index.html sont tous deux requis : le Service Worker peut servir
// l’un ou l’autre comme document de navigation hors ligne.
const REQUIRED_SHELL = Object.freeze([
  "./",
  "index.html",
  "styles.css",
  "theme.js",
  "core.js",
  "app.js",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
]);

function createDeferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function createWorkerHarness(source, options = {}) {
  const handlers = new Map();
  const cacheStore = options.cacheStore || new Map();
  const state = {
    calls: [],
    skipWaitingCalls: 0,
    skipWaitingBeforePrecache: false,
    claimCalls: 0,
    deleteCalls: 0,
    precacheComplete: false,
    dispatched: { install: 0, activate: 0 },
  };

  const caches = {
    async open(name) {
      state.calls.push(`open:${name}`);
      if (!cacheStore.has(name)) cacheStore.set(name, new Set());
      const entries = cacheStore.get(name);
      return {
        async addAll(assets) {
          const list = Array.from(assets);
          state.calls.push("addAll:start");
          if (options.beforeAddAll) await options.beforeAddAll(list);
          list.forEach((asset) => entries.add(asset));
          state.precacheComplete = true;
          state.calls.push("addAll:complete");
        },
      };
    },
    async keys() {
      return Array.from(cacheStore.keys());
    },
    async delete(name) {
      state.deleteCalls += 1;
      state.calls.push(`delete:${name}`);
      return cacheStore.delete(name);
    },
  };

  const self = {
    location: { origin: "https://mes-taches.test" },
    addEventListener(type, handler) {
      handlers.set(type, handler);
    },
    skipWaiting() {
      state.skipWaitingCalls += 1;
      state.calls.push("skipWaiting");
      if (!state.precacheComplete) state.skipWaitingBeforePrecache = true;
      return Promise.resolve();
    },
    clients: {
      claim() {
        state.claimCalls += 1;
        state.calls.push("clients.claim");
        return Promise.resolve();
      },
    },
  };

  const context = { self, caches, URL };
  vm.runInNewContext(source, context);
  const appShell = Array.from(vm.runInNewContext("APP_SHELL", context));
  return { handlers, cacheStore, state, appShell };
}

function dispatchLifecycle(worker, type) {
  const handler = worker.handlers.get(type);
  assert.equal(typeof handler, "function", `le gestionnaire ${type} doit exister`);
  worker.state.dispatched[type] += 1;
  let pending;
  handler({
    waitUntil(promise) {
      assert.equal(pending, undefined, `${type} ne doit enregistrer qu’une promesse`);
      pending = Promise.resolve(promise);
    },
  });
  assert.ok(pending, `${type} doit enregistrer sa promesse de cycle de vie`);
  return pending;
}

function readHtmlLocalResources(html) {
  const resources = new Set();
  for (const match of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
    resources.add(match[1]);
  }
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0];
    const rel = tag.match(/\brel=["']([^"']+)["']/i);
    if (!rel || !/^(stylesheet|icon|apple-touch-icon|manifest)$/i.test(rel[1])) continue;
    const href = tag.match(/\bhref=["']([^"']+)["']/i);
    if (href) resources.add(href[1]);
  }
  return resources;
}

test("le manifeste PWA est complet et ses icônes existent", () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8")
  );

  assert.equal(manifest.lang, "fr");
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.name.length > 0);
  assert.ok(manifest.icons.length >= 3);

  const purposes = manifest.icons.map((icon) => icon.purpose);
  assert.ok(purposes.includes("any"));
  assert.ok(purposes.includes("maskable"));

  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(ROOT, icon.src)), icon.src);
  }
});

test("le précache v11 est complet avant skipWaiting et l’activation remplace v10", async () => {
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const oldCache = new Set(["index.html@v10"]);
  const cacheStore = new Map([["mes-taches-v10", oldCache]]);
  const addAllGate = createDeferred();
  let signalAddAllStarted;
  const addAllStarted = new Promise((resolve) => {
    signalAddAllStarted = resolve;
  });
  const worker = createWorkerHarness(sw, {
    cacheStore,
    async beforeAddAll() {
      signalAddAllStarted();
      await addAllGate.promise;
    },
  });

  let installPromise;
  try {
    installPromise = dispatchLifecycle(worker, "install");
    await addAllStarted;

    const callsBeforePrecacheSuccess = worker.state.calls.slice();
    const skipWaitingCallsBeforePrecacheSuccess = worker.state.skipWaitingCalls;
    const precacheCompleteBeforeRelease = worker.state.precacheComplete;

    addAllGate.resolve();
    await installPromise;

    assert.deepEqual(callsBeforePrecacheSuccess, [
      "open:mes-taches-v11",
      "addAll:start",
    ]);
    assert.equal(skipWaitingCallsBeforePrecacheSuccess, 0, "pas de skipWaiting pendant addAll");
    assert.equal(precacheCompleteBeforeRelease, false, "addAll est encore en attente");
    assert.equal(worker.state.precacheComplete, true, "addAll doit avoir terminé avec succès");
    assert.equal(worker.state.skipWaitingCalls, 1);
    assert.equal(worker.state.skipWaitingBeforePrecache, false);
    assert.ok(
      worker.state.calls.indexOf("addAll:complete") < worker.state.calls.indexOf("skipWaiting"),
      "skipWaiting doit suivre la résolution réussie d’addAll"
    );

    await dispatchLifecycle(worker, "activate");

    assert.equal(worker.state.claimCalls, 1);
    assert.equal(cacheStore.has("mes-taches-v10"), false, "l’ancien cache doit être supprimé après activation");
    assert.deepEqual(Array.from(cacheStore.keys()), ["mes-taches-v11"]);
    const newCache = cacheStore.get("mes-taches-v11");
    assert.deepEqual(Array.from(newCache).sort(), worker.appShell.slice().sort());
  } finally {
    addAllGate.resolve();
    if (installPromise) await Promise.allSettled([installPromise]);
  }
});

test("un échec d’addAll rejette l’installation et préserve v10 sans activer v11", async () => {
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const oldCache = new Set(["index.html@v10", "offline-shell@v10"]);
  const cacheStore = new Map([["mes-taches-v10", oldCache]]);
  const precacheError = new Error("NetworkError: échec de téléchargement de app.js");
  const worker = createWorkerHarness(sw, {
    cacheStore,
    async beforeAddAll(assets) {
      assert.ok(assets.includes("app.js"), "l’échec simulé touche une ressource du shell");
      throw precacheError;
    },
  });

  // Le navigateur ne déclenche activate qu’après une installation réussie.
  // Ce simulateur n’avance donc l’état actif et ne dispatch activate qu’après
  // la résolution de la promesse enregistrée par install.waitUntil().
  let activeCacheName = "mes-taches-v10";
  const installation = (async () => {
    await dispatchLifecycle(worker, "install");
    activeCacheName = "mes-taches-v11";
    await dispatchLifecycle(worker, "activate");
  })();
  const [installOutcome] = await Promise.allSettled([installation]);

  assert.equal(installOutcome.status, "rejected", "l’erreur de précache ne doit pas être absorbée");
  assert.match(installOutcome.reason.message, /échec de téléchargement de app\.js/);
  assert.equal(worker.state.skipWaitingCalls, 0);
  assert.equal(worker.state.precacheComplete, false);
  assert.equal(activeCacheName, "mes-taches-v10", "v11 ne doit pas devenir actif");
  assert.equal(worker.state.dispatched.activate, 0, "aucune activation après l’échec d’installation");
  assert.equal(worker.state.deleteCalls, 0, "aucune purge destructive ne doit être déclenchée");
  assert.equal(cacheStore.has("mes-taches-v10"), true, "le cache v10 doit rester disponible");
  assert.equal(cacheStore.get("mes-taches-v10"), oldCache);
  assert.deepEqual(Array.from(oldCache), ["index.html@v10", "offline-shell@v10"]);
  assert.equal(cacheStore.has("mes-taches-v11"), true, "v11 est le cache candidat distinct");
  assert.deepEqual(Array.from(cacheStore.get("mes-taches-v11")), [], "le précache candidat a échoué");
});

test("APP_SHELL couvre la référence indépendante et les ressources utilisées par le shell", () => {
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const worker = createWorkerHarness(sw);
  const appShell = worker.appShell;
  const appShellSet = new Set(appShell);

  assert.match(sw, /self\.addEventListener\("fetch"/);
  assert.equal(appShellSet.size, appShell.length, "APP_SHELL ne doit contenir aucun doublon");
  assert.deepEqual(
    Array.from(appShellSet).sort(),
    REQUIRED_SHELL.slice().sort(),
    "APP_SHELL doit respecter la liste de référence indépendante"
  );

  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const markupResources = readHtmlLocalResources(html);
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8")
  );
  const appResources = new Set([
    ...markupResources,
    ...manifest.icons.map((icon) => icon.src),
  ]);
  const requiredFileResources = REQUIRED_SHELL.filter(
    (asset) => asset !== "./" && asset !== "index.html"
  );
  assert.deepEqual(
    Array.from(appResources).sort(),
    requiredFileResources.slice().sort(),
    "la référence doit rester cohérente avec les scripts, styles, liens et icônes du shell"
  );

  for (const asset of REQUIRED_SHELL) {
    assert.ok(appShell.includes(asset), `${asset} doit être précaché`);
    if (asset === "./") continue;
    assert.ok(fs.existsSync(path.join(ROOT, asset)), `${asset} doit exister dans le dépôt`);
  }
});
