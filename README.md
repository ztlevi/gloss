# Gloss

*A gloss is a note written in the margin.* That is the loop this tool is built around: an AI writes the page, you annotate it, the AI answers the notes.

AI-authored documents as **one HTML file**: markdown + KaTeX math + diagram-design figures, themes, selection comments that live in the file, and export to plain markdown + images.

```
npm install && npm run build && npm link   # dist/gloss.js (+ dist/katex/); puts `gloss` on your PATH
gloss new docs/a.html --title "My doc"
open docs/a.html
```
Try `examples/demo.html` (open comment, addressed comment, math, code, a diagram).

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
| Themes | 14: Atom One Light/Dark, Tokyo Night / Day, Ayu Light, plus ten ported from [frontend-slides](https://github.com/zarazhangrui/frontend-slides) and a deck: **Paper & Ink, Emerald Editorial, Editorial Tri-Tone, BlockFrame** (light); **Terminal Green, Dark Botanical, Pink Script, 8-Bit Orbit, Cosmic Violet** (dark). Palette + fonts + doc-friendly touches. `"theme":"auto"` follows the OS using `lightTheme`/`darkTheme`; the toolbar select overrides per browser |
| Interaction | Icons everywhere, hover/press feedback, animated menu and sidebar, comment cards that slide in and out, a pulse on a new highlight, reading-progress bar, floating contents rail with scroll-spy, scroll reveal. All off under reduced motion or `"animations": false` |
| Diagrams | diagram-design HTML/SVG imported with `gloss figure`; isolated in a shadow root |
| Comments | Select text → 💬 Comment. Sidebar with resolve / reopen / reply / delete. Stored in the HTML as JSON |
| Addressed | The AI (or you) marks comments done; **Show addressed** toggles them |
| Save | Toolbar **Save** rewrites only the comments block of the real file (Chrome/Edge). Elsewhere it downloads the file |
| Export | **Export ▸ Download as .zip** (`doc.md` + `images/`), or `gloss export` to write the same files to a folder (default: next to the HTML) |

## CLI

```
gloss new <doc.html> [--title T] [--copy-runtime]
gloss figure <doc.html> --from <diagram.html> --id ID [--alt A] [--caption C] [--after BLOCK] [--scroll]
gloss comments <doc.html> [--all] [--json]
gloss resolve <doc.html> <id...> --note "..." [--by claude] [--reopen]
gloss export <doc.html> [--out DIR] [--format svg|png] [--name FILE.md] [--reveal]
gloss inline <doc.html> [-o out.html]
```
`export` drives headless Chrome through Playwright (system Chrome is used; falls back to Playwright's Chromium).
### Install the skill (Claude Code)

**From GitHub (recommended):** the repo is a Claude Code plugin marketplace.
```
/plugin marketplace add ztlevi/gloss
/plugin install gloss@gloss
```
Restart Claude Code; the `gloss` skill then triggers when you ask for an HTML doc or to address its comments. Everything works out of the box except `gloss export`, which needs `playwright-core`: if it asks, run `npm install --omit=dev` in the installed plugin folder (`~/.claude/plugins/cache/gloss/gloss/<version>`). For a private repo, Claude Code uses your normal git credentials (set `GITHUB_TOKEN` for background updates). Update later with `/plugin marketplace update gloss`.

**From a local checkout (for development):**
```
cd path/to/gloss && npm install && npm run build && npm link     # builds dist/gloss.js, puts `gloss` on PATH
mkdir -p ~/.claude/skills && ln -s "$PWD/skills/gloss" ~/.claude/skills/gloss
```
For one project only, link into that project's `.claude/skills/gloss` instead.

`dist/` is committed so installs work without a build; run `npm run build` and commit `dist/` after changing `src/` (`npm run check:dist` fails if the committed build is stale).

## Config (`<script type="application/json" id="gloss-config">`)
`theme`, `lightTheme`, `darkTheme`, `fonts` (default `true`; `false` never loads web fonts), `animations`, `progress`, `toc`, `scrollReveal` (all default `true`), `imageFormat` (`svg`|`png`), `imageDir` (`images`), `exportDir` (`.`), `mdName`, `author`, `katexCss`, `reveal`.

## Notes and limits
- **Save needs the File System Access API** (Chrome/Edge). Safari/Firefox download the file and you replace the original. The first Save asks you to pick the file once; the handle is remembered.
- Saving reads the current file, merges comments by id (so AI resolutions made while the tab was open are kept), and replaces only the comments block. Without file access (download fallback over `file://`) it falls back to the page's own serialisation of the source, which normalises attribute syntax but keeps content.
- **Opening Finder:** `gloss export --reveal` (or `"reveal": true` in config) selects the exported `.md` in Finder (`open -R`; Explorer/`xdg-open` elsewhere).
- **Export ▸ Download as .zip** gives `doc.zip` containing `doc.md` and an `images/` folder; it works in every browser and lands in your Downloads folder. **Copy markdown** puts the markdown on the clipboard.
- The four ported themes load their fonts from Google Fonts only while that theme is selected; offline (or with `"fonts": false`) they fall back to system serif/sans/mono stacks.
- Diagram fonts (Google Fonts in diagram-design output) need network; offline they fall back to system fonts. PNG export rasterises the SVG without web fonts.
- Comments anchor by quoted text within a block. If a revision removes the text, the comment shows as *orphaned* rather than being lost.
- Theme and sidebar preferences are stored in `localStorage` (shared across `file://` docs).

## Develop / test
```
npm test        # builds, then runs the Playwright suite (69 tests) (system Chrome; GLOSS_BUNDLED=1 for Playwright's Chromium)
```
