// Each theme is a flat set of CSS custom properties applied under :root[data-theme="<id>"].
// fonts: { heading, body, mono, google } where google is a CSS2 URL loaded only while the theme is active.
// css: extra rules; `&` stands for :root[data-theme="<id>"]. Keep them decorative: no changes to text flow or width.
import type { GlossConfig, Theme } from './types/doc.ts';

const t = (label: string, dark: boolean, v: Record<string, string>, extra: Partial<Theme> = {}): Theme => ({ label, dark, v, ...extra });

const SYS_SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif';
const SYS_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SYS_SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const gf = (families: string[]) => `https://fonts.googleapis.com/css2?${families.map((f) => 'family=' + f).join('&')}&display=swap`;

const MONO_FONTS = {
  heading: `"JetBrains Mono", ${SYS_MONO}`, body: `"JetBrains Mono", ${SYS_MONO}`, mono: `"JetBrains Mono", ${SYS_MONO}`,
  google: gf(['JetBrains+Mono:ital,wght@0,400;0,700;1,400']),
};
// markdown-style headings and a blinking cursor; shared by the dark and light terminal themes
const TERMINAL_CSS = `
& .gl-md { --gl-measure: none; }   /* monospace is wide: use the whole column */
& body { font-size: 15px; line-height: 1.75; }
& .gl-md h1::before { content: "# "; color: var(--gl-accent); }
& .gl-md h2::before { content: "## "; color: var(--gl-accent); }
& .gl-md h3::before { content: "### "; color: var(--gl-accent); }
& .gl-md h1::after { content: "\\258C"; color: var(--gl-accent); margin-left: .2em; animation: gl-blink 1.1s steps(1) infinite; }
@keyframes gl-blink { 50% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { & .gl-md h1::after { animation: none; } }
& .gl-md h2 { border-bottom: 1px dashed var(--gl-border); }
& .gl-md a { text-decoration: underline; text-underline-offset: 3px; }
& .gl-md code { color: var(--gl-accent); }
& .gl-md pre code { color: inherit; }`;

export const THEMES: Record<string, Theme> = {
  'atom-one-light': t('Atom One Light', false, {
    bg: '#fafafa', fg: '#383a42', muted: '#696c77', accent: '#4078f2', border: '#e0e0e2', surface: '#f0f0f1', codebg: '#f0f0f1',
    mark: 'rgba(255,214,102,.45)', 'hl-keyword': '#a626a4', 'hl-string': '#4d9b4c', 'hl-number': '#986801', 'hl-comment': '#a0a1a7',
    'hl-function': '#4078f2', 'hl-type': '#c18401', 'hl-attr': '#e45649',
  }),
  'atom-one-dark': t('Atom One Dark', true, {
    bg: '#282c34', fg: '#abb2bf', muted: '#8e939c', accent: '#61afef', border: '#3e4451', surface: '#21252b', codebg: '#21252b',
    mark: 'rgba(229,192,123,.30)', 'hl-keyword': '#c678dd', 'hl-string': '#98c379', 'hl-number': '#d19a66', 'hl-comment': '#5c6370',
    'hl-function': '#61afef', 'hl-type': '#e5c07b', 'hl-attr': '#e06c75',
  }),
  'tokyo-night': t('Tokyo Night', true, {
    bg: '#1a1b26', fg: '#c0caf5', muted: '#7f839e', accent: '#7aa2f7', border: '#2f334d', surface: '#16161e', codebg: '#16161e',
    mark: 'rgba(224,175,104,.28)', 'hl-keyword': '#bb9af7', 'hl-string': '#9ece6a', 'hl-number': '#ff9e64', 'hl-comment': '#565f89',
    'hl-function': '#7aa2f7', 'hl-type': '#2ac3de', 'hl-attr': '#73daca',
  }),
  'tokyo-night-day': t('Tokyo Night Day', false, {
    bg: '#e1e2e7', fg: '#3760bf', muted: '#536297', accent: '#2e7de9', border: '#c4c8da', surface: '#eaebef', codebg: '#e9eaee',
    mark: 'rgba(143,94,21,.25)', 'hl-keyword': '#9854f1', 'hl-string': '#587539', 'hl-number': '#b15c00', 'hl-comment': '#848cb5',
    'hl-function': '#2e7de9', 'hl-type': '#007197', 'hl-attr': '#387068',
  }),
  'ayu-light': t('Ayu Light', false, {
    bg: '#fcfcfc', fg: '#5c6166', muted: '#656a71', accent: '#d07533', border: '#e7e8e9', surface: '#f3f4f5', codebg: '#f3f4f5',
    mark: 'rgba(255,204,102,.45)', 'hl-keyword': '#d07533', 'hl-string': '#6f9500', 'hl-number': '#a37acc', 'hl-comment': '#abb0b6',
    'hl-function': '#b68237', 'hl-type': '#399ee6', 'hl-attr': '#55b4d4',
  }),
  // ---- reading palettes: familiar markdown/editor schemes, system fonts only ----
  'github-dark': t('GitHub Dark', true, {
    bg: '#0d1117', fg: '#e6edf3', muted: '#8d96a0', accent: '#4493f8', border: '#30363d', surface: '#161b22', codebg: '#161b22',
    mark: 'rgba(187,128,9,.40)', 'hl-keyword': '#ff7b72', 'hl-string': '#a5d6ff', 'hl-number': '#79c0ff', 'hl-comment': '#8b949e',
    'hl-function': '#d2a8ff', 'hl-type': '#ffa657', 'hl-attr': '#7ee787',
  }),
  // Acario Light: colours from doom-themes' doom-acario-light (gagbo, MIT): red headings as in its markdown-mode, and the light mint-green of its mode-line carried through the page, toolbar and panels.
  'acario-light': t('Acario Light', false, {
    bg: '#F3F8F5', fg: '#0F1019', muted: '#505A62', accent: '#1F55A0', border: '#B9D3CB', surface: '#D3E8E1', codebg: '#E2EFEA',
    mark: 'rgba(0,155,124,.26)', 'hl-keyword': '#D70000', 'hl-string': '#005F00', 'hl-number': '#C25400', 'hl-comment': '#505A62',
    'hl-function': '#946F00', 'hl-type': '#1F55A0', 'hl-attr': '#007687',
  }, {
    css: `
& .gl-md h1, & .gl-md h2 { color: #D70000; }
& .gl-md h3 { color: var(--gl-accent); }
& .gl-md blockquote { border-left-color: var(--gl-accent); background: color-mix(in srgb, #C9E6DD 60%, transparent); }`,
  }),
  'solarized-light': t('Solarized Light', false, {
    bg: '#fdf6e3', fg: '#475b62', muted: '#526469', accent: '#1f78b8', border: '#e4dcc3', surface: '#eee8d5', codebg: '#eee8d5',
    mark: 'rgba(181,137,0,.30)', 'hl-keyword': '#6b7a00', 'hl-string': '#1d7a73', 'hl-number': '#c1440f', 'hl-comment': '#657b83',
    'hl-function': '#1f78b8', 'hl-type': '#8f6900', 'hl-attr': '#c42b75',
  }),
  'sepia': t('Sepia', false, {
    bg: '#f4ecd8', fg: '#3b2f23', muted: '#6b5a47', accent: '#8a4b12', border: '#dccfb4', surface: '#ebe0c6', codebg: '#ebe0c6',
    mark: 'rgba(214,160,40,.38)', 'hl-keyword': '#8b2f1f', 'hl-string': '#3d6b2f', 'hl-number': '#8a4b12', 'hl-comment': '#7a6a55',
    'hl-function': '#2d5a8a', 'hl-type': '#6b3f8a', 'hl-attr': '#9a4a1a',
  }, {
    fonts: { heading: SYS_SERIF, body: SYS_SERIF, mono: SYS_MONO },
    css: `
& body { font-size: 18px; line-height: 1.7; }`,
  }),
  'nord': t('Nord', true, {
    bg: '#2e3440', fg: '#d8dee9', muted: '#a7b1c2', accent: '#88c0d0', border: '#434c5e', surface: '#3b4252', codebg: '#3b4252',
    mark: 'rgba(235,203,139,.28)', 'hl-keyword': '#81a1c1', 'hl-string': '#a3be8c', 'hl-number': '#d08770', 'hl-comment': '#8f9bb3',
    'hl-function': '#88c0d0', 'hl-type': '#8fbcbb', 'hl-attr': '#ebcb8b',
  }),
  'high-contrast': t('High Contrast', false, {
    bg: '#ffffff', fg: '#000000', muted: '#404040', accent: '#0033cc', border: '#595959', surface: '#f2f2f2', codebg: '#f2f2f2',
    mark: 'rgba(255,214,0,.55)', 'hl-keyword': '#b00020', 'hl-string': '#00601e', 'hl-number': '#7a3b00', 'hl-comment': '#4d4d4d',
    'hl-function': '#0033cc', 'hl-type': '#6a1b9a', 'hl-attr': '#a01800',
  }),
  // ---- ported from zarazhangrui/frontend-slides (STYLE_PRESETS.md + bold-template-pack) ----
  'paper-and-ink': t('Paper & Ink', false, {
    bg: '#faf9f7', fg: '#1a1a1a', muted: '#5c5a56', accent: '#c41e3a', border: '#e2ddd3', surface: '#f1eee8', codebg: '#f1eee8',
    mark: 'rgba(230,190,90,.38)', 'hl-keyword': '#c41e3a', 'hl-string': '#2f6b45', 'hl-number': '#8f5410', 'hl-comment': '#7d786f',
    'hl-function': '#1f4e8c', 'hl-type': '#7a3e8c', 'hl-attr': '#a3441c',
  }, {
    fonts: {
      heading: `"Cormorant Garamond", ${SYS_SERIF}`, body: `"Source Serif 4", ${SYS_SERIF}`, mono: SYS_MONO,
      google: gf(['Cormorant+Garamond:ital,wght@0,500;0,600;1,400', 'Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400']),
    },
    css: `
& body { font-size: 17.5px; }
& .gl-md h1 { font-size: 2.7em; font-weight: 600; letter-spacing: -.01em; }
& .gl-md h2 { font-size: 1.85em; font-weight: 600; border-bottom: 3px double var(--gl-border); }
& .gl-md h3 { font-size: 1.4em; font-weight: 600; }
& #gloss > .gl-md:first-of-type > p:first-of-type::first-letter { font-family: var(--gl-font-heading); float: left; font-size: 3.6em; line-height: .82; padding: .06em .1em 0 0; color: var(--gl-accent); font-weight: 600; }
& .gl-md blockquote { font-family: var(--gl-font-heading); font-style: italic; font-size: 1.3em; line-height: 1.45; color: var(--gl-fg); border-left: 3px solid var(--gl-accent); padding-left: 1.1em; }`,
  }),
  'terminal-green': t('Terminal Green', true, {
    bg: '#0d1117', fg: '#c9d1d9', muted: '#8b949e', accent: '#39d353', border: '#30363d', surface: '#161b22', codebg: '#161b22',
    mark: 'rgba(57,211,83,.22)', 'hl-keyword': '#ff7b72', 'hl-string': '#a5d6ff', 'hl-number': '#79c0ff', 'hl-comment': '#8b949e',
    'hl-function': '#d2a8ff', 'hl-type': '#ffa657', 'hl-attr': '#7ee787',
  }, {
    fonts: MONO_FONTS,
    css: TERMINAL_CSS,
  }),
  'terminal-green-light': t('Terminal Green Light', false, {
    bg: '#f4f8f2', fg: '#1f2a22', muted: '#53615a', accent: '#1a7f37', border: '#cbdcc9', surface: '#e6efe3', codebg: '#e6efe3',
    mark: 'rgba(26,127,55,.20)', 'hl-keyword': '#cf222e', 'hl-string': '#0a3069', 'hl-number': '#0550ae', 'hl-comment': '#59636e',
    'hl-function': '#8250df', 'hl-type': '#953800', 'hl-attr': '#116329',
  }, {
    fonts: MONO_FONTS,
    css: TERMINAL_CSS,
  }),
  'dark-botanical': t('Dark Botanical', true, {
    bg: '#0f0f0f', fg: '#e8e4df', muted: '#9a9590', accent: '#d4a574', border: '#2b2825', surface: '#181716', codebg: '#181716',
    mark: 'rgba(212,165,116,.28)', 'hl-keyword': '#e8b4b8', 'hl-string': '#c9b896', 'hl-number': '#d4a574', 'hl-comment': '#7a746d',
    'hl-function': '#e3c08f', 'hl-type': '#b9a7d6', 'hl-attr': '#e8b4b8',
  }, {
    fonts: {
      heading: `Cormorant, ${SYS_SERIF}`, body: `"IBM Plex Sans", ${SYS_SANS}`, mono: SYS_MONO,
      google: gf(['Cormorant:ital,wght@0,500;0,600;1,500', 'IBM+Plex+Sans:wght@300;400;500']),
    },
    css: `
& body { background: transparent; font-size: 16.5px; font-weight: 300; }
& body::before { content: ""; position: fixed; inset: 0; z-index: -1; pointer-events: none; filter: blur(24px);
  background: radial-gradient(42vmax 42vmax at 92% 6%, rgba(232,180,184,.15), transparent 70%), radial-gradient(48vmax 48vmax at 4% 96%, rgba(212,165,116,.13), transparent 70%); }
@media print { & body::before { display: none; } }
& .gl-md h1 { font-size: 2.8em; font-weight: 500; border-bottom: 1px solid var(--gl-accent); padding-bottom: .25em; }
& .gl-md h2 { font-size: 1.9em; font-weight: 500; border-bottom: 0; }
& .gl-md h3 { font-size: 1.45em; font-style: italic; font-weight: 500; color: var(--gl-accent); }
& .gl-md strong { font-weight: 500; color: var(--gl-fg); }`,
  }),
  // ---- bold-pack templates from zarazhangrui/frontend-slides, reading-friendly variants ----
  'emerald-editorial': t('Emerald Editorial', false, {
    bg: '#F1E9D6', fg: '#0F1A5C', muted: '#454f8c', accent: '#3A4593', border: '#c9c8c4', surface: '#e8dfc8', codebg: '#d0e6ca',
    mark: 'rgba(60,216,150,.40)', radius: '0px', 'hl-keyword': '#1B2774', 'hl-string': '#0b6b45', 'hl-number': '#9a4b00', 'hl-comment': '#5b6aa8',
    'hl-function': '#3A4593', 'hl-type': '#7a2e8e', 'hl-attr': '#a3361d',
  }, {
    fonts: {
      heading: `"Bodoni Moda", ${SYS_SERIF}`, body: `Manrope, ${SYS_SANS}`, mono: SYS_MONO,
      google: gf(['Bodoni+Moda:ital,wght@0,700;0,900;1,700', 'Manrope:wght@500;700;800']),
    },
    css: `
& body { font-weight: 500; }
& .gl-md h1 { font-weight: 900; font-size: 2.9em; letter-spacing: -.01em; padding-bottom: .25em; border-bottom: 5px solid var(--gl-fg); }
& .gl-md h2 { font-weight: 800; font-size: 1.7em; border: 0; padding: .55em 0; background:
  linear-gradient(var(--gl-fg), var(--gl-fg)) 0 0 / 100% 4px no-repeat, linear-gradient(var(--gl-fg), var(--gl-fg)) 0 7px / 100% 4px no-repeat,
  linear-gradient(var(--gl-fg), var(--gl-fg)) 0 calc(100% - 7px) / 100% 4px no-repeat, linear-gradient(var(--gl-fg), var(--gl-fg)) 0 100% / 100% 4px no-repeat; padding-top: 22px; padding-bottom: 22px; }
& .gl-md h3 { font-weight: 800; text-transform: uppercase; letter-spacing: .08em; font-size: 1.05em; }
& .gl-md pre { border: 4px solid var(--gl-fg); border-radius: 0; }
& .gl-md blockquote { border-left: 8px solid #25B377; background: var(--gl-surface); padding: .5em 1.2em; font-family: var(--gl-font-heading); font-size: 1.2em; }
& .gl-md th { background: #3CD896; color: var(--gl-fg); text-transform: uppercase; letter-spacing: .08em; font-size: .85em; }
& .gl-md th, & .gl-md td { border-width: 2px; border-color: var(--gl-fg); }
& .gl-md code { border-radius: 0; }`,
  }),
  'editorial-tri-tone': t('Editorial Tri-Tone', false, {
    bg: '#F6EDDC', fg: '#7A1F35', muted: '#93505f', accent: '#A12B4B', border: '#d9c4bd', surface: '#F2E6BE', codebg: '#F2D86A',
    mark: 'rgba(242,182,198,.65)', radius: '28px', 'hl-keyword': '#7A1F35', 'hl-string': '#2f6b45', 'hl-number': '#8a4b00', 'hl-comment': '#8c6a3a',
    'hl-function': '#5b2a86', 'hl-type': '#1f4e8c', 'hl-attr': '#a3361d',
  }, {
    fonts: {
      heading: `"Bricolage Grotesque", ${SYS_SANS}`, body: `"Bricolage Grotesque", ${SYS_SANS}`, mono: `"JetBrains Mono", ${SYS_MONO}`,
      google: gf(['Bricolage+Grotesque:wght@400;600;700;800', 'Instrument+Serif:ital@0;1', 'JetBrains+Mono:wght@400;500']),
    },
    css: `
& #gloss { counter-reset: sec; }
& .gl-md h1 { font-weight: 800; font-size: 2.6em; letter-spacing: -.02em; }
& .gl-md h2 { counter-increment: sec; font-weight: 700; border-bottom: 0; }
& .gl-md h2::before { content: "§ " counter(sec, decimal-leading-zero) " — "; font-family: "JetBrains Mono", ui-monospace, monospace; font-size: .5em; font-weight: 400; letter-spacing: .14em; opacity: .75; vertical-align: .35em; }
& .gl-md h1 em, & .gl-md h2 em, & .gl-md h3 em { font-family: "Instrument Serif", Georgia, serif; font-style: italic; font-weight: 400; }
& .gl-md pre { border: 0; border-radius: 28px; padding: 18px 24px; }
& .gl-md blockquote { background: #F2B6C6; color: var(--gl-fg); border: 0; border-radius: 28px; padding: .7em 1.5em; font-family: "Instrument Serif", Georgia, serif; font-size: 1.3em; }
& .gl-md code { background: var(--gl-fg); color: var(--gl-bg); border-radius: 999px; padding: .1em .65em; }
& .gl-md pre code { background: none; color: inherit; padding: 0; border-radius: 0; }
& .gl-md th { background: #F2B6C6; }`,
  }),
  'pink-script': t('Pink Script, After Hours', true, {
    bg: '#0A0709', fg: '#F5EDF1', muted: '#a29a9f', accent: '#ED3D8C', border: '#2a2629', surface: '#141013', codebg: '#0F0D11',
    mark: 'rgba(237,61,140,.28)', radius: '0px', 'hl-keyword': '#FF66A8', 'hl-string': '#e8c9d6', 'hl-number': '#f2a65a', 'hl-comment': '#7d7378',
    'hl-function': '#ff9ec7', 'hl-type': '#c9a0dc', 'hl-attr': '#ED3D8C',
  }, {
    fonts: {
      heading: `"DM Serif Display", ${SYS_SERIF}`, body: `Inter, ${SYS_SANS}`, mono: `"JetBrains Mono", ${SYS_MONO}`,
      google: gf(['DM+Serif+Display:ital@0;1', 'Inter:wght@300;400;500', 'JetBrains+Mono:wght@400;500']),
    },
    css: `
& body { font-weight: 300; background: radial-gradient(ellipse 90% 70% at 30% 30%, #1A1218 0%, #0A0709 55%, #050306 100%) fixed; }
& body::before { content: ""; position: fixed; inset: 0; z-index: 5; pointer-events: none; opacity: .08; mix-blend-mode: screen; background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>"); }
& body::after { content: ""; position: fixed; inset: 36px; z-index: 4; pointer-events: none; border: 1px solid rgba(245,237,241,.14); }
@media (max-width: 760px) { & body::after { display: none; } }
@media print { & body::before, & body::after { display: none; } }
& .gl-md h1 { font-weight: 400; font-size: 3.2em; letter-spacing: -.01em; text-shadow: 0 0 80px rgba(237,61,140,.18); animation: gl-pink-glow 6s ease-in-out infinite alternate; }
@keyframes gl-pink-glow { to { text-shadow: 0 0 80px rgba(237,61,140,.34); } }
& .gl-md h2 { font-weight: 400; font-size: 1.9em; color: var(--gl-accent); border-bottom: 1px solid rgba(237,61,140,.32); }
& .gl-md h1 em, & .gl-md h2 em, & .gl-md h3 em { color: var(--gl-accent); font-style: normal; }
& .gl-md pre { border: 1px solid rgba(245,237,241,.14); border-radius: 0; }
& .gl-md blockquote { border-left: 1px solid var(--gl-accent); padding-left: 24px; font-family: var(--gl-font-heading); font-style: italic; font-size: 1.25em; color: var(--gl-fg); }
& .gl-md th, & .gl-md td { border: 0; border-bottom: 1px solid rgba(237,61,140,.32); } & .gl-md th { background: transparent; color: var(--gl-accent); font-family: var(--gl-font-mono); font-weight: 400; letter-spacing: .12em; text-transform: uppercase; font-size: .8em; }
& .gl-md hr { border-top-color: rgba(237,61,140,.45); }
& .gl-toc { left: 56px; } /* keep the rail clear of the hairline frame */`,
  }),
  '8-bit-orbit': t('8-Bit Orbit', true, {
    bg: '#0A0E27', fg: '#E2D5F2', muted: '#9AA6D0', accent: '#5EDCF4', border: '#26346b', surface: '#0F1B3D', codebg: '#0F1B3D',
    mark: 'rgba(244,208,63,.28)', radius: '0px', 'hl-keyword': '#F0A6CA', 'hl-string': '#F4D03F', 'hl-number': '#ff9f68', 'hl-comment': '#6f7bb0',
    'hl-function': '#5EDCF4', 'hl-type': '#b5a1ff', 'hl-attr': '#7ee0b5',
  }, {
    fonts: {
      heading: `Tektur, ${SYS_SANS}`, body: `"Chakra Petch", ${SYS_SANS}`, mono: `"Space Mono", ${SYS_MONO}`,
      google: gf(['Tektur:wght@500;700;900', 'Chakra+Petch:wght@400;500;700', 'Space+Mono:wght@400;700']),
    },
    css: `
& .gl-md h1 { font-weight: 700; letter-spacing: .05em; text-shadow: .035em .035em 0 #F4D03F, .07em .07em 0 #0F1B3D; }
& .gl-md h1::after { content: ""; display: inline-block; width: .45em; height: .85em; margin-left: .25em; background: var(--gl-accent); animation: gl-pixel 1s steps(1) infinite; }
@keyframes gl-pixel { 50% { opacity: 0; } }
& .gl-md h2 { font-weight: 700; border-bottom: 0; }
& .gl-md h2::after { content: ""; display: block; height: 4px; margin-top: .3em; background: repeating-linear-gradient(90deg, var(--gl-accent) 0 16px, transparent 16px 24px); }
& .gl-md pre { border: 2px solid rgba(94,220,244,.25); border-radius: 0; margin-right: 12px; margin-bottom: 1.6em;
  box-shadow: 4px 0 0 0 #0F1B3D, 0 4px 0 0 #0F1B3D, 4px 4px 0 0 #0F1B3D, 8px 4px 0 0 #F4D03F, 4px 8px 0 0 #F4D03F, 8px 8px 0 0 #F4D03F; }
& .gl-md blockquote { position: relative; border: 0; padding: .6em 1.4em; background: rgba(94,220,244,.08); color: var(--gl-fg); }
& .gl-md blockquote::before, & .gl-md blockquote::after { content: ""; position: absolute; width: 20px; height: 20px; border: 4px solid var(--gl-accent); pointer-events: none; }
& .gl-md blockquote::before { top: -4px; left: -4px; border-right: 0; border-bottom: 0; }
& .gl-md blockquote::after { bottom: -4px; right: -4px; border-left: 0; border-top: 0; }
& .gl-md th { font-family: var(--gl-font-mono); text-transform: uppercase; letter-spacing: .12em; font-size: .8em; background: #0F1B3D; color: var(--gl-accent); }
& .gl-md code { color: var(--gl-accent); border-radius: 0; }
& .gl-md pre code { color: inherit; }`,
  }),
};

export function themeCss() {
  return Object.entries(THEMES)
    .map(([id, th]) => {
      const sel = `:root[data-theme="${id}"]`;
      const vars = Object.entries(th.v).map(([k, val]) => `--gl-${k}:${val}`).join(';');
      const f = th.fonts || {};
      const fonts = `--gl-font-heading:${f.heading || SYS_SANS};--gl-font-body:${f.body || SYS_SANS};--gl-font-mono:${f.mono || SYS_MONO}`;
      return `${sel}{color-scheme:${th.dark ? 'dark' : 'light'};${vars};${fonts}}` + (th.css ? '\n' + th.css.replaceAll('&', sel) : '');
    })
    .join('\n');
}

// Web fonts are fetched only when a theme that needs them is first used (and never if config.fonts === false).
export function ensureFonts(config: GlossConfig, id: string) {
  const url = THEMES[id]?.fonts?.google;
  const linkId = `gloss-font-${id}`;
  if (!url || config.fonts === false || document.getElementById(linkId)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.id = linkId; l.href = url;
  document.head.append(l);
}

const KEY = 'gloss:theme';
// localStorage belongs to one origin (host + port), so a served doc on a different port, or a different localhost host name,
// would forget the choice. Cookies are shared across ports on a host, so the choice is mirrored there (served pages only; file:// has no cookies).
const readCookie = () => document.cookie.split('; ').find((c) => c.startsWith(KEY + '='))?.slice(KEY.length + 1) || '';
const writeCookie = (v: string) => { try { document.cookie = `${KEY}=${encodeURIComponent(v)}; Max-Age=31536000; Path=/; SameSite=Lax`; } catch {} };
const savedPref = (): string => {
  let v = '';
  try { v = localStorage.getItem(KEY) || ''; } catch {}
  return v || decodeURIComponent(readCookie());
};
const mq = () => window.matchMedia('(prefers-color-scheme: dark)');

export function resolveTheme(config: GlossConfig): { pref: string; id: string } {
  let pref = config.theme || 'auto';
  pref = savedPref() || pref;
  if (pref !== 'auto' && THEMES[pref]) return { pref, id: pref };
  const id = (mq().matches ? config.darkTheme : config.lightTheme) ?? '';
  return { pref: 'auto', id: THEMES[id] ? id : mq().matches ? 'tokyo-night' : 'atom-one-light' };
}

export function applyTheme(config: GlossConfig) {
  const { pref, id } = resolveTheme(config);
  document.documentElement.dataset.theme = id;
  document.documentElement.dataset.themePref = pref;
  ensureFonts(config, id);
  return pref;
}

export function setThemePref(config: GlossConfig, pref: string) {
  try { localStorage.setItem(KEY, pref); } catch {}
  writeCookie(pref);
  // brief class so colours cross-fade instead of snapping (the stylesheet turns it off under reduced motion)
  const root = document.documentElement;
  root.classList.add('gl-theming');
  setTimeout(() => root.classList.remove('gl-theming'), 450);
  return applyTheme(config);
}

export function watchSystemTheme(config: GlossConfig) {
  mq().addEventListener('change', () => applyTheme(config));
}
