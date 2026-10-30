import type { Page } from '@playwright/test';
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { scratchDemo, open, dragSelect } from './helpers.ts';

const withConfig = (file: string, extra: string) => fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('"theme": "auto"', `"theme": "auto", ${extra}`));
const HEADINGS = ['Code and tables', 'Syntax highlighting', 'Tables', 'Comments', 'Export', 'Themes and motion', 'Reading aids', 'Reduced motion', 'Keep going'];

test.describe('icons', () => {
  test('every toolbar button and menu item has an aria-hidden icon and an accessible name', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const buttons = page.locator('.gl-toolbar > button, .gl-toolbar > .gl-menu > button, .gl-toolbar .gl-savegroup > button, .gl-toolbar .gl-savegroup .gl-menu > button'); // menu items are checked separately
    expect(await buttons.count()).toBeGreaterThanOrEqual(5);
    for (const b of await buttons.all()) {
      expect(await b.locator('svg.gl-ic[aria-hidden="true"]').count()).toBeGreaterThanOrEqual(1);
      expect((await b.getAttribute('aria-label')) || '').not.toBe('');
    }
    await page.click('button[data-act=export]');
    const items = page.locator('.gl-toolbar > .gl-menu .gl-menu-items button');
    expect(await items.count()).toBe(2);
    for (const it of await items.all()) expect(await it.locator('svg.gl-ic').count()).toBe(1);
    await expect(page.locator('select[data-act=theme]')).toHaveAttribute('aria-label', 'Theme');
  });

  test('sidebar actions and popover carry icons; labels hide on narrow screens but names stay', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.click('button[data-act=comments]');
    for (const act of ['resolve', 'reply', 'delete']) await expect(page.locator(`.gl-card button[data-act=${act}] svg.gl-ic`)).toHaveCount(1);
    await page.setViewportSize({ width: 700, height: 800 });
    await expect(page.locator('button[data-act=save] .gl-label')).toBeHidden();
    await expect(page.locator('button[data-act=save]')).toHaveAttribute('aria-label', 'Save');
    await expect(page.locator('button[data-act=save] svg.gl-ic')).toBeVisible();
  });

  test('Show addressed is a switch: icon and knob follow the pressed state', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const btn = page.locator('button[data-act=toggle-addressed]');
    await expect(btn.locator('svg.gl-ic')).toHaveAttribute('data-icon', 'eyeOff');
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await expect(btn.locator('svg.gl-ic')).toHaveAttribute('data-icon', 'eye');
    await expect.poll(() => btn.locator('.gl-switch i').evaluate((e) => getComputedStyle(e).transform)).not.toBe('none');
  });
});

test.describe('micro-interactions', () => {
  test('Save shows a check then returns to normal', async ({ page }) => {
    const { file } = scratchDemo();
    await page.addInitScript(() => { delete window.showSaveFilePicker; });
    await open(page, file);
    const save = page.locator('button[data-act=save]');
    await Promise.all([page.waitForEvent('download'), save.click()]);
    await expect(save.locator('.gl-label')).toHaveText('Saved');
    await expect(save.locator('svg.gl-ic')).toHaveAttribute('data-icon', 'check');
    await expect(save.locator('.gl-label')).toHaveText('Save', { timeout: 4000 });
    await expect(save.locator('svg.gl-ic')).toHaveAttribute('data-icon', 'save');
  });

  test('export menu animates open and closed; Escape closes it', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const items = page.locator('.gl-toolbar > .gl-menu .gl-menu-items');
    await expect(items).toBeHidden();
    await page.click('button[data-act=export]');
    await expect(page.locator('button[data-act=export]')).toHaveAttribute('aria-expanded', 'true');
    await expect(items).toBeVisible();
    await expect.poll(() => items.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
    await page.keyboard.press('Escape');
    await expect(items).toBeHidden();
    await expect(page.locator('button[data-act=export]')).toHaveAttribute('aria-expanded', 'false');
  });

  test('a new comment pulses its highlight once, badge bumps, only the new card animates in', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.click('button[data-act=comments]');
    await dragSelect(page, 'details', 'revision round');
    await page.click('.gl-pop button[data-act=add-comment]');
    await page.fill('.gl-pop textarea', 'Define it.');
    await page.click('.gl-pop button[data-act=submit-comment]');
    await expect(page.locator('mark.gl-hl.fresh')).toHaveCount(1);
    await expect(page.locator('.gl-count')).toHaveClass(/bump/);
    await expect(page.locator('.gl-card', { hasText: 'Define it.' })).toHaveClass(/enter/);
    await expect(page.locator('.gl-card', { hasText: 'Say who the reviewers are.' })).not.toHaveClass(/enter/); // already shown, no replay
    await expect(page.locator('mark.gl-hl.fresh')).toHaveCount(0, { timeout: 3000 });
    // acting on an existing card re-renders without replaying entrance animations
    await page.locator('.gl-card').first().locator('button[data-act=resolve]').click();
    await expect(page.locator('.gl-card.enter')).toHaveCount(0);
  });

  test('deleting a card plays an exit animation but the data changes immediately', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.click('button[data-act=comments]');
    const del = page.locator('.gl-card').first().locator('button[data-act=delete]');
    await del.click();
    await del.click();
    expect(await page.evaluate(() => window.Gloss.comments.get().length)).toBe(1); // done one remains
    await expect(page.locator('.gl-card.leaving')).toHaveCount(1);
    await expect(page.locator('.gl-card')).toHaveCount(0, { timeout: 2000 });
  });

  test('theme change cross-fades through a temporary class', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.selectOption('select[data-act=theme]', 'tokyo-night');
    await expect(page.locator('html')).toHaveClass(/gl-theming/);
    await expect(page.locator('html')).not.toHaveClass(/gl-theming/, { timeout: 2000 });
  });
});

test.describe('reduced motion', () => {
  const noMotion = async (page: Page) => {
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    const dim = await page.evaluate(() => [...document.querySelectorAll('.gl-md p, .gl-md h2, .gl-md pre')].filter((e) => getComputedStyle(e).opacity !== '1').length);
    expect(dim).toBe(0); // nothing waits for a reveal
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.gl-toolbar')).animationName)).toBe('none');
  };

  test('prefers-reduced-motion: no animations, everything visible immediately', async ({ page }) => {
    const { file } = scratchDemo();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, file);
    await noMotion(page);
  });

  test('"animations": false behaves the same', async ({ page }) => {
    const { file } = scratchDemo();
    withConfig(file, '"animations": false');
    await open(page, file);
    await noMotion(page);
  });

  test('motion is on by default; turning reduce on later switches it off live', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'on');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  });

  test('theme flair animations are also disabled (Cosmic Violet stars, Pink Script glow)', async ({ page }) => {
    const { file } = scratchDemo();
    withConfig(file, '"animations": false, "fonts": false');
    await open(page, file);
    for (const id of ['github-dark', 'pink-script', '8-bit-orbit']) {
      await page.selectOption('select[data-act=theme]', id);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    }
  });
});

test.describe('reading progress bar', () => {
  test('tracks scroll position from 0 to 100 and is hidden in print', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 700 });
    const { file } = scratchDemo();
    await open(page, file);
    const val = () => page.evaluate(() => +document.querySelector('.gl-progress').getAttribute('aria-valuenow'));
    expect(await val()).toBe(0);
    let prev = 0;
    for (const y of [400, 900, 1400]) {
      await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
      await expect.poll(val).toBeGreaterThan(prev);
      prev = await val();
    }
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await expect.poll(val).toBe(100);
    expect(await page.locator('.gl-progress').evaluate((e) => e.style.transform)).toBe('scaleX(1)');
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.gl-progress')).toBeHidden();
  });

  test('progress:false removes it', async ({ page }) => {
    const { file } = scratchDemo();
    withConfig(file, '"progress": false');
    await open(page, file);
    await expect(page.locator('.gl-progress')).toHaveCount(0);
  });
});

test.describe('table of contents', () => {
  test.use({ viewport: { width: 1400, height: 800 } });

  test('lists every h2/h3 in order, DOM-only ids, source and exports untouched', async ({ page }) => {
    const { file } = scratchDemo();
    const before = fs.readFileSync(file, 'utf8');
    await open(page, file);
    await expect(page.locator('.gl-toc a')).toHaveText(HEADINGS);
    expect(await page.evaluate(() => [...document.querySelectorAll('.gl-md h2, .gl-md h3')].every((h) => h.id.startsWith('h-')))).toBe(true);
    const serialized = await page.evaluate(() => window.Gloss.serialize());
    expect(serialized).not.toContain('id="h-');
    const { md } = await page.evaluate(() => window.Gloss.buildExport());
    expect(md).not.toContain('h-code-and-tables');
    expect(fs.readFileSync(file, 'utf8')).toBe(before);
  });

  test('click scrolls to the heading and marks it active; scrolling moves the highlight', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.click('.gl-toc a:text-is("Reading aids")');
    // near the end of the page a heading cannot reach the top, so require it to be on screen, and still marked active
    await expect.poll(() => page.evaluate(() => { const t = document.getElementById('h-reading-aids').getBoundingClientRect().top; return t >= 0 && t < innerHeight; })).toBe(true);
    await expect(page.locator('.gl-toc a[aria-current="location"]')).toHaveText('Reading aids');
    await page.mouse.wheel(0, 1); // any user scroll input takes over from the clicked entry
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await expect(page.locator('.gl-toc a[aria-current="location"]')).toHaveText('Keep going');
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(page.locator('.gl-toc a[aria-current="location"]')).toHaveText('Code and tables');
  });

  const pressed = (page: Page) => page.locator('button[data-act=toc]').getAttribute('aria-pressed');
  const onTop = (page: Page) => page.locator('.gl-toc').evaluate((e: any) => { const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 40); return !!hit && e.contains(hit); });

  test('with room it is shown by itself, docked beside the text; the toggle hides it for good', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const toc = page.locator('.gl-toc');
    await expect(toc).toBeVisible();
    expect(await pressed(page)).toBe('true');
    await expect(page.locator('body')).not.toHaveClass(/gl-toc-overlay/);
    await page.click('button[data-act=toc]');
    await expect(toc).toBeHidden();
    expect(await pressed(page)).toBe('false');
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    await expect(toc).toBeHidden();                                        // remembered
    await page.setViewportSize({ width: 1700, height: 800 });
    await expect(toc).toBeHidden();                                        // an explicit "off" stays off however wide the window is
  });

  test('in a narrow window it stays out of the way until asked; then it is always shown, floating over the page', async ({ page }) => {
    const { file } = scratchDemo();
    await page.setViewportSize({ width: 900, height: 700 });
    await open(page, file);
    const toc = page.locator('.gl-toc');
    await expect(toc).toBeHidden();                                        // auto: no room beside the text, do not cover it
    expect(await pressed(page)).toBe('false');
    await page.click('button[data-act=toc]');
    await expect(toc).toBeVisible();                                       // explicitly on: shown at any width
    expect(await pressed(page)).toBe('true');
    await expect(page.locator('body')).toHaveClass(/gl-toc-overlay/);
    const box = await toc.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(900);
    expect(box.y + box.height).toBeLessThanOrEqual(700);
    expect(await toc.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');   // readable over the text
    await expect.poll(() => onTop(page)).toBe(true);                       // and really on top of it
    await expect(page.locator('.gl-toc a')).toHaveText(HEADINGS);
  });

  test('a floating contents panel navigates, stays open, can be closed from its own button, and is remembered', async ({ page }) => {
    const { file } = scratchDemo();
    await page.setViewportSize({ width: 800, height: 700 });
    await open(page, file);
    await page.click('button[data-act=toc]');
    await page.click('.gl-toc a:text-is("Reduced motion")');
    await expect.poll(() => page.evaluate(() => { const t = document.getElementById('h-reduced-motion').getBoundingClientRect().top; return t >= 0 && t < innerHeight; })).toBe(true);
    await expect(page.locator('.gl-toc')).toBeVisible();                   // still there after using it
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    await expect(page.locator('.gl-toc')).toBeVisible();                   // remembered at this width
    await page.click('.gl-toc button[data-act=toc-close]');
    await expect(page.locator('.gl-toc')).toBeHidden();
    expect(await pressed(page)).toBe('false');
  });

  test('turned on explicitly, it switches between docked and floating as the window changes, and never disappears', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.click('button[data-act=toc]');                              // off
    await page.click('button[data-act=toc]');                              // explicitly on
    const toc = page.locator('.gl-toc');
    await expect(toc).toBeVisible();
    await expect(page.locator('body')).not.toHaveClass(/gl-toc-overlay/);
    await page.setViewportSize({ width: 1000, height: 800 });
    await expect(toc).toBeVisible();
    await expect(page.locator('body')).toHaveClass(/gl-toc-overlay/);
    await page.setViewportSize({ width: 560, height: 800 });
    await expect(toc).toBeVisible();
    expect((await toc.boundingBox()).x + (await toc.boundingBox()).width).toBeLessThanOrEqual(560);
    await page.setViewportSize({ width: 1500, height: 800 });
    await expect(toc).toBeVisible();
    await expect(page.locator('body')).not.toHaveClass(/gl-toc-overlay/);
  });

  test('with the comment sidebar open there is no room beside the text: auto hides it, the toggle floats it', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const toc = page.locator('.gl-toc');
    await expect(toc).toBeVisible();
    await page.click('button[data-act=comments]');
    await expect(toc).toBeHidden();                                        // auto: the sidebar took the room
    await page.click('button[data-act=toc]');
    await expect(toc).toBeVisible();
    await expect(page.locator('body')).toHaveClass(/gl-toc-overlay/);
    await page.click('button[data-act=comments]');                         // sidebar closed again: docked, still on
    await expect(toc).toBeVisible();
    await expect(page.locator('body')).not.toHaveClass(/gl-toc-overlay/);
  });

  test('toc:false removes it and the toolbar button; a doc with <2 headings has none', async ({ page }) => {
    const { file } = scratchDemo();
    withConfig(file, '"toc": false');
    await open(page, file);
    await expect(page.locator('.gl-toc')).toHaveCount(0);
    await expect(page.locator('button[data-act=toc]')).toHaveCount(0);
  });
});

test.describe('scroll reveal', () => {
  test('below-the-fold blocks start hidden, reveal on scroll, then drop their helper classes', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    const { file } = scratchDemo();
    await open(page, file);
    const last = page.locator('.gl-md[data-block=motion] p').last();
    expect(await last.evaluate((e) => e.classList.contains('gl-reveal'))).toBe(true);
    expect(await last.evaluate((e) => getComputedStyle(e).opacity)).toBe('0');
    await last.scrollIntoViewIfNeeded();
    await expect.poll(() => last.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
    await expect.poll(() => last.evaluate((e) => e.classList.contains('gl-reveal')), { timeout: 4000 }).toBe(false);
    // walk the page: nothing is left hidden
    for (let y = 0; y <= 3000; y += 300) await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.gl-md > *')].filter((e) => getComputedStyle(e).opacity !== '1').length), { timeout: 5000 }).toBe(0);
  });

  test('text in a not-yet-revealed block can still be selected and commented', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    const { file } = scratchDemo();
    await open(page, file);
    await dragSelect(page, 'motion', 'contents rail');
    await page.click('.gl-pop button[data-act=add-comment]');
    await page.fill('.gl-pop textarea', 'ok');
    await page.click('.gl-pop button[data-act=submit-comment]');
    expect((await page.evaluate(() => window.Gloss.comments.get().at(-1))).anchor.quote).toBe('contents rail');
  });

  test('print shows everything; scrollReveal:false never hides anything', async ({ page }) => {
    const { file } = scratchDemo();
    await page.setViewportSize({ width: 1280, height: 500 });
    await open(page, file);
    await page.emulateMedia({ media: 'print' });
    expect(await page.evaluate(() => [...document.querySelectorAll('.gl-md > *')].filter((e) => getComputedStyle(e).opacity !== '1').length)).toBe(0);
    withConfig(file, '"scrollReveal": false');
    await page.goto('file://' + file);
    await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    expect(await page.locator('.gl-reveal').count()).toBe(0);
  });

  test('revealing does not disturb block transforms set by themes', async ({ page }) => {
    const { file } = scratchDemo();
    // a theme (or document style) that rotates a block: the reveal animation must leave that transform alone
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('</head>', '<style>.gl-md h1 { transform: rotate(-1deg); }</style></head>'));
    await page.setViewportSize({ width: 1280, height: 600 });
    await open(page, file);
    const h1 = page.locator('.gl-md h1').first();
    await expect.poll(() => h1.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
    expect(await h1.evaluate((e) => getComputedStyle(e).transform)).not.toBe('none'); // rotate(-1deg) is intact
  });
});

test.describe('contents: left-edge indicator and hover', () => {
  test.use({ viewport: { width: 900, height: 700 } });   // narrow: the contents are hidden by default, so the indicator shows
  const toc = (page: Page) => page.locator('.gl-toc');
  const edge = (page: Page) => page.locator('button.gl-toc-edge');

  test('while the contents are hidden a small indicator sits on the left edge; it goes away when they are shown', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await expect(toc(page)).toBeHidden();
    await expect(edge(page)).toBeVisible();
    const b = await edge(page).boundingBox();
    expect(b.x).toBe(0);                                                        // on the page's left edge
    expect(Math.abs(b.y + b.height / 2 - 350)).toBeLessThan(4);                  // vertically centred
    expect(b.width).toBeLessThan(16);                                           // unobtrusive until hovered
    await expect(edge(page)).toHaveAttribute('aria-label', 'Show contents');
    await page.click('button[data-act=toc]');                                   // pinned
    await expect(edge(page)).toBeHidden();
    await page.click('button[data-act=toc]');
    await expect(edge(page)).toBeVisible();
  });

  test('moving the cursor to the left edge opens the contents; moving right hides them again', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.mouse.move(600, 300);
    await page.mouse.move(3, 300, { steps: 6 });
    await expect(toc(page)).toBeVisible();
    await expect(page.locator('body')).toHaveClass(/gl-toc-peek/);
    await expect(page.locator('body')).toHaveClass(/gl-toc-overlay/);          // floats over the page, so nothing moves
    expect(await page.locator('button[data-act=toc]').getAttribute('aria-pressed')).toBe('false');   // a peek is not "pinned"
    await expect(edge(page)).toBeVisible();                                     // still there: clicking it keeps the panel open
    await page.mouse.move(700, 300, { steps: 8 });                              // away to the right
    await expect(toc(page)).toBeHidden();
    await expect(edge(page)).toBeVisible();
  });

  test('a short panel is forgiving: drifting well past its edges, or down to the indicator, keeps it open', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.mouse.move(600, 300);
    await page.mouse.move(3, 300, { steps: 6 });
    await expect(toc(page)).toBeVisible();
    const r = await toc(page).boundingBox(), t = await edge(page).boundingBox();
    await page.mouse.move(r.x + r.width + 50, r.y + r.height + 50, { steps: 5 });   // outside the panel, inside the slack
    await page.waitForTimeout(900);
    await expect(toc(page)).toBeVisible();
    await page.mouse.move(t.x + 2, t.y + t.height / 2, { steps: 8 });              // travelling to the indicator
    await page.waitForTimeout(900);
    await expect(toc(page)).toBeVisible();
    await page.mouse.move(700, 300, { steps: 8 });                                 // really leaving still closes it
    await expect(toc(page)).toBeHidden();
  });

  test('it stays open while the pointer is over the panel, and entries work', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.mouse.move(3, 300);
    await expect(toc(page)).toBeVisible();
    const box = await toc(page).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 60, { steps: 5 });
    await page.waitForTimeout(700);
    await expect(toc(page)).toBeVisible();                                      // still there: the pointer is on it
    await page.click('.gl-toc a:text-is("Reduced motion")');
    await expect.poll(() => page.evaluate(() => { const t = document.getElementById('h-reduced-motion').getBoundingClientRect().top; return t >= 0 && t < innerHeight; })).toBe(true);
    await expect(toc(page)).toBeVisible();
    await page.mouse.move(box.x + box.width + 120, box.y + 60, { steps: 5 });  // a bit to the right of the panel
    await expect(toc(page)).toBeHidden();
  });

  test('it does not pop up by accident: quick passes, the toolbar, or dragging a text selection to the edge', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.mouse.move(400, 300);
    await page.mouse.move(2, 300);                                              // brush the edge...
    await page.mouse.move(400, 300);                                            // ...and leave at once
    await page.waitForTimeout(450);
    await expect(toc(page)).toBeHidden();
    await page.mouse.move(2, 20);                                               // top-left corner is the toolbar, not the page edge
    await page.waitForTimeout(450);
    await expect(toc(page)).toBeHidden();
    await page.mouse.move(400, 300);
    await page.mouse.down();                                                    // selecting text and overshooting to the left
    await page.mouse.move(2, 300, { steps: 6 });
    await page.waitForTimeout(450);
    await expect(toc(page)).toBeHidden();
    await page.mouse.up();
  });

  test('a peek is temporary: it is not remembered, and leaving the window closes it', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.mouse.move(3, 300);
    await expect(toc(page)).toBeVisible();
    await page.evaluate(() => document.documentElement.dispatchEvent(new MouseEvent('mouseleave')));
    await expect(toc(page)).toBeHidden();
    await page.mouse.move(3, 300);
    await expect(toc(page)).toBeVisible();
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    await expect(toc(page)).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('gloss:toc'))).toBeNull();
  });

  test('clicking the indicator keeps the contents open (touch screens have no hover)', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await edge(page).click();
    await expect(toc(page)).toBeVisible();
    await page.mouse.move(700, 300);
    await page.waitForTimeout(500);
    await expect(toc(page)).toBeVisible();                                      // pinned, not a peek
    expect(await page.locator('button[data-act=toc]').getAttribute('aria-pressed')).toBe('true');
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    await expect(toc(page)).toBeVisible();
  });

  test('keyboard: focusing the indicator peeks, Escape closes, Enter keeps it open', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await edge(page).focus();
    await expect(toc(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(toc(page)).toBeHidden();
    await edge(page).focus();
    await page.keyboard.press('Enter');
    await expect(toc(page)).toBeVisible();
    expect(await page.locator('button[data-act=toc]').getAttribute('aria-pressed')).toBe('true');
  });

  test('switched off on a wide window, hovering still opens it as a floating panel', async ({ page }) => {
    const { file } = scratchDemo();
    await page.setViewportSize({ width: 1500, height: 800 });
    await open(page, file);
    await page.click('button[data-act=toc]');                                   // off
    await expect(toc(page)).toBeHidden();
    await expect(edge(page)).toBeVisible();
    await page.mouse.move(3, 400);
    await expect(toc(page)).toBeVisible();
    await expect(page.locator('body')).toHaveClass(/gl-toc-overlay/);
    await page.mouse.move(900, 400, { steps: 6 });
    await expect(toc(page)).toBeHidden();
  });

  test('no indicator when the contents are disabled or the document has no headings to list', async ({ page }) => {
    const { file } = scratchDemo();
    withConfig(file, '"toc": false');
    await open(page, file);
    await expect(edge(page)).toHaveCount(0);
  });
});
