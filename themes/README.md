# Themes

Gloss ships 14 themes. Pick one from the palette menu in the toolbar, or set it for a document:

```json
<script type="application/json" id="gloss-config">
{ "theme": "paper-and-ink" }
</script>
```

`"theme": "auto"` follows the operating system using `lightTheme` and `darkTheme` (defaults `atom-one-light` and `tokyo-night`). A reader's toolbar choice overrides the document's setting in their browser only. Themes with web fonts load them from Google Fonts only while selected, and fall back to system fonts offline or with `"fonts": false`.

Eight of the themes are adapted from [frontend-slides](https://github.com/zarazhangrui/frontend-slides) (palette, fonts and a few document-friendly touches; slide layouts are not used). Screenshots are generated from `examples/demo.html` with `npm run screenshots`.

## Light

### Atom One Light

`atom-one-light` · System UI fonts

Neutral, familiar editor palette. A safe default for technical docs.

![Atom One Light theme](./atom-one-light.jpg)

### Tokyo Night Day

`tokyo-night-day` · System UI fonts

Soft blue-grey daylight variant of Tokyo Night.

![Tokyo Night Day theme](./tokyo-night-day.jpg)

### Ayu Light

`ayu-light` · System UI fonts

Clean white with a warm orange accent.

![Ayu Light theme](./ayu-light.jpg)

### Paper & Ink

`paper-and-ink` · Cormorant Garamond, Source Serif 4

Literary: warm paper, crimson accent, drop cap, pull-quote blockquotes, double rules.

![Paper & Ink theme](./paper-and-ink.jpg)

### Emerald Editorial

`emerald-editorial` · Bodoni Moda, Manrope

Magazine: navy ink on paper, emerald bands, double-rule headings.

![Emerald Editorial theme](./emerald-editorial.jpg)

### Editorial Tri-Tone

`editorial-tri-tone` · Bricolage Grotesque, Instrument Serif

Cream page with burgundy, butter and pink; numbered § section markers.

![Editorial Tri-Tone theme](./editorial-tri-tone.jpg)

### BlockFrame

`block-frame` · Inter, Space Grotesk

Neobrutalist: chunky black borders, hard shadows, yellow title block.

![BlockFrame theme](./block-frame.jpg)

## Dark

### Atom One Dark

`atom-one-dark` · System UI fonts

The classic dark editor palette.

![Atom One Dark theme](./atom-one-dark.jpg)

### Tokyo Night

`tokyo-night` · System UI fonts

Deep blue-violet night palette.

![Tokyo Night theme](./tokyo-night.jpg)

### Terminal Green

`terminal-green` · JetBrains Mono

All monospace, green on GitHub-dark, `#` heading markers and a blinking caret.

![Terminal Green theme](./terminal-green.jpg)

### Dark Botanical

`dark-botanical` · Cormorant, IBM Plex Sans

Elegant: near-black with warm gold and pink glows.

![Dark Botanical theme](./dark-botanical.jpg)

### Pink Script, After Hours

`pink-script` · DM Serif Display, Inter

Late-night editorial: black, hot pink, film grain and a hairline frame.

![Pink Script, After Hours theme](./pink-script.jpg)

### 8-Bit Orbit

`8-bit-orbit` · Tektur, Chakra Petch, Space Mono

Pixel arcade: neon on navy, hard pixel shadows, dashed rails.

![8-Bit Orbit theme](./8-bit-orbit.jpg)

### Cosmic Violet

`cosmic-violet` · System UI fonts

Grid and twinkling stars, gradient headings, code panels with traffic-light dots (from a dark slide deck).

![Cosmic Violet theme](./cosmic-violet.jpg)
