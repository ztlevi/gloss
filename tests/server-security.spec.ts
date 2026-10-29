import type { Srv } from './server-helpers.ts';
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { CLI, DEMO, ROOT } from './helpers.ts';
import { startGloss, stopAll, raw, rawSocket, login, goodPost } from './server-helpers.ts';

test.afterEach(() => stopAll());

// A served folder inside a parent that holds a secret the server must never reveal or touch.
function fixture() {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-sec-'));
  const root = path.join(parent, 'docs');
  fs.mkdirSync(root);
  fs.writeFileSync(path.join(parent, 'secret.txt'), 'TOP-SECRET-OUTSIDE');
  fs.mkdirSync(path.join(parent, 'outside'));
  fs.writeFileSync(path.join(parent, 'outside', 'x.html'), fs.readFileSync(DEMO, 'utf8'));
  const demo = fs.readFileSync(DEMO, 'utf8').replace('src="../dist/gloss.js"', `src="${path.join(ROOT, 'dist', 'gloss.js')}"`);
  fs.writeFileSync(path.join(root, 'demo.html'), demo);
  fs.writeFileSync(path.join(root, 'plain.html'), '<!doctype html><title>plain</title><p>no gloss markers here</p>');
  fs.writeFileSync(path.join(root, '.env'), 'SECRET=1');
  // dotfiles with ALLOWED extensions: only the dotfile rule (not the extension allow-list) can stop these
  fs.writeFileSync(path.join(root, '.secrets.json'), '{"k":"DOT-SECRET"}');
  fs.writeFileSync(path.join(root, '.hidden.html'), '<p>DOT-SECRET</p>');
  fs.mkdirSync(path.join(root, '.private'));
  fs.writeFileSync(path.join(root, '.private', 'notes.txt'), 'DOT-SECRET');
  fs.mkdirSync(path.join(root, '.git'));
  fs.writeFileSync(path.join(root, '.git', 'config'), '[core]');
  fs.writeFileSync(path.join(root, 'data.bin'), 'binary');
  fs.writeFileSync(path.join(root, 'notes.sh'), 'echo hi');
  fs.symlinkSync(path.join(parent, 'secret.txt'), path.join(root, 'link.txt'));
  fs.symlinkSync(path.join(parent, 'outside'), path.join(root, 'linkdir'));
  fs.symlinkSync(path.join(parent, 'outside', 'x.html'), path.join(root, 'linked.html'));
  return { parent, root, demo: path.join(root, 'demo.html') };
}
const listing = (dir: string): string[] => (fs.readdirSync(dir, { recursive: true }) as string[]).sort();
const comment = { id: 'c_x', anchor: { block: 'intro', quote: 'x' }, body: 'hello', status: 'open', replies: [] as unknown[] };
const save = (srv: Srv, cookie: string, over = {}) => raw(srv, { method: 'POST', path: '/__gloss/save', cookie, headers: goodPost(srv), body: { doc: '/demo.html', comments: [comment], baseline: [], ...over } });

test.describe('gloss serve: network exposure', () => {
  test('listens on 127.0.0.1 only, never on all interfaces', async () => {
    const f = fixture();
    const srv = await startGloss(f.demo);
    expect(srv.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\//);
    const out = execFileSync('lsof', ['-nP', `-iTCP:${srv.port}`, '-sTCP:LISTEN'], { encoding: 'utf8' });
    expect(out).toContain(`127.0.0.1:${srv.port}`);
    expect(out).not.toMatch(new RegExp(`(\\*|0\\.0\\.0\\.0|\\[::\\]):${srv.port}`));
  });

  test('there is no way to choose another interface: host-like options are rejected', async () => {
    const f = fixture();
    for (const flag of ['--host', '--bind', '--hostname', '--address', '--listen']) {
      const r = spawnSync('node', [CLI, 'serve', f.demo, flag, '0.0.0.0', '--port', '0'], { encoding: 'utf8', timeout: 8000 });
      expect(r.status, flag).not.toBe(0);
      expect(r.stderr, flag).toContain('127.0.0.1 only');
      expect(r.stderr, flag).toContain('ssh -L');
      expect(r.stdout, flag).not.toContain('Open:');
    }
    const r = spawnSync('node', [CLI, 'serve', f.demo, '--bogus'], { encoding: 'utf8', timeout: 8000 });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('unknown option');
  });

  test('a wrong Host header is refused (DNS rebinding), localhost is fine', async () => {
    const f = fixture();
    const srv = await startGloss(f.demo);
    const cookie = await login(srv);
    for (const host of ['evil.example', 'evil.example:80', `127.0.0.1:${srv.port + 1}`, `127.0.0.1.evil.example:${srv.port}`, `0.0.0.0:${srv.port}`, `[::1]:${srv.port}`]) {
      const r = await raw(srv, { path: '/__gloss/ping', cookie, headers: { Host: host } });
      expect(r.status, `Host: "${host}"`).toBe(403);
    }
    // no Host header at all (Node's client would add one, so use a raw socket): HTTP/1.1 is rejected by Node, HTTP/1.0 by us
    const c = cookie;
    expect([400, 403]).toContain((await rawSocket(srv, `GET /__gloss/ping HTTP/1.1\r\nCookie: ${c}\r\nConnection: close\r\n\r\n`)).status);
    expect((await rawSocket(srv, `GET /__gloss/ping HTTP/1.0\r\nCookie: ${c}\r\n\r\n`)).status).toBe(403);
    expect((await raw(srv, { path: '/__gloss/ping', cookie, headers: { Host: `localhost:${srv.port}` } })).status).toBe(200);
    expect((await raw(srv, { path: '/__gloss/ping', cookie, headers: { Host: `127.0.0.1:${srv.port}` } })).status).toBe(200);
  });
});

test.describe('gloss serve: session', () => {
  test('nothing works without the session; a wrong or missing key gets 401', async () => {
    const f = fixture();
    const srv = await startGloss(f.demo);
    for (const p of ['/demo.html', '/', '/__gloss/ping', '/__gloss/gloss.js', '/__gloss/events?doc=/demo.html', '/__gloss/comments?doc=/demo.html']) {
      expect((await raw(srv, { path: p })).status, p).toBe(401);
    }
    expect((await raw(srv, { method: 'POST', path: '/__gloss/save', headers: goodPost(srv), body: { doc: '/demo.html', comments: [] } })).status).toBe(401);
    for (const k of ['nope', '', srv.key.slice(0, -1), srv.key + 'x', srv.key.toUpperCase()]) {
      const r = await raw(srv, { path: `/demo.html?k=${encodeURIComponent(k)}` });
      expect(r.status, `key "${k}"`).toBe(401);
      expect(r.headers['set-cookie']).toBeUndefined();
    }
    expect((await raw(srv, { path: '/__gloss/ping', cookie: 'gloss_sid=forged' })).status).toBe(401);
  });

  test('the right key becomes an HttpOnly SameSite=Strict cookie and is stripped from the URL', async () => {
    const f = fixture();
    const srv = await startGloss(f.demo);
    const r = await raw(srv, { path: `/demo.html?k=${srv.key}&x=1` });
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe('/demo.html?x=1');
    expect(r.headers.location).not.toContain(srv.key);
    const set = [].concat(r.headers['set-cookie'])[0];
    expect(set).toMatch(/^gloss_sid_\d+=[\w-]{40,};/);
    expect(set).toContain(`gloss_sid_${srv.port}=`);                    // per-port name: two servers never overwrite each other
    expect(set).toMatch(/HttpOnly/i);
    expect(set).toMatch(/SameSite=Strict/i);
    expect(set).toContain('Path=/');
    expect((await raw(srv, { path: '/__gloss/ping', cookie: set.split(';')[0] })).status).toBe(200);
    expect(set).not.toContain(srv.key);                                  // the cookie is not the key
  });

  test('responses carry hardening headers and never any CORS headers', async () => {
    const f = fixture();
    const srv = await startGloss(f.demo);
    const cookie = await login(srv);
    for (const p of ['/__gloss/ping', '/demo.html', '/__gloss/gloss.js']) {
      const r = await raw(srv, { path: p, cookie, headers: { Origin: 'http://evil.example' } });
      expect(r.headers['access-control-allow-origin'], p).toBeUndefined();
      expect(r.headers['access-control-allow-credentials'], p).toBeUndefined();
      expect(r.headers['x-content-type-options'], p).toBe('nosniff');
      expect(r.headers['cache-control'], p).toContain('no-store');
      expect(r.headers['referrer-policy'], p).toBe('no-referrer');
      expect(r.headers['content-security-policy'], p).toContain("frame-ancestors 'none'");
    }
    const pre = await raw(srv, { method: 'OPTIONS', path: '/__gloss/save', cookie, headers: { Origin: 'http://evil.example', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'x-gloss,content-type' } });
    expect(pre.status).toBe(405);                                         // no CORS preflight is ever granted
    expect(pre.headers['access-control-allow-origin']).toBeUndefined();
    for (const m of ['PUT', 'DELETE', 'PATCH']) expect((await raw(srv, { method: m, path: '/demo.html', cookie })).status, m).toBe(405);
  });

  test('state-changing requests need a same-origin Origin, JSON and the X-Gloss header', async () => {
    const f = fixture();
    const srv = await startGloss(f.demo);
    const cookie = await login(srv);
    const body = { doc: '/demo.html', comments: [comment], baseline: [] as unknown[] };
    const post = (headers: any) => raw(srv, { method: 'POST', path: '/__gloss/save', cookie, headers, body });
    expect((await post({ 'Content-Type': 'application/json', 'X-Gloss': '1' })).status).toBe(403);                               // no Origin
    expect((await post({ 'Content-Type': 'application/json', 'X-Gloss': '1', Origin: 'http://evil.example' })).status).toBe(403);
    expect((await post({ 'Content-Type': 'application/json', 'X-Gloss': '1', Origin: 'http://localhost:' + srv.port })).status).toBe(403); // different origin than the Host used
    expect((await post({ 'Content-Type': 'application/json', Origin: srv.base })).status).toBe(403);                              // no X-Gloss
    expect((await post({ 'Content-Type': 'text/plain', 'X-Gloss': '1', Origin: srv.base })).status).toBe(415);                    // not JSON
    expect((await post({ 'Content-Type': 'application/x-www-form-urlencoded', 'X-Gloss': '1', Origin: srv.base })).status).toBe(415);
    expect(fs.readFileSync(f.demo, 'utf8')).not.toContain('"c_x"');                                                              // none of them wrote anything
    expect((await post(goodPost(srv))).status).toBe(200);
    expect(fs.readFileSync(f.demo, 'utf8')).toContain('"c_x"');
  });
});

test.describe('gloss serve: files outside the served folder and sensitive files', () => {
  const attempts = [
    '/../secret.txt', '/../../etc/passwd', '/%2e%2e/secret.txt', '/%2e%2e/%2e%2e/etc/passwd', '/..%2fsecret.txt', '/%2e%2e%2fsecret.txt',
    '/sub/../../secret.txt', '//etc/passwd', '/./../secret.txt', '/demo.html/../../secret.txt', '/%00', '/demo.html%00.png', '/..\\secret.txt',
    '/.env', '/.secrets.json', '/.hidden.html', '/.private/notes.txt', '/%2esecrets.json', '/.git/config', '/.git/', '/%2eenv', '/link.txt', '/linkdir/x.html', '/linked.html', '/data.bin', '/notes.sh', '/__gloss/katex/..%2f..%2fpackage.json', '/__gloss/katex/%2e%2e%2fgloss.js', '/__gloss/katex/fonts/%2e%2e%2f..%2f..%2fpackage.json', '/__gloss/katex/katex.min.css%00.png',
  ];

  test('every traversal, dotfile, symlink-escape and unlisted-extension request is refused and leaks nothing', async () => {
    const f = fixture();
    const srv = await startGloss(f.demo);
    const cookie = await login(srv);
    for (const p of attempts) {
      const r = await raw(srv, { path: p, cookie });
      expect([400, 403, 404], `${p} -> ${r.status}`).toContain(r.status);
      expect(r.text, p).not.toContain('TOP-SECRET-OUTSIDE');
      expect(r.text, p).not.toContain('SECRET=1');
      expect(r.text, p).not.toContain('DOT-SECRET');
      expect(r.text, p).not.toContain('root:');
      expect(r.text, p).not.toContain('[core]');
    }
    // the allowed neighbours still work, so the checks above are not just "everything fails"
    expect((await raw(srv, { path: '/demo.html', cookie })).status).toBe(200);
    expect((await raw(srv, { path: '/plain.html', cookie })).status).toBe(200);
  });

  test('error responses reveal no stack traces or filesystem paths', async () => {
    const f = fixture();
    const srv = await startGloss(f.demo);
    const cookie = await login(srv);
    const bad = await raw(srv, { method: 'POST', path: '/__gloss/save', cookie, headers: goodPost(srv), body: '{not json' });
    expect(bad.status).toBe(400);
    for (const r of [bad, await raw(srv, { path: '/nope.html', cookie }), await save(srv, cookie, { doc: '/missing.html' })]) {
      expect(r.text).not.toMatch(/\n\s+at |node_modules|\/Users\/|\/private\/|\/var\//);
    }
  });
});

test.describe('gloss serve: what can be written', () => {
  test('only Gloss documents inside the folder can be saved', async () => {
    const f = fixture();
    const srv = await startGloss(f.demo);
    const cookie = await login(srv);
    for (const doc of ['/.hidden.html', '/plain.html', '/linked.html', '/linkdir/x.html', '/../outside/x.html', '/%2e%2e/outside/x.html', '/data.bin', '/.env', '/missing.html', '', null, 42]) {
      const r = await save(srv, cookie, { doc });
      expect([400, 403, 404], `${JSON.stringify(doc)} -> ${r.status}`).toContain(r.status);
    }
    expect(fs.readFileSync(path.join(f.root, 'plain.html'), 'utf8')).not.toContain('c_x');
    expect(fs.readFileSync(path.join(f.parent, 'outside', 'x.html'), 'utf8')).not.toContain('"c_x"');
    expect((await save(srv, cookie)).status).toBe(200);
  });

  test('a save changes only the comments block of the document', async () => {
    const f = fixture();
    const srv = await startGloss(f.demo);
    const cookie = await login(srv);
    const before = fs.readFileSync(f.demo, 'utf8');
    const r = await save(srv, cookie, { comments: [{ ...comment, body: '</script><script>alert(1)</script>' }] });
    expect(r.status).toBe(200);
    const after = fs.readFileSync(f.demo, 'utf8');
    const strip = (s: any) => s.replace(/<script type="application\/json" id="gloss-comments">[\s\S]*?<\/script>/, '');
    expect(strip(after)).toBe(strip(before));
    expect(after).not.toContain('</script><script>alert(1)');            // hostile comment text cannot break out of the JSON block
    expect(after).toContain('\\u003c/script');
    expect(fs.statSync(f.demo).mode & 0o777).toBe(fs.statSync(path.join(f.root, 'plain.html')).mode & 0o777);
    expect(fs.readdirSync(f.root).filter((n) => n.endsWith('.tmp'))).toEqual([]);   // no temp files left behind
  });

  test('malformed or oversized save payloads are rejected without touching the file', async () => {
    const f = fixture();
    const srv = await startGloss(f.demo);
    const cookie = await login(srv);
    const before = fs.readFileSync(f.demo, 'utf8');
    const huge = await raw(srv, { method: 'POST', path: '/__gloss/save', cookie, headers: goodPost(srv), body: JSON.stringify({ doc: '/demo.html', comments: [{ ...comment, body: 'x'.repeat(3 * 1024 * 1024) }] }) });
    expect(huge.status).toBe(413);
    for (const comments of ['nope', [1], [{ id: 5, body: 'x' }], [{ id: 'a' }], [{ id: 'a', body: 'x'.repeat(100001) }], Array.from({ length: 5001 }, (_, i) => ({ ...comment, id: 'c' + i }))]) {
      expect((await save(srv, cookie, { comments })).status, JSON.stringify(comments).slice(0, 40)).toBe(400);
    }
    expect((await save(srv, cookie, { baseline: 'x' })).status).toBe(400);
    expect(fs.readFileSync(f.demo, 'utf8')).toBe(before);
  });

  test('export writes only inside the document\'s folder and refuses anything that escapes', async () => {
    const f = fixture();
    const srv = await startGloss(f.demo);
    const cookie = await login(srv);
    const before = { root: listing(f.root), parent: listing(f.parent) };
    const png = { path: 'images/fig1-a.png', encoding: 'base64', data: 'iVBORw0KGgo=' };
    const exp = (over: any) => raw(srv, { method: 'POST', path: '/__gloss/export', cookie, headers: goodPost(srv), body: { doc: '/demo.html', md: '# hi', images: [png], ...over } });
    const bad = [
      { images: [{ ...png, path: '../evil.png' }] }, { images: [{ ...png, path: '/tmp/evil.png' }] }, { images: [{ ...png, path: 'images/../../evil.png' }] },
      { images: [{ ...png, path: '.hidden/x.png' }] }, { images: [{ ...png, path: 'images/x.sh' }] }, { images: [{ ...png, path: 'images\\x.png' }] },
      { images: [{ ...png, path: 'linkdir/x.png' }] }, { exportDir: '..' }, { exportDir: '../outside' }, { exportDir: '/tmp' }, { exportDir: 'linkdir' }, { exportDir: '.git' },
      { mdName: '../x.md' }, { mdName: 'a/b.md' }, { mdName: 'x.sh' }, { mdName: 'demo.html' }, { mdName: '.hidden.md' }, { md: 5 }, { images: 'x' },
      { doc: '/plain.html' }, { doc: '/../outside/x.html' },
    ];
    for (const over of bad) {
      const r = await exp(over);
      expect([400, 403, 404], JSON.stringify(over)).toContain(r.status);
    }
    expect(listing(f.parent).filter((n) => !before.parent.includes(n)), 'nothing created outside the folder').toEqual([]);
    expect(fs.readFileSync(path.join(f.parent, 'secret.txt'), 'utf8')).toBe('TOP-SECRET-OUTSIDE');
    const ok = await exp({});
    expect(ok.status).toBe(200);
    expect(JSON.parse(ok.text).md).toBe(path.join(fs.realpathSync(f.root), 'demo.md'));
    expect(fs.existsSync(path.join(f.root, 'images', 'fig1-a.png'))).toBe(true);
  });

  test('the session key and cookie never end up in the document, the served page or the export', async () => {
    const f = fixture();
    const srv = await startGloss(f.demo);
    const cookie = await login(srv);
    const sid = cookie.split('=')[1];
    await save(srv, cookie);
    await raw(srv, { method: 'POST', path: '/__gloss/export', cookie, headers: goodPost(srv), body: { doc: '/demo.html', md: '# x', images: [] } });
    const page = await raw(srv, { path: '/demo.html', cookie });
    for (const [label, text] of [['file', fs.readFileSync(f.demo, 'utf8')], ['page', page.text], ['md', fs.readFileSync(path.join(f.root, 'demo.md'), 'utf8')]]) {
      expect(text, label).not.toContain(srv.key);
      expect(text, label).not.toContain(sid);
    }
  });
});
