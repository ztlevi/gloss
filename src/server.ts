// `gloss serve`: a small local server that serves Gloss documents and saves their comments straight into the
// original file, so the browser needs no file picker or permission.
//
// Security model (this process can write files, so it is deliberately narrow):
//  * listens on 127.0.0.1 only; there is no host option
//  * Host header must be 127.0.0.1:<port> or localhost:<port> (blocks DNS rebinding)
//  * a per-run key in the printed URL is exchanged for an HttpOnly SameSite=Strict cookie; everything else needs it
//  * POSTs also need a same-origin Origin, application/json and X-Gloss: 1 (never granted by CORS: none is sent)
//  * every path is decoded, normalised and realpath-checked to stay inside the served folder; dotfiles are refused
//  * writes: the comments block of Gloss documents inside the folder, and export files confined to the document's folder
// Only Node built-ins are used, so it works from an installed plugin without `npm install`.

import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readComments, writeComments, mergeComments, stripComments } from './shared/doc.ts';
import type { GlossComment } from './types/doc.ts';

// parsed JSON request bodies are untrusted: every field is validated before use
type Body = Record<string, any>;
type Res = ServerResponse;
interface Watcher { clients: Set<Res>; sans: string; timer: ReturnType<typeof setTimeout> | undefined; dirWatcher: fs.FSWatcher }

const GLOSS_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(GLOSS_ROOT, 'dist');
const LOOPBACK = '127.0.0.1'; // fixed on purpose: no option, no env override
const MAX_SAVE = 2 * 1024 * 1024;
const MAX_EXPORT = 50 * 1024 * 1024;

const MIME: Record<string, string> = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8', md: 'text/markdown; charset=utf-8', txt: 'text/plain; charset=utf-8',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon', woff2: 'font/woff2',
};
const isGlossSource = (s: string) => /id=["']gloss-(config|comments)["']/.test(s);
const esc = (s: unknown) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const sameSecret = (a: unknown, b: unknown) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const parseCookies = (h = ''): Record<string, string> => Object.fromEntries(h.split(';').map((c) => c.trim().split(/=(.*)/s, 2)).filter((p) => p[0]));

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export interface ServerHandle { url: string; port: number; root: string; key: string; close: () => Promise<void> }

export async function startServer({ target, port = 4727, open = false, cdn, log = () => {} }: { target: string; port?: number; open?: boolean; cdn?: string; log?: (msg: string) => void }): Promise<ServerHandle> {
  const stat = fs.statSync(target);
  const root = fs.realpathSync(stat.isDirectory() ? target : path.dirname(target));
  const singleDoc = stat.isDirectory() ? null : path.basename(target);

  const key = crypto.randomBytes(32).toString('base64url');   // printed once in the startup URL, never stored
  const sid = crypto.randomBytes(32).toString('base64url');   // the cookie value that key is exchanged for
  let cookieName = 'gloss_sid';
  const hosts = new Set<string>();
  const ownWrites = new Map<string, number>();                                 // file -> mtimeMs of our own last write (suppresses echo events)
  const queues = new Map<string, Promise<unknown>>();                                    // file -> promise chain, so saves to one file never interleave
  const watchers = new Map<string, Watcher>();                                  // file -> { clients:Set, sans, dirWatcher, timer }

  // With `cdn`: load the runtime from jsDelivr at a pinned ref. The hash comes from the local build, so the browser refuses
  // anything else: this script can write to the document. Offline, or on a hash mismatch, onerror loads the local copy.
  const runtimeTag = cdn
    ? `<script src="https://cdn.jsdelivr.net/gh/ztlevi/gloss@${cdn}/dist/gloss.js" integrity="sha384-${crypto.createHash('sha384').update(fs.readFileSync(path.join(DIST, 'gloss.js'))).digest('base64')}" crossorigin="anonymous" defer onerror="var s=document.createElement('script');s.src='/__gloss/gloss.js';document.head.append(s)"></script>`
    : '<script src="/__gloss/gloss.js" defer></script>';

  // ---------- path helpers ----------
  function inside(real: string) { return real === root || real.startsWith(root + path.sep); }

  /** URL path -> real absolute path inside root, or null. Dotfiles, '..', NULs and symlink escapes are refused. */
  function resolveUrlPath(urlPath: string): string | null {
    let p: string;
    try { p = decodeURIComponent(urlPath); } catch { return null; }
    if (p.includes('\0') || p.includes('\\')) return null;
    const parts = p.split('/').filter(Boolean);
    if (parts.some((s) => s === '..' || s === '.' || s.startsWith('.'))) return null;
    const abs = path.join(root, ...parts);
    let real: string;
    try { real = fs.realpathSync(abs); } catch { return null; }
    return inside(real) ? real : null;
  }

  async function glossDocFile(docPath: unknown): Promise<string> {
    const real = resolveUrlPath(String(docPath || ''));
    if (!real || !/\.html?$/i.test(real)) throw new HttpError(403, 'not a document');
    let src: string;
    try { src = await fsp.readFile(real, 'utf8'); } catch { throw new HttpError(404, 'not found'); }
    if (!isGlossSource(src)) throw new HttpError(403, 'not a Gloss document');
    return real;
  }

  // ---------- responses ----------
  const baseHeaders = {
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "frame-ancestors 'none'", 'X-Frame-Options': 'DENY',
  };
  function send(res: Res, status: number, body: string | Buffer, type = 'text/plain; charset=utf-8', extra: Record<string, string> = {}) {
    res.writeHead(status, { ...baseHeaders, 'Content-Type': type, ...extra });
    res.end(body);
  }
  const sendJson = (res: Res, status: number, obj: unknown) => send(res, status, JSON.stringify(obj), 'application/json; charset=utf-8');
  const fail = (res: Res, status: number, message: string) => sendJson(res, status, { error: message });

  // Never buffers more than `limit`. An oversized body is drained (up to 4x the limit, then the connection is dropped) so the
  // client reliably receives the 413 instead of a connection reset.
  async function readBody(req: IncomingMessage, limit: number): Promise<Body> {
    const declared = Number(req.headers['content-length']);
    const chunks: Buffer[] = [];
    let size = 0, tooBig = Number.isFinite(declared) && declared > limit;
    for await (const c of req) {
      size += c.length;
      if (size > 4 * limit) { req.destroy(); throw new HttpError(413, 'body too large'); }
      if (size > limit) tooBig = true;
      if (!tooBig) chunks.push(c);
    }
    if (tooBig) throw new HttpError(413, 'body too large');
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400, 'invalid JSON'); }
  }

  // ---------- documents ----------
  function injectServerConfig(src: string, real: string) {
    const cfg = JSON.stringify({ doc: '/' + path.relative(root, real).split(path.sep).map(encodeURIComponent).join('/'), path: real, version: 1 }).replace(/</g, '\\u003c');
    const tag = `<script>window.__GLOSS_SERVER__=${cfg}</script>`;
    // the runtime always comes from Gloss itself, whatever (possibly broken) relative path the document uses
    let out = src.replace(/<script\b[^>]*\ssrc=(["'])[^"']*gloss(?:\.min)?\.js\1[^>]*>\s*<\/script>/i, () => runtimeTag);
    out = /<head\b[^>]*>/i.test(out) ? out.replace(/<head\b[^>]*>/i, (m: string) => m + tag) : tag + out;
    return out;
  }

  const validComments = (list: unknown): list is GlossComment[] => Array.isArray(list) && list.length <= 5000 && list.every((c) => c && typeof c === 'object' && !Array.isArray(c)
    && typeof c.id === 'string' && c.id.length < 200 && typeof c.body === 'string' && c.body.length < 100000);

  async function atomicWrite(file: string, data: string, mode: number) {
    const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${crypto.randomBytes(6).toString('hex')}.tmp`);
    try {
      await fsp.writeFile(tmp, data, { mode });
      await fsp.rename(tmp, file);
    } catch (e) { await fsp.rm(tmp, { force: true }); throw e; }
  }

  function enqueue<T>(file: string, fn: () => Promise<T>): Promise<T> {
    const prev = queues.get(file) || Promise.resolve();
    const next = prev.catch(() => {}).then(fn);
    queues.set(file, next);
    next.finally(() => { if (queues.get(file) === next) queues.delete(file); }).catch(() => {});
    return next;
  }

  /** read -> three-way merge -> atomic write, retried if the file changes underneath us */
  function saveComments(file: string, comments: GlossComment[], baseline: unknown) {
    return enqueue(file, async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const before = await fsp.stat(file);
        const src = await fsp.readFile(file, 'utf8');
        if (!isGlossSource(src)) throw new HttpError(403, 'not a Gloss document');
        let onDisk: GlossComment[] = [];
        try { onDisk = readComments(src); } catch { /* unreadable block: ours replaces it */ }
        const merged = mergeComments(Array.isArray(baseline) ? (baseline as GlossComment[]) : [], comments, onDisk);
        const out = writeComments(src, merged);
        const now = await fsp.stat(file);
        if (now.mtimeMs !== before.mtimeMs || now.size !== before.size) continue;   // someone wrote meanwhile: read again
        if (out !== src) {
          await atomicWrite(file, out, before.mode);
          ownWrites.set(file, (await fsp.stat(file)).mtimeMs);
          const w = watchers.get(file);
          if (w) w.sans = stripComments(out);
        }
        return { comments: merged, merged: JSON.stringify(merged) !== JSON.stringify(comments), mtimeMs: ownWrites.get(file) ?? now.mtimeMs, path: file };
      }
      throw new HttpError(409, 'the file keeps changing; try again');
    });
  }

  // ---------- export (markdown + images next to the document) ----------
  const SAFE_NAME = /^[\w][\w .@+-]*$/;
  async function exportFiles(file: string, body: Body) {
    const dir = path.dirname(file);
    const docName = path.basename(file);
    const base = docName.replace(/\.html?$/i, '');
    const mdName = typeof body.mdName === 'string' && body.mdName ? body.mdName : base + '.md';
    if (!SAFE_NAME.test(mdName) || !/\.md$/i.test(mdName)) throw new HttpError(400, 'bad markdown file name');
    if (typeof body.md !== 'string') throw new HttpError(400, 'md is required');
    if (body.images !== undefined && !Array.isArray(body.images)) throw new HttpError(400, 'images must be a list');
    if (body.exportDir !== undefined && typeof body.exportDir !== 'string') throw new HttpError(400, 'exportDir must be text');
    if (body.mdName !== undefined && typeof body.mdName !== 'string') throw new HttpError(400, 'mdName must be text');
    const outDir = await safeSubdir(dir, typeof body.exportDir === 'string' ? body.exportDir : '.');
    const writes: [string, Buffer][] = [];
    for (const im of body.images || []) {
      if (!im || typeof im.path !== 'string' || typeof im.data !== 'string') throw new HttpError(400, 'bad image entry');
      const rel = im.path.split('/');
      if (path.isAbsolute(im.path) || im.path.includes('\\') || rel.some((s: string) => !s || s === '.' || s === '..' || s.startsWith('.'))) throw new HttpError(400, 'bad image path');
      if (!/\.(png|svg|jpe?g|gif|webp)$/i.test(im.path)) throw new HttpError(400, 'bad image type');
      const sub = rel.slice(0, -1).join('/') || '.';
      const target = path.join(await safeSubdir(outDir, sub), rel.at(-1)!);
      writes.push([target, im.encoding === 'base64' ? Buffer.from(im.data, 'base64') : Buffer.from(im.data, 'utf8')]);
    }
    const mdPath = path.join(outDir, mdName);
    if (mdPath === file) throw new HttpError(400, 'refusing to overwrite the document');
    await fsp.writeFile(mdPath, body.md);
    for (const [p, data] of writes) await fsp.writeFile(p, data);
    return { md: mdPath, images: writes.map(([p]) => p) };
  }

  /** `sub` below `base` (created if missing); refuses '..', dotfiles, absolute paths and symlinks leaving `base` */
  async function safeSubdir(base: string, sub: string) {
    const parts = String(sub).split('/').filter((s) => s && s !== '.');
    if (path.isAbsolute(String(sub)) || String(sub).includes('\\') || parts.some((s) => s === '..' || s.startsWith('.'))) throw new HttpError(400, 'bad directory');
    let cur = await fsp.realpath(base);
    for (const s of parts) {
      cur = path.join(cur, s);
      await fsp.mkdir(cur, { recursive: true });
      const real = await fsp.realpath(cur);
      if (!inside(real)) throw new HttpError(400, 'directory escapes the served folder');
      cur = real;
    }
    return cur;
  }

  // ---------- live updates (server-sent events) ----------
  function watchFile(file: string, res: Res) {
    let w = watchers.get(file);
    if (!w) {
      const watcher: Watcher = { clients: new Set(), sans: stripComments(fs.readFileSync(file, 'utf8')), timer: undefined, dirWatcher: undefined as unknown as fs.FSWatcher };
      w = watcher;
      const base = path.basename(file);
      watcher.dirWatcher = fs.watch(path.dirname(file), { persistent: false }, (_ev, name) => {
        if (name && name !== base) return;
        clearTimeout(watcher.timer);
        watcher.timer = setTimeout(async () => {
          try {
            const st = await fsp.stat(file);
            if (ownWrites.get(file) === st.mtimeMs) return;                       // our own write
            const text = await fsp.readFile(file, 'utf8');
            const sans = stripComments(text);
            const info = { mtimeMs: st.mtimeMs, commentsOnly: sans === watcher.sans };
            watcher.sans = sans;
            const line = `event: changed\ndata: ${JSON.stringify(info)}\n\n`;
            for (const c of watcher.clients) c.write(line);
          } catch { /* file briefly missing during an atomic replace */ }
        }, 150);
      });
      watcher.dirWatcher.on('error', () => {});
      watchers.set(file, watcher);
    }
    const cur = w;
    cur.clients.add(res);
    res.on('close', () => {
      cur.clients.delete(res);
      if (!cur.clients.size) { clearTimeout(cur.timer); cur.dirWatcher.close(); watchers.delete(file); }
    });
  }

  // ---------- folder index ----------
  async function listDocs(dir = root, depth = 0, out: string[] = []): Promise<string[]> {
    let entries: fs.Dirent[] = [];
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return out; }
    for (const e of entries.slice(0, 500)) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.isSymbolicLink()) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory() && depth < 2) await listDocs(full, depth + 1, out);
      else if (e.isFile() && /\.html?$/i.test(e.name)) {
        try {
          const st = await fsp.stat(full);
          if (st.size <= 5 * 1024 * 1024 && isGlossSource(await fsp.readFile(full, 'utf8'))) out.push(path.relative(root, full));
        } catch { /* unreadable: skip */ }
      }
    }
    return out;
  }

  // ---------- request handling ----------
  async function handle(req: IncomingMessage, res: Res) {
    const host = String(req.headers.host || '').toLowerCase();
    if (!hosts.has(host)) return send(res, 403, 'Forbidden host');
    if (!['GET', 'HEAD', 'POST'].includes(req.method ?? '')) return send(res, 405, 'Method not allowed', 'text/plain; charset=utf-8', { Allow: 'GET, HEAD, POST' });
    const url = new URL(req.url ?? '/', `http://${host}`);

    // session: the one-time key in the URL becomes an HttpOnly SameSite=Strict cookie
    const cookie = parseCookies(req.headers.cookie)[cookieName];
    if (!(cookie && sameSecret(cookie, sid))) {
      const k = url.searchParams.get('k');
      if (req.method === 'GET' && k && sameSecret(k, key)) {
        url.searchParams.delete('k');
        return send(res, 302, '', 'text/plain; charset=utf-8', {
          Location: url.pathname + url.search,
          'Set-Cookie': `${cookieName}=${sid}; HttpOnly; SameSite=Strict; Path=/`,
        });
      }
      return send(res, 401, 'Unauthorized. Open the URL that `gloss serve` printed.');
    }

    if (req.method === 'POST') {
      if (req.headers.origin !== `http://${host}`) return fail(res, 403, 'bad origin');
      if (req.headers['x-gloss'] !== '1') return fail(res, 403, 'missing X-Gloss header');
      if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return fail(res, 415, 'JSON only');
    }

    const p = url.pathname;
    if (p.startsWith('/__gloss/')) return gloss(req, res, url, p);

    if (p === '/' ) {
      if (singleDoc) return send(res, 302, '', 'text/plain; charset=utf-8', { Location: '/' + encodeURIComponent(singleDoc) });
      const docs = await listDocs();
      const items = docs.length ? docs.map((d) => `<li><a href="/${d.split(path.sep).map(encodeURIComponent).join('/')}">${esc(d)}</a></li>`).join('') : '<li>No Gloss documents found here.</li>';
      return send(res, 200, `<!doctype html><meta charset="utf-8"><title>Gloss</title><body style="font:16px/1.6 system-ui;max-width:640px;margin:48px auto;padding:0 20px"><h1>Gloss documents</h1><ul>${items}</ul>`, MIME.html);
    }
    if (req.method === 'POST') return fail(res, 404, 'not found');

    const real = resolveUrlPath(p);
    if (!real) return send(res, 404, 'Not found');
    let st: fs.Stats;
    try { st = await fsp.stat(real); } catch { return send(res, 404, 'Not found'); }
    if (!st.isFile()) return send(res, 404, 'Not found');
    const ext = path.extname(real).slice(1).toLowerCase();
    if (!MIME[ext]) return send(res, 403, 'File type not served');
    if (ext === 'html' || ext === 'htm') {
      const src = await fsp.readFile(real, 'utf8');
      return send(res, 200, req.method === 'HEAD' ? '' : (isGlossSource(src) ? injectServerConfig(src, real) : src), MIME.html);
    }
    res.writeHead(200, { ...baseHeaders, 'Content-Type': MIME[ext], 'Content-Length': String(st.size) });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(real).pipe(res);
  }

  async function gloss(req: IncomingMessage, res: Res, url: URL, p: string) {
    if (p === '/__gloss/ping') return sendJson(res, 200, { ok: true });
    if (p === '/__gloss/gloss.js' && req.method === 'GET') {
      return send(res, 200, await fsp.readFile(path.join(DIST, 'gloss.js')), MIME.js);
    }
    if (p.startsWith('/__gloss/katex/') && req.method === 'GET') {
      const rel = decodeURIComponent(p.slice('/__gloss/katex/'.length));
      const abs = path.resolve(DIST, 'katex', rel);
      const kdir = path.resolve(DIST, 'katex');
      const ext = path.extname(abs).slice(1).toLowerCase();
      if (!abs.startsWith(kdir + path.sep) || !['css', 'woff2'].includes(ext)) return send(res, 404, 'Not found');
      try { return send(res, 200, await fsp.readFile(abs), MIME[ext]); } catch { return send(res, 404, 'Not found'); }
    }
    if (p === '/__gloss/comments' && req.method === 'GET') {
      const file = await glossDocFile(url.searchParams.get('doc'));
      return sendJson(res, 200, { comments: readComments(await fsp.readFile(file, 'utf8')) });
    }
    if (p === '/__gloss/events' && req.method === 'GET') {
      const file = await glossDocFile(url.searchParams.get('doc'));
      res.writeHead(200, { ...baseHeaders, 'Content-Type': 'text/event-stream', Connection: 'keep-alive' });
      res.write('retry: 2000\n\nevent: ready\ndata: {}\n\n');
      watchFile(file, res);
      const ping = setInterval(() => res.write(': keepalive\n\n'), 25000);
      res.on('close', () => clearInterval(ping));
      return undefined;
    }
    if (p === '/__gloss/save' && req.method === 'POST') {
      const body = await readBody(req, MAX_SAVE);
      const file = await glossDocFile(body.doc);
      if (!validComments(body.comments) || (body.baseline != null && !validComments(body.baseline))) throw new HttpError(400, 'invalid comments');
      return sendJson(res, 200, await saveComments(file, body.comments, body.baseline));
    }
    if (p === '/__gloss/export' && req.method === 'POST') {
      const body = await readBody(req, MAX_EXPORT);
      const file = await glossDocFile(body.doc);
      return sendJson(res, 200, await exportFiles(file, body));
    }
    return fail(res, 404, 'not found');
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      if (res.headersSent) return res.end();
      if (e instanceof HttpError) return fail(res, e.status, e.message);
      log('internal error: ' + ((e as Error)?.stack || e));
      return fail(res, 500, 'internal error');   // no stack traces or paths to the client
    });
  });
  server.headersTimeout = 15000;
  server.requestTimeout = 60000;

  const listen = (p: number) => new Promise<number>((resolve, reject) => {
    server.once('error', reject);
    server.listen(p, LOOPBACK, () => { server.off('error', reject); resolve((server.address() as import('node:net').AddressInfo).port); });
  });
  let actual = 0;
  for (let p = port, tries = 0; ; p++, tries++) {
    try { actual = await listen(p === 0 ? 0 : p); break; } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE' || port === 0 || tries >= 20) throw e; }
  }
  hosts.add(`${LOOPBACK}:${actual}`).add(`localhost:${actual}`);
  cookieName = `gloss_sid_${actual}`;                   // cookies are shared across ports on one host, so keep ours apart

  const pathPart = singleDoc ? '/' + encodeURIComponent(singleDoc) : '/';
  const url = `http://${LOOPBACK}:${actual}${pathPart}?k=${key}`;

  if (open) {
    const cmd = process.env.GLOSS_OPEN_CMD || (process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open');
    const args = process.platform === 'win32' && !process.env.GLOSS_OPEN_CMD ? ['/c', 'start', '', url] : [url];
    try { spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref(); } catch { /* no opener available */ }
  }

  return {
    url, port: actual, root, key,
    close: () => new Promise<void>((resolve) => {
      for (const w of watchers.values()) { clearTimeout(w.timer); w.dirWatcher.close(); for (const c of w.clients) c.end(); }
      watchers.clear();
      server.close(() => resolve());
      server.closeAllConnections?.();
    }),
  };
}
