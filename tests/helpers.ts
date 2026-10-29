import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CLI = path.join(ROOT, 'bin', 'gloss.mjs');
export const DEMO = path.join(ROOT, 'examples', 'demo.html');
export const cli = (...args: string[]) => execFileSync('node', [CLI, ...args], { encoding: 'utf8' });

// A scratch copy of the demo in a temp dir (script src is rewritten to an absolute path to dist).
// Autosave is off by default here so tests of the manual Save flow stay deterministic; pass { autosave: true } to keep the shipped default.
export interface ScratchOpts { autosave?: boolean; relativeRuntime?: boolean; brokenRuntime?: boolean }
export function scratchDemo(name: string | ScratchOpts = 'demo.html', opts: ScratchOpts = {}): { dir: string; file: string } {
  if (typeof name === 'object') { opts = name; name = 'demo.html'; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gloss-'));
  const file = path.join(dir, name);
  let html = fs.readFileSync(DEMO, 'utf8').replace('src="../dist/gloss.js"', `src="${path.join(ROOT, 'dist', 'gloss.js')}"`);
  if (!opts.autosave) html = html.replace('"theme": "auto"', '"theme": "auto", "autosave": false');
  // a relative runtime path, as in a hand-made or scaffolded doc (breaks when the file is copied elsewhere)
  if (opts.relativeRuntime) html = html.replace(`src="${path.join(ROOT, 'dist', 'gloss.js')}"`, `src="${path.relative(dir, path.join(ROOT, 'dist', 'gloss.js'))}"`);
  if (opts.brokenRuntime) html = html.replace(`src="${path.join(ROOT, 'dist', 'gloss.js')}"`, 'src="../nowhere/gloss.js"');
  fs.writeFileSync(file, html);
  return { dir, file };
}

export async function open(page: Page, file: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  await page.goto('file://' + file);
  await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
  await page.evaluate(() => document.fonts.ready);
  return errors;
}

// Selects `text` inside a markdown block with a real mouse drag so the whole popover path runs.
export async function dragSelect(page: Page, blockId: string, text: string) {
  // 1) bring the text into view instantly (CSS may smooth-scroll) and remember its block
  await page.evaluate(([id, text]) => {
    const block = document.querySelector(`.gl-md[data-block="${id}"]`);
    const w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode as Text;
      if (n.data.indexOf(text) < 0) continue;
      n.parentElement.scrollIntoView({ block: 'center', behavior: 'instant' }); // a drag ending outside the viewport auto-extends the selection
      window.__dragEl = n.parentElement.closest('.gl-reveal') || n.parentElement;
      return;
    }
    throw new Error('text not found: ' + text);
  }, [blockId, text]);
  // 2) let the scroll-reveal fade/slide finish; measuring mid-animation gives stale coordinates
  await page.waitForFunction(() => {
    const el = window.__dragEl;
    return !el.classList.contains('gl-reveal') || (el.classList.contains('gl-in') && el.getAnimations().length === 0);
  });
  // 3) measure and drag glyph edge to glyph edge
  const box = await page.evaluate(([id, text]) => {
    const block = document.querySelector(`.gl-md[data-block="${id}"]`);
    const w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode as Text, i = n.data.indexOf(text);
      if (i < 0) continue;
      const r = document.createRange();
      r.setStart(n, i); r.setEnd(n, i + text.length);
      const b = r.getBoundingClientRect();
      return { x1: b.left, x2: b.right, y: b.top + b.height / 2 };
    }
  }, [blockId, text]);
  await page.mouse.move(box.x1, box.y);
  await page.mouse.down();
  await page.mouse.move(box.x2, box.y, { steps: 6 });
  await page.mouse.up();
}
