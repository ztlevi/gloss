import type { Page } from '@playwright/test';
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { scratchDemo, open, dragSelect } from './helpers.ts';

test.describe('rendering', () => {
  test('markdown, math, code, table and figure render without errors', async ({ page }) => {
    const { file } = scratchDemo();
    const errors = await open(page, file);
    await expect(page.locator('.gl-md h1')).toHaveText('Gloss demo');
    await expect(page.locator('.katex')).toHaveCount(2);
    await expect(page.locator('.katex-display')).toHaveCount(1);
    await expect(page.locator('.hljs-keyword').first()).toBeVisible();
    await expect(page.locator('.gl-md table th')).toHaveCount(2);
    expect(await page.evaluate(() => !!document.querySelector('.gl-figure-host').shadowRoot.querySelector('svg'))).toBe(true);
    expect(errors).toEqual([]);
  });

  test('math is styled by the bundled KaTeX css (no network)', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const fam = await page.locator('.katex .mord').first().evaluate((e) => getComputedStyle(e).fontFamily);
    expect(fam).toContain('KaTeX');
    const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.family.startsWith('KaTeX') && f.status === 'loaded').length);
    expect(loaded).toBeGreaterThan(0);
  });

  test('diagram CSS is scoped to the shadow root and does not leak into the page', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bodyBg).not.toBe('rgb(245, 245, 245)'); // diagram paper colour
    const paper = await page.evaluate(() => getComputedStyle(document.querySelector('.gl-figure-host').shadowRoot.querySelector('.gl-root')).backgroundColor);
    expect(paper).toBe('rgb(245, 245, 245)');
  });
});

test.describe('themes', () => {
  const bg = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor); // body is transparent in themes with backdrop effects
  // body has a short background transition, so wait for the computed colour to settle
  const settled = async (page: Page) => { let prev, cur = await bg(page); do { prev = cur; await page.waitForTimeout(250); cur = await bg(page); } while (cur !== prev); return cur; };

  test('config theme is applied; switcher changes it and the choice persists', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'atom-one-light'); // auto + light scheme
    const light = await settled(page);
    await page.selectOption('select[data-act=theme]', 'tokyo-night');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'tokyo-night');
    expect(await settled(page)).toBe('rgb(26, 27, 38)');
    expect(light).toBe('rgb(250, 250, 250)');
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'tokyo-night');
  });

  test('auto follows prefers-color-scheme using lightTheme/darkTheme', async ({ page }) => {
    const { file } = scratchDemo();
    await page.emulateMedia({ colorScheme: 'dark' });
    await open(page, file);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'tokyo-night');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'atom-one-light');
  });

  const ALL = ['atom-one-light', 'atom-one-dark', 'tokyo-night', 'tokyo-night-day', 'ayu-light', 'github-dark', 'acario-light', 'solarized-light', 'sepia', 'nord', 'high-contrast', 'paper-and-ink', 'terminal-green', 'terminal-green-light', 'dark-botanical', 'emerald-editorial', 'editorial-tri-tone', 'pink-script', '8-bit-orbit'];

  test('every theme is offered (grouped light/dark) and each paints a distinct background/text colour pair', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    expect(await page.evaluate(() => window.Gloss.themes)).toEqual(ALL);
    expect(await page.locator('select[data-act=theme] optgroup').evaluateAll((g) => g.map((x) => (x as HTMLOptGroupElement).label))).toEqual(['Light', 'Dark']);
    const seen = new Set();
    for (const id of ALL) {
      await page.selectOption('select[data-act=theme]', id);
      seen.add((await settled(page)) + '|' + (await page.evaluate(() => getComputedStyle(document.body).color)));
    }
    expect(seen.size).toBe(ALL.length);
  });

  test('contrast gate: text and muted >= 4.5:1, accent >= 3:1, on the page and on the panel surface of every theme', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: any, b: any) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const fails: string[] = [];
    for (const id of ALL) {
      await page.selectOption('select[data-act=theme]', id);
      const v = await page.evaluate(() => { const cs = getComputedStyle(document.documentElement); const g = (k: any) => cs.getPropertyValue(`--gl-${k}`).trim(); return { bg: g('bg'), fg: g('fg'), muted: g('muted'), accent: g('accent'), codebg: g('codebg'), surface: g('surface'), kw: g('hl-keyword'), str: g('hl-string'), fn: g('hl-function') }; });
      const check = (name: string, fgc: string, bgc: string, min: number) => { const r = ratio(fgc, bgc); if (r < min) fails.push(`${id}: ${name} ${r.toFixed(2)} < ${min}`); };
      check('fg/bg', v.fg, v.bg, 4.5); check('muted/bg', v.muted, v.bg, 4.5); check('accent/bg', v.accent, v.bg, 3);
      check('fg/surface', v.fg, v.surface, 4.5); check('muted/surface', v.muted, v.surface, 4.5); check('accent/surface', v.accent, v.surface, 3); // toolbar, comment panel, contents panel
      check('fg/code', v.fg, v.codebg, 4.5); check('keyword/code', v.kw, v.codebg, 3); check('string/code', v.str, v.codebg, 3); check('function/code', v.fn, v.codebg, 3);
    }
    expect(fails).toEqual([]);
  });

  test('web fonts load only for the active font theme, once; fonts:false disables; offline falls back', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const links = () => page.evaluate(() => [...document.querySelectorAll('link[id^="gloss-font-"]')].map((l) => l.id));
    expect(await links()).toEqual([]); // default theme needs none
    await page.selectOption('select[data-act=theme]', 'paper-and-ink');
    expect(await links()).toEqual(['gloss-font-paper-and-ink']);
    expect(await page.evaluate(() => (document.getElementById('gloss-font-paper-and-ink') as HTMLLinkElement).href)).toMatch(/^https:\/\/fonts\.googleapis\.com\/css2\?.*Cormorant\+Garamond/);
    await page.selectOption('select[data-act=theme]', 'atom-one-light');
    await page.selectOption('select[data-act=theme]', 'paper-and-ink');
    expect(await links()).toEqual(['gloss-font-paper-and-ink']); // not duplicated
    await page.selectOption('select[data-act=theme]', 'terminal-green');
    expect(await links()).toEqual(['gloss-font-paper-and-ink', 'gloss-font-terminal-green']);
  });

  test('config fonts:false loads no web fonts', async ({ page }) => {
    const { file } = scratchDemo();
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('"theme": "auto"', '"theme": "solarized-light", "fonts": false'));
    await open(page, file);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'solarized-light');
    expect(await page.locator('link[id^="gloss-font-"]').count()).toBe(0);
  });

  test('offline: font theme still renders with its system fallback stack', async ({ page, context }) => {
    const { file } = scratchDemo();
    await context.route(/^https?:/, (r) => r.abort());
    await open(page, file);
    await page.selectOption('select[data-act=theme]', 'paper-and-ink');
    await expect(page.locator('.gl-md h1').first()).toBeVisible();
    const fam = await page.locator('.gl-md h1').first().evaluate((e) => getComputedStyle(e).fontFamily);
    expect(fam).toMatch(/^"Cormorant Garamond", /);
    expect(fam).toContain('Georgia');
    expect(await page.evaluate(() => document.fonts.check('16px Georgia'))).toBe(true);
  });

  test('theme fonts apply to content only; toolbar and sidebar keep the UI font', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const ui = () => page.evaluate(() => getComputedStyle(document.querySelector('.gl-toolbar')).fontFamily);
    const before = await ui();
    await page.selectOption('select[data-act=theme]', 'terminal-green');
    expect(await ui()).toBe(before);
    expect(await page.locator('.gl-md p').first().evaluate((e) => getComputedStyle(e).fontFamily)).toContain('JetBrains Mono');
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.gl-figure-host').shadowRoot.querySelector('.gl-root')).backgroundColor)).toBe('rgb(245, 245, 245)');
  });

  test('pink-script level-2 headings are pink', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.selectOption('select[data-act=theme]', 'pink-script');
    await page.waitForTimeout(600);
    const [h2, accent] = await page.evaluate(() => [getComputedStyle(document.querySelector('.gl-md h2')).color, (() => { const e = document.createElement('i'); e.style.color = getComputedStyle(document.documentElement).getPropertyValue('--gl-accent'); document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; })()]);
    expect(h2).toBe(accent);
  });

  for (const id of ['paper-and-ink', 'terminal-green', 'terminal-green-light', 'dark-botanical', 'emerald-editorial', 'editorial-tri-tone', 'pink-script', '8-bit-orbit', 'github-dark', 'acario-light', 'solarized-light', 'sepia', 'nord', 'high-contrast']) {
    test(`comments still anchor correctly under ${id}`, async ({ page }) => {
      const { file } = scratchDemo();
      await open(page, file);
      await page.selectOption('select[data-act=theme]', id);
      // web fonts swap in after the stylesheet loads and shift glyph positions; measure only once they settle
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      await dragSelect(page, 'details', 'revision round');
      await page.click('.gl-pop button[data-act=add-comment]');
      await page.fill('.gl-pop textarea', 'check');
      await page.click('.gl-pop button[data-act=submit-comment]');
      const c = await page.evaluate(() => window.Gloss.comments.get().at(-1));
      expect(c.anchor.quote).toBe('revision round');
      await expect(page.locator('mark.gl-hl[data-cid]')).toHaveCount(2);
      await dragSelect(page, 'intro', 'reviewable'); // block starting with the drop-cap paragraph
      await expect(page.locator('.gl-pop button[data-act=add-comment]')).toBeVisible();
    });
  }
});
