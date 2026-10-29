#!/usr/bin/env node
// Regenerates the README screenshots (docs/screenshots/) and one screenshot per theme (themes/<id>.png)
// from examples/demo.html. Needs network: theme fonts come from Google Fonts, and the script aborts rather than
// capture fallback fonts. Usage: npm run build && npm run screenshots
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, type Browser, type Page, type Request } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const demo = pathToFileURL(path.join(ROOT, 'examples/demo.html')).href;
const shots = path.join(ROOT, 'docs/screenshots');
const themesDir = path.join(ROOT, 'themes');
fs.mkdirSync(shots, { recursive: true });
fs.mkdirSync(themesDir, { recursive: true });

let browser: Browser;
try { browser = await chromium.launch({ channel: 'chrome' }); } catch { browser = await chromium.launch(); }
const failedFonts: string[] = [];

async function fresh(viewport: { width: number; height: number }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, colorScheme: 'light' });
  const page = await ctx.newPage();
  page.on('requestfailed', (r: Request) => { if (/fonts\.(googleapis|gstatic)\.com/.test(r.url())) failedFonts.push(r.url()); });
  await page.goto(demo);
  await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
  return { ctx, page };
}
// theme switch + wait for its web font, the scroll-reveal fade and the theme cross-fade
async function useTheme(page: Page, id: string) {
  await page.selectOption('select[data-act=theme]', id);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1300);
}

const VIEW = { width: 1360, height: 800 };

// 1) one screenshot per theme
{
  const { ctx, page } = await fresh(VIEW);
  const ids = await page.evaluate(() => window.Gloss!.themes);
  for (const id of ids) {
    await useTheme(page, id);
    await page.screenshot({ path: path.join(themesDir, `${id}.jpg`), type: 'jpeg', quality: 90 });
    console.log('theme', id);
  }
  await ctx.close();
}

// 2) README feature shots
{
  const { ctx, page } = await fresh(VIEW);
  await useTheme(page, 'tokyo-night');
  await page.click('button[data-act=toggle-addressed]');
  await page.click('button[data-act=comments]');
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(shots, 'comments.png') });

  await page.click('button[data-act=comments]'); // close the sidebar again
  await page.click('button[data-act=toggle-addressed]');
  await useTheme(page, 'paper-and-ink');
  const box = await page.evaluate(() => {
    const p = document.querySelector('.gl-md[data-block=intro] p');
    const w = document.createTreeWalker(p!, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode as Text, i = n.data.indexOf('single HTML file');
      if (i < 0) continue;
      const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 'single HTML file'.length);
      const b = r.getBoundingClientRect();
      return { x1: b.left, x2: b.right, y: b.top + b.height / 2 };
    }
  });
  if (!box) throw new Error('text to select not found');
  await page.mouse.move(box.x1, box.y); await page.mouse.down(); await page.mouse.move(box.x2, box.y, { steps: 6 }); await page.mouse.up();
  await page.click('.gl-pop button[data-act=add-comment]');
  await page.fill('.gl-pop textarea', 'Say what "single file" means for sharing.');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(shots, 'composer.png') });
  await page.keyboard.press('Escape');
  await ctx.close();
}
{
  const { ctx, page } = await fresh(VIEW);
  await useTheme(page, 'atom-one-light');
  await page.click('button[data-act=export]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(shots, 'export-menu.png') });
  await ctx.close();
}
{
  // a long page scrolled to a later section: progress bar, contents rail and scroll-spy
  const { ctx, page } = await fresh(VIEW);
  await useTheme(page, 'cosmic-violet');
  await page.evaluate(() => document.getElementById('h-comments')!.scrollIntoView({ behavior: 'instant', block: 'start' }));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(shots, 'contents.png') });
  await ctx.close();
}

await browser.close();
if (failedFonts.length) {
  console.error(`\nGoogle Fonts requests failed (${failedFonts.length}); the screenshots would show fallback fonts. Check your network and rerun.`);
  process.exit(1);
}
console.log('\nwrote', fs.readdirSync(themesDir).filter((f) => f.endsWith('.jpg')).length, 'theme screenshots and', fs.readdirSync(shots).length, 'feature screenshots');
