// gloss CLI: scaffold docs, import diagram-design figures, read/resolve comments, export markdown, build offline copies.
// Bundled with src/server.ts into dist/cli.mjs and started by bin/gloss.mjs.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readComments, writeComments, dedent } from './shared/doc.ts';
import type { GlossComment } from './types/doc.ts';

type Flags = Record<string, string | true>;
interface Args { pos: string[]; flags: Flags }
interface MdBlock { id: string; src: string }

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

const HELP = `gloss <command>

  new <doc.html> [--title T] [--copy-runtime]   scaffold a doc (runtime copied next to it with --copy-runtime)
  figure <doc.html> --from <diagram.html> --id ID [--alt A] [--caption C] [--after BLOCK_ID] [--scroll]
                                                import a diagram-design file as a <figure> block
  comments <doc.html> [--all] [--json]          list open comments (all = include addressed) with source context
  resolve <doc.html> <id...> --note "..." [--by claude] [--reopen]
                                                mark comments addressed (or reopen them)
  export <doc.html> [--out DIR] [--format svg|png] [--name FILE.md] [--reveal]
                                                write markdown + images (default: the doc's own directory)
  serve <doc.html|folder> [--port N] [--open] [--cdn REF] [--no-cdn]
                                                serve on 127.0.0.1 and save comments straight into the original file
                                                (the runtime loads from jsDelivr at this version's tag, or --cdn REF,
                                                falling back to the local copy; --no-cdn: local only)
  inline <doc.html> [-o out.html]               embed runtime + KaTeX so the file works fully offline
`;

function parse(argv: string[]): Args {
  const pos: string[] = [], flags: Flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-o') flags.o = argv[++i];
    else if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) flags[k] = true; else { flags[k] = next; i++; }
    } else pos.push(a);
  }
  return { pos, flags };
}
function die(m: string): never { console.error('gloss: ' + m); process.exit(1); }
const read = (f: string): string => { try { return fs.readFileSync(f, 'utf8'); } catch { die(`cannot read ${f}`); } };
const esc = (s: unknown) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function mdBlocks(html: string): MdBlock[] {
  const out: MdBlock[] = [];
  const re = /<script\b[^>]*type=["']text\/markdown["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (let m; (m = re.exec(html)); ) {
    const id = (m[0].match(/\sid=["']([^"']+)["']/) || [])[1] || `block-${out.length + 1}`;
    out.push({ id, src: dedent(m[1]) });
  }
  return out;
}

// Best-effort: pick the source paragraph that shares the most words with the rendered quote.
function sourceContext(blocks: MdBlock[], c: GlossComment) {
  const b = blocks.find((x) => x.id === c.anchor?.block);
  if (!b) return null;
  if (!c.anchor.quote) return null;
  const words = [...new Set(c.anchor.quote.toLowerCase().match(/[a-z0-9]{4,}/g) || [])];
  let best: string | null = null, bs = -1;
  for (const p of b.src.split(/\n\s*\n/)) {
    const lp = p.toLowerCase();
    const s = words.filter((w) => lp.includes(w)).length;
    if (s > bs) { bs = s; best = p; }
  }
  return best;
}

// Show the exported file in the OS file manager (Finder on macOS). GLOSS_OPEN_CMD overrides the opener (used by tests).
function reveal(file: string) {
  const override = process.env.GLOSS_OPEN_CMD;
  const [cmd, args]: [string, string[]] = override ? [override, [file]]
    : process.platform === 'darwin' ? ['open', ['-R', file]]
    : process.platform === 'win32' ? ['explorer', ['/select,' + file]]
    : ['xdg-open', [path.dirname(file)]];
  const r = spawnSync(cmd, args, { stdio: 'ignore' });
  if (r.error || (r.status ?? 0) > 1) console.error(`gloss: could not open the file manager (${cmd})`);
}

const cmds: Record<string, (a: Args) => void | Promise<void>> = {
  new({ pos, flags }) {
    const [doc] = pos; if (!doc) die('usage: gloss new <doc.html>');
    if (fs.existsSync(doc)) die(`${doc} already exists`);
    const dir = path.dirname(path.resolve(doc));
    let runtime: string;
    if (flags['copy-runtime']) {
      const dest = path.join(dir, 'gloss');
      fs.mkdirSync(dest, { recursive: true });
      fs.cpSync(DIST, dest, { recursive: true });
      runtime = 'gloss/gloss.js';
    } else runtime = path.relative(dir, path.join(DIST, 'gloss.js')).split(path.sep).join('/');
    const title = flags.title && flags.title !== true ? flags.title : path.basename(doc, path.extname(doc));
    fs.writeFileSync(doc, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<script type="application/json" id="gloss-config">
{ "theme": "auto", "lightTheme": "atom-one-light", "darkTheme": "tokyo-night", "imageFormat": "png", "imageDir": "images", "exportDir": "." }
</script>
<script src="${runtime}" defer></script>
<script>
addEventListener("load", function () {
  if (window.Gloss) return;
  var s = document.querySelector("script[src*=gloss]"), d = document.createElement("div");
  d.style.cssText = "font:14px/1.5 system-ui,sans-serif;max-width:720px;margin:24px auto;padding:14px 18px;border:2px solid #c0392b;border-radius:8px;background:#fff5f4;color:#611";
  d.innerHTML = "<b>This is a Gloss document, but the Gloss runtime did not load.</b><br>It looks for <code></code>. Fix the script path, or run <code>gloss inline</code> on this file to make a copy that works anywhere.";
  d.querySelector("code").textContent = s ? s.getAttribute("src") : "gloss.js";
  document.body.prepend(d);
});
</script>
</head>
<body>
<main id="gloss">

<script type="text/markdown" id="intro">
# ${title}

Write markdown here. Math works: $E = mc^2$.
</script>

</main>
<script type="application/json" id="gloss-comments">
[]
</script>
</body>
</html>
`);
    console.log(`created ${doc} (runtime: ${runtime})`);
  },

  figure({ pos, flags }) {
    const [doc] = pos;
    if (!doc || !flags.from || !flags.id) die('usage: gloss figure <doc.html> --from <diagram.html> --id ID [--alt A] [--caption C] [--after BLOCK_ID]');
    const from = String(flags.from), id = String(flags.id);
    const src = read(from);
    const svg = src.match(/<svg[\s\S]*<\/svg>/i)?.[0];
    if (!svg) die(`no <svg> found in ${from}`);
    const styles = [...src.matchAll(/<style\b[^>]*>[\s\S]*?<\/style>/gi)].map((m) => m[0]);
    const links = [...src.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)].map((m) => m[0]);
    const alt = flags.alt && flags.alt !== true ? flags.alt : (svg.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || id;
    const block = `<figure data-gloss-figure id="${esc(id)}" data-alt="${esc(alt)}"${flags.scroll ? ' data-fit="scroll"' : ''}>
  <template>
${[...links, ...styles].join('\n')}
<div class="diagram-container">
${svg}
</div>
  </template>${flags.caption && flags.caption !== true ? `\n  <figcaption>${esc(flags.caption)}</figcaption>` : ''}
</figure>
`;
    let html = read(doc);
    if (new RegExp(`<figure[^>]*\\sid=["']${id}["']`).test(html)) die(`figure id "${id}" already exists in ${doc}`);
    let at: number;
    if (flags.after && flags.after !== true) {
      const m = new RegExp(`<script\\b[^>]*\\sid=["']${flags.after}["'][^>]*>[\\s\\S]*?</script>`, 'i').exec(html);
      if (!m) die(`block "${flags.after}" not found`);
      at = m.index + m[0].length;
    } else {
      at = html.lastIndexOf('</main>');
      if (at < 0) die('no </main> found; use --after');
    }
    html = html.slice(0, at) + (flags.after ? '\n\n' : '') + block + (flags.after ? '' : '\n') + html.slice(at);
    fs.writeFileSync(doc, html);
    console.log(`inserted figure "${id}" into ${doc}`);
  },

  comments({ pos, flags }) {
    const [doc] = pos; if (!doc) die('usage: gloss comments <doc.html> [--all] [--json]');
    const html = read(doc);
    const all = readComments(html);
    const list = flags.all ? all : all.filter((c) => c.status !== 'done');
    if (flags.json) return console.log(JSON.stringify(list, null, 2));
    const blocks = mdBlocks(html);
    console.log(`${list.length} ${flags.all ? '' : 'open '}comment(s) in ${doc}\n`);
    for (const c of list) {
      console.log(`[${c.status}] ${c.id}  block=${c.anchor?.block}${c.author ? `  by ${c.author}` : ''}`);
      if (c.anchor?.quote) console.log(`  quote:   "${c.anchor.quote}"`);
      else console.log('  target:  whole figure');
      console.log(`  comment: ${c.body}${c.edited ? '  (edited by the author after posting)' : ''}`);
      for (const r of c.replies || []) console.log(`  reply (${r.author}): ${r.body}`);
      if (c.status === 'done') console.log(`  resolved by ${c.resolvedBy}${c.resolution ? `: ${c.resolution}` : ''}`);
      const ctx = sourceContext(blocks, c);
      if (ctx) console.log('  source (best match):\n' + ctx.split('\n').map((l) => '    | ' + l).join('\n'));
      console.log();
    }
  },

  resolve({ pos, flags }) {
    const [doc, ...ids] = pos; if (!doc || !ids.length) die('usage: gloss resolve <doc.html> <id...> --note "..."');
    const html = read(doc);
    const all = readComments(html);
    for (const id of ids) {
      const c = all.find((x) => x.id === id);
      if (!c) die(`no comment with id ${id}`);
      if (flags.reopen) { c.status = 'open'; delete c.resolvedBy; delete c.resolvedAt; delete c.resolution; continue; }
      c.status = 'done';
      c.resolvedBy = flags.by && flags.by !== true ? flags.by : 'claude';
      c.resolvedAt = new Date().toISOString();
      if (flags.note && flags.note !== true) c.resolution = flags.note;
    }
    fs.writeFileSync(doc, writeComments(html, all));
    console.log(`${flags.reopen ? 'reopened' : 'resolved'} ${ids.join(', ')}`);
  },

  async export({ pos, flags }) {
    const [doc] = pos; if (!doc) die('usage: gloss export <doc.html> [--out DIR] [--format svg|png]');
    const file = path.resolve(doc);
    if (!fs.existsSync(file)) die(`cannot read ${doc}`);
    let chromium: typeof import('playwright-core').chromium;
    try { ({ chromium } = await import('playwright-core')); } catch {
      die(`export needs playwright-core, which is not installed. Run: npm install --omit=dev   (in ${ROOT})`);
    }
    let browser: import('playwright-core').Browser;
    try { browser = await chromium.launch({ channel: 'chrome' }); } catch { browser = await chromium.launch(); }
    try {
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e: Error) => errors.push(e.message));
      await page.goto(pathToFileURL(file).href);
      await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1', null, { timeout: 15000 })
        .catch(() => die(`gloss runtime did not start in ${doc}${errors.length ? ': ' + errors[0] : ''}`));
      const format = flags.format && flags.format !== true ? flags.format : undefined;
      const { out, config } = await page.evaluate(async (format) => ({ out: await window.Gloss!.buildExport({ format: format as 'png' | 'svg' | undefined }), config: window.Gloss!.config }), format);
      const base = path.dirname(file);
      const outDir = path.resolve(base, flags.out && flags.out !== true ? flags.out : config.exportDir || '.');
      const mdName = flags.name && flags.name !== true ? flags.name : config.mdName || path.basename(file).replace(/\.html?$/i, '') + '.md';
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(path.join(outDir, mdName), out.md);
      for (const im of out.images) {
        const p = path.join(outDir, im.path);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, im.encoding === 'base64' ? Buffer.from(im.data, 'base64') : im.data);
      }
      console.log(`wrote ${path.join(outDir, mdName)}`);
      for (const im of out.images) console.log(`wrote ${path.join(outDir, im.path)}`);
      if (flags.reveal || config.reveal) reveal(path.join(outDir, mdName));
    } finally { await browser.close(); }
  },

  async serve({ pos, flags }) {
    const [target] = pos;
    if (!target) die('usage: gloss serve <doc.html|folder> [--port N] [--open] [--cdn REF] [--no-cdn]');
    for (const k of Object.keys(flags)) {
      if (['port', 'open', 'cdn', 'no-cdn'].includes(k)) continue;
      if (/^(host|hostname|bind|address|listen|interface)$/.test(k)) die(`gloss serve listens on 127.0.0.1 only and has no --${k} option. To reach it from another machine, use an SSH tunnel: ssh -L 4727:127.0.0.1:4727 <host>`);
      die(`unknown option --${k}`);
    }
    if (!fs.existsSync(target)) die(`cannot find ${target}`);
    const port = flags.port === undefined ? 4727 : Number(flags.port);
    if (!Number.isInteger(port) || port < 0 || port > 65535) die('--port must be a number between 0 and 65535');
    let cdn: string | undefined;
    if (!flags['no-cdn']) {
      cdn = !flags.cdn || flags.cdn === true ? 'v' + JSON.parse(read(path.join(ROOT, 'package.json'))).version : flags.cdn;
      if (!/^[\w.-]+$/.test(cdn)) die('--cdn needs a commit or tag that is on GitHub: --cdn <ref>');
    }
    const { startServer } = await import('./server.ts');
    const srv = await startServer({ target, port, open: !!flags.open, cdn, log: (m: string) => console.error('gloss: ' + m) });
    console.log(`Gloss is serving ${srv.root}`);
    console.log(`Open: ${srv.url}`);
    console.log('Comments are saved straight into the original file. Press Ctrl-C to stop.');
    const stop = () => srv.close().then(() => process.exit(0));
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  },

  inline({ pos, flags }) {
    const [doc] = pos; if (!doc) die('usage: gloss inline <doc.html> [-o out.html]');
    let html = read(doc);
    const js = fs.readFileSync(path.join(DIST, 'gloss.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
    // KaTeX fonts as data URIs so math renders with no network or sibling files.
    const kdir = path.join(DIST, 'katex');
    const kcss = fs.readFileSync(path.join(kdir, 'katex.min.css'), 'utf8').replace(/url\((fonts\/[^)]+\.woff2)\)/g,
      (_: string, f: string) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(kdir, f)).toString('base64')})`);
    const scriptRe = /<script\b[^>]*\ssrc=["'][^"']*gloss(?:\.min)?\.js["'][^>]*>\s*<\/script>/i;
    if (!scriptRe.test(html)) die('no <script src="…gloss.js"> found in the doc');
    html = html.replace(scriptRe, () => `<style id="gloss-katex">${kcss}</style>\n<script>${js}</script>`);
    const out = typeof flags.o === 'string' ? flags.o : doc.replace(/\.html?$/i, '') + '.standalone.html';
    fs.writeFileSync(out, html);
    console.log(`wrote ${out} (${(html.length / 1024).toFixed(0)} KB)`);
  },
};

const [cmd, ...rest] = process.argv.slice(2);
if (!cmd || cmd === '-h' || cmd === '--help' || !(cmd in cmds)) { console.log(HELP); process.exit(cmd && !['-h', '--help'].includes(cmd) ? 1 : 0); }
await cmds[cmd]!(parse(rest));
