"use strict";

/*
 * Génère les icônes PNG de la PWA sans dépendance externe.
 * Usage : node tools/generate-icons.js
 */

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const OUT_DIR = path.join(__dirname, "..", "icons");

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let value = n;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function roundedRectCoverage(x, y, size, radius) {
  const half = size / 2;
  const qx = Math.abs(x - half) - (half - radius);
  const qy = Math.abs(y - half) - (half - radius);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  const distance = outside + inside - radius;
  return clamp(0.5 - distance, 0, 1);
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / lengthSquared, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function checkCoverage(x, y, size, points, strokeWidth) {
  let distance = Infinity;
  for (let index = 1; index < points.length; index += 1) {
    const [ax, ay] = points[index - 1];
    const [bx, by] = points[index];
    distance = Math.min(
      distance,
      distanceToSegment(x, y, ax * size, ay * size, bx * size, by * size)
    );
  }
  return clamp(strokeWidth / 2 - distance + 0.5, 0, 1);
}

function encodePng(size, options) {
  const maskable = Boolean(options && options.maskable);
  const radius = maskable ? 0 : size * 0.22;
  const stroke = size * 0.086;
  const points = maskable
    ? [
        [0.32, 0.53],
        [0.45, 0.66],
        [0.68, 0.4],
      ]
    : [
        [0.29, 0.53],
        [0.44, 0.68],
        [0.72, 0.37],
      ];

  const raw = Buffer.alloc(size * (size * 4 + 1));
  let offset = 0;

  for (let y = 0; y < size; y += 1) {
    raw[offset] = 0;
    offset += 1;
    const t = size === 1 ? 0 : y / (size - 1);
    const r = Math.round(79 + (59 - 79) * t);
    const g = Math.round(110 + (87 - 110) * t);
    const b = Math.round(247 + (214 - 247) * t);

    for (let x = 0; x < size; x += 1) {
      const rect = roundedRectCoverage(x + 0.5, y + 0.5, size, radius);
      const check = checkCoverage(x + 0.5, y + 0.5, size, points, stroke);
      raw[offset] = Math.round(r * (1 - check) + 255 * check);
      raw[offset + 1] = Math.round(g * (1 - check) + 255 * check);
      raw[offset + 2] = Math.round(b * (1 - check) + 255 * check);
      raw[offset + 3] = Math.round(255 * rect);
      offset += 4;
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, "icon-192.png"), encodePng(192));
fs.writeFileSync(path.join(OUT_DIR, "icon-512.png"), encodePng(512));
fs.writeFileSync(path.join(OUT_DIR, "icon-maskable-512.png"), encodePng(512, { maskable: true }));
console.log("Icônes générées dans icons/.");
