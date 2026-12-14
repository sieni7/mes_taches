"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const theme = fs.readFileSync(path.join(ROOT, "theme.js"), "utf8");
const styles = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");

test("le sélecteur de tri est un menu accessible", () => {
  assert.match(html, /class="sort__control"/);
  assert.match(html, /id="sort-label">Trier par</);
  assert.match(html, /id="sort-trigger"[\s\S]*?aria-haspopup="listbox"/);
  assert.match(html, /aria-controls="sort-menu"/);
  assert.match(html, /<ul class="sort__menu" id="sort-menu" role="listbox"/);
  assert.match(html, /class="sort__icon"/);
  assert.match(html, /class="sort__chevron"/);

  for (const value of ["manual", "new", "old", "todo"]) {
    assert.ok(html.includes(`data-sort="${value}"`), value);
  }

  assert.match(styles, /\.sort__option:focus-visible/);
  assert.match(app, /sortMenu\.hidden/);
  assert.match(app, /event\.key === "ArrowDown"/);
});

test("les identifiants du document sont uniques", () => {
  const ids = Array.from(html.matchAll(/\bid="([^"]+)"/g), (match) => match[1]);
  assert.equal(new Set(ids).size, ids.length, "identifiant dupliqué");
});

test("l’aide clavier est présente et accessible", () => {
  assert.match(html, /id="shortcuts-open"/);
  assert.match(html, /id="shortcuts-dialog"/);
  assert.match(html, /id="shortcuts-title"/);
  assert.match(html, /id="shortcuts-close"/);
  assert.match(html, /aria-keyshortcuts="\?"/);
  assert.match(html, /<kbd>Ctrl<\/kbd>/);
  assert.match(app, /event\.key === "\?"/);
  assert.match(app, /shortcutsDialog\.showModal\(\)/);
});

test("le thème est chargé avant les styles et propose trois choix", () => {
  const themeIndex = html.indexOf('src="theme.js"');
  const stylesIndex = html.indexOf('href="styles.css"');
  assert.ok(themeIndex !== -1, "theme.js doit être chargé");
  assert.ok(stylesIndex !== -1, "styles.css doit être chargé");
  assert.ok(themeIndex < stylesIndex, "theme.js doit précéder styles.css");

  for (const choice of ["auto", "light", "dark"]) {
    assert.ok(html.includes(`data-theme-choice="${choice}"`), choice);
  }

  assert.match(html, /<meta name="theme-color" id="theme-color"/);
});

test("le choix de thème est persisté et appliqué", () => {
  assert.match(theme, /const KEY = "taches\.theme\.v1"/);
  assert.match(theme, /prefers-color-scheme: dark/);
  assert.match(theme, /dataset\.theme/);
  assert.match(theme, /window\.TodoTheme/);
  assert.match(app, /Theme\.set\(preference\)/);
  assert.match(app, /Theme\.KEY/);
});

test("le layout et le dialogue restent adaptables avec un texte agrandi", () => {
  assert.match(styles, /\.app\s*\{[^}]*min-width:\s*0\s*;/s);
  assert.match(styles, /\.dialog__header\s*\{[^}]*flex-wrap:\s*wrap\s*;/s);
  assert.match(styles, /\.settings__group\s*\{[^}]*min-width:\s*0\s*;/s);
  assert.match(styles, /\.segmented\s*\{[^}]*flex-wrap:\s*wrap\s*;/s);
});
