"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp, createStorage } = require("./harness/env.js");

// Tests de non-régression du Sprint 1.
// Ils vérifient la préservation du stockage, les exports explicites et
// la validation stricte des imports avant confirmation.

function validTask(text, id = text) {
  return {
    id,
    text,
    done: false,
    createdAt: Date.parse("2026-01-01T00:00:00.000Z"),
  };
}

test("S1-F01 — une entrée invalide bloque les mutations sans modifier le stockage brut", async () => {
  const storage = createStorage();
  const raw = JSON.stringify([
    validTask("Alpha"),
    { id: "invalid", text: 42, done: false, createdAt: 1767225600000 },
  ]);
  storage.map.set("taches.v1", raw);

  const app = createApp({ storage });
  await app.tick(20);
  const writesBefore = app.writeCount();

  await app.addTask("Gamma");

  assert.equal(storage.map.get("taches.v1"), raw, "le JSON brut doit rester strictement inchangé");
  assert.equal(app.writeCount(), writesBefore, "aucune écriture ne doit être tentée");
  assert.deepEqual(app.itemTexts(), [], "les données non validées ne doivent pas être publiées");
  assert.ok(app.banner().visible, "le problème doit être signalé");
});

test("S1-F01 — une restauration explicite exige d'abord une copie brute", async () => {
  const storage = createStorage();
  const raw = JSON.stringify([{ id: "invalid", text: 42 }]);
  storage.map.set("taches.v1", raw);
  const app = createApp({ storage });
  await app.tick(20);

  const file = app.makeFile(JSON.stringify([validTask("Restaurée")]), "restore.json");
  const input = app.byId("settings-import-file");
  input.files = [file];
  app.fire(input, "change", { bubbles: true });
  await app.tick(60);

  app.click("#settings-import-replace");
  await app.tick(10);
  app.click("#settings-import-replace");
  await app.tick(100);

  assert.equal(storage.map.get("taches.v1"), raw, "le remplacement doit être bloqué sans copie brute");
  assert.match(app.byId("settings-status").textContent, /Exportez d'abord la copie brute/i);
});

test("S1-F01 — copie brute exportée puis remplacement confirmé restaure un stockage valide", async () => {
  const storage = createStorage();
  const raw = JSON.stringify([{ id: "invalid", text: 42 }]);
  storage.map.set("taches.v1", raw);
  const app = createApp({ storage });
  await app.tick(20);

  const file = app.makeFile(JSON.stringify([validTask("Restaurée")]), "restore.json");
  const input = app.byId("settings-import-file");
  input.files = [file];
  app.fire(input, "change", { bubbles: true });
  await app.tick(60);

  app.click("#storage-export");
  await app.tick(20);
  const backup = Array.from(app.blobRegistry.values()).at(-1);
  const backupPayload = JSON.parse(await backup.text());
  assert.equal(backupPayload.raw, raw);

  app.click("#settings-import-replace");
  await app.tick(10);
  app.click("#settings-import-replace");
  await app.tick(120);

  assert.deepEqual(app.storageTasks().map((task) => task.text), ["Restaurée"]);
  assert.equal(app.banner().visible, false);
});

test("S1-F02 — un stockage illisible bloque l'export normal sans faux succès", async () => {
  const storage = createStorage();
  storage.state.failReads = true;
  const app = createApp({ storage });
  await app.tick(20);
  const blobsBefore = app.blobRegistry.size;

  app.click("#settings-open");
  app.click("#settings-export");
  await app.tick(20);

  assert.equal(app.blobRegistry.size, blobsBefore, "aucun fichier vide ne doit être généré");
  assert.doesNotMatch(app.byId("settings-status").textContent, /Export des tâches téléchargé/);
  assert.ok(app.banner().visible, "le stockage illisible doit être signalé");
  assert.match(app.banner().message, /Impossible|illisible|lecture/i);
});

test("S1-F02 — une copie brute invalide est exportée uniquement comme récupération avertie", async () => {
  const storage = createStorage();
  const raw = JSON.stringify([validTask("Alpha"), { id: "invalid", text: 42 }]);
  storage.map.set("taches.v1", raw);
  const app = createApp({ storage });
  await app.tick(20);

  app.click("#storage-export");
  await app.tick(20);

  const blobs = Array.from(app.blobRegistry.values());
  assert.ok(blobs.length > 0, "la copie brute doit être exportable");
  const payload = JSON.parse(await blobs[blobs.length - 1].text());
  assert.equal(payload.format, "mes-taches-raw-recovery");
  assert.equal(payload.raw, raw);
  assert.match(payload.warning, /non validée|non directement réimportable/i);
});

test("S1-F03 — l'aperçu expose les entrées rejetées et les conversions avant confirmation", async () => {
  const storage = createStorage();
  const app = createApp({ storage });
  await app.tick(20);

  const source = [
    validTask("Alpha"),
    { ...validTask("Faux"), done: "false" },
    { id: "invalid", text: 42, done: false, createdAt: 1767225600000 },
    { text: "  Beta  ", done: false, createdAt: 1767225600000 },
  ];
  const file = app.makeFile(JSON.stringify({ version: 1, tasks: source }), "mix.json");
  const input = app.byId("settings-import-file");
  input.files = [file];
  app.fire(input, "change", { bubbles: true });
  await app.tick(60);

  const summary = app.byId("settings-import-summary").textContent;
  assert.match(summary, /4 source/);
  assert.match(summary, /2 acceptée/);
  assert.match(summary, /2 rejetée/);
  assert.match(summary, /2 conversion/);
  assert.deepEqual(app.storageTasks(), [], "aucune donnée ne doit être écrite avant confirmation");

  app.click("#settings-import-merge");
  await app.tick(160);

  const imported = app.storageTasks();
  assert.deepEqual(imported.map((task) => task.text).sort(), ["Alpha", "Beta"]);
  assert.equal(imported.find((task) => task.text === "Beta").done, false);
});

test("S1-F03 — annuler l'aperçu d'import ne modifie pas le stockage", async () => {
  const storage = createStorage();
  const app = createApp({ storage });
  await app.tick(20);

  const file = app.makeFile(JSON.stringify([validTask("Alpha")]), "alpha.json");
  const input = app.byId("settings-import-file");
  input.files = [file];
  app.fire(input, "change", { bubbles: true });
  await app.tick(60);

  app.click("#settings-import-cancel");
  await app.tick(30);

  assert.equal(storage.map.has("taches.v1"), false);
  assert.equal(app.writeCount(), 0);
});
