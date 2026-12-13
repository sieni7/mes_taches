"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ICONS = path.join(__dirname, "..", "icons");
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

test("les icônes PNG sont valides et aux bonnes dimensions", () => {
  const expected = [
    ["icon-192.png", 192],
    ["icon-512.png", 512],
    ["icon-maskable-512.png", 512],
  ];

  for (const [file, size] of expected) {
    const buffer = fs.readFileSync(path.join(ICONS, file));
    assert.deepEqual([...buffer.subarray(0, 8)], PNG_SIGNATURE, file);
    assert.equal(buffer.readUInt32BE(16), size, file);
    assert.equal(buffer.readUInt32BE(20), size, file);
    assert.ok(buffer.length > 100, file);
  }
});

test("l’icône SVG est présente et vectorielle", () => {
  const svg = fs.readFileSync(path.join(ICONS, "icon.svg"), "utf8");
  assert.match(svg, /<svg[^>]+viewBox="0 0 512 512"/);
  assert.match(svg, /<path/);
});
