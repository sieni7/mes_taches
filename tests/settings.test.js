"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const Core = require("../core.js");

const ROOT = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const theme = fs.readFileSync(path.join(ROOT, "theme.js"), "utf8");
const styles = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");

function cssBlock(selector) {
  const start = styles.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `bloc CSS ${selector}`);
  const end = styles.indexOf("}", start);
  return styles.slice(start, end);
}

function cssValue(block, token) {
  const match = block.match(new RegExp(`${token}:\\s*(#[0-9a-fA-F]{3,8})`));
  assert.ok(match, `token ${token}`);
  return match[1];
}

function luminance(hex) {
  const raw = hex.replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((char) => char + char)
          .join("")
      : raw.slice(0, 6);
  const channels = [0, 2, 4].map((index) => parseInt(full.slice(index, index + 2), 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4)
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a, b) {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

test("normalizeSettings applique les valeurs par défaut", () => {
  assert.deepEqual(Core.normalizeSettings(null), Core.SETTINGS_DEFAULTS);
  assert.deepEqual(Core.normalizeSettings({}), Core.SETTINGS_DEFAULTS);
});

test("normalizeSettings rejette les valeurs invalides", () => {
  const settings = Core.normalizeSettings({
    version: 99,
    accent: "neon",
    density: "dense",
    fontScale: 150,
    showProgress: "non",
    afterAdd: "nimporte",
    confirmDelete: 1,
    unknown: true,
  });

  assert.deepEqual(settings, Core.SETTINGS_DEFAULTS);
  assert.equal("unknown" in settings, false);
});

test("normalizeSettings conserve les valeurs valides", () => {
  const settings = Core.normalizeSettings({
    accent: "sapin",
    density: "compact",
    fontScale: "112",
    showProgress: false,
    afterAdd: "stay",
    confirmDelete: true,
  });

  assert.equal(settings.accent, "sapin");
  assert.equal(settings.density, "compact");
  assert.equal(settings.fontScale, 112);
  assert.equal(settings.showProgress, false);
  assert.equal(settings.afterAdd, "stay");
  assert.equal(settings.confirmDelete, true);
  assert.equal(settings.version, 1);
});

test("les accents annoncés existent dans le noyau", () => {
  assert.deepEqual(Core.ACCENTS.slice(), [
    "indigo",
    "ocean",
    "sapin",
    "prune",
    "terracotta",
    "rose",
  ]);
});

test("les six accents sont proposés dans les paramètres", () => {
  for (const accent of Core.ACCENTS) {
    assert.ok(
      html.includes(`name="settings-accent" value="${accent}"`),
      `accent ${accent}`
    );
    assert.ok(
      html.includes(`data-accent-choice="${accent}"`),
      `pastille ${accent}`
    );
  }
});

test("le thème applique l’accent avant les styles", () => {
  assert.match(theme, /const SETTINGS_KEY = "taches\.parametres\.v1"/);
  assert.match(theme, /function readAccent\(/);
  assert.match(theme, /dataset\.accent/);
  assert.match(theme, /applyAccent\(readAccent\(\)\)/);
  assert.match(app, /Theme\.applyAccent\(settings\.accent\)/);
});

test("chaque accent définit les tokens en clair et en sombre", () => {
  for (const accent of Core.ACCENTS) {
    const lightBlock = cssBlock(`:root[data-accent="${accent}"]`);
    const darkBlock = cssBlock(`:root[data-accent="${accent}"][data-theme="dark"]`);

    for (const token of [
      "--primary",
      "--primary-hover",
      "--primary-soft",
      "--accent",
      "--accent-dark",
      "--accent-ink",
      "--accent-soft",
      "--on-accent",
      "--bg-glow",
    ]) {
      assert.match(lightBlock, new RegExp(`${token}:\\s*\\S`), `${accent} clair ${token}`);
      assert.match(darkBlock, new RegExp(`${token}:\\s*\\S`), `${accent} sombre ${token}`);
    }
  }
});

test("les accents passent le contraste AA en clair et en sombre", () => {
  const cards = { light: "#ffffff", dark: "#111b36" };

  for (const accent of Core.ACCENTS) {
    const lightBlock = cssBlock(`:root[data-accent="${accent}"]`);
    const darkBlock = cssBlock(`:root[data-accent="${accent}"][data-theme="dark"]`);

    for (const [themeName, block] of [["light", lightBlock], ["dark", darkBlock]]) {
      const accentColor = cssValue(block, "--accent");
      const accentDark = cssValue(block, "--accent-dark");
      const primary = cssValue(block, "--primary");
      const primaryHover = cssValue(block, "--primary-hover");
      const ink = cssValue(block, "--accent-ink");
      const onAccent = cssValue(block, "--on-accent");

      assert.ok(
        contrast(accentColor, onAccent) >= 4.5,
        `${accent} ${themeName}: ${accentColor} sur ${onAccent}`
      );
      assert.ok(
        contrast(accentDark, onAccent) >= 4.5,
        `${accent} ${themeName} accent sombre: ${accentDark} sur ${onAccent}`
      );
      assert.ok(
        contrast(primary, onAccent) >= 4.5,
        `${accent} ${themeName} bouton: ${primary} sur ${onAccent}`
      );
      assert.ok(
        contrast(primaryHover, onAccent) >= 4.5,
        `${accent} ${themeName} bouton survol: ${primaryHover} sur ${onAccent}`
      );
      assert.ok(
        contrast(ink, cards[themeName]) >= 4.5,
        `${accent} ${themeName} texte: ${ink} sur ${cards[themeName]}`
      );
    }
  }
});

test("le choix d’accent recolore les actions principales", () => {
  const primaries = Core.ACCENTS.map((accent) =>
    cssValue(cssBlock(`:root[data-accent="${accent}"]`), "--primary")
  );

  assert.equal(new Set(primaries).size, Core.ACCENTS.length);
  assert.match(styles, /\.form__button\s*\{[^}]*background:\s*var\(--primary\)/);
  assert.match(styles, /\.filters__button\.is-active\s*\{[^}]*background:\s*var\(--primary\)/);
});

test("les actions du panneau Paramètres sont des boutons soignés", () => {
  assert.match(
    html,
    /id="settings-export"[\s\S]*?class="button__icon"[\s\S]*?Exporter mes tâches/
  );
  assert.match(html, /id="settings-export"[^>]*aria-describedby="settings-export-help"/);
  assert.match(html, /id="settings-export-help"/);
  assert.match(html, /id="settings-close"[\s\S]*?class="button__icon"[\s\S]*?Fermer/);
  assert.equal((html.match(/id="settings-close"/g) || []).length, 1, "un seul bouton Fermer");
  assert.match(html, /class="dialog__header"[\s\S]*?id="settings-title"[\s\S]*?id="settings-close"/);
  assert.match(styles, /\.button\s*\{[^}]*min-height:\s*48px[^}]*background:\s*var\(--primary\)/);
  assert.match(styles, /\.button__icon\s*\{/);
  assert.match(styles, /\.settings__action:hover\s*\{[^}]*background:\s*var\(--accent\)/);
  assert.match(styles, /\.dialog__actions\s*\{[^}]*position:\s*sticky/);
  assert.match(styles, /\.dialog__header\s*\{[^}]*position:\s*sticky[^}]*backdrop-filter:[^;}]*blur/);
  assert.match(styles, /\.dialog__close\s*\{/);
  assert.match(styles, /\.dialog::-webkit-scrollbar-thumb\s*\{[^}]*background-clip:\s*padding-box/);
  assert.match(styles, /scrollbar-gutter:\s*stable/);
  assert.match(styles, /\.settings__step\s*\{/);
});

test("la densité et l’échelle de texte sont proposées dans les paramètres", () => {
  for (const value of Core.DENSITIES) {
    assert.ok(
      html.includes(`name="settings-density" value="${value}"`),
      `densité ${value}`
    );
  }
  for (const value of Core.FONT_SCALES) {
    assert.ok(
      html.includes(`name="settings-font-scale" value="${value}"`),
      `échelle ${value}`
    );
  }

  assert.match(app, /function syncSettingsAppearance\(/);
  assert.match(app, /settingsDensity\.addEventListener\("change"/);
  assert.match(app, /settingsFontScale\.addEventListener\("change"/);
  assert.match(app, /saveSettings\(\{ \.\.\.settings, density: radio\.value \}\)/);
  assert.match(app, /saveSettings\(\{ \.\.\.settings, fontScale: Number\(radio\.value\) \}\)/);
});

test("la densité et l’échelle sont appliquées avant les styles", () => {
  assert.match(theme, /function readSettings\(/);
  assert.match(theme, /normalizeSettings/);
  assert.match(theme, /function applyAppearance\(/);
  assert.match(theme, /dataset\.density/);
  assert.match(theme, /dataset\.fontScale/);
  assert.match(theme, /applyAppearance\(readSettings\(\)\)/);
  assert.match(theme, /applyAppearance, set/);
  assert.match(app, /Theme\.applyAppearance\(settings\)/);
});

test("les styles de densité et d’échelle préservent les cibles tactiles", () => {
  assert.match(
    styles,
    /:root\[data-density="compact"\] \.item\s*\{[^}]*padding:\s*6px 10px[^}]*margin-bottom:\s*6px/
  );
  assert.match(styles, /:root\[data-font-scale="112"\]\s*\{[^}]*font-size:\s*112%/);
  assert.match(styles, /:root\[data-font-scale="125"\]\s*\{[^}]*font-size:\s*125%/);

  assert.doesNotMatch(styles, /\[data-density="compact"\][^{]*\.item__check[^{]*\{/);
  assert.doesNotMatch(styles, /\[data-density="compact"\][^{]*\.icon-button[^{]*\{/);
  assert.doesNotMatch(styles, /\[data-density="compact"\][^{]*\.item__handle[^{]*\{/);

  const check = cssBlock(".item__check");
  const width = Number((check.match(/width:\s*(\d+)px/) || [])[1]);
  const height = Number((check.match(/height:\s*(\d+)px/) || [])[1]);
  assert.ok(width >= 44, `case largeur ${width}px`);
  assert.ok(height >= 44, `case hauteur ${height}px`);
});

test("les préférences de comportement sont branchées", () => {
  assert.match(html, /id="settings-show-progress" checked/);
  for (const value of Core.AFTER_ADD) {
    assert.ok(
      html.includes(`name="settings-after-add" value="${value}"`),
      `après ajout ${value}`
    );
  }
  assert.match(html, /id="settings-confirm-delete"/);

  assert.match(app, /settingsShowProgress\.addEventListener\("change"/);
  assert.match(app, /settingsAfterAdd\.addEventListener\("change"/);
  assert.match(app, /settingsConfirmDelete\.addEventListener\("change"/);
  assert.match(app, /progress\.hidden = total === 0 \|\| !settings\.showProgress/);
  assert.match(app, /settings\.afterAdd === "show-all"/);
  assert.match(app, /settings\.afterAdd === "stay"/);
  assert.match(app, /settings\.confirmDelete/);
  assert.match(app, /function askConfirm\(/);
  assert.match(app, /function performDelete\(/);
  assert.match(app, /onConfirm: performClearDone/);
  assert.match(app, /onConfirm: \(\) => performDelete\(id\)/);

  assert.match(styles, /\.settings__check\s*\{[^}]*min-height:\s*44px/);
});

test("le panneau d’import est présent et câblé", () => {
  assert.match(html, /id="settings-import"[\s\S]*?Importer une sauvegarde \(JSON\)/);
  assert.match(html, /id="settings-import-file"[^>]*accept="\.json,application\/json"[^>]*hidden/);
  assert.match(html, /id="settings-import-panel" hidden/);
  assert.match(html, /id="settings-import-summary"/);
  assert.match(html, /id="settings-import-merge"/);
  assert.match(html, /id="settings-import-replace"/);
  assert.match(html, /id="settings-import-cancel"/);
  assert.match(html, /id="settings-import-warning" hidden/);
  assert.match(html, /id="settings-import-error" role="alert" hidden/);

  assert.match(app, /const MAX_IMPORT_BYTES = 2 \* 1024 \* 1024/);
  assert.match(app, /Core\.normalizeImportPayload/);
  assert.match(app, /Core\.mergeTasks/);
  assert.match(app, /file\.text\(\)/);
  assert.match(app, /function performImport\(/);
  assert.match(app, /pendingReplace/);
  assert.match(app, /settingsImportFile\.addEventListener\("change"/);
  assert.match(app, /settingsImportReplace\.addEventListener\("click"/);
  assert.match(app, /settingsImportCancel\.addEventListener\("click"/);

  const importCode = app.slice(
    app.indexOf("function readFileText("),
    app.indexOf("function closeMenu(")
  );
  assert.ok(importCode.length > 0, "bloc import localisé");
  assert.doesNotMatch(importCode, /innerHTML/);
  assert.doesNotMatch(importCode, /insertAdjacentHTML/);

  assert.match(styles, /\.settings__import\s*\{/);
  assert.match(styles, /\.settings__import-warning/);
  assert.match(styles, /\.settings__import-error/);
});

test("le panneau Paramètres est présent et accessible", () => {
  assert.match(html, /id="settings-open"[\s\S]*?aria-label="Paramètres"/);
  assert.match(html, /aria-haspopup="dialog"/);
  assert.match(html, /<dialog class="dialog dialog--settings" id="settings-dialog"/);
  assert.match(html, /aria-labelledby="settings-title"/);
  assert.match(html, /id="settings-appearance"[\s\S]*?>1<\/span>[\s\S]*?>Apparence<\/span>/);
  assert.match(html, /id="settings-behavior"[\s\S]*?>2<\/span>[\s\S]*?>Comportement<\/span>/);
  assert.match(html, /id="settings-data"[\s\S]*?>3<\/span>[\s\S]*?>Données<\/span>/);
  assert.match(html, /id="settings-about"[\s\S]*?>4<\/span>[\s\S]*?>À propos<\/span>/);

  for (const value of ["auto", "light", "dark"]) {
    assert.ok(
      html.includes(`name="settings-theme" value="${value}"`),
      `thème ${value}`
    );
  }

  assert.match(html, /id="settings-export"/);
  assert.match(html, /id="settings-shortcuts"/);
  assert.match(html, /id="settings-reset"/);
  assert.match(html, /id="settings-reset-confirm" hidden/);
  assert.match(html, /id="settings-undo" hidden/);
  assert.match(html, /id="settings-undo-button"/);
  assert.match(html, /id="settings-version"/);
  assert.match(html, /id="settings-count"/);
  assert.match(html, /id="settings-storage"/);
  assert.match(html, /<dt>Auteur<\/dt>\s*<dd>Oulai Siéni<\/dd>/);
  assert.match(html, /<dt>Licence<\/dt>\s*<dd>MIT<\/dd>/);
  assert.match(html, /© Déc 2026 Oulai Siéni · Licence MIT/);
});

test("l’auteur et la licence MIT sont déclarés", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const license = fs.readFileSync(path.join(ROOT, "LICENSE"), "utf8");
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");

  assert.equal(pkg.author, "Oulai Siéni");
  assert.equal(pkg.license, "MIT");
  assert.match(license, /^MIT License/);
  assert.match(license, /Copyright \(c\) Décembre 2026 Oulai Siéni/);
  assert.match(readme, /Oulai Siéni/);
  assert.match(readme, /Licence\*\* : MIT/);
});

test("le noyau est chargé avant le thème et les styles", () => {
  const coreIndex = html.indexOf('src="core.js"');
  const themeIndex = html.indexOf('src="theme.js"');
  const stylesIndex = html.indexOf('href="styles.css"');

  assert.ok(coreIndex !== -1, "core.js doit être chargé");
  assert.ok(themeIndex !== -1, "theme.js doit être chargé");
  assert.ok(coreIndex < themeIndex, "core.js doit précéder theme.js");
  assert.ok(themeIndex < stylesIndex, "theme.js doit précéder styles.css");

  const occurrences = html.match(/src="core\.js"/g) || [];
  assert.equal(occurrences.length, 1, "core.js ne doit être chargé qu’une fois");
});

test("les interactions Paramètres sont branchées", () => {
  assert.match(app, /const SETTINGS_KEY = "taches\.parametres\.v1"/);
  assert.match(app, /Core\.normalizeSettings/);
  assert.match(app, /settingsDialog\.open/);
  assert.match(app, /function resetSettings\(/);
  assert.match(app, /exportTasks\(\)/);
  assert.match(app, /settingsDialog\.showModal\(\)/);
  assert.match(app, /const APP_VERSION = "/);
  assert.match(app, /settingsAccent\.addEventListener\("change"/);
});

test("le style des paramètres couvre les états clés", () => {
  assert.match(styles, /\.icon-button\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/);
  assert.match(styles, /\.segmented__option input:checked \+ span/);
  assert.match(styles, /\.segmented__option input:focus-visible \+ span/);
  assert.match(styles, /\.accent-option input:checked \+ \.accent-option__body/);
  assert.match(styles, /\.accent-option input:focus-visible \+ \.accent-option__body/);
  assert.match(styles, /\.settings__confirm/);
});

test("le cache PWA est incrémenté", () => {
  assert.match(sw, /const CACHE_NAME = "mes-taches-v10"/);
});

test("la version 2.2.0 est cohérente partout", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");

  assert.equal(pkg.version, "2.2.0");
  assert.match(app, /const APP_VERSION = "2\.2\.0"/);
  assert.match(html, /id="settings-version">2\.2\.0</);
  assert.match(sw, /const CACHE_NAME = "mes-taches-v10"/);
  assert.match(html, /Données stockées dans ce navigateur\. Aucun envoi\./);
  assert.match(html, /Importer une sauvegarde \(JSON\)/);
  assert.match(readme, /import permet de restaurer ou de fusionner/);
  assert.match(readme, /2 Mo et 10 000 tâches maximum/);
});
