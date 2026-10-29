// Bundles src/ into dist/gloss.js and copies KaTeX CSS + fonts next to it (dist/katex/),
// so a doc that loads ./gloss.js gets styled math with no network access.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  format: 'iife',
  outfile: 'dist/gloss.js',
  minify: true,
  loader: { '.css': 'text' },
  target: 'es2022',
  legalComments: 'none',
  logLevel: 'info',
});

// The CLI and `gloss serve`: one file for plain Node (no type stripping, no node_modules), run via bin/gloss.mjs.
// It must stay directly under the repo root's dist/ because it finds dist/gloss.js and dist/katex relative to itself.
await build({
  entryPoints: ['src/cli.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: 'dist/cli.mjs',
  target: 'node18',
  external: ['playwright-core'],   // `gloss export` loads it lazily and explains how to install it when missing
  legalComments: 'none',
  logLevel: 'info',
});

const kdist = path.resolve('node_modules/katex/dist');
const out = path.resolve('dist/katex');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });

// Keep only woff2 sources: every browser that supports Shadow DOM and the File System Access API reads it.
const css = fs.readFileSync(path.join(kdist, 'katex.min.css'), 'utf8')
  .replace(/,url\(fonts\/[^)]+\.woff\) format\("woff"\)/g, '')
  .replace(/,url\(fonts\/[^)]+\.ttf\) format\("truetype"\)/g, '');
fs.writeFileSync(path.join(out, 'katex.min.css'), css);
for (const f of fs.readdirSync(path.join(kdist, 'fonts'))) {
  if (f.endsWith('.woff2')) fs.copyFileSync(path.join(kdist, 'fonts', f), path.join(out, 'fonts', f));
}
