// Resizable table columns. A drag handle sits on the right edge of every header cell. The first resize freezes the
// current column widths into a <colgroup> + table-layout:fixed, after which the table can grow past the page column
// (the scroll box then scrolls sideways). Widths are a reading preference: kept in localStorage per document/table,
// never written into the document, so resizing does not mark the doc as unsaved.

const MIN = 48;
const GUTTER = 16; // space kept between a wide table and the window edge, the contents rail and the comment sidebar
const keyOf = (blockId: string, index: number) => `gloss:cols:${location.pathname}#${blockId}:${index}`;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

function headerCells(table: HTMLTableElement): HTMLTableCellElement[] {
  return [...(table.tHead?.rows[0]?.cells || [])];
}

function setWidths(table: HTMLTableElement, widths: number[]) {
  let group = table.querySelector<HTMLTableColElement>(':scope > colgroup.gl-cols');
  if (!group) {
    const created = document.createElement('colgroup');
    created.className = 'gl-cols';
    widths.forEach(() => created.append(document.createElement('col')));
    table.prepend(created);
    group = created;
  }
  const cols = group;
  widths.forEach((w, i) => { (cols.children[i] as HTMLElement).style.width = `${w}px`; });
  table.style.width = `${sum(widths)}px`;
  table.classList.add('gl-table-fixed');
}

const currentWidths = (table: HTMLTableElement): number[] => {
  const cg = table.querySelector(':scope > colgroup.gl-cols');
  return cg ? [...cg.children].map((c) => parseFloat((c as HTMLElement).style.width)) : headerCells(table).map((th) => Math.round(th.getBoundingClientRect().width));
};

function reset(table: HTMLTableElement, key: string) {
  table.querySelector(':scope > colgroup.gl-cols')?.remove();
  table.style.width = '';
  table.classList.remove('gl-table-fixed');
  try { localStorage.removeItem(key); } catch {}
  for (const h of table.querySelectorAll('.gl-col-resize')) h.setAttribute('aria-valuenow', String(Math.round(h.parentElement!.getBoundingClientRect().width)));
}

// ---------- placing wide tables ----------
// A table may use all the room between the contents rail (left) and the window edge / comment sidebar (right).
// It stays centred on the reading column while it fits symmetrically; a wider table slides to the side that has room.
// CSS cannot know the table's own width, so this is measured here (CSS keeps a centred, capped fallback).
function bounds() {
  const doc = document.documentElement;
  let left = GUTTER, right = doc.clientWidth - GUTTER;
  if (document.body.classList.contains('gl-sidebar-open') && doc.clientWidth >= 1100) right -= 360; // the sidebar only pushes the page on wide screens
  const toc = document.querySelector('.gl-toc');
  // layout position (offsetLeft/Width), not getBoundingClientRect: the rail slides in with a transform and must not be measured mid-slide
  if (toc && getComputedStyle(toc).display !== 'none' && !document.body.classList.contains('gl-toc-overlay')) left = Math.max(left, (toc as HTMLElement).offsetLeft + (toc as HTMLElement).offsetWidth + GUTTER);
  return { left, right };
}

export function fitWrap(wrap: Element) {
  const scroll = wrap.firstElementChild as HTMLElement | null;
  if (!scroll) return;
  const col = wrap.getBoundingClientRect();                  // the wrapper is exactly as wide as the reading column
  const { left, right } = bounds();
  scroll.style.maxWidth = `${Math.max(col.width, right - left)}px`;
  wrap.classList.add('gl-fit');
  scroll.style.marginLeft = '0px';
  const w = scroll.getBoundingClientRect().width;
  const want = Math.min(Math.max(col.left + col.width / 2 - w / 2, left), right - w);
  scroll.style.marginLeft = `${Math.round(want - col.left)}px`;
}

function watchLayout(root: Element) {
  let queued = false;
  const fitAll = () => root.querySelectorAll('.gl-table-wrap').forEach(fitWrap);
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; fitAll(); }); } };
  const ro = new ResizeObserver(schedule);
  ro.observe(document.body);                                 // window resizes, the sidebar opening and closing
  root.querySelectorAll('.gl-table-wrap table').forEach((t) => ro.observe(t)); // column resizes, fonts arriving
  new MutationObserver(schedule).observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true }); // rail toggled or created
  addEventListener('resize', schedule);
  document.fonts?.ready.then(schedule);
  fitAll();
}

export function initTables(root: Element) {
  let n = 0;
  for (const block of root.querySelectorAll<HTMLElement>('.gl-md')) {
    let index = 0;
    for (const table of block.querySelectorAll<HTMLTableElement>('.gl-table-scroll > table')) {
      const key = keyOf(block.dataset.block || `b${n}`, index++);
      n++;
      const ths = headerCells(table);
      if (!ths.length) continue;
      const scroll = table.parentElement!;

      const save = () => { try { localStorage.setItem(key, JSON.stringify(currentWidths(table))); } catch {} };

      // resize column i so that its right edge ends at `target` (a viewport x coordinate); re-centering moves the
      // table while it grows, so iterate a few times until the handle really is under the pointer
      const dragTo = (i: number, target: number) => {
        const handle = ths[i].querySelector('.gl-col-resize')!;
        const want = target;   // not clamped to the visible box: a column may grow past it (the box then scrolls)
        for (let k = 0; k < 6; k++) {
          const err = want - ths[i].getBoundingClientRect().right;
          if (Math.abs(err) < 0.75) break;
          const w = currentWidths(table);
          w[i] = Math.max(MIN, Math.round(w[i] + err));
          setWidths(table, w);
          fitWrap(scroll.parentElement!);                  // the table re-centres as it grows: re-place it before measuring again
          if (w[i] === MIN && err < 0) break;
        }
        handle.setAttribute('aria-valuenow', String(Math.round(ths[i].getBoundingClientRect().width)));
      };

      ths.forEach((th, i) => {
        const h = document.createElement('span');
        h.className = 'gl-col-resize';
        h.dataset.glossUi = '';
        h.setAttribute('role', 'separator');
        h.setAttribute('aria-orientation', 'vertical');
        h.setAttribute('aria-label', `Resize column: ${th.textContent!.trim()} (double-click to reset)`);
        h.setAttribute('aria-valuemin', String(MIN));
        h.tabIndex = 0;
        th.append(h);

        h.addEventListener('mousedown', (e) => e.preventDefault()); // no text selection while grabbing the handle (browsers that start it from mousedown)
        h.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          h.setPointerCapture(e.pointerId);
          if (!table.classList.contains('gl-table-fixed')) setWidths(table, currentWidths(table)); // freeze first
          document.body.classList.add('gl-resizing');
          h.classList.add('active');
          // Holding the pointer near the right edge keeps widening the column and scrolls to keep its handle in view
          // (the pointer cannot go further than the window edge, so "drag further" would otherwise be impossible).
          const EDGE = 28;
          const grab = e.clientX - ths[i].getBoundingClientRect().right;   // where on the handle it was grabbed: keep that offset, no jump
          let lastX = e.clientX, raf = 0;
          const edgeDistance = () => lastX - (scroll.getBoundingClientRect().right - EDGE);
          const move = (ev: PointerEvent) => { lastX = ev.clientX; if (edgeDistance() <= 0) dragTo(i, lastX - grab); };
          const tick = () => {
            raf = requestAnimationFrame(tick);
            const d = edgeDistance();
            if (d <= 0) return;
            dragTo(i, ths[i].getBoundingClientRect().right + Math.min(24, 4 + d * 0.25));
            const over = ths[i].getBoundingClientRect().right - (scroll.getBoundingClientRect().right - 4);
            if (over > 0) scroll.scrollLeft += over;
          };
          raf = requestAnimationFrame(tick);
          const up = () => {
            cancelAnimationFrame(raf);
            h.removeEventListener('pointermove', move);
            h.removeEventListener('pointerup', up);
            h.removeEventListener('pointercancel', up);
            document.body.classList.remove('gl-resizing');
            h.classList.remove('active');
            save();
          };
          h.addEventListener('pointermove', move);
          h.addEventListener('pointerup', up);
          h.addEventListener('pointercancel', up);
        });
        h.addEventListener('dblclick', (e) => { e.preventDefault(); reset(table, key); });
        h.addEventListener('click', (e) => e.stopPropagation());
        h.addEventListener('keydown', (e) => {
          const step = e.shiftKey ? 64 : 16;
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            if (!table.classList.contains('gl-table-fixed')) setWidths(table, currentWidths(table));
            const w = currentWidths(table);
            w[i] = Math.max(MIN, w[i] + (e.key === 'ArrowRight' ? step : -step));
            setWidths(table, w);
            h.setAttribute('aria-valuenow', String(w[i]));
            save();
          } else if (e.key === 'Home' || e.key === 'Escape') { e.preventDefault(); reset(table, key); }
        });
      });

      // restore a remembered layout (ignored when the table's shape changed)
      try {
        const saved = JSON.parse(localStorage.getItem(key) || 'null');
        if (Array.isArray(saved) && saved.length === ths.length && saved.every((w: unknown) => typeof w === 'number' && Number.isFinite(w) && w >= MIN)) setWidths(table, saved);
      } catch {}
    }
  }
  watchLayout(root);
}
