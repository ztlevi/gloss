// Resizable table columns. A drag handle sits on the right edge of every header cell. The first resize freezes the
// current column widths into a <colgroup> + table-layout:fixed, after which the table can grow past the page column
// (the scroll box then scrolls sideways). Widths are a reading preference: kept in localStorage per document/table,
// never written into the document, so resizing does not mark the doc as unsaved.

const MIN = 48;
const keyOf = (blockId, index) => `gloss:cols:${location.pathname}#${blockId}:${index}`;
const sum = (a) => a.reduce((x, y) => x + y, 0);

function headerCells(table) {
  return [...(table.tHead?.rows[0]?.cells || [])];
}

function setWidths(table, widths) {
  let cg = table.querySelector(':scope > colgroup.gl-cols');
  if (!cg) {
    cg = document.createElement('colgroup');
    cg.className = 'gl-cols';
    widths.forEach(() => cg.append(document.createElement('col')));
    table.prepend(cg);
  }
  widths.forEach((w, i) => { cg.children[i].style.width = `${w}px`; });
  table.style.width = `${sum(widths)}px`;
  table.classList.add('gl-table-fixed');
}

const currentWidths = (table) => {
  const cg = table.querySelector(':scope > colgroup.gl-cols');
  return cg ? [...cg.children].map((c) => parseFloat(c.style.width)) : headerCells(table).map((th) => Math.round(th.getBoundingClientRect().width));
};

function reset(table, key) {
  table.querySelector(':scope > colgroup.gl-cols')?.remove();
  table.style.width = '';
  table.classList.remove('gl-table-fixed');
  try { localStorage.removeItem(key); } catch {}
  for (const h of table.querySelectorAll('.gl-col-resize')) h.setAttribute('aria-valuenow', String(Math.round(h.parentElement.getBoundingClientRect().width)));
}

export function initTables(root) {
  let n = 0;
  for (const block of root.querySelectorAll('.gl-md')) {
    let index = 0;
    for (const table of block.querySelectorAll('.gl-table-scroll > table')) {
      const key = keyOf(block.dataset.block || `b${n}`, index++);
      n++;
      const ths = headerCells(table);
      if (!ths.length) continue;
      const scroll = table.parentElement;

      const save = () => { try { localStorage.setItem(key, JSON.stringify(currentWidths(table))); } catch {} };

      // resize column i so that its right edge ends at `target` (a viewport x coordinate); re-centering moves the
      // table while it grows, so iterate a few times until the handle really is under the pointer
      const dragTo = (i, target) => {
        const handle = ths[i].querySelector('.gl-col-resize');
        const bounds = scroll.getBoundingClientRect();
        const want = Math.min(Math.max(target, bounds.left + 12), bounds.right - 4);
        for (let k = 0; k < 6; k++) {
          const err = want - ths[i].getBoundingClientRect().right;
          if (Math.abs(err) < 0.75) break;
          const w = currentWidths(table);
          w[i] = Math.max(MIN, Math.round(w[i] + err));
          setWidths(table, w);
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
        h.setAttribute('aria-label', `Resize column: ${th.textContent.trim()} (double-click to reset)`);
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
          const move = (ev) => dragTo(i, ev.clientX);
          const up = () => {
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
        if (Array.isArray(saved) && saved.length === ths.length && saved.every((w) => Number.isFinite(w) && w >= MIN)) setWidths(table, saved);
      } catch {}
    }
  }
}
