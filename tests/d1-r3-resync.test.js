"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createApp, createStorage, STORAGE_KEY } = require("./harness/env.js");

function makeTask(text, done = false) {
  return {
    id: `id-${text}`,
    text,
    done,
    createdAt: Date.parse("2026-01-01T00:00:00Z"),
  };
}

test("R3 : Resynchroniser relit l’état sans rejouer la mutation échouée", async () => {
  const storage = createStorage();
  storage.map.set(STORAGE_KEY, JSON.stringify([makeTask("Alpha")]));
  const app = createApp({ storage });
  await app.tick(30);

  const retry = app.byId("storage-retry");
  assert.equal(retry.textContent, "Resynchroniser");

  app.setFailWrites(true);
  const item = app.itemByText("Alpha");
  assert.ok(item, "la tâche initiale doit être rendue");
  app.click(item.querySelector(".item__check"));
  await app.tick(80);

  assert.equal(app.storageTasks()[0].done, false, "la mutation échouée ne doit pas être persistée");
  assert.equal(app.writeCount(), 0, "aucune écriture ne doit réussir pendant l’échec");

  app.setFailWrites(false);
  app.click(retry);
  await app.tick(150);

  assert.equal(app.storageTasks()[0].done, false, "Resynchroniser ne doit pas rejouer la bascule");
  assert.equal(app.itemByText("Alpha").classList.contains("item--done"), false);
  assert.equal(app.banner().visible, false);
  assert.match(app.live(), /Resynchronisation réussie/);
  assert.doesNotMatch(app.live(), /Terminée/);
});
