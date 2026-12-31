/**
 * What only a real engine can say, asked of WebKit: whether a keyboard can
 * scroll. `check:components` runs in jsdom, which lays nothing out and scrolls
 * nothing, and a full dialog whose text no key could reach passed it. What the
 * engines each decide for themselves, where focus goes, which dialog is on top
 * and how wide a line is, is asked of Chromium and Firefox too, at the end.
 *
 * The built package is loaded in a page with React's own UMD build behind an
 * import map, so no bundler is needed. Run after `pnpm build`, and once
 * `pnpm exec playwright install webkit chromium firefox` has fetched the engines.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { chromium, firefox, webkit } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);
const installed = (name, file) => require.resolve(`${name}/package.json`).replace(/package\.json$/, file);
const ORIGIN = 'http://domico.test';

/** React's UMD build behind the names the compiled components import. */
const SHIMS = {
  'react.js': `const R = window.React;
export default R;
export const { Children, cloneElement, isValidElement, forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, createElement, Fragment, createContext, useContext } = R;`,
  'jsx-runtime.js': `const R = window.React;
export const Fragment = R.Fragment;
export const jsx = (type, props, key) => R.createElement(type, key === undefined ? props : { ...props, key });
export const jsxs = jsx;`,
  'react-dom.js': 'export default window.ReactDOM; export const { createPortal, flushSync } = window.ReactDOM;',
};

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Dialog</title>
<link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/reset.css"><link rel="stylesheet" href="/dialog.css"><link rel="stylesheet" href="/nav-drawer.css">
<link rel="stylesheet" href="/margin-note.css"><link rel="stylesheet" href="/table.css">
<link rel="stylesheet" href="/listbox.css"><link rel="stylesheet" href="/form.css"><link rel="stylesheet" href="/date-field.css"><link rel="stylesheet" href="/button.css"><link rel="stylesheet" href="/command-dialog.css">
<style>
/* A typeface every machine has under one of two names, with the same widths. As
   wide as the house sans, which the package does not carry, and with a semibold
   that stands taller than its regular, as a fallback's can. The semibold is the
   same cut: WebKit on Linux finds a font by its family and not by "… Bold". */
@font-face { font-family: Known; font-weight: 400; size-adjust: 102.3%; src: local('Arial'), local('Liberation Sans'); }
@font-face { font-family: Known; font-weight: 600; size-adjust: 102.3%; ascent-override: 110%; src: local('Arial'), local('Liberation Sans'); }
.known { --font-sans: Known; font-family: Known; }
</style>
<script src="/react.umd.js"></script><script src="/react-dom.umd.js"></script>
<script type="importmap">{"imports":{"react":"/react.js","react-dom":"/react-dom.js","react/jsx-runtime":"/jsx-runtime.js"}}</script>
</head><body><div id="root"></div><script type="module">
import { Dialog } from '/dist/src/components/Dialog.js';
import { NavDrawer } from '/dist/src/components/NavDrawer.js';
import { EditableTitle } from '/dist/src/components/EditableTitle.js';
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from '/dist/src/components/Table.js';
import { MarginNote } from '/dist/src/components/MarginNote.js';
import { Listbox } from '/dist/src/components/Listbox.js';
import { CommandDialog } from '/dist/src/components/CommandDialog.js';
import { FormFault } from '/dist/src/components/FormFault.js';
import { FieldGroup } from '/dist/src/components/FieldGroup.js';
import { TextField } from '/dist/src/components/TextField.js';
import { DateField } from '/dist/src/components/DateField.js';
import { Button, ButtonLink } from '/dist/src/components/Button.js';
import { QuietTrigger } from '/dist/src/components/QuietTrigger.js';
const h = window.React.createElement;
const text = (count) => Array.from({ length: count }, (_, i) => h('p', { key: i }, 'Paragraph ' + i + ': a sentence long enough to be read.'));
const mounted = window.ReactDOM.createRoot(document.getElementById('root'));
// Drawn before it returns: what a component puts on the window is asked for next, and a drawing left for later could lose to it.
const app = { render: (tree) => window.ReactDOM.flushSync(() => mounted.render(tree)) };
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
// Rows of which several can be chosen: with a detail, a second line, an icon, and a name longer than the box.
const ROWS = [
  { id: 'one', label: 'Pilot interview', detail: 'A-1' },
  { id: 'two', label: 'Second interview', detail: 'A-2', icon: '§' },
  { id: 'three', label: 'Focus group', detail: 'B-14', meta: 'Held in the library' },
  { id: 'four', label: 'A name that is longer than the dialog is wide, so that it has to wrap onto a second line of its row', detail: 'C-3' },
  { id: 'five', label: 'Diary', detail: 'D-5' },
  { id: 'six', label: 'Field notes', detail: 'E-6', icon: '§', meta: 'Read twice' },
];
const Picker = () => {
  const [ids, setIds] = window.React.useState(new Set(['two', 'three', 'six']));
  return h(CommandDialog, { open: true, onClose: () => {}, label: 'Links', inputLabel: 'Search', closeLabel: 'Close', query: '', onQueryChange: () => {}, empty: 'Nothing',
    status: ids.size + ' of 100 linked', groups: [{ id: 'all', label: 'Interviews', items: ROWS }], chosen: { ids, on: 'linked', off: 'not linked' },
    onSelect: (id) => setIds((was) => new Set(was.has(id) ? [...was].filter((other) => other !== id) : [...was, id])) });
};
window.picker = (dir) => app.render(h('div', { dir }, h(Picker)));
// The same over a list that is read in parts: the numbers of its rows, and what was pressed.
window.parts = (rows) => {
  window.pressed = [];
  const Parts = () => {
    const [given, give] = window.React.useState(rows);
    window.give = give;
    return h(CommandDialog, { open: true, onClose: () => {}, label: 'Links', inputLabel: 'Search', closeLabel: 'Close', query: '', onQueryChange: () => {}, empty: 'Nothing', status: '',
      groups: [{ id: 'all', label: 'Rows', items: given.map((n) => ({ id: 'r' + n, label: 'Row ' + n })) }], chosen: { ids: new Set(), on: 'linked', off: 'not linked' }, onSelect: (id) => window.pressed.push(id) });
  };
  app.render(h(Parts, { key: Math.random() }));
};
// A title field inside a dialog: its Escape is the draft's first.
window.titled = () => app.render(h(Dialog, { open: true, onClose: () => { window.closeAsked = true; }, title: 'Row', closeLabel: 'Close' },
  h(EditableTitle, { label: 'Title', value: 'Notes', onSave: () => {} })));
// A field of the package's, and one round a control that is not: they are to be drawn alike.
window.grouped = () => {
  const words = { label: 'Interviews', hint: 'A hint that is long enough to take a second line where the form is narrow.', error: 'This row has 100 links. Take one out.' };
  app.render(h('div', { style: { inlineSize: '260px' } },
    h(TextField, { id: 'package', ...words }),
    h(FieldGroup, { id: 'own', ...words }, (describedBy) => h(Button, { variant: 'secondary', 'aria-describedby': describedBy }, 'Change links'))));
};
// Eight columns, wider than their 600px column, and a note on each row.
window.table = (dir) => app.render(h('div', { dir, style: { width: '600px', margin: '0 auto', '--ekd-margin-gutter': 'on' } },
  h(Table, { scroll: true, label: 'Rows' },
    h(TableHead, null, h(TableRow, null, Array.from({ length: 8 }, (_, i) => h(TableHeaderCell, { key: i, scope: 'col' }, 'Column ' + i)))),
    h(TableBody, null, h(TableRow, null, Array.from({ length: 8 }, (_, i) => h(TableCell, { key: i, note: i === 7 ? h(MarginNote, null, 'A note') : undefined }, 'Alexandroupolis')))))));
// A list with a row header, a long unbroken value, a cell the application
// hides, an empty cell, and an action.
const controls = {
  button: () => h('button', { type: 'button' }, 'Sort by name'),
  input: () => h('input', { type: 'checkbox', 'aria-label': 'Select all' }),
  select: () => h('select', { 'aria-label': 'Sort' }, h('option', null, 'Name')),
};
window.stacked = ({ scroll, dir, control, plain }) => app.render(h('div', { dir, style: { maxWidth: '900px', margin: '0 auto', padding: '0 16px' } },
  h(Table, { stack: !plain, scroll, label: 'Team' },
    h(TableHead, null, h(TableRow, null,
      h(TableHeaderCell, { scope: 'col' }, control ? controls[control]() : 'Name'),
      ['Role', 'Address', 'Hash', 'Subject', 'Actions'].map((name) => h(TableHeaderCell, { key: name, scope: 'col', className: name === 'Hash' ? 'app-hidden' : undefined }, name)))),
    h(TableBody, null, ['a', 'b'].map((key) => h(TableRow, { key },
      h(TableHeaderCell, { scope: 'row' }, 'Ada'),
      h(TableCell, { column: 'Role' }, 'Editor'),
      h(TableCell, { column: 'Address' }, 'a'.repeat(90) + '@example.org'),
      h(TableCell, { column: 'Hash', className: 'app-hidden' }, '3f9c'),
      h(TableCell, null),
      h(TableCell, null, h('button', { type: 'button' }, 'Revoke role'))))))));
// A quiet box in a column too narrow for its value, and in a table cell.
window.quiet = ({ words, width, table, glyph }) => {
  const box = h(Listbox, { key: words, label: 'Assignee', labelHidden: true, variant: 'quiet', value: 'a', onChange: () => {},
    valueAs: glyph ? 'icon' : undefined,
    options: [{ value: 'a', label: words, icon: glyph ? h('svg', { width: 16, height: 16 }) : undefined }] });
  app.render(h('div', { id: 'column', style: { width: width + 'px', fontSize: '13px' } },
    table
      ? h(Table, { label: 'Rows' }, h(TableBody, null, h(TableRow, null, h(TableCell, null, 'A title that takes the room'),
          h(TableCell, null, h('div', { style: { maxInlineSize: '200px' } }, box)))))
      : box));
};
// A date and a choice in one line of values, beside the words of the line.
window.beside = ({ words, width, wrap, due }) => app.render(h('p', { id: 'column', style: { margin: 0, whiteSpace: wrap, width: width + 'px', fontSize: '13px', lineHeight: 1.5, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: '12px' } },
  h('span', { id: 'plain' }, 'Task 4'),
  h(QuietTrigger, { 'aria-label': 'Due', ...due }, words),
  h(Listbox, { label: 'Status', labelHidden: true, variant: 'quiet', value: 'a', onChange: () => {}, options: [{ value: 'a', label: words }] })));
// Two quiet boxes between two sentences that want all the room there is.
window.squeezed = () => {
  const long = 'Book the interview rooms and tell the department which afternoons they are taken, and for how long';
  const box = (label, words) => h(Listbox, { label, labelHidden: true, variant: 'quiet', value: 'a', onChange: () => {}, options: [{ value: 'a', label: words }] });
  app.render(h('div', { style: { width: '480px', fontSize: '13px' } }, h(Table, { label: 'Rows' }, h(TableBody, null, h(TableRow, null,
    h(TableCell, null, long), h(TableCell, null, box('Priority', 'Urgent')), h(TableCell, null, box('Assignee', 'Eleni Papadopoulou')), h(TableCell, null, long))))));
};
// A drawer that asks before it closes, and the question it asks.
const Asking = () => {
  const [asking, setAsking] = window.React.useState(false);
  return h('div', null,
    h(Dialog, { open: true, kind: 'drawer', title: 'Task', closeLabel: 'Close', onClose: () => setAsking(true) }, h('input', { id: 'words', 'aria-label': 'Words' })),
    h(Dialog, { open: asking, title: 'Discard?', onClose: () => setAsking(false), footer: h('button', { id: 'keep', type: 'button' }, 'Keep editing') }, 'What was typed is lost.'));
};
window.asking = () => app.render(h(Asking));
// A form whose answer is held until the page gives it.
const Held = () => {
  const [attempt, setAttempt] = window.React.useState(0);
  window.answer = () => setAttempt((n) => n + 1);
  // A parent's layout effect: after the fault's own, and before anything that waits for the paint.
  window.React.useLayoutEffect(() => { window.drawn = document.activeElement.className; }, [attempt]);
  const [chosen, choose] = window.React.useState('a');
  return h('div', null, h('form', { onSubmit: (event) => event.preventDefault() },
    attempt > 0 ? h(FormFault, { title: 'Not saved', focusKey: attempt }) : null,
    h('input', { id: 'one', 'aria-label': 'One' }), h('input', { id: 'two', 'aria-label': 'Two' }), h('button', { id: 'send' }, 'Send')),
    // Sent by a key handler, and by a choice: neither is a form.
    h('input', { id: 'keyed', 'aria-label': 'Keyed' }),
    h(Listbox, { label: 'Role', value: chosen, onChange: choose, options: [{ value: 'a', label: 'Editor' }, { value: 'b', label: 'Reader' }] }));
};
window.held = () => app.render(h(Held));
// A dialog or a drawer whose closing is said on the page behind it, in the same drawing. While it waits, what was
// pressed in it is gone or disabled.
const Closing = ({ kind, last, waiting }) => {
  const [state, set] = window.React.useState('shut');
  const [attempt, setAttempt] = window.React.useState(0);
  window.say = (next) => set(next);
  window.sayAgain = () => setAttempt((count) => count + 1);
  const open = state === 'open' || state === 'waiting' || state === 'both';
  const inside = [h('input', { key: 'field', id: 'inside', 'aria-label': 'Inside' }),
    state === 'waiting' && waiting === 'gone' ? null : h('button', { key: 'button', id: 'act', type: 'button', disabled: state === 'waiting' }, 'Remove')];
  const fault = state === 'said' || state === 'both' ? h(FormFault, { key: 'fault', title: 'Gone', announce: 'polite', autoFocus: true, focusKey: attempt }) : null;
  return h('div', null,
    h('input', { id: 'opener', 'aria-label': 'Opener' }),
    last ? null : fault,
    kind === 'drawer'
      ? h(NavDrawer, { label: 'Menu', open, onOpenChange: (next) => set(next ? 'open' : 'shut') }, inside)
      : h(Dialog, { open, title: 'Row', closeLabel: 'Close', onClose: () => set('shut') }, inside),
    last ? fault : null);
};
window.closing = (props) => app.render(h(Closing, props));
// A dialog opened from a row that is drawn again while it is open, and maybe goes, or stays and can take no focus.
// Beside it, a button that is not the row's.
const UNABLE = { hidden: { hidden: true }, invisible: { style: { visibility: 'hidden' } }, disabled: { disabled: true }, inert: { inert: '' } };
const Redrawn = ({ command, found }) => {
  const [{ open, drawn }, set] = window.React.useState({ open: false, drawn: 0 });
  window.redraw = (next) => set((was) => ({ ...was, drawn: next }));
  window.shut = () => set((was) => ({ ...was, open: false }));
  const row = window.React.useRef(null);
  const back = found ? { get current() { return document.getElementById('row-' + drawn) ?? document.getElementById('count'); } } : row;
  const shared = { open, onClose: window.shut, closeLabel: 'Close', returnFocusRef: found === null ? undefined : back };
  return h('div', null,
    h('button', { id: 'count', type: 'button' }, 'Twelve rows'),
    drawn === 'gone' ? null : h('button', { key: UNABLE[drawn] ? 0 : drawn, ref: row, id: 'row-' + (UNABLE[drawn] ? 0 : drawn), type: 'button', onClick: () => set({ open: true, drawn }), ...UNABLE[drawn] }, 'Row'),
    command
      ? h(CommandDialog, { ...shared, label: 'Find', inputLabel: 'Search', query: '', onQueryChange: () => {}, groups: [], onSelect: () => {}, empty: 'Nothing', status: '' })
      : h(Dialog, { ...shared, title: 'Row' }, h('input', { 'aria-label': 'Inside' })));
};
window.redrawn = (props) => app.render(h(Redrawn, props));
// A dialog opened from a button in another one, which closes first or with it. The page's button is named by both.
const Nested = ({ command, first }) => {
  const [open, set] = window.React.useState('none');
  window.nest = set;
  const count = window.React.useRef(null);
  const upper = { open: open === 'both' || open === 'upper', onClose: () => {}, closeLabel: 'Close', returnFocusRef: count };
  const over = command
    ? h(CommandDialog, { key: 'upper', ...upper, label: 'Find', inputLabel: 'Search', query: '', onQueryChange: () => {}, groups: [], onSelect: () => {}, empty: 'Nothing', status: '' })
    : h(Dialog, { key: 'upper', ...upper, title: 'Upper' }, h('input', { 'aria-label': 'Inside' }));
  return h('div', null, h('button', { id: 'count', ref: count, type: 'button' }, 'Twelve rows'),
    first ? over : null,
    h(Dialog, { key: 'lower', open: open === 'both' || open === 'lower', onClose: () => {}, closeLabel: 'Close', title: 'Lower', returnFocusRef: count },
      h('button', { id: 'opener', type: 'button', onClick: () => set('both') }, 'Open')),
    first ? null : over);
};
window.nested = (props) => app.render(h(Nested, props));
// A dialog over a drawer, and a fault stated in the dialog once both are up.
const Over = () => {
  const [stated, state] = window.React.useState(false);
  window.React.useEffect(() => { setTimeout(() => state(true), 50); }, []);
  return h('div', null, h(NavDrawer, { label: 'Menu', open: true, onOpenChange: () => {} }, 'Text'),
    h(Dialog, { open: true, title: 'Leave?', onClose: () => {} }, stated ? h(FormFault, { title: 'Not left' }) : null, h('button', { type: 'button' }, 'Leave')));
};
window.over = () => app.render(h(Over));
// A dialog over a dialog, and a fault in the lower one.
const Under = () => {
  const [{ over, stated }, set] = window.React.useState({ over: false, stated: false });
  window.under = set;
  return h('div', null,
    h(Dialog, { open: true, onClose: () => {}, title: 'Lower' },
      stated ? h(FormFault, { title: 'Not saved' }) : null, h('button', { id: 'ask', type: 'button', onClick: () => set({ over: true, stated: false }) }, 'Ask')),
    h(Dialog, { open: over, onClose: () => {}, title: 'Upper' }, h('button', { id: 'upper', type: 'button' }, 'Yes')));
};
window.lower = () => { app.render(null); app.render(h(Under)); };
// A title sent by Enter, whose save asks for a code before it is refused.
const Coded = () => {
  const [state, set] = window.React.useState('');
  window.refuse = () => set('refused');
  const sends = (next) => (event) => { event.preventDefault(); event.stopPropagation(); set(next); };
  return h('div', null,
    h('form', { onSubmit: sends('asking') }, state === 'refused' ? h(FormFault, { title: 'Not saved' }) : null, h('input', { id: 'title', 'aria-label': 'Title' })),
    h(Dialog, { open: state === 'asking', title: 'Enter the code', onClose: () => set('') },
      h('form', { onSubmit: sends('sent') }, h('input', { id: 'code', 'aria-label': 'Code' }))));
};
window.coded = () => app.render(h(Coded));
// A fault in a boundary that waits for something and returns.
const Slow = ({ wait }) => { if (wait) throw wait; return null; };
const Returning = () => {
  const [wait, setWait] = window.React.useState(null);
  window.suspend = () => { let done; const held = new Promise((resolve) => { done = resolve; }); window.resume = () => { setWait(null); done(); }; setWait(held); };
  return h('div', null, h('button', { id: 'elsewhere', type: 'button' }, 'Elsewhere'),
    h(window.React.Suspense, { fallback: h('p', { id: 'wait' }, 'Loading') }, h(FormFault, { title: 'Not saved' }), h(Slow, { wait })));
};
window.returning = () => app.render(h(Returning));
// A drawer in a tree of its own.
window.leftOpen = () => {
  const place = document.body.appendChild(document.createElement('div'));
  place.id = 'place';
  window.ReactDOM.createRoot(place).render(h(NavDrawer, { label: 'Menu', open: true, onOpenChange: () => {} }, 'Text'));
};
// A dialog, and one opened after it in a tree that is taken out of the page and never unmounted.
window.orphaned = () => {
  const place = document.body.appendChild(document.createElement('div'));
  place.id = 'place';
  app.render(h(Dialog, { open: true, title: 'Under', onClose: () => {} }, h('input', { id: 'under', 'aria-label': 'Under' })));
  setTimeout(() => window.ReactDOM.createRoot(place).render(h(Dialog, { open: true, title: 'Over', onClose: () => {} }, h('input', { id: 'over', 'aria-label': 'Over' }))), 50);
};
window.dated = (width) => app.render(h('div', { id: 'column', className: 'known', style: { width: width + 'px' } },
  h(DateField, { key: width, id: 'due', label: 'Due', defaultValue: '2027-09-23', pickerLabel: 'Choose', previousMonthLabel: 'Previous', nextMonthLabel: 'Next' })));
// What can stand in a cell beside its column's name, each in a row of its own.
const button = (props) => h(Button, props, 'Change');
const values = {
  words: 'Editor',
  'td-strong': 'Editor',
  'td-id': 'Editor',
  button: button({}),
  small: button({ size: 'small' }),
  quiet: button({ variant: 'quiet', size: 'small', edge: 'start' }),
  link: h(ButtonLink, { href: '#' }, 'Open'),
  listbox: h(Listbox, { label: 'Role', labelHidden: true, variant: 'quiet', value: 'a', onChange: () => {}, options: [{ value: 'a', label: 'Editor' }] }),
  wrapped: h('span', { style: { display: 'inline-flex' } }, button({ size: 'small' })),
  long: button({ size: 'small' }),
  // As wide as a form's field, so a block: beside its name, and not on one line with it.
  field: h(Listbox, { label: 'Role', labelHidden: true, value: 'a', onChange: () => {}, options: [{ value: 'a', label: 'Editor' }] }),
};
window.named = ({ dir, face }) => app.render(h('div', { dir, className: face, style: { padding: '0 16px' } }, h(Table, { stack: true, label: 'Team' },
  h(TableHead, null, h(TableRow, null, h(TableHeaderCell, { scope: 'col' }, 'Role'))),
  h(TableBody, null, Object.entries(values).map(([kind, value]) => h(TableRow, { key: kind }, h(TableCell, { column: kind === 'long' ? 'Verantwortungsbereichsleitung' : 'Role in the study', 'data-kind': kind, className: kind.startsWith('td-') ? kind : undefined }, value)))))));
window.ready = true;
</script></body></html>`;

const FILES = {
  '/tokens.css': [`${root}tokens/generated/tokens.css`, 'text/css'],
  '/reset.css': [`${root}dist/styles/reset-only.css`, 'text/css'],
  '/dialog.css': [`${root}dist/styles/dialog.css`, 'text/css'],
  '/nav-drawer.css': [`${root}dist/styles/nav-drawer.css`, 'text/css'],
  '/margin-note.css': [`${root}dist/styles/margin-note.css`, 'text/css'],
  '/table.css': [`${root}dist/styles/table.css`, 'text/css'],
  '/listbox.css': [`${root}dist/styles/listbox.css`, 'text/css'],
  '/form.css': [`${root}dist/styles/form.css`, 'text/css'],
  '/date-field.css': [`${root}dist/styles/date-field.css`, 'text/css'],
  '/button.css': [`${root}dist/styles/button.css`, 'text/css'],
  '/command-dialog.css': [`${root}dist/styles/command-dialog.css`, 'text/css'],
  '/react.umd.js': [installed('react', 'umd/react.production.min.js'), 'text/javascript'],
  '/react-dom.umd.js': [installed('react-dom', 'umd/react-dom.production.min.js'), 'text/javascript'],
};

const browser = await webkit.launch();
const faults = [];

async function blank(viewport, engine = browser) {
  const page = await engine.newPage({ viewport, reducedMotion: 'reduce' });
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
  return page;
}

async function open(options, viewport = { width: 1000, height: 600 }) {
  const page = await blank(viewport);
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
  const page = await blank(viewport);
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

/** A team list drawn with `stack`, with a long unbroken value in it. */
async function openStacked(viewport, { scroll = false, dir = 'ltr', control, plain = false } = {}) {
  const page = await openTable(dir, viewport);
  // What an application hangs on its own cells and rows: one class each.
  await page.addStyleTag({ content: '.app-hidden { display: none } .app-tint { background-color: rgb(1, 2, 3) } .app-wide { inline-size: 40% }' });
  await page.evaluate((given) => window.stacked(given), { scroll, dir, control, plain });
  await page.locator(plain ? '.tbl-wrap:not(.tbl-scroll) > table' : '.tbl-stack > table').waitFor();
  return page;
}

/** Where the rows, the cells, and the column names of the stacked table stand. */
const laid = (page) =>
  page.locator('.tbl-stack > table').evaluate((table) => {
    const rect = (element) => element.getBoundingClientRect();
    const rows = [...table.querySelectorAll('tbody > tr')];
    const cells = [...rows[0].children];
    const role = cells[1];
    const name = role.querySelector('.tbl-column');
    const words = document.createRange();
    words.selectNodeContents(role.lastChild);
    const value = words.getBoundingClientRect();
    const wrap = table.parentElement;
    return {
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      wider: wrap.scrollWidth - wrap.clientWidth,
      stop: wrap.tabIndex,
      head: rect(table.querySelector('thead')).width,
      // Each cell of a row begins where the one before it ended.
      stacked: cells.slice(1).every((cell, i) => rect(cell).height === 0 || rect(cell).top >= rect(cells[i]).bottom - 0.5),
      edges: new Set(cells.filter((cell) => rect(cell).width).map((cell) => Math.round(rect(cell).left))).size,
      beside: name.getClientRects().length > 0 && Math.abs(rect(name).top - value.top) < 6 &&
        (getComputedStyle(table).direction === 'rtl' ? rect(name).left >= value.right - 0.5 : rect(name).right <= value.left + 0.5),
      named: name.getClientRects().length > 0,
      apart: rect(rows[1]).top - rect(rows[0]).bottom,
      border: getComputedStyle(rows[0]).borderTopWidth,
      hidden: getComputedStyle(cells[3]).display,
      empty: rect(cells[4]).height,
      shadow: getComputedStyle(wrap).boxShadow,
      drawn: getComputedStyle(table).display,
    };
  });

for (const [width, dir] of [[320, 'ltr'], [768, 'ltr'], [768, 'rtl'], [920, 'ltr']]) {
  await it(`stack draws each row as a block with its column names, ${dir}, at ${width}px`, async () => {
    const page = await openStacked({ width, height: 700 }, { dir });
    const at = await laid(page);
    assert.equal(at.page, 0, 'the page scrolls sideways');
    assert.equal(at.wider, 0, 'something is wider than the box');
    assert.equal(at.stop, -1, 'a box with nothing to scroll is a tab stop');
    assert.ok(at.head <= 1, 'the header row is still drawn');
    assert.ok(at.stacked, 'two cells stand side by side');
    assert.equal(at.edges, 1, 'the cells do not share a start edge');
    assert.ok(at.beside, 'the column name is not beside its value');
    assert.equal(at.apart, 12, 'the blocks are not apart');
    assert.equal(at.border, '1px');
    assert.equal(at.hidden, 'none', 'a cell the application hides was shown');
    assert.equal(at.empty, 0, 'an empty cell took a line');
    assert.equal(at.shadow, 'none');
    // Safari's Tab is Alt+Tab here. The first stop is the row's own button.
    await page.keyboard.press('Alt+Tab');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Revoke role');
    await page.close();
  });
}

await it('stack with scroll is blocks below the breakpoint, and breaks a long value', async () => {
  const page = await openStacked({ width: 320, height: 700 }, { scroll: true });
  const at = await laid(page);
  assert.equal(at.page, 0, 'the page scrolls sideways');
  assert.equal(at.wider, 0, 'the long value widened the box');
  assert.ok(at.stacked, 'two cells stand side by side');
  await page.close();
});

await it('stack leaves the table as it was above the breakpoint, and on paper', async () => {
  const page = await openStacked({ width: 1280, height: 700 });
  const wide = await laid(page);
  assert.equal(wide.drawn, 'table');
  assert.ok(wide.head > 500, 'the header row is gone');
  assert.ok(!wide.named, 'a column name is drawn twice');
  assert.ok(!wide.stacked, 'the cells are stacked on a wide screen');
  await page.setViewportSize({ width: 600, height: 700 });
  await page.emulateMedia({ media: 'print' });
  const printed = await laid(page);
  assert.equal(printed.drawn, 'table', 'paper was given the narrow form');
  assert.ok(!printed.named, 'a column name is printed twice');
  await page.close();
});

for (const [control, role] of [['button', 'button'], ['input', 'checkbox'], ['select', 'combobox']]) {
  await it(`stack keeps a header row that holds a ${control}`, async () => {
    const page = await openStacked({ width: 375, height: 700 }, { control });
    // Asked of the pointer: a clipped control keeps its box, and is still not there.
    const reached = await page.locator('thead').getByRole(role).evaluate((element) => {
      const box = element.getBoundingClientRect();
      return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === element;
    });
    assert.ok(reached, 'the control in the header cannot be seen or pressed');
    await page.close();
  });
}

await it('stack is still a table from 921px, one pixel above the breakpoint', async () => {
  const page = await openStacked({ width: 921, height: 700 });
  assert.equal((await laid(page)).drawn, 'table');
  await page.close();
});

await it('stack sets values at body size, rules no line under the name, and no edge on any block', async () => {
  const page = await openStacked({ width: 375, height: 700 });
  const at = await page.locator('.tbl-stack > table').evaluate((table) => {
    const style = (element) => getComputedStyle(element);
    const cells = [...table.querySelectorAll('tbody td:not(.app-hidden), tbody th')];
    return {
      body: style(document.body).fontSize,
      sizes: [...new Set(cells.map((cell) => style(cell).fontSize))],
      edges: [...new Set(cells.flatMap((cell) => ['Top', 'Right', 'Bottom', 'Left'].map((side) => style(cell)[`border${side}Width`])))],
      // Nor the rounded corner the wide table gives its last row.
      corners: [...new Set(cells.flatMap((cell) => ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'].map((at) => style(cell)[`border${at}Radius`])))],
      // The header stays inside the box, so a scrolling panel round it keeps it.
      held: table.querySelector('thead').offsetParent === table.parentElement,
    };
  });
  assert.deepEqual(at.sizes, [at.body]);
  assert.deepEqual(at.edges, ['0px']);
  assert.deepEqual(at.corners, ['0px']);
  assert.ok(at.held, 'the hidden header is placed against something outside the box');
  await page.close();
});

await it('stack sets a column name on its value’s baseline, and a long one on no empty line', async () => {
  const page = await openStacked({ width: 375, height: 700 });
  const at = await page.locator('tbody td').first().evaluate((cell) => {
    const name = cell.querySelector('.tbl-column');
    const value = cell.lastChild;
    // A box with no size sits on the baseline of the line it is put in.
    const probes = [0, 1].map(() => Object.assign(document.createElement('span'), { style: 'display:inline-block;width:0;height:0' }));
    name.prepend(probes[0]);
    cell.insertBefore(probes[1], value);
    const off = Math.abs(probes[0].getBoundingClientRect().bottom - probes[1].getBoundingClientRect().bottom);
    probes.forEach((probe) => probe.remove());
    // One word, wider than the name's column: it breaks where it stands.
    name.textContent = 'Antidisestablishmentarianism';
    const words = document.createRange();
    words.selectNodeContents(name);
    return { off, down: words.getClientRects()[0].top - name.getBoundingClientRect().top };
  });
  assert.ok(at.off < 0.5, `the baselines are ${at.off}px apart`);
  assert.ok(at.down < 12, `the name begins ${at.down}px down`);
  await page.close();
});

await it('stack leaves what an application hides hidden, at every level', async () => {
  const page = await openStacked({ width: 375, height: 700 });
  const drawn = await page.locator('.tbl-stack > table').evaluate((table) => {
    const parts = {
      table, head: table.tHead, headRow: table.tHead.rows[0],
      body: table.tBodies[0], row: table.tBodies[0].rows[0], cell: table.tBodies[0].rows[0].cells[1],
    };
    return Object.entries(parts).flatMap(([name, element]) => {
      const seen = [];
      element.hidden = true;
      if (getComputedStyle(element).display !== 'none') seen.push(`${name}[hidden]`);
      element.hidden = false;
      element.classList.add('app-hidden');
      if (getComputedStyle(element).display !== 'none') seen.push(`${name} by a class`);
      element.classList.remove('app-hidden');
      // Read and not seen is not gone: the header row names the columns.
      if (getComputedStyle(element).display === 'none') seen.push(`${name} is not there at all`);
      return seen;
    });
  });
  assert.deepEqual(drawn, []);
  await page.close();
});

await it('stack keeps an application’s tint and drops its column width', async () => {
  const page = await openStacked({ width: 375, height: 700 });
  const at = await page.locator('.tbl-stack > table').evaluate((table) => {
    const row = table.tBodies[0].rows[0];
    const cell = row.cells[1];
    row.classList.add('app-tint');
    cell.classList.add('app-tint', 'app-wide');
    return {
      row: getComputedStyle(row).backgroundColor,
      cell: getComputedStyle(cell).backgroundColor,
      short: row.clientWidth - cell.getBoundingClientRect().width,
    };
  });
  assert.equal(at.row, 'rgb(1, 2, 3)', 'the row lost its tint');
  assert.equal(at.cell, 'rgb(1, 2, 3)', 'the cell lost its tint');
  assert.ok(at.short < 1, 'the column width narrowed the cell in its block');
  await page.close();
});

await it('stack washes a hovered block once, and not in forced colours', async () => {
  const page = await openStacked({ width: 375, height: 700 });
  const cell = page.locator('tbody td').first();
  const washed = () => cell.evaluate((td) => [getComputedStyle(td.parentElement).backgroundImage !== 'none', getComputedStyle(td).backgroundColor]);
  await cell.hover();
  assert.deepEqual(await washed(), [true, 'rgba(0, 0, 0, 0)']);
  await page.emulateMedia({ forcedColors: 'active' });
  assert.equal((await washed())[0], false, 'a token colour was laid over the system’s');
  await page.close();
});

await it('stack lets a link stretched over a row fill its block', async () => {
  const page = await openStacked({ width: 375, height: 700 });
  await page.addStyleTag({ content: 'tbody tr { position: relative } .app-link::after { content: ""; position: absolute; inset: 0 }' });
  const reached = await page.locator('.tbl-stack > table').evaluate((table) => {
    const row = table.tBodies[0].rows[0];
    const link = Object.assign(document.createElement('a'), { className: 'app-link', href: '#', textContent: 'Open' });
    row.cells[0].append(link);
    // The block's last corner, far from the cell the link is written in.
    const box = row.getBoundingClientRect();
    return document.elementFromPoint(box.right - 8, box.bottom - 4) === link;
  });
  assert.ok(reached, 'a cell took the link away from the row');
  await page.close();
});

await it('stack copies a value without its column name', async () => {
  const page = await openStacked({ width: 375, height: 700 });
  const copied = await page.locator('tbody td').first().evaluate((cell) => {
    getSelection().selectAllChildren(cell);
    return getSelection().toString().trim();
  });
  assert.equal(copied, 'Editor');
  await page.close();
});

await it('stack leaves the caption of a plain table in a cell as it was', async () => {
  const page = await openStacked({ width: 375, height: 700 });
  const padding = await page.locator('.tbl-stack > table').evaluate((table) => {
    const inner = document.createElement('div');
    inner.className = 'tbl-wrap';
    inner.innerHTML = '<div class="tbl-caption">Inner</div>';
    table.tBodies[0].rows[0].cells[4].append(inner);
    return getComputedStyle(inner.firstChild).paddingInlineStart;
  });
  assert.notEqual(padding, '0px');
  await page.close();
});

for (const plain of [true, false]) {
  await it(`a printed ${plain ? 'plain' : 'stacked'} table casts no shadow`, async () => {
    const page = await openStacked({ width: 600, height: 700 }, { plain });
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.locator('.tbl-wrap').evaluate((wrap) => getComputedStyle(wrap).boxShadow), 'none');
    await page.close();
  });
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

/** The quiet box drawing `words`: its sizes, and where its chevron stands against its first line. */
async function quiet(words, { width = 110, table = false, glyph = false, window: inner = 1100 } = {}) {
  const page = await openTable('ltr', { width: inner, height: 600 });
  await page.evaluate((given) => window.quiet(given), { words, width, table, glyph });
  const button = page.getByRole('combobox', { name: 'Assignee' });
  await button.waitFor();
  const drawn = await button.evaluate((element) => {
    const own = element.getBoundingClientRect();
    const value = element.querySelector('.ekd-quiet-trigger-words');
    const range = document.createRange();
    range.selectNodeContents(value);
    const lines = [...range.getClientRects()];
    const chevron = element.querySelector('.ekd-quiet-trigger-chevron').getBoundingClientRect();
    const column = document.getElementById('column').getBoundingClientRect();
    return {
      height: own.height,
      over: own.right - column.right,
      clipped: value.scrollWidth - value.clientWidth,
      lines: lines.length,
      offFirstLine: Math.abs(chevron.top + chevron.height / 2 - (lines[0].top + lines[0].height / 2)),
      offCentre: Math.abs(chevron.top + chevron.height / 2 - (own.top + own.height / 2)),
      align: getComputedStyle(value).textAlign,
      wordsOffCentre: Math.abs(lines[0]?.top + lines[0]?.height / 2 - (own.top + own.height / 2)),
      glyphOffCentre: (() => {
        const mark = element.querySelector('.ekd-listbox-glyph svg')?.getBoundingClientRect();
        return mark && Math.abs(mark.top + mark.height / 2 - (own.top + own.height / 2));
      })(),
    };
  });
  // The list hangs from the whole box, one line or two.
  await button.click();
  drawn.listBelow = await button.evaluate((element) => document.querySelector('.ekd-listbox-list').getBoundingClientRect().top - element.getBoundingClientRect().bottom);
  await page.close();
  return drawn;
}

await it('a quiet list box with a short value is one line in its least height, the chevron centred', async () => {
  const drawn = await quiet('To do');
  assert.equal(drawn.lines, 1);
  assert.equal(drawn.height, 24, 'the one-line box changed height');
  assert.ok(drawn.wordsOffCentre <= 1, `the words are ${drawn.wordsOffCentre}px off centre`);
  assert.ok(Math.abs(drawn.listBelow - 4) <= 1, `the list is ${drawn.listBelow}px under the box`);
  assert.ok(drawn.offCentre <= 1, `the chevron is ${drawn.offCentre}px off centre`);
});

await it('a quiet list box in a narrow window is 44px, its line and chevron in the middle', async () => {
  const drawn = await quiet('To do', { window: 640 });
  assert.equal(drawn.height, 44);
  assert.ok(drawn.offCentre <= 1, `the chevron is ${drawn.offCentre}px off centre`);
  assert.ok(drawn.wordsOffCentre <= 1, `the words are ${drawn.wordsOffCentre}px off centre`);
});

await it('a quiet list box drawn as a glyph keeps the glyph and the chevron on the middle line', async () => {
  const drawn = await quiet('Dashed', { glyph: true });
  assert.equal(drawn.height, 24);
  assert.ok(drawn.glyphOffCentre <= 0.5, `the glyph is ${drawn.glyphOffCentre}px off centre`);
  assert.ok(drawn.offCentre <= 0.5, `the chevron is ${drawn.offCentre}px off centre`);
});


await it('a quiet list box wraps a long value, stays in its column, and keeps the chevron on the first line', async () => {
  const drawn = await quiet('Eleni Papadopoulou');
  assert.ok(drawn.over <= 0.5, `the box is ${drawn.over}px wider than its column`);
  assert.ok(drawn.clipped <= 0, 'words are cut off');
  assert.equal(drawn.lines, 2, 'the value did not wrap at its space');
  assert.ok(drawn.height > 24, 'the box did not grow with its words');
  assert.ok(drawn.offFirstLine <= 1.5, `the chevron is ${drawn.offFirstLine}px off the first line`);
  assert.equal(drawn.align, 'start');
  assert.ok(Math.abs(drawn.listBelow - 4) <= 1, `the list is ${drawn.listBelow}px under the box of two lines`);
});

await it('a quiet list box in a squeezed table never splits a word of its value', async () => {
  const page = await openTable('ltr');
  await page.evaluate(() => window.squeezed());
  await page.getByRole('combobox', { name: 'Assignee' }).waitFor();
  const split = await page.evaluate(() =>
    [...document.querySelectorAll('.ekd-quiet-trigger-words')].flatMap((value) =>
      [...value.textContent.matchAll(/\S+/g)].filter((word) => {
        const range = document.createRange();
        range.setStart(value.firstChild, word.index);
        range.setEnd(value.firstChild, word.index + word[0].length);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1;
      }).map((word) => word[0])));
  assert.deepEqual(split, []);
  await page.close();
});

await it('a quiet list box breaks a value with no space in it, in a block and in a capped table cell', async () => {
  for (const table of [false, true]) {
    // A table is never under 480px, so its column is wider than that.
    const drawn = await quiet('a'.repeat(90) + '@example.org', { width: table ? 520 : 200, table });
    assert.ok(drawn.over <= 0.5, `${table ? 'in a table' : 'in a block'} the box is ${drawn.over}px wider than its column`);
    assert.ok(drawn.lines > 1, 'it did not break');
  }
});

await browser.close();

for (const type of [webkit, chromium, firefox]) {
  const engine = await type.launch();
  const inEach = (name, run, viewport = { width: 1000, height: 600 }) =>
    it(`${type.name()}: ${name}`, async () => {
      const page = await blank(viewport, engine);
      await run(page);
      await page.close();
    });
  /** The dialog on top: a press in the corner of the window lands on its backdrop. */
  const onTop = (page) => page.evaluate(() => document.elementFromPoint(5, 5).closest('dialog')?.querySelector('h2').textContent);
  const focused = (page) => page.evaluate(() => document.activeElement.id || document.activeElement.className || document.activeElement.tagName);
  /** Focus comes to rest there. The engines let go of a closing dialog's field at different moments, so it is waited for, and asked again. */
  const rests = async (page, where) => {
    await page.waitForFunction((name) => (document.activeElement.id || document.activeElement.className) === name, where, { timeout: 1500 }).catch(() => {});
    await page.waitForTimeout(100);
    assert.equal(await focused(page), where);
  };

  for (const [width, dir] of [[1000, 'ltr'], [360, 'ltr'], [1000, 'rtl']]) {
    await inEach(`rows of which several are chosen keep one edge, one size and one frame, ${width}px, ${dir}`, async (page) => {
      await page.evaluate((given) => window.picker(given), dir);
      await page.getByRole('option').first().waitFor();
      const read = () => page.getByRole('option').evaluateAll((rows) => rows.map((row) => {
        const own = row.getBoundingClientRect();
        const end = (element) => {
          if (!element) return null;
          const box = element.getBoundingClientRect();
          return getComputedStyle(row).direction === 'rtl' ? box.left - own.left : own.right - box.right;
        };
        const tick = row.querySelector('.ekd-command-tick svg');
        const at = tick?.getBoundingClientRect();
        const style = getComputedStyle(row);
        return {
          size: [own.left, own.top, own.width, own.height],
          detail: end(row.querySelector('.ekd-option-detail')),
          tick: end(tick),
          middle: at && (({ top, height }) => Math.abs(at.top + at.height / 2 - top - height / 2))(row.querySelector('.ekd-option-detail').getBoundingClientRect()),
          over: at && at.width !== 14,
          framed: style.boxShadow !== 'none',
          line: style.borderBlockStartColor,
          chosen: row.getAttribute('aria-selected') === 'true',
        };
      }));
      const before = await read();
      assert.deepEqual(before.map((row) => row.chosen), [false, true, true, false, false, true]);
      assert.deepEqual(before.map((row) => row.framed), [true, false, false, false, false, false], 'a chosen row is framed as the one the reader is on');
      assert.equal(new Set(before.map((row) => Math.round(row.detail * 10))).size, 1, 'what ends a row is not on one edge');
      for (const row of before.filter((one) => one.chosen)) {
        assert.equal(row.tick, 13, 'the tick is not a padding from the edge of its row');
        assert.ok(row.middle <= 0.5, `the tick is ${row.middle}px off the middle of what ends its row`);
        assert.ok(!row.over, 'the tick is not 14px');
        assert.ok(row.detail >= 13 + 14, 'the tick is over what ends the row');
      }
      const [name, words] = await page.evaluate(() => ['.ekd-command-group', '.ekd-option-label'].map((selector) => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector(selector));
        const box = range.getBoundingClientRect();
        return getComputedStyle(document.querySelector(selector)).direction === 'rtl' ? box.right : box.left;
      }));
      assert.ok(Math.abs(name - words) < 0.1, `the group's name is ${name - words}px off the edge of its rows' words`);
      // One hairline between rows at rest, chosen or not, and none under the frame.
      assert.equal(before[1].line, 'rgba(0, 0, 0, 0)', 'a hairline meets the foot of the frame');
      assert.equal(new Set(before.slice(2).map((row) => row.line)).size, 1, 'a chosen row takes the line of the row after it');
      assert.notEqual(before[2].line, 'rgba(0, 0, 0, 0)');
      // Nothing moves as rows are put in and taken out, by key and by pointer, and the reader stays where they are.
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.getByRole('option').nth(3).click();
      await page.waitForFunction(() => document.querySelectorAll('.ekd-command-tick').length === 3);
      const after = await read();
      assert.deepEqual(after.map((row) => row.chosen), [false, false, true, true, false, true]);
      assert.deepEqual(after.map((row) => row.framed), [false, false, false, true, false, false]);
      assert.deepEqual(after.map((row) => row.size), before.map((row) => row.size), 'choosing moves the rows');
      assert.equal(await focused(page), 'ekd-command-input');
      assert.ok(await page.locator('dialog[open]').count());
      assert.equal(await page.getByRole('listbox').evaluate((list) => list.scrollWidth - list.clientWidth), 0, 'the list scrolls sideways');
    }, { width, height: 700 });
  }

  for (const width of [1000, 390]) {
    await inEach(`rows that arrive leave a reader who has scrolled where they are, and follow a row that was in view, ${width}px`, async (page) => {
      const upTo = (count, from = 0) => Array.from({ length: count }, (_, n) => n + from);
      const list = page.getByRole('listbox');
      const at = () => list.evaluate((element) => element.scrollTop);
      const scroll = async (to) => {
        await list.evaluate((element, top) => { element.scrollTop = top; }, to);
        await page.waitForTimeout(60);
      };
      /** The row at a height in the list, and how much of it is cut off there. */
      const under = (y) => list.evaluate((element, height) => {
        const frame = element.getBoundingClientRect();
        const row = document.elementFromPoint(frame.left + 40, frame.top + height).closest('[role="option"]');
        const box = row.getBoundingClientRect();
        return { id: row.id.split('-').pop(), x: frame.left + 40, y: frame.top + height, cut: Math.max(frame.top - box.top, box.bottom - frame.bottom, 0) };
      }, y);
      const give = async (rows) => { await page.evaluate((given) => window.give(given), rows); await page.waitForTimeout(60); };
      const begin = async (rows) => { await page.evaluate((given) => window.parts(given), rows); await page.getByRole('option').first().waitFor(); };
      const inView = () => page.locator('.ekd-option[data-active]').evaluate((row) => {
        const [box, frame] = [row, row.closest('[role="listbox"]')].map((element) => element.getBoundingClientRect());
        return box.top >= frame.top - 1 && box.bottom <= frame.bottom + 1;
      });

      // First in the frame of the scroll itself, before the page is told of it.
      await begin(upTo(100));
      await list.evaluate((element, rows) => { element.scrollTop = 1500; window.give(rows); }, upTo(120));
      await page.waitForTimeout(60);
      assert.equal(await at(), 1500, 'rows that arrived as the list was scrolled threw it back');
      const before = await under(100);
      await give(upTo(200));
      assert.equal(await at(), 1500, 'rows that arrived threw the list back');
      await page.mouse.click(before.x, before.y);
      assert.deepEqual(await page.evaluate(() => window.pressed), [before.id], 'the press fell on another row');

      // The row they had left can go as well, and the arrows bring them back to where they are.
      await begin(upTo(100));
      await scroll(1500);
      await give(upTo(99, 1));
      // By a row at the most, which an engine that holds what is in view takes off for the one that went.
      assert.ok(Math.abs(await at() - 1500) < 50, 'the row that went took the reader to the first one');
      await page.keyboard.press('ArrowDown');
      assert.ok(await inView(), 'the row the arrows moved to is out of sight');

      // Pressed where the edge cuts it, a row comes in by the part that was cut, is still under the finger, and stays as
      // more arrive.
      await begin(upTo(100));
      await scroll(1500);
      let edge = await under(4);
      if (edge.cut < 5) { await scroll(1515); edge = await under(4); }
      assert.ok(edge.cut >= 5, 'no row is cut by the edge');
      const stood = await at();
      await page.mouse.move(edge.x, edge.y + 60);
      await page.evaluate(() => { window.pressed = []; });
      await list.evaluate((element, y) => document.elementFromPoint(element.getBoundingClientRect().left + 40, y).closest('[role="option"]').click(), edge.y);
      await give(upTo(200));
      assert.deepEqual(await page.evaluate(() => window.pressed), [edge.id]);
      assert.ok(Math.abs(Math.abs(await at() - stood) - edge.cut) <= 1, 'a press on a cut row moved the list by more than was cut');
      assert.equal((await under(4)).id, edge.id, 'the row is no longer under the finger');
      assert.ok(await inView());

      // One that was in view is followed, wherever the new rows put it.
      await begin(upTo(100));
      for (let n = 0; n < 5; n++) await page.keyboard.press('ArrowDown');
      await give([...upTo(60, 100), ...upTo(100)]);
      assert.equal(await page.locator('.ekd-option[data-active]').textContent(), 'Row 5');
      assert.ok(await inView(), 'the row that was in view was not followed');
    }, { width, height: 700 });
  }

  // The first Escape can be kept from closing a dialog. The next, with nothing pressed between, cannot: the platform
  // closes it whatever the page says, and it is shown again.
  await inEach('a question stays over the dialog that asked it, however often Escape is pressed', async (page) => {
    await page.evaluate(() => window.asking());
    await page.locator('#words').focus();
    for (let press = 1; press <= 8; press++) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
      const asked = press % 2 === 1;
      assert.equal(await onTop(page), asked ? 'Discard?' : 'Task', `after ${press} presses`);
      assert.equal(await focused(page), asked ? 'keep' : 'words', `focus after ${press} presses`);
    }
  });

  await inEach('a dialog closed by the page and kept open by its owner comes back under the one opened after it', async (page) => {
    await page.evaluate(() => window.asking());
    await page.locator('#words').focus();
    await page.keyboard.press('Escape');
    await page.locator('#keep').waitFor();
    await page.evaluate(() => document.getElementById('words').closest('dialog').close());
    await page.waitForFunction(() => document.querySelectorAll('dialog[open]').length === 2);
    assert.equal(await onTop(page), 'Discard?');
    assert.equal(await focused(page), 'keep');
  });

  await inEach('a fault that arrives while another field is typed in leaves the typing there', async (page) => {
    await page.evaluate(() => window.held());
    await page.locator('#one').focus();
    await page.keyboard.press('Enter');
    await page.locator('#two').focus();
    await page.keyboard.type('ab');
    await page.evaluate(() => window.answer());
    await page.getByRole('alert').waitFor();
    await page.keyboard.type('cd');
    assert.equal(await page.locator('#two').inputValue(), 'abcd');
    // Nor from the field it was sent from, once typing goes on there.
    await page.locator('#one').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.type('ab');
    await page.evaluate(() => window.answer());
    await page.waitForTimeout(50);
    await page.keyboard.type('cd');
    assert.equal(await page.locator('#one').inputValue(), 'abcd');
  });

  for (const [from, key] of [['one', 'Enter'], ['keyed', 'Enter'], ['send', 'Enter'], ['send', null]]) {
    await inEach(`a fault takes focus as it is drawn, from ${key ? `Enter in #${from}` : 'where nothing holds it'}`, async (page) => {
      await page.evaluate(() => window.held());
      await page.locator(`#${from}`).focus();
      if (key) await page.keyboard.press(key);
      else await page.evaluate(() => document.activeElement.blur());
      await page.evaluate(() => window.answer());
      await page.getByRole('alert').waitFor();
      assert.equal(await page.evaluate(() => window.drawn), 'ekd-fault');
    });
  }

  await inEach('Enter in a combobox input chooses, and sends by its form alone', async (page) => {
    await page.evaluate(() => window.held());
    for (const [id, sends] of [['keyed', false], ['one', true]]) {
      await page.locator(`#${id}`).evaluate((input) => input.setAttribute('role', 'combobox'));
      await page.locator(`#${id}`).focus();
      await page.keyboard.press('Enter');
      await page.evaluate(() => window.answer());
      await page.getByRole('alert').waitFor();
      await rests(page, sends ? 'ekd-fault' : id);
    }
  });

  await inEach('a choice that is refused keeps focus where it was made', async (page) => {
    await page.evaluate(() => window.held());
    const box = page.getByRole('combobox');
    await box.focus();
    await page.keyboard.press('ArrowDown');
    await page.getByRole('option', { name: 'Reader' }).waitFor();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('[role="combobox"]').textContent.includes('Reader'));
    const at = await focused(page);
    await page.evaluate(() => window.answer());
    await page.getByRole('alert').waitFor();
    await rests(page, at);
  });

  await inEach('a fault takes focus from the field that was sent, after a dialog asked for a code', async (page) => {
    await page.evaluate(() => window.coded());
    await page.locator('#title').focus();
    await page.keyboard.type('Notes');
    await page.keyboard.press('Enter');
    await page.locator('#code').waitFor();
    await rests(page, 'code');
    await page.keyboard.type('123456');
    await page.keyboard.press('Enter');
    await rests(page, 'title');
    await page.evaluate(() => window.refuse());
    await page.getByRole('alert').waitFor();
    await rests(page, 'ekd-fault');
  });

  await inEach('a second fault in the same words is new to the live region where focus stays in a field', async (page) => {
    await page.evaluate(() => window.held());
    await page.evaluate(() => window.answer());
    await rests(page, 'ekd-fault');
    await page.locator('#one').focus();
    await page.keyboard.press('Enter');
    await page.locator('#two').focus();
    await page.keyboard.type('ab');
    await page.evaluate(() => {
      window.changes = 0;
      new MutationObserver((records) => { window.changes += records.filter((one) => one.addedNodes.length > 0).length; })
        .observe(document.querySelector('[role="alert"]'), { childList: true, subtree: true, characterData: true });
      window.answer();
    });
    await page.waitForFunction(() => window.changes > 0, null, { timeout: 1500 }).catch(() => {});
    assert.ok(await page.evaluate(() => window.changes) > 0, 'nothing in the alert changed');
    assert.equal(await page.getByRole('alert').textContent(), 'Not saved');
    await page.keyboard.type('cd');
    assert.equal(await page.locator('#two').inputValue(), 'abcd');
  });

  await inEach('a fault that a waiting boundary hides and shows again takes no focus', async (page) => {
    await page.evaluate(() => window.returning());
    await rests(page, 'ekd-fault');
    await page.locator('#elsewhere').focus();
    await page.evaluate(() => window.suspend());
    await page.locator('#wait').waitFor();
    await page.evaluate(() => window.resume());
    await page.locator('#wait').waitFor({ state: 'detached' });
    await rests(page, 'elsewhere');
  });

  await inEach('a dialog taken out of the page without unmounting stops no other from being shown again', async (page) => {
    await page.evaluate(() => window.orphaned());
    await page.locator('#over').waitFor();
    await page.evaluate(() => { document.getElementById('place').remove(); document.querySelector('dialog').close(); });
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => document.querySelectorAll('dialog[open]').length), 1);
    await rests(page, 'under');
  });

  for (const command of [false, true]) {
    const kind = command ? 'a command dialog' : 'a dialog';
    await inEach(`${kind} opened from a dialog gives focus to the named control where that one closed first`, async (page) => {
      // Before the lower one in the page, and after it: their effects run in that order.
      for (const first of [false, true]) {
        for (const then of [['upper', 'none'], ['none']]) {
          await page.evaluate((given) => { window.nested(null); window.nested(given); }, { key: `${first} ${then}`, command, first });
          await page.evaluate(() => window.nest('lower'));
          await page.locator('#opener').focus();
          await page.keyboard.press('Enter');
          await page.waitForFunction(() => document.querySelectorAll('dialog[open]').length === 2);
          for (const next of then) await page.evaluate((state) => window.nest(state), next);
          await page.waitForFunction(() => !document.querySelector('dialog[open]'));
          await rests(page, 'count');
        }
        // The upper one alone: its opener has it back.
        await page.evaluate((given) => { window.nested(null); window.nested(given); }, { key: `${first}`, command, first });
        await page.evaluate(() => window.nest('lower'));
        await page.locator('#opener').focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.querySelectorAll('dialog[open]').length === 2);
        await page.evaluate(() => window.nest('lower'));
        await rests(page, 'opener');
        // Its opener can take none, and the control that is named is outside the dialog that stays open.
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.querySelectorAll('dialog[open]').length === 2);
        await page.evaluate(() => { document.getElementById('opener').disabled = true; window.nest('lower'); });
        await rests(page, 'BODY');
      }
    });

    await inEach(`${kind} gives focus to the named control where what opened it was drawn again, has gone, or cannot take it`, async (page) => {
      const closes = async (props, then, where) => {
        await page.evaluate((given) => { window.redrawn(null); window.redrawn(given); }, { key: JSON.stringify([props, then]), command, ...props });
        await page.locator('#row-0').focus();
        await page.keyboard.press('Enter');
        await page.locator('dialog[open]').waitFor();
        if (then !== null) await page.evaluate((next) => window.redraw(next), then);
        const unable = ['hidden', 'invisible', 'disabled', 'inert'].includes(then);
        if (unable) await page.waitForFunction(() => { const row = document.getElementById('row-0'); return row.disabled || row.inert || !row.checkVisibility({ visibilityProperty: true }); });
        else if (then !== null) await page.locator('#row-0').waitFor({ state: 'detached' });
        await page.keyboard.press('Escape');
        await page.locator('dialog[open]').waitFor({ state: 'detached' });
        await rests(page, where);
      };
      await closes({ found: false }, 1, 'row-1');
      await closes({ found: true }, 1, 'row-1');
      await closes({ found: true }, 'gone', 'count');
      for (const unable of ['hidden', 'invisible', 'disabled', 'inert']) {
        await closes({ found: true }, unable, 'count');
        await closes({ found: null }, unable, 'BODY');
      }
      // What held focus and can take it has it back, whatever is named.
      await closes({ found: true }, null, 'row-0');
      // Nothing named: nowhere, as before, and no error.
      await closes({ found: null }, 1, 'BODY');
    });
  }

  // Said in the drawing that closes it. By what held focus in it, and by where focus was before: a field, or nothing.
  const wide = { width: 1000, height: 600 };
  for (const [name, { from, inside, viewport = wide, ...props }] of [
    ['a dialog closes, from a field in it', { from: 'opener', inside: 'inside' }],
    ['a dialog closes, from a button in it', { from: 'opener', inside: 'act' }],
    ['a dialog with nothing to go back to closes, from a field in it', { inside: 'inside' }],
    ['a dialog with nothing to go back to closes, from a button in it', { inside: 'act' }],
    ['a dialog closes whose button was disabled meanwhile', { from: 'opener', inside: 'act', waiting: 'disabled' }],
    ['a dialog closes whose button went meanwhile', { from: 'opener', inside: 'act', waiting: 'gone' }],
    ['a dialog with nothing to go back to closes, whose button went meanwhile', { inside: 'act', waiting: 'gone' }],
    ['a drawer opened by its trigger closes, from a field in it', { kind: 'drawer', from: 'trigger', inside: 'inside', viewport: { width: 500, height: 600 } }],
    ['a drawer opened by its trigger closes, from a button in it', { kind: 'drawer', from: 'trigger', inside: 'act', viewport: { width: 500, height: 600 } }],
    ['a drawer opened by its trigger closes whose button went meanwhile', { kind: 'drawer', from: 'trigger', inside: 'act', waiting: 'gone', viewport: { width: 500, height: 600 } }],
    ['a drawer whose trigger is hidden closes, from a field in it', { kind: 'drawer', inside: 'inside' }],
    ['a drawer whose trigger is hidden closes, from a button in it', { kind: 'drawer', inside: 'act' }],
  ]) {
    await inEach(`a statement takes focus that is drawn as ${name}`, async (page) => {
      // Before the dialog in the page, and after it: their effects run in that order.
      for (const last of [false, true]) {
        await page.evaluate((given) => window.closing(given), { ...props, last });
        await page.locator('#opener').waitFor();
        if (from === 'trigger') await page.locator('.mobile-nav-trigger').click();
        else {
          if (from) await page.locator(`#${from}`).focus();
          else await page.evaluate(() => document.activeElement.blur());
          await page.evaluate(() => window.say('open'));
        }
        await page.waitForFunction(() => document.querySelector('dialog[open], .mobile-nav-drawer.is-open')?.contains(document.activeElement));
        await page.locator(`#${inside}`).focus();
        if (inside === 'inside') await page.keyboard.type('ab');
        if (props.waiting) {
          await page.evaluate(() => window.say('waiting'));
          await page.waitForFunction(() => !document.querySelector('#act:enabled'));
        }
        await page.evaluate(() => window.say('said'));
        await page.getByRole('status').waitFor();
        await rests(page, 'ekd-fault');
        await page.evaluate(() => window.say('shut'));
        await page.getByRole('status').waitFor({ state: 'detached' });
      }
    }, viewport);
  }

  for (const kind of ['dialog', 'drawer']) {
    await inEach(`a statement behind a ${kind} that stays open leaves the typing in it`, async (page) => {
      await page.evaluate((given) => window.closing(given), { kind });
      await page.evaluate(() => window.say('open'));
      await page.locator('#inside').pressSequentially('ab');
      await page.evaluate(() => window.say('both'));
      await page.locator('.ekd-fault').waitFor();
      await page.waitForTimeout(50);
      await page.keyboard.type('cd');
      assert.equal(await page.locator('#inside').inputValue(), 'abcd');
      // Nor does it take the reader out of it from a button.
      await page.evaluate(() => window.say('open'));
      await page.locator('.ekd-fault').waitFor({ state: 'detached' });
      await page.locator('#act').focus();
      await page.evaluate(() => window.say('both'));
      await page.locator('.ekd-fault').waitFor();
      await rests(page, 'act');
      // Nor when what is over it closes later: that is no new statement.
      await page.evaluate(() => window.say('said'));
      await page.waitForFunction(() => !document.querySelector('dialog[open], .mobile-nav-drawer.is-open'));
      await page.waitForTimeout(100);
      assert.notEqual(await focused(page), 'ekd-fault');
      // A new focusKey is one.
      await page.evaluate(() => window.sayAgain());
      await rests(page, 'ekd-fault');
    });
  }

  // What the README says of two dialogs, and of WebKit, which lets a script focus what is in the lower one. Where this
  // fails in WebKit alone because it has come to do as the others, the exception goes from the README.
  await inEach('a fault in a dialog under another one takes focus as it is documented to', async (page) => {
    const asked = async () => {
      await page.evaluate(() => window.lower());
      await page.locator('#ask').focus();
      await page.keyboard.press('Enter');
      await page.locator('#upper').waitFor();
      await rests(page, 'upper');
    };
    await asked();
    await page.evaluate(() => window.under({ over: true, stated: true }));
    await page.locator('.ekd-fault').waitFor();
    await rests(page, type === webkit ? 'ekd-fault' : 'upper');
    await asked();
    await page.evaluate(() => window.under({ over: false, stated: true }));
    await page.locator('.ekd-fault').waitFor();
    await rests(page, type === webkit ? 'ask' : 'ekd-fault');
  });

  await inEach('a drawer taken out of the page without unmounting keeps no fault from focus', async (page) => {
    await page.evaluate(() => window.leftOpen());
    await page.locator('.mobile-nav-drawer.is-open').waitFor();
    await page.evaluate(() => { document.getElementById('place').remove(); document.getElementById('root').inert = false; window.held(); });
    await page.locator('#one').waitFor();
    await page.evaluate(() => window.answer());
    await rests(page, 'ekd-fault');
  });

  await inEach('a field round a control of the application is drawn as the others are, on one edge', async (page) => {
    await page.evaluate(() => window.grouped());
    await page.locator('#own').waitFor();
    const [theirs, own] = await page.evaluate(() => [...document.querySelectorAll('.ekd-field')].map((field) => ['.ekd-field-label', '.ekd-field-hint', '.ekd-field-error'].map((part) => {
      const element = field.querySelector(part);
      const { left, width, height } = element.getBoundingClientRect();
      const { color, backgroundColor, borderColor, font } = getComputedStyle(element);
      return { left, width: Math.round(width), height, color, backgroundColor, borderColor, font };
    })));
    assert.deepEqual(own, theirs);
    const at = await page.evaluate(() => {
      const [label, button, message, field] = ['#own .ekd-field-label', '#own .ekd-button', '#own .ekd-field-error', '#own'].map((one) => document.querySelector(one).getBoundingClientRect());
      return { off: button.left - label.left, wide: button.width / field.width, above: button.top - document.querySelector('#own .ekd-field-hint').getBoundingClientRect().bottom, below: message.top - button.bottom };
    });
    assert.equal(at.off, 0, 'the button is off the edge of its label');
    assert.ok(at.wide < 0.7, 'the button is as wide as the form');
    assert.equal(Math.round(at.above), Math.round(at.below), 'the button is not midway between the hint and the message');
  });

  await inEach('a fault in a dialog over an open drawer takes focus', async (page) => {
    await page.evaluate(() => window.over());
    await page.getByRole('alert').waitFor({ timeout: 1500 });
    await rests(page, 'ekd-fault');
  });

  for (const [width, inner, wrap] of [[600, 1000], [70, 1000], [70, 1000, 'nowrap'], [600, 640]]) {
    await inEach(`a quiet trigger and a quiet list box with the same words are the same control, in ${width}px of a ${inner}px window${wrap ? ' whose lines do not wrap' : ''}`, async (page) => {
      await page.evaluate((given) => window.beside(given), { words: '12 January 2027', width, wrap });
      const [due, status] = await Promise.all([page.getByRole('button', { name: 'Due' }), page.getByRole('combobox')].map((control) => control.evaluate((element) => {
        const own = element.getBoundingClientRect();
        const words = element.querySelector('span');
        const chevron = element.querySelector('svg').getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(words);
        const [line] = range.getClientRects();
        const { fontSize, fontWeight, fontFamily, color, cursor } = getComputedStyle(element);
        const plain = getComputedStyle(document.getElementById('plain'));
        return {
          drawn: { width: own.width, height: own.height, lines: range.getClientRects().length, words: line.left - own.left, line: line.top - own.top, chevron: chevron.left - own.left, chevronTop: chevron.top - own.top, fontSize, fontWeight, fontFamily, color, cursor },
          asText: fontSize === plain.fontSize && fontWeight === plain.fontWeight,
          top: own.top,
          over: own.right - document.getElementById('column').getBoundingClientRect().right,
        };
      })));
      assert.deepEqual(due.drawn, status.drawn);
      assert.equal(due.drawn.words, 0, 'the words are off the edge that text beside them has');
      assert.ok(due.asText, 'the words are not in the type of the line');
      assert.ok(due.over <= 0.5, `it is ${due.over}px over its column`);
      if (width === 600) assert.equal(due.top, status.top, 'the two are not on one line');
      if (width === 600) assert.equal(due.drawn.height, inner < 760 ? 44 : 24);
      else assert.ok(due.drawn.lines > 1, 'the words did not wrap');
    }, { width: inner, height: 600 });
  }

  await inEach('a quiet trigger turns its chevron while it is open, has a ring under the keyboard, and looks disabled by either attribute, by aria-disabled in the same place', async (page) => {
    const drawn = async (due) => {
      await page.evaluate((given) => window.beside(given), { words: '12 January 2027', width: 600, due });
      return page.getByRole('button', { name: 'Due' }).evaluate((element) => {
        const { color, cursor, borderBottomColor } = getComputedStyle(element);
        const chevron = getComputedStyle(element.querySelector('svg'));
        const { width, height } = element.getBoundingClientRect();
        return {
          looks: { color, cursor, line: borderBottomColor, chevron: chevron.display !== 'none' && chevron.visibility === 'visible' },
          turned: chevron.rotate,
          // Its own size, and where what stands after it begins.
          place: [width, height, document.querySelector('[role="combobox"]').getBoundingClientRect().left],
        };
      });
    };
    const rest = await drawn({ 'aria-expanded': false });
    const open = await drawn({ 'aria-expanded': true });
    assert.equal(rest.turned, 'none');
    assert.equal(open.turned, '180deg');
    assert.notEqual(open.looks.line, rest.looks.line, 'no line stands under it while it is open');
    const disabled = await drawn({ disabled: true });
    assert.notDeepEqual(disabled.looks, rest.looks);
    assert.equal(disabled.looks.chevron, false);
    for (const more of [{}, { 'aria-expanded': true }]) {
      const held = await drawn({ 'aria-disabled': true, ...more });
      assert.deepEqual(held.looks, disabled.looks);
      assert.deepEqual(held.place, rest.place, 'it moves what stands beside it while a press does nothing');
    }
    // Busy alone changes nothing that is seen.
    const busy = await drawn({ 'aria-busy': true });
    assert.deepEqual([busy.looks, busy.place], [rest.looks, rest.place]);

    await drawn({});
    await page.keyboard.press(type === webkit ? 'Alt+Tab' : 'Tab');
    // Without the reset, which draws the same ring round everything: an application may not have it.
    const ring = await page.getByRole('button', { name: 'Due' }).evaluate((element) => {
      document.querySelector('link[href="/reset.css"]').disabled = true;
      const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(element);
      return { focused: element === document.activeElement, outlineStyle, outlineWidth, outlineOffset };
    });
    assert.deepEqual(ring, { focused: true, outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '2px' });
  });

  /** The known typeface, or a failure: without it the measure is the machine's. */
  const loadKnown = async (page) => {
    const missing = await page.evaluate(async () => {
      const loads = await Promise.allSettled([400, 600].map((weight) => document.fonts.load(`${weight} 15px Known`)));
      return [400, 600].filter((_, at) => loads[at].value?.length !== 1);
    });
    assert.equal(missing.join(' and '), '', `neither Arial nor Liberation Sans loads at weight ${missing.join(' and ')}`);
  };

  await inEach('a date field shows a long date whole in a narrow place, its button beside it where there is room', async (page) => {
    await loadKnown(page);
    for (const [width, beside] of [[166, false], [179, false], [200, false], [216, false], [218, true], [224, true], [320, true]]) {
      await page.evaluate((given) => window.dated(given), width);
      const at = await page.locator('#due').evaluate((input) => {
        const field = input.getBoundingClientRect();
        const button = input.nextElementSibling.getBoundingClientRect();
        const column = document.getElementById('column').getBoundingClientRect();
        return {
          cut: input.scrollWidth - input.clientWidth,
          over: Math.max(field.right, button.right) - column.right,
          beside: button.top === field.top,
          start: button.left - column.left,
          least: Math.min(button.width, button.height),
        };
      });
      assert.ok(at.cut <= 0, `${at.cut}px of the date are cut at ${width}px`);
      assert.ok(at.over <= 0.5, `the field is ${at.over}px over its ${width}px`);
      assert.equal(at.beside, beside, `at ${width}px`);
      if (!beside) assert.equal(at.start, 0, 'the button under the field is off its edge');
      assert.ok(at.least >= 40, `the button is ${at.least}px at ${width}px`);
    }
  });

  for (const [width, dir, face] of [[375, 'ltr'], [800, 'ltr'], [375, 'rtl'], [375, 'ltr', 'known']]) {
    await inEach(`stack sets a column name on the baseline of its value, ${dir}, at ${width}px${face ? ', where the semibold stands taller' : ''}`, async (page) => {
      if (face) await loadKnown(page);
      await page.evaluate((given) => window.named(given), { dir, face });
      await page.locator('td').first().waitFor();
      const rows = await page.locator('td').evaluateAll((cells) => cells.map((cell) => {
        const name = cell.querySelector('.tbl-column');
        /** The first words of `within`, in a span with a box of no size, which sits on their baseline. */
        const baseline = (within) => {
          const texts = document.createTreeWalker(within, NodeFilter.SHOW_TEXT);
          let text = texts.nextNode();
          while (within === cell && name.contains(text)) text = texts.nextNode();
          const held = document.createElement('span');
          text.replaceWith(held);
          held.append(Object.assign(document.createElement('span'), { style: 'display:inline-block;width:0;height:0' }), text);
          const at = held.firstChild.getBoundingClientRect().bottom;
          held.replaceWith(text);
          return at;
        };
        const rtl = getComputedStyle(cell).direction === 'rtl';
        const box = cell.getBoundingClientRect();
        const start = (rect) => (rtl ? box.right - rect.right : rect.left - box.left);
        const control = cell.querySelector('button, a');
        const edge = control?.dataset.edge ? null : control && start(control.getBoundingClientRect());
        const words = document.createRange();
        words.selectNodeContents(name);
        const beside = control ? {
          under: control.getBoundingClientRect().top - name.getBoundingClientRect().top,
          over: start(control.getBoundingClientRect()) - (rtl ? box.right - words.getBoundingClientRect().left : words.getBoundingClientRect().right - box.left),
        } : null;
        return { kind: cell.dataset.kind, beside, off: baseline(name) - baseline(cell), name: start(name.getBoundingClientRect()), edge };
      }));
      for (const { kind, off, name, edge, beside } of rows) {
        if (beside) {
          assert.ok(beside.under < 12, `${kind}: the control is ${beside.under}px under the top of its name`);
          assert.ok(beside.over >= 0, `${kind}: the name runs ${-beside.over}px over the control`);
        }
        assert.ok(kind === 'field' || Math.abs(off) < 0.5, `${kind}: the baselines are ${off}px apart`);
        assert.equal(name, 12, `${kind}: the name is off its edge`);
        // The value's edge: the name's, its 112px, and the space after it.
        if (edge !== null) assert.equal(edge, 136, `${kind}: the control is off the values' edge`);
      }
    }, { width, height: 700 });
  }

  await engine.close();
}

if (faults.length > 0) failures.push(`page errors: ${faults.join('; ')}`);
if (failures.length > 0) {
  console.error(`\n${failures.length} failed`);
  process.exit(1);
}
