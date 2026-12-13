"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");

const Core = require("../core.js");

const STAMP = 1700000000000;

function task(id, text, extra) {
  return { id, text, done: false, createdAt: STAMP, ...extra };
}

test("normalizeImportPayload accepte un tableau brut", () => {
  const payload = [task("a", "Un")];
  assert.equal(Core.normalizeImportPayload(payload), payload);
});

test("normalizeImportPayload extrait la propriété tasks", () => {
  const tasks = [task("a", "Un"), task("b", "Deux")];
  assert.deepEqual(Core.normalizeImportPayload({ tasks }), tasks);
  assert.deepEqual(Core.normalizeImportPayload({ version: 1, tasks }), tasks);
});

test("normalizeImportPayload rejette les formats non reconnus", () => {
  for (const payload of [
    null,
    undefined,
    "[]",
    42,
    {},
    { foo: 1 },
    { tasks: "nope" },
    { tasks: null },
    { tasks: {} },
  ]) {
    assert.equal(Core.normalizeImportPayload(payload), null, JSON.stringify(payload));
  }
});

test("mergeTasks ignore les doublons de texte, casse et accents compris", () => {
  const existing = [task("a", "Café"), task("b", "Pain")];
  const incoming = [task("c", "cafe"), task("d", "THÉ"), task("e", "thé")];

  const result = Core.mergeTasks(existing, incoming);

  assert.equal(result.added, 1);
  assert.equal(result.ignored, 2);
  assert.deepEqual(
    result.tasks.map((item) => item.text),
    ["Café", "Pain", "THÉ"]
  );
});

test("mergeTasks dédoublonne aussi les doublons internes au fichier", () => {
  const result = Core.mergeTasks([], [
    task("a", "Pomme"),
    task("b", "pomme"),
    task("c", "POMME"),
    task("d", "Poire"),
  ]);

  assert.equal(result.added, 2);
  assert.equal(result.ignored, 2);
  assert.deepEqual(
    result.tasks.map((item) => item.text),
    ["Pomme", "Poire"]
  );
});

test("mergeTasks régénère les IDs en collision sans perte", () => {
  const existing = [task("partage", "Un")];
  const incoming = [task("partage", "Deux"), task("partage", "Trois")];

  const result = Core.mergeTasks(existing, incoming);

  assert.equal(result.added, 2);
  assert.equal(result.ignored, 0);
  assert.equal(result.tasks.length, 3);
  assert.equal(result.tasks[0].id, "partage");
  assert.equal(new Set(result.tasks.map((item) => item.id)).size, 3);
  assert.deepEqual(
    result.tasks.map((item) => item.text),
    ["Un", "Deux", "Trois"]
  );
});

test("mergeTasks conserve done et createdAt valides du fichier", () => {
  const created = 1600000000000;
  const result = Core.mergeTasks([], [
    task("a", "Terminée", { done: true, createdAt: created }),
  ]);

  assert.equal(result.tasks[0].done, true);
  assert.equal(result.tasks[0].createdAt, created);
});

test("mergeTasks ajoute en fin de liste dans l'ordre du fichier", () => {
  const existing = [task("a", "Un"), task("b", "Deux")];
  const incoming = [
    task("c", "Trois", { createdAt: 1 }),
    task("d", "Quatre", { createdAt: 2 }),
  ];

  const result = Core.mergeTasks(existing, incoming);

  assert.deepEqual(
    result.tasks.map((item) => item.text),
    ["Un", "Deux", "Trois", "Quatre"]
  );
  assert.deepEqual(
    result.tasks.map((item) => item.id),
    ["a", "b", "c", "d"]
  );
});

test("mergeTasks avec un fichier vide n'ajoute rien", () => {
  const existing = [task("a", "Un")];
  const result = Core.mergeTasks(existing, []);

  assert.equal(result.added, 0);
  assert.equal(result.ignored, 0);
  assert.deepEqual(result.tasks, existing);
});

test("mergeTasks normalise l'existant et ne le modifie pas", () => {
  const existing = [task("a", "  Un  "), { text: "" }, null];
  const before = JSON.stringify(existing);
  const result = Core.mergeTasks(existing, [task("b", "Deux")]);

  assert.equal(JSON.stringify(existing), before);
  assert.deepEqual(
    result.tasks.map((item) => item.text),
    ["Un", "Deux"]
  );
  assert.equal(result.tasks[0].id, "a");
});

test("mergeTasks conserve une charge HTML comme texte inerte", () => {
  const charge = '<img src=x onerror="globalThis.__xss=1">';
  const result = Core.mergeTasks([], [task("a", charge)]);

  assert.equal(result.added, 1);
  assert.equal(result.tasks[0].text, charge);
});

test("la limite d'import est fixée à 10 000 tâches", () => {
  assert.equal(Core.IMPORT_MAX_TASKS, 10000);
});
