"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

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
