import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { scratchDemo, open } from './helpers.ts';

// A doc with every kind of link; "other.html" next to it gives the new tab something real to open.
function docWithLinks() {
  const { dir, file } = scratchDemo();
  fs.writeFileSync(path.join(dir, 'other.html'), '<!doctype html><title>Other page</title><p>other</p>');
  const block = `
<script type="text/markdown" id="links">
## Links

External [site](https://example.com/a), an autolink https://example.org/b, a relative [file](other.html),
an in-page [jump](#h-links), [mail](mailto:me@example.com) and raw <a href="other.html" id="raw">raw html</a>.

| Name | Link |
|---|---|
| table | [in a table](other.html) |
</script>
<figure data-gloss-figure id="linkfig" data-alt="d">
  <template><style>.n{fill:#ccc}</style><svg viewBox="0 0 100 40" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><title>d</title>
    <a href="other.html"><rect class="n" width="40" height="30"/></a><a xlink:href="other.html"><rect class="n" x="50" width="40" height="30"/></a></svg></template>
  <figcaption>See <a href="other.html" id="cap">the caption link</a></figcaption>
</figure>`;
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('</main>', block + '</main>'));
  return { dir, file };
}

test.describe('links open in a new tab', () => {
  test('every link that leaves the page gets target=_blank and rel=noopener noreferrer', async ({ page }) => {
    await open(page, docWithLinks().file);
    const attrs = await page.evaluate(() => [...document.querySelectorAll<HTMLAnchorElement>('.gl-md[data-block=links] a, #cap, #raw')].map((a) => ({ href: a.getAttribute('href'), target: a.target, rel: a.rel })));
    const external = attrs.filter((a) => !a.href.startsWith('#'));
    expect(external.length).toBeGreaterThanOrEqual(6);                       // site, autolink, file, mail, raw, table, caption
    for (const a of external) expect(a, a.href).toMatchObject({ target: '_blank', rel: 'noopener noreferrer' });
    const inPage = attrs.find((a) => a.href === '#h-links');
    expect(inPage.target).toBe('');                                          // in-page links stay in this tab
  });

  test('links inside diagrams (shadow DOM, href and xlink:href) are covered too', async ({ page }) => {
    await open(page, docWithLinks().file);
    const links = await page.evaluate(() => [...document.querySelector('figure#linkfig .gl-figure-host').shadowRoot.querySelectorAll('a')].map((a) => a.getAttribute('target')));
    expect(links).toEqual(['_blank', '_blank']);
  });

  test('clicking opens a new tab and leaves the document where it is', async ({ page, context }) => {
    await open(page, docWithLinks().file);
    const before = page.url();
    await page.locator('.gl-md[data-block=links] a', { hasText: 'in a table' }).scrollIntoViewIfNeeded();
    const [popup] = await Promise.all([context.waitForEvent('page'), page.locator('.gl-md[data-block=links] a', { hasText: 'in a table' }).click()]);
    await popup.waitForLoadState();
    expect(popup.url()).toMatch(/other\.html$/);
    expect(await popup.title()).toBe('Other page');
    expect(page.url()).toBe(before);
    expect(context.pages()).toHaveLength(2);
  });

  test('an in-page link scrolls in the same tab', async ({ page, context }) => {
    await open(page, docWithLinks().file);
    const link = page.locator('.gl-md[data-block=links] a', { hasText: 'jump' });
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await expect.poll(() => page.url()).toMatch(/#h-links$/);
    expect(context.pages()).toHaveLength(1);
  });

  test('the attributes are display-only: the saved file and the markdown export are unchanged', async ({ page }) => {
    await open(page, docWithLinks().file);
    const saved = await page.evaluate(() => window.Gloss.serialize());
    expect(saved).not.toContain('noopener');
    expect(saved).toContain('[site](https://example.com/a)');
    const { md } = await page.evaluate(() => window.Gloss.buildExport());
    expect(md).toContain('[site](https://example.com/a)');
    expect(md).not.toContain('_blank');
  });

  test('the contents rail and toolbar are not affected', async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 800 });
    await open(page, docWithLinks().file);
    for (const a of await page.locator('.gl-toc a').all()) expect(await a.getAttribute('target')).toBeNull();
  });
});
