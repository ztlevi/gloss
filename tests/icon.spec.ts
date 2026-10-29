import type { Page } from '@playwright/test';
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { scratchDemo, open } from './helpers.ts';

const icons = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"], link[rel~="apple-touch-icon"]')].map((l) => ({ rel: l.rel, type: l.type, sizes: l.getAttribute('sizes'), href: l.href.slice(0, 40), mine: l.hasAttribute('data-gloss-default-icon') })));

test.describe('default page icon', () => {
  test('a document without an icon gets one (SVG plus PNG fallbacks)', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await expect.poll(async () => (await icons(page)).length).toBe(3);      // the PNG versions are made right after the SVG
    const list = await icons(page);
    expect(list.every((i) => i.mine)).toBe(true);
    expect(list.find((i) => i.type === 'image/svg+xml').href).toMatch(/^data:image\/svg\+xml/);
    expect(list.find((i) => i.sizes === '32x32').type).toBe('image/png');
    expect(list.find((i) => i.rel === 'apple-touch-icon').sizes).toBe('180x180');
  });

  test('the icon really draws something: a page, a highlight and a comment bubble in several colours', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const stats = await page.evaluate(async () => {
      const href = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]').href;
      const img = new Image(); img.src = href; await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, 64, 64);
      const d = ctx.getImageData(0, 0, 64, 64).data;
      const colours = new Set(); let opaque = 0;
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 200) { opaque++; colours.add(`${d[i] >> 5},${d[i + 1] >> 5},${d[i + 2] >> 5}`); } }
      return { opaque, colours: colours.size, corner: d[3] };                 // alpha of the top-left pixel: rounded corner => transparent
    });
    expect(stats.opaque).toBeGreaterThan(64 * 64 * 0.8);
    expect(stats.colours).toBeGreaterThanOrEqual(5);
    expect(stats.corner).toBe(0);
  });

  test('a document that brings its own icon keeps it; nothing is added', async ({ page }) => {
    const { file } = scratchDemo();
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('</title>', '</title><link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">'));
    await open(page, file);
    await page.waitForTimeout(400);
    const list = await icons(page);
    expect(list).toHaveLength(1);
    expect(list[0].mine).toBe(false);
  });

  test('the icon is a display detail: not in the saved file, the export or the markdown', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await expect.poll(async () => (await icons(page)).length).toBe(3);
    const saved = await page.evaluate(() => window.Gloss.serialize());
    expect(saved).not.toContain('gloss-default-icon');
    expect(saved).not.toContain('data:image/svg+xml');
    const { md } = await page.evaluate(() => window.Gloss.buildExport());
    expect(md).not.toContain('data:image');
    expect(fs.readFileSync(file, 'utf8')).not.toContain('data-gloss-default-icon');
  });
});
