var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/shared/doc.ts
function stripComments(html) {
  return html.replace(COMMENTS_RE, "");
}
function readComments(html) {
  const m = html.match(COMMENTS_RE);
  if (!m || !m[2].trim()) return [];
  return JSON.parse(m[2]);
}
function writeComments(html, comments) {
  const body = "\n" + JSON.stringify(comments, null, 2).replace(/</g, "\\u003c") + "\n";
  if (COMMENTS_RE.test(html)) return html.replace(COMMENTS_RE, (_, open, __, close) => open + body + close);
  const tag = `<script type="application/json" id="gloss-comments">${body}</script>
`;
  return html.includes("</body>") ? html.replace("</body>", () => tag + "</body>") : html + tag;
}
function dedent(s) {
  const lines = s.replace(/\r\n?/g, "\n").split("\n");
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const indent = (l) => l.match(/^[ \t]*/)[0].length;
  let min = Infinity;
  for (const l of lines) if (l.trim()) min = Math.min(min, indent(l));
  if (!isFinite(min) || min === 0) return lines.join("\n");
  return lines.map((l) => l.slice(Math.min(min, indent(l)))).join("\n");
}
function mergeComments(base, mem, file) {
  const byId = (a) => new Map(a.map((c) => [c.id, c]));
  const B = byId(base), M = byId(mem), F = byId(file);
  const out = [];
  for (const id of /* @__PURE__ */ new Set([...M.keys(), ...F.keys()])) {
    const b = B.get(id), m = M.get(id), f = F.get(id);
    const userChanged = !same(m, b);
    if (!userChanged) {
      if (f) out.push(f);
      continue;
    }
    if (!m) {
      if (f && !same(f, b)) out.push(f);
      continue;
    }
    if (f && b && f.status !== b.status && m.status === b.status) {
      const merged = { ...m };
      for (const k of RESOLVE_KEYS) f[k] === void 0 ? delete merged[k] : merged[k] = f[k];
      out.push(merged);
    } else out.push(m);
  }
  return out;
}
var COMMENTS_RE, same, RESOLVE_KEYS;
var init_doc = __esm({
  "src/shared/doc.ts"() {
    "use strict";
    COMMENTS_RE = /(<script\b[^>]*\sid=["']gloss-comments["'][^>]*>)([\s\S]*?)(<\/script>)/i;
    same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    RESOLVE_KEYS = ["status", "resolvedBy", "resolvedAt", "resolution"];
  }
});

// src/server.ts
var server_exports = {};
__export(server_exports, {
  startServer: () => startServer
});
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
async function startServer({ target, port = 4727, open = false, cdn, log = () => {
} }) {
  const stat = fs.statSync(target);
  const root = fs.realpathSync(stat.isDirectory() ? target : path.dirname(target));
  const singleDoc = stat.isDirectory() ? null : path.basename(target);
  const key = crypto.randomBytes(32).toString("base64url");
  const sid = crypto.randomBytes(32).toString("base64url");
  let cookieName = "gloss_sid";
  const hosts = /* @__PURE__ */ new Set();
  const ownWrites = /* @__PURE__ */ new Map();
  const queues = /* @__PURE__ */ new Map();
  const watchers = /* @__PURE__ */ new Map();
  const runtimeTag = cdn ? `<script src="https://cdn.jsdelivr.net/gh/ztlevi/gloss@${cdn}/dist/gloss.js" integrity="sha384-${crypto.createHash("sha384").update(fs.readFileSync(path.join(DIST, "gloss.js"))).digest("base64")}" crossorigin="anonymous" defer onerror="var s=document.createElement('script');s.src='/__gloss/gloss.js';document.head.append(s)"></script>` : '<script src="/__gloss/gloss.js" defer></script>';
  function inside(real) {
    return real === root || real.startsWith(root + path.sep);
  }
  function resolveUrlPath(urlPath) {
    let p;
    try {
      p = decodeURIComponent(urlPath);
    } catch {
      return null;
    }
    if (p.includes("\0") || p.includes("\\")) return null;
    const parts = p.split("/").filter(Boolean);
    if (parts.some((s) => s === ".." || s === "." || s.startsWith("."))) return null;
    const abs = path.join(root, ...parts);
    let real;
    try {
      real = fs.realpathSync(abs);
    } catch {
      return null;
    }
    return inside(real) ? real : null;
  }
  async function glossDocFile(docPath) {
    const real = resolveUrlPath(String(docPath || ""));
    if (!real || !/\.html?$/i.test(real)) throw new HttpError(403, "not a document");
    let src;
    try {
      src = await fsp.readFile(real, "utf8");
    } catch {
      throw new HttpError(404, "not found");
    }
    if (!isGlossSource(src)) throw new HttpError(403, "not a Gloss document");
    return real;
  }
  const baseHeaders = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "frame-ancestors 'none'",
    "X-Frame-Options": "DENY"
  };
  function send(res, status, body, type = "text/plain; charset=utf-8", extra = {}) {
    res.writeHead(status, { ...baseHeaders, "Content-Type": type, ...extra });
    res.end(body);
  }
  const sendJson = (res, status, obj) => send(res, status, JSON.stringify(obj), "application/json; charset=utf-8");
  const fail = (res, status, message) => sendJson(res, status, { error: message });
  async function readBody(req, limit) {
    const declared = Number(req.headers["content-length"]);
    const chunks = [];
    let size = 0, tooBig = Number.isFinite(declared) && declared > limit;
    for await (const c of req) {
      size += c.length;
      if (size > 4 * limit) {
        req.destroy();
        throw new HttpError(413, "body too large");
      }
      if (size > limit) tooBig = true;
      if (!tooBig) chunks.push(c);
    }
    if (tooBig) throw new HttpError(413, "body too large");
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      throw new HttpError(400, "invalid JSON");
    }
  }
  function injectServerConfig(src, real) {
    const cfg = JSON.stringify({ doc: "/" + path.relative(root, real).split(path.sep).map(encodeURIComponent).join("/"), path: real, version: 1 }).replace(/</g, "\\u003c");
    const tag = `<script>window.__GLOSS_SERVER__=${cfg}</script>`;
    let out = src.replace(/<script\b[^>]*\ssrc=(["'])[^"']*gloss(?:\.min)?\.js\1[^>]*>\s*<\/script>/i, () => runtimeTag);
    out = /<head\b[^>]*>/i.test(out) ? out.replace(/<head\b[^>]*>/i, (m) => m + tag) : tag + out;
    return out;
  }
  const validComments = (list) => Array.isArray(list) && list.length <= 5e3 && list.every((c) => c && typeof c === "object" && !Array.isArray(c) && typeof c.id === "string" && c.id.length < 200 && typeof c.body === "string" && c.body.length < 1e5);
  async function atomicWrite(file, data, mode) {
    const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${crypto.randomBytes(6).toString("hex")}.tmp`);
    try {
      await fsp.writeFile(tmp, data, { mode });
      await fsp.rename(tmp, file);
    } catch (e) {
      await fsp.rm(tmp, { force: true });
      throw e;
    }
  }
  function enqueue(file, fn) {
    const prev = queues.get(file) || Promise.resolve();
    const next = prev.catch(() => {
    }).then(fn);
    queues.set(file, next);
    next.finally(() => {
      if (queues.get(file) === next) queues.delete(file);
    }).catch(() => {
    });
    return next;
  }
  function saveComments(file, comments, baseline) {
    return enqueue(file, async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const before = await fsp.stat(file);
        const src = await fsp.readFile(file, "utf8");
        if (!isGlossSource(src)) throw new HttpError(403, "not a Gloss document");
        let onDisk = [];
        try {
          onDisk = readComments(src);
        } catch {
        }
        const merged = mergeComments(Array.isArray(baseline) ? baseline : [], comments, onDisk);
        const out = writeComments(src, merged);
        const now = await fsp.stat(file);
        if (now.mtimeMs !== before.mtimeMs || now.size !== before.size) continue;
        if (out !== src) {
          await atomicWrite(file, out, before.mode);
          ownWrites.set(file, (await fsp.stat(file)).mtimeMs);
          const w = watchers.get(file);
          if (w) w.sans = stripComments(out);
        }
        return { comments: merged, merged: JSON.stringify(merged) !== JSON.stringify(comments), mtimeMs: ownWrites.get(file) ?? now.mtimeMs, path: file };
      }
      throw new HttpError(409, "the file keeps changing; try again");
    });
  }
  const SAFE_NAME = /^[\w][\w .@+-]*$/;
  async function exportFiles(file, body) {
    const dir = path.dirname(file);
    const docName = path.basename(file);
    const base = docName.replace(/\.html?$/i, "");
    const mdName = typeof body.mdName === "string" && body.mdName ? body.mdName : base + ".md";
    if (!SAFE_NAME.test(mdName) || !/\.md$/i.test(mdName)) throw new HttpError(400, "bad markdown file name");
    if (typeof body.md !== "string") throw new HttpError(400, "md is required");
    if (body.images !== void 0 && !Array.isArray(body.images)) throw new HttpError(400, "images must be a list");
    if (body.exportDir !== void 0 && typeof body.exportDir !== "string") throw new HttpError(400, "exportDir must be text");
    if (body.mdName !== void 0 && typeof body.mdName !== "string") throw new HttpError(400, "mdName must be text");
    const outDir = await safeSubdir(dir, typeof body.exportDir === "string" ? body.exportDir : ".");
    const writes = [];
    for (const im of body.images || []) {
      if (!im || typeof im.path !== "string" || typeof im.data !== "string") throw new HttpError(400, "bad image entry");
      const rel = im.path.split("/");
      if (path.isAbsolute(im.path) || im.path.includes("\\") || rel.some((s) => !s || s === "." || s === ".." || s.startsWith("."))) throw new HttpError(400, "bad image path");
      if (!/\.(png|svg|jpe?g|gif|webp)$/i.test(im.path)) throw new HttpError(400, "bad image type");
      const sub = rel.slice(0, -1).join("/") || ".";
      const target2 = path.join(await safeSubdir(outDir, sub), rel.at(-1));
      writes.push([target2, im.encoding === "base64" ? Buffer.from(im.data, "base64") : Buffer.from(im.data, "utf8")]);
    }
    const mdPath = path.join(outDir, mdName);
    if (mdPath === file) throw new HttpError(400, "refusing to overwrite the document");
    await fsp.writeFile(mdPath, body.md);
    for (const [p, data] of writes) await fsp.writeFile(p, data);
    return { md: mdPath, images: writes.map(([p]) => p) };
  }
  async function safeSubdir(base, sub) {
    const parts = String(sub).split("/").filter((s) => s && s !== ".");
    if (path.isAbsolute(String(sub)) || String(sub).includes("\\") || parts.some((s) => s === ".." || s.startsWith("."))) throw new HttpError(400, "bad directory");
    let cur = await fsp.realpath(base);
    for (const s of parts) {
      cur = path.join(cur, s);
      await fsp.mkdir(cur, { recursive: true });
      const real = await fsp.realpath(cur);
      if (!inside(real)) throw new HttpError(400, "directory escapes the served folder");
      cur = real;
    }
    return cur;
  }
  function watchFile(file, res) {
    let w = watchers.get(file);
    if (!w) {
      const watcher = { clients: /* @__PURE__ */ new Set(), sans: stripComments(fs.readFileSync(file, "utf8")), timer: void 0, dirWatcher: void 0 };
      w = watcher;
      const base = path.basename(file);
      watcher.dirWatcher = fs.watch(path.dirname(file), { persistent: false }, (_ev, name) => {
        if (name && name !== base) return;
        clearTimeout(watcher.timer);
        watcher.timer = setTimeout(async () => {
          try {
            const st = await fsp.stat(file);
            if (ownWrites.get(file) === st.mtimeMs) return;
            const text = await fsp.readFile(file, "utf8");
            const sans = stripComments(text);
            const info = { mtimeMs: st.mtimeMs, commentsOnly: sans === watcher.sans };
            watcher.sans = sans;
            const line = `event: changed
data: ${JSON.stringify(info)}

`;
            for (const c of watcher.clients) c.write(line);
          } catch {
          }
        }, 150);
      });
      watcher.dirWatcher.on("error", () => {
      });
      watchers.set(file, watcher);
    }
    const cur = w;
    cur.clients.add(res);
    res.on("close", () => {
      cur.clients.delete(res);
      if (!cur.clients.size) {
        clearTimeout(cur.timer);
        cur.dirWatcher.close();
        watchers.delete(file);
      }
    });
  }
  async function listDocs(dir = root, depth = 0, out = []) {
    let entries = [];
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return out;
    }
    for (const e of entries.slice(0, 500)) {
      if (e.name.startsWith(".") || e.name === "node_modules" || e.isSymbolicLink()) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory() && depth < 2) await listDocs(full, depth + 1, out);
      else if (e.isFile() && /\.html?$/i.test(e.name)) {
        try {
          const st = await fsp.stat(full);
          if (st.size <= 5 * 1024 * 1024 && isGlossSource(await fsp.readFile(full, "utf8"))) out.push(path.relative(root, full));
        } catch {
        }
      }
    }
    return out;
  }
  async function handle(req, res) {
    const host = String(req.headers.host || "").toLowerCase();
    if (!hosts.has(host)) return send(res, 403, "Forbidden host");
    if (!["GET", "HEAD", "POST"].includes(req.method ?? "")) return send(res, 405, "Method not allowed", "text/plain; charset=utf-8", { Allow: "GET, HEAD, POST" });
    const url2 = new URL(req.url ?? "/", `http://${host}`);
    const cookie = parseCookies(req.headers.cookie)[cookieName];
    if (!(cookie && sameSecret(cookie, sid))) {
      const k = url2.searchParams.get("k");
      if (req.method === "GET" && k && sameSecret(k, key)) {
        url2.searchParams.delete("k");
        return send(res, 302, "", "text/plain; charset=utf-8", {
          Location: url2.pathname + url2.search,
          "Set-Cookie": `${cookieName}=${sid}; HttpOnly; SameSite=Strict; Path=/`
        });
      }
      return send(res, 401, "Unauthorized. Open the URL that `gloss serve` printed.");
    }
    if (req.method === "POST") {
      if (req.headers.origin !== `http://${host}`) return fail(res, 403, "bad origin");
      if (req.headers["x-gloss"] !== "1") return fail(res, 403, "missing X-Gloss header");
      if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return fail(res, 415, "JSON only");
    }
    const p = url2.pathname;
    if (p.startsWith("/__gloss/")) return gloss(req, res, url2, p);
    if (p === "/") {
      if (singleDoc) return send(res, 302, "", "text/plain; charset=utf-8", { Location: "/" + encodeURIComponent(singleDoc) });
      const docs = await listDocs();
      const items = docs.length ? docs.map((d) => `<li><a href="/${d.split(path.sep).map(encodeURIComponent).join("/")}">${esc(d)}</a></li>`).join("") : "<li>No Gloss documents found here.</li>";
      return send(res, 200, `<!doctype html><meta charset="utf-8"><title>Gloss</title><body style="font:16px/1.6 system-ui;max-width:640px;margin:48px auto;padding:0 20px"><h1>Gloss documents</h1><ul>${items}</ul>`, MIME.html);
    }
    if (req.method === "POST") return fail(res, 404, "not found");
    const real = resolveUrlPath(p);
    if (!real) return send(res, 404, "Not found");
    let st;
    try {
      st = await fsp.stat(real);
    } catch {
      return send(res, 404, "Not found");
    }
    if (!st.isFile()) return send(res, 404, "Not found");
    const ext = path.extname(real).slice(1).toLowerCase();
    if (!MIME[ext]) return send(res, 403, "File type not served");
    if (ext === "html" || ext === "htm") {
      const src = await fsp.readFile(real, "utf8");
      return send(res, 200, req.method === "HEAD" ? "" : isGlossSource(src) ? injectServerConfig(src, real) : src, MIME.html);
    }
    res.writeHead(200, { ...baseHeaders, "Content-Type": MIME[ext], "Content-Length": String(st.size) });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(real).pipe(res);
  }
  async function gloss(req, res, url2, p) {
    if (p === "/__gloss/ping") return sendJson(res, 200, { ok: true });
    if (p === "/__gloss/gloss.js" && req.method === "GET") {
      return send(res, 200, await fsp.readFile(path.join(DIST, "gloss.js")), MIME.js);
    }
    if (p.startsWith("/__gloss/katex/") && req.method === "GET") {
      const rel = decodeURIComponent(p.slice("/__gloss/katex/".length));
      const abs = path.resolve(DIST, "katex", rel);
      const kdir = path.resolve(DIST, "katex");
      const ext = path.extname(abs).slice(1).toLowerCase();
      if (!abs.startsWith(kdir + path.sep) || !["css", "woff2"].includes(ext)) return send(res, 404, "Not found");
      try {
        return send(res, 200, await fsp.readFile(abs), MIME[ext]);
      } catch {
        return send(res, 404, "Not found");
      }
    }
    if (p === "/__gloss/comments" && req.method === "GET") {
      const file = await glossDocFile(url2.searchParams.get("doc"));
      return sendJson(res, 200, { comments: readComments(await fsp.readFile(file, "utf8")) });
    }
    if (p === "/__gloss/events" && req.method === "GET") {
      const file = await glossDocFile(url2.searchParams.get("doc"));
      res.writeHead(200, { ...baseHeaders, "Content-Type": "text/event-stream", Connection: "keep-alive" });
      res.write("retry: 2000\n\nevent: ready\ndata: {}\n\n");
      watchFile(file, res);
      const ping = setInterval(() => res.write(": keepalive\n\n"), 25e3);
      res.on("close", () => clearInterval(ping));
      return void 0;
    }
    if (p === "/__gloss/save" && req.method === "POST") {
      const body = await readBody(req, MAX_SAVE);
      const file = await glossDocFile(body.doc);
      if (!validComments(body.comments) || body.baseline != null && !validComments(body.baseline)) throw new HttpError(400, "invalid comments");
      return sendJson(res, 200, await saveComments(file, body.comments, body.baseline));
    }
    if (p === "/__gloss/export" && req.method === "POST") {
      const body = await readBody(req, MAX_EXPORT);
      const file = await glossDocFile(body.doc);
      return sendJson(res, 200, await exportFiles(file, body));
    }
    return fail(res, 404, "not found");
  }
  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      if (res.headersSent) return res.end();
      if (e instanceof HttpError) return fail(res, e.status, e.message);
      log("internal error: " + (e?.stack || e));
      return fail(res, 500, "internal error");
    });
  });
  server.headersTimeout = 15e3;
  server.requestTimeout = 6e4;
  const listen = (p) => new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(p, LOOPBACK, () => {
      server.off("error", reject);
      resolve(server.address().port);
    });
  });
  let actual = 0;
  for (let p = port, tries = 0; ; p++, tries++) {
    try {
      actual = await listen(p === 0 ? 0 : p);
      break;
    } catch (e) {
      if (e.code !== "EADDRINUSE" || port === 0 || tries >= 20) throw e;
    }
  }
  hosts.add(`${LOOPBACK}:${actual}`).add(`localhost:${actual}`);
  cookieName = `gloss_sid_${actual}`;
  const pathPart = singleDoc ? "/" + encodeURIComponent(singleDoc) : "/";
  const url = `http://${LOOPBACK}:${actual}${pathPart}?k=${key}`;
  if (open) {
    const cmd2 = process.env.GLOSS_OPEN_CMD || (process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open");
    const args = process.platform === "win32" && !process.env.GLOSS_OPEN_CMD ? ["/c", "start", "", url] : [url];
    try {
      spawn(cmd2, args, { detached: true, stdio: "ignore" }).on("error", () => {
      }).unref();
    } catch {
    }
  }
  return {
    url,
    port: actual,
    root,
    key,
    close: () => new Promise((resolve) => {
      for (const w of watchers.values()) {
        clearTimeout(w.timer);
        w.dirWatcher.close();
        for (const c of w.clients) c.end();
      }
      watchers.clear();
      server.close(() => resolve());
      server.closeAllConnections?.();
    })
  };
}
var GLOSS_ROOT, DIST, LOOPBACK, MAX_SAVE, MAX_EXPORT, MIME, isGlossSource, esc, sameSecret, parseCookies, HttpError;
var init_server = __esm({
  "src/server.ts"() {
    "use strict";
    init_doc();
    GLOSS_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    DIST = path.join(GLOSS_ROOT, "dist");
    LOOPBACK = "127.0.0.1";
    MAX_SAVE = 2 * 1024 * 1024;
    MAX_EXPORT = 50 * 1024 * 1024;
    MIME = {
      html: "text/html; charset=utf-8",
      htm: "text/html; charset=utf-8",
      css: "text/css; charset=utf-8",
      js: "text/javascript; charset=utf-8",
      json: "application/json; charset=utf-8",
      md: "text/markdown; charset=utf-8",
      txt: "text/plain; charset=utf-8",
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      gif: "image/gif",
      webp: "image/webp",
      svg: "image/svg+xml",
      ico: "image/x-icon",
      woff2: "font/woff2"
    };
    isGlossSource = (s) => /id=["']gloss-(config|comments)["']/.test(s);
    esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    sameSecret = (a, b) => {
      const x = Buffer.from(String(a)), y = Buffer.from(String(b));
      return x.length === y.length && crypto.timingSafeEqual(x, y);
    };
    parseCookies = (h = "") => Object.fromEntries(h.split(";").map((c) => c.trim().split(/=(.*)/s, 2)).filter((p) => p[0]));
    HttpError = class extends Error {
      status;
      constructor(status, message) {
        super(message);
        this.status = status;
      }
    };
  }
});

// src/cli.ts
init_doc();
import fs2 from "node:fs";
import { spawnSync } from "node:child_process";
import path2 from "node:path";
import { fileURLToPath as fileURLToPath2, pathToFileURL } from "node:url";
var ROOT = path2.resolve(path2.dirname(fileURLToPath2(import.meta.url)), "..");
var DIST2 = path2.join(ROOT, "dist");
var HELP = `gloss <command>

  new <doc.html> [--title T] [--copy-runtime]   scaffold a doc (runtime copied next to it with --copy-runtime)
  figure <doc.html> --from <diagram.html> --id ID [--alt A] [--caption C] [--after BLOCK_ID] [--scroll]
                                                import a diagram-design file as a <figure> block
  comments <doc.html> [--all] [--json]          list open comments (all = include addressed) with source context
  resolve <doc.html> <id...> --note "..." [--by claude] [--reopen]
                                                mark comments addressed (or reopen them)
  export <doc.html> [--out DIR] [--format svg|png] [--name FILE.md] [--reveal]
                                                write markdown + images (default: the doc's own directory)
  serve <doc.html|folder> [--port N] [--open] [--cdn REF] [--no-cdn]
                                                serve on 127.0.0.1 and save comments straight into the original file
                                                (the runtime loads from jsDelivr at this version's tag, or --cdn REF,
                                                falling back to the local copy; --no-cdn: local only)
  inline <doc.html> [-o out.html]               embed runtime + KaTeX so the file works fully offline
`;
function parse(argv) {
  const pos = [], flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-o") flags.o = argv[++i];
    else if (a.startsWith("--")) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next === void 0 || next.startsWith("--")) flags[k] = true;
      else {
        flags[k] = next;
        i++;
      }
    } else pos.push(a);
  }
  return { pos, flags };
}
function die(m) {
  console.error("gloss: " + m);
  process.exit(1);
}
var read = (f) => {
  try {
    return fs2.readFileSync(f, "utf8");
  } catch {
    die(`cannot read ${f}`);
  }
};
var esc2 = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function mdBlocks(html) {
  const out = [];
  const re = /<script\b[^>]*type=["']text\/markdown["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (let m; m = re.exec(html); ) {
    const id = (m[0].match(/\sid=["']([^"']+)["']/) || [])[1] || `block-${out.length + 1}`;
    out.push({ id, src: dedent(m[1]) });
  }
  return out;
}
function sourceContext(blocks, c) {
  const b = blocks.find((x) => x.id === c.anchor?.block);
  if (!b) return null;
  if (!c.anchor.quote) return null;
  const words = [...new Set(c.anchor.quote.toLowerCase().match(/[a-z0-9]{4,}/g) || [])];
  let best = null, bs = -1;
  for (const p of b.src.split(/\n\s*\n/)) {
    const lp = p.toLowerCase();
    const s = words.filter((w) => lp.includes(w)).length;
    if (s > bs) {
      bs = s;
      best = p;
    }
  }
  return best;
}
function reveal(file) {
  const override = process.env.GLOSS_OPEN_CMD;
  const [cmd2, args] = override ? [override, [file]] : process.platform === "darwin" ? ["open", ["-R", file]] : process.platform === "win32" ? ["explorer", ["/select," + file]] : ["xdg-open", [path2.dirname(file)]];
  const r = spawnSync(cmd2, args, { stdio: "ignore" });
  if (r.error || (r.status ?? 0) > 1) console.error(`gloss: could not open the file manager (${cmd2})`);
}
var cmds = {
  new({ pos, flags }) {
    const [doc] = pos;
    if (!doc) die("usage: gloss new <doc.html>");
    if (fs2.existsSync(doc)) die(`${doc} already exists`);
    const dir = path2.dirname(path2.resolve(doc));
    let runtime;
    if (flags["copy-runtime"]) {
      const dest = path2.join(dir, "gloss");
      fs2.mkdirSync(dest, { recursive: true });
      fs2.cpSync(DIST2, dest, { recursive: true });
      runtime = "gloss/gloss.js";
    } else runtime = path2.relative(dir, path2.join(DIST2, "gloss.js")).split(path2.sep).join("/");
    const title = flags.title && flags.title !== true ? flags.title : path2.basename(doc, path2.extname(doc));
    fs2.writeFileSync(doc, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc2(title)}</title>
<script type="application/json" id="gloss-config">
{ "theme": "auto", "lightTheme": "atom-one-light", "darkTheme": "tokyo-night", "imageFormat": "png", "imageDir": "images", "exportDir": "." }
</script>
<script src="${runtime}" defer></script>
<script>
addEventListener("load", function () {
  if (window.Gloss) return;
  var s = document.querySelector("script[src*=gloss]"), d = document.createElement("div");
  d.style.cssText = "font:14px/1.5 system-ui,sans-serif;max-width:720px;margin:24px auto;padding:14px 18px;border:2px solid #c0392b;border-radius:8px;background:#fff5f4;color:#611";
  d.innerHTML = "<b>This is a Gloss document, but the Gloss runtime did not load.</b><br>It looks for <code></code>. Fix the script path, or run <code>gloss inline</code> on this file to make a copy that works anywhere.";
  d.querySelector("code").textContent = s ? s.getAttribute("src") : "gloss.js";
  document.body.prepend(d);
});
</script>
</head>
<body>
<main id="gloss">

<script type="text/markdown" id="intro">
# ${title}

Write markdown here. Math works: $E = mc^2$.
</script>

</main>
<script type="application/json" id="gloss-comments">
[]
</script>
</body>
</html>
`);
    console.log(`created ${doc} (runtime: ${runtime})`);
  },
  figure({ pos, flags }) {
    const [doc] = pos;
    if (!doc || !flags.from || !flags.id) die("usage: gloss figure <doc.html> --from <diagram.html> --id ID [--alt A] [--caption C] [--after BLOCK_ID]");
    const from = String(flags.from), id = String(flags.id);
    const src = read(from);
    const svg = src.match(/<svg[\s\S]*<\/svg>/i)?.[0];
    if (!svg) die(`no <svg> found in ${from}`);
    const styles = [...src.matchAll(/<style\b[^>]*>[\s\S]*?<\/style>/gi)].map((m) => m[0]);
    const links = [...src.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)].map((m) => m[0]);
    const alt = flags.alt && flags.alt !== true ? flags.alt : (svg.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || id;
    const block = `<figure data-gloss-figure id="${esc2(id)}" data-alt="${esc2(alt)}"${flags.scroll ? ' data-fit="scroll"' : ""}>
  <template>
${[...links, ...styles].join("\n")}
<div class="diagram-container">
${svg}
</div>
  </template>${flags.caption && flags.caption !== true ? `
  <figcaption>${esc2(flags.caption)}</figcaption>` : ""}
</figure>
`;
    let html = read(doc);
    if (new RegExp(`<figure[^>]*\\sid=["']${id}["']`).test(html)) die(`figure id "${id}" already exists in ${doc}`);
    let at;
    if (flags.after && flags.after !== true) {
      const m = new RegExp(`<script\\b[^>]*\\sid=["']${flags.after}["'][^>]*>[\\s\\S]*?</script>`, "i").exec(html);
      if (!m) die(`block "${flags.after}" not found`);
      at = m.index + m[0].length;
    } else {
      at = html.lastIndexOf("</main>");
      if (at < 0) die("no </main> found; use --after");
    }
    html = html.slice(0, at) + (flags.after ? "\n\n" : "") + block + (flags.after ? "" : "\n") + html.slice(at);
    fs2.writeFileSync(doc, html);
    console.log(`inserted figure "${id}" into ${doc}`);
  },
  comments({ pos, flags }) {
    const [doc] = pos;
    if (!doc) die("usage: gloss comments <doc.html> [--all] [--json]");
    const html = read(doc);
    const all = readComments(html);
    const list = flags.all ? all : all.filter((c) => c.status !== "done");
    if (flags.json) return console.log(JSON.stringify(list, null, 2));
    const blocks = mdBlocks(html);
    console.log(`${list.length} ${flags.all ? "" : "open "}comment(s) in ${doc}
`);
    for (const c of list) {
      console.log(`[${c.status}] ${c.id}  block=${c.anchor?.block}${c.author ? `  by ${c.author}` : ""}`);
      if (c.anchor?.quote) console.log(`  quote:   "${c.anchor.quote}"`);
      else console.log("  target:  whole figure");
      console.log(`  comment: ${c.body}${c.edited ? "  (edited by the author after posting)" : ""}`);
      for (const r of c.replies || []) console.log(`  reply (${r.author}): ${r.body}`);
      if (c.status === "done") console.log(`  resolved by ${c.resolvedBy}${c.resolution ? `: ${c.resolution}` : ""}`);
      const ctx = sourceContext(blocks, c);
      if (ctx) console.log("  source (best match):\n" + ctx.split("\n").map((l) => "    | " + l).join("\n"));
      console.log();
    }
  },
  resolve({ pos, flags }) {
    const [doc, ...ids] = pos;
    if (!doc || !ids.length) die('usage: gloss resolve <doc.html> <id...> --note "..."');
    const html = read(doc);
    const all = readComments(html);
    for (const id of ids) {
      const c = all.find((x) => x.id === id);
      if (!c) die(`no comment with id ${id}`);
      if (flags.reopen) {
        c.status = "open";
        delete c.resolvedBy;
        delete c.resolvedAt;
        delete c.resolution;
        continue;
      }
      c.status = "done";
      c.resolvedBy = flags.by && flags.by !== true ? flags.by : "claude";
      c.resolvedAt = (/* @__PURE__ */ new Date()).toISOString();
      if (flags.note && flags.note !== true) c.resolution = flags.note;
    }
    fs2.writeFileSync(doc, writeComments(html, all));
    console.log(`${flags.reopen ? "reopened" : "resolved"} ${ids.join(", ")}`);
  },
  async export({ pos, flags }) {
    const [doc] = pos;
    if (!doc) die("usage: gloss export <doc.html> [--out DIR] [--format svg|png]");
    const file = path2.resolve(doc);
    if (!fs2.existsSync(file)) die(`cannot read ${doc}`);
    let chromium;
    try {
      ({ chromium } = await import("playwright-core"));
    } catch {
      die(`export needs playwright-core, which is not installed. Run: npm install --omit=dev   (in ${ROOT})`);
    }
    let browser;
    try {
      browser = await chromium.launch({ channel: "chrome" });
    } catch {
      browser = await chromium.launch();
    }
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(pathToFileURL(file).href);
      await page.waitForFunction(() => document.documentElement.dataset.glossReady === "1", null, { timeout: 15e3 }).catch(() => die(`gloss runtime did not start in ${doc}${errors.length ? ": " + errors[0] : ""}`));
      const format = flags.format && flags.format !== true ? flags.format : void 0;
      const { out, config } = await page.evaluate(async (format2) => ({ out: await window.Gloss.buildExport({ format: format2 }), config: window.Gloss.config }), format);
      const base = path2.dirname(file);
      const outDir = path2.resolve(base, flags.out && flags.out !== true ? flags.out : config.exportDir || ".");
      const mdName = flags.name && flags.name !== true ? flags.name : config.mdName || path2.basename(file).replace(/\.html?$/i, "") + ".md";
      fs2.mkdirSync(outDir, { recursive: true });
      fs2.writeFileSync(path2.join(outDir, mdName), out.md);
      for (const im of out.images) {
        const p = path2.join(outDir, im.path);
        fs2.mkdirSync(path2.dirname(p), { recursive: true });
        fs2.writeFileSync(p, im.encoding === "base64" ? Buffer.from(im.data, "base64") : im.data);
      }
      console.log(`wrote ${path2.join(outDir, mdName)}`);
      for (const im of out.images) console.log(`wrote ${path2.join(outDir, im.path)}`);
      if (flags.reveal || config.reveal) reveal(path2.join(outDir, mdName));
    } finally {
      await browser.close();
    }
  },
  async serve({ pos, flags }) {
    const [target] = pos;
    if (!target) die("usage: gloss serve <doc.html|folder> [--port N] [--open] [--cdn REF] [--no-cdn]");
    for (const k of Object.keys(flags)) {
      if (["port", "open", "cdn", "no-cdn"].includes(k)) continue;
      if (/^(host|hostname|bind|address|listen|interface)$/.test(k)) die(`gloss serve listens on 127.0.0.1 only and has no --${k} option. To reach it from another machine, use an SSH tunnel: ssh -L 4727:127.0.0.1:4727 <host>`);
      die(`unknown option --${k}`);
    }
    if (!fs2.existsSync(target)) die(`cannot find ${target}`);
    const port = flags.port === void 0 ? 4727 : Number(flags.port);
    if (!Number.isInteger(port) || port < 0 || port > 65535) die("--port must be a number between 0 and 65535");
    let cdn;
    if (!flags["no-cdn"]) {
      cdn = !flags.cdn || flags.cdn === true ? "v" + JSON.parse(read(path2.join(ROOT, "package.json"))).version : flags.cdn;
      if (!/^[\w.-]+$/.test(cdn)) die("--cdn needs a commit or tag that is on GitHub: --cdn <ref>");
    }
    const { startServer: startServer2 } = await Promise.resolve().then(() => (init_server(), server_exports));
    const srv = await startServer2({ target, port, open: !!flags.open, cdn, log: (m) => console.error("gloss: " + m) });
    console.log(`Gloss is serving ${srv.root}`);
    console.log(`Open: ${srv.url}`);
    console.log("Comments are saved straight into the original file. Press Ctrl-C to stop.");
    const stop = () => srv.close().then(() => process.exit(0));
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  },
  inline({ pos, flags }) {
    const [doc] = pos;
    if (!doc) die("usage: gloss inline <doc.html> [-o out.html]");
    let html = read(doc);
    const js = fs2.readFileSync(path2.join(DIST2, "gloss.js"), "utf8").replace(/<\/script/gi, "<\\/script");
    const kdir = path2.join(DIST2, "katex");
    const kcss = fs2.readFileSync(path2.join(kdir, "katex.min.css"), "utf8").replace(
      /url\((fonts\/[^)]+\.woff2)\)/g,
      (_, f) => `url(data:font/woff2;base64,${fs2.readFileSync(path2.join(kdir, f)).toString("base64")})`
    );
    const scriptRe = /<script\b[^>]*\ssrc=["'][^"']*gloss(?:\.min)?\.js["'][^>]*>\s*<\/script>/i;
    if (!scriptRe.test(html)) die('no <script src="\u2026gloss.js"> found in the doc');
    html = html.replace(scriptRe, () => `<style id="gloss-katex">${kcss}</style>
<script>${js}</script>`);
    const out = typeof flags.o === "string" ? flags.o : doc.replace(/\.html?$/i, "") + ".standalone.html";
    fs2.writeFileSync(out, html);
    console.log(`wrote ${out} (${(html.length / 1024).toFixed(0)} KB)`);
  }
};
var [cmd, ...rest] = process.argv.slice(2);
if (!cmd || cmd === "-h" || cmd === "--help" || !(cmd in cmds)) {
  console.log(HELP);
  process.exit(cmd && !["-h", "--help"].includes(cmd) ? 1 : 0);
}
await cmds[cmd](parse(rest));
