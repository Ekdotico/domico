/**
 * What only a real engine can say, asked of WebKit: whether a keyboard can
 * scroll. `check:components` runs in jsdom, which lays nothing out and scrolls
 * nothing, and a full dialog whose text no key could reach passed it.
 *
 * The built package is loaded in a page with React's own UMD build behind an
 * import map, so no bundler is needed. Run after `pnpm build`, and once
 * `pnpm exec playwright install webkit` has fetched the engine.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { webkit } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);
const installed = (name, file) => require.resolve(`${name}/package.json`).replace(/package\.json$/, file);
const ORIGIN = 'http://domico.test';

/** React's UMD build behind the names the compiled components import. */
const SHIMS = {
  'react.js': `const R = window.React;
export default R;
export const { Children, cloneElement, isValidElement, forwardRef, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, createElement, Fragment } = R;`,
  'jsx-runtime.js': `const R = window.React;
export const Fragment = R.Fragment;
export const jsx = (type, props, key) => R.createElement(type, key === undefined ? props : { ...props, key });
export const jsxs = jsx;`,
};

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Dialog</title>
<link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/reset.css"><link rel="stylesheet" href="/dialog.css"><link rel="stylesheet" href="/nav-drawer.css">
<link rel="stylesheet" href="/margin-note.css"><link rel="stylesheet" href="/table.css">
<script src="/react.umd.js"></script><script src="/react-dom.umd.js"></script>
<script type="importmap">{"imports":{"react":"/react.js","react/jsx-runtime":"/jsx-runtime.js"}}</script>
</head><body><div id="root"></div><script type="module">
import { Dialog } from '/dist/src/components/Dialog.js';
import { NavDrawer } from '/dist/src/components/NavDrawer.js';
import { EditableTitle } from '/dist/src/components/EditableTitle.js';
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from '/dist/src/components/Table.js';
import { MarginNote } from '/dist/src/components/MarginNote.js';
const h = window.React.createElement;
const text = (count) => Array.from({ length: count }, (_, i) => h('p', { key: i }, 'Paragraph ' + i + ': a sentence long enough to be read.'));
const app = window.ReactDOM.createRoot(document.getElementById('root'));
window.show = ({ props, paragraphs, control, footer }) => app.render(h(Dialog,
  { open: true, onClose: () => {}, title: 'Field notes', ...props,
    footer: footer ? [h('button', { key: 'a', type: 'button' }, 'Cancel'), h('button', { key: 'b', type: 'button' }, 'Save')] : undefined },
  control ? h('button', { type: 'button' }, 'In the body') : null, text(paragraphs)));
// A drawer that is open, and a dialog asked for from inside it, mounted on asking.
const Stack = () => {
  const [asking, setAsking] = window.React.useState(false);
  return h('div', null,
    h(NavDrawer, { label: 'Menu', open: true, onOpenChange: (open) => { window.drawerAsked = open; } },
      h('button', { type: 'button', id: 'ask', onClick: () => setAsking(true) }, 'Leave page')),
    asking ? h(Dialog, { open: true, onClose: () => setAsking(false), title: 'Leave?', closeLabel: 'Close' },
      h('input', { id: 'first', 'aria-label': 'First' }), h('input', { id: 'second', 'aria-label': 'Second' })) : null);
};
window.stack = () => app.render(h(Stack));
// A title field inside a dialog: its Escape is the draft's first.
window.titled = () => app.render(h(Dialog, { open: true, onClose: () => { window.closeAsked = true; }, title: 'Row', closeLabel: 'Close' },
  h(EditableTitle, { label: 'Title', value: 'Notes', onSave: () => {} })));
// Eight columns, wider than their 600px column, and a note on each row.
window.table = (dir) => app.render(h('div', { dir, style: { width: '600px', margin: '0 auto', '--ekd-margin-gutter': 'on' } },
  h(Table, { scroll: true, label: 'Rows' },
    h(TableHead, null, h(TableRow, null, Array.from({ length: 8 }, (_, i) => h(TableHeaderCell, { key: i, scope: 'col' }, 'Column ' + i)))),
    h(TableBody, null, h(TableRow, null, Array.from({ length: 8 }, (_, i) => h(TableCell, { key: i, note: i === 7 ? h(MarginNote, null, 'A note') : undefined }, 'Alexandroupolis')))))));
window.ready = true;
</script></body></html>`;

const FILES = {
  '/tokens.css': [`${root}tokens/generated/tokens.css`, 'text/css'],
  '/reset.css': [`${root}dist/styles/reset-only.css`, 'text/css'],
  '/dialog.css': [`${root}dist/styles/dialog.css`, 'text/css'],
  '/nav-drawer.css': [`${root}dist/styles/nav-drawer.css`, 'text/css'],
  '/margin-note.css': [`${root}dist/styles/margin-note.css`, 'text/css'],
  '/table.css': [`${root}dist/styles/table.css`, 'text/css'],
  '/react.umd.js': [installed('react', 'umd/react.production.min.js'), 'text/javascript'],
  '/react-dom.umd.js': [installed('react-dom', 'umd/react-dom.production.min.js'), 'text/javascript'],
};

const browser = await webkit.launch();
const faults = [];

async function open(options, viewport = { width: 1000, height: 600 }) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  page.on('pageerror', (error) => faults.push(error.message));
  await page.route(`${ORIGIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    const shim = SHIMS[path.slice(1)];
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: PAGE });
    if (shim) return route.fulfill({ contentType: 'text/javascript', body: shim });
    const [file, contentType] = FILES[path] ?? (path.startsWith('/dist/') ? [root + path.slice(1), 'text/javascript'] : []);
    return file ? route.fulfill({ contentType, body: readFileSync(file) }) : route.fulfill({ status: 404 });
  });
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => window.ready);
  await page.evaluate((given) => window.show(given), options);
  await page.locator('dialog[open]').waitFor();
  return page;
}

/** How far anything in the dialog has been scrolled. */
const scrolled = (page) =>
  page.evaluate(() => {
    const dialog = document.querySelector('dialog[open]');
    return dialog.scrollTop + dialog.querySelector('.ekd-dialog-body').scrollTop;
  });

/** PageDown from where focus lands, then from each stop Tab reaches. Safari's Tab is Alt+Tab here. */
async function scrollsByKeyboard(page) {
  for (let stop = 0; stop < 5; stop++) {
    await page.keyboard.press('PageDown');
    try {
      await page.waitForFunction(() => {
        const dialog = document.querySelector('dialog[open]');
        return dialog.scrollTop + dialog.querySelector('.ekd-dialog-body').scrollTop > 0;
      }, null, { timeout: 600 });
      return true;
    } catch {
      await page.keyboard.press('Alt+Tab');
    }
  }
  return false;
}

const body = (page) =>
  page.evaluate(() => {
    const element = document.querySelector('dialog[open] .ekd-dialog-body');
    const title = document.querySelector('dialog[open] .ekd-dialog-title');
    return {
      tabindex: element.getAttribute('tabindex'),
      role: element.getAttribute('role'),
      named: element.getAttribute('aria-labelledby') === title.id,
    };
  });

const failures = [];
async function it(name, run) {
  try {
    await run();
    console.log(`ok   ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`FAIL ${name}\n     ${error.message.split('\n')[0]}`);
  }
}

const SIZES = [
  ['a dialog', {}],
  ['a wide dialog', { size: 'wide' }],
  ['a full dialog', { size: 'full' }],
  ['a drawer', { kind: 'drawer' }],
  ['a wide drawer', { kind: 'drawer', size: 'wide' }],
  ['a full drawer', { kind: 'drawer', size: 'full' }],
];

for (const [name, size] of SIZES) {
  for (const closeLabel of ['Close', undefined]) {
    await it(`a keyboard scrolls ${name} that holds only text, ${closeLabel ? 'with' : 'without'} a close button`, async () => {
      const page = await open({ props: { ...size, closeLabel }, paragraphs: 80 });
      assert.equal(await scrolled(page), 0);
      assert.ok(await scrollsByKeyboard(page), 'no key scrolls it');
      await page.close();
    });
  }
}

await it('a full body that scrolls and holds no control is a tab stop with the dialog’s name', async () => {
  const page = await open({ props: { size: 'full', closeLabel: 'Close' }, paragraphs: 80 });
  await page.waitForFunction(() => document.querySelector('.ekd-dialog-body').hasAttribute('tabindex'), null, { timeout: 2000 });
  assert.deepEqual(await body(page), { tabindex: '0', role: 'group', named: true });
  await page.close();
});

for (const [name, options] of [
  ['that holds a control', { paragraphs: 80, control: true }],
  ['that does not scroll', { paragraphs: 2 }],
]) {
  await it(`a full body ${name} adds no tab stop`, async () => {
    const page = await open({ props: { size: 'full', closeLabel: 'Close' }, ...options });
    await page.waitForTimeout(300);
    assert.deepEqual(await body(page), { tabindex: null, role: null, named: false });
    await page.close();
  });
}

await it('a body whose text arrives after it opened takes the stop then', async () => {
  const given = { props: { size: 'full', closeLabel: 'Close' }, paragraphs: 1 };
  const page = await open(given);
  await page.evaluate((next) => window.show(next), { ...given, paragraphs: 80 });
  await page.waitForFunction(() => document.querySelector('.ekd-dialog-body').getAttribute('tabindex') === '0', null, { timeout: 2000 });
  await page.close();
});

await it('in a short window a long title leaves the body its room and the footer whole', async () => {
  const title = 'Interview protocol for the longitudinal study of study habits and sleep among first year undergraduates, spring cohort, version four';
  const page = await open({ props: { size: 'full', closeLabel: 'Close', title }, paragraphs: 40, footer: true }, { width: 320, height: 256 });
  const found = await page.evaluate(() => {
    const dialog = document.querySelector('dialog[open]');
    dialog.scrollTop = dialog.scrollHeight;
    const footer = dialog.querySelector('.ekd-dialog-footer').getBoundingClientRect();
    return {
      body: dialog.querySelector('.ekd-dialog-body').clientHeight,
      under: Math.round(footer.bottom - dialog.getBoundingClientRect().bottom),
    };
  });
  assert.ok(found.body >= 96, `the body is ${found.body}px`);
  assert.ok(found.under <= 0, `${found.under}px of the footer cannot be reached`);
  await page.close();
});

// A native dialog over the drawer is the browser's: the drawer's own handler, which
// listens on the document, used to cancel Tab there and try a stop the dialog had inerted.
await it('a dialog opened over the drawer keeps its own Tab and Escape', async () => {
  const page = await open({ props: {}, paragraphs: 1 }, { width: 375, height: 700 });
  await page.evaluate(() => window.stack());
  // By keyboard, as who is stuck: WebKit focuses no button on a click.
  await page.locator('#ask').focus();
  await page.keyboard.press('Enter');
  const focused = () => page.evaluate(() => document.activeElement.id || document.activeElement.className);
  await page.locator('#first').focus();
  await page.keyboard.press('Tab');
  assert.equal(await focused(), 'second', 'Tab does not move in the dialog');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await focused(), 'first', 'Shift+Tab does not move in the dialog');
  // Focus can fall to the body under the dialog, as when the focused control is removed.
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Tab');
  assert.ok(
    await page.evaluate(() => Boolean(document.activeElement.closest('dialog'))),
    'Tab from the body does not reach the dialog',
  );
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Escape');
  await page.locator('#first').waitFor({ state: 'detached' });
  assert.notEqual(await page.evaluate(() => window.drawerAsked), false, 'Escape from the body closed the drawer');
  // Asked for again, to see the same from inside the dialog.
  await page.locator('#ask').focus();
  await page.keyboard.press('Enter');
  await page.locator('#first').focus();
  await page.keyboard.press('Escape');
  await page.locator('#first').waitFor({ state: 'detached' });
  assert.notEqual(await page.evaluate(() => window.drawerAsked), false, 'the same Escape closed the drawer');
  assert.equal(await focused(), 'ask', 'focus is not back on what opened the dialog');
  // The drawer keeps Tab inside itself again: from its last stop to its first.
  await page.keyboard.press('Tab');
  assert.equal(await focused(), 'mobile-nav-close');
  await page.close();
});

// One key, one thing: with something typed, Escape puts the title back and the dialog stays.
await it('Escape in a changed title reverts it and leaves the dialog open', async () => {
  const page = await open({ props: {}, paragraphs: 1 }, { width: 375, height: 700 });
  await page.evaluate(() => window.titled());
  const field = page.getByRole('textbox', { name: 'Title' });
  await field.focus();
  await page.keyboard.type('!');
  await page.keyboard.press('Escape');
  assert.equal(await field.inputValue(), 'Notes', 'the title is not put back');
  await page.waitForTimeout(100);
  assert.notEqual(await page.evaluate(() => window.closeAsked), true, 'the same Escape asked the dialog to close');
  // With nothing typed it is the dialog's key again.
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.closeAsked === true, null, { timeout: 2000 });
  await page.close();
});

async function openTable(dir, viewport = { width: 1100, height: 600 }) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  page.on('pageerror', (error) => faults.push(error.message));
  await page.route(`${ORIGIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    const shim = SHIMS[path.slice(1)];
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: PAGE });
    if (shim) return route.fulfill({ contentType: 'text/javascript', body: shim });
    const [file, contentType] = FILES[path] ?? (path.startsWith('/dist/') ? [root + path.slice(1), 'text/javascript'] : []);
    return file ? route.fulfill({ contentType, body: readFileSync(file) }) : route.fulfill({ status: 404 });
  });
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => window.ready);
  await page.evaluate((given) => window.table(given), dir);
  await page.getByRole('region', { name: 'Rows' }).waitFor();
  return page;
}

const box = (page) =>
  page.getByRole('region', { name: 'Rows' }).evaluate((element) => {
    const own = element.getBoundingClientRect();
    const column = element.parentElement.getBoundingClientRect();
    const note = element.querySelector('.ekd-margin-note').getBoundingClientRect();
    const holder = element.querySelector('.ekd-margin-note').closest('td');
    const cell = holder.getBoundingClientRect();
    const words = holder.querySelector('.tbl-noted-text');
    const style = getComputedStyle(element);
    return {
      edges: [own.left - column.left, own.right - column.right],
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      wider: element.scrollWidth - element.clientWidth,
      at: element.scrollLeft,
      noteInside: note.left >= cell.left - 0.5 && note.right <= cell.right + 0.5,
      noteUnder: note.top >= words.getBoundingClientRect().bottom - 0.5,
      focused: document.activeElement === element,
      ring: style.outlineStyle,
      shadow: style.boxShadow !== 'none',
      header: getComputedStyle(element.querySelector('thead th')).position,
    };
  });

for (const viewport of [{ width: 1100, height: 600 }, { width: 640, height: 600 }]) {
  for (const [dir, forward, back] of [['ltr', 'ArrowRight', 'ArrowLeft'], ['rtl', 'ArrowLeft', 'ArrowRight']]) {
    await it(`a keyboard scrolls a wide table with scroll, ${dir}, at ${viewport.width}px`, async () => {
      const page = await openTable(dir, viewport);
      const before = await box(page);
      assert.deepEqual(before.edges, [0, 0], 'the box is not on the column’s edges');
      assert.equal(before.page, 0, 'the page scrolls sideways');
      assert.ok(before.wider > 100, 'the columns were squeezed, so there is nothing to scroll');
      assert.ok(before.noteInside, 'a note left its cell for a margin a scrolling box does not have');
      assert.ok(before.noteUnder, 'a note lies on the words of its cell');
      assert.ok(before.shadow, 'the frame lost its shadow');
      assert.equal(before.header, 'static');
      // Safari's Tab is Alt+Tab here.
      await page.keyboard.press('Alt+Tab');
      const focused = await box(page);
      assert.ok(focused.focused, 'Tab does not reach the box');
      assert.equal(focused.ring, 'solid', 'no focus ring');
      await page.keyboard.press(forward);
      const moved = await box(page);
      assert.equal(Math.abs(moved.at), 40, 'the arrow toward the rest does not move it');
      await page.keyboard.press(back);
      assert.equal((await box(page)).at, 0, 'the other arrow does not move it back');
      await page.close();
    });
  }
}

await it('on paper the table with scroll neither scrolls nor casts a shadow', async () => {
  const page = await openTable('ltr');
  await page.emulateMedia({ media: 'print' });
  const printed = await page.getByRole('region', { name: 'Rows' }).evaluate((element) => {
    const style = getComputedStyle(element);
    return { overflow: style.overflowX, shadow: style.boxShadow };
  });
  assert.deepEqual(printed, { overflow: 'visible', shadow: 'none' });
  await page.close();
});

await browser.close();
if (faults.length > 0) failures.push(`page errors: ${faults.join('; ')}`);
if (failures.length > 0) {
  console.error(`\n${failures.length} failed`);
  process.exit(1);
}
