import type { Page } from '@playwright/test';
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { scratchDemo, open, dragSelect } from './helpers.ts';

const LONG = 'aVeryLongUnbreakableTokenThatCannotWrapAnywhere0123456789';
const WIDE = `
<script type="text/markdown" id="wide">
## Device plugins

| Plugin | SIGHUP → re-register | \`kubelet.sock\` created → re-register | Socket | Notes | Source | Status |
|---|---|---|---|---|---|---|
| NVIDIA v0.16.1 | Yes (\`goto restart\`); **verified**, 6 ms, same PID | Yes; verified (T6') | \`nvidia-gpu.sock\` | \`Serve()\` removes any existing socket with that name, and then re-creates it before serving requests again | [cmd/main.go](https://example.com/a) | ok |
| AWS Neuron v2.3 | Yes; verified, 9 ms | Yes; verified (T7) | \`neuron.sock\` | Restarts the gRPC server and re-registers within a second of the signal | [plugin.go](https://example.com/b) | ok |
</script>

<script type="text/markdown" id="huge">
## Unbreakable table

| A | B | C | D |
|---|---|---|---|
| ${LONG} | ${LONG} | ${LONG} | ${LONG} |
</script>
`;
const docWithTables = () => {
  const { file } = scratchDemo();
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('</main>', WIDE + '</main>'));
  return file;
};
const box = (page: Page, sel: string) => page.locator(sel).first().boundingBox();
const columnWidth = (page: Page) => page.evaluate(() => { const c = document.getElementById('gloss'); const cs = getComputedStyle(c); return c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); });

test.describe('wide tables', () => {
  test.use({ viewport: { width: 1500, height: 800 } });

  // layout position of the rail's right edge (its slide-in animation would make a bounding box wrong for a moment)
  const rail = (page: Page) => page.locator('.gl-toc').evaluate((e: any) => e.offsetLeft + e.offsetWidth);

  test('a wide table uses all the room between the contents rail and the window edge', async ({ page }) => {
    await open(page, docWithTables());
    const col = await columnWidth(page);
    const wrap = page.locator('.gl-md[data-block=wide] .gl-table-scroll');
    const b = await wrap.boundingBox();
    const railRight = await rail(page);
    expect(b.width).toBeGreaterThan(col + 300);
    expect(b.x).toBeGreaterThanOrEqual(railRight + 14);                    // clear of the contents rail
    expect(b.x + b.width).toBeLessThanOrEqual(1500 - 15);                  // up to the window edge (16px gutter)
    expect(b.width).toBeGreaterThan(1500 - 16 - (railRight + 16) - 4);     // and it really uses that room, not a symmetric half of it
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); // no page-level scrollbar
    expect(await wrap.evaluate((e) => getComputedStyle(e).overflowX)).toBe('auto');
  });

  test('a table that fits symmetrically stays centred on the reading column', async ({ page }) => {
    await open(page, docWithTables());
    await page.evaluate(() => { const t = document.querySelector<HTMLElement>('.gl-md[data-block=details] table'); t.style.width = '880px'; });
    const wrap = page.locator('.gl-md[data-block=details] .gl-table-scroll');
    const column = await page.locator('#gloss').boundingBox();
    await expect.poll(async () => { const b = await wrap.boundingBox(); return Math.round(b.width) === 880 ? Math.round(Math.abs(b.x + b.width / 2 - (column.x + column.width / 2))) : 999; }).toBeLessThan(2);
  });

  test('a table wider than the symmetric room slides toward the free side instead of hiding behind the rail', async ({ page }) => {
    await open(page, docWithTables());
    await page.evaluate(() => { const t = document.querySelector<HTMLElement>('.gl-md[data-block=details] table'); t.style.width = '1150px'; });
    const wrap = page.locator('.gl-md[data-block=details] .gl-table-scroll');
    const railRight = await rail(page);
    await expect.poll(async () => { const b = await wrap.boundingBox(); return Math.round(b.width) === 1150 ? Math.round(b.x - railRight) : 999; }).toBe(16);   // pinned one gutter right of the rail
    const b = await wrap.boundingBox();
    expect(b.x + b.width).toBeLessThanOrEqual(1500 - 15);
  });

  test('the table is placed again when the rail is toggled, the window is resized or the sidebar opens', async ({ page }) => {
    await open(page, docWithTables());
    const wrap = page.locator('.gl-md[data-block=wide] .gl-table-scroll');
    const x = async () => Math.round((await wrap.boundingBox()).x);
    const w = async () => Math.round((await wrap.boundingBox()).width);
    const withRail = await w();
    await page.click('button[data-act=toc]');                               // hide the rail: the table may use the left side too
    await expect.poll(w).toBeGreaterThan(withRail + 150);
    expect(await x()).toBeLessThan(40);
    await page.click('button[data-act=toc]');
    await expect.poll(w).toBe(withRail);
    await page.setViewportSize({ width: 1000, height: 800 });              // narrower window: rail gone, table uses the whole width
    await expect.poll(async () => Math.round((await wrap.boundingBox()).x + (await wrap.boundingBox()).width)).toBeGreaterThan(960);
    await page.setViewportSize({ width: 1500, height: 800 });
    await expect.poll(w).toBe(withRail);
    await page.click('button[data-act=comments]');                          // the sidebar takes 360px from the right
    await expect.poll(async () => { const b = await wrap.boundingBox(); return Math.round(b.x + b.width); }).toBeLessThanOrEqual(1500 - 360);
  });

  test('a table with unbreakable content scrolls horizontally and every column is reachable', async ({ page }) => {
    await open(page, docWithTables());
    const wrap = page.locator('.gl-md[data-block=huge] .gl-table-scroll');
    await wrap.scrollIntoViewIfNeeded();
    const m = await wrap.evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
    expect(m.sw).toBeGreaterThan(m.cw);
    await wrap.evaluate((e) => { e.scrollLeft = e.scrollWidth; });
    expect(await wrap.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0);
    const last = await page.locator('.gl-md[data-block=huge] th').last().boundingBox();
    const w = await wrap.boundingBox();
    expect(last.x + last.width).toBeLessThanOrEqual(w.x + w.width + 1);
    expect(last.x).toBeGreaterThanOrEqual(w.x);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('small tables stay compact and left aligned; the scroll box is a labelled, focusable region', async ({ page }) => {
    await open(page, docWithTables());
    const t = await box(page, '.gl-md[data-block=details] table');
    const column = await page.locator('#gloss').boundingBox();
    expect(t.width).toBeLessThan(400);
    expect(t.x - column.x).toBeLessThan(40);
    const scroll = page.locator('.gl-md[data-block=details] .gl-table-scroll');
    await expect(scroll).toHaveAttribute('role', 'region');
    await expect(scroll).toHaveAttribute('tabindex', '0');
  });

  test('opening the comment sidebar keeps the table inside the free width', async ({ page }) => {
    await open(page, docWithTables());
    await page.click('button[data-act=comments]');
    await expect(page.locator('.gl-toc')).toBeHidden();
    const wrap = page.locator('.gl-md[data-block=wide] .gl-table-scroll');
    await expect.poll(async () => { const b = await wrap.boundingBox(); return Math.round(b.x + b.width); }).toBeLessThanOrEqual(1500 - 360);   // placed on the next frame
    expect((await wrap.boundingBox()).x).toBeGreaterThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('on a narrow screen the table stays within the column and scrolls', async ({ page }) => {
    await page.setViewportSize({ width: 700, height: 800 });
    await open(page, docWithTables());
    const wrap = page.locator('.gl-md[data-block=wide] .gl-table-scroll');
    const b = await wrap.boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(15);                                  // inside the window, one gutter from each edge
    expect(b.x + b.width).toBeLessThanOrEqual(700 - 15);
    expect(await wrap.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('markdown export is unaffected, and text inside a table cell can be commented', async ({ page }) => {
    await open(page, docWithTables());
    const { md } = await page.evaluate(() => window.Gloss.buildExport());
    expect(md).toContain('| Plugin | SIGHUP → re-register |');
    expect(md).not.toMatch(/gl-table|gl-col|colgroup/);
    await dragSelect(page, 'wide', 'verified (T7)');
    await page.click('.gl-pop button[data-act=add-comment]');
    await page.fill('.gl-pop textarea', 'what is T7?');
    await page.locator('.gl-pop textarea').press('Enter');
    expect((await page.evaluate(() => window.Gloss.comments.get().at(-1))).anchor).toMatchObject({ block: 'wide', quote: 'verified (T7)' });
  });
});

test.describe('contents rail and tables', () => {
  test.use({ viewport: { width: 1000, height: 800 } });
  test('a floating contents panel does not push the table around (it takes no room beside the text)', async ({ page }) => {
    await open(page, docWithTables());
    const wrap = page.locator('.gl-md[data-block=wide] .gl-table-scroll');
    await wrap.scrollIntoViewIfNeeded();
    const before = await wrap.boundingBox();
    await page.click('button[data-act=toc]');
    await expect(page.locator('body')).toHaveClass(/gl-toc-overlay/);
    await page.waitForTimeout(300);
    const after = await wrap.boundingBox();
    expect(Math.round(after.x)).toBe(Math.round(before.x));
    expect(Math.round(after.width)).toBe(Math.round(before.width));
  });
});

test.describe('resizable columns', () => {
  test.use({ viewport: { width: 1500, height: 800 } });
  const handle = (page: Page, i: number, block = 'wide') => page.locator(`.gl-md[data-block=${block}] th`).nth(i).locator('.gl-col-resize');
  const width = (page: Page, i: number, block = 'wide') => page.locator(`.gl-md[data-block=${block}] th`).nth(i).evaluate((e: any) => e.getBoundingClientRect().width);
  // the handle must be on screen (not below the fold) and the block's reveal animation finished before we aim at it
  async function ready(page: Page, i: number, block: any) {
    await handle(page, i, block).scrollIntoViewIfNeeded();
    await page.waitForFunction((b: any) => { const w = document.querySelector(`.gl-md[data-block=${b}] .gl-table-wrap`); return !w.classList.contains('gl-reveal') || (w.classList.contains('gl-in') && w.getAnimations().length === 0); }, block);
  }
  async function drag(page: Page, i: number, dx: any, block = 'wide') {
    await ready(page, i, block);
    const h = await handle(page, i, block).boundingBox();
    const x = h.x + h.width / 2, y = h.y + h.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx / 2, y, { steps: 5 });
    await page.mouse.move(x + dx, y, { steps: 5 });
    await page.mouse.up();
    return { x, y };
  }

  test('every header cell has a handle; text, export and anchors are unaffected', async ({ page }) => {
    await open(page, docWithTables());
    await expect(page.locator('.gl-md[data-block=wide] th .gl-col-resize')).toHaveCount(7);
    await expect(page.locator('.gl-md[data-block=wide] th').first()).toHaveText('Plugin'); // handles add no text
    await expect(handle(page, 0)).toHaveAttribute('role', 'separator');
    await expect(handle(page, 1)).toHaveAttribute('aria-label', /Resize column: SIGHUP/);
  });

  test('dragging a handle resizes that column and the handle stays under the pointer', async ({ page }) => {
    await open(page, docWithTables());
    const before = await width(page, 1);
    const others = await Promise.all([0, 2, 3].map((i) => width(page, i)));
    const { x } = await drag(page, 1, 120);
    const after = await width(page, 1);
    expect(after).toBeGreaterThan(before + 90);
    const h = await handle(page, 1).boundingBox();
    expect(Math.abs(h.x + h.width / 2 - (x + 120))).toBeLessThan(4);             // handle followed the pointer
    // the other columns kept their widths
    expect(Math.abs((await width(page, 0)) - others[0])).toBeLessThan(2);
    expect(Math.abs((await width(page, 2)) - others[1])).toBeLessThan(2);
    await expect(page.locator('.gl-md[data-block=wide] table')).toHaveClass(/gl-table-fixed/);
    expect(await page.evaluate(() => window.Gloss.isDirty())).toBe(false);       // a view preference, not a document edit
  });

  test('columns cannot shrink below the minimum; growing past the page width makes the table scroll', async ({ page }) => {
    await open(page, docWithTables());
    await drag(page, 3, -600);
    expect(await width(page, 3)).toBeGreaterThanOrEqual(47);
    expect(await width(page, 3)).toBeLessThan(60);
    const scroll = page.locator('.gl-md[data-block=wide] .gl-table-scroll');
    await drag(page, 4, 700);
    expect(await scroll.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('the rightmost column: moving the cursor right never shrinks it, and holding at the edge keeps widening it', async ({ page }) => {
    await open(page, docWithTables());
    const last = 6;                                                          // the "Status" column of the 7-column table
    await ready(page, last, 'wide');
    const scroll = page.locator('.gl-md[data-block=wide] .gl-table-scroll');
    await scroll.evaluate((e) => { e.scrollLeft = e.scrollWidth; });         // bring the last column's right edge into view
    const h = await handle(page, last).boundingBox();
    const y = h.y + h.height / 2;
    const w0 = await width(page, last);
    await page.mouse.move(h.x + h.width / 2, y);
    await page.mouse.down();
    const seen = [];
    for (let dx = 1; dx <= 10; dx += 1) {                                    // creep toward the window edge, sampling the width each step
      await page.mouse.move(h.x + h.width / 2 + dx, y);
      seen.push(await width(page, last));
    }
    expect(Math.min(...seen), `widths while moving right: ${seen.map(Math.round)}`).toBeGreaterThanOrEqual(w0 - 1);   // never shrinks
    await page.waitForTimeout(700);                                          // holding the cursor at the edge auto-scrolls and keeps widening
    const held = await width(page, last);
    expect(held, 'widened while held at the edge').toBeGreaterThan(w0 + 120);
    const t = await scroll.evaluate((e) => ({ atEnd: Math.abs(e.scrollLeft + e.clientWidth - e.scrollWidth) < 3 }));
    expect(t.atEnd).toBe(true);                                              // the handle stays in view while it grows
    await page.mouse.up();
    expect(Math.abs((await width(page, last)) - held)).toBeLessThan(2);     // releasing keeps what you got
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('pulling the cursor back left after widening shrinks the column again (the handle follows the pointer)', async ({ page }) => {
    await open(page, docWithTables());
    await ready(page, 6, 'wide');
    const scroll = page.locator('.gl-md[data-block=wide] .gl-table-scroll');
    await scroll.evaluate((e) => { e.scrollLeft = e.scrollWidth; });
    const h = await handle(page, 6).boundingBox();
    const x = h.x + h.width / 2, y = h.y + h.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 10, y);
    await page.waitForTimeout(600);
    const wide = await width(page, 6);
    await page.mouse.move(x - 150, y, { steps: 8 });
    const back = await width(page, 6);
    await page.mouse.up();
    expect(back).toBeLessThan(wide - 100);
    expect(back).toBeGreaterThanOrEqual(48);
  });

  test('a column in a table narrower than its box can be widened by dragging within the box', async ({ page }) => {
    await open(page, docWithTables());
    await ready(page, 1, 'details');
    const before = await width(page, 1, 'details');
    await drag(page, 1, 90, 'details');
    expect(Math.abs((await width(page, 1, 'details')) - (before + 90))).toBeLessThan(4);
  });

  test('widths are remembered across reloads; double-click resets them', async ({ page }) => {
    const file = docWithTables();
    await open(page, file);
    const orig = await width(page, 1);
    await drag(page, 1, 150);
    const resized = await width(page, 1);
    expect(resized).toBeGreaterThan(orig + 100); // it really changed, so the checks below are meaningful
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    expect(Math.abs((await width(page, 1)) - resized)).toBeLessThan(2);
    await ready(page, 1, 'wide');
    await handle(page, 1).dblclick();
    expect(Math.abs((await width(page, 1)) - orig)).toBeLessThan(2); // back to the automatic width
    await expect(page.locator('.gl-md[data-block=wide] table')).not.toHaveClass(/gl-table-fixed/);
    await expect(page.locator('.gl-md[data-block=wide] colgroup')).toHaveCount(0);
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    await expect(page.locator('.gl-md[data-block=wide] table')).not.toHaveClass(/gl-table-fixed/);
  });

  test('keyboard: arrows resize, Shift+arrow resizes faster, Home resets', async ({ page }) => {
    await open(page, docWithTables());
    const h = handle(page, 2);
    await h.scrollIntoViewIfNeeded();
    await h.focus();
    const w0 = await width(page, 2);
    await h.press('ArrowRight');
    expect(Math.abs((await width(page, 2)) - (w0 + 16))).toBeLessThan(2);
    await h.press('Shift+ArrowRight');
    expect(Math.abs((await width(page, 2)) - (w0 + 16 + 64))).toBeLessThan(2);
    await h.press('ArrowLeft');
    expect(Math.abs((await width(page, 2)) - (w0 + 64))).toBeLessThan(2);
    await h.press('Home');
    await expect(page.locator('.gl-md[data-block=wide] table')).not.toHaveClass(/gl-table-fixed/);
  });

  test('resizing does not disturb comment highlights inside the table', async ({ page }) => {
    await open(page, docWithTables());
    await dragSelect(page, 'wide', 'verified (T7)');
    await page.click('.gl-pop button[data-act=add-comment]');
    await page.fill('.gl-pop textarea', 'x');
    await page.locator('.gl-pop textarea').press('Enter');
    await expect(page.locator('.gl-md[data-block=wide] mark.gl-hl')).toHaveText('verified (T7)');
    await drag(page, 2, 80);
    await expect(page.locator('.gl-md[data-block=wide] mark.gl-hl')).toHaveText('verified (T7)');
    await expect(page.locator('.gl-md[data-block=wide] mark.gl-hl')).toBeVisible();
  });

  test('no text selection or comment popover appears after a drag, and other tables are independent', async ({ page }) => {
    await open(page, docWithTables());
    await drag(page, 1, 100);
    expect(await page.evaluate(() => getSelection().toString())).toBe('');
    await expect(page.locator('.gl-pop')).toBeHidden();
    const hugeBefore = await width(page, 0, 'huge');
    await drag(page, 1, 90);
    expect(Math.abs((await width(page, 0, 'huge')) - hugeBefore)).toBeLessThan(2);
    await expect(page.locator('.gl-md[data-block=huge] table')).not.toHaveClass(/gl-table-fixed/);
  });
});
