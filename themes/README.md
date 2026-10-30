# Themes

Gloss ships 19 themes. Pick one from the palette menu in the toolbar, or set it for a document:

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

### Acario Light

`acario-light` · System UI fonts

A light mint-green theme: pale green page and panels, near-black text, saturated red headings; colours from the doom-acario-light editor theme by gagbo (doom-themes, MIT).

![Acario Light theme](./acario-light.jpg)

### Solarized Light

`solarized-light` · System UI fonts

Low-glare cream page and muted ink, gentle on the eyes in long reading sessions (text colours darkened slightly from stock Solarized to keep contrast above 4.5:1).

![Solarized Light theme](./solarized-light.jpg)

### Sepia

`sepia` · System serif

Warm e-reader paper with a serif body at 18px and a generous line height.

![Sepia theme](./sepia.jpg)

### High Contrast

`high-contrast` · System UI fonts

Pure black on white with a strong blue accent, for accessibility, projectors and bright rooms.

![High Contrast theme](./high-contrast.jpg)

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

### Terminal Green Light

`terminal-green-light` · JetBrains Mono

The terminal look on a pale green page: monospace type, `#` heading markers and a blinking cursor, in dark green on light.

![Terminal Green Light theme](./terminal-green-light.jpg)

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

### GitHub Dark

`github-dark` · System UI fonts

GitHub's dark markdown palette with a blue accent.

![GitHub Dark theme](./github-dark.jpg)

### Nord

`nord` · System UI fonts

Cool, soft-contrast arctic dark that avoids the glare of near-black pages.

![Nord theme](./nord.jpg)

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
