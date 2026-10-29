import css from './ui.css';
import { THEMES, themeCss, applyTheme, setThemePref, watchSystemTheme } from './themes.ts';
import { renderAll } from './render.ts';
import { createComments } from './comments.ts';
import { createSaver, docName } from './save.ts';
import { buildExport, download } from './export.ts';
import { readComments } from './shared/doc.ts';
import { makeZip } from './zip.ts';
import { icon, swapIcon } from './icons.ts';
import { initMotion } from './motion.ts';
import { createToc } from './toc.ts';
import { initTables } from './tables.ts';
import { ensureFavicon } from './icon.ts';
import type { GlossConfig, GlossComment } from './types/doc.ts';
import type { GlossApi } from './types/globals.d.ts';
import type { ExportResult } from './export.ts';
import type { SaveResult } from './save.ts';
import type { IconName } from './icons.ts';


// document.currentScript is only set while the script first runs; capture it now to locate sibling assets (katex/).
const SCRIPT_SRC = (document.currentScript as HTMLScriptElement | null)?.src || '';

const DEFAULTS: GlossConfig = {
  theme: 'auto', lightTheme: 'atom-one-light', darkTheme: 'tokyo-night',
  imageFormat: 'png', imageDir: 'images', exportDir: '.',
  author: 'You', fonts: true,
  animations: true, progress: true, toc: true, scrollReveal: true, autosave: true,
};

function readConfig(): GlossConfig {
  const el = document.getElementById('gloss-config');
  let user: GlossConfig = {};
  try { user = el ? JSON.parse(el.textContent ?? '') : {}; } catch (e) { console.warn('[gloss] invalid #gloss-config JSON', e); }
  return { ...DEFAULTS, ...user };
}

function readEmbeddedComments(): GlossComment[] {
  const el = document.getElementById('gloss-comments');
  if (!el || !el.textContent?.trim()) return [];
  try { return JSON.parse(el.textContent); } catch (e) { console.warn('[gloss] invalid #gloss-comments JSON', e); return []; }
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> | null = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) k === 'class' ? (e.className = v) : e.setAttribute(k, v);
  e.append(...kids);
  return e;
};

const SERVER = window.__GLOSS_SERVER__ || null; // present when the page is served by `gloss serve`

function boot() {
  // Snapshot the untouched source first: Save writes this back (plus comments), never the rendered DOM.
  const pristine = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
  const config = readConfig();
  ensureFavicon(); // after the snapshot above: the default icon is never saved into the document
  const root = document.getElementById('gloss') || document.body;

  const style = h('style', { id: 'gloss-style' });
  style.textContent = themeCss() + '\n' + css;
  document.head.append(style);

  if (!document.getElementById('gloss-katex')) {
    const href = config.katexCss || (SCRIPT_SRC && SCRIPT_SRC.replace(/[^/]*$/, 'katex/katex.min.css'));
    if (href) document.head.append(h('link', { rel: 'stylesheet', href, id: 'gloss-katex-link' }));
  }

  applyTheme(config);
  watchSystemTheme(config);
  renderAll(root);

  initTables(root);
  const motion = initMotion({ config, root });
  const toc = config.toc === false ? null : createToc({ root, onScroll: motion.onScroll, isOff: motion.isOff });

  // button = icon + text label; the label is hidden on narrow screens but stays as the accessible name
  const labeled = (name: IconName, text: string, attrs: Record<string, string> = {}) => {
    const b = h('button', { 'aria-label': text, ...attrs });
    b.append(icon(name), h('span', { class: 'gl-label' }, text));
    return b;
  };

  let dirty = false;
  let booted = false;
  let rev = 0; // bumped on every real edit, so a save only clears the dirty flag if nothing changed while it ran
  const autoKey = 'gloss:autosave:' + location.pathname;
  let autosaveOn = config.autosave !== false;
  try { const v = localStorage.getItem(autoKey); if (v === '1') autosaveOn = true; else if (v === '0') autosaveOn = false; } catch {}
  let autoTimer: ReturnType<typeof setTimeout> | undefined, autoRunning = false, autoAgain = false, autoPaused = false;
  const told = new Set<string>();
  const saveBtn = labeled('save', 'Save', { 'data-act': 'save', title: autosaveOn ? 'Comments are saved to this file automatically. Click to save now.' : 'Write comments back into this HTML file' });
  const toast = h('div', { class: 'gl-toast', 'data-gloss-ui': '', role: 'status' });
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  const say = (msg: string) => { toast.textContent = msg; toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2600); };

  const countEl = h('span', { class: 'gl-count' }, '0');
  let lastOpen = 0;
  const comments = createComments({
    root, initial: readEmbeddedComments(), config,
    onChange: () => { if (!booted) return; dirty = true; rev++; saveBtn.classList.add('gl-dirty'); scheduleAutosave(); },
    onCountChange: ({ open }) => {
      countEl.textContent = String(open);
      countEl.hidden = open === 0;
      if (booted && open !== lastOpen && open > 0) { countEl.classList.remove('bump'); void countEl.offsetWidth; countEl.classList.add('bump'); }
      lastOpen = open;
    },
  });
  booted = true;
  dirty = false; // the initial highlight pass is not a user edit
  saveBtn.classList.remove('gl-dirty');
  // where this page lives, so the user can tell which file to choose in the picker
  const where = () => { try { if (location.protocol === 'file:') return decodeURIComponent(location.pathname).split('/').filter(Boolean).slice(-3).join('/'); } catch {} return docName(); };
  const saver = createSaver({
    pristine, base: comments.get(), getComments: () => comments.get(), setComments: (l: GlossComment[]) => comments.load(l),
    beforePick: () => say(`Choose the file to save to. This document is ".../${where()}"`),
  });

  // ----- toolbar -----
  const title = h('span', { class: 'gl-title' }, document.title || docName());
  const group = (label: string, dark: boolean) => h('optgroup', { label },
    ...Object.entries(THEMES).filter(([, t]) => t.dark === dark).map(([id, t]) => h('option', { value: id }, t.label)));
  const themeSel = h('select', { 'aria-label': 'Theme', 'data-act': 'theme' }, h('option', { value: 'auto' }, 'Theme: Auto'),
    group('Light', false), group('Dark', true));
  themeSel.value = document.documentElement.dataset.themePref ?? 'auto';
  themeSel.onchange = () => setThemePref(config, themeSel.value);
  const themeBox = h('label', { class: 'gl-select' });
  themeBox.append(icon('palette'), themeSel);

  const commentsBtn = labeled('message', 'Comments', { 'data-act': 'comments' });
  commentsBtn.append(countEl);
  commentsBtn.onclick = () => comments.toggleSidebar();

  const doneBtn = labeled('eyeOff', 'Show addressed', { 'data-act': 'toggle-addressed', 'aria-pressed': String(comments.isShowingDone()) });
  doneBtn.append(h('span', { class: 'gl-switch' }, h('i')));
  const syncDone = () => { const v = comments.isShowingDone(); doneBtn.setAttribute('aria-pressed', String(v)); doneBtn.querySelector('svg.gl-ic')!.replaceWith(icon(v ? 'eye' : 'eyeOff')); };
  syncDone();
  doneBtn.onclick = () => { comments.setShowDone(!comments.isShowingDone()); syncDone(); };

  // Contents rail. It is shown in one of three ways:
  //  - docked beside the text, when there is room (automatic, unless the user switched it off);
  //  - pinned: the user switched it on from the toolbar, so it is shown at any width (floating over the page when there is no room);
  //  - peeking: the pointer is at the left edge of the page; it floats over the page and goes away when the pointer moves off it.
  // While it is hidden, a small indicator on the left edge shows that it can be opened.
  let tocBtn: HTMLButtonElement | null = null;
  if (toc) {
    let pref: 'on' | 'off' | null = null;                // 'on' | 'off' | null (automatic)
    let peek = false;
    try { const v = localStorage.getItem('gloss:toc'); pref = v === '1' ? 'on' : v === '0' ? 'off' : null; } catch {}
    const hasRoom = () => innerWidth >= 1280 && !(document.body.classList.contains('gl-sidebar-open') && innerWidth < 1720);
    const docked = () => pref !== 'off' && hasRoom();
    const pinned = () => docked() || pref === 'on';           // visible without the pointer being at the edge
    document.body.classList.add('gl-has-toc');
    const tocButton = labeled('list', 'Contents', { 'data-act': 'toc', title: 'Show or hide the contents' });
    tocBtn = tocButton;
    const edge = h('button', { class: 'gl-toc-edge', 'data-act': 'toc-edge', 'data-gloss-ui': '', 'aria-label': 'Show contents', title: 'Contents: hover here, or click to keep it open' });
    edge.append(icon('chevronRight', 14));
    document.body.append(edge);

    const apply = () => {
      const shown = pinned() || peek, overlay = shown && !docked(), cl = document.body.classList;
      if (cl.contains('gl-toc-on') !== shown) cl.toggle('gl-toc-on', shown);
      if (cl.contains('gl-toc-overlay') !== overlay) cl.toggle('gl-toc-overlay', overlay);
      if (cl.contains('gl-toc-peek') !== (peek && !pinned())) cl.toggle('gl-toc-peek', peek && !pinned());
      tocButton.setAttribute('aria-pressed', String(pinned()));
    };
    const setPeek = (v: boolean) => { if (peek !== v) { peek = v; apply(); } };
    tocButton.onclick = () => {
      pref = pinned() ? 'off' : 'on';
      peek = false;
      try { localStorage.setItem('gloss:toc', pref === 'on' ? '1' : '0'); } catch {}
      apply();
    };
    edge.onclick = () => tocButton.click();                        // touch and keyboard: click keeps it open
    toc.el.querySelector('.gl-toc-close')?.addEventListener('click', () => tocButton.click());

    // pointer at the left edge opens it after a short dwell (so brushing past the edge does nothing); moving away closes it
    const EDGE = 10, TOP = 44, SLACK_X = 80, SLACK_Y = 72;
    let openTimer: ReturnType<typeof setTimeout> | 0 = 0, closeTimer: ReturnType<typeof setTimeout> | 0 = 0;
    // keyboard focus inside the panel: do not close it under the user. (A mouse click also focuses a link; that must not pin it open.)
    const keepOpen = () => toc.el.contains(document.activeElement) && !!document.activeElement?.matches(':focus-visible');
    const onMove = (e: MouseEvent) => {
      if (e.buttons) return;                                    // selecting or dragging: never pop up
      if (!peek) {
        const atEdge = e.clientX <= EDGE && e.clientY > TOP;
        if (atEdge && !pinned()) { if (!openTimer) openTimer = setTimeout(() => { openTimer = 0; setPeek(true); }, 120); }
        else { clearTimeout(openTimer || undefined); openTimer = 0; }
        return;
      }
      // generous slack around the panel, and around the edge tab with the strip between them, so a short panel is easy to stay on
      const r = toc.el.getBoundingClientRect(), t = edge.getBoundingClientRect();
      const top = Math.min(r.top, t.top), bottom = Math.max(r.bottom, t.bottom);
      const inside = e.clientX <= r.right + SLACK_X && e.clientY >= r.top - SLACK_Y && e.clientY <= r.bottom + SLACK_Y
        || e.clientX <= Math.max(t.right, 48) && e.clientY >= top - SLACK_Y && e.clientY <= bottom + SLACK_Y;
      if (inside || keepOpen()) { clearTimeout(closeTimer); closeTimer = 0; }
      else if (!closeTimer) closeTimer = setTimeout(() => { closeTimer = 0; setPeek(false); }, 450);
    };
    document.addEventListener('mousemove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', () => { clearTimeout(openTimer); openTimer = 0; if (!keepOpen()) setPeek(false); });
    edge.addEventListener('focus', () => { if (edge.matches(':focus-visible')) setPeek(true); });   // keyboard users get the same peek (a mouse press focuses the button too, but must just click it)
    toc.el.addEventListener('focusout', (e) => { if (peek && !toc.el.contains(e.relatedTarget as Node | null) && e.relatedTarget !== edge) setPeek(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && peek) setPeek(false); });

    addEventListener('resize', apply);
    new MutationObserver(apply).observe(document.body, { attributes: true, attributeFilter: ['class'] }); // the comment sidebar opening or closing
    apply();
  }

  let savedTimer: ReturnType<typeof setTimeout> | undefined;
  const flashSaved = () => {
    clearTimeout(savedTimer);
    swapIcon(saveBtn, 'check');
    saveBtn.classList.add('saved');
    saveBtn.querySelector('.gl-label')!.textContent = 'Saved';
    savedTimer = setTimeout(() => { swapIcon(saveBtn, 'save'); saveBtn.classList.remove('saved'); saveBtn.querySelector('.gl-label')!.textContent = 'Save'; }, 1600);
  };
  const tellOnce = (k: string, msg: string) => { if (!told.has(k)) { told.add(k); say(msg); } };
  const clearDirty = (at: number) => { if (rev === at) { dirty = false; saveBtn.classList.remove('gl-dirty'); } };

  let savedName: string | null = null;
  const refreshTitle = () => {
    saveBtn.title = `${savedName ? `Saves to ${savedName}. ` : ''}Autosave is ${autosaveOn ? 'on' : 'off'}. Click to save now.`;
  };
  // true when the write went to a file that was not a Gloss document: a copy, not the page being viewed (already announced)
  const noteSave = (r: SaveResult) => {
    if (r.mode !== 'file') return false;
    savedName = r.path || r.name;   // the server reports the full path; the file API only knows the name
    refreshTitle();
    if (r.exact !== false) return false;
    const k = 'copy:' + r.name;
    if (!told.has(k)) {
      told.add(k);
      say(`Saved a NEW file "${r.name}": a copy of this page, not the page itself. To update the original (.../${where()}), use Save ▾ → "Save to a different file…" and choose it.`);
    }
    return true;
  };
  async function doSave({ pick = false }: { pick?: boolean } = {}) {
    const at = rev;
    const r = await saver.save({ pick });
    if (r.mode === 'cancelled') return;
    if (r.mode === 'error') { say(`Save failed (${(r.error as Error | undefined)?.message || 'unknown error'}).${SERVER ? ' Is "gloss serve" still running?' : ''}`); return; }
    if (r.mode !== 'file' && r.mode !== 'download') return;
    clearDirty(at);
    autoPaused = false; // a manual save re-arms autosave
    if (!noteSave(r)) {
      const note = r.merged ? ' (merged changes made to the file since it was opened)' : '';
      say(r.mode === 'file' ? `Saved ${r.name || docName()}${note}`
        : `Downloaded ${docName()}${note}${r.reason ? ` (file access failed: ${r.reason})` : ''}. Replace the original file with it.`);
    }
    flashSaved();
  }
  saveBtn.onclick = () => doSave();
  refreshTitle();
  saver.peekName().then((n) => { if (n) { savedName = n; refreshTitle(); } });
  if (SERVER) { savedName = SERVER.path; refreshTitle(); }

  // Save menu: save now, save to a different file, autosave switch
  const saveMenu = h('div', { class: 'gl-menu' });
  const saveCaret = h('button', { 'data-act': 'save-menu', 'aria-label': 'Save options', title: 'Save options', 'aria-haspopup': 'true', 'aria-expanded': 'false' });
  saveCaret.append(icon('chevron', 14));
  const saveItems = h('div', { class: 'gl-menu-items', role: 'menu' });
  const closeSaveMenu = () => { saveMenu.classList.remove('open'); saveCaret.setAttribute('aria-expanded', 'false'); };
  const saveItem = (label: string, act: string, iconName: IconName, fn: (b: HTMLButtonElement) => unknown) => {
    const b = h('button', { 'data-act': act, role: 'menuitem' });
    b.append(icon(iconName), h('span', null, label));
    b.onclick = async () => { closeSaveMenu(); try { await fn(b); } catch (e) { if ((e as Error).name !== 'AbortError') { console.error(e); say('Save failed: ' + (e as Error).message); } } };
    saveItems.append(b);
    return b;
  };
  saveItem('Save now', 'save-now', 'save', () => doSave());
  if (!SERVER) saveItem('Save to a different file…', 'save-pick', 'copy', () => doSave({ pick: true })); // the server always writes the original file
  const autoItem = saveItem('', 'autosave-toggle', 'check', () => {
    autosaveOn = !autosaveOn;
    try { localStorage.setItem(autoKey, autosaveOn ? '1' : '0'); } catch {}
    if (autosaveOn) { autoPaused = false; if (dirty) scheduleAutosave(); } else clearTimeout(autoTimer);
    syncAutoItem();
    say(autosaveOn ? 'Autosave is on.' : 'Autosave is off. Click Save to write the file.');
  });
  function syncAutoItem() {
    autoItem.querySelector('svg.gl-ic')!.replaceWith(icon(autosaveOn ? 'check' : 'x'));
    autoItem.querySelector('span')!.textContent = `Autosave: ${autosaveOn ? 'on' : 'off'} (click to turn ${autosaveOn ? 'off' : 'on'})`;
    autoItem.setAttribute('role', 'menuitemcheckbox');
    autoItem.setAttribute('aria-checked', String(autosaveOn));
    refreshTitle();
  }
  syncAutoItem();
  saveCaret.onclick = (e: MouseEvent) => { e.stopPropagation(); closeMenu(); const open = saveMenu.classList.toggle('open'); saveCaret.setAttribute('aria-expanded', String(open)); };
  saveMenu.append(saveCaret, saveItems);

  // Autosave: shortly after the last real comment edit, write the file (see save.js for the browser's permission rules).
  function scheduleAutosave() {
    if (!autosaveOn || autoPaused) return;
    clearTimeout(autoTimer);
    autoTimer = setTimeout(runAutosave, 700);
  }
  async function runAutosave() {
    if (!autosaveOn || autoPaused || !dirty) return;
    if (autoRunning) { autoAgain = true; return; }
    autoRunning = true;
    const at = rev;
    try {
      const r = await saver.save({ auto: true });
      if (r.mode === 'file') {
        clearDirty(at);
        flashSaved();
        if (!noteSave(r)) {
          r.merged ? say(`Autosaved ${r.name || docName()} (merged changes made to the file since it was opened)`)
            : tellOnce('autosaved', `Autosave is on: changes are saved to ${r.path || r.name || docName()} as you make them.`);
        }
      } else if (r.mode === 'needs-gesture') tellOnce('gesture', 'Autosave needs your permission to write this file: click Save once.');
      else if (r.mode === 'unsupported') { autoPaused = true; tellOnce('unsupported', 'Autosave is not available in this browser. Save downloads the file.'); }
      else if (r.mode === 'cancelled' || r.mode === 'denied') { autoPaused = true; tellOnce('declined', 'Autosave is off until you click Save.'); }
      else if (r.mode === 'error') tellOnce('error', `Autosave failed (${(r.error as Error | undefined)?.message || 'unknown error'}).${SERVER ? ' Is "gloss serve" still running?' : ' Click Save.'}`);
    } finally {
      autoRunning = false;
      if (autoAgain) { autoAgain = false; scheduleAutosave(); }
    }
  }
  // leaving the tab: flush a pending change now instead of waiting for the timer
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && dirty) { clearTimeout(autoTimer); runAutosave(); } });

  const mdName = () => config.mdName || docName().replace(/\.html?$/i, '') + '.md';

  const menu = h('div', { class: 'gl-menu' });
  const menuBtn = labeled('download', 'Export', { 'data-act': 'export', 'aria-haspopup': 'true', 'aria-expanded': 'false' });
  menuBtn.append(icon('chevron', 14));
  const items = h('div', { class: 'gl-menu-items', role: 'menu' });
  const closeMenu = () => { menu.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); };
  const item = (label: string, act: string, iconName: IconName, fn: () => unknown) => {
    const b = h('button', { 'data-act': act, role: 'menuitem' });
    b.append(icon(iconName), h('span', null, label));
    b.onclick = async () => { closeMenu(); try { await fn(); } catch (e) { if ((e as Error).name !== 'AbortError') { console.error(e); say('Export failed: ' + (e as Error).message); } } };
    items.append(b);
  };
  if (SERVER) {
    item('Write .md + images next to the file', 'export-disk', 'download', async () => {
      const out = await buildExport(root, config);
      const r = await saver.post('/__gloss/export', { doc: SERVER!.doc, md: out.md, mdName: mdName(), exportDir: config.exportDir, images: out.images });
      say(`Wrote ${r.md}${r.images.length ? ` and ${r.images.length} image(s)` : ''}`);
    });
  }
  item('Download as .zip (md + images/)', 'export-zip', 'archive', async () => {
    const out = await buildExport(root, config);
    const enc = new TextEncoder();
    const bytes = (im: ExportResult['images'][number]) => (im.encoding === 'base64' ? Uint8Array.from(atob(im.data), (c) => c.charCodeAt(0)) : enc.encode(im.data));
    const zip = makeZip([{ path: mdName(), data: enc.encode(out.md) }, ...out.images.map((im) => ({ path: im.path, data: bytes(im) }))]);
    const name = mdName().replace(/\.md$/i, '') + '.zip';
    download(name, zip, 'application/zip');
    say(`Downloaded ${name}: ${mdName()} + ${config.imageDir}/ (${out.images.length} image(s)). Unzip it where you want it.`);
  });
  item('Copy markdown', 'export-copy', 'copy', async () => {
    await navigator.clipboard.writeText((await buildExport(root, config, { withImages: false })).md);
    say('Markdown copied (image links point to ' + config.imageDir + '/)');
  });
  menuBtn.onclick = (e: MouseEvent) => { e.stopPropagation(); closeSaveMenu(); const open = menu.classList.toggle('open'); menuBtn.setAttribute('aria-expanded', String(open)); };
  document.addEventListener('click', () => { closeMenu(); closeSaveMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); closeSaveMenu(); } });
  menu.append(menuBtn, items);

  const sep = () => h('span', { class: 'gl-sep', 'aria-hidden': 'true' });   // groups: how it looks | reviewing | the file
  const bar = h('div', { class: 'gl-toolbar', 'data-gloss-ui': '' }, title, h('span', { class: 'gl-spacer' }), ...(tocBtn ? [tocBtn] : []), themeBox, sep(), doneBtn, commentsBtn, sep(), h('div', { class: 'gl-savegroup' }, saveBtn, saveMenu), menu);
  document.body.prepend(bar);
  if (SERVER) startServerSync();
  document.body.append(toast);
  window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); } });

  // ----- live updates when the served file changes on disk (e.g. the AI resolved comments or edited the text) -----
  function showChangedBanner() {
    if (document.querySelector('.gl-banner')) return;
    const reload = h('button', { 'data-act': 'reload' }, 'Reload');
    reload.onclick = () => location.reload();
    const dismiss = h('button', { 'data-act': 'dismiss-banner', 'aria-label': 'Dismiss' });
    dismiss.append(icon('x', 14));
    dismiss.onclick = () => document.querySelector('.gl-banner')?.remove();
    document.body.append(h('div', { class: 'gl-banner', 'data-gloss-ui': '', role: 'status' },
      h('span', null, 'This document was changed on disk.'), reload, dismiss));
  }
  function startServerSync() {
    const query = encodeURIComponent(SERVER!.doc);
    const busy = () => dirty || document.querySelector('.gl-edit-form, .gl-reply-form, .gl-pop.composer') || String(getSelection()).length > 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function onDiskChange(info: { commentsOnly?: boolean }) {
      if (info.commentsOnly) {
        try {
          const res = await fetch(`/__gloss/comments?doc=${query}`, { credentials: 'same-origin' });
          if (res.ok && saver.mergeExternal((await res.json()).comments)) say('Comments updated from the file');
        } catch { /* server gone: nothing to merge */ }
      } else if (busy()) showChangedBanner();
      else { say('The document changed on disk. Reloading…'); setTimeout(() => location.reload(), 500); }
    }
    const es = new EventSource(`/__gloss/events?doc=${query}`);
    es.addEventListener('changed', (ev) => { clearTimeout(timer); timer = setTimeout(() => onDiskChange(JSON.parse(ev.data)), 150); });
  }

  // Programmatic surface used by the CLI and tests.
  const api: GlossApi = {
    version: '0.1.0',
    config,
    themes: Object.keys(THEMES),
    comments,
    serialize: saver.serialize,
    buildExport: (opts?: { format?: 'png' | 'svg'; withImages?: boolean }) => buildExport(root, config, opts),
    readComments: () => readComments(saver.serialize()),
    isDirty: () => dirty,
    autosave: { get enabled() { return autosaveOn; }, paused: () => autoPaused, flush: runAutosave },
    server: SERVER ? { path: SERVER.path } : null,
    toc: toc ? { count: toc.count, active: toc.active } : null,
    motion: { isOff: motion.isOff, progress: motion.progress },
  };
  window.Gloss = api;
  document.documentElement.dataset.glossReady = '1';
  document.dispatchEvent(new CustomEvent('gloss:ready'));
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
