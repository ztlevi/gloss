import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers.ts';
import { THEMES } from '../src/themes.ts';

const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test.describe('docs and screenshots stay in sync', () => {
  test('every theme has a real JPEG screenshot, a themes/README entry and a README thumbnail', () => {
    const readme = read('README.md');
    const gallery = read('themes/README.md');
    for (const id of Object.keys(THEMES)) {
      const file = path.join(ROOT, 'themes', `${id}.jpg`);
      expect(fs.existsSync(file), `missing themes/${id}.jpg (run: npm run screenshots)`).toBe(true);
      const buf = fs.readFileSync(file);
      expect(buf.length, `themes/${id}.jpg looks empty`).toBeGreaterThan(20000);
      expect([buf[0], buf[1]], `themes/${id}.jpg is not a JPEG`).toEqual([0xff, 0xd8]);
      expect(gallery, `themes/README.md does not mention ${id}`).toContain('`' + id + '`');
      expect(gallery).toContain(`](./${id}.jpg)`);
      expect(readme, `README.md has no thumbnail for ${id}`).toContain(`themes/${id}.jpg`);
    }
  });

  test('no stray theme images for themes that no longer exist', () => {
    const ids = new Set(Object.keys(THEMES));
    const extra = fs.readdirSync(path.join(ROOT, 'themes')).filter((f) => f.endsWith('.jpg') && !ids.has(f.replace(/\.jpg$/, '')));
    expect(extra).toEqual([]);
  });

  test('every local image or link target in the READMEs exists', () => {
    for (const [doc, base] of [['README.md', ROOT], ['themes/README.md', path.join(ROOT, 'themes')]]) {
      const text = read(doc);
      const refs = [...text.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)|<img[^>]+src="([^"]+)"|<a href="([^"#:]+)"/g)].map((m) => m[1] || m[2] || m[3]).filter((r) => r && !/^(https?:|#|mailto:)/.test(r));
      expect(refs.length, `${doc} should reference images`).toBeGreaterThan(0);
      for (const r of refs) expect(fs.existsSync(path.join(base, r)), `${doc}: broken reference ${r}`).toBe(true);
    }
    for (const f of ['comments', 'composer', 'export-menu', 'contents']) expect(fs.statSync(path.join(ROOT, 'docs/screenshots', `${f}.png`)).size).toBeGreaterThan(20000);
  });

  test('the docs do not leak internal project names or paths', () => {
    for (const f of ['README.md', 'themes/README.md', 'skills/gloss/SKILL.md', 'examples/demo.html', 'src/themes.ts']) {
      expect(read(f), f).not.toMatch(/hyperpod|scuderia|\/Volumes\/|\/Users\/|amazon/i);
    }
  });
});
