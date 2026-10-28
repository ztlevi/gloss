import { dedent } from './shared/doc.js';
import { isUi, isMdScript, isFigure } from './render.js';

// Properties the diagram CSS may set through classes/variables; they must be baked into the SVG
// because a standalone .svg (GitHub, VS Code preview) has no access to the page stylesheet.
const PAINT = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap',
  'stroke-linejoin', 'opacity', 'paint-order', 'marker-start', 'marker-mid', 'marker-end'];
const TEXT = ['font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline', 'text-transform'];

function figureSvg(fig) {
  return fig.querySelector('.gl-figure-host')?.shadowRoot?.querySelector('svg') || null;
}

export function svgToStandalone(svg) {
  const clone = svg.cloneNode(true);
  const src = [svg, ...svg.querySelectorAll('*')];
  const dst = [clone, ...clone.querySelectorAll('*')];
  src.forEach((el, i) => {
    const out = dst[i];
    const tag = el.localName;
    if (tag === 'style' || tag === 'script') { out.remove(); return; }
    const cs = getComputedStyle(el);
    if (cs.display === 'none') { out.setAttribute('display', 'none'); return; }
    const props = ['text', 'tspan', 'textPath'].includes(tag) ? [...PAINT, ...TEXT] : PAINT;
    if (['defs', 'title', 'desc', 'marker', 'svg'].includes(tag)) return;
    for (const p of props) {
      const v = cs.getPropertyValue(p);
      if (v && v !== 'none' && v !== 'normal' && !(p === 'opacity' && v === '1')) out.style.setProperty(p, v);
      else if (p === 'fill' || p === 'stroke') out.style.setProperty(p, v || 'none');
    }
    out.removeAttribute('class');
  });

  const vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
  const [w, h] = vb.length === 4 ? [vb[2], vb[3]] : [svg.clientWidth || 960, svg.clientHeight || 600];
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', w);
  clone.setAttribute('height', h);
  clone.removeAttribute('style');
  clone.removeAttribute('class');

  // The page background lives on the diagram wrapper, not the SVG; without it dark-mode viewers show dark ink on dark.
  const root = svg.getRootNode().querySelector?.('.gl-root');
  const paper = root ? getComputedStyle(root).backgroundColor : '';
  if (paper && paper !== 'rgba(0, 0, 0, 0)') {
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    // Anchor to the viewBox: a non-zero origin would leave a 100% rect at (0,0) covering only part of the image.
    const [vx, vy] = vb.length === 4 ? vb : [0, 0];
    rect.setAttribute('x', vx); rect.setAttribute('y', vy); rect.setAttribute('width', w); rect.setAttribute('height', h); rect.setAttribute('fill', paper);
    let ref = clone.firstChild;
    for (const c of clone.children) if (['title', 'desc', 'defs'].includes(c.localName)) ref = c.nextSibling;
    clone.insertBefore(rect, ref);
  }
  return { text: new XMLSerializer().serializeToString(clone), w, h };
}

export async function svgToPng(text, w, h, scale = 2) {
  const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = w * scale; c.height = h * scale;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  } finally { URL.revokeObjectURL(url); }
}

const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };

// Walks the doc in order and returns markdown plus the image files it references.
// Markdown blocks pass through verbatim (so math stays $..$); figures become image links.
// withImages:false returns the markdown only (same links, no image data), e.g. for Copy markdown
export async function buildExport(root, config, { format, withImages = true } = {}) {
  const fmt = format || config.imageFormat || 'png';
  const dir = (config.imageDir || 'images').replace(/\/+$/, '');
  const parts = [];
  const images = [];
  let n = 0;
  for (const el of root.children) {
    if (isUi(el) || el.hasAttribute('data-gloss-ignore')) continue;
    if (isMdScript(el)) {
      parts.push(dedent(el.textContent));
    } else if (isFigure(el)) {
      const svg = figureSvg(el);
      if (!svg) continue;
      // fig<N>[-<id>]: N is the figure's position in the document, so files sort in reading order
      const name = `fig${++n}` + (el.id ? '-' + el.id.replace(/[^\w.-]+/g, '-') : '');
      const path = `${dir}/${name}.${fmt}`;
      if (withImages) {
        const { text, w, h } = svgToStandalone(svg);
        if (fmt === 'png') images.push({ path, mime: 'image/png', encoding: 'base64', data: b64(await svgToPng(text, w, h)) });
        else images.push({ path, mime: 'image/svg+xml', encoding: 'utf8', data: text });
      }
      const alt = el.dataset.alt || svg.querySelector('title')?.textContent || name;
      const cap = el.querySelector(':scope > figcaption')?.textContent.trim();
      parts.push(`![${alt}](${path})` + (cap ? `\n\n*${cap}*` : ''));
    } else if (!['SCRIPT', 'STYLE', 'TEMPLATE'].includes(el.tagName) && !el.classList.contains('gl-md')) {
      parts.push(el.outerHTML);
    }
  }
  return { md: parts.join('\n\n') + '\n', images };
}

// ---- browser-side delivery ----

export function download(name, data, mime = 'application/octet-stream') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: mime }));
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
