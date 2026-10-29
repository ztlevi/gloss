import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, open } from './helpers.ts';
import { startGloss, stopAll, raw, login, goodPost } from './server-helpers.ts';

// What `/plugin install` gives you: the repository's tracked files, with no node_modules and no build step.
function installedCopy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-plugin-'));
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  }
  return dir;
}
const run = (root: string, ...args: string[]) => execFileSync('node', [path.join(root, 'bin', 'gloss.mjs'), ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

test.afterEach(() => stopAll());

test.describe('installed as a plugin (tracked files only)', () => {
  test('manifests are valid and consistent with the skill', () => {
    const mk = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin/marketplace.json'), 'utf8'));
    const pl = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin/plugin.json'), 'utf8'));
    expect(mk.plugins[0]).toMatchObject({ name: 'gloss', source: './' });
    expect(pl.name).toBe('gloss');
    expect(pl.version).toMatch(/^\d+\.\d+\.\d+$/);
    const skill = fs.readFileSync(path.join(ROOT, 'skills/gloss/SKILL.md'), 'utf8');
    expect(skill).toMatch(/^---\nname: gloss\n/);
    expect(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).dependencies).toEqual({ 'playwright-core': expect.any(String) });
  });

  test('the runtime is tracked in git (an install has no build step)', () => {
    const tracked = execFileSync('git', ['ls-files', 'dist'], { cwd: ROOT, encoding: 'utf8' });
    expect(tracked).toContain('dist/gloss.js');
    expect(tracked).toContain('dist/cli.mjs');           // the CLI and gloss serve are TypeScript, shipped compiled
    expect(tracked).toContain('dist/katex/katex.min.css');
    expect(tracked).toContain('dist/katex/fonts/');
  });

  test('a fresh copy can scaffold, import, list, resolve and inline with no install step', async ({ page }) => {
    const root = installedCopy();
    expect(fs.existsSync(path.join(root, 'node_modules'))).toBe(false);
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-work-'));
    const doc = path.join(work, 'a.html');
    run(root, 'new', doc, '--title', 'Plugin check');
    fs.writeFileSync(doc, fs.readFileSync(doc, 'utf8').replace('[]\n</script>\n</body>', '[{"id":"c1","anchor":{"block":"intro","quote":"Write markdown"},"body":"hi","status":"open","replies":[]}]\n</script>\n</body>'));
    expect(run(root, 'comments', doc)).toContain('c1');
    run(root, 'resolve', doc, 'c1', '--note', 'done');
    expect(run(root, 'comments', doc)).toContain('0 open comment(s)');
    // the scaffolded doc renders from the copied runtime
    const errors = await open(page, doc);
    await expect(page.locator('.gl-md h1')).toHaveText('Plugin check');
    await expect(page.locator('.katex')).toHaveCount(1);
    expect(errors).toEqual([]);
    run(root, 'inline', doc, '-o', path.join(work, 'a.standalone.html'));
    expect(fs.statSync(path.join(work, 'a.standalone.html')).size).toBeGreaterThan(500000);
  });

  test('export without playwright-core fails with an actionable message, not a stack trace', () => {
    const root = installedCopy();
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-work-'));
    const doc = path.join(work, 'a.html');
    run(root, 'new', doc);
    let err: any;
    try { run(root, 'export', doc); } catch (e) { err = e; }
    expect(err, 'export should fail when playwright-core is missing').toBeDefined();
    expect(err.stderr).toContain('npm install --omit=dev');
    expect(err.stderr).not.toContain('at ModuleLoader');
  });

  test('gloss serve works from a fresh copy with no install step and saves into the original file', async ({ page }) => {
    const root = installedCopy();
    expect(fs.existsSync(path.join(root, 'node_modules'))).toBe(false);
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-work-'));
    const doc = path.join(work, 'a.html');
    run(root, 'new', doc, '--title', 'Served');
    const srv = await startGloss(doc, [], path.join(root, 'bin', 'gloss.mjs'));
    const cookie = await login(srv);
    expect((await raw(srv, { path: '/a.html', cookie })).text).toContain('/__gloss/gloss.js');
    expect((await raw(srv, { path: '/__gloss/gloss.js', cookie })).status).toBe(200);
    const comment = { id: 'c_p', anchor: { block: 'intro', quote: 'x' }, body: 'saved by the plugin copy', status: 'open', replies: [] as unknown[] };
    const r = await raw(srv, { method: 'POST', path: '/__gloss/save', cookie, headers: goodPost(srv), body: { doc: '/a.html', comments: [comment], baseline: [] } });
    expect(r.status).toBe(200);
    expect(fs.readFileSync(doc, 'utf8')).toContain('saved by the plugin copy');
    // and a browser can use it
    await page.addInitScript(() => { delete window.showSaveFilePicker; });
    await page.goto(srv.url);
    await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    await expect(page.locator('.gl-md h1')).toHaveText('Served');
    expect(await page.evaluate(() => window.Gloss.comments.get().map((c) => c.body))).toContain('saved by the plugin copy');
  });
});
