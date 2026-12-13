"use strict";

const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

const ROOT = path.resolve(__dirname);
const HOST = "127.0.0.1";
const DEFAULT_PORT = 3000;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

const BLOCKED_FILES = new Set([
  "server.js",
  "package.json",
  "package-lock.json",
  "README.md",
  ".gitignore",
]);

const BLOCKED_DIRS = new Set([
  ".git",
  ".freebuff",
  "OLD",
  "tests",
  "tools",
  "node_modules",
]);

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; " +
    "img-src 'self' data:; manifest-src 'self'; worker-src 'self'; " +
    "connect-src 'self'; base-uri 'none'; form-action 'self'; " +
    "frame-ancestors 'none'; object-src 'none'",
  "Cache-Control": "no-cache",
};

const MESSAGES = {
  400: "Requête invalide",
  403: "Accès interdit",
  404: "Fichier non trouvé",
  405: "Méthode non autorisée",
  500: "Erreur interne du serveur",
};

function send(res, status, body, extraHeaders) {
  const payload = body || MESSAGES[status] || "";
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    ...extraHeaders,
  });
  res.end(payload);
}

function isInsideRoot(relative) {
  return Boolean(relative) && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function isBlocked(relative) {
  const segments = relative.split(path.sep);
  if (segments.some((segment) => segment.startsWith("."))) return true;
  if (BLOCKED_DIRS.has(segments[0])) return true;
  if (path.extname(relative).toLowerCase() === ".md") return true;
  return BLOCKED_FILES.has(segments.join("/"));
}

function resolveRequestPath(rawUrl) {
  const rawPath = String(rawUrl || "/").split("?")[0].split("#")[0];

  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return { status: 400 };
  }

  if (!decoded.startsWith("/") || decoded.includes("\0")) {
    return { status: 400 };
  }

  if (decoded === "/") decoded = "/index.html";
  if (decoded.endsWith("/")) decoded += "index.html";

  const target = path.resolve(ROOT, "." + decoded);
  const relative = path.relative(ROOT, target);

  if (!isInsideRoot(relative)) return { status: 403 };
  if (isBlocked(relative)) return { status: 404 };

  return { status: 200, filePath: target, relative };
}

function createServer() {
  return http.createServer(async (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      send(res, 405, MESSAGES[405], { Allow: "GET, HEAD" });
      return;
    }

    const resolved = resolveRequestPath(req.url);
    if (resolved.status !== 200) {
      send(res, resolved.status);
      return;
    }

    let data;
    try {
      const real = await fs.realpath(resolved.filePath);
      const realRelative = path.relative(ROOT, real);
      if (!isInsideRoot(realRelative) || isBlocked(realRelative)) {
        send(res, 404);
        return;
      }

      const stats = await fs.stat(real);
      if (!stats.isFile()) {
        send(res, 404);
        return;
      }
      data = await fs.readFile(real);
    } catch (error) {
      if (error && error.code === "EACCES") send(res, 403);
      else if (
        error &&
        (error.code === "ENOENT" || error.code === "ENOTDIR" || error.code === "EISDIR")
      ) {
        send(res, 404);
      } else {
        console.warn("Erreur de lecture :", error && error.message);
        send(res, 500);
      }
      return;
    }

    const extension = path.extname(resolved.relative).toLowerCase();
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      "Content-Type": TYPES[extension] || "application/octet-stream",
      "Content-Length": String(data.length),
    });
    if (req.method === "HEAD") res.end();
    else res.end(data);
  });
}

if (require.main === module) {
  const rawPort = process.env.PORT;
  const port =
    rawPort === undefined || rawPort === "" ? DEFAULT_PORT : Number(rawPort);

  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(`Port invalide : ${rawPort}. Utilisez un entier entre 0 et 65535.`);
    process.exitCode = 1;
  } else {
    const server = createServer();
    server.listen(port, HOST, () => {
      const address = server.address();
      const actual = address && typeof address === "object" ? address.port : port;
      console.log(`Serveur prêt : http://${HOST}:${actual}`);
    });
  }
}

module.exports = { createServer, resolveRequestPath, ROOT, HOST };
