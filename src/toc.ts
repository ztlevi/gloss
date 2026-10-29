import { icon } from './icons.ts';

export interface Toc { el: HTMLElement; count: number; active: () => string | undefined }

const slug = (t: string | null) => (t ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'section';

// Floating table of contents with scroll-spy. Heading ids are added to the live DOM only; the source is never touched.
export function createToc({ root, onScroll, isOff }: { root: Element; onScroll: (f: () => void) => void; isOff: () => boolean }): Toc | null {
  const heads = [...root.querySelectorAll<HTMLElement>('.gl-md h2, .gl-md h3')];
  if (heads.length < 2) return null;

  const used = new Set([...document.querySelectorAll('[id]')].map((e) => e.id));
  for (const hd of heads) {
    if (hd.id) continue;
    const base = 'h-' + slug(hd.textContent);
    let id = base, n = 2;
    while (used.has(id)) id = `${base}-${n++}`;
    hd.id = id;
    used.add(id);
  }

  const nav = document.createElement('nav');
  nav.className = 'gl-toc';
  nav.dataset.glossUi = '';
  nav.setAttribute('aria-label', 'Contents');
  const title = document.createElement('div');
  title.className = 'gl-toc-title';
  title.append(icon('list', 14), Object.assign(document.createElement('span'), { textContent: 'Contents' }));
  const close = document.createElement('button');   // only visible when the rail floats over the page
  close.className = 'gl-toc-close';
  close.dataset.act = 'toc-close';
  close.setAttribute('aria-label', 'Hide contents');
  close.append(icon('x', 14));
  title.append(close);
  const ol = document.createElement('ol');
  const links = new Map<HTMLElement, HTMLAnchorElement>();
  for (const hd of heads) {
    const li = document.createElement('li');
    li.className = hd.tagName === 'H3' ? 'l3' : 'l2';
    const a = document.createElement('a');
    a.href = '#' + hd.id;
    a.textContent = hd.textContent;
    a.onclick = (e) => {
      e.preventDefault();
      pinned = hd; // stays active even if the page cannot scroll far enough to put it at the top
      hd.scrollIntoView({ behavior: isOff() ? 'auto' : 'smooth', block: 'start' });
      setActive(hd);
    };
    li.append(a);
    ol.append(li);
    links.set(hd, a);
  }
  nav.append(title, ol);
  document.body.append(nav);

  let current: HTMLElement | null = null;
  let pinned: HTMLElement | null = null;
  // the user scrolling on their own takes over from a clicked entry
  for (const ev of ['wheel', 'touchmove', 'keydown']) addEventListener(ev, () => { pinned = null; }, { passive: true });
  function setActive(hd: HTMLElement) {
    if (hd === current) return;
    current = hd;
    for (const [h, a] of links) {
      const on = h === hd;
      a.classList.toggle('active', on);
      on ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current');
    }
  }
  onScroll(() => {
    if (pinned) { setActive(pinned); return; }
    let cur = heads[0];
    for (const hd of heads) { if (hd.getBoundingClientRect().top - 100 <= 0) cur = hd; else break; }
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) cur = heads.at(-1)!;
    setActive(cur);
  });

  return { el: nav, count: heads.length, active: () => current?.id };
}
