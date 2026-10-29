// Each theme is a flat set of CSS custom properties applied under :root[data-theme="<id>"].
// fonts: { heading, body, mono, google } where google is a CSS2 URL loaded only while the theme is active.
// css: extra rules; `&` stands for :root[data-theme="<id>"]. Keep them decorative: no changes to text flow or width.
import type { GlossConfig, Theme } from './types/doc.ts';

const t = (label: string, dark: boolean, v: Record<string, string>, extra: Partial<Theme> = {}): Theme => ({ label, dark, v, ...extra });

const SYS_SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif';
const SYS_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SYS_SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const gf = (families: string[]) => `https://fonts.googleapis.com/css2?${families.map((f) => 'family=' + f).join('&')}&display=swap`;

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
    fonts: {
      heading: `"JetBrains Mono", ${SYS_MONO}`, body: `"JetBrains Mono", ${SYS_MONO}`, mono: `"JetBrains Mono", ${SYS_MONO}`,
      google: gf(['JetBrains+Mono:ital,wght@0,400;0,700;1,400']),
    },
    css: `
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
& .gl-md pre code { color: inherit; }`,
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
& .gl-md h2 { font-weight: 400; font-size: 1.9em; border-bottom: 1px solid rgba(237,61,140,.32); }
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
  'block-frame': t('BlockFrame', false, {
    bg: '#FFFDF5', fg: '#000000', muted: '#4a4a4a', accent: '#000000', border: '#000000', surface: '#FFFFFF', codebg: '#FFFFFF',
    mark: 'rgba(247,203,70,.75)', radius: '0px', 'hl-keyword': '#b4137a', 'hl-string': '#1b7a2a', 'hl-number': '#b45309', 'hl-comment': '#6b6b6b',
    'hl-function': '#1d4ed8', 'hl-type': '#7c3aed', 'hl-attr': '#c2410c',
  }, {
    fonts: {
      heading: `Inter, ${SYS_SANS}`, body: `Inter, ${SYS_SANS}`, mono: SYS_MONO,
      google: gf(['Inter:wght@500;700;900', 'Space+Grotesk:wght@500;600;700']),
    },
    css: `
& body { font-weight: 500; }
& .gl-md h1 { display: inline-block; font-weight: 900; background: #F7CB46; border: 4px solid #000; box-shadow: 8px 8px 0 #000; padding: .1em .45em; transform: rotate(-1deg); margin-bottom: .8em; }
& .gl-md h2 { font-weight: 800; border-bottom: 4px solid #000; }
& .gl-md h3 { font-weight: 800; }
& .gl-md h4 { font-family: "Space Grotesk", Inter, sans-serif; text-transform: uppercase; letter-spacing: .08em; display: inline-block; border: 3px solid #000; padding: .1em .6em; box-shadow: 4px 4px 0 #000; background: #FE90E8; font-size: .8em; }
& .gl-md pre, & .gl-md blockquote, & .gl-md table { border: 4px solid #000; border-radius: 0; box-shadow: 8px 8px 0 #000; background: #fff; margin-right: 10px; margin-bottom: 1.6em; }
& .gl-md table { width: fit-content; margin: 0; }
& .gl-table-scroll { padding: 0 12px 12px 0; } /* room for the hard shadow inside the scroll box */
& .gl-table-wrap { margin-bottom: 1em; }
& .gl-md pre { transition: transform .15s, box-shadow .15s; }
& .gl-md pre:hover { transform: translate(-2px, -2px); box-shadow: 10px 10px 0 #000; }
& .gl-md blockquote { background: #C0F7FE; color: #000; transform: rotate(-.5deg); padding: .6em 1.2em; }
& .gl-md th { background: #FE90E8; font-family: "Space Grotesk", Inter, sans-serif; text-transform: uppercase; letter-spacing: .06em; }
& .gl-md th, & .gl-md td { border: 3px solid #000; }
& .gl-md code { background: #99E885; border: 2px solid #000; border-radius: 0; padding: .05em .35em; }
& .gl-md pre code { background: none; border: 0; padding: 0; }
& .gl-md a { color: #000; text-decoration: underline 3px #FE90E8; text-underline-offset: 3px; }`,
  }),
  'cosmic-violet': t('Cosmic Violet', true, {
    bg: '#09091a', fg: '#e8e6ff', muted: '#9b98c8', accent: '#00d4ff', border: '#272560', surface: '#161430', codebg: '#080818',
    mark: 'rgba(124,92,252,.35)', radius: '16px', grad: 'linear-gradient(90deg, #7c5cfc, #00d4ff)', glow: '0 0 32px rgba(124,92,252,.4)',
    'hl-keyword': '#b48eff', 'hl-string': '#f1db7a', 'hl-number': '#ffa94d', 'hl-comment': '#6a7494',
    'hl-function': '#7ee787', 'hl-type': '#7fd1ff', 'hl-attr': '#79c0ff',
  }, {
    fonts: {
      heading: `"Segoe UI", Inter, system-ui, ${SYS_SANS}`, body: `"Segoe UI", Inter, system-ui, ${SYS_SANS}`, mono: `"JetBrains Mono", "Fira Code", ${SYS_MONO}`,
    },
    css: `
& body { background: transparent; }
& body::before { content: ""; position: fixed; inset: 0; z-index: -2; pointer-events: none;
  background-image: linear-gradient(rgba(124,92,252,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(124,92,252,.05) 1px, transparent 1px); background-size: 56px 56px; }
&::before, &::after { content: ""; position: fixed; left: 0; top: 0; width: 2px; height: 2px; z-index: -1; pointer-events: none; border-radius: 50%; background: transparent; }
&::before { box-shadow: 18vw 73vh 0 #fff, 33vw 16vh 0 #9be7ff, 98vw 58vh 0 #9be7ff, 84vw 49vh 0 #fff, 13vw 63vh 0 #fff, 50vw 56vh 0 #fff, 90vw 58vh 0 #c5beff, 93vw 30vh 0 #fff, 41vw 4vh 0 #fff, 4vw 84vh 0 #fff, 49vw 88vh 0 #fff, 55vw 93vh 0 #fff, 68vw 29vh 0 #9be7ff, 64vw 71vh 0 #fff, 45vw 30vh 0 #fff, 98vw 59vh 0 #c5beff, 3vw 54vh 0 #fff, 24vw 81vh 0 #c5beff, 16vw 96vh 0 #c5beff, 93vw 92vh 0 #9be7ff, 65vw 86vh 0 #fff, 39vw 37vh 0 #9be7ff, 65vw 51vh 0 #fff, 62vw 32vh 0 #9be7ff, 54vw 86vh 0 #fff, 47vw 71vh 0 #c5beff, 12vw 57vh 0 #fff, 21vw 67vh 0 #9be7ff, 48vw 63vh 0 #fff, 61vw 6vh 0 #c5beff, 91vw 79vh 0 #9be7ff, 83vw 22vh 0 #fff, 65vw 30vh 0 #fff, 99vw 26vh 0 #fff; animation: gl-twinkle 5s ease-in-out infinite; }
&::after { box-shadow: 8vw 12vh 0 #fff, 47vw 22vh 0 #c5beff, 33vw 78vh 0 #fff, 78vw 5vh 0 #fff, 56vw 82vh 0 #9be7ff, 93vw 66vh 0 #c5beff, 70vw 57vh 0 #c5beff, 5vw 4vh 0 #c5beff, 60vw 41vh 0 #9be7ff, 55vw 68vh 0 #fff, 72vw 23vh 0 #fff, 30vw 4vh 0 #fff, 42vw 23vh 0 #fff, 66vw 66vh 0 #c5beff, 66vw 87vh 0 #fff, 58vw 54vh 0 #c5beff, 76vw 46vh 0 #c5beff, 58vw 21vh 0 #9be7ff, 92vw 95vh 0 #9be7ff, 84vw 68vh 0 #fff, 63vw 36vh 0 #9be7ff, 65vw 66vh 0 #c5beff, 85vw 59vh 0 #9be7ff, 45vw 73vh 0 #9be7ff, 63vw 85vh 0 #fff, 42vw 90vh 0 #fff, 79vw 35vh 0 #9be7ff, 40vw 39vh 0 #9be7ff, 40vw 94vh 0 #fff, 63vw 66vh 0 #c5beff; animation: gl-twinkle 7s ease-in-out -3s infinite; }
@keyframes gl-twinkle { 0%, 100% { opacity: .15; } 50% { opacity: .8; } }
@media print { & body::before, &::before, &::after { display: none; } }
& .gl-md h1, & .gl-md h2 { background: linear-gradient(135deg, #fff 0%, #c5beff 40%, #7c5cfc 100%); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; border-bottom: 0; }
& .gl-md h1 { font-weight: 800; letter-spacing: -.02em; }
& .gl-md h1::after, & .gl-md h2::after { content: ""; display: block; width: 72px; height: 3px; margin-top: .35em; border-radius: 2px; background: var(--gl-grad); box-shadow: 0 0 32px rgba(0,212,255,.3); }
& mark.gl-hl { -webkit-text-fill-color: var(--gl-fg); }
& .gl-md h3 { color: var(--gl-accent); }
& .gl-md pre { position: relative; overflow: hidden; padding-top: 44px; border-radius: 16px; transition: transform .22s, box-shadow .22s; }
& .gl-md pre:hover { transform: translateY(-3px); box-shadow: 0 12px 38px rgba(124,92,252,.18); }
& .gl-md pre::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 32px; background: rgba(38,35,80,.7); border-bottom: 1px solid var(--gl-border); }
& .gl-md pre::after { content: ""; position: absolute; top: 11px; left: 15px; width: 10px; height: 10px; border-radius: 50%; background: #ff5f57; box-shadow: 18px 0 #febc2e, 36px 0 #28c840; }
& .gl-md blockquote { background: rgba(124,92,252,.08); border: 0; border-left: 3px solid #7c5cfc; border-radius: 0 8px 8px 0; color: var(--gl-muted); padding: .6em 1.1em; }
& .gl-md th { background: var(--gl-surface); color: var(--gl-accent); }
& .gl-md code { color: var(--gl-accent); background: rgba(0,212,255,.1); }
& .gl-md pre code { background: none; color: inherit; }`,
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
const mq = () => window.matchMedia('(prefers-color-scheme: dark)');

export function resolveTheme(config: GlossConfig): { pref: string; id: string } {
  let pref = config.theme || 'auto';
  try { pref = localStorage.getItem(KEY) || pref; } catch {}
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
  // brief class so colours cross-fade instead of snapping (the stylesheet turns it off under reduced motion)
  const root = document.documentElement;
  root.classList.add('gl-theming');
  setTimeout(() => root.classList.remove('gl-theming'), 450);
  return applyTheme(config);
}

export function watchSystemTheme(config: GlossConfig) {
  mq().addEventListener('change', () => applyTheme(config));
}
