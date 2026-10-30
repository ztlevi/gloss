import { test, expect } from '@playwright/test';
import { scratchDemo, open } from './helpers.ts';

test.describe('reading design', () => {
  test('paragraphs keep a readable measure; figures and tables keep the full column', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 800 });
    const { file } = scratchDemo();
    await open(page, file);
    const m = await page.evaluate(() => {
      const w = (el: any) => el.getBoundingClientRect().width;
      const md = document.querySelector('.gl-md');
      const p = md.querySelector('p');
      const fig = document.querySelector('figure');
      const ch = parseFloat(getComputedStyle(p).fontSize) * 0.5;           // rough: 1ch ~ half an em
      return { p: w(p), md: w(md), fig: w(fig), chars: w(p) / ch, balance: getComputedStyle(md.querySelector('h1') || md.querySelector('h2')).textWrap, pad: getComputedStyle(document.documentElement).scrollPaddingTop };
    });
    expect(m.p).toBeLessThan(m.md);                       // text is narrower than the column
    expect(m.chars).toBeLessThan(90);
    expect(m.fig).toBeGreaterThanOrEqual(m.p);            // figures are not squeezed to the text measure
    expect(m.balance).toBe('balance');
    expect(parseFloat(m.pad)).toBeGreaterThanOrEqual(56); // anchors/focus stay clear of the sticky toolbar
  });

  test('toolbar controls and the comment sidebar buttons are at least 24px (WCAG 2.5.8)', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 800 });
    const { file } = scratchDemo();
    await open(page, file);
    await page.click('button[data-act=comments]');
    const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.gl-toolbar button, .gl-toolbar select, .gl-sidebar button')]
      .filter((el) => el.offsetParent !== null)
      .map((el) => { const r = el.getBoundingClientRect(); return { t: (el.dataset.act || el.className || el.tagName), w: Math.round(r.width), h: Math.round(r.height) }; })
      .filter((s) => s.w < 24 || s.h < 24));
    expect(small).toEqual([]);
  });

  test('toolbar groups are separated and a pressed toggle is visibly distinct', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 800 });
    const { file } = scratchDemo();
    await open(page, file);
    expect(await page.locator('.gl-toolbar .gl-sep').count()).toBeGreaterThanOrEqual(2);
    const btn = page.locator('.gl-toolbar button[aria-pressed]').first();
    const bg = () => btn.evaluate((el) => getComputedStyle(el).backgroundColor);
    const before = await bg();
    await btn.click();
    await page.mouse.move(700, 400);
    await expect.poll(bg).not.toBe(before);
  });

  test('keyboard focus always shows an outline', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab');
      const o = await page.evaluate(() => { const el = document.activeElement; const c = getComputedStyle(el); return { tag: el.tagName, style: c.outlineStyle, shadow: c.boxShadow }; });
      expect(o.style !== 'none' || o.shadow !== 'none', JSON.stringify(o)).toBe(true);
    }
  });

  test('the left edge tab has a larger hit area than its visible width', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 700 });
    const { file } = scratchDemo();
    await open(page, file);
    const r = await page.evaluate(() => { const e = document.querySelector('.gl-toc-edge'); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y + b.height / 2, w: b.width }; });
    test.skip(!r, 'edge tab only exists when the contents rail is available');
    const hit = await page.evaluate(({ x, y, w }) => document.elementFromPoint(x + w + 8, y)?.className || '', r);
    expect(String(hit)).toContain('gl-toc-edge');
  });

  test('monospace themes use the whole column instead of a narrow measure', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 800 });
    const { file } = scratchDemo();
    await open(page, file);
    const widths = async (id: string) => {
      await page.selectOption('select[data-act=theme]', id);
      await page.waitForTimeout(700);
      return page.evaluate(() => [document.querySelector('.gl-md p').getBoundingClientRect().width, document.querySelector('.gl-md').getBoundingClientRect().width]);
    };
    const [p, col] = await widths('terminal-green-light');
    expect(p).toBeCloseTo(col, 0);
    const [q, col2] = await widths('atom-one-light');
    expect(q).toBeLessThan(col2);
  });
});
