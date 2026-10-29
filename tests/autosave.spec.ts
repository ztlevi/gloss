import type { Page } from '@playwright/test';
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { scratchDemo, open, dragSelect } from './helpers.ts';

const COMMENTS = /<script type="application\/json" id="gloss-comments">[\s\S]*?<\/script>/;
const savedComments = (html: string) => JSON.parse(html.match(COMMENTS)[0].replace(/^<script[^>]*>|<\/script>$/g, ''));

// An in-memory stand-in for the File System Access API, with knobs for permission, picker behaviour and concurrent edits.
const fakeFile = (page: Page, disk: any) => page.addInitScript((d: any) => {
  Object.assign(window, { __disk: d, __writes: 0, __picks: 0, __requests: 0, __perm: 'granted', __mtime: 1000, __calls: 0, __cancel: false, __ai: null });
  const handle = {
    queryPermission: async () => window.__perm,
    requestPermission: async () => { window.__requests++; window.__perm = 'granted'; return 'granted'; },
    getFile: async () => {
      window.__calls++;
      if (window.__ai && window.__calls === window.__ai.at) { window.__ai.apply(); window.__ai = null; } // the AI saves the file right now
      return { text: async () => window.__disk, lastModified: window.__mtime };
    },
    createWritable: async () => ({ write: async (x: any) => { window.__disk = x; window.__mtime++; window.__writes++; }, close: async () => {} }),
  };
  (window as any).showSaveFilePicker = async () => { window.__picks++; if (window.__cancel) throw Object.assign(new Error('cancelled'), { name: 'AbortError' }); return handle; };
}, disk);

const writes = (page: Page) => page.evaluate(() => window.__writes);
const picks = (page: Page) => page.evaluate(() => window.__picks);
const isDirty = (page: Page) => page.evaluate(() => window.Gloss.isDirty());

// a real comment through the UI, so the browser sees a genuine user gesture
async function comment(page: Page, text: string, body: string, block = 'details') {
  await dragSelect(page, block, text);
  await page.click('.gl-pop button[data-act=add-comment]');
  const ta = page.locator('.gl-pop textarea');
  await ta.fill(body);
  await ta.press('Enter');
}

async function start(page: Page, opts = {}) {
  const { file } = scratchDemo({ autosave: true, ...opts });
  await fakeFile(page, fs.readFileSync(file, 'utf8'));
  await open(page, file);
  return file;
}

test.describe('autosave', () => {
  test('is on by default', async ({ page }) => {
    await start(page);
    expect(await page.evaluate(() => window.Gloss.config.autosave)).toBe(true);
    expect(await page.evaluate(() => window.Gloss.autosave.enabled)).toBe(true);
  });

  test('a new comment is written to the file automatically (the first time through the file picker)', async ({ page }) => {
    await start(page);
    await comment(page, 'revision round', 'Define it.');
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(1);
    expect(await picks(page)).toBe(1);
    const saved = savedComments(await page.evaluate(() => window.__disk));
    expect(saved.at(-1)).toMatchObject({ body: 'Define it.', status: 'open' });
    await expect(page.locator('button[data-act=save]')).not.toHaveClass(/gl-dirty/);
    expect(await isDirty(page)).toBe(false);
    await expect(page.locator('.gl-toast')).toContainText('Autosave is on');
    // the next change reuses the file: no second picker
    await comment(page, 'Select any sentence', 'second');
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(2);
    expect(await picks(page)).toBe(1);
  });

  test('reply, edit, resolve and delete are each saved', async ({ page }) => {
    await start(page);
    await comment(page, 'revision round', 'first');
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(1);
    const card = page.locator('.gl-card', { hasText: 'first' });
    await card.locator('button[data-act=reply]').click();
    await card.locator('.gl-reply-form textarea').fill('a reply');
    await card.locator('.gl-reply-form textarea').press('Enter');
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(2);
    await page.locator('.gl-card', { hasText: 'first' }).locator('button[data-act=edit]').click();
    await page.locator('.gl-edit-form textarea').fill('first, edited');
    await page.locator('.gl-edit-form textarea').press('Enter');
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(3);
    await page.locator('.gl-card', { hasText: 'first, edited' }).locator('button[data-act=resolve]').click();
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(4);
    let c = savedComments(await page.evaluate(() => window.__disk)).find((x: any) => x.body === 'first, edited');
    expect(c).toMatchObject({ status: 'done', replies: [{ body: 'a reply' }] });
    expect(c.edited).toBeTruthy();
    await page.click('button[data-act=toggle-addressed]'); // show addressed so the card can be deleted
    const del = page.locator('.gl-card', { hasText: 'first, edited' }).locator('button[data-act=delete]');
    await del.click(); await del.click();
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(5);
    expect(savedComments(await page.evaluate(() => window.__disk)).some((x: any) => x.body === 'first, edited')).toBe(false);
  });

  test('a burst of changes is written once; view toggles are never written', async ({ page }) => {
    await start(page);
    await comment(page, 'revision round', 'seed');
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(1);
    await page.evaluate(() => { const id = window.Gloss.comments.get().at(-1).id; for (const t of ['a', 'b', 'c', 'd']) window.Gloss.comments.reply(id, t); });
    await page.waitForTimeout(1800);
    expect(await writes(page)).toBe(2);
    expect(savedComments(await page.evaluate(() => window.__disk)).at(-1).replies).toHaveLength(4);
    await page.click('button[data-act=toggle-addressed]');
    await page.click('button[data-act=comments]');
    await page.click('button[data-act=toc]');
    await page.waitForTimeout(1500);
    expect(await writes(page)).toBe(2);
  });

  // Playwright's page.evaluate carries a user-gesture flag, which the browser honours for ~5 s. To test the "no gesture" path against
  // the real navigator.userActivation, the script-only change is scheduled to land after that window has expired.
  const GESTURE_WINDOW = 5800;

  test('without a recent user gesture it never opens the picker; Save then works and re-arms autosave', async ({ page }) => {
    test.setTimeout(40000);
    await start(page);
    await page.evaluate((ms) => setTimeout(() => window.Gloss.comments.add({ block: 'details', quote: 'revision round' }, 'from a script'), ms), GESTURE_WINDOW);
    await page.waitForTimeout(GESTURE_WINDOW + 1800);
    expect(await page.evaluate(() => navigator.userActivation.isActive)).toBe(true); // (this evaluate re-grants it; the autosave decision was already made)
    expect(await picks(page)).toBe(0);
    expect(await writes(page)).toBe(0);
    expect(await isDirty(page)).toBe(true);
    await expect(page.locator('.gl-toast')).toContainText('click Save');
    await page.click('button[data-act=save]');
    await expect.poll(() => writes(page)).toBe(1);
    expect(await isDirty(page)).toBe(false);
    await comment(page, 'Select any sentence', 'after save');
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(2);
  });

  test('when the browser asks for permission again, the next gesture grants it and the pending changes are saved', async ({ page }) => {
    test.setTimeout(40000);
    await start(page);
    await comment(page, 'revision round', 'one');
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(1);
    await page.evaluate((ms) => { window.__perm = 'prompt'; setTimeout(() => window.Gloss.comments.add({ block: 'details', quote: 'revision round' }, 'while locked'), ms); }, GESTURE_WINDOW);
    await page.waitForTimeout(GESTURE_WINDOW + 1800);
    expect(await writes(page)).toBe(1);
    expect(await page.evaluate(() => window.__requests)).toBe(0); // no permission prompt without a gesture
    await comment(page, 'Select any sentence', 'with a click');
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(2);
    expect(await page.evaluate(() => window.__requests)).toBeGreaterThan(0);
    const bodies = savedComments(await page.evaluate(() => window.__disk)).map((c: any) => c.body);
    expect(bodies).toEqual(expect.arrayContaining(['one', 'while locked', 'with a click']));
  });

  test('cancelling the picker switches autosave off until Save is used', async ({ page }) => {
    await start(page);
    await page.evaluate(() => { window.__cancel = true; });
    await comment(page, 'revision round', 'one');
    await expect.poll(() => picks(page)).toBe(1);
    await expect(page.locator('.gl-toast')).toContainText('Autosave is off');
    await comment(page, 'Select any sentence', 'two');
    await page.waitForTimeout(1500);
    expect(await picks(page)).toBe(1); // not asked again
    expect(await writes(page)).toBe(0);
    await page.evaluate(() => { window.__cancel = false; });
    await page.click('button[data-act=save]');
    await expect.poll(() => writes(page)).toBe(1);
    await comment(page, 'single HTML file', 'three', 'intro');
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(2);
  });

  test('browsers without file access never download on their own', async ({ page }) => {
    const file = scratchDemo({ autosave: true }).file;
    await page.addInitScript(() => { delete window.showSaveFilePicker; });
    await open(page, file);
    const downloads: string[] = [];
    page.on('download', (d) => downloads.push(d.suggestedFilename()));
    await comment(page, 'revision round', 'one');
    await page.waitForTimeout(1800);
    expect(downloads).toEqual([]);
    expect(await isDirty(page)).toBe(true);
    await expect(page.locator('.gl-toast')).toContainText('not available');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button[data-act=save]')]); // manual Save still downloads
    expect(dl.suggestedFilename()).toBe('demo.html');
  });

  test('"autosave": false keeps the manual behaviour', async ({ page }) => {
    const { file } = scratchDemo(); // helper default: autosave off
    await fakeFile(page, fs.readFileSync(file, 'utf8'));
    await open(page, file);
    await comment(page, 'revision round', 'one');
    await page.waitForTimeout(1800);
    expect(await writes(page)).toBe(0);
    expect(await picks(page)).toBe(0);
    expect(await isDirty(page)).toBe(true);
  });

  test('a change the AI saved while we were writing is merged, not overwritten', async ({ page }) => {
    await start(page);
    await comment(page, 'revision round', 'one');
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(1);
    // during the next autosave the file changes between our read and our write
    await page.evaluate(() => {
      window.__ai = { at: window.__calls + 2, apply: () => { window.__disk = window.__disk.replace('Diagrams come from', 'Diagrams are drawn by'); window.__mtime++; } };
    });
    await comment(page, 'Select any sentence', 'two');
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(2);
    const disk = await page.evaluate(() => window.__disk);
    expect(disk).toContain('Diagrams are drawn by');
    expect(savedComments(disk).map((c: any) => c.body)).toEqual(expect.arrayContaining(['one', 'two']));
  });

  test('leaving the tab flushes a pending change immediately', async ({ page }) => {
    await start(page);
    await comment(page, 'revision round', 'one');
    await expect.poll(() => writes(page), { timeout: 5000 }).toBe(1);
    await page.evaluate(() => {
      window.Gloss.comments.add({ block: 'details', quote: 'revision round' }, 'before leaving');
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => writes(page), { timeout: 600 }).toBe(2); // well before the 700 ms debounce
  });
});
