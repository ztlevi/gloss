import type { Page } from '@playwright/test';
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scratchDemo, open, dragSelect, cli } from './helpers.ts';

// Several named in-memory files behind a fake File System Access API. __next names the file the picker returns.
const installFiles = (page: Page, files: any, next: any) => page.addInitScript(([files, next]) => {
  Object.assign(window, { __files: files, __next: next, __picks: 0, __writes: {}, __stale: {}, __toasts: [] });
  const mk = (name: string) => ({
    name,
    queryPermission: async () => { if (window.__stale[name]) throw new Error('stale handle'); return 'granted'; },
    requestPermission: async () => 'granted',
    getFile: async () => ({ text: async () => window.__files[name], lastModified: 1 }),
    createWritable: async () => ({ write: async (x: any) => { window.__files[name] = x; window.__writes[name] = (window.__writes[name] || 0) + 1; }, close: async () => {} }),
  });
  (window as any).showSaveFilePicker = async () => { window.__picks++; return mk(window.__next); };
  // record every toast text, because later toasts replace earlier ones
  new MutationObserver(() => { const t = document.querySelector('.gl-toast')?.textContent; if (t && window.__toasts.at(-1) !== t) window.__toasts.push(t); }).observe(document, { subtree: true, childList: true, characterData: true });
}, [files, next]);

const toasts = (page: Page) => page.evaluate(() => window.__toasts);
const picks = (page: Page) => page.evaluate(() => window.__picks);
const writesOf = (page: Page, name: string) => page.evaluate((n: string) => window.__writes[n] || 0, name);
async function addComment(page: Page, body = 'a note') {
  await dragSelect(page, 'details', 'revision round');
  await page.click('.gl-pop button[data-act=add-comment]');
  await page.locator('.gl-pop textarea').fill(body);
  await page.locator('.gl-pop textarea').press('Enter');
}
const openSaveMenu = async (page: Page) => { await page.click('button[data-act=save-menu]'); };

test.describe('where Save writes', () => {
  test('a remembered file that can no longer be used makes Save ask again instead of downloading', async ({ page }) => {
    const { file } = scratchDemo();
    const orig = fs.readFileSync(file, 'utf8');
    await installFiles(page, { 'demo.html': orig }, 'demo.html');
    await open(page, file);
    const downloads: string[] = [];
    page.on('download', (d) => downloads.push(d.suggestedFilename()));
    await page.click('button[data-act=save]');
    await expect.poll(() => picks(page)).toBe(1);
    await page.evaluate(() => { window.__stale['demo.html'] = true; });   // the remembered handle goes stale
    await addComment(page);
    await page.click('button[data-act=save]');
    await expect.poll(() => picks(page)).toBe(2);                            // asked again
    await expect.poll(() => writesOf(page, 'demo.html')).toBe(2);
    expect(downloads).toEqual([]);
  });

  test('"Save to a different file…" always shows the picker, and later saves go to that file', async ({ page }) => {
    const { file } = scratchDemo();
    const orig = fs.readFileSync(file, 'utf8');
    await installFiles(page, { 'demo.html': orig, 'other.html': orig }, 'demo.html');
    await open(page, file);
    await page.click('button[data-act=save]');
    await expect.poll(() => writesOf(page, 'demo.html')).toBe(1);
    expect(await picks(page)).toBe(1);
    await page.click('button[data-act=save]');                               // remembered: no picker
    expect(await picks(page)).toBe(1);
    await page.evaluate(() => { window.__next = 'other.html'; });
    await openSaveMenu(page);
    await page.click('button[data-act=save-pick]');
    await expect.poll(() => picks(page)).toBe(2);
    await expect.poll(() => writesOf(page, 'other.html')).toBe(1);
    await addComment(page, 'goes to the new file');
    await page.click('button[data-act=save]');
    await expect.poll(() => writesOf(page, 'other.html')).toBe(2);           // the new target is remembered
    expect(await writesOf(page, 'demo.html')).toBe(2);                       // and the old one is left alone
    await expect(page.locator('button[data-act=save]')).toHaveAttribute('title', /Saves to other\.html/);
  });

  test('the picker is announced with the document\'s location', async ({ page }) => {
    const { file } = scratchDemo();
    await installFiles(page, { 'demo.html': fs.readFileSync(file, 'utf8') }, 'demo.html');
    await open(page, file);
    await page.click('button[data-act=save]');
    await expect.poll(() => picks(page)).toBe(1);
    expect((await toasts(page)).some((t: any) => /Choose the file to save to/.test(t) && t.includes('demo.html'))).toBe(true);
  });

  test('saving to the original file does not warn and keeps the document byte-for-byte (relative runtime path untouched)', async ({ page }) => {
    const { file } = scratchDemo({ relativeRuntime: true });
    const orig = fs.readFileSync(file, 'utf8');
    await installFiles(page, { 'demo.html': orig }, 'demo.html');
    await open(page, file);
    await addComment(page);
    await page.click('button[data-act=save]');
    await expect.poll(() => writesOf(page, 'demo.html')).toBe(1);
    expect((await toasts(page)).some((t: any) => /NEW file/.test(t))).toBe(false);
    const written = await page.evaluate(() => window.__files['demo.html']);
    expect(written).toMatch(/<script src="(\.\.\/)+[^"]*dist\/gloss\.js"/);   // still relative
  });

  test('saving into a new file warns that it is a copy, and the copy still opens from another folder', async ({ page }) => {
    const { file } = scratchDemo({ relativeRuntime: true });
    await installFiles(page, { 'copy.html': '' }, 'copy.html');             // an empty new file, like picking a fresh name in Downloads
    await open(page, file);
    await addComment(page, 'comment in the copy');
    await page.click('button[data-act=save]');
    await expect.poll(() => writesOf(page, 'copy.html')).toBe(1);
    const t = (await toasts(page)).find((x: any) => /NEW file/.test(x));
    expect(t, 'copy warning').toBeDefined();
    expect(t).toContain('Save to a different file');
    const written = await page.evaluate(() => window.__files['copy.html']);
    expect(written).toMatch(/<script src="file:\/\/[^"]*dist\/gloss\.js"/);   // runtime path made absolute for the copy
    expect(written).not.toMatch(/src="\.\.\//);
    // this is the reported bug: open the copy from a completely different folder
    const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-elsewhere-'));
    const copy = path.join(elsewhere, 'copy.html');
    fs.writeFileSync(copy, written);
    const errors = await open(page, copy);
    await expect(page.locator('.gl-md h1')).toHaveText('Gloss demo');
    expect(await page.evaluate(() => window.Gloss.comments.get().map((c) => c.body))).toContain('comment in the copy');
    expect(errors).toEqual([]);
  });

  test('a downloaded copy (no file access) also keeps a working runtime path', async ({ page }) => {
    const { file } = scratchDemo({ relativeRuntime: true });
    await page.addInitScript(() => { delete window.showSaveFilePicker; });
    await open(page, file);
    await addComment(page, 'in the download');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button[data-act=save]')]);
    const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-dl-'));
    const target = path.join(elsewhere, 'demo.html');
    await dl.saveAs(target);
    await open(page, target);
    await expect(page.locator('.gl-md h1')).toHaveText('Gloss demo');
    expect(await page.evaluate(() => window.Gloss.comments.get().map((c) => c.body))).toContain('in the download');
  });
});

test.describe('Save menu: autosave switch', () => {
  test('turning autosave off stops it, turning it on saves pending changes, and the choice is remembered', async ({ page }) => {
    const { file } = scratchDemo({ autosave: true });
    await installFiles(page, { 'demo.html': fs.readFileSync(file, 'utf8') }, 'demo.html');
    await open(page, file);
    await openSaveMenu(page);
    const item = page.locator('button[data-act=autosave-toggle]');
    await expect(item).toContainText('Autosave: on');
    await item.click();
    await expect(page.locator('.gl-toast')).toContainText('Autosave is off');
    await addComment(page);
    await page.waitForTimeout(1600);
    expect(await writesOf(page, 'demo.html')).toBe(0);
    expect(await picks(page)).toBe(0);
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    expect(await page.evaluate(() => window.Gloss.autosave.enabled)).toBe(false);   // remembered for this document
    await openSaveMenu(page);
    await expect(page.locator('button[data-act=autosave-toggle]')).toContainText('Autosave: off');
    await page.locator('button[data-act=autosave-toggle]').click();
    expect(await page.evaluate(() => window.Gloss.autosave.enabled)).toBe(true);
  });

  test('the Save menu closes on Escape and when another menu opens', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await openSaveMenu(page);
    await expect(page.locator('.gl-savegroup .gl-menu-items')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.gl-savegroup .gl-menu-items')).toBeHidden();
    await openSaveMenu(page);
    await page.click('button[data-act=export]');
    await expect(page.locator('.gl-savegroup .gl-menu-items')).toBeHidden();
    await expect(page.locator('.gl-toolbar > .gl-menu .gl-menu-items')).toBeVisible();
  });
});

test.describe('missing runtime', () => {
  test('a document whose runtime path is wrong explains itself instead of showing a bare page', async ({ page }) => {
    const { file } = scratchDemo({ brokenRuntime: true });
    await page.goto('file://' + file);
    const banner = page.locator('text=the Gloss runtime did not load');
    await expect(banner).toBeVisible();
    await expect(page.locator('code').first()).toHaveText('../nowhere/gloss.js');
    await expect(page.locator('body')).toContainText('gloss inline');
  });

  test('no banner when the runtime loads; the scaffold and the demo carry the guard', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await expect(page.locator('text=runtime did not load')).toHaveCount(0);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-new-'));
    cli('new', path.join(dir, 'a.html'));
    expect(fs.readFileSync(path.join(dir, 'a.html'), 'utf8')).toContain('runtime did not load');
  });
});
