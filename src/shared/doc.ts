// Pure string helpers shared by the browser runtime and the CLI (no DOM access).
import type { GlossComment } from '../types/doc.ts';

const COMMENTS_RE = /(<script\b[^>]*\sid=["']gloss-comments["'][^>]*>)([\s\S]*?)(<\/script>)/i;

// the document with its comments block removed: tells "only the comments changed" apart from a real edit
export function stripComments(html: string): string {
  return html.replace(COMMENTS_RE, '');
}

export function readComments(html: string): GlossComment[] {
  const m = html.match(COMMENTS_RE);
  if (!m || !m[2].trim()) return [];
  return JSON.parse(m[2]);
}

// Replaces only the comments JSON block; everything else in the file is left byte-for-byte alone.
export function writeComments(html: string, comments: GlossComment[]): string {
  const body = '\n' + JSON.stringify(comments, null, 2).replace(/</g, '\\u003c') + '\n';
  if (COMMENTS_RE.test(html)) return html.replace(COMMENTS_RE, (_: string, open: string, __: string, close: string) => open + body + close);
  const tag = `<script type="application/json" id="gloss-comments">${body}</script>\n`;
  return html.includes('</body>') ? html.replace('</body>', () => tag + '</body>') : html + tag;
}

// Authors may indent markdown inside <script>; 4+ leading spaces would otherwise render as a code block.
export function dedent(s: string): string {
  const lines = s.replace(/\r\n?/g, '\n').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const indent = (l: string) => l.match(/^[ \t]*/)![0].length;
  let min = Infinity;
  for (const l of lines) if (l.trim()) min = Math.min(min, indent(l));
  if (!isFinite(min) || min === 0) return lines.join('\n');
  return lines.map((l) => l.slice(Math.min(min, indent(l)))).join('\n');
}

export function newId(prefix = 'c'): string {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const RESOLVE_KEYS = ['status', 'resolvedBy', 'resolvedAt', 'resolution'];

// Three-way merge of comment lists keyed by id: `base` is what the page loaded, `mem` is the page now,
// `file` is what is on disk now (the AI may have resolved comments since the page loaded).
// The user's edits win, but an untouched comment follows the file, and an AI resolution is not lost.
export function mergeComments(base: GlossComment[], mem: GlossComment[], file: GlossComment[]): GlossComment[] {
  const byId = (a: GlossComment[]) => new Map(a.map((c) => [c.id, c] as const));
  const B = byId(base), M = byId(mem), F = byId(file);
  const out: GlossComment[] = [];
  for (const id of new Set([...M.keys(), ...F.keys()])) {
    const b = B.get(id), m = M.get(id), f = F.get(id);
    const userChanged = !same(m, b);
    if (!userChanged) { if (f) out.push(f); continue; }          // untouched here: the file is authoritative
    if (!m) { if (f && !same(f, b)) out.push(f); continue; }      // deleted here, but edited on disk: keep it
    if (f && b && f.status !== b.status && m.status === b.status) {
      const merged: GlossComment = { ...m };                                    // resolved on disk while the user replied/edited here
      for (const k of RESOLVE_KEYS) f[k] === undefined ? delete merged[k] : (merged[k] = f[k]);
      out.push(merged);
    } else out.push(m);
  }
  return out;
}
