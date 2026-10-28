import { readComments, writeComments, mergeComments } from './shared/doc.js';

const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open('gloss', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('h');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const idbGet = async (k) => { try { const db = await idb(); return await new Promise((res) => { const q = db.transaction('h').objectStore('h').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); } catch { return undefined; } };
const idbSet = async (k, v) => { try { const db = await idb(); db.transaction('h', 'readwrite').objectStore('h').put(v, k); } catch {} };

export const docName = () => decodeURIComponent(location.pathname.split('/').pop() || 'doc.html');

// Only trust a source that looks like a gloss doc (a user may pick another file in the save dialog).
const isDoc = (s) => typeof s === 'string' && /id=["']gloss-(config|comments)["']/.test(s);

// returns { text, stamp }: stamp is the file's lastModified when read through a handle (used to detect concurrent edits)
async function readSource(handle) {
  if (handle) { try { const f = await handle.getFile(); const text = await f.text(); if (isDoc(text)) return { text, stamp: f.lastModified }; } catch {} }
  try { const r = await fetch(location.href.split('#')[0], { cache: 'no-store' }); if (r.ok) { const text = await r.text(); if (isDoc(text)) return { text, stamp: undefined }; } } catch {}
  return null; // file:// pages cannot fetch themselves
}
const stampOf = async (handle) => { try { return (await handle.getFile()).lastModified; } catch { return undefined; } };
const RW = { mode: 'readwrite' };
// The file picker and the permission prompt need a recent user gesture; autosave must never trigger them without one.
const hasGesture = () => navigator.userActivation?.isActive ?? true;

/**
 * pristine: DOM serialised before rendering (last-resort source; re-serialisation normalises attributes).
 * base: comments as loaded. setComments: replaces the in-memory list after a merge.
 */
export function createSaver({ pristine, getComments, setComments, base }) {
  const key = location.href.split('#')[0];
  let handle = null;
  let baseline = JSON.parse(JSON.stringify(base));

  const serialize = () => writeComments(pristine, getComments());

  // Prefer the real file's bytes and change only the comments block; merge in what changed on disk meanwhile.
  async function compose(readFrom) {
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
    const html = writeComments(src || pristine, list);
    return { html, list, merged, exact: !!src, stamp: read?.stamp };
  }

  const remember = (r) => { baseline = JSON.parse(JSON.stringify(r.list)); if (r.merged) setComments(r.list); };

  function download() {
    return compose(null).then((r) => {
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

  /**
   * Manual save (default): writes the file, asking for it the first time; falls back to a download.
   * auto: for autosave. Never downloads, never opens the picker or permission prompt without a recent user gesture,
   * and reports why it could not save instead: needs-gesture | unsupported | cancelled | denied | error.
   */
  async function save({ auto = false } = {}) {
    if (!window.showSaveFilePicker) return auto ? { mode: 'unsupported' } : download();
    try {
      handle = handle || (await idbGet(key)) || null;
      if (handle && (await handle.queryPermission(RW)) !== 'granted') {
        if (auto && !hasGesture()) return { mode: 'needs-gesture' };
        if ((await handle.requestPermission(RW)) !== 'granted') { handle = null; if (auto) return { mode: 'denied' }; }
      }
      if (!handle) {
        if (auto && !hasGesture()) return { mode: 'needs-gesture' };
        handle = await window.showSaveFilePicker({ suggestedName: docName(), types: [{ description: 'HTML', accept: { 'text/html': ['.html', '.htm'] } }] });
        await idbSet(key, handle);
      }
      // read-merge-write; if the file changed between our read and our write (e.g. the AI saved it), read again
      let r;
      for (let attempt = 0; ; attempt++) {
        r = await compose(handle);
        const now = await stampOf(handle);
        if (r.stamp === undefined || now === undefined || now === r.stamp || attempt >= 2) break;
      }
      const w = await handle.createWritable();
      await w.write(r.html);
      await w.close();
      remember(r);
      return { mode: 'file', merged: r.merged, exact: r.exact };
    } catch (e) {
      if (e.name === 'AbortError') return { mode: 'cancelled' };
      handle = null;
      if (auto) return { mode: 'error', error: e };
    }
    return download();
  }

  return { serialize, save, getHandle: () => handle };
}
