"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../core.js");

test("normalizeForSearch retire casse et accents", () => {
  assert.equal(Core.normalizeForSearch("Été à Paris"), "ete a paris");
  assert.equal(Core.normalizeForSearch(null), "");
});

test("plural gère singulier, pluriel et forme personnalisée", () => {
  assert.equal(Core.plural(0, "tâche"), "0 tâche");
  assert.equal(Core.plural(1, "tâche"), "1 tâche");
  assert.equal(Core.plural(2, "tâche"), "2 tâches");
  assert.equal(
    Core.plural(3, "tâche terminée", "tâches terminées"),
    "3 tâches terminées"
  );
});

test("formatDate produit des libellés relatifs stables", () => {
  const now = new Date(2026, 4, 10, 12, 0, 0).getTime();

  assert.equal(Core.formatDate(new Date(2026, 4, 10, 8, 0, 0).getTime(), now), "aujourd'hui");
  assert.equal(Core.formatDate(new Date(2026, 4, 9, 8, 0, 0).getTime(), now), "hier");
  assert.equal(
    Core.formatDate(new Date(2026, 4, 7, 8, 0, 0).getTime(), now),
    "il y a 3 jours"
  );

  const older = Core.formatDate(new Date(2025, 0, 15).getTime(), now);
  assert.match(older, /2025/);
  assert.equal(Core.formatDate("pas une date", now), "");
});

test("normalizeTasks nettoie, déduplique et complète les données", () => {
  const tasks = Core.normalizeTasks([
    { id: "a", text: "  Pain  ", done: 1, createdAt: 123 },
    { id: "a", text: "Lait", createdAt: 0 },
    null,
    { text: "   " },
    { id: 5, text: "Œufs", createdAt: 456 },
  ]);

  assert.equal(tasks.length, 3);
  assert.equal(tasks[0].text, "Pain");
  assert.equal(tasks[0].done, true);
  assert.equal(tasks[0].createdAt, 123);
  assert.equal(tasks[1].text, "Lait");
  assert.ok(tasks[1].createdAt > 0);
  assert.equal(tasks[2].text, "Œufs");

  const ids = new Set(tasks.map((task) => task.id));
  assert.equal(ids.size, tasks.length);
  assert.deepEqual(Core.normalizeTasks(null), []);
});

test("makeId produit des identifiants uniques", () => {
  const ids = new Set(Array.from({ length: 200 }, () => Core.makeId()));
  assert.equal(ids.size, 200);
  assert.ok([...ids].every((id) => typeof id === "string" && id.length > 0));
});

test("matchesQuery ignore casse et accents", () => {
  assert.equal(Core.matchesQuery("Été à Paris", "ete"), true);
  assert.equal(Core.matchesQuery("Été à Paris", "PARIS"), true);
  assert.equal(Core.matchesQuery("Été à Paris", ""), true);
  assert.equal(Core.matchesQuery("Été à Paris", "hiver"), false);
});

test("visibleTasks combine tri, filtre et recherche", () => {
  const tasks = [
    { id: "1", text: "Été", done: false, createdAt: 1 },
    { id: "2", text: "Hiver", done: true, createdAt: 2 },
    { id: "3", text: "Automne", done: false, createdAt: 3 },
  ];

  const ids = (list) => list.map((task) => task.id);

  assert.deepEqual(ids(Core.visibleTasks(tasks, { filter: "all" })), ["1", "2", "3"]);
  assert.deepEqual(ids(Core.visibleTasks(tasks, { filter: "active" })), ["1", "3"]);
  assert.deepEqual(ids(Core.visibleTasks(tasks, { filter: "done" })), ["2"]);
  assert.deepEqual(ids(Core.visibleTasks(tasks, { sort: "new" })), ["3", "2", "1"]);
  assert.deepEqual(ids(Core.visibleTasks(tasks, { sort: "old" })), ["1", "2", "3"]);
  assert.deepEqual(ids(Core.visibleTasks(tasks, { sort: "todo" })), ["1", "3", "2"]);
  assert.deepEqual(ids(Core.visibleTasks(tasks, { query: "ete" })), ["1"]);
  assert.deepEqual(ids(Core.visibleTasks(tasks, { query: "zzz" })), []);
});

test("counts respecte la recherche", () => {
  const tasks = [
    { id: "1", text: "Été", done: false, createdAt: 1 },
    { id: "2", text: "Hiver", done: true, createdAt: 2 },
    { id: "3", text: "Automne", done: false, createdAt: 3 },
  ];

  assert.deepEqual(Core.counts(tasks, ""), { all: 3, active: 2, done: 1 });
  assert.deepEqual(Core.counts(tasks, "ete"), { all: 1, active: 1, done: 0 });
  assert.deepEqual(Core.counts(tasks, "zzz"), { all: 0, active: 0, done: 0 });
});

test("moveTask gère les déplacements avant et après", () => {
  const tasks = [
    { id: "a" },
    { id: "b" },
    { id: "c" },
  ];
  const ids = (list) => list.map((task) => task.id);

  assert.deepEqual(ids(Core.moveTask(tasks, "a", "c", true)), ["b", "c", "a"]);
  assert.deepEqual(ids(Core.moveTask(tasks, "c", "a", false)), ["c", "a", "b"]);
  assert.equal(Core.moveTask(tasks, "a", "a", true), null);
  assert.equal(Core.moveTask(tasks, "x", "a", true), null);
  assert.notEqual(Core.moveTask(tasks, "a", "c", true), tasks);
});

test("moveByOffset borne les déplacements", () => {
  const tasks = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const ids = (list) => list.map((task) => task.id);

  assert.deepEqual(ids(Core.moveByOffset(tasks, "b", 1)), ["a", "c", "b"]);
  assert.deepEqual(ids(Core.moveByOffset(tasks, "b", -1)), ["b", "a", "c"]);
  assert.equal(Core.moveByOffset(tasks, "a", -1), null);
  assert.equal(Core.moveByOffset(tasks, "c", 1), null);
  assert.equal(Core.moveByOffset(tasks, "x", 1), null);
  assert.equal(Core.moveByOffset(tasks, "a", 0), null);
});

test("insertAt réinsère sans doublon et borne l’index", () => {
  const tasks = [{ id: "a" }, { id: "c" }];
  const ids = (list) => list.map((task) => task.id);

  assert.deepEqual(ids(Core.insertAt(tasks, { id: "b" }, 1)), ["a", "b", "c"]);
  assert.deepEqual(ids(Core.insertAt(tasks, { id: "d" }, 99)), ["a", "c", "d"]);
  assert.deepEqual(ids(Core.insertAt(tasks, { id: "a" }, 0)), ["a", "c"]);
});

test("reorderByIds rétablit un ordre et conserve les tâches absentes", () => {
  const tasks = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const ids = (list) => list.map((task) => task.id);

  assert.deepEqual(ids(Core.reorderByIds(tasks, ["c", "a"])), ["c", "a", "b"]);
  assert.deepEqual(ids(Core.reorderByIds(tasks, [])), ["a", "b", "c"]);
  assert.deepEqual(ids(Core.reorderByIds(tasks, ["x", "b"])), ["b", "a", "c"]);
});
