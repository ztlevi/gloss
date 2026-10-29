import type { Page } from '@playwright/test';
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { scratchDemo, open, dragSelect, cli } from './helpers.ts';

const commentsOf = (page: Page) => page.evaluate(() => window.Gloss.comments.get());

test.describe('comments', () => {
  test('initial state: open comment highlighted, addressed one hidden, count shown', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await expect(page.locator('mark.gl-hl')).toHaveCount(1);
    await expect(page.locator('mark.gl-hl')).toHaveText('reviewable document');
    await expect(page.locator('.gl-toolbar .gl-count')).toHaveText('1');
    await page.click('button[data-act=comments]');
    await expect(page.locator('.gl-card')).toHaveCount(1);
  });

  test('"Show addressed" reveals the done comment with the AI resolution note', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.click('button[data-act=comments]');
    const toggle = page.locator('button[data-act=toggle-addressed]');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.gl-card')).toHaveCount(2);
    await expect(page.locator('.gl-card.done .gl-resolution')).toContainText('Addressed by claude: Added the Show addressed toggle');
    await expect(page.locator('mark.gl-hl.gl-done')).toHaveText('Select any sentence');
    await toggle.click();
    await expect(page.locator('.gl-card')).toHaveCount(1);
    await expect(page.locator('mark.gl-hl.gl-done')).toHaveCount(0);
  });

  test('view toggles (sidebar, Show addressed) do not mark the doc as unsaved', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.click('button[data-act=comments]');
    await page.click('button[data-act=toggle-addressed]');
    await page.click('button[data-act=toggle-addressed]');
    await expect(page.locator('button[data-act=save]')).not.toHaveClass(/gl-dirty/);
    expect(await page.evaluate(() => window.Gloss.isDirty())).toBe(false);
    // a real edit still does
    await page.locator('.gl-card').first().locator('button[data-act=resolve]').click();
    await expect(page.locator('button[data-act=save]')).toHaveClass(/gl-dirty/);
  });

  test('select text with the mouse, add a comment, it highlights and lists', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await dragSelect(page, 'details', 'revision round');
    await page.click('.gl-pop button[data-act=add-comment]');
    await page.fill('.gl-pop textarea', 'Define "revision round".');
    await page.click('.gl-pop button[data-act=submit-comment]');
    await expect(page.locator('mark.gl-hl[data-cid]')).toHaveCount(2);
    await expect(page.locator('.gl-card', { hasText: 'Define "revision round".' })).toBeVisible();
    await expect(page.locator('.gl-toolbar .gl-count')).toHaveText('2');
    const c = (await commentsOf(page)).at(-1);
    expect(c.anchor).toMatchObject({ block: 'details', quote: 'revision round' });
    expect(c.status).toBe('open');
    expect(c.anchor.prefix.endsWith('The next ')).toBe(true);
  });

  for (const [block, text, where] of [['details', 'revision round', 'above'], ['intro', 'single HTML file', 'below']]) {
    test(`the comment box never covers the selected text (${where} the selection)`, async ({ page }) => {
      const { file } = scratchDemo();
      await open(page, file);
      await dragSelect(page, block, text);
      const sel = await page.evaluate(() => { const r = getSelection().getRangeAt(0).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });
      await page.click('.gl-pop button[data-act=add-comment]');
      await expect(page.locator('.gl-pop textarea')).toBeVisible();
      const pop = await page.locator('.gl-pop').boundingBox();
      const overlaps = pop.x < sel.right && pop.x + pop.width > sel.left && pop.y < sel.bottom && pop.y + pop.height > sel.top;
      expect(overlaps, `popover ${JSON.stringify(pop)} overlaps selection ${JSON.stringify(sel)}`).toBe(false);
      expect(pop.y).toBeGreaterThanOrEqual(44); // and stays below the toolbar
      expect(pop.y + pop.height).toBeLessThanOrEqual(await page.evaluate(() => innerHeight));
      if (where === 'above') expect(pop.y + pop.height).toBeLessThanOrEqual(sel.top);
      else expect(pop.y).toBeGreaterThanOrEqual(sel.bottom);
    });
  }

  test('selection that includes math anchors to visible text only', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.evaluate(() => {
      const b = document.querySelector('.gl-md[data-block=intro] p');
      const r = document.createRange();
      r.selectNodeContents(b);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    await page.click('.gl-pop button[data-act=add-comment]');
    await page.fill('.gl-pop textarea', 'whole paragraph');
    await page.click('.gl-pop button[data-act=submit-comment]');
    const c = (await commentsOf(page)).at(-1);
    expect(c.anchor.quote.startsWith('Gloss turns a single HTML file')).toBe(true);
    expect(c.anchor.quote).not.toContain('annotation'); // no MathML duplicate text
    expect(c.anchor.quote).toContain('mc'); // but the rendered math text is there
  });

  test('resolve, reopen, reply and delete from the sidebar', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.click('button[data-act=comments]');
    const card = page.locator('.gl-card').first();
    await card.locator('button[data-act=reply]').click();
    await card.locator('textarea').fill('Reviewers = the platform team.');
    await card.locator('.gl-reply-form button').click();
    await expect(card.locator('.gl-reply')).toContainText('platform team');

    await card.locator('button[data-act=resolve]').click();
    await expect(page.locator('.gl-card')).toHaveCount(0); // addressed are hidden by default
    expect((await commentsOf(page))[0]).toMatchObject({ status: 'done', resolvedBy: 'You' });
    await expect(page.locator('.gl-toolbar .gl-count')).toBeHidden();

    await page.click('button[data-act=toggle-addressed]');
    await page.locator('.gl-card.done button[data-act=reopen]').first().click();
    expect((await commentsOf(page))[0].status).toBe('open');

    const del = page.locator('.gl-card').first().locator('button[data-act=delete]');
    await del.click(); // first click only arms it
    expect(await commentsOf(page)).toHaveLength(2);
    await del.click();
    expect(await commentsOf(page)).toHaveLength(1);
  });

  test('a comment whose text disappeared is shown as orphaned, not lost', async ({ page }) => {
    const { file } = scratchDemo();
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('reviewable document', 'reviewable page'));
    await open(page, file);
    await page.click('button[data-act=comments]');
    await expect(page.locator('.gl-card .gl-orphan')).toBeVisible();
    await expect(page.locator('mark.gl-hl')).toHaveCount(0);
    expect(await commentsOf(page)).toHaveLength(2);
  });

  test('figure comment via the figure button', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.hover('figure[data-gloss-figure]');
    await page.click('button[data-act=comment-figure]');
    await page.fill('.gl-pop textarea', 'Add a legend.');
    await page.click('.gl-pop button[data-act=submit-comment]');
    await expect(page.locator('figure .gl-badge')).toHaveText('1');
    const c = (await commentsOf(page)).at(-1);
    expect(c.anchor).toEqual({ block: 'flow', quote: '' });
  });
});

const COMMENTS_BLOCK = /<script type="application\/json" id="gloss-comments">[\s\S]*?<\/script>/;

// An in-memory file handle standing in for the File System Access API; `disk` is the live file content.
const installFakeHandle = (page: Page, disk: any) => page.addInitScript((d: any) => {
  window.__disk = d; window.__writes = 0;
  (window as any).showSaveFilePicker = async () => ({
    queryPermission: async () => 'granted',
    getFile: async () => ({ text: async () => window.__disk }),
    createWritable: async () => ({ write: async (x: any) => { window.__disk = x; window.__writes++; }, close: async () => {} }),
  });
}, disk);

async function addComment(page: Page, text: string, body: string) {
  await dragSelect(page, 'details', text);
  await page.click('.gl-pop button[data-act=add-comment]');
  await page.fill('.gl-pop textarea', body);
  await page.click('.gl-pop button[data-act=submit-comment]');
}

test.describe('save', () => {
  test('in-place save rewrites only the comments block, byte-for-byte elsewhere', async ({ page }) => {
    const { file } = scratchDemo();
    const orig = fs.readFileSync(file, 'utf8');
    await installFakeHandle(page, orig);
    await open(page, file);
    await addComment(page, 'revision round', 'Define it.');
    await expect(page.locator('button[data-act=save]')).toHaveClass(/gl-dirty/);
    await page.click('button[data-act=save]');
    await expect(page.locator('button[data-act=save]')).not.toHaveClass(/gl-dirty/);
    const written = await page.evaluate(() => window.__disk);
    expect(written.replace(COMMENTS_BLOCK, '')).toBe(orig.replace(COMMENTS_BLOCK, '')); // exact bytes, incl. doctype/attrs/self-closing svg
    const saved = JSON.parse(written.match(COMMENTS_BLOCK)[0].replace(/^<script[^>]*>|<\/script>$/g, ''));
    expect(saved).toHaveLength(3);
    expect(saved.at(-1)).toMatchObject({ body: 'Define it.', status: 'open', anchor: { block: 'details', quote: 'revision round' } });
    expect(JSON.stringify(saved)).not.toMatch(/"_/); // no editor-only fields leak into the file
  });

  test('save merges what the AI changed on disk since the page loaded', async ({ page }) => {
    const { file } = scratchDemo();
    const orig = fs.readFileSync(file, 'utf8');
    await installFakeHandle(page, orig);
    await open(page, file);
    // The user comments in the open tab...
    await addComment(page, 'revision round', 'Define it.');
    // ...while the AI resolves the old comment and rewrites a paragraph in the file.
    cli('resolve', file, 'c_demo_open', '--note', 'Named the reviewers.');
    const aiEdited = fs.readFileSync(file, 'utf8').replace('Diagrams come from', 'Diagrams are drawn by');
    await page.evaluate((d) => { window.__disk = d; }, aiEdited);
    await page.click('button[data-act=save]');
    await expect.poll(() => page.evaluate(() => window.__writes)).toBe(1);
    const written = await page.evaluate(() => window.__disk);
    expect(written).toContain('Diagrams are drawn by'); // the AI's text edit survives (we never write stale DOM)
    const saved = JSON.parse(written.match(COMMENTS_BLOCK)[0].replace(/^<script[^>]*>|<\/script>$/g, ''));
    expect(saved.find((c: any) => c.id === 'c_demo_open')).toMatchObject({ status: 'done', resolvedBy: 'claude', resolution: 'Named the reviewers.' });
    expect(saved.some((c: any) => c.body === 'Define it.')).toBe(true);
    // and the open tab picked up the merge
    await expect(page.locator('.gl-toast')).toContainText('merged');
    expect((await commentsOf(page)).find((c: any) => c.id === 'c_demo_open').status).toBe('done');
  });

  test('download fallback (no file access): comments updated, source not replaced by rendered DOM', async ({ page }) => {
    const { file } = scratchDemo();
    await page.addInitScript(() => { delete window.showSaveFilePicker; });
    await open(page, file);
    await addComment(page, 'revision round', 'Define it.');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button[data-act=save]')]);
    expect(dl.suggestedFilename()).toBe('demo.html');
    const saved = fs.readFileSync(await dl.path(), 'utf8');
    expect(saved).toContain('Define it.');
    expect(saved).toContain('<script type="text/markdown" id="intro">');
    expect(saved).toContain('data-gloss-figure');
    expect(saved).not.toContain('class="gl-md"');
    expect(saved).not.toContain('gl-toolbar');
    // still a working doc
    fs.writeFileSync(file, saved);
    await page.goto('file://' + file);
    await page.waitForFunction(() => document.documentElement.dataset.glossReady === '1');
    await expect(page.locator('mark.gl-hl')).toHaveCount(2);
    await expect(page.locator('.katex')).toHaveCount(2);
  });
});

test.describe('keyboard: Enter confirms, Shift+Enter inserts a newline', () => {
  const composer = async (page: Page) => {
    await dragSelect(page, 'details', 'revision round');
    await page.click('.gl-pop button[data-act=add-comment]');
    return page.locator('.gl-pop textarea');
  };
  const last = (page: Page) => page.evaluate(() => window.Gloss.comments.get().at(-1));
  const count = (page: Page) => page.evaluate(() => window.Gloss.comments.get().length);

  test('Enter submits a new comment', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const ta = await composer(page);
    await ta.fill('Define it.');
    await ta.press('Enter');
    await expect(page.locator('.gl-pop')).toBeHidden();
    expect(await count(page)).toBe(3);
    expect((await last(page)).body).toBe('Define it.');
  });

  test('Shift+Enter adds a line and does not submit; Enter then submits both lines', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const ta = await composer(page);
    await ta.fill('line one');
    await ta.press('Shift+Enter');
    await page.keyboard.type('line two');
    expect(await count(page)).toBe(2); // nothing submitted yet
    await expect(ta).toHaveValue('line one\nline two');
    await ta.press('Enter');
    expect((await last(page)).body).toBe('line one\nline two');
  });

  test('Ctrl+Enter still submits; Escape cancels; Enter on an empty box does nothing', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    let ta = await composer(page);
    await ta.press('Enter'); // empty
    await expect(ta).toBeVisible();
    expect(await count(page)).toBe(2);
    await ta.fill('via ctrl');
    await ta.press('Control+Enter');
    expect((await last(page)).body).toBe('via ctrl');
    ta = await composer(page);
    await ta.fill('discard me');
    await ta.press('Escape');
    await expect(page.locator('.gl-pop')).toBeHidden();
    expect(await count(page)).toBe(3);
  });

  test('the Enter that commits an IME composition does not submit', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const ta = await composer(page);
    await ta.fill('こんにちは');
    const prevented = await ta.evaluate((el: any) => {
      const ev = new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(prevented).toBe(false);
    await expect(ta).toBeVisible();
    expect(await count(page)).toBe(2);
  });

  test('replies: Enter sends, Shift+Enter adds a line, Escape closes the box', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.click('button[data-act=comments]');
    const card = page.locator('.gl-card').first();
    await card.locator('button[data-act=reply]').click();
    const ta = card.locator('.gl-reply-form textarea');
    await ta.press('Escape');
    await expect(ta).toHaveCount(0);
    await card.locator('button[data-act=reply]').click();
    await ta.fill('first');
    await ta.press('Shift+Enter');
    await page.keyboard.type('second');
    await ta.press('Enter');
    await expect(card.locator('.gl-reply .gl-body')).toHaveText('first\nsecond');
  });
});

test.describe('editing comments', () => {
  const first = (page: Page) => page.evaluate(() => window.Gloss.comments.get()[0]);
  const openSidebar = async (page: Page) => { await page.click('button[data-act=comments]'); return page.locator('.gl-card').first(); };

  test('Edit opens an inline editor with the current text; Enter saves and marks it edited', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const card = await openSidebar(page);
    await card.locator('button[data-act=edit]').click();
    const ta = card.locator('.gl-edit-form textarea');
    await expect(ta).toHaveValue('Say who the reviewers are.');
    await expect(ta).toBeFocused();
    await expect(card.locator('button[data-act=edit]')).toBeHidden(); // the trigger steps aside while editing
    await ta.fill('Say who the reviewers are, and why.');
    await ta.press('Enter');
    await expect(card.locator('.gl-edit-form')).toHaveCount(0);
    await expect(page.locator('.gl-card').first().locator('> .gl-body')).toHaveText('Say who the reviewers are, and why.');
    await expect(page.locator('.gl-card').first().locator('.gl-meta').first()).toContainText('edited');
    const c = await first(page);
    expect(c).toMatchObject({ body: 'Say who the reviewers are, and why.', status: 'open' });
    expect(Date.parse(c.edited)).toBeGreaterThan(Date.parse(c.created));
    expect(await page.evaluate(() => window.Gloss.isDirty())).toBe(true);
    await expect(page.locator('mark.gl-hl')).toHaveCount(1); // still anchored to the same text
  });

  test('Shift+Enter keeps a multi-line edit; Escape and Cancel leave the comment untouched', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const card = await openSidebar(page);
    await card.locator('button[data-act=edit]').click();
    let ta = card.locator('.gl-edit-form textarea');
    await ta.fill('changed');
    await ta.press('Escape');
    await expect(card.locator('.gl-edit-form')).toHaveCount(0);
    expect((await first(page)).body).toBe('Say who the reviewers are.');
    expect(await page.evaluate(() => window.Gloss.isDirty())).toBe(false);
    await card.locator('button[data-act=edit]').click();
    await card.locator('button[data-act=cancel-edit]').click();
    expect((await first(page)).edited).toBeUndefined();
    await card.locator('button[data-act=edit]').click();
    ta = card.locator('.gl-edit-form textarea');
    await ta.fill('line one');
    await ta.press('Shift+Enter');
    await page.keyboard.type('line two');
    await ta.press('Enter');
    expect((await first(page)).body).toBe('line one\nline two');
  });

  test('empty text is refused and the editor stays open; unchanged text just closes it', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const card = await openSidebar(page);
    await card.locator('button[data-act=edit]').click();
    const ta = card.locator('.gl-edit-form textarea');
    await ta.fill('   ');
    await ta.press('Enter');
    await expect(ta).toBeVisible();
    expect((await first(page)).body).toBe('Say who the reviewers are.');
    await ta.fill('Say who the reviewers are.');
    await ta.press('Enter');
    await expect(card.locator('.gl-edit-form')).toHaveCount(0);
    expect((await first(page)).edited).toBeUndefined(); // same text is not an edit
    expect(await page.evaluate(() => window.Gloss.isDirty())).toBe(false);
  });

  test('an addressed comment can be edited and keeps its resolution', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    await page.click('button[data-act=toggle-addressed]');
    const card = (await openSidebar(page)).locator('xpath=..').locator('.gl-card.done');
    await card.locator('button[data-act=edit]').click();
    await card.locator('.gl-edit-form textarea').fill('Mention that addressed comments can be hidden.');
    await card.locator('.gl-edit-form textarea').press('Enter');
    const c = await page.evaluate(() => window.Gloss.comments.get().find((x) => x.id === 'c_demo_done'));
    expect(c).toMatchObject({ body: 'Mention that addressed comments can be hidden.', status: 'done', resolvedBy: 'claude', resolution: 'Added the Show addressed toggle to the toolbar.' });
    await expect(page.locator('.gl-card.done .gl-resolution')).toContainText('Addressed by claude');
  });

  test('replies can be edited too', async ({ page }) => {
    const { file } = scratchDemo();
    await open(page, file);
    const card = await openSidebar(page);
    await card.locator('button[data-act=reply]').click();
    await card.locator('.gl-reply-form textarea').fill('Platform team.');
    await card.locator('.gl-reply-form textarea').press('Enter');
    await card.locator('.gl-reply').hover();
    await card.locator('button[data-act=edit-reply]').click();
    const ta = card.locator('.gl-reply .gl-edit-form textarea');
    await expect(ta).toHaveValue('Platform team.');
    await ta.fill('The platform team.');
    await ta.press('Enter');
    await expect(card.locator('.gl-reply .gl-body')).toHaveText('The platform team.');
    await expect(card.locator('.gl-reply .gl-meta')).toContainText('edited');
    const c = await first(page);
    expect(c.replies[0]).toMatchObject({ body: 'The platform team.' });
    expect(c.body).toBe('Say who the reviewers are.'); // the comment itself is untouched
  });

  test('an edit is saved to the file and shown to the AI by the CLI; an AI resolution made meanwhile is kept', async ({ page }) => {
    const { file } = scratchDemo();
    const orig = fs.readFileSync(file, 'utf8');
    await installFakeHandle(page, orig);
    await open(page, file);
    const card = await openSidebar(page);
    await card.locator('button[data-act=edit]').click();
    await card.locator('.gl-edit-form textarea').fill('Name the reviewers and the sign-off owner.');
    await card.locator('.gl-edit-form textarea').press('Enter');
    cli('resolve', file, 'c_demo_open', '--note', 'Named them.'); // the AI answers the old text while the tab is open
    await page.evaluate((d) => { window.__disk = d; }, fs.readFileSync(file, 'utf8'));
    await page.click('button[data-act=save]');
    await expect.poll(() => page.evaluate(() => window.__writes)).toBe(1);
    const written = await page.evaluate(() => window.__disk);
    const saved = JSON.parse(written.match(COMMENTS_BLOCK)[0].replace(/^<script[^>]*>|<\/script>$/g, ''));
    expect(saved.find((x: any) => x.id === 'c_demo_open')).toMatchObject({ body: 'Name the reviewers and the sign-off owner.', status: 'done', resolution: 'Named them.' });
    expect(saved.find((x: any) => x.id === 'c_demo_open').edited).toBeTruthy();
    fs.writeFileSync(file, written);
    expect(cli('comments', file, '--all')).toContain('(edited by the author after posting)');
  });
});

test.describe('mergeComments', () => {
  const c = (id: string, extra = {}): any => ({ id, body: id, status: 'open', ...extra });

  test('untouched comments follow the file; user adds/edits win; deletes respected', async () => {
    const { mergeComments } = await import('../src/shared/doc.ts');
    const base = [c('a'), c('b'), c('c')];
    const mem = [c('a', { body: 'edited' }), c('b'), c('n')];     // edited a, deleted c, added n
    const file = [c('a'), c('b', { status: 'done', resolution: 'ok' }), c('c'), c('x')]; // AI resolved b, added x
    const out = mergeComments(base, mem, file);
    const by = Object.fromEntries(out.map((o) => [o.id, o]));
    expect(by.a.body).toBe('edited');
    expect(by.b).toMatchObject({ status: 'done', resolution: 'ok' });
    expect(by.c).toBeUndefined();
    expect(by.n).toBeDefined();
    expect(by.x).toBeDefined();
  });

  test('a user edit survives the AI resolving the same comment, and the reverse', async () => {
    const { mergeComments } = await import('../src/shared/doc.ts');
    const base = [c('a')];
    const edited = [c('a', { body: 'new text', edited: '2026-01-01T00:00:00Z' })];
    const resolved = [c('a', { status: 'done', resolvedBy: 'claude', resolution: 'fixed' })];
    expect(mergeComments(base, edited, resolved)[0]).toMatchObject({ body: 'new text', status: 'done', resolution: 'fixed', edited: '2026-01-01T00:00:00Z' });
    // untouched here, edited on disk (e.g. by hand): the disk version wins
    expect(mergeComments(base, base, edited)[0].body).toBe('new text');
  });

  test('AI resolution is kept when the user replied to the same comment', async () => {
    const { mergeComments } = await import('../src/shared/doc.ts');
    const base = [c('a')];
    const mem = [c('a', { replies: [{ body: 'hi' }] })];
    const file = [c('a', { status: 'done', resolvedBy: 'claude', resolution: 'fixed' })];
    const [m] = mergeComments(base, mem, file);
    expect(m).toMatchObject({ status: 'done', resolvedBy: 'claude', resolution: 'fixed', replies: [{ body: 'hi' }] });
  });
});

test.describe('AI revision loop (CLI)', () => {
  test('comments lists open ones; resolve marks done and the browser hides it', async ({ page }) => {
    const { file } = scratchDemo();
    const out = cli('comments', file);
    expect(out).toContain('c_demo_open');
    expect(out).not.toContain('c_demo_done');
    expect(cli('comments', file, '--all')).toContain('c_demo_done');

    cli('resolve', file, 'c_demo_open', '--note', 'Reviewers named in intro.');
    expect(cli('comments', file)).toContain('0 open comment(s)');

    await open(page, file);
    await expect(page.locator('mark.gl-hl')).toHaveCount(0);
    await expect(page.locator('.gl-toolbar .gl-count')).toBeHidden();
    await page.click('button[data-act=toggle-addressed]');
    await page.click('button[data-act=comments]');
    await expect(page.locator('.gl-card.done', { hasText: 'Reviewers named in intro.' })).toBeVisible();
    const done = page.locator('.gl-card.done', { hasText: 'Reviewers named in intro.' });
    await expect(done.locator('.gl-resolution')).toContainText('Addressed by claude');
  });

  test('resolve --reopen restores a comment and leaves the rest of the file untouched', async () => {
    const { file } = scratchDemo();
    const before = fs.readFileSync(file, 'utf8');
    cli('resolve', file, 'c_demo_done', '--reopen');
    const after = fs.readFileSync(file, 'utf8');
    const strip = (s: any) => s.replace(/<script type="application\/json" id="gloss-comments">[\s\S]*?<\/script>/, '');
    expect(strip(after)).toBe(strip(before));
    expect(cli('comments', file)).toContain('c_demo_done');
  });
});
