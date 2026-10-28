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

async function readSource(handle) {
  if (handle) { try { const t = await (await handle.getFile()).text(); if (isDoc(t)) return t; } catch {} }
  try { const r = await fetch(location.href.split('#')[0], { cache: 'no-store' }); if (r.ok) { const t = await r.text(); if (isDoc(t)) return t; } } catch {}
  return null; // file:// pages cannot fetch themselves
}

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
    const src = await readSource(readFrom);
    let list = getComments(), merged = false;
    if (src) {
      try {
        const next = mergeComments(baseline, list, readComments(src));
        merged = JSON.stringify(next) !== JSON.stringify(list);
        list = next;
      } catch { /* unreadable comments block: overwrite it with ours */ }
    }
    const html = writeComments(src || pristine, list);
    return { html, list, merged, exact: !!src };
  }

  async function save() {
    if (window.showSaveFilePicker) {
      try {
        handle = handle || (await idbGet(key)) || null;
        if (handle && (await handle.queryPermission({ mode: 'readwrite' })) !== 'granted') {
          if ((await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') handle = null;
        }
        if (!handle) {
          handle = await window.showSaveFilePicker({ suggestedName: docName(), types: [{ description: 'HTML', accept: { 'text/html': ['.html', '.htm'] } }] });
          await idbSet(key, handle);
        }
        const r = await compose(handle);
        const w = await handle.createWritable();
        await w.write(r.html);
        await w.close();
        baseline = JSON.parse(JSON.stringify(r.list));
        if (r.merged) setComments(r.list);
        return { mode: 'file', merged: r.merged, exact: r.exact };
      } catch (e) {
        if (e.name === 'AbortError') return { mode: 'cancelled' };
        handle = null; // fall through to a plain download
      }
    }
    const r = await compose(null);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([r.html], { type: 'text/html' }));
    a.download = docName();
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    baseline = JSON.parse(JSON.stringify(r.list));
    if (r.merged) setComments(r.list);
    return { mode: 'download', merged: r.merged, exact: r.exact };
  }

  return { serialize, save, getHandle: () => handle };
}
