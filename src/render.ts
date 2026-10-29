import MarkdownIt from 'markdown-it';
import katexPlugin from '@vscode/markdown-it-katex';
import hljs from 'highlight.js/lib/common';
import { dedent } from './shared/doc.ts';

export function createMarkdown() {
  const md = new MarkdownIt({
    html: true,
    linkify: true,
    highlight(code: string, lang: string) {
      if (lang && hljs.getLanguage(lang)) {
        const html = hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
        return `<pre><code class="hljs language-${lang}">${html}</code></pre>`;
      }
      return '';
    },
  });
  // the plugin is CommonJS; depending on the bundler the function is the default export or the module itself
  const plugin = ((katexPlugin as unknown as { default?: typeof katexPlugin }).default || katexPlugin);
  md.use(plugin, { throwOnError: false });
  return md;
}

// Tables can be wider than the reading column: the wrapper centres them on the column and the inner box
// scrolls horizontally when even the available page width is not enough (see .gl-table-* in ui.css).
function wrapTables(block: Element) {
  for (const t of block.querySelectorAll(':scope > table')) {
    const wrap = document.createElement('div');
    wrap.className = 'gl-table-wrap';
    const scroll = document.createElement('div');
    scroll.className = 'gl-table-scroll';
    scroll.tabIndex = 0; // keyboard users can scroll a wide table
    scroll.setAttribute('role', 'region');
    scroll.setAttribute('aria-label', 'Table');
    t.replaceWith(wrap);
    scroll.append(t);
    wrap.append(scroll);
  }
}

export const isUi = (el: Element) => el.hasAttribute('data-gloss-ui');
export const isMdScript = (el: Element) => el.matches('script[type="text/markdown"]');
export const isFigure = (el: Element): el is HTMLElement => el.matches('figure[data-gloss-figure]');

// Links that leave the page open in a new tab (without giving the new page access to this one).
// In-page links (#section) and non-navigating schemes are left alone.
function newTabLinks(scope: ParentNode) {
  for (const a of scope.querySelectorAll('a[href], a[*|href]')) {
    const href = (a.getAttribute('href') ?? a.getAttribute('xlink:href') ?? '').trim();
    if (!href || href.startsWith('#') || /^(javascript|data|blob):/i.test(href)) continue;
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
  }
}

export function renderAll(root: Element) {
  const md = createMarkdown();
  let n = 0;
  for (const el of [...root.children]) {
    if (isUi(el)) continue;
    if (isMdScript(el)) {
      const div = document.createElement('div');
      div.className = 'gl-md';
      div.dataset.block = el.id || `block-${++n}`;
      div.innerHTML = md.render(dedent(el.textContent ?? ''));
      wrapTables(div);
      el.after(div);
    } else if (isFigure(el)) {
      renderFigure(el);
    }
  }
  // everything in the document, including captions and raw HTML; figures keep their diagrams in a shadow root
  newTabLinks(root);
  for (const host of root.querySelectorAll('.gl-figure-host')) if (host.shadowRoot) newTabLinks(host.shadowRoot);
}

// Diagram CSS is written for a standalone page (:root/body selectors, @font-face). Inside a shadow root
// :root and body match nothing, and @font-face is ignored, so rewrite the former and hoist the latter.
function adaptCss(css: string, hoisted: string[]) {
  css = css.replace(/@import[^;]+;/g, (m: string) => (hoisted.push(m), ''));
  css = css.replace(/@font-face\s*\{[^}]*\}/g, (m) => (hoisted.push(m), ''));
  return css.replace(/(^|[,{};]\s*)(html|body|:root)(?![\w-])/g, (_: string, pre: string, tok: string) => pre + (tok === 'body' ? '.gl-root' : ':host'));
}

const hoistedSeen = new Set<string>();
function hoistToHead(text: string) {
  if (hoistedSeen.has(text)) return;
  hoistedSeen.add(text);
  const s = document.createElement('style');
  s.dataset.glossFonts = '';
  s.textContent = text;
  document.head.append(s);
}

function renderFigure(fig: HTMLElement) {
  const tpl = fig.querySelector(':scope > template');
  if (!tpl) return;
  fig.dataset.block = fig.id;
  const host = document.createElement('div');
  host.className = 'gl-figure-host';
  const shadow = host.attachShadow({ mode: 'open' });
  const frag = (tpl as HTMLTemplateElement).content.cloneNode(true) as DocumentFragment;

  for (const link of frag.querySelectorAll('link[rel~="stylesheet"]')) {
    if (!document.head.querySelector(`link[href="${link.getAttribute('href')}"]`)) document.head.append(link);
    else link.remove();
  }
  const hoisted: string[] = [];
  for (const st of frag.querySelectorAll('style')) st.textContent = adaptCss(st.textContent ?? '', hoisted);
  if (hoisted.length) hoistToHead(hoisted.join('\n'));

  const fit = fig.dataset.fit === 'scroll' ? '' : 'svg{min-width:0!important;width:100%;height:auto}';
  const base = document.createElement('style');
  base.textContent =
    ':host{display:block}' +
    '.gl-root{min-height:0!important;padding:1rem!important;display:block!important;border-radius:8px;overflow-x:auto}' +
    '.frame{max-width:none!important}' + fit;
  const wrap = document.createElement('div');
  wrap.className = 'gl-root';
  wrap.append(frag);
  shadow.append(base, wrap);
  fig.prepend(host);
}
