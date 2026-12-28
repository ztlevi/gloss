import type { Page } from '@playwright/test';
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scratchDemo, open, dragSelect, cli } from './helpers.ts';
import { startGloss, stopAll } from './server-helpers.ts';

const COMMENTS = /<script type="application\/json" id="gloss-comments">[\s\S]*?<\/script>/;
const commentsOnDisk = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8').match(COMMENTS)[0].replace(/^<script[^>]*>|<\/script>$/g, ''));

test.afterEach(() => stopAll());

async function comment(page: Page, text: string, body: string, block = 'details') {
  await dragSelect(page, block, text);
  await page.click('.gl-pop button[data-act=add-comment]');
  const ta = page.locator('.gl-pop textarea');
  await ta.fill(body);
  await ta.press('Enter');
}
// a page with NO File System Access API and no downloads: anything that gets saved went through the server
async function servedPage(page: Page, file: string, opts: { target?: string } = {}) {
  await page.addInitScript(() => { delete window.showSaveFilePicker; delete (window as any).showOpenFilePicker; });
  const srv = await startGloss(opts.target || file);
  const downloads: string[] = [];
  page.on('download', (d: any) => downloads.push(d.suggestedFilename()));
  await page.goto(srv.url);
  await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
  return { srv, downloads };
}

test.describe('gloss serve: saving to the original file', () => {
  test('a comment is autosaved into the original file; only the comments block changes; no picker, no download', async ({ page }) => {
    const { file } = scratchDemo({ autosave: true });
    const orig = fs.readFileSync(file, 'utf8');
    const { downloads } = await servedPage(page, file);
    expect(await page.evaluate(() => window.Gloss.server.path)).toBe(fs.realpathSync(file));
    await comment(page, 'revision round', 'Define it.');
    await expect.poll(() => commentsOnDisk(file).some((c: any) => c.body === 'Define it.'), { timeout: 5000 }).toBe(true);
    const now = fs.readFileSync(file, 'utf8');
    expect(now.replace(COMMENTS, '')).toBe(orig.replace(COMMENTS, ''));          // nothing else touched, not even the runtime <script src>
    await expect(page.locator('button[data-act=save]')).not.toHaveClass(/gl-dirty/);
    expect(downloads).toEqual([]);
    await expect(page.locator('button[data-act=save]')).toHaveAttribute('title', new RegExp(fs.realpathSync(file).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  });

  test('Save, edit, reply, resolve and delete all reach the file (autosave off)', async ({ page }) => {
    const { file } = scratchDemo();                                               // helper default: autosave off
    await servedPage(page, file);
    await comment(page, 'revision round', 'first');
    await expect(page.locator('button[data-act=save]')).toHaveClass(/gl-dirty/);
    await page.click('button[data-act=save]');
    await expect.poll(() => commentsOnDisk(file).some((c: any) => c.body === 'first')).toBe(true);
    const card = page.locator('.gl-card', { hasText: 'first' });
    await card.locator('button[data-act=reply]').click();
    await card.locator('.gl-reply-form textarea').fill('a reply');
    await card.locator('.gl-reply-form textarea').press('Enter');
    await page.locator('.gl-card', { hasText: 'first' }).locator('button[data-act=edit]').click();
    await page.locator('.gl-edit-form textarea').fill('first, edited');
    await page.locator('.gl-edit-form textarea').press('Enter');
    await page.locator('.gl-card', { hasText: 'first, edited' }).locator('button[data-act=resolve]').click();
    await page.click('button[data-act=save]');
    await expect.poll(() => commentsOnDisk(file).find((c: any) => c.body === 'first, edited')?.status).toBe('done');
    expect(commentsOnDisk(file).find((c: any) => c.body === 'first, edited')).toMatchObject({ replies: [{ body: 'a reply' }] });
    await page.click('button[data-act=toggle-addressed]');
    const del = page.locator('.gl-card', { hasText: 'first, edited' }).locator('button[data-act=delete]');
    await del.click(); await del.click();
    await page.click('button[data-act=save]');
    await expect.poll(() => commentsOnDisk(file).some((c: any) => c.body === 'first, edited')).toBe(false);
  });

  test('"Save to a different file…" is not offered, because the server always writes the original', async ({ page }) => {
    const { file } = scratchDemo();
    await servedPage(page, file);
    await page.click('button[data-act=save-menu]');
    await expect(page.locator('button[data-act=save-now]')).toBeVisible();
    await expect(page.locator('button[data-act=save-pick]')).toHaveCount(0);
  });

  test('a document with a broken relative runtime path still works when served', async ({ page }) => {
    const { file } = scratchDemo({ brokenRuntime: true, autosave: true });
    await servedPage(page, file);
    await expect(page.locator('.gl-md h1')).toHaveText('Gloss demo');
    await expect(page.locator('text=runtime did not load')).toHaveCount(0);
    expect(fs.readFileSync(file, 'utf8')).toContain('../nowhere/gloss.js');        // the file on disk is never rewritten by serving
  });

  test('when the server is stopped the page says so instead of failing silently', async ({ page }) => {
    const { file } = scratchDemo({ autosave: true });
    const { srv } = await servedPage(page, file);
    await srv.stop();
    await comment(page, 'revision round', 'nobody is listening');
    await expect(page.locator('.gl-toast')).toContainText('gloss serve', { timeout: 6000 });
    expect(await page.evaluate(() => window.Gloss.isDirty())).toBe(true);
  });
});

test.describe('gloss serve: live updates when the file changes on disk', () => {
  test('comments resolved by the AI appear in the open page without a reload, and a later autosave keeps both sides', async ({ page }) => {
    const { file } = scratchDemo({ autosave: true });
    await servedPage(page, file);
    await page.evaluate(() => { window.__marker = 1; });
    cli('resolve', file, 'c_demo_open', '--note', 'Named the reviewers.');
    await expect.poll(() => page.evaluate(() => window.Gloss.comments.get().find((c) => c.id === 'c_demo_open').status), { timeout: 5000 }).toBe('done');
    expect(await page.evaluate(() => window.__marker)).toBe(1);                    // same page, no reload
    expect(await page.evaluate(() => window.Gloss.isDirty())).toBe(false);
    await comment(page, 'revision round', 'mine');
    await expect.poll(() => commentsOnDisk(file).some((c: any) => c.body === 'mine'), { timeout: 5000 }).toBe(true);
    const c = commentsOnDisk(file);
    expect(c.find((x: any) => x.id === 'c_demo_open')).toMatchObject({ status: 'done', resolution: 'Named the reviewers.' });
  });

  test('a text edit reloads a clean page automatically', async ({ page }) => {
    const { file } = scratchDemo();
    await servedPage(page, file);
    await page.evaluate(() => { window.__marker = 1; });
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('Diagrams come from', 'Diagrams are drawn by'));
    await expect(page.locator('.gl-md[data-block=intro]')).toContainText('Diagrams are drawn by', { timeout: 8000 });
    expect(await page.evaluate(() => window.__marker)).toBeUndefined();            // it did reload
  });

  test('with unsaved changes it shows a banner instead of reloading', async ({ page }) => {
    const { file } = scratchDemo();                                                 // autosave off: the comment stays unsaved
    await servedPage(page, file);
    await comment(page, 'revision round', 'unsaved');
    await page.evaluate(() => { window.__marker = 1; });
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('Diagrams come from', 'Diagrams are drawn by'));
    await expect(page.locator('.gl-banner')).toContainText('changed on disk', { timeout: 6000 });
    expect(await page.evaluate(() => window.__marker)).toBe(1);
    await page.click('.gl-banner button[data-act=dismiss-banner]');
    await expect(page.locator('.gl-banner')).toHaveCount(0);
  });

  test('the page\'s own saves do not trigger a banner or a reload', async ({ page }) => {
    const { file } = scratchDemo({ autosave: true });
    await servedPage(page, file);
    await page.evaluate(() => { window.__marker = 1; });
    await comment(page, 'revision round', 'one');
    await expect.poll(() => commentsOnDisk(file).some((c: any) => c.body === 'one'), { timeout: 5000 }).toBe(true);
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => window.__marker)).toBe(1);
    await expect(page.locator('.gl-banner')).toHaveCount(0);
  });
});

test.describe('gloss serve: export to disk and folders', () => {
  test('"Write .md + images next to the file" creates the markdown and fig images beside the original', async ({ page }) => {
    const { dir, file } = scratchDemo();
    await servedPage(page, file);
    await page.click('button[data-act=export]');
    await page.click('button[data-act=export-disk]');
    await expect(page.locator('.gl-toast')).toContainText('demo.md');
    const md = fs.readFileSync(path.join(dir, 'demo.md'), 'utf8');
    expect(md).toContain('![Gloss authoring loop](images/fig1-flow.png)');
    expect([...fs.readFileSync(path.join(dir, 'images', 'fig1-flow.png')).subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(fs.readdirSync(dir).filter((f) => f.endsWith('.html'))).toEqual(['demo.html']);   // the document itself is untouched
  });

  test('serving a folder lists only Gloss documents and each one is editable', async ({ page }) => {
    const { dir, file } = scratchDemo({ autosave: true });
    fs.writeFileSync(path.join(dir, 'plain.html'), '<!doctype html><title>Plain</title><p>not a gloss doc</p>');
    fs.writeFileSync(path.join(dir, '.hidden.html'), fs.readFileSync(file, 'utf8'));
    fs.mkdirSync(path.join(dir, 'sub'));
    fs.copyFileSync(file, path.join(dir, 'sub', 'nested.html'));
    await page.addInitScript(() => { delete window.showSaveFilePicker; });
    const srv = await startGloss(dir);
    await page.goto(srv.url);
    const links = await page.locator('li a').allTextContents();
    expect(links.sort()).toEqual(['demo.html', path.join('sub', 'nested.html')]);
    await page.click('li a:text-is("demo.html")');
    await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    await comment(page, 'revision round', 'in a folder');
    await expect.poll(() => commentsOnDisk(file).some((c: any) => c.body === 'in a folder'), { timeout: 5000 }).toBe(true);
  });

  test('two servers on different ports keep separate sessions in one browser', async ({ browser }) => {
    const a = scratchDemo({ autosave: true }), b = scratchDemo({ autosave: true });
    const ctx = await browser.newContext();
    const pa = await ctx.newPage(), pb = await ctx.newPage();
    for (const p of [pa, pb]) await p.addInitScript(() => { delete window.showSaveFilePicker; });
    const sa = await startGloss(a.file), sb = await startGloss(b.file);
    await pa.goto(sa.url); await pb.goto(sb.url);
    for (const p of [pa, pb]) await p.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    await comment(pa, 'revision round', 'to A');
    await comment(pb, 'revision round', 'to B');
    await expect.poll(() => commentsOnDisk(a.file).some((c: any) => c.body === 'to A'), { timeout: 5000 }).toBe(true);
    await expect.poll(() => commentsOnDisk(b.file).some((c: any) => c.body === 'to B'), { timeout: 5000 }).toBe(true);
    expect(commentsOnDisk(a.file).some((c: any) => c.body === 'to B')).toBe(false);
    await ctx.close();
  });

  test('the theme choice follows the reader to another port (cookie fallback for localStorage)', async ({ browser }) => {
    const a = scratchDemo(), b = scratchDemo();
    const ctx = await browser.newContext();
    const pa = await ctx.newPage(), pb = await ctx.newPage();
    const sa = await startGloss(a.file), sb = await startGloss(b.file);
    await pa.goto(sa.url);
    await pa.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    await pa.selectOption('select[data-act=theme]', 'nord');
    await pb.goto(sb.url);                                   // another origin: empty localStorage
    await pb.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    await expect(pb.locator('html')).toHaveAttribute('data-theme', 'nord');
    await ctx.close();
  });
});

test.describe('gloss serve: runtime from the CDN', () => {
  test('is the default, and falls back to the local copy when the CDN is unreachable', async ({ page }) => {
    const asked: string[] = [];
    await page.route('https://cdn.jsdelivr.net/**', (route) => { asked.push(route.request().url()); return route.abort(); });
    const srv = await startGloss(scratchDemo().file, ['--cdn-default']);
    await page.goto(srv.url);
    await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    expect(asked[0]).toMatch(/\/gh\/ztlevi\/gloss@v[\d.]+\/dist\/gloss\.js$/);
    await expect(page.locator('script[integrity^="sha384-"]')).toHaveCount(1);
    await expect(page.locator('#gloss-katex-link')).toHaveAttribute('href', /\/__gloss\/katex\/katex\.min\.css$/);
  });
});
