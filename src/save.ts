import { readComments, writeComments, mergeComments } from './shared/doc.ts';
import type { GlossComment } from './types/doc.ts';

// What a save attempt reports back; `mode` says what happened.
export type SaveResult =
  | { mode: 'file'; merged: boolean; exact: boolean; name: string; path?: string; picked: boolean }
  | { mode: 'download'; merged: boolean; exact: boolean; reason?: string }
  | { mode: 'error'; error: unknown }
  | { mode: 'unsupported' | 'needs-gesture' | 'denied' | 'cancelled' };

export interface Saver {
  serialize: () => string;
  save: (opts?: { auto?: boolean; pick?: boolean }) => Promise<SaveResult>;
  getHandle: () => FileSystemFileHandle | null;
  peekName: () => Promise<string | null>;
  post: (route: string, payload: unknown) => Promise<any>;
  mergeExternal: (fileList: GlossComment[]) => boolean;
}

const idb = () => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open('gloss', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('h');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const idbGet = async (k: string): Promise<any> => { try { const db = await idb(); return await new Promise((res) => { const q = db.transaction('h').objectStore('h').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); } catch { return undefined; } };
const idbSet = async (k: string, v: unknown) => { try { const db = await idb(); db.transaction('h', 'readwrite').objectStore('h').put(v, k); } catch {} };

const idbDel = async (k: string) => { try { const db = await idb(); db.transaction('h', 'readwrite').objectStore('h').delete(k); } catch {} };

export const docName = () => decodeURIComponent(location.pathname.split('/').pop() || 'doc.html');

// Only trust a source that looks like a gloss doc (a user may pick another file in the save dialog).
const isDoc = (s: unknown): s is string => typeof s === 'string' && /id=["']gloss-(config|comments)["']/.test(s);

// returns { text, stamp }: stamp is the file's lastModified when read through a handle (used to detect concurrent edits)
async function readSource(handle: FileSystemFileHandle | null): Promise<{ text: string; stamp: number | undefined } | null> {
  if (handle) { try { const f = await handle.getFile(); const text = await f.text(); if (isDoc(text)) return { text, stamp: f.lastModified }; } catch {} }
  try { const r = await fetch(location.href.split('#')[0], { cache: 'no-store' }); if (r.ok) { const text = await r.text(); if (isDoc(text)) return { text, stamp: undefined }; } } catch {}
  return null; // file:// pages cannot fetch themselves
}
const stampOf = async (handle: FileSystemFileHandle) => { try { return (await handle.getFile()).lastModified; } catch { return undefined; } };
const RW = { mode: 'readwrite' } as const;

// A copy written somewhere else (Save into a different file, or a download) would lose a relative
// <script src="../dist/gloss.js">. Point the copy at the runtime by its full URL so it still opens.
const absolutizeRuntime = (html: string) => html.replace(/(<script\b[^>]*\ssrc=)(["'])([^"']*gloss(?:\.min)?\.js)\2/i,
  (m: string, pre: string, q: string, src: string) => (/^[a-z][a-z0-9+.-]*:/i.test(src) ? m : `${pre}${q}${new URL(src, location.href).href}${q}`));
// The file picker and the permission prompt need a recent user gesture; autosave must never trigger them without one.
const hasGesture = () => navigator.userActivation?.isActive ?? true;

/**
 * pristine: DOM serialised before rendering (last-resort source; re-serialisation normalises attributes).
 * base: comments as loaded. setComments: replaces the in-memory list after a merge.
 */
// Set by `gloss serve` on the page it serves: saving then goes to the server, which writes the original file.
const SERVER = typeof window !== 'undefined' ? window.__GLOSS_SERVER__ || null : null;

export function createSaver({ pristine, getComments, setComments, base, beforePick }: {
  pristine: string;
  getComments: () => GlossComment[];
  setComments: (list: GlossComment[]) => void;
  base: GlossComment[];
  beforePick?: (info: { auto: boolean }) => void;
}): Saver {
  const key = location.href.split('#')[0];
  let handle: FileSystemFileHandle | null = null;
  let baseline = JSON.parse(JSON.stringify(base));

  const serialize = () => writeComments(pristine, getComments());

  // Prefer the real file's bytes and change only the comments block; merge in what changed on disk meanwhile.
  async function compose(readFrom: FileSystemFileHandle | null, { copy = false } = {}) {
    const read = await readSource(readFrom);
    const src = read?.text;
    let list = getComments(), merged = false;
    if (src) {
      try {
        const next = mergeComments(baseline, list, readComments(src));
        merged = JSON.stringify(next) !== JSON.stringify(list);
        list = next;
      } catch { /* unreadable comments block: overwrite it with ours */ }
    }
    // no readable gloss document at the target (or a download): this is a copy, so keep its runtime reachable
    const html = writeComments(copy || !src ? absolutizeRuntime(src || pristine) : src, list);
    return { html, list, merged, exact: !!src, stamp: read?.stamp };
  }

  const remember = (r: { list: GlossComment[]; merged: boolean }) => { baseline = JSON.parse(JSON.stringify(r.list)); if (r.merged) setComments(r.list); };

  function download(): Promise<Extract<SaveResult, { mode: 'download' }>> {
    return compose(null, { copy: true }).then((r) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([r.html], { type: 'text/html' }));
      a.download = docName();
      document.body.append(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      remember(r);
      return { mode: 'download', merged: r.merged, exact: r.exact };
    });
  }

  // ----- server mode (gloss serve) -----
  async function post(route: string, payload: unknown) {
    const res = await fetch(route, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Gloss': '1' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let m = '';
      try { m = (await res.json()).error; } catch { /* not JSON */ }
      throw new Error(m || `server returned ${res.status}`);
    }
    return res.json();
  }
  async function saveToServer(): Promise<SaveResult> {
    const j = await post('/__gloss/save', { doc: SERVER!.doc, comments: getComments(), baseline });
    baseline = JSON.parse(JSON.stringify(j.comments));
    if (j.merged) setComments(j.comments);
    return { mode: 'file', merged: j.merged, exact: true, name: docName(), path: j.path, picked: false };
  }
  // the file changed on disk (e.g. the AI resolved comments): merge its comments into the open page
  function mergeExternal(fileList: GlossComment[]) {
    const next = mergeComments(baseline, getComments(), fileList);
    baseline = JSON.parse(JSON.stringify(fileList));
    const changed = JSON.stringify(next) !== JSON.stringify(getComments());
    if (changed) setComments(next);
    return changed;
  }

  /**
   * Manual save (default): writes the file; asks which file the first time, or whenever the remembered one cannot be used;
   * falls back to a download only when the browser has no file access.
   * pick: always show the file picker ("Save to a different file").
   * auto: for autosave. Never downloads, never opens the picker or permission prompt without a recent user gesture,
   * and reports why it could not save instead: needs-gesture | unsupported | cancelled | denied | error.
   */
  async function save({ auto = false, pick = false }: { auto?: boolean; pick?: boolean } = {}): Promise<SaveResult> {
    if (SERVER) {
      try { return await saveToServer(); } catch (e) { return { mode: 'error', error: e }; }
    }
    if (!window.showSaveFilePicker) return auto ? { mode: 'unsupported' } : download();
    let picked = false;
    try {
      handle = pick ? null : handle || (await idbGet(key)) || null;
      if (handle) {
        let perm: string = 'stale';
        try { perm = (await handle.queryPermission?.(RW)) ?? 'granted'; } catch { /* the remembered file is gone or unusable */ }
        if (perm === 'stale') { handle = null; await idbDel(key); }
        else if (perm !== 'granted') {
          if (auto && !hasGesture()) return { mode: 'needs-gesture' };
          let ok = false;
          try { ok = (await handle.requestPermission?.(RW)) === 'granted'; } catch { /* stale */ }
          if (!ok) { handle = null; if (auto) return { mode: 'denied' }; } // manual: fall through and ask which file
        }
      }
      if (!handle) {
        if (auto && !hasGesture()) return { mode: 'needs-gesture' };
        beforePick?.({ auto });
        handle = await window.showSaveFilePicker({ suggestedName: docName(), types: [{ description: 'HTML', accept: { 'text/html': ['.html', '.htm'] } }] });
        await idbSet(key, handle);
        picked = true;
      }
      // read-merge-write; if the file changed between our read and our write (e.g. the AI saved it), read again
      let r: Awaited<ReturnType<typeof compose>>;
      for (let attempt = 0; ; attempt++) {
        r = await compose(handle);
        const now = await stampOf(handle);
        if (r.stamp === undefined || now === undefined || now === r.stamp || attempt >= 2) break;
      }
      const w = await handle.createWritable();
      await w.write(r.html);
      await w.close();
      remember(r);
      return { mode: 'file', merged: r.merged, exact: r.exact, name: handle.name, picked };
    } catch (e) {
      if ((e as Error).name === 'AbortError') return { mode: 'cancelled' };
      handle = null;
      if (auto) return { mode: 'error', error: e };
      return { ...(await download()), reason: (e as Error).message };
    }
  }

  // name of the remembered save target, without prompting for anything (for the button tooltip)
  const peekName = async () => (SERVER ? SERVER.path : (handle || (await idbGet(key)))?.name || null);

  return { serialize, save, getHandle: () => handle, peekName, post, mergeExternal };
}
