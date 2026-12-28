# Gloss

*A gloss is a note written in the margin.* That is the loop this tool is built around: an AI writes the page, you annotate it, the AI answers the notes.

AI-authored documents as **one HTML file**: markdown + KaTeX math + diagram-design figures, themes, selection comments that live in the file, and export to plain markdown + images.

## Install the CLI (npm)

```
npm i -g @ztlevi/gloss
```
This puts `gloss` on your PATH (Node 18+). Update with `npm i -g @ztlevi/gloss@latest`. The npm package is the CLI; to have Claude Code write and revise docs, also install the skill below.

If npm reports `ETARGET` / `No matching version found` right after a release, its cached package list is stale. Re-check against the public registry:
```
npm i -g @ztlevi/gloss@latest --prefer-online --registry=https://registry.npmjs.org/
```

## Install the skill (Claude Code)

**From GitHub (recommended):** the repo is a Claude Code plugin marketplace.
```
/plugin marketplace add ztlevi/gloss
/plugin install gloss@gloss
```
Restart Claude Code; the `gloss` skill then triggers when you ask for an HTML doc or to address its comments. Everything works out of the box except `gloss export`, which needs `playwright-core`: if it asks, run `npm install --omit=dev` in the installed plugin folder (`~/.claude/plugins/cache/gloss/gloss/<version>`). For a private repo, Claude Code uses your normal git credentials (set `GITHUB_TOKEN` for background updates). Update later with `/plugin marketplace update gloss`.

**Update** after new commits are on GitHub: `/plugin marketplace update gloss`, then `/plugin update gloss@gloss`, then restart Claude Code (or `/reload-plugins`). Claude Code treats a plugin as unchanged while `version` in `.claude-plugin/plugin.json` is the same, so bump that version when you publish changes.

**From a local checkout (for development):**
```
cd path/to/gloss && npm install && npm run build && npm link     # builds dist/gloss.js, puts `gloss` on PATH
mkdir -p ~/.claude/skills && ln -s "$PWD/skills/gloss" ~/.claude/skills/gloss
```
For one project only, link into that project's `.claude/skills/gloss` instead.

The source is TypeScript. `dist/` (the browser runtime `gloss.js` and the compiled CLI/server `cli.mjs`) is committed so installs work without a build and run on plain Node 18+; run `npm run build` and commit `dist/` after changing `src/` (`npm run check:dist` fails if the committed build is stale).

<p align="center"><img src="docs/screenshots/comments.png" alt="Gloss: a document with its comment sidebar, in the Tokyo Night theme" width="900"></p>

## Review in the browser and save to the original file: `gloss serve` (recommended)

```
gloss serve docs/design.html --open     # or a folder: gloss serve docs/
```
This starts a small server on **127.0.0.1** and opens the document. Every comment you add, edit, reply to, resolve or delete is saved **straight into the original file** after about a second: no file picker, no permission prompts, and it works in any browser. The Save button's tooltip shows the full path it writes to.

- **CDN runtime.** A served page loads `gloss.js` and KaTeX from jsDelivr at this version's git tag (`--cdn <ref>` picks another tag or commit). The script carries an integrity hash of your local build, so the page will not run a different file. If the CDN is unreachable or the hash differs, the page loads the local copy instead, so serving still works offline. `--no-cdn` never contacts jsDelivr.
- **Live updates.** If the AI (or you, in an editor) changes the file while it is open, resolved/added comments appear in the page immediately; a change to the document text reloads the page, or shows a "Reload" banner if you have unsaved work.
- **Export to disk.** Export has an extra item, *Write .md + images next to the file*, which writes `doc.md` and `images/fig1-*.png` beside the original.
- **A folder** shows an index of the Gloss documents in it, each editable.
- **Safe by default.** It only listens on `127.0.0.1` (there is no `--host` option; to reach it from another machine use an SSH tunnel: `ssh -L 4727:127.0.0.1:4727 <host>`). The URL printed at startup contains a one-time key that is exchanged for an `HttpOnly; SameSite=Strict` cookie, so other web pages and other local processes cannot use it. Requests must come from the page's own origin, only files inside the served folder are reachable (no dotfiles, no symlinks out), and the only things it ever writes are the comments block of a Gloss document and the export files beside it. Serve documents you trust: like any HTML file, a document can contain scripts.
- Stop it with Ctrl-C. Opening the HTML file directly (`file://`) still works and uses the browser's file access as before.

### Serving from a remote machine

To review a doc that lives on a remote desktop, forward the port when you connect from your own machine:
```
ssh -L 4727:127.0.0.1:4727 <remote-host>
gloss serve docs/design.html            # run this in that SSH session
```
Open the printed URL in your local browser. If port 4727 is taken, `serve` picks the next free one; forward that port instead, or choose one with `--port`.

## Quick start

```
npm i -g @ztlevi/gloss
gloss new docs/a.html --title "My doc"
gloss serve docs/a.html --open
```
In a checkout, try `examples/demo.html` (open comment, addressed comment, math, code, a diagram).

## Screenshots

| Comment on any text | Export to markdown + images |
|---|---|
| ![Adding a comment to selected text](docs/screenshots/composer.png) | ![The export menu](docs/screenshots/export-menu.png) |

| Contents rail, progress bar and scroll-spy |
|---|
| ![Contents rail and reading progress](docs/screenshots/contents.png) |

### Themes

19 themes, light and dark. [Details and larger previews](themes/README.md).

<table>
<tr><td align="center"><a href="themes/atom-one-light.jpg"><img src="themes/atom-one-light.jpg" alt="Atom One Light" width="260"></a><br><sub><b>Atom One Light</b></sub></td><td align="center"><a href="themes/atom-one-dark.jpg"><img src="themes/atom-one-dark.jpg" alt="Atom One Dark" width="260"></a><br><sub><b>Atom One Dark</b></sub></td><td align="center"><a href="themes/tokyo-night.jpg"><img src="themes/tokyo-night.jpg" alt="Tokyo Night" width="260"></a><br><sub><b>Tokyo Night</b></sub></td></tr>
<tr><td align="center"><a href="themes/tokyo-night-day.jpg"><img src="themes/tokyo-night-day.jpg" alt="Tokyo Night Day" width="260"></a><br><sub><b>Tokyo Night Day</b></sub></td><td align="center"><a href="themes/ayu-light.jpg"><img src="themes/ayu-light.jpg" alt="Ayu Light" width="260"></a><br><sub><b>Ayu Light</b></sub></td><td align="center"><a href="themes/github-dark.jpg"><img src="themes/github-dark.jpg" alt="GitHub Dark" width="260"></a><br><sub><b>GitHub Dark</b></sub></td></tr>
<tr><td align="center"><a href="themes/acario-light.jpg"><img src="themes/acario-light.jpg" alt="Acario Light" width="260"></a><br><sub><b>Acario Light</b></sub></td><td align="center"><a href="themes/solarized-light.jpg"><img src="themes/solarized-light.jpg" alt="Solarized Light" width="260"></a><br><sub><b>Solarized Light</b></sub></td><td align="center"><a href="themes/sepia.jpg"><img src="themes/sepia.jpg" alt="Sepia" width="260"></a><br><sub><b>Sepia</b></sub></td></tr>
<tr><td align="center"><a href="themes/nord.jpg"><img src="themes/nord.jpg" alt="Nord" width="260"></a><br><sub><b>Nord</b></sub></td><td align="center"><a href="themes/high-contrast.jpg"><img src="themes/high-contrast.jpg" alt="High Contrast" width="260"></a><br><sub><b>High Contrast</b></sub></td><td align="center"><a href="themes/paper-and-ink.jpg"><img src="themes/paper-and-ink.jpg" alt="Paper & Ink" width="260"></a><br><sub><b>Paper & Ink</b></sub></td></tr>
<tr><td align="center"><a href="themes/terminal-green.jpg"><img src="themes/terminal-green.jpg" alt="Terminal Green" width="260"></a><br><sub><b>Terminal Green</b></sub></td><td align="center"><a href="themes/terminal-green-light.jpg"><img src="themes/terminal-green-light.jpg" alt="Terminal Green Light" width="260"></a><br><sub><b>Terminal Green Light</b></sub></td><td align="center"><a href="themes/dark-botanical.jpg"><img src="themes/dark-botanical.jpg" alt="Dark Botanical" width="260"></a><br><sub><b>Dark Botanical</b></sub></td></tr>
<tr><td align="center"><a href="themes/emerald-editorial.jpg"><img src="themes/emerald-editorial.jpg" alt="Emerald Editorial" width="260"></a><br><sub><b>Emerald Editorial</b></sub></td><td align="center"><a href="themes/editorial-tri-tone.jpg"><img src="themes/editorial-tri-tone.jpg" alt="Editorial Tri-Tone" width="260"></a><br><sub><b>Editorial Tri-Tone</b></sub></td><td align="center"><a href="themes/pink-script.jpg"><img src="themes/pink-script.jpg" alt="Pink Script, After Hours" width="260"></a><br><sub><b>Pink Script, After Hours</b></sub></td></tr>
<tr><td align="center"><a href="themes/8-bit-orbit.jpg"><img src="themes/8-bit-orbit.jpg" alt="8-Bit Orbit" width="260"></a><br><sub><b>8-Bit Orbit</b></sub></td></tr>
</table>

## How a doc looks

```html
<script src="../dist/gloss.js" defer></script>
<main id="gloss">
  <script type="text/markdown" id="intro"># Title  $E=mc^2$</script>
  <figure data-gloss-figure id="arch" data-alt="Architecture">
    <template><!-- diagram-design <style> + <svg> --></template>
    <figcaption>Figure 1</figcaption>
  </figure>
</main>
<script type="application/json" id="gloss-comments">[]</script>
```
Everything is plain text an AI can write and edit. See [`skills/gloss/SKILL.md`](skills/gloss/SKILL.md) for the full authoring and revision workflow.

## Features

| | |
|---|---|
| Math | `$..$` and `$$..$$` via markdown-it + KaTeX (fonts bundled in `dist/katex/`, works offline) |
| Themes | 19: reading palettes (**GitHub Dark, Acario Light, Solarized Light, Sepia, Nord, High Contrast**), Atom One Light/Dark, Tokyo Night / Day, Ayu Light, plus eight ported from [frontend-slides](https://github.com/zarazhangrui/frontend-slides): **Paper & Ink, Emerald Editorial, Editorial Tri-Tone, Terminal Green Light** (light); **Terminal Green, Dark Botanical, Pink Script, 8-Bit Orbit** (dark). `"theme":"auto"` follows the OS using `lightTheme`/`darkTheme`; the toolbar select overrides per browser |
| Interaction | Icons everywhere, hover/press feedback, animated menu and sidebar, comment cards that slide in and out, a pulse on a new highlight, reading-progress bar, contents rail with scroll-spy (beside the text when there is room; otherwise a small tab on the left edge: move the cursor to the edge to peek at it, move right to hide it, click the tab or the toolbar button to keep it open at any width), scroll reveal. All off under reduced motion or `"animations": false` |
| Diagrams | diagram-design HTML/SVG imported with `gloss figure`; isolated in a shadow root |
| Tables | Wide tables use all the room between the contents rail and the window edge (and keep clear of the comment sidebar): centred on the reading column while they fit symmetrically, sliding toward the free side when wider. Beyond that they scroll sideways. Drag the edge of a header cell to resize a column (double-click or Home resets, arrow keys nudge); widths are remembered per document in your browser and never change the file or the markdown export |
| Comments | Select text → Comment. **Enter** adds it, **Shift+Enter** inserts a new line, **Esc** cancels. Sidebar with resolve / reopen / reply / **edit** / delete (replies are editable too; edited text is marked `edited`). Stored in the HTML as JSON |
| Addressed | The AI (or you) marks comments done; **Show addressed** toggles them |
| Save | **Best: `gloss serve`**, which saves every comment change straight into the original file in any browser (see above). Without it, in Chrome/Edge **autosave** (on by default) rewrites the comments block of the file you pick the first time; **Save ▾** offers *Save to a different file…* and an autosave switch; elsewhere Save downloads the file. `"autosave": false` turns autosave off |
| Export | **Export ▸ Download as .zip** (`doc.md` + `images/`), or `gloss export` to write the same files to a folder (default: next to the HTML) |

## CLI

```
gloss new <doc.html> [--title T] [--copy-runtime]
gloss figure <doc.html> --from <diagram.html> --id ID [--alt A] [--caption C] [--after BLOCK] [--scroll]
gloss comments <doc.html> [--all] [--json]
gloss resolve <doc.html> <id...> --note "..." [--by claude] [--reopen]
gloss export <doc.html> [--out DIR] [--format png|svg] [--name FILE.md] [--reveal]
gloss serve <doc.html|folder> [--port N] [--open]
gloss inline <doc.html> [-o out.html]
```
`export` drives headless Chrome through Playwright (system Chrome is used; falls back to Playwright's Chromium).
## Config (`<script type="application/json" id="gloss-config">`)
`theme`, `lightTheme`, `darkTheme`, `fonts` (default `true`; `false` never loads web fonts), `animations`, `progress`, `toc`, `scrollReveal`, `autosave` (all default `true`), `imageFormat` (`png` default, or `svg`), `imageDir` (`images`), `exportDir` (`.`), `mdName`, `author`, `katexCss`, `reveal`.

## Notes and limits
- **Autosave and Save need the File System Access API** (Chrome/Edge). The first write asks you to pick the file, and the browser may ask again for permission in a later session; that prompt needs a click or keypress, so autosave waits for your next edit (or a click on Save) rather than interrupting you. Safari/Firefox cannot write files: nothing is saved automatically there and **Save** downloads the file for you to replace the original. If you cancel the picker, autosave stays off until you click Save.
- **The remembered save file.** The browser remembers the file you picked, so later saves and autosaves go there silently, and the Save button's tooltip names it. If you picked a different file by mistake (for example a copy in Downloads), use **Save ▾ → Save to a different file…** and choose the original. A remembered file that can no longer be used makes Save ask again instead of downloading.
- **Exported figures** are PNG by default (2x, so they stay sharp), named `fig<N>-<id>` in document order: `images/fig1-architecture.png`, `images/fig2-flow.png`. Set `"imageFormat": "svg"` (or `gloss export --format svg`) for vector files whose text stays selectable and readable by tools. Copy markdown uses the same names.
- **Page icon.** A document without its own `<link rel="icon">` gets a default Gloss icon (a page with a highlight and a comment bubble) in the browser tab. It is added to the live page only, never saved into the file; add your own icon link to override it.
- **Links** that leave the page (web, mail, other files, links inside diagrams) open in a new tab with `rel="noopener noreferrer"`; `#section` links scroll in place. This is applied when the page is shown and never written to the file or the markdown export.
- **Moving or copying a document.** A document loads its runtime from the `<script src>` path in the file. Saving or downloading a copy rewrites that path to a full one so the copy still opens; if you move files by hand, fix the path or run `gloss inline doc.html` for a self-contained file. A document whose runtime cannot be found shows a message saying so instead of a blank page.
- Each write reads the file first, merges comments by id, and replaces only the comments block, so changes the AI made to the document meanwhile are kept. If the file changes between that read and the write (the AI saved at the same moment), it reads again before writing.
- Saving reads the current file, merges comments by id (so AI resolutions made while the tab was open are kept), and replaces only the comments block. Without file access (download fallback over `file://`) it falls back to the page's own serialisation of the source, which normalises attribute syntax but keeps content.
- **Opening Finder:** `gloss export --reveal` (or `"reveal": true` in config) selects the exported `.md` in Finder (`open -R`; Explorer/`xdg-open` elsewhere).
- **Export ▸ Download as .zip** gives `doc.zip` containing `doc.md` and an `images/` folder; it works in every browser and lands in your Downloads folder. **Copy markdown** puts the markdown on the clipboard.
- The four ported themes load their fonts from Google Fonts only while that theme is selected; offline (or with `"fonts": false`) they fall back to system serif/sans/mono stacks.
- Diagram fonts (Google Fonts in diagram-design output) need network; offline they fall back to system fonts. Exported images (PNG or SVG) cannot load web fonts, so diagram text in them uses system fonts.
- Comments anchor by quoted text within a block. If a revision removes the text, the comment shows as *orphaned* rather than being lost.
- Theme and sidebar preferences are stored in `localStorage` (shared across `file://` docs); the theme choice is also mirrored in a cookie so a served doc on another port remembers it.

## Develop / test
To release a new version, see [RELEASE.md](RELEASE.md).

```
npm run typecheck   # tsc, strict: src/ (browser runtime, CLI, server) and tests/
npm run build       # esbuild: src/index.ts -> dist/gloss.js, src/cli.ts (+ server) -> dist/cli.mjs
npm test            # typecheck, build, then the Playwright suite (system Chrome; GLOSS_BUNDLED=1 for Playwright's Chromium)
```
Building and running the scripts needs Node 22.18 or newer (they are TypeScript files run directly); using the installed plugin only needs Node 18. `bin/gloss.mjs` is a thin shim over `dist/cli.mjs`.
