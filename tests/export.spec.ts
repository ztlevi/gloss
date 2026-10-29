import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { scratchDemo, open, cli, CLI, ROOT } from './helpers.ts';

test.describe('markdown export (CLI)', () => {
  test('writes md + images/ next to the html by default, math kept verbatim', async () => {
    const { dir, file } = scratchDemo();
    cli('export', file);
    const md = fs.readFileSync(path.join(dir, 'demo.md'), 'utf8');
    expect(md).toContain('# Gloss demo');
    expect(md).toContain('$E = mc^2$');
    expect(md).toContain('$$\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}$$');
    expect(md).toContain('![Gloss authoring loop](images/fig1-flow.png)');   // PNG is the default image format
    expect(md).toContain('*Figure 1. The authoring loop*');
    expect(md).toContain('```python');
    expect(md).toContain('| Theme | Kind |');
    expect(md).not.toMatch(/reviewable document.*Say who/); // comments are not exported
    expect(md).not.toContain('Say who the reviewers are');
    // order: intro text, then figure, then details
    expect(md.indexOf('# Gloss demo')).toBeLessThan(md.indexOf('![Gloss'));
    expect(md.indexOf('![Gloss')).toBeLessThan(md.indexOf('## Code and tables'));
    expect(fs.existsSync(path.join(dir, 'images', 'fig1-flow.png'))).toBe(true);
    expect(fs.readdirSync(path.join(dir, 'images'))).toEqual(['fig1-flow.png']);
  });

  test('exported SVG is standalone: xmlns, size, resolved paint, background, no page CSS needed', async ({ page }) => {
    const { dir, file } = scratchDemo();
    cli('export', file, '--format', 'svg');
    const svg = fs.readFileSync(path.join(dir, 'images', 'fig1-flow.svg'), 'utf8');
    expect(svg).toMatch(/^<svg[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg).toMatch(/width="960"/);
    expect(svg).toMatch(/height="120"/);
    expect(svg).not.toContain('<style');
    expect(svg).not.toContain('var(--');
    expect(svg).toContain('WRITES');
    // renders on its own, outside the doc, with the same size and a painted background
    await page.goto('file://' + path.join(dir, 'images', 'fig1-flow.svg'));
    const { w, h, texts } = await page.evaluate(() => {
      const s = document.documentElement.getBoundingClientRect();
      return { w: s.width, h: s.height, texts: document.querySelectorAll('text').length };
    });
    expect(w).toBe(960); expect(h).toBe(120); expect(texts).toBeGreaterThan(8);
    const shot = await page.screenshot();
    expect(shot.length).toBeGreaterThan(2000);
  });

  test('PNG is the default image format; --format svg overrides it; --out redirects', async () => {
    const { dir, file } = scratchDemo();
    const out = path.join(dir, 'build');
    cli('export', file, '--out', out);
    const md = fs.readFileSync(path.join(out, 'demo.md'), 'utf8');
    expect(md).toContain('![Gloss authoring loop](images/fig1-flow.png)');
    const png = fs.readFileSync(path.join(out, 'images', 'fig1-flow.png'));
    expect([...png.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(png.length).toBeGreaterThan(3000);
    const out2 = path.join(dir, 'build-svg');
    cli('export', file, '--out', out2, '--format', 'svg');
    expect(fs.readFileSync(path.join(out2, 'demo.md'), 'utf8')).toContain('](images/fig1-flow.svg)');
    expect(fs.readFileSync(path.join(out2, 'images', 'fig1-flow.svg'), 'utf8')).toContain('<svg');
  });

  test('images are named fig<N>-<id> in document order; a figure without an id is just fig<N>', async () => {
    const dir = fs.mkdtempSync(path.join((await import('node:os')).tmpdir(), 'gloss-names-'));
    const doc = path.join(dir, 'names.html');
    cli('new', doc, '--title', 'Names');
    const fig = (id: string, label: string) => `<figure data-gloss-figure ${id ? `id="${id}"` : ''} data-alt="${label}"><template><svg viewBox="0 0 40 20" xmlns="http://www.w3.org/2000/svg"><title>${label}</title><rect width="40" height="20" fill="#336699"/></svg></template></figure>`;
    fs.writeFileSync(doc, fs.readFileSync(doc, 'utf8').replace('</main>', `${fig('alpha', 'First')}\n${fig('', 'Second')}\n${fig('gamma ray!', 'Third')}\n</main>`));
    cli('export', doc, '--format', 'svg');
    expect(fs.readdirSync(path.join(dir, 'images')).sort()).toEqual(['fig1-alpha.svg', 'fig2.svg', 'fig3-gamma-ray-.svg']);
    const md = fs.readFileSync(path.join(dir, 'names.md'), 'utf8');
    const links = [...md.matchAll(/!\[(\w+)\]\(([^)]+)\)/g)].map((m) => [m[1], m[2]]);
    expect(links).toEqual([['First', 'images/fig1-alpha.svg'], ['Second', 'images/fig2.svg'], ['Third', 'images/fig3-gamma-ray-.svg']]);
  });

  test('exportDir / imageDir config are honoured', async () => {
    const { dir, file } = scratchDemo();
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8')
      .replace('"imageDir": "images", "exportDir": "."', '"imageDir": "assets/img", "exportDir": "out"'));
    cli('export', file);
    expect(fs.existsSync(path.join(dir, 'out', 'demo.md'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'out', 'assets', 'img', 'fig1-flow.png'))).toBe(true);
    expect(fs.readFileSync(path.join(dir, 'out', 'demo.md'), 'utf8')).toContain('](assets/img/fig1-flow.png)');
  });
});

test('--reveal opens the file manager on the exported markdown', async () => {
  const { dir, file } = scratchDemo();
  const rec = path.join(dir, 'opened.txt');
  const opener = path.join(dir, 'opener.sh');
  fs.writeFileSync(opener, `#!/bin/sh\necho "$@" > "${rec}"\n`, { mode: 0o755 });
  execFileSync('node', [CLI, 'export', file, '--reveal'], { env: { ...process.env, GLOSS_OPEN_CMD: opener } });
  expect(fs.readFileSync(rec, 'utf8').trim()).toBe(path.join(dir, 'demo.md'));
  fs.rmSync(rec);
  cli('export', file); // no flag, no reveal
  expect(fs.existsSync(rec)).toBe(false);
});

test.describe('markdown export (browser)', () => {
  test('Copy markdown puts the same markdown on the clipboard', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const { file } = scratchDemo();
    await open(page, file);
    await page.click('button[data-act=export]');
    await page.click('button[data-act=export-copy]');
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('![Gloss authoring loop](images/fig1-flow.png)');
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip).toContain('$E = mc^2$');
  });

  test('Export menu offers only the zip download and Copy markdown', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.click('button[data-act=export]');
    await expect(page.locator('.gl-toolbar > .gl-menu .gl-menu-items button')).toHaveText(['Download as .zip (md + images/)', 'Copy markdown']);
    await expect(page.locator('button[data-act=save-as]')).toHaveCount(0);
  });
});

test.describe('zip export', () => {
  for (const format of ['png', 'svg']) {
    test(`Download as .zip contains md at root and images/ subfolder (${format}${format === 'png' ? ', the default' : ''})`, async ({ page }) => {
      const { dir, file } = scratchDemo();
      if (format === 'svg') fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('"imageFormat": "png"', '"imageFormat": "svg"')); // png is the default
      await open(page, file);
      await page.click('button[data-act=export]');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button[data-act=export-zip]')]);
      expect(dl.suggestedFilename()).toBe('demo.zip');
      const zipPath = path.join(dir, 'demo.zip');
      await dl.saveAs(zipPath);
      const out = path.join(dir, 'unzipped');
      execFileSync('unzip', ['-q', zipPath, '-d', out]); // also validates CRCs and the directory structure
      expect(fs.readdirSync(out).sort()).toEqual(['demo.md', 'images']);
      expect(fs.readdirSync(path.join(out, 'images'))).toEqual([`fig1-flow.${format}`]);
      expect(fs.readFileSync(path.join(out, 'demo.md'), 'utf8')).toContain(`![Gloss authoring loop](images/fig1-flow.${format})`);
      const img = fs.readFileSync(path.join(out, 'images', `fig1-flow.${format}`));
      if (format === 'png') expect([...img.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
      else expect(img.toString()).toContain('<svg');
      // identical to what the CLI exports
      cli('export', file, '--out', path.join(dir, 'cli'));
      expect(fs.readFileSync(path.join(out, 'demo.md'), 'utf8')).toBe(fs.readFileSync(path.join(dir, 'cli', 'demo.md'), 'utf8'));
    });
  }
});

test.describe('inline build', () => {
  test('inlined doc works with all network and sibling files unavailable', async ({ page, context }) => {
    const { dir, file } = scratchDemo();
    const out = path.join(dir, 'standalone.html');
    cli('inline', file, '-o', out);
    const html = fs.readFileSync(out, 'utf8');
    expect(html).not.toMatch(/<script[^>]*src=/);
    expect(html).toContain('data:font/woff2;base64,');
    await context.route(/^(?!file:\/\/\/.*standalone\.html)/, (r) => r.abort());
    const errors = await open(page, out);
    await expect(page.locator('.katex')).toHaveCount(2);
    await expect(page.locator('.gl-toolbar')).toBeVisible();
    const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.family.startsWith('KaTeX') && f.status === 'loaded').length);
    expect(loaded).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    void ROOT;
  });

  test('inlined doc can still be exported', async () => {
    const { dir, file } = scratchDemo();
    const out = path.join(dir, 'standalone.html');
    cli('inline', file, '-o', out);
    cli('export', out);
    expect(fs.existsSync(path.join(dir, 'standalone.md'))).toBe(true);
  });
});

test.describe('scaffold + figure import', () => {
  test('gloss new + figure produce a doc that renders and exports', async () => {
    const dir = fs.mkdtempSync(path.join((await import('node:os')).tmpdir(), 'gloss-new-'));
    const doc = path.join(dir, 'fresh.html');
    cli('new', doc, '--title', 'Fresh');
    const fig = path.join(dir, 'd.html');
    fs.writeFileSync(fig, '<html><head><style>:root{--c:#123456}body{background:#f5f5f5}</style></head><body><svg viewBox="10 20 100 50"><title>Tiny</title><rect width="50" height="25" fill="var(--c)"/></svg></body></html>');
    cli('figure', doc, '--from', fig, '--id', 'tiny', '--caption', 'A tiny one');
    cli('export', doc, '--format', 'svg');
    const md = fs.readFileSync(path.join(dir, 'fresh.md'), 'utf8');
    expect(md).toContain('# Fresh');
    expect(md).toContain('![Tiny](images/fig1-tiny.svg)');
    const svg = fs.readFileSync(path.join(dir, 'images', 'fig1-tiny.svg'), 'utf8');
    expect(svg).toContain('rgb(18, 52, 86)'); // CSS variable resolved into the file
    expect(svg).toMatch(/<rect x="10" y="20" width="100" height="50" fill="rgb\(245, 245, 245\)"/); // background follows the viewBox origin
  });
});
