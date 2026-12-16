"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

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

test("l’activation remplace le cache v10 par v11 et rend le nouveau shell disponible", async () => {
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const handlers = new Map();
  const cacheStore = new Map([["mes-taches-v10", new Set(["app.js@v10"])]]);
  let skipWaitingCalls = 0;
  let claimCalls = 0;
  const caches = {
    async open(name) {
      if (!cacheStore.has(name)) cacheStore.set(name, new Set());
      const entries = cacheStore.get(name);
      return { addAll: async (assets) => assets.forEach((asset) => entries.add(asset)) };
    },
    async keys() {
      return [...cacheStore.keys()];
    },
    async delete(name) {
      return cacheStore.delete(name);
    },
  };
  const self = {
    addEventListener(type, handler) {
      handlers.set(type, handler);
    },
    skipWaiting() {
      skipWaitingCalls += 1;
      return Promise.resolve();
    },
    clients: {
      claim() {
        claimCalls += 1;
        return Promise.resolve();
      },
    },
  };
  const context = { self, caches, URL };
  vm.runInNewContext(sw, context);
  const appShell = Array.from(vm.runInNewContext("APP_SHELL", context));

  async function dispatch(type) {
    let pending;
    handlers.get(type)({ waitUntil(promise) { pending = Promise.resolve(promise); } });
    assert.ok(pending, `${type} must register its lifecycle promise`);
    await pending;
  }

  await dispatch("install");
  await dispatch("activate");

  assert.equal(skipWaitingCalls, 1);
  assert.equal(claimCalls, 1);
  assert.equal(cacheStore.has("mes-taches-v10"), false, "l’ancien cache doit être supprimé");
  assert.deepEqual([...cacheStore.keys()], ["mes-taches-v11"]);
  const newCache = cacheStore.get("mes-taches-v11");
  assert.ok(appShell.every((asset) => newCache.has(asset)), "le shell v11 doit être précaché");
});

test("le service worker précache des fichiers présents", () => {
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const assets = [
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
  ];

  assert.match(sw, /self\.addEventListener\("fetch"/);
  assert.match(sw, /CACHE_NAME/);

  for (const asset of assets) {
    assert.ok(sw.includes(`"${asset}"`), asset);
    assert.ok(fs.existsSync(path.join(ROOT, asset)), asset);
  }
});
