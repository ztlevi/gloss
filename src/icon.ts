// Default page icon (favicon): a document with a highlighted line and a comment bubble.
// Added by the runtime only when the document has no icon of its own; it lives in the live page, never in the saved file.
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#3b5bdb"/><path d="M8.5 5.5h10.2L24 10.8V24a1.8 1.8 0 0 1-1.8 1.8H8.5A1.8 1.8 0 0 1 6.7 24V7.3A1.8 1.8 0 0 1 8.5 5.5z" fill="#fff"/><path d="M18.7 5.5v3.7a1.6 1.6 0 0 0 1.6 1.6H24z" fill="#c5d0fa"/><rect x="10" y="13.4" width="9.5" height="3.2" rx="1.6" fill="#ffd43b"/><rect x="10" y="19.4" width="7" height="2.2" rx="1.1" fill="#9aa8d6"/><path d="M19.4 17.6h8.6a2.1 2.1 0 0 1 2.1 2.1v5.2a2.1 2.1 0 0 1-2.1 2.1h-3.4l-3.3 3.1v-3.1h-1.9a2.1 2.1 0 0 1-2.1-2.1v-5.2a2.1 2.1 0 0 1 2.1-2.1z" fill="#ff6b6b" stroke="#3b5bdb" stroke-width="1.5" stroke-linejoin="round"/><circle cx="20.9" cy="22.3" r="1.1" fill="#fff"/><circle cx="23.7" cy="22.3" r="1.1" fill="#fff"/><circle cx="26.5" cy="22.3" r="1.1" fill="#fff"/></svg>`;

export const ICON_SVG = SVG;

export function ensureFavicon() {
  if (document.querySelector('link[rel~="icon" i], link[rel~="shortcut" i], link[rel~="apple-touch-icon" i]')) return; // the document brought its own
  const add = (attrs: Record<string, string>) => {
    const l = document.createElement('link');
    for (const [k, v] of Object.entries(attrs)) l.setAttribute(k, v);
    l.dataset.glossDefaultIcon = '';
    document.head.append(l);
  };
  const uri = 'data:image/svg+xml,' + encodeURIComponent(SVG);
  add({ rel: 'icon', type: 'image/svg+xml', href: uri });
  // PNG versions for browsers without SVG favicons (Safari) and for "add to home screen"
  const img = new Image();
  img.onload = () => {
    for (const [size, rel] of [[32, 'icon'], [180, 'apple-touch-icon']] as [number, string][]) {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d')!.drawImage(img, 0, 0, size, size);
      add({ rel, type: 'image/png', sizes: `${size}x${size}`, href: c.toDataURL('image/png') });
    }
  };
  img.src = uri;
}
