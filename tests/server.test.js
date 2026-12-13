"use strict";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { createServer } = require("../server.js");

let server;
let base;

before(async () => {
  server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (typeof server.closeAllConnections === "function") server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

function rawRequest(pathname, method = "GET") {
  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        host: "127.0.0.1",
        port: server.address().port,
        path: pathname,
        method,
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          resolve({
            status: response.statusCode,
            headers: response.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      }
    );
    request.on("error", reject);
    request.end();
  });
}

test("sert la page d’accueil et les en-têtes de sécurité", async () => {
  const response = await fetch(`${base}/`);
  const body = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/html/);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.match(response.headers.get("content-security-policy"), /default-src 'self'/);
  assert.match(response.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.match(body, /Mes tâches/);
});

test("sert les assets avec le bon type MIME", async () => {
  const expected = new Map([
    ["/styles.css", /text\/css/],
    ["/core.js", /text\/javascript/],
    ["/app.js", /text\/javascript/],
    ["/manifest.webmanifest", /application\/manifest\+json/],
    ["/icons/icon.svg", /image\/svg\+xml/],
    ["/icons/icon-192.png", /image\/png/],
    ["/sw.js", /text\/javascript/],
  ]);

  for (const [pathname, type] of expected) {
    const response = await fetch(base + pathname);
    await response.arrayBuffer();
    assert.equal(response.status, 200, pathname);
    assert.match(response.headers.get("content-type"), type, pathname);
  }
});

test("bloque les fichiers et dossiers internes", async () => {
  const blocked = [
    "/server.js",
    "/package.json",
    "/README.md",
    "/AUDIT.md",
    "/.gitignore",
    "/.freebuff/project-id",
    "/OLD/app.js",
    "/tests/core.test.js",
    "/tools/generate-icons.js",
  ];

  for (const pathname of blocked) {
    const response = await fetch(base + pathname);
    await response.arrayBuffer();
    assert.equal(response.status, 404, pathname);
  }
});

test("refuse la traversée de répertoire", async () => {
  const responses = await Promise.all([
    rawRequest("/%2e%2e/secret.txt"),
    rawRequest("/..%2fsecret.txt"),
    rawRequest("/%2e%2e%5csecret.txt"),
  ]);

  for (const response of responses) {
    assert.equal(response.status, 403);
  }
});

test("répond 400 sur une URL malformée sans arrêter le serveur", async () => {
  const malformed = await rawRequest("/%E0%A4%A");
  assert.equal(malformed.status, 400);

  const alive = await fetch(`${base}/`);
  assert.equal(alive.status, 200);
  await alive.arrayBuffer();
});

test("refuse les méthodes autres que GET et HEAD", async () => {
  const response = await rawRequest("/", "POST");
  assert.equal(response.status, 405);
  assert.match(response.headers.allow, /GET/);
  assert.match(response.headers.allow, /HEAD/);
});

test("HEAD renvoie les en-têtes sans corps", async () => {
  const response = await rawRequest("/", "HEAD");
  assert.equal(response.status, 200);
  assert.equal(response.body, "");
  assert.ok(Number(response.headers["content-length"]) > 0);
  assert.match(response.headers["content-type"], /text\/html/);
});

test("renvoie 404 pour un fichier absent", async () => {
  const response = await fetch(`${base}/inexistant.txt`);
  await response.arrayBuffer();
  assert.equal(response.status, 404);
});
