// Motion layer: reduced-motion handling, one shared scroll loop, reading-progress bar and scroll reveal.

export function initMotion({ config, root }) {
  const html = document.documentElement;
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const apply = () => { html.dataset.motion = config.animations === false || mq.matches ? 'off' : 'on'; };
  apply();
  mq.addEventListener('change', apply);
  const isOff = () => html.dataset.motion === 'off';

  // A single rAF-throttled scroll/resize loop shared by the progress bar and the TOC scroll-spy.
  const listeners = new Set();
  let queued = false;
  const tick = () => { queued = false; listeners.forEach((f) => f()); };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(tick); } };
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  const onScroll = (f) => { listeners.add(f); f(); };

  let bar = null;
  if (config.progress !== false) {
    bar = document.createElement('div');
    bar.className = 'gl-progress';
    bar.dataset.glossUi = '';
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', 'Reading progress');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    document.body.append(bar);
    onScroll(() => {
      const max = html.scrollHeight - innerHeight;
      const p = max > 4 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
      bar.style.transform = `scaleX(${p})`;
      bar.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    });
  }

  if (config.scrollReveal !== false && 'IntersectionObserver' in window) revealBlocks(root, onScroll);

  return { onScroll, isOff, progress: () => (bar ? +bar.getAttribute('aria-valuenow') : null) };
}

// Blocks fade up the first time they scroll into view. Purely visual: text, layout and selection are unchanged.
function revealBlocks(root, onScroll) {
  const direct = ':scope > p, :scope > ul, :scope > ol, :scope > pre, :scope > .gl-table-wrap, :scope > blockquote, :scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > hr';
  const els = [];
  root.querySelectorAll('.gl-md').forEach((b) => els.push(...b.querySelectorAll(direct)));
  root.querySelectorAll('figure[data-gloss-figure]').forEach((f) => els.push(f));

  const show = (el, delay = 0) => {
    el.style.setProperty('--gl-delay', `${delay}ms`);
    el.classList.add('gl-in');
    // Drop the helper classes afterwards so theme hover/transition rules on the element apply again.
    setTimeout(() => { el.classList.remove('gl-reveal', 'gl-in'); el.style.removeProperty('--gl-delay'); }, 1000 + delay);
  };
  const io = new IntersectionObserver((entries) => {
    let i = 0;
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      show(e.target, Math.min(i++, 6) * 60);
    }
  }, { threshold: 0.04, rootMargin: '0px 0px -6% 0px' });
  for (const el of els) { el.classList.add('gl-reveal'); io.observe(el); }
  // A block scrolled past within a single frame (End key, anchor jump) never reports an intersection,
  // so anything now entirely above the viewport is revealed here instead of staying invisible.
  onScroll(() => {
    for (const el of els) {
      if (el.classList.contains('gl-reveal') && !el.classList.contains('gl-in') && el.getBoundingClientRect().bottom < 0) { io.unobserve(el); show(el); }
    }
  });
  addEventListener('beforeprint', () => els.forEach((el) => { io.unobserve(el); el.classList.remove('gl-reveal'); }));
}
