import { newId } from './shared/doc.ts';
import { icon, type IconName } from './icons.ts';
import type { Anchor, GlossComment, GlossConfig } from './types/doc.ts';

type Range2 = { start: number; end: number };
type Counts = { open: number; done: number };

export interface Comments {
  get: () => GlossComment[];
  load: (list: GlossComment[]) => void;
  add: (anchor: Anchor, body: string) => GlossComment;
  setStatus: (id: string, status: string, by?: string) => void;
  reply: (id: string, body: string) => void;
  remove: (id: string) => void;
  edit: (id: string, body: string, replyIndex?: number) => boolean;
  counts: () => Counts;
  isShowingDone: () => boolean;
  setShowDone: (v: boolean) => void;
  toggleSidebar: () => void;
  setSidebar: (open: boolean) => void;
  isOrphan: (id: string) => boolean;
}

// ---------- text-domain helpers ----------
// Anchors are offsets into the concatenation of a block's text nodes, skipping KaTeX's hidden MathML
// duplicate. The domain is independent of <mark> wrappers, so highlights can be re-applied freely.

function textNodes(block: Element): Text[] {
  const w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement!.closest('.katex-mathml') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const out: Text[] = [];
  while (w.nextNode()) out.push(w.currentNode as Text);
  return out;
}
const blockText = (block: Element) => textNodes(block).map((n) => n.data).join('');

function rangeOffsets(block: Element, range: Range): Range2 | null {
  let pos = 0, start: number | undefined, end: number | undefined;
  for (const n of textNodes(block)) {
    const len = n.data.length;
    if (n === range.startContainer) start = pos + range.startOffset;
    else if (start === undefined && range.comparePoint(n, 0) === 0) start = pos;
    if (n === range.endContainer) end = pos + range.endOffset;
    else if (range.comparePoint(n, 0) === 0 && range.comparePoint(n, len) <= 0) end = pos + len;
    pos += len;
  }
  if (start === undefined) return null;
  if (end === undefined) end = pos;
  return end > start ? { start, end } : null;
}

function commonSuffix(a: string, b: string) { let i = 0; while (i < a.length && i < b.length && a[a.length - 1 - i] === b[b.length - 1 - i]) i++; return i; }
function commonPrefix(a: string, b: string) { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; }

// Finds the occurrence of anchor.quote that best matches the recorded surrounding text.
function locate(text: string, a: Anchor): Range2 | null {
  let best: Range2 | null = null, bestScore = -Infinity;
  for (let i = text.indexOf(a.quote); i !== -1; i = text.indexOf(a.quote, i + 1)) {
    const score = commonSuffix(a.prefix || '', text.slice(0, i)) + commonPrefix(a.suffix || '', text.slice(i + a.quote.length))
      - Math.abs(i - (a.start ?? i)) / 1e6;
    if (score > bestScore) { bestScore = score; best = { start: i, end: i + a.quote.length }; }
  }
  return best;
}

function wrap(block: Element, start: number, end: number, cid: string, cls: string) {
  const parts: [Text, number, number][] = [];
  let pos = 0;
  for (const n of textNodes(block)) {
    const len = n.data.length;
    const s = Math.max(start, pos), e = Math.min(end, pos + len);
    if (s < e && n.data.slice(s - pos, e - pos).trim()) parts.push([n, s - pos, e - pos]);
    pos += len;
  }
  for (const [n, s, e] of parts) {
    if (e < n.data.length) n.splitText(e);
    const mid = s > 0 ? n.splitText(s) : n;
    const mark = document.createElement('mark');
    mark.className = 'gl-hl' + cls;
    mark.dataset.cid = cid;
    mid.parentNode!.insertBefore(mark, mid);
    mark.append(mid);
  }
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string | null, text?: string | null): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
// button with an icon and a text label (the label span is the last child so it can be re-labelled)
const iconBtn = (name: IconName, text: string, cls?: string) => { const b = el('button', cls || null); b.append(icon(name, 14), el('span', null, text)); return b; };
// Enter confirms, Shift+Enter inserts a newline (the textarea default), Esc cancels.
// The Enter that commits an IME composition (CJK input) must not confirm, hence the isComposing check.
const enterKeys = (onConfirm: () => void, onCancel?: () => void) => (e: KeyboardEvent) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onConfirm(); }
  else if (e.key === 'Escape' && onCancel) { e.preventDefault(); onCancel(); }
};
const fmtDate = (iso?: string) => { try { return new Date(iso!).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch { return iso || ''; } };

// ---------- controller ----------

export function createComments({ root, initial, config, onChange, onCountChange }: {
  root: Element;
  initial: GlossComment[];
  config: GlossConfig;
  onChange?: (list: GlossComment[]) => void;
  onCountChange?: (c: Counts) => void;
}): Comments {
  let comments: GlossComment[] = Array.isArray(initial) ? initial : [];
  let showDone = false;
  const orphans = new Set<string>();
  const seenCards = new Set<string>(); // cards already shown; only new ones get the entrance animation
  const positions = new Map<string, Range2>(); // comment id -> located range; kept out of the comment objects so it is never saved
  const store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };
  const load = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
  showDone = load('gloss:showDone') === '1';
  let sidebarOpen = load('gloss:sidebar') === '1';

  const sidebar = el('aside', 'gl-sidebar');
  sidebar.dataset.glossUi = '';
  sidebar.setAttribute('aria-label', 'Comments');
  const pop = el('div', 'gl-pop');
  pop.dataset.glossUi = '';
  pop.hidden = true;
  document.body.append(sidebar, pop);

  const blockEl = (id: string | undefined) => [...root.querySelectorAll<HTMLElement>('[data-block]')].find((b) => b.dataset.block === id);
  const visible = (c: GlossComment) => showDone || c.status !== 'done';

  function clearMarks() {
    root.querySelectorAll('mark.gl-hl').forEach((m) => {
      const p = m.parentNode!;
      while (m.firstChild) p.insertBefore(m.firstChild, m);
      m.remove();
      p.normalize();
    });
    root.querySelectorAll('figure.gl-has-comment').forEach((f) => { f.classList.remove('gl-has-comment'); f.querySelector(':scope > .gl-badge')?.remove(); });
  }

  function applyHighlights() {
    clearMarks();
    orphans.clear();
    positions.clear();
    for (const c of comments) {
      const block = blockEl(c.anchor?.block);
      if (!block) { orphans.add(c.id); continue; }
      if (!visible(c)) continue;
      if (block.tagName === 'FIGURE') {
        block.classList.add('gl-has-comment');
        let badge = block.querySelector<HTMLElement>(':scope > .gl-badge');
        if (!badge) { badge = el('button', 'gl-badge', '0'); badge.setAttribute('aria-label', 'Show comments on this figure'); badge.dataset.glossUi = ''; badge.title = 'Show comments'; block.append(badge); }
        badge.textContent = String(+(badge.textContent ?? 0) + 1);
        badge.onclick = () => { setSidebar(true); focusCard(c.id); };
        continue;
      }
      const pos = c.anchor.quote ? locate(blockText(block), c.anchor) : null;
      if (!pos) { orphans.add(c.id); continue; }
      positions.set(c.id, pos);
      wrap(block, pos.start, pos.end, c.id, c.status === 'done' ? ' gl-done' : '');
    }
  }

  // refresh = re-render only; changed = a real edit to the comment data (marks the doc unsaved)
  function refresh() {
    applyHighlights();
    renderSidebar();
    onCountChange?.(counts());
  }
  function changed() {
    refresh();
    onChange?.(comments);
  }
  const counts = () => ({ open: comments.filter((c) => c.status !== 'done').length, done: comments.filter((c) => c.status === 'done').length });

  // ----- mutations -----
  function add(anchor: Anchor, body: string): GlossComment {
    const c: GlossComment = { id: newId('c'), anchor, body, author: config.author ?? 'You', created: new Date().toISOString(), status: 'open', replies: [] };
    comments.push(c);
    changed();
    setSidebar(true);
    focusCard(c.id);
    // pulse the new highlight once so the eye finds where the comment attached
    root.querySelectorAll(`mark[data-cid="${c.id}"]`).forEach((m) => { m.classList.add('fresh'); setTimeout(() => m.classList.remove('fresh'), 1400); });
    return c;
  }
  function setStatus(id: string, status: string, by?: string) {
    const c = comments.find((x) => x.id === id);
    if (!c) return;
    c.status = status;
    if (status === 'done') { c.resolvedBy = by || config.author || 'You'; c.resolvedAt = new Date().toISOString(); }
    else { delete c.resolvedBy; delete c.resolvedAt; delete c.resolution; }
    changed();
  }
  function reply(id: string, body: string) {
    const c = comments.find((x) => x.id === id);
    if (!c || !body.trim()) return;
    (c.replies ||= []).push({ author: config.author ?? 'You', body: body.trim(), created: new Date().toISOString() });
    changed();
  }
  // Edit a comment's text, or one of its replies (replyIndex). Returns false when the text is empty.
  function editText(id: string, body: string, replyIndex?: number): boolean {
    const c = comments.find((x) => x.id === id);
    const target = c && (replyIndex == null ? c : c.replies?.[replyIndex]);
    const text = (body || '').trim();
    if (!target || !text) return false;
    if (target.body === text) return true; // unchanged: not an edit
    target.body = text;
    target.edited = new Date().toISOString();
    changed();
    return true;
  }
  function remove(id: string) {
    const card = sidebar.querySelector(`.gl-card[data-cid="${id}"]`);
    comments = comments.filter((c) => c.id !== id);
    if (!card || document.documentElement.dataset.motion === 'off') return changed();
    // data, highlights and counts update now; the card plays an exit animation before the list re-renders
    card.classList.add('leaving');
    applyHighlights();
    onChange?.(comments);
    onCountChange?.(counts());
    setTimeout(renderSidebar, 190);
  }

  // ----- sidebar -----
  function setSidebar(open: boolean) {
    sidebarOpen = open;
    store('gloss:sidebar', open ? '1' : '0');
    document.body.classList.toggle('gl-sidebar-open', open);
    sidebar.classList.toggle('open', open);
  }
  function setShowDone(v: boolean) {
    showDone = v;
    store('gloss:showDone', v ? '1' : '0');
    refresh(); // a view preference, not an edit
  }

  function focusCard(id: string) {
    const card = sidebar.querySelector(`[data-cid="${id}"]`);
    card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    card?.classList.add('flash');
    setTimeout(() => card?.classList.remove('flash'), 1200);
  }
  function focusMark(id: string) {
    const m = root.querySelector(`mark[data-cid="${id}"]`) || blockEl(comments.find((c) => c.id === id)?.anchor.block) || null;
    m?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    root.querySelectorAll(`mark[data-cid="${id}"]`).forEach((x) => { x.classList.add('flash'); setTimeout(() => x.classList.remove('flash'), 1200); });
  }

  // Replace a text element with an inline editor. Enter saves, Shift+Enter adds a line, Esc cancels.
  function startEdit(textEl: HTMLElement, current: string, save: (v: string) => boolean, trigger?: HTMLElement) {
    if (textEl.parentElement?.querySelector(':scope > .gl-edit-form')) return;
    const form = el('div', 'gl-edit-form');
    const ta = el('textarea');
    ta.value = current;
    ta.rows = Math.min(8, Math.max(2, current.split('\n').length));
    ta.setAttribute('aria-label', 'Edit text');
    const cancel = el('button', null, 'Cancel'); cancel.dataset.act = 'cancel-edit';
    const ok = el('button', 'primary', 'Save'); ok.dataset.act = 'save-edit';
    const done = () => { form.replaceWith(textEl); if (trigger) trigger.hidden = false; };
    const confirm = () => {
      if (!save(ta.value)) { ta.focus(); return; }   // empty text is refused: the editor stays open
      if (form.isConnected) done();                  // unchanged text re-renders nothing, so close the editor ourselves
    };
    cancel.onclick = done;
    ok.onclick = confirm;
    ta.onkeydown = enterKeys(confirm, done);
    const row = el('div', 'gl-row'); row.append(cancel, ok);
    form.append(ta, row);
    textEl.replaceWith(form);
    if (trigger) trigger.hidden = true;
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }

  function renderSidebar() {
    const { open, done } = counts();
    sidebar.replaceChildren();
    const head = el('div', 'gl-sb-head');
    head.append(el('strong', null, 'Comments'), el('span', 'gl-muted', `${open} open · ${done} addressed`));
    const close = el('button', 'gl-icon'); close.append(icon('x', 14)); close.setAttribute('aria-label', 'Close comments');
    close.title = 'Close';
    close.onclick = () => setSidebar(false);
    head.append(close);
    sidebar.append(head);

    const order = (c: GlossComment) => {
      const b = blockEl(c.anchor?.block);
      const bi = b ? [...root.querySelectorAll('[data-block]')].indexOf(b) : 1e9;
      return bi * 1e6 + (positions.get(c.id)?.start ?? 0);
    };
    const list = comments.filter(visible).sort((a, b) => order(a) - order(b));
    if (!list.length) sidebar.append(el('p', 'gl-muted gl-empty', done && !showDone ? 'No open comments.' : 'Select text in the document to add a comment.'));

    for (const c of list) {
      const card = el('div', 'gl-card' + (c.status === 'done' ? ' done' : ''));
      card.dataset.cid = c.id;
      if (!seenCards.has(c.id)) { seenCards.add(c.id); card.classList.add('enter'); card.style.setProperty('--i', String(Math.min(list.indexOf(c), 8))); }
      if (c.anchor?.quote) {
        const quote = c.anchor.quote;
        const q = el('blockquote', 'gl-quote', quote.length > 160 ? quote.slice(0, 157) + '…' : quote);
        q.onclick = () => focusMark(c.id);
        card.append(q);
      } else {
        const q = el('div', 'gl-quote gl-muted', `Figure: ${c.anchor?.block}`);
        q.onclick = () => focusMark(c.id);
        card.append(q);
      }
      if (orphans.has(c.id)) card.append(el('div', 'gl-orphan', 'Orphaned: the commented text no longer exists in the doc'));
      const bodyEl = el('div', 'gl-body', c.body);
      card.append(bodyEl);
      card.append(el('div', 'gl-meta gl-muted', `${c.author || ''} · ${fmtDate(c.created)}${c.edited ? ' · edited' : ''}`));
      if (c.status === 'done') {
        card.append(el('div', 'gl-resolution', `✓ Addressed by ${c.resolvedBy || 'someone'}${c.resolution ? ': ' + c.resolution : ''}`));
      }
      (c.replies || []).forEach((r, ri) => {
        const rb = el('div', 'gl-reply');
        const rbody = el('div', 'gl-body', r.body);
        const redit = el('button', 'gl-icon-btn'); redit.append(icon('edit', 13));
        redit.dataset.act = 'edit-reply'; redit.title = 'Edit reply'; redit.setAttribute('aria-label', 'Edit reply');
        redit.onclick = () => startEdit(rbody, r.body, (v) => editText(c.id, v, ri), redit);
        rb.append(rbody, el('div', 'gl-meta gl-muted', `${r.author || ''} · ${fmtDate(r.created)}${r.edited ? ' · edited' : ''}`), redit);
        card.append(rb);
      });
      const actions = el('div', 'gl-actions');
      const toggle = iconBtn(c.status === 'done' ? 'undo' : 'check', c.status === 'done' ? 'Reopen' : 'Resolve');
      toggle.dataset.act = c.status === 'done' ? 'reopen' : 'resolve';
      toggle.onclick = () => setStatus(c.id, c.status === 'done' ? 'open' : 'done', config.author);
      const editBtn = iconBtn('edit', 'Edit');
      editBtn.dataset.act = 'edit';
      editBtn.onclick = () => startEdit(bodyEl, c.body, (v) => editText(c.id, v), editBtn);
      const rep = iconBtn('reply', 'Reply');
      rep.dataset.act = 'reply';
      rep.onclick = () => {
        if (card.querySelector('.gl-reply-form')) return;
        const f = el('div', 'gl-reply-form');
        const ta = el('textarea');
        ta.rows = 2;
        ta.placeholder = 'Reply… (Enter to send, Shift+Enter for a new line)';
        const send = el('button', 'primary', 'Send');
        send.onclick = () => reply(c.id, ta.value);
        ta.onkeydown = enterKeys(() => send.click(), () => f.remove());
        f.append(ta, send);
        card.insertBefore(f, actions);
        ta.focus();
      };
      const del = iconBtn('trash', 'Delete', 'danger');
      del.dataset.act = 'delete';
      del.onclick = () => {
        if (del.dataset.armed) return remove(c.id);
        del.dataset.armed = '1';
        del.lastChild!.textContent = 'Confirm delete?';
        setTimeout(() => { if (del.isConnected) { delete del.dataset.armed; del.lastChild!.textContent = 'Delete'; } }, 3000);
      };
      actions.append(toggle, editBtn, rep, del);
      card.append(actions);
      sidebar.append(card);
    }
  }

  // ----- selection popover -----
  let pending: Anchor | null = null;

  function hidePop() { pop.hidden = true; pop.replaceChildren(); pending = null; }

  let anchorRect: DOMRect | null = null;
  function showPop(anchor: Anchor, rect: DOMRect) {
    anchorRect = rect;
    pending = anchor;
    pop.replaceChildren();
    const btn = iconBtn('message', 'Comment', 'gl-pop-btn');
    btn.dataset.act = 'add-comment';
    btn.onclick = () => openComposer(pending!, anchorRect!); // anchor to the selection, not to the small button
    pop.append(btn);
    place(rect);
    pop.hidden = false;
  }
  function place(rect: DOMRect) {
    const w = pop.offsetWidth || 110;
    const h = pop.offsetHeight || 36;
    // above the selection when it fits under the toolbar, otherwise below it; either way never on top of the text
    const above = rect.top - h - 8;
    const top = above >= 52 ? above : rect.bottom + 8;
    pop.style.top = `${top}px`;
    pop.style.left = `${Math.min(Math.max(8, rect.left + rect.width / 2 - w / 2), window.innerWidth - w - 8)}px`;
  }
  function openComposer(anchor: Anchor, rect: DOMRect) {
    pop.hidden = false;
    pop.replaceChildren();
    pop.classList.add('composer');
    const ta = el('textarea');
    ta.rows = 3;
    ta.placeholder = 'Add a comment… (Enter to submit, Shift+Enter for a new line)';
    const row = el('div', 'gl-row');
    const cancel = el('button', null, 'Cancel');
    const ok = el('button', 'primary', 'Comment');
    ok.dataset.act = 'submit-comment';
    const submit = () => { if (!ta.value.trim()) return; add(anchor, ta.value.trim()); close(); };
    const close = () => { pop.classList.remove('composer'); hidePop(); getSelection()?.removeAllRanges(); };
    ok.onclick = submit;
    cancel.onclick = close;
    ta.onkeydown = enterKeys(submit, close);
    row.append(cancel, ok);
    pop.append(ta, row);
    place(rect);
    ta.focus();
  }

  function anchorFromSelection() {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    const startEl = range.startContainer.nodeType === 1 ? (range.startContainer as Element) : range.startContainer.parentElement;
    const block = startEl?.closest<HTMLElement>('.gl-md');
    if (!block) return null;
    const off = rangeOffsets(block, range);
    if (!off) return null;
    const text = blockText(block);
    let { start, end } = off;
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    if (end <= start) return null;
    return {
      anchor: { block: block.dataset.block!, quote: text.slice(start, end), prefix: text.slice(Math.max(0, start - 32), start), suffix: text.slice(end, end + 32), start },
      rect: range.getBoundingClientRect(),
    };
  }

  function onSelect() {
    if (pop.classList.contains('composer')) return;
    const a = anchorFromSelection();
    if (a) showPop(a.anchor, a.rect); else hidePop();
  }
  document.addEventListener('mouseup', (e) => { if (!pop.contains(e.target as Node)) setTimeout(onSelect, 0); });
  document.addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow') || e.key === 'Shift') onSelect(); });
  document.addEventListener('mousedown', (e) => { if (!pop.contains(e.target as Node) && !pop.classList.contains('composer')) hidePop(); });
  pop.addEventListener('mousedown', (e) => { if ((e.target as Element).tagName !== 'TEXTAREA') e.preventDefault(); }); // keep the selection alive

  // Whole-figure comments
  root.addEventListener('click', (e) => {
    const mark = (e.target as Element).closest?.<HTMLElement>('mark.gl-hl');
    if (mark) { setSidebar(true); focusCard(mark.dataset.cid!); return; }
  });
  function attachFigureButtons() {
    for (const fig of root.querySelectorAll('figure[data-gloss-figure]')) {
      if (fig.querySelector(':scope > .gl-fig-btn')) continue;
      const b = el('button', 'gl-fig-btn'); b.append(icon('message', 14)); b.setAttribute('aria-label', 'Comment on this figure');
      b.dataset.glossUi = '';
      b.title = 'Comment on this figure';
      b.dataset.act = 'comment-figure';
      b.onclick = () => openComposer({ block: fig.id, quote: '' }, b.getBoundingClientRect());
      fig.append(b);
    }
  }

  attachFigureButtons();
  setSidebar(sidebarOpen);
  changed();

  return {
    get: () => comments,
    // Replace the list after a save-time merge; not a user edit, so it does not mark the doc dirty.
    load(list: GlossComment[]) { comments = list; refresh(); },
    add, setStatus, reply, remove, edit: editText,
    counts,
    isShowingDone: () => showDone,
    setShowDone,
    toggleSidebar: () => setSidebar(!sidebarOpen),
    setSidebar,
    isOrphan: (id) => orphans.has(id),
  };
}
