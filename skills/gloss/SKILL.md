---
name: gloss
description: Write, revise and export documents as a single HTML file (Gloss). Use when asked to write a doc/design/report as HTML, to revise a Gloss doc from reviewer comments, to add diagrams (diagram-design) to a doc, or to export a Gloss doc to markdown. Docs support markdown, KaTeX math, themes, selection comments that persist in the file, and export to .md + images.
---

# Gloss docs

A Gloss doc is one `.html` file: markdown blocks + figures + a JSON comment store, rendered by `gloss.js`.
Humans read it in a browser, select text to comment, and click Save. You read those comments, revise, and mark them done.

The skill and the tool share one name: **`gloss`** (skill `gloss`, command `gloss`, runtime `gloss.js`, package `gloss`).
Run the CLI as `gloss` when `command -v gloss` succeeds. Otherwise write `node <root>/bin/gloss.mjs` wherever this guide says `gloss`. `<root>` is the Gloss checkout or the installed plugin: two directories above this skill's **real** path. The skill is often a symlink or lives in the plugin cache, so resolve it first (`readlink -f` the skill directory; a plugin install is under `~/.claude/plugins/cache/gloss/gloss/<version>`).

No setup is needed for `new`, `figure`, `comments`, `resolve` and `inline`, and the runtime `<root>/dist/gloss.js` is committed. Only `gloss export` needs `playwright-core`: if it says that is missing, run `npm install --omit=dev` once in `<root>`. When developing from a checkout, `npm run build` rebuilds the runtime.

## 1. Create

```
gloss new docs/design.html --title "Design: Foo"
```
Creates a doc whose `<script src>` points at `<repo>/dist/gloss.js` by relative path (`--copy-runtime` copies it next to the doc instead).

## 2. Write content

Prose goes in markdown blocks inside `<main id="gloss">`. **Every block needs a stable, unique `id`.** Comments anchor to it.

```html
<script type="text/markdown" id="background">
## Background
Inline math $a^2 + b^2 = c^2$ and display math:

$$\sum_{i=1}^n i = \frac{n(n+1)}{2}$$

```python
print("fenced code is highlighted")
```
</script>
```

Rules:
- Math is `$...$` / `$$...$$` (KaTeX). Tables, task lists, fenced code are GFM.
- A literal `</script>` cannot appear inside a block; write `<\/script>`.
- Indentation of the whole block is stripped, so you may indent for readability.
- Split long docs into several blocks by section (`id="background"`, `id="design"`). Do not put the whole doc in one block: comments, diffs and orphan detection work per block.
- Never reuse or rename an id of a block that has comments. If you must move content, keep the id on the block that still holds the commented text.
- Tables are plain GFM pipe tables; wide ones are fine (readers can scroll them and resize columns), so prefer one clear table over splitting a wide comparison into several.
- Other raw HTML directly under `<main>` is allowed and passes through to the markdown export verbatim.

Config (optional) lives in `<script type="application/json" id="gloss-config">`:

| key | default | meaning |
|---|---|---|
| `theme` | `auto` | `auto` or a theme id |
| `lightTheme` / `darkTheme` | `atom-one-light` / `tokyo-night` | used by `auto` (follows OS setting) |
| `imageFormat` | `png` | `png` (default, 2x) or `svg` for exported figures; `gloss export --format` overrides it |
| `imageDir` | `images` | image folder, relative to the markdown file |
| `exportDir` | `.` | where `.md` goes, relative to the html (default: same folder) |
| `mdName` | `<html name>.md` | markdown file name |
| `author` | `You` | name on comments added in the browser |
| `fonts` | `true` | `false` stops themes from loading Google Fonts (system fallbacks are used) |
| `animations` | `true` | `false` turns off every animation (also automatic under the OS reduced-motion setting) |
| `progress` | `true` | reading-progress bar under the toolbar |
| `toc` | `true` | floating contents rail built from h2/h3 (wide screens, needs 2+ headings) |
| `scrollReveal` | `true` | blocks fade up as they scroll into view |
| `autosave` | `true` | save comment changes into the file automatically; `false` means Save only |

Themes (19): light `atom-one-light`, `solarized-light` (low-glare cream, long reading), `sepia` (warm serif e-reader), `acario-light` (cool white, red headings), `high-contrast` (black on white), `tokyo-night-day`, `ayu-light`, `terminal-green-light` (monospace, pale green), `paper-and-ink` (serif essay), `emerald-editorial` (navy/emerald magazine), `editorial-tri-tone` (cream, burgundy, section markers); dark `atom-one-dark`, `github-dark`, `nord` (soft arctic), `tokyo-night`, `terminal-green` (monospace), `dark-botanical` (elegant serif), `pink-script` (late-night editorial), `8-bit-orbit` (pixel arcade). For long documents prefer `atom-one-light`, `solarized-light` or `sepia`; reserve the stylised themes for short pieces whose tone calls for them. Most load a web font only while selected; the reading palettes use system fonts only.

## 3. Diagrams (diagram-design)

1. Use the **diagram-design** skill to produce the diagram as an HTML file (save it anywhere, e.g. `/tmp/arch.html`).
2. Import it:
   ```
   gloss figure docs/design.html --from /tmp/arch.html --id arch \
     --alt "Request flow" --caption "Figure 1. Request flow" [--after background]
   ```
   Without `--after` the figure is appended at the end of `<main>`; move the `<figure>` block if you need another position.
3. Ids are unique across blocks and figures; the exported image is named `fig<N>-<id>`: N is the figure's position in the document, then the id (`images/fig1-arch.png`). A figure without an id is just `fig<N>`.

The importer copies the diagram's `<style>`/`<link>` and `<svg>` into a `<figure data-gloss-figure>` with a `<template>`; the runtime renders it isolated in a shadow root, and the export bakes the CSS into a standalone SVG (with its background). To revise a diagram: regenerate the file and delete the old `<figure>` before re-importing with the same id. Add `--scroll` to keep the diagram at its native width with horizontal scrolling instead of shrinking to the page.

## 3b. Let the human review it: `gloss serve` (recommended)

When a person is going to read the doc and leave comments, serve it instead of handing over a file path:

```
gloss serve docs/design.html --open     # run it in the background; leave it running
```
- It listens only on `127.0.0.1` and prints `Open: http://127.0.0.1:<port>/design.html?k=<key>`. Give the user that URL. The `k=` value is a one-time key for this run: pass the URL on, but do not post it anywhere else, and do not write it into files.
- Every comment the human makes is saved into the original `.html` within a second (any browser, no picker). Read them with `gloss comments`, resolve them with `gloss resolve`: the open page picks up your resolves live, and reloads itself if you change the document text (or shows a banner if the human has unsaved work).
- Re-run `gloss comments` before each round: new or edited comments may have arrived while you worked.
- There is no option to listen on other interfaces, by design. If the person is on another machine, tell them to use an SSH tunnel (`ssh -L 4727:127.0.0.1:4727 <host>`).
- Stop the server when the review is over (kill the background process / Ctrl-C). A folder works too (`gloss serve docs/`).
- Serve only documents you trust: a Gloss doc can contain scripts like any HTML file.

## 4. Revision round (reading comments)

```
gloss comments docs/design.html          # open comments, with the best-matching source paragraph
gloss comments docs/design.html --all    # include addressed ones
gloss comments docs/design.html --json
```
Each comment: `id`, `anchor.block` (block id), `anchor.quote` (the selected rendered text), `body`, `replies`. The human can edit a comment after posting it: `edited` (an ISO time) is then set and `body` holds the latest text, which is the one to address; `gloss comments` marks these `(edited by the author after posting)`.
A comment with no quote targets a whole figure.

For each open comment:
1. Edit the block named by `anchor.block` to address it (or reply in your final summary if it needs a human decision; then leave it open).
2. Mark it done with a short note saying what changed:
   ```
   gloss resolve docs/design.html c_abc123 --note "Added rollout steps to the Plan section."
   ```
   (`--by` defaults to `claude`; `--reopen` undoes it.) Several ids can be given at once.

Rules:
- **Never delete comments or edit other people's comment text.** Only change status via `resolve`.
- If your edit removes the quoted text, resolve the comment anyway; otherwise it shows as "orphaned".
- Addressed comments are hidden in the browser until the reader toggles **Show addressed**; they keep your note.
- The human's comment changes are saved into the file automatically, by `gloss serve` (any browser) or, when the file is opened directly, by the browser (Chrome/Edge, after a one-time file permission), always with a read-modify-write merge. It is therefore safe for the human to have the tab open while you edit the file: your text changes and `resolve` results are kept. They need to reload to see your text changes. Re-run `gloss comments` before you start, since new or edited comments may have arrived while you worked.

## 5. Export to markdown

```
gloss export docs/design.html                    # docs/design.md + docs/images/fig1-*.png
gloss export docs/design.html --out build --format png --name README.md
```
Markdown blocks are copied verbatim (math stays `$...$`), figures become `![alt](images/fig1-id.png)` + italic caption, comments are never exported. Default output folder is the html's own folder.
Humans use **Export ▸ Download as .zip** in the toolbar (same layout: `doc.md` + `images/`, delivered to their Downloads folder). Folder output is the CLI's job.

## 6. Offline single file

```
gloss inline docs/design.html -o docs/design.standalone.html
```
Embeds the runtime and KaTeX fonts so the file works anywhere with no sibling files. Use it before sending a document to someone or moving it out of the repo: a normal document finds its runtime through the relative `<script src>` path and shows a "runtime did not load" message if that path is wrong.

## Checklist before handing a doc to the user
- Open `gloss export` once: it fails loudly if the runtime throws.
- Every block and figure has a unique id; no `</script>` inside blocks.
- Open comments are either resolved with a note or answered in your summary.
