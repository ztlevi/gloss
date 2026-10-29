// Shared domain types for the runtime, the CLI and the server.

export interface Anchor {
  block: string;
  quote: string;          // empty for a whole-figure comment
  prefix?: string;
  suffix?: string;
  start?: number;
}

export interface Reply { author: string; body: string; created: string; edited?: string }

export interface GlossComment {
  id: string;
  anchor: Anchor;
  body: string;
  author: string;
  created: string;
  status: 'open' | 'done' | string;
  replies?: Reply[];
  edited?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  resolution?: string;
  [k: string]: unknown;
}

// the JSON in <script id="gloss-config">; every key is optional
export interface GlossConfig {
  author?: string;
  theme?: string;
  lightTheme?: string;
  darkTheme?: string;
  fonts?: boolean;
  autosave?: boolean;
  animations?: boolean;
  progress?: boolean;
  scrollReveal?: boolean;
  reveal?: boolean;
  toc?: boolean;
  exportDir?: string;
  imageDir?: string;
  imageFormat?: 'png' | 'svg';
  mdName?: string;
  katexCss?: string;
  [k: string]: unknown;
}

export interface Theme {
  label: string;
  dark: boolean;
  v: Record<string, string>;
  fonts?: { heading?: string; body?: string; mono?: string; google?: string };
  css?: string;
}

// what the server injects as window.__GLOSS_SERVER__
export interface GlossServerInfo { doc: string; path: string; [k: string]: unknown }
