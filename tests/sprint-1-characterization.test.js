"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../core.js");
const { createApp, createStorage } = require("./harness/env.js");

// Tests de caractérisation Sprint 1.
// Ils figent les trois comportements observés sur la référence auditée.
// Les assertions seront inversées au fil des corrections F01, F02 et F03.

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
  assert.match(app.live(), /Export impossible|données.*lisibles/i);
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

test("S1-CAR-F03 — la normalisation actuelle convertit la chaîne false en true", () => {
  const source = [
    { ...validTask("Alpha"), done: "false" },
    { id: "invalid", text: 42, done: false, createdAt: 1767225600000 },
  ];

  const normalized = Core.normalizeTasks(source);

  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].done, true);
});
