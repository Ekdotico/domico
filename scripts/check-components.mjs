#!/usr/bin/env node
/**
 * The shared components and the accessibility helpers, against a real DOM.
 *
 * Everything asserted here is a name, a role, an attribute, or where focus
 * goes — and none of it can be read off source text. `check-a11y` reads a
 * consumer's source for the shapes a static read can decide; this renders the
 * package's own components and runs its own helpers, which is the only way to
 * know that a caption names its table's tab stop or that closing a modal
 * surface puts focus back on the trigger.
 *
 * Development-only, for the reason `check-svg` is: jsdom is a devDependency of
 * this repository and is absent from a consumer's node_modules, so
 * `ekdotico-check` refuses this guard with a reason rather than offering it and
 * failing on a missing import.
 */

import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { unscaleCss } from './lib/scale.mjs';

// --- a document, installed before React is imported -------------------------
// react-dom reads `window` and `document` when it loads, and the helpers test
// `instanceof HTMLElement` against whichever constructor is global. Both have
// to be jsdom's, so the globals go in first and React comes in after.
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  pretendToBeVisual: true,
  url: 'http://localhost/',
});
const { window } = dom;
for (const name of [
  'window', 'document', 'HTMLElement', 'HTMLTableElement', 'HTMLTableSectionElement',
  'Node', 'Element', 'MutationObserver', 'KeyboardEvent', 'getComputedStyle',
  'requestAnimationFrame', 'cancelAnimationFrame', 'HTMLInputElement', 'HTMLButtonElement',
  'MouseEvent', 'Event', 'SVGElement', 'PointerEvent',
]) {
  Object.defineProperty(globalThis, name, {
    value: name === 'window' ? window : window[name],
    configurable: true,
    writable: true,
  });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// jsdom lays nothing out, so every element reports no box. The Tab cycle skips
// an element with no box — a link inside a collapsed section — so without this
// every stop would be skipped. `data-nobox` marks the one that should be.
window.HTMLElement.prototype.getClientRects = function getClientRects() {
  return this.closest('[data-nobox]') ? [] : [{ width: 1, height: 1 }];
};

// Node 22 ships a global navigator whose platform is the host's. The shortcut
// helpers read it, so each case sets the platform it is about.
const setPlatform = (platform) =>
  Object.defineProperty(globalThis.navigator, 'platform', { value: platform, configurable: true });

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const act = React.act ?? (await import('react-dom/test-utils')).act;
const h = React.createElement;

const { inertOutside, useModalSurface, isShortcut, shortcutLabel, shortcutAria, useShortcutAria, attachNavShortcuts, useNavShortcuts } = await import('../dist/src/a11y/index.js');
const {
  Callout, Table, TableHead, TableBody, TableRow, TableHeaderCell, TableCell, Tabs, Tab, SkipLink, StickyTableHead,
  AccessGate, GateSubmitButton, NavDrawer, OnThisPage, InPageLinkDirection, OpeningSequence, DocMeta,
  Button, ButtonLink, TextField, OneTimeCodeField, PasswordField, TextArea, RadioGroup, Checkbox, FormFault, Dialog, Tooltip, Kbd,
  ReadOnlyField, PageHeading, EditableTitle, QuietTrigger, Select, Toolbar, ToolbarSeparator, ToggleButton, MenuButton, SyncStatus, QrCode,
  Avatar, AvatarStack, avatarInitials, MarginNote, RequirementTable,
  OptionList, optionListAttributes, optionListKey, optionListNavigating, optionListOptionId, placeOptionList,
  DateField,
  Loading,
  NavTree,
  CommandDialog,
} = await import('../dist/src/components/index.js');
const icons = await import('../dist/src/components/icons.js');
const { SearchIcon, TrashIcon } = icons;
const { AppearanceMenu, ThemeSwitcher } = await import('../dist/src/theme/index.js');

/** Mount into a fresh container; returns it with a rerender and an unmount. */
async function mount(element) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  return {
    container,
    rerender: (next) => act(async () => root.render(next)),
    unmount: async () => {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

const key = (target, init) => {
  const event = new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
};

/**
 * Two elements are the same element. Never `assert.equal` on two elements: when it fails, Node prints each element with
 * everything it reaches, and on a loaded machine the process was killed before the message came out, so a failing case
 * read as a crashed job with no message. This says which elements, in a line.
 */
const describeElement = (el) => (el ? `${el.tagName?.toLowerCase() ?? el}${el.id ? `#${el.id}` : ''}${el.className ? `.${String(el.className).split(' ').join('.')}` : ''} "${(el.textContent ?? '').slice(0, 24)}"` : String(el));
const same = (actual, expected, message = 'the elements differ') =>
  assert.ok(actual === expected, `${message}: got ${describeElement(actual)}, wanted ${describeElement(expected)}`);

let cases = 0;
const it = async (name, fn) => {
  // The name of each case as it starts, to standard error: a case that kills the process names itself.
  process.stderr.write(`case ${cases + 1}: ${name}\n`);
  try {
    await fn();
    cases++;
  } catch (error) {
    error.message = `${name}: ${error.message}`;
    throw error;
  }
};

// --- inertOutside -----------------------------------------------------------
await it('inertOutside', () => {
  document.body.innerHTML = `
    <header id="head"><a href="/">Home</a></header>
    <main id="main">
      <p id="para">Text</p>
      <div id="surface"><button>Inside</button></div>
    </main>
    <div id="backdrop"></div>
    <div id="covered" inert></div>`;
  const $ = (id) => document.getElementById(id);
  const restore = inertOutside($('surface'), [$('backdrop')]);

  // The surface's siblings and its ancestors' siblings, and nothing on the
  // ancestor chain itself — that is what spares a surface nested in the page.
  assert.ok($('head').hasAttribute('inert'), 'a sibling of an ancestor stayed live');
  assert.ok($('para').hasAttribute('inert'), 'a sibling of the surface stayed live');
  assert.ok(!$('main').hasAttribute('inert'), 'the surface’s own ancestor was inerted');
  assert.ok(!$('surface').hasAttribute('inert'), 'the surface was inerted');
  assert.ok(!$('backdrop').hasAttribute('inert'), 'a kept element was inerted');

  restore();
  assert.ok(!$('head').hasAttribute('inert') && !$('para').hasAttribute('inert'), 'restore left the page inert');
  // Somebody else's inert is somebody else's to release.
  assert.ok($('covered').hasAttribute('inert'), 'restore released an element it did not inert');
  document.body.innerHTML = '';
});

// --- shortcuts --------------------------------------------------------------
await it('isShortcut and shortcutLabel', () => {
  const ev = (init) => new window.KeyboardEvent('keydown', init);

  setPlatform('MacIntel');
  assert.deepEqual(shortcutLabel('k'), { label: '⌘K', aria: 'Meta+K' });
  assert.ok(isShortcut(ev({ key: 'k', code: 'KeyK', metaKey: true }), 'k'));
  // Each platform answers to its own chord alone: Ctrl+K deletes to the end
  // of the line in a macOS text field and must be left to it.
  assert.ok(!isShortcut(ev({ key: 'k', code: 'KeyK', ctrlKey: true }), 'k'), 'Ctrl+K taken on a Mac');
  // A Greek layout types κ at the K position; the physical key still counts.
  assert.ok(isShortcut(ev({ key: 'κ', code: 'KeyK', metaKey: true }), 'k'), 'the Greek layout missed');
  // But a Latin letter elsewhere is that letter, not K.
  assert.ok(!isShortcut(ev({ key: 'x', code: 'KeyK', metaKey: true }), 'k'), 'a remapped letter matched by position');
  assert.ok(!isShortcut(ev({ key: 'k', code: 'KeyK', metaKey: true, shiftKey: true }), 'k'), 'Shift did not disqualify');

  setPlatform('Win32');
  assert.deepEqual(shortcutLabel('k'), { label: 'Ctrl+K', aria: 'Control+K' });
  assert.ok(isShortcut(ev({ key: 'K', code: 'KeyK', ctrlKey: true }), 'k'));
  assert.ok(!isShortcut(ev({ key: 'k', code: 'KeyK', metaKey: true }), 'k'), 'Meta+K taken off Apple');
  assert.ok(isShortcut(ev({ key: '/', code: 'Slash', ctrlKey: true }), '/'), 'a non-letter key missed');
});

// --- key hints --------------------------------------------------------------
await it('shortcutLabel and isShortcut know chords with Shift and Alt, and shortcutAria reads no platform', () => {
  const ev = (init) => new window.KeyboardEvent('keydown', init);

  setPlatform('MacIntel');
  assert.deepEqual(shortcutLabel('s', { shift: true }), { label: '⌘⇧S', aria: 'Meta+Shift+S' });
  assert.deepEqual(shortcutLabel('m', { alt: true }), { label: '⌘⌥M', aria: 'Meta+Alt+M' });
  assert.deepEqual(shortcutLabel('k', { alt: true, shift: true }), { label: '⌘⌥⇧K', aria: 'Meta+Alt+Shift+K' });
  assert.deepEqual(shortcutLabel('k'), { label: '⌘K', aria: 'Meta+K' }, 'a chord with no modifier changed');
  assert.ok(isShortcut(ev({ key: 'S', code: 'KeyS', metaKey: true, shiftKey: true }), 's', { shift: true }));
  assert.ok(!isShortcut(ev({ key: 's', code: 'KeyS', metaKey: true }), 's', { shift: true }), '⌘S was taken for ⌘⇧S');
  assert.ok(!isShortcut(ev({ key: 'S', code: 'KeyS', metaKey: true, shiftKey: true }), 's'), '⌘⇧S was taken for ⌘S');
  assert.ok(!isShortcut(ev({ key: 'S', code: 'KeyS', metaKey: true, shiftKey: true, altKey: true }), 's', { shift: true }), 'Alt was let through');
  // Alt types another character on a Mac; the physical key still counts.
  assert.ok(isShortcut(ev({ key: 'µ', code: 'KeyM', metaKey: true, altKey: true }), 'm', { alt: true }), '⌘⌥M missed on a Mac');

  setPlatform('Win32');
  assert.deepEqual(shortcutLabel('s', { shift: true }), { label: 'Ctrl+Shift+S', aria: 'Control+Shift+S' });
  assert.deepEqual(shortcutLabel('m', { alt: true }), { label: 'Ctrl+Alt+M', aria: 'Control+Alt+M' });
  assert.deepEqual(shortcutLabel('k', { alt: true, shift: true }), { label: 'Ctrl+Alt+Shift+K', aria: 'Control+Alt+Shift+K' });
  assert.ok(isShortcut(ev({ key: 'M', code: 'KeyM', ctrlKey: true, altKey: true }), 'm', { alt: true }));
  // AltGr, which Windows and some Linux browsers send as Ctrl and Alt together, types a character and is never the chord:
  // with the AltGraph state reported, and with it not (a browser that does not report it) and the key not the letter.
  const altGr = (key, code, state = true) => ev({ key, code, ctrlKey: true, altKey: true, modifierAltGraph: state });
  assert.ok(!isShortcut(altGr('µ', 'KeyM'), 'm', { alt: true }), 'AltGr+M (µ on a German layout) was taken for Ctrl+Alt+M');
  assert.ok(!isShortcut(altGr('ą', 'KeyA'), 'a', { alt: true }), 'AltGr+A (ą on a Polish layout) was taken for Ctrl+Alt+A');
  assert.ok(!isShortcut(altGr('€', 'KeyE'), 'e', { alt: true }), 'AltGr+E (€) was taken for Ctrl+Alt+E');
  assert.ok(!isShortcut(altGr('ą', 'KeyA', false), 'a', { alt: true }), 'a Ctrl+Alt key that is not the letter, with no AltGraph state, was taken by the physical key');
  assert.ok(isShortcut(altGr('m', 'KeyM', false), 'm', { alt: true }), 'a real Ctrl+Alt+M was refused');
  assert.ok(isShortcut(altGr('M', 'KeyM', false), 'm', { alt: true }), 'a real Ctrl+Alt+M with caps lock was refused');
  assert.ok(ev({ key: 'x', modifierAltGraph: true }).getModifierState('AltGraph'), 'the case is not sending the AltGraph state it is about');

  // Both platforms, one string, the same on a server and in a browser.
  for (const platform of ['MacIntel', 'Win32']) {
    setPlatform(platform);
    assert.equal(shortcutAria('b'), 'Meta+B Control+B');
    assert.equal(shortcutAria('s', { shift: true }), 'Meta+Shift+S Control+Shift+S');
    assert.equal(shortcutAria('m', { alt: true }), 'Meta+Alt+M Control+Alt+M');
  }
});

await it('Kbd draws a key in the browser and none on the server, hidden from a screen reader', async () => {
  const server = await import('react-dom/server');
  const { hydrateRoot } = await import('react-dom/client');
  const renderToString = (element) => {
    const said = [];
    const error = console.error;
    console.error = (...args) => said.push(args.join(' '));
    let html;
    try {
      html = server.renderToString(element);
    } finally {
      console.error = error;
    }
    assert.deepEqual(said, []);
    return html;
  };
  // A chord reads the platform, so the server draws nothing; a named key reads none and is drawn at once.
  assert.equal(renderToString(h(Kbd, { shortcut: 'b' })), '');
  assert.equal(renderToString(h(Kbd, { shortcut: 's', shift: true })), '');
  assert.equal(renderToString(h(Kbd, null, 'Esc')), '<kbd class="ekd-kbd" aria-hidden="true">Esc</kbd>');
  assert.equal(renderToString(h(Kbd, { className: 'x' }, 'Enter')), '<kbd class="ekd-kbd x" aria-hidden="true">Enter</kbd>');
  // Nothing at all, with nothing to draw.
  assert.equal(renderToString(h(Kbd, null)), '');

  // Hydrating the server's empty markup: no mismatch, and the key arrives with the first browser render.
  for (const [platform, text, props] of [
    ['MacIntel', '⌘B', { shortcut: 'b' }],
    ['MacIntel', '⌘⇧S', { shortcut: 's', shift: true }],
    ['MacIntel', '⌘⌥M', { shortcut: 'm', alt: true }],
    ['Win32', 'Ctrl+B', { shortcut: 'b' }],
    ['Win32', 'Ctrl+Shift+S', { shortcut: 's', shift: true }],
  ]) {
    setPlatform(platform);
    const container = document.createElement('div');
    document.body.appendChild(container);
    container.innerHTML = renderToString(h('span', null, 'Bold', h(Kbd, props)));
    assert.ok(!container.querySelector('kbd'), 'the server drew a key');
    const errors = [];
    const error = console.error;
    console.error = (...args) => errors.push(args.join(' '));
    let root;
    await act(async () => { root = hydrateRoot(container, h('span', null, 'Bold', h(Kbd, props))); });
    console.error = error;
    assert.deepEqual(errors, [], `hydrating a key on ${platform} reported a mismatch`);
    const chip = container.querySelector('kbd');
    assert.equal(chip?.textContent, text, `the key is not ${text} on ${platform}`);
    assert.equal(chip.getAttribute('aria-hidden'), 'true', 'the key is read out by a screen reader');
    assert.equal(chip.className, 'ekd-kbd');
    await act(async () => root.unmount());
    container.remove();
  }
});

await it('useShortcutAria writes both platforms on the server and the platform\'s own once in the browser, with no mismatch', async () => {
  const server = await import('react-dom/server');
  const { hydrateRoot } = await import('react-dom/client');
  const Control = (props) => h('button', { 'aria-keyshortcuts': useShortcutAria(props.key_, props.mods) }, 'Bold');
  const serverHtml = server.renderToString(h(Control, { key_: 'b' }));
  assert.match(serverHtml, /aria-keyshortcuts="Meta\+B Control\+B"/, 'the server did not write both platforms');
  for (const [platform, expected, key_, mods] of [
    ['MacIntel', 'Meta+B', 'b'],
    ['Win32', 'Control+B', 'b'],
    ['Linux x86_64', 'Control+Shift+S', 's', { shift: true }],
    ['MacIntel', 'Meta+Alt+M', 'm', { alt: true }],
  ]) {
    setPlatform(platform);
    const container = document.createElement('div');
    document.body.appendChild(container);
    container.innerHTML = server.renderToString(h(Control, { key_, mods }));
    const errors = [];
    const error = console.error;
    console.error = (...args) => errors.push(args.join(' '));
    let root;
    await act(async () => { root = hydrateRoot(container, h(Control, { key_, mods })); });
    console.error = error;
    assert.deepEqual(errors, [], `hydrating the shortcut on ${platform} reported a mismatch`);
    assert.equal(container.querySelector('button').getAttribute('aria-keyshortcuts'), expected, `the shortcut is not ${expected} on ${platform}`);
    await act(async () => root.unmount());
    container.remove();
  }
});

// --- navigation shortcuts ---------------------------------------------------
await it('attachNavShortcuts and useNavShortcuts', async () => {
  const links = Array.from({ length: 11 }, (_, i) => `<a id="l${i + 1}" href="/p${i + 1}">Page ${i + 1}</a>`);
  document.body.innerHTML = `
    <nav id="nav">
      <div data-nobox><a id="collapsed" href="/collapsed">Collapsed</a></div>
      <div inert><a id="inert" href="/inert">Inert</a></div>
      ${links.join('')}
    </nav>
    <input id="input" /><textarea id="textarea"></textarea>
    <select id="select"><option>One</option></select>
    <div id="editable" contenteditable="true" tabindex="0"></div>
    <button id="button">Elsewhere</button>`;
  const $ = (id) => document.getElementById(id);
  const nav = $('nav');
  const DELAY = 150;
  const clock = fakeClock();
  const wait = () => clock.tick(DELAY);
  const shown = () => nav.getAttribute('data-nav-shortcuts') === 'visible';
  const keyup = (init) =>
    document.dispatchEvent(new window.KeyboardEvent('keyup', { bubbles: true, ...init }));
  const shiftDown = (init) => key(document.body, { key: 'Shift', code: 'ShiftLeft', shiftKey: true, ...init });
  const shiftUp = () => keyup({ key: 'Shift', code: 'ShiftLeft' });

  // A click is the whole of an activation here: jsdom follows no link.
  const followed = [];
  nav.addEventListener('click', (event) => {
    event.preventDefault();
    followed.push(event.target.id);
  });

  const detach = attachNavShortcuts(nav, { delay: DELAY });

  // The first nine with a box, outside an inert subtree, in document order.
  for (let n = 1; n <= 9; n++) {
    assert.equal($(`l${n}`).getAttribute('data-nav-shortcut'), String(n));
    assert.equal($(`l${n}`).getAttribute('aria-keyshortcuts'), `Shift+${n}`);
  }
  for (const id of ['l10', 'l11', 'collapsed', 'inert']) {
    assert.ok(!$(id).hasAttribute('data-nav-shortcut'), `${id} was numbered`);
    assert.ok(!$(id).hasAttribute('aria-keyshortcuts'), `${id} was given a shortcut`);
  }

  // Shift and the digit follows the item, and the key is used up.
  const digit = (n, init) => key(document.body, { key: '!', code: `Digit${n}`, shiftKey: true, ...init });
  assert.ok(digit(3).defaultPrevented, 'the key was left to type its character');
  assert.deepEqual(followed, ['l3']);
  // The physical key decides: a layout that types something else under Shift.
  digit(2, { key: '"' });
  digit(9, { key: '(' });
  assert.deepEqual(followed, ['l3', 'l2', 'l9']);

  // What does not follow anything, and leaves the key alone.
  const refused = [
    ['no Shift', digit(1, { key: '1', shiftKey: false })],
    ['Ctrl', digit(1, { ctrlKey: true })],
    ['Alt', digit(1, { altKey: true })],
    ['Meta', digit(1, { metaKey: true })],
    ['a held key repeating', digit(1, { repeat: true })],
    ['zero', digit(0)],
    ['the numeric keypad', key(document.body, { key: '1', code: 'Numpad1', shiftKey: true })],
  ];
  for (const id of ['input', 'textarea', 'select', 'editable']) {
    $(id).focus();
    refused.push([`focus in the ${id}`, key($(id), { key: '!', code: 'Digit1', shiftKey: true })]);
  }
  $('button').focus();
  for (const [what, event] of refused) assert.ok(!event.defaultPrevented, `fired with ${what}`);
  assert.deepEqual(followed, ['l3', 'l2', 'l9']);
  // A key another handler used is that handler's.
  const taken = (event) => event.preventDefault();
  document.body.addEventListener('keydown', taken);
  digit(1);
  document.body.removeEventListener('keydown', taken);
  assert.deepEqual(followed, ['l3', 'l2', 'l9']);

  // The numbers show once Shift has been held alone for the delay, and go
  // when it is released.
  shiftDown();
  assert.ok(!shown(), 'the numbers showed at once');
  await wait();
  assert.ok(shown(), 'the numbers never showed');
  shiftDown({ repeat: true });
  assert.ok(shown(), 'a repeat of the held key hid them');
  // With the other Shift still down, one release is not the release.
  keyup({ key: 'Shift', code: 'ShiftRight', shiftKey: true });
  assert.ok(shown(), 'releasing one of two Shift keys hid them');
  shiftUp();
  assert.ok(!shown(), 'the numbers outlived Shift');

  // A capital letter: Shift, then a key inside the delay.
  shiftDown();
  key(document.body, { key: 'A', code: 'KeyA', shiftKey: true });
  await wait();
  assert.ok(!shown(), 'typing a capital flashed the numbers');
  shiftUp();

  // Each of these ends a showing: another modifier, a pointer press, the
  // window losing focus, focus moving into a field, and using the shortcut.
  const enders = [
    ['Ctrl joining', () => key(document.body, { key: 'Control', code: 'ControlLeft', shiftKey: true, ctrlKey: true })],
    ['a pointer press', () => document.body.dispatchEvent(new window.Event('pointerdown', { bubbles: true }))],
    ['the window losing focus', () => window.dispatchEvent(new window.Event('blur'))],
    ['focus moving into a field', () => $('input').dispatchEvent(new window.Event('focusin', { bubbles: true }))],
    ['the shortcut being used', () => digit(1)],
  ];
  for (const [what, end] of enders) {
    shiftDown();
    await wait();
    assert.ok(shown(), `no numbers before ${what}`);
    end();
    assert.ok(!shown(), `the numbers outlived ${what}`);
    shiftUp();
  }
  followed.length = 0;

  // Never while typing, and never with another modifier already held.
  $('input').focus();
  shiftDown();
  await wait();
  assert.ok(!shown(), 'the numbers showed over a text field');
  shiftUp();
  $('button').focus();
  shiftDown({ metaKey: true });
  await wait();
  assert.ok(!shown(), 'the numbers showed with Meta held');
  shiftUp();

  // The navigation changes and the numbers follow it: at once for a removed
  // item, and at the press for one that only lost its box.
  $('l1').remove();
  // A turn of the loop, for the observer: no timer of the component's is waited on.
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal($('l2').getAttribute('aria-keyshortcuts'), 'Shift+1');
  assert.equal($('l10').getAttribute('aria-keyshortcuts'), 'Shift+9');
  $('l2').setAttribute('data-nobox', '');
  digit(1);
  assert.deepEqual(followed, ['l3']);
  assert.ok(!$('l2').hasAttribute('aria-keyshortcuts'), 'an item with no box kept its shortcut');

  // Fewer items than the digit: nothing, and the key is left alone.
  for (const id of ['l6', 'l7', 'l8', 'l9', 'l10', 'l11']) $(id).remove();
  assert.ok(!digit(9).defaultPrevented, 'a digit past the last item was used up');

  // Detached, nothing is left on the navigation and nothing answers.
  shiftDown();
  detach();
  await wait();
  assert.ok(!shown(), 'a pending showing survived the detach');
  assert.equal(nav.querySelectorAll('[data-nav-shortcut], [aria-keyshortcuts]').length, 0);
  assert.ok(!digit(1).defaultPrevented, 'the shortcut answered after the detach');
  clock.restore();
  document.body.innerHTML = '';

  // The hook: off, the items say nothing; on, they are numbered.
  function Nav({ enabled }) {
    const ref = React.useRef(null);
    useNavShortcuts(ref, { enabled });
    return h('nav', { ref }, h('a', { href: '/define' }, 'Define'), h('a', { href: '/design' }, 'Design'));
  }
  const view = await mount(h(Nav, { enabled: false }));
  const first = view.container.querySelector('a');
  assert.ok(!first.hasAttribute('aria-keyshortcuts'), 'turned off, the item still names a shortcut');
  await view.rerender(h(Nav, { enabled: true }));
  assert.equal(first.getAttribute('aria-keyshortcuts'), 'Shift+1');
  await view.rerender(h(Nav, { enabled: false }));
  assert.ok(!first.hasAttribute('aria-keyshortcuts') && !first.hasAttribute('data-nav-shortcut'));
  await view.unmount();

  // The badge is drawn from the two attributes, and nothing animates it.
  const css = (await import('node:fs')).readFileSync(new URL('../dist/styles/nav-shortcuts.css', import.meta.url), 'utf8');
  assert.ok(css.includes('[data-nav-shortcuts="visible"] [data-nav-shortcut]::after'));
  assert.ok(css.includes('content: attr(data-nav-shortcut) / "";'), 'the number has no empty text alternative');
  assert.ok(!/transition|animation/.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), 'the badge moves');
});

// --- useModalSurface --------------------------------------------------------
await it('useModalSurface', async () => {
  let closed = 0;
  function Harness({ open }) {
    const surface = React.useRef(null);
    const trigger = React.useRef(null);
    const [isOpen, setOpen] = React.useState(open);
    React.useEffect(() => setOpen(open), [open]);
    useModalSurface({
      open: isOpen,
      surfaceRef: surface,
      triggerRef: trigger,
      lockScroll: true,
      onClose: () => {
        closed++;
        setOpen(false);
      },
    });
    return h(
      'div',
      null,
      h('button', { ref: trigger, id: 'trigger' }, 'Open'),
      h('a', { href: '/elsewhere', id: 'behind' }, 'Behind'),
      h(
        'div',
        { ref: surface, id: 'surface', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Menu', tabIndex: -1 },
        h('button', { id: 'first' }, 'First'),
        h('button', { id: 'last' }, 'Last'),
        h('div', { 'data-nobox': '' }, h('a', { href: '/collapsed', id: 'collapsed' }, 'Collapsed')),
      ),
    );
  }

  const view = await mount(h(Harness, { open: false }));
  const $ = (id) => document.getElementById(id);
  $('trigger').focus();

  await view.rerender(h(Harness, { open: true }));
  assert.equal(document.activeElement?.id, 'first', 'focus did not move into the surface');
  assert.ok($('trigger').hasAttribute('inert') && $('behind').hasAttribute('inert'), 'the page behind stayed live');
  assert.equal(document.body.style.overflow, 'hidden', 'lockScroll did not lock');

  // The cycle, both ways. `collapsed` has no box, so `last` is the last stop.
  $('last').focus();
  let event = key($('last'), { key: 'Tab' });
  assert.ok(event.defaultPrevented && document.activeElement?.id === 'first', 'Tab left the last stop');
  event = key($('first'), { key: 'Tab', shiftKey: true });
  assert.ok(event.defaultPrevented && document.activeElement?.id === 'last', 'Shift+Tab left the first stop');
  // A chord is the browser's, not the cycle's.
  event = key($('last'), { key: 'Tab', ctrlKey: true });
  assert.ok(!event.defaultPrevented, 'Ctrl+Tab was taken from the browser');

  // An Escape that something inside the surface has answered, and prevented
  // the default of to say so, is not the surface's: one key closes one thing.
  const answer = (keydown) => keydown.preventDefault();
  $('last').addEventListener('keydown', answer);
  await act(async () => {
    key($('last'), { key: 'Escape' });
  });
  assert.equal(closed, 0, 'an Escape that a control inside had answered closed the surface too');
  assert.ok($('behind').hasAttribute('inert'), 'the surface let go of the page on an Escape that was not its own');
  $('last').removeEventListener('keydown', answer);

  // An Escape pressed while an input method is composing cancels the
  // composition and is not the surface's. Two ways an event says so.
  for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
    await act(async () => {
      key($('first'), { key: 'Escape', ...init });
    });
    assert.equal(closed, 0, `an Escape during composition closed the surface: ${JSON.stringify(init)}`);
    assert.ok($('behind').hasAttribute('inert'), 'the surface let go of the page on an Escape that was the input method’s');
  }

  await act(async () => {
    key($('first'), { key: 'Escape' });
  });
  assert.equal(closed, 1, 'Escape did not call onClose');
  assert.ok(!$('trigger').hasAttribute('inert') && !$('behind').hasAttribute('inert'), 'closing left the page inert');
  assert.equal(document.activeElement?.id, 'trigger', 'focus did not return to the trigger');
  assert.equal(document.body.style.overflow, '', 'closing left the page scroll-locked');

  await view.unmount();
});

// --- Callout ----------------------------------------------------------------
await it('Callout', async () => {
  const view = await mount(
    h('div', null, h(Callout, { type: 'tip', title: 'Before you start' }, 'Body'), h(Callout, { type: 'danger' }, 'Body')),
  );
  const [titled, untitled] = view.container.querySelectorAll('.callout');
  // Every type is a note — a bare aside is an unnamed complementary landmark.
  assert.equal(titled.getAttribute('role'), 'note');
  assert.equal(untitled.getAttribute('role'), 'note');
  const ref = titled.getAttribute('aria-labelledby');
  assert.ok(ref, 'a titled callout is not named by its title');
  assert.equal(document.getElementById(ref)?.textContent, 'Before you start');
  assert.ok(!untitled.hasAttribute('aria-labelledby'), 'an untitled callout points at nothing');
  await view.unmount();
});

// --- Table ------------------------------------------------------------------
await it('Table', async () => {
  const body = h(TableHead, null, h(TableRow, null, h(TableHeaderCell, null, 'Name')));
  const view = await mount(
    h(
      'div',
      null,
      h(Table, { caption: 'Risk register' }, body),
      h(Table, { label: 'Stakeholders', caption: 'Shown' }, body),
      h(Table, { 'aria-label': 'Requirements' }, body),
      h(Table, { label: 'Wrapper', 'aria-label': 'Grid' }, body),
      h(Table, null, body),
    ),
  );
  const [captioned, labelled, moved, distinct, bare] = view.container.querySelectorAll('.tbl-wrap');

  // The caption names the tab stop, and is drawn as the caption row.
  const ref = captioned.getAttribute('aria-labelledby');
  assert.equal(document.getElementById(ref)?.textContent, 'Risk register');
  assert.ok(document.getElementById(ref)?.classList.contains('tbl-caption'));
  assert.ok(!captioned.hasAttribute('aria-label'));
  assert.ok(!captioned.querySelector('table').hasAttribute('aria-label'), 'the table repeats the wrapper’s name');

  assert.equal(labelled.getAttribute('aria-label'), 'Stakeholders', 'label did not override the caption');
  assert.ok(!labelled.hasAttribute('aria-labelledby'));

  // An aria-label passed for the table names the wrapper, and is not repeated.
  assert.equal(moved.getAttribute('aria-label'), 'Requirements');
  assert.ok(!moved.querySelector('table').hasAttribute('aria-label'), 'the aria-label was copied, not moved');

  // One that differs from the wrapper's name stays where it was put.
  assert.equal(distinct.getAttribute('aria-label'), 'Wrapper');
  assert.equal(distinct.querySelector('table').getAttribute('aria-label'), 'Grid');

  assert.equal(bare.getAttribute('aria-label'), 'Table');
  for (const wrap of [captioned, labelled, moved, distinct, bare]) {
    assert.equal(wrap.getAttribute('role'), 'group');
    assert.equal(wrap.getAttribute('tabindex'), '0');
  }
  await view.unmount();
});

await it('Table scroll is a named region that a keyboard reaches', async () => {
  const body = h(TableHead, null, h(TableRow, null, h(TableHeaderCell, null, 'Name')));
  const view = await mount(
    h('div', null,
      h(Table, { scroll: true, label: 'Rows' }, body),
      h(Table, { scroll: true, caption: 'Risk register' }, body),
      h(Table, { label: 'Plain' }, body)),
  );
  const [labelled, captioned, plain] = view.container.querySelectorAll('.tbl-wrap');
  assert.equal(labelled.getAttribute('role'), 'region');
  assert.equal(labelled.getAttribute('tabindex'), '0');
  assert.equal(labelled.getAttribute('aria-label'), 'Rows');
  assert.ok(labelled.classList.contains('tbl-scroll'));
  const ref = captioned.getAttribute('aria-labelledby');
  assert.equal(document.getElementById(ref)?.textContent, 'Risk register');
  // Without `scroll` nothing changes.
  assert.equal(plain.getAttribute('role'), 'group');
  assert.equal(plain.className, 'tbl-wrap');
  assert.ok(!labelled.querySelector('table').hasAttribute('scroll'), 'the prop reached the table');
  await view.unmount();
});

await it('Table scroll moves with the left and right arrows, and leaves them elsewhere alone', async () => {
  const view = await mount(
    h(Table, { scroll: true, label: 'Rows' },
      h(TableBody, null, h(TableRow, null, h(TableCell, null, h('input', { 'aria-label': 'Value' }))))),
  );
  const box = view.container.querySelector('.tbl-wrap');
  let room = 900;
  let at = 0;
  Object.defineProperties(box, {
    scrollWidth: { get: () => room },
    clientWidth: { get: () => 300 },
    scrollLeft: { get: () => at, set: (next) => { at = next; } },
  });
  const press = (target, init) => key(target, init).defaultPrevented;

  assert.ok(press(box, { key: 'ArrowRight' }));
  assert.equal(at, 40);
  // Visual, not logical: left is left in either direction of writing.
  box.setAttribute('dir', 'rtl');
  assert.ok(press(box, { key: 'ArrowLeft' }));
  assert.equal(at, 0);
  assert.ok(press(box, { key: 'ArrowLeft' }));
  assert.equal(at, -40);

  for (const held of ['altKey', 'ctrlKey', 'metaKey']) {
    assert.ok(!press(box, { key: 'ArrowRight', [held]: true }), `${held} was taken from the browser`);
  }
  assert.ok(!press(box, { key: 'ArrowDown' }));
  assert.ok(!press(box.querySelector('input'), { key: 'ArrowRight' }), 'the arrows were taken from a control');
  room = 300;
  assert.ok(!press(box, { key: 'ArrowRight' }), 'a table that fits kept the key from the page');
  assert.equal(at, -40);
  await view.unmount();
});

await it('Table scroll draws its frame, shadow, and ring on the box that scrolls', async () => {
  const { readFileSync } = await import('node:fs');
  const css = unscaleCss(readFileSync(new URL('../dist/styles/table.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const box = '.tbl-wrap.tbl-scroll:not(.tbl-sticky-clone)';
  // At the top level: at every width, not inside a media query.
  const at = css.indexOf(`\n${box} {`);
  assert.ok(at >= 0, 'table.css has no rule for a scrolling table');
  const before = css.slice(0, at);
  assert.equal(before.split('{').length, before.split('}').length, 'the rule is inside another rule');
  const rule = /\{([^}]*)\}/.exec(css.slice(at))[1];
  assert.match(rule, /overflow-x:\s*auto/);
  assert.match(rule, /--ekd-margin-gutter:\s*off/, 'a note in the gutter would lie on another column');
  assert.ok(css.includes(`${box} thead th { position: static; }`), 'a sticky header inside a scrolling box');
  // The ring is the reset's and the shadow the wrapper's: nothing here takes
  // either away, so forced colours keep the ring. A printed page has no shadow
  // and clips nothing.
  assert.ok(!/\.tbl-scroll[^{}]*\{[^}]*outline/.test(css), 'the ring was restyled');
  assert.match(css, /@media print\s*\{\s*\.tbl-wrap\.tbl-scroll:not\(\.tbl-sticky-clone\)\s*\{[^}]*overflow:\s*visible[^}]*box-shadow:\s*none/);
});

await it('Table stack names each value by its column, and drops the tab stop', async () => {
  const head = h(TableHead, null, h(TableRow, null, h(TableHeaderCell, null, 'Name')));
  const view = await mount(
    h('div', null,
      h(Table, { stack: true, label: 'Team' },
        head,
        h(TableBody, null, h(TableRow, null,
          h(TableHeaderCell, { scope: 'row' }, 'Ada'),
          h(TableCell, { column: 'Role' }, h('a', { href: '#' }, 'Editor')),
          h(TableCell, { column: 'Subject', note: h(MarginNote, null, 'A note') }, 'Study'),
          h(TableCell, null, h('button', { type: 'button' }, 'Revoke'))))),
      h(Table, { stack: true, caption: 'Risk register' }, head),
      h(Table, { stack: true, scroll: true, label: 'Both' }, head),
      h(Table, { label: 'Plain' }, head)),
  );
  const [team, captioned, both, plain] = view.container.querySelectorAll('.tbl-wrap');

  // Nothing here scrolls at any width, so the box is no tab stop and no group,
  // and the name is the table's own.
  assert.equal(team.className, 'tbl-wrap tbl-stack');
  for (const name of ['tabindex', 'role', 'aria-label']) assert.ok(!team.hasAttribute(name), `the box kept ${name}`);
  const table = team.querySelector('table');
  assert.equal(table.getAttribute('aria-label'), 'Team');
  assert.ok(!table.hasAttribute('stack'), 'the prop reached the table');
  const ref = captioned.querySelector('table').getAttribute('aria-labelledby');
  assert.equal(document.getElementById(ref)?.textContent, 'Risk register');
  // With `scroll` it can be wider than its column above the breakpoint, so it
  // stays the region a keyboard reaches.
  assert.equal(both.className, 'tbl-wrap tbl-scroll tbl-stack');
  assert.equal(both.getAttribute('tabindex'), '0');
  assert.equal(both.getAttribute('role'), 'region');
  assert.equal(plain.className, 'tbl-wrap');
  assert.equal(plain.getAttribute('tabindex'), '0');

  // The name is a sibling of the content, never a wrapper round it: a link
  // stays the cell's own child, where a `.cell > a` rule finds it. The column
  // header names the cell for a screen reader, so the drawn name is hidden.
  const [role, noted, action] = team.querySelectorAll('tbody td');
  const name = role.firstElementChild;
  assert.equal(name.className, 'tbl-column');
  assert.equal(name.getAttribute('aria-hidden'), 'true');
  assert.equal(name.textContent, 'Role');
  assert.ok(role.querySelector(':scope > a'), 'the content was wrapped');
  assert.ok(!role.hasAttribute('column'), 'the prop reached the cell');
  assert.equal(noted.firstElementChild.textContent, 'Subject');
  assert.ok(noted.querySelector(':scope > .tbl-noted'), 'a note was lost beside the column name');
  assert.ok(!action.querySelector('.tbl-column'), 'a cell without a column was given a name');
  // Said outright, so that a table drawn as blocks is not taken for layout.
  assert.equal(table.getAttribute('role'), 'table');
  assert.equal(both.querySelector('table').getAttribute('role'), 'table');
  assert.ok(!plain.querySelector('table').hasAttribute('role'), 'a table without stack was changed');
  await view.unmount();

  const named = await mount(h(Table, { stack: true, 'aria-label': 'Rows' }, head));
  assert.equal(named.container.querySelector('table').getAttribute('aria-label'), 'Rows');
  await named.unmount();

  // A cell with no column hands React one child, so HTML given as a string
  // still draws, in a table with `stack` or without.
  const raw = await mount(h(Table, { label: 'Raw' }, h(TableBody, null, h(TableRow, null, h(TableCell, { dangerouslySetInnerHTML: { __html: '<b>hi</b>' } })))));
  assert.equal(raw.container.querySelector('td').innerHTML, '<b>hi</b>');
  await raw.unmount();
});

// A row header: the same element as a column header, in the body. The scope
// reaches the DOM, the cell types accept the attributes of their own element,
// and the stylesheet draws a `th` in `tbody` as the header of its row.
await it('TableHeaderCell in a body row is the header of the row', async () => {
  const view = await mount(
    h(Table, { caption: 'Roles' },
      h(TableHead, null, h(TableRow, null,
        h(TableHeaderCell, { scope: 'col' }, 'Role'),
        h(TableHeaderCell, { scope: 'col' }, 'Rename'))),
      h(TableBody, null,
        h(TableRow, null,
          h(TableHeaderCell, { scope: 'row' }, 'Editors'),
          h(TableCell, null, 'Yes')),
        h(TableRow, null, h(TableCell, { colSpan: 2 }, 'No other roles')),
        h(TableRow, null, h(TableHeaderCell, null, 'Viewers'), h(TableCell, null, 'No'))),
    ),
  );
  const [col] = view.container.querySelectorAll('thead th');
  const [rowHeader, bareHeader] = view.container.querySelectorAll('tbody th');
  assert.equal(col.getAttribute('scope'), 'col');
  assert.equal(rowHeader.getAttribute('scope'), 'row', 'scope was not passed to the th');
  assert.equal(view.container.querySelector('tbody td[colspan]')?.getAttribute('colspan'), '2');
  // Nothing is defaulted: a cell does not know where it stands.
  assert.ok(!bareHeader.hasAttribute('scope'), 'a scope was invented for a header cell that was given none');
  await view.unmount();

  // The type is held by the compiler, against the built declarations.
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const tsc = spawnSync(
    process.execPath,
    [
      'node_modules/typescript/bin/tsc', '--noEmit', '--strict', '--skipLibCheck', '--jsx', 'react-jsx',
      '--module', 'esnext', '--moduleResolution', 'bundler', '--target', 'es2022', '--lib', 'es2022,dom',
      'scripts/fixtures/table-types.tsx',
    ],
    { cwd: root, encoding: 'utf8' },
  );
  assert.equal(tsc.status, 0, `scripts/fixtures/table-types.tsx does not compile:\n${tsc.stdout}${tsc.stderr}`);

  // jsdom applies no stylesheet, so the rules are read. A `th` in `tbody` takes
  // each rule a body cell takes, and the weight and ink of a row header.
  const { readFileSync } = await import('node:fs');
  const css = unscaleCss(readFileSync(new URL('../dist/styles/table.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const block = (selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1];
  };
  const cells = block('.tbl-wrap tbody :is(td, th)');
  assert.ok(cells, 'table.css does not give a th in tbody the padding of a body cell');
  assert.match(unscaleCss(cells), /padding:\s*9px 14px/);
  assert.match(cells, /overflow-wrap:\s*anywhere/);
  for (const selector of [
    '.tbl-wrap tbody tr :is(td, th):first-child',
    '.tbl-wrap tbody tr :is(td, th):last-child',
    '.tbl-wrap tbody tr:last-child :is(td, th)',
    '.tbl-wrap tbody tr:hover :is(td, th)',
  ]) {
    assert.ok(block(selector), `table.css does not carry ${selector}`);
  }
  const header = block('.tbl-wrap tbody th');
  assert.ok(header, 'table.css has no rule for a row header');
  assert.match(header, /font-weight:\s*var\(--fw-semi\)/);
  assert.match(header, /color:\s*var\(--fg-1\)/);
  assert.match(header, /text-align:\s*start/, 'a user agent centres a th');
  assert.ok(!/position:|background:|letter-spacing:/.test(header), 'a row header took the column header’s treatment');
});

// --- Tabs -------------------------------------------------------------------
await it('Tabs', async () => {
  const view = await mount(
    h('div', null,
      h(Tabs, { label: 'Views' }, h(Tab, { label: 'One' }, 'a'), h(Tab, { label: 'Two' }, 'b')),
      h(Tabs, null, h(Tab, { label: 'One' }, 'a')),
    ),
  );
  const [named, unnamed] = view.container.querySelectorAll('[role="tablist"]');
  assert.equal(named.getAttribute('aria-label'), 'Views');
  assert.ok(!unnamed.hasAttribute('aria-label'), 'an unlabelled tab list invented a name');
  await view.unmount();
});

// --- SkipLink ---------------------------------------------------------------
await it('SkipLink', async () => {
  const view = await mount(h('div', null, h(SkipLink), h(SkipLink, { target: 'main' }, 'Skip to the results')));
  const [plain, custom] = view.container.querySelectorAll('a');
  assert.equal(plain.getAttribute('href'), '#main-content');
  assert.equal(plain.textContent, 'Skip to main content');
  assert.equal(plain.className, 'skip-link');
  assert.equal(custom.getAttribute('href'), '#main');
  assert.equal(custom.textContent, 'Skip to the results');
  await view.unmount();
});

// --- DocMeta ----------------------------------------------------------------
await it('DocMeta states both values, and says which one is missing', async () => {
  const view = await mount(
    h('div', null,
      h(DocMeta, { version: '1.2', updated: '2026-09-30' }),
      h(DocMeta, { version: '1.0' }),
      h(DocMeta, { updated: '30/09/2026' }),
    ),
  );
  const [full, noDate, badDate] = view.container.querySelectorAll('p');
  assert.equal(full.textContent, 'Version 1.2 · Last updated 2026-09-30');
  assert.equal(full.className, 'doc-meta');
  assert.equal(full.querySelector('time')?.getAttribute('dateTime'), '2026-09-30');
  assert.equal(noDate.textContent, 'Version 1.0 · Last updated unknown');
  assert.ok(noDate.classList.contains('doc-meta--incomplete'), 'a missing date rendered as complete');
  assert.ok(!noDate.querySelector('time'), 'a missing date still rendered a <time>');
  // Anything but YYYY-MM-DD is treated as missing, not echoed.
  assert.equal(badDate.textContent, 'Version unset · Last updated unknown');
  // The separator is decoration; the label stays in the text at every width.
  assert.equal(full.querySelector('[aria-hidden="true"]')?.textContent, ' · ');
  assert.equal(full.querySelector('.doc-meta-label')?.textContent, 'Last updated ');
  await view.unmount();
});

// --- The theme group's name -------------------------------------------------
await it('AppearanceMenu opens from a control of the application\'s own: no trigger, placed under it, focus back where it came from', async () => {
  const getRect = window.Element.prototype.getBoundingClientRect;
  const rect = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top });
  // The anchor is a wrapper round the control, and the control is what has focus: so the focus Escape returns is the
  // control the panel opened from, which the component remembers, and not the anchor, which cannot take it.
  let anchorAt = { left: 900, top: 8 };
  window.Element.prototype.getBoundingClientRect = function fake() {
    if (this.id === 'anchor-span') return rect(anchorAt.left, anchorAt.top, 60, 40);
    return rect(0, 0, 0, 0);
  };
  Object.defineProperty(window.HTMLElement.prototype, 'offsetWidth', { value: 240, configurable: true });
  Object.defineProperty(window.HTMLElement.prototype, 'offsetHeight', { value: 120, configurable: true });
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1000, configurable: true });
  Object.defineProperty(document.documentElement, 'clientHeight', { value: 800, configurable: true });
  const changes = [];
  const anchor = React.createRef();
  function App() {
    const [open, setOpen] = React.useState(false);
    return h('div', null,
      h('span', { id: 'anchor-span', ref: anchor },
        h('button', { id: 'account', 'aria-expanded': open, 'aria-controls': 'appearance', onClick: () => setOpen(true) }, 'Account')),
      h('button', { id: 'elsewhere' }, 'Elsewhere'),
      h(AppearanceMenu, { open, onOpenChange: (next) => { changes.push(next); setOpen(next); }, anchorRef: anchor, id: 'appearance' }));
  }
  const view = await mount(h(App));
  try {
    const $ = (id) => document.getElementById(id);
    // No trigger of its own, and a panel that names itself and the id the application's control points at.
    assert.ok(!view.container.querySelector('.appearance-trigger'), 'a controlled appearance menu drew a trigger');
    const panel = $('appearance');
    assert.equal(panel.getAttribute('role'), 'group');
    assert.equal(panel.getAttribute('aria-label'), 'Appearance');
    assert.ok(!panel.hasAttribute('aria-modal') && panel.getAttribute('role') !== 'dialog');
    assert.equal(view.container.querySelector('.appearance-menu').getAttribute('data-open'), 'false');
    // Opened by the application's control: shown, placed under it with its end edge on the control's, focus on the
    // checked theme, as the uncontrolled menu has it.
    $('account').focus();
    await act(async () => $('account').click());
    assert.equal(view.container.querySelector('.appearance-menu').getAttribute('data-open'), 'true');
    assert.equal(panel.style.left, `${960 - 240}px`, 'the panel does not end where the control ends');
    assert.equal(panel.style.top, `${48 + 6}px`, 'the panel is not under the control');
    assert.equal(panel.style.right, 'auto');
    assert.ok(view.container.querySelector('.appearance-menu').hasAttribute('data-anchored'), 'a controlled panel is not marked as having no trigger');
    // The page scrolls under it: it is placed again beside the anchor, as the tooltip is.
    anchorAt = { left: 800, top: 200 };
    await act(async () => window.dispatchEvent(new window.Event('scroll')));
    assert.equal(panel.style.left, `${860 - 240}px`, 'a scroll left the panel where it was');
    assert.equal(panel.style.top, `${240 + 6}px`);
    anchorAt = { left: 900, top: 8 };
    await act(async () => window.dispatchEvent(new window.Event('resize')));
    assert.equal(panel.style.left, `${960 - 240}px`, 'a resize left the panel where it was');
    assert.ok(panel.contains(document.activeElement), 'focus did not move into the panel');
    assert.equal(document.activeElement.getAttribute('aria-checked'), 'true', 'focus did not land on the theme in use');
    // Escape closes it, asks the application, and gives focus back to the control that opened it.
    await act(async () => { document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    assert.deepEqual(changes, [false]);
    same(document.activeElement, $('account'), 'Escape did not return focus to the control the panel opened from');
    // A press outside asks to close it, and takes no focus; a press inside does not.
    await act(async () => $('account').click());
    await act(async () => panel.dispatchEvent(new window.Event('pointerdown', { bubbles: true })));
    assert.equal(changes.at(-1), false, 'a press inside closed the panel');
    assert.equal(changes.length, 1);
    await act(async () => $('elsewhere').dispatchEvent(new window.Event('pointerdown', { bubbles: true })));
    assert.deepEqual(changes, [false, false]);
    assert.equal(view.container.querySelector('.appearance-menu').getAttribute('data-open'), 'false');
    // Tab out of the panel closes it.
    await act(async () => $('account').click());
    await act(async () => { document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true })); });
    await act(async () => $('elsewhere').focus());
    assert.equal(view.container.querySelector('.appearance-menu').getAttribute('data-open'), 'false', 'Tab out left the panel open');
    // Uncontrolled, as before: its own trigger, and no group role.
  } finally {
    window.Element.prototype.getBoundingClientRect = getRect;
    delete window.HTMLElement.prototype.offsetWidth;
    delete window.HTMLElement.prototype.offsetHeight;
    delete document.documentElement.clientWidth;
    delete document.documentElement.clientHeight;
    await view.unmount();
  }
  const own = await mount(h(AppearanceMenu));
  assert.ok(own.container.querySelector('.appearance-trigger'), 'the uncontrolled menu lost its trigger');
  assert.ok(!own.container.querySelector('.appearance-panel').hasAttribute('role'), 'the uncontrolled panel took a role');
  assert.ok(!own.container.querySelector('.appearance-menu').hasAttribute('data-anchored'));
  await own.unmount();
});

await it('AppearanceMenu: one Escape asks the application to close once, even when its answer moves focus out of the panel at once', async () => {
  const changes = [];
  const anchor = React.createRef();
  function App() {
    const [open, setOpen] = React.useState(false);
    return h('div', null,
      h('button', { id: 'anchor-d', ref: anchor, onClick: () => setOpen(true) }, 'Appearance'),
      h('button', { id: 'elsewhere-d' }, 'Elsewhere'),
      // The application hands focus on in the same call that closes the panel: focus lands on a control outside it,
      // and that landing must not ask again.
      h(AppearanceMenu, {
        open,
        onOpenChange: (next) => {
          changes.push(next);
          setOpen(next);
          if (!next) document.getElementById('elsewhere-d').focus();
        },
        anchorRef: anchor,
        id: 'pd',
      }));
  }
  const view = await mount(h(App));
  try {
    // Focus is on the control first, as a reader's is, so that it is the control the panel opened from (and not the body).
    document.getElementById('anchor-d').focus();
    await act(async () => document.getElementById('anchor-d').click());
    assert.ok(document.getElementById('pd').contains(document.activeElement), 'focus did not move into the panel');
    await act(async () => { document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    assert.deepEqual(changes, [false], 'one Escape asked the application to close more than once');
  } finally {
    await view.unmount();
  }
});

await it('AppearanceMenu: the application\'s own toggle closes what it opened, Escape falls back to the anchor, and a container\'s scroll places it again', async () => {
  const getRect = window.Element.prototype.getBoundingClientRect;
  const rect = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top });
  let anchorAt = { left: 900, top: 8 };
  window.Element.prototype.getBoundingClientRect = function fake() {
    if (this.id === 'anchor-btn') return rect(anchorAt.left, anchorAt.top, 60, 40);
    return rect(0, 0, 0, 0);
  };
  Object.defineProperty(window.HTMLElement.prototype, 'offsetWidth', { value: 240, configurable: true });
  Object.defineProperty(window.HTMLElement.prototype, 'offsetHeight', { value: 120, configurable: true });
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1000, configurable: true });
  Object.defineProperty(document.documentElement, 'clientHeight', { value: 800, configurable: true });
  const changes = [];
  const anchor = React.createRef();
  const api = {};
  function App() {
    const [open, setOpen] = React.useState(false);
    const [opener, setOpener] = React.useState(true);
    api.removeOpener = () => setOpener(false);
    return h('div', null,
      h('button', { id: 'anchor-btn', ref: anchor, 'aria-expanded': open, 'aria-controls': 'p2', onClick: () => setOpen((now) => !now) }, 'Appearance'),
      opener ? h('button', { id: 'opener-btn', onClick: () => setOpen(true) }, 'Open from here') : null,
      h('button', { id: 'elsewhere2' }, 'Elsewhere'),
      h(AppearanceMenu, { open, onOpenChange: (next) => { changes.push(next); setOpen(next); }, anchorRef: anchor, id: 'p2' }));
  }
  const view = await mount(h(App));
  try {
    const $ = (id) => document.getElementById(id);
    const state = () => view.container.querySelector('.appearance-menu').getAttribute('data-open');
    // The control the panel hangs from is a toggle (`aria-expanded`): pressed again it closes what it opened. A press on
    // it is not a press outside, and focus moving from the panel to it is not leaving; the toggle's own click closes the
    // panel, once, and does not open it again.
    $('anchor-btn').focus();
    await act(async () => $('anchor-btn').click());
    assert.equal(state(), 'true');
    assert.ok($('p2').contains(document.activeElement), 'focus did not move into the panel');
    await act(async () => $('anchor-btn').dispatchEvent(new window.Event('pointerdown', { bubbles: true })));
    assert.equal(state(), 'true', 'a press on the control that opened the panel closed it before its own click');
    await act(async () => $('anchor-btn').focus());
    assert.equal(state(), 'true', 'focus moving to the control that opened the panel closed it');
    await act(async () => $('anchor-btn').click());
    assert.equal(state(), 'false', 'the toggle did not close the panel it opened: the press closed it and the click opened it again');
    assert.ok(changes.filter(Boolean).length === 0 && changes.length <= 1, `the toggle asked for ${JSON.stringify(changes)}`);
    // Opened from another control, which is then gone: Escape puts focus back on the anchor, which is still there.
    changes.length = 0;
    $('opener-btn').focus();
    await act(async () => $('opener-btn').click());
    assert.equal(state(), 'true');
    // Opened from a control that is not the anchor, a press on either is a press inside: the anchor because the
    // application's toggle is there, the opener because it is where the reader left (neither alone covers the other).
    await act(async () => $('opener-btn').dispatchEvent(new window.Event('pointerdown', { bubbles: true })));
    assert.equal(state(), 'true', 'a press on the control the panel opened from closed it');
    await act(async () => $('anchor-btn').dispatchEvent(new window.Event('pointerdown', { bubbles: true })));
    assert.equal(state(), 'true', 'a press on the anchor closed a panel that was opened from another control');
    await act(async () => $('anchor-btn').focus());
    assert.equal(state(), 'true', 'focus moving to the anchor closed a panel that was opened from another control');
    assert.deepEqual(changes, [], 'a press inside asked for something');
    await act(async () => api.removeOpener());
    assert.ok(!$('opener-btn'), 'the case did not remove the opener');
    // Focus is back in the panel first: left on the anchor, the check below would pass with no fallback at all.
    await act(async () => $('p2').querySelector('button, input, [tabindex]').focus());
    assert.ok($('p2').contains(document.activeElement), 'the case did not put focus back in the panel');
    await act(async () => { document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    assert.equal(state(), 'false');
    same(document.activeElement, $('anchor-btn'), 'Escape did not fall back to the anchor where the control the panel opened from is gone');
    assert.deepEqual(changes, [false], 'one Escape asked for something other than one close');
    // A container scrolls, which does not bubble and is heard on the way down: the panel is placed again beside the anchor.
    await act(async () => $('anchor-btn').click());
    assert.equal(state(), 'true');
    anchorAt = { left: 700, top: 300 };
    await act(async () => $('elsewhere2').dispatchEvent(new window.Event('scroll')));
    assert.equal($('p2').style.left, `${760 - 240}px`, 'a container\'s scroll left the panel where it was');
    assert.equal($('p2').style.top, `${340 + 6}px`);
  } finally {
    window.Element.prototype.getBoundingClientRect = getRect;
    delete window.HTMLElement.prototype.offsetWidth;
    delete window.HTMLElement.prototype.offsetHeight;
    delete document.documentElement.clientWidth;
    delete document.documentElement.clientHeight;
    await view.unmount();
  }
});

// The control the reader opened the panel from counts as inside it only where a press can toggle it. Whatever else had
// focus (the body, as after a click on a button in WebKit; an editing surface, as after a shortcut) is the page.
await it('AppearanceMenu: only a button the panel opened from is inside it, focus landing outside closes it, and one press asks once', async () => {
  const changes = [];
  const anchor = React.createRef();
  const api = { ignore: false };
  function App() {
    const [open, setOpen] = React.useState(false);
    api.setOpen = setOpen;
    return h('div', null,
      h('button', { id: 'before3' }, 'Before'),
      h('span', { id: 'anchor3', ref: anchor }, h('button', { id: 'toggle3', onClick: () => setOpen((now) => !now) }, 'Appearance')),
      h(AppearanceMenu, { open, onOpenChange: (next) => { changes.push(next); if (!api.ignore) setOpen(next); }, anchorRef: anchor, id: 'p3' }),
      h('div', { id: 'editor3', tabIndex: 0 }, h('p', { id: 'line3' }, 'A line of the document')),
      h('button', { id: 'from-button' }, 'Button'),
      h('span', { id: 'from-role', role: 'button', tabIndex: 0 }, 'Role'),
      h('details', null, h('summary', { id: 'from-summary', tabIndex: 0 }, 'Summary')),
      h('button', { id: 'after3' }, 'After'));
  }
  const view = await mount(h(App));
  try {
    const $ = (id) => document.getElementById(id);
    const state = () => view.container.querySelector('.appearance-menu').getAttribute('data-open');
    const press = (id) => act(async () => $(id).dispatchEvent(new window.Event('pointerdown', { bubbles: true })));
    const land = (id) => act(async () => $(id).focus());
    const keys = (key) => act(async () => { document.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true })); });
    const openFrom = async (id) => {
      await act(async () => api.setOpen(false));
      if (id) await land(id);
      else await act(async () => document.activeElement?.blur?.());
      changes.length = 0;
      await act(async () => api.setOpen(true));
      assert.equal(state(), 'true');
      assert.ok($('p3').contains(document.activeElement), 'focus did not move into the panel');
    };

    // Opened from code with the body focused: a press on the page closes it, and asks once.
    await openFrom(null);
    await press('after3');
    await land('after3');
    assert.equal(state(), 'false', 'opened with the body focused, a press on the page left the panel open');
    assert.deepEqual(changes, [false]);

    // Opened with an editing surface focused: a press in it closes it, and Escape goes back to it.
    await openFrom('editor3');
    await press('line3');
    assert.equal(state(), 'false', 'a press in the editing surface the panel was opened from left it open');
    assert.deepEqual(changes, [false]);
    await openFrom('editor3');
    await keys('Escape');
    same(document.activeElement, $('editor3'), 'Escape did not return focus to the editing surface');
    assert.deepEqual(changes, [false], 'one Escape asked more than once where focus went back outside the panel');

    // The toggle, not focused by its click (WebKit): a press on it asks nothing, and its own click closes it, once. A
    // press elsewhere closes it.
    await act(async () => document.activeElement?.blur?.());
    changes.length = 0;
    await act(async () => $('toggle3').click());
    assert.equal(state(), 'true');
    await press('toggle3');
    await act(async () => $('toggle3').click());
    assert.equal(state(), 'false', 'the toggle did not close the panel');
    assert.deepEqual(changes, [], 'the panel asked for what the toggle does itself');
    await openFrom(null);
    await press('after3');
    assert.equal(state(), 'false');
    assert.deepEqual(changes, [false]);

    // Shift+Tab to the toggle keeps it open, and the next move away closes it.
    await openFrom('toggle3');
    await keys('Tab');
    await land('toggle3');
    assert.equal(state(), 'true', 'focus on the toggle closed the panel');
    await keys('Tab');
    await land('before3');
    assert.equal(state(), 'false', 'focus moved on from the toggle and the panel stayed open');
    assert.deepEqual(changes, [false]);

    // Escape where nothing had focus and the anchor takes none: focus on the control in the anchor.
    await openFrom(null);
    await keys('Escape');
    same(document.activeElement, $('toggle3'), 'Escape lost focus where the anchor cannot take it');

    // A button, a role="button" and a summary are controls a press toggles.
    for (const id of ['from-button', 'from-role', 'from-summary']) {
      await openFrom(id);
      await press(id);
      assert.equal(state(), 'true', `a press on the ${id} the panel was opened from closed it`);
    }

    // One request for one press, where the application has not closed yet: the focus the press moves is the same act.
    // The next act of the reader's asks again.
    await openFrom(null);
    api.ignore = true;
    await press('after3');
    await land('after3');
    assert.deepEqual(changes, [false], 'one press outside asked twice');
    await keys('Tab');
    await land('before3');
    assert.deepEqual(changes, [false, false], 'a later move by keyboard asked nothing');
    // And a press inside ends the press outside: focus landing outside after it asks.
    await press('after3');
    await press('p3');
    changes.length = 0;
    await land('after3');
    assert.deepEqual(changes, [false]);
    api.ignore = false;
  } finally {
    await view.unmount();
  }

  // A button that holds the panel is not the control that toggles it: counted as inside, everything in it would be.
  const holder = { changes: [] };
  function Held() {
    const [open, setOpen] = React.useState(false);
    holder.setOpen = setOpen;
    return h('div', { id: 'host4', role: 'button', tabIndex: 0 },
      h('button', { id: 'after4' }, 'After'),
      h(AppearanceMenu, { open, onOpenChange: (next) => { holder.changes.push(next); setOpen(next); } }));
  }
  const held = await mount(h(Held));
  try {
    await act(async () => document.getElementById('host4').focus());
    await act(async () => holder.setOpen(true));
    await act(async () => document.getElementById('after4').dispatchEvent(new window.Event('pointerdown', { bubbles: true })));
    assert.deepEqual(holder.changes, [false], 'an element that holds the panel was counted as the control that opened it');
  } finally {
    await held.unmount();
  }
});

// A short window: the panel is capped to its room, and stays capped as it is placed again.
await it('AppearanceMenu is measured without its last height cap, keeps its scroll, and its own scrolling does not place it', async () => {
  const getRect = window.Element.prototype.getBoundingClientRect;
  const rect = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top });
  let anchorAt = { left: 900, top: 8 };
  window.Element.prototype.getBoundingClientRect = function fake() {
    if (this.id === 'anchor5') return rect(anchorAt.left, anchorAt.top, 60, 40);
    return rect(0, 0, 0, 0);
  };
  // As a browser lays it out: as tall as its cap allows, and a box that is not capped does not scroll.
  const measured = [];
  Object.defineProperty(window.HTMLElement.prototype, 'offsetWidth', { value: 240, configurable: true });
  Object.defineProperty(window.HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get() {
      measured.push({ left: this.style.left, right: this.style.right, top: this.style.top, maxBlockSize: this.style.maxBlockSize });
      if (this.style.maxBlockSize) return Number.parseFloat(this.style.maxBlockSize);
      this.scrollTop = 0;
      return 300;
    },
  });
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1000, configurable: true });
  Object.defineProperty(document.documentElement, 'clientHeight', { value: 200, configurable: true });
  const anchor = React.createRef();
  const view = await mount(h('div', null,
    h('button', { id: 'anchor5', ref: anchor }, 'Appearance'),
    h(AppearanceMenu, { open: true, anchorRef: anchor, id: 'p5' })));
  try {
    const panel = document.getElementById('p5');
    Object.defineProperty(panel, 'scrollTop', { value: 0, writable: true, configurable: true });
    const cap = panel.style.maxBlockSize;
    assert.ok(Number.parseFloat(cap) > 0 && Number.parseFloat(cap) < 200, `the panel is not capped in a short window: ${cap}`);
    panel.scrollTop = 40;
    for (const turn of ['first', 'second', 'third']) {
      await act(async () => window.dispatchEvent(new window.Event('scroll')));
      assert.equal(panel.style.maxBlockSize, cap, `the ${turn} scroll took the cap away`);
      assert.equal(panel.scrollTop, 40, 'placing it again lost the reader\'s scroll');
    }
    await act(async () => window.dispatchEvent(new window.Event('resize')));
    assert.equal(panel.style.maxBlockSize, cap, 'a resize took the cap away');
    for (const styles of measured) assert.deepEqual(styles, { left: '', right: '', top: '', maxBlockSize: '' }, 'the panel was measured with the last placement still on it');
    assert.ok(measured.length > 4);
    anchorAt = { left: 600, top: 8 };
    const left = panel.style.left;
    await act(async () => panel.dispatchEvent(new window.Event('scroll')));
    assert.equal(panel.style.left, left, 'the panel\'s own scrolling placed it again');
  } finally {
    window.Element.prototype.getBoundingClientRect = getRect;
    delete window.HTMLElement.prototype.offsetWidth;
    delete window.HTMLElement.prototype.offsetHeight;
    delete document.documentElement.clientWidth;
    delete document.documentElement.clientHeight;
    await view.unmount();
  }
});

await it('AppearanceMenu: a press that was ignored stops counting once it is over, focus falls back to the anchor, and a menu opened beside the panel closes it', async () => {
  const changes = [];
  const anchor = React.createRef();
  const api = { ignore: false };
  function App() {
    const [open, setOpen] = React.useState(false);
    api.setOpen = setOpen;
    return h('div', null,
      h('button', { id: 'opener4' }, 'Opener'),
      h('span', { ref: anchor },
        h('button', { id: 'toggle4', 'aria-controls': 'p4', 'aria-expanded': open }, 'Appearance'),
        h(MenuButton, { id: 'account4', label: 'Account', items: [{ label: 'Sign out', onSelect() {} }] })),
      h(AppearanceMenu, { open, onOpenChange: (next) => { changes.push(next); if (!api.ignore) setOpen(next); }, anchorRef: anchor, id: 'p4' }),
      h('button', { id: 'out4' }, 'Out'),
      h('button', { id: 'later4' }, 'Later'));
  }
  const view = await mount(h(App));
  try {
    const $ = (id) => document.getElementById(id);
    const state = () => view.container.querySelector('.appearance-menu').getAttribute('data-open');
    const send = (id, type) => act(async () => $(id).dispatchEvent(new window.Event(type, { bubbles: true })));
    const land = (id) => act(async () => $(id).focus());
    const openFrom = async (id) => {
      await act(async () => api.setOpen(false));
      await land(id);
      changes.length = 0;
      await act(async () => api.setOpen(true));
      assert.equal(state(), 'true');
    };

    // The application ignores the close: the press and the focus it moves ask once, and a focus the application
    // moves later, from no key and no press, asks again.
    api.ignore = true;
    await openFrom('opener4');
    await send('out4', 'pointerdown');
    await land('out4');
    await send('out4', 'click');
    assert.deepEqual(changes, [false], 'one press asked twice');
    await land('later4');
    assert.deepEqual(changes, [false, false], 'after an ignored press, focus moving outside no longer asks');
    // The same where the press moved no focus.
    await openFrom('opener4');
    await send('out4', 'pointerdown');
    await send('out4', 'click');
    await land('later4');
    assert.deepEqual(changes, [false, false], 'a press that moved no focus left the flag standing');
    // And where the press ends in no click, as a drag does: the focus it moved was its one.
    await openFrom('opener4');
    await send('out4', 'pointerdown');
    await land('out4');
    await land('later4');
    assert.deepEqual(changes, [false, false], 'a press with no click took every later focus for its own');
    // A press that moved no focus and ends with no click: a mouse's release or a cancelled finger is its end, and the
    // focus the application moves afterwards is not its own. A finger's release is not: its focus comes after it.
    const end = (type, pointerType) => act(async () => {
      const event = new window.Event(type, { bubbles: true });
      Object.defineProperty(event, 'pointerType', { value: pointerType });
      $('out4').dispatchEvent(event);
    });
    for (const [type, pointerType] of [['pointerup', 'mouse'], ['pointercancel', 'touch']]) {
      await openFrom('opener4');
      await send('out4', 'pointerdown');
      await end(type, pointerType);
      await land('later4');
      assert.deepEqual(changes, [false, false], `after a ${pointerType}'s ${type}, the next focus was taken for the press's own`);
    }
    await openFrom('opener4');
    await send('out4', 'pointerdown');
    await end('pointerup', 'touch');
    await land('out4');
    assert.deepEqual(changes, [false], 'the focus a tap moves after its release asked a second time');
    api.ignore = false;

    // The element the panel was opened from can no longer take focus: Escape goes on to the anchor.
    await openFrom('opener4');
    $('opener4').disabled = true;
    await act(async () => { document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    same(document.activeElement, $('toggle4'), 'focus was left behind on a control that no longer takes it');
    $('opener4').disabled = false;

    // The application's own toggle says it is expanded because the panel is: that closes nothing.
    await openFrom('opener4');
    await act(async () => $('toggle4').setAttribute('aria-expanded', 'false'));
    await act(async () => $('toggle4').setAttribute('aria-expanded', 'true'));
    assert.equal(state(), 'true', 'the panel\'s own toggle closed it');
    // `aria-controls` is a list: a toggle that names the panel among others is still its toggle.
    $('toggle4').setAttribute('aria-controls', 'more p4');
    await act(async () => $('toggle4').setAttribute('aria-expanded', 'false'));
    await act(async () => $('toggle4').setAttribute('aria-expanded', 'true'));
    assert.equal(state(), 'true', 'a toggle that lists the panel among others closed it');
    $('toggle4').setAttribute('aria-controls', 'p4');
    // Another control that says it is closed has opened nothing.
    await act(async () => $('account4').setAttribute('aria-expanded', 'false'));
    assert.equal(state(), 'true', 'a control saying it is closed closed the panel');
    // Another control of the anchor opens something of its own: the panel gives way, and focus is that menu's.
    await send('account4', 'pointerdown');
    await act(async () => $('account4').click());
    assert.equal($('account4').getAttribute('aria-expanded'), 'true', 'the case did not open the menu');
    assert.equal(state(), 'false', 'the account menu opened over a panel that stayed open');
    assert.deepEqual(changes, [false]);
    assert.ok(document.activeElement?.getAttribute('role') === 'menuitem', 'closing the panel took focus from the menu');
  } finally {
    await view.unmount();
  }
});

await it('MenuButton places its open list again when the page or a container scrolls, and not at the list\'s own scroll', async () => {
  const getRect = window.Element.prototype.getBoundingClientRect;
  const rect = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top });
  let triggerTop = 100;
  let measured = 0;
  window.Element.prototype.getBoundingClientRect = function fake() {
    if (this.classList?.contains('ekd-menu-list')) {
      measured++;
      return rect(0, 0, 220, 200);
    }
    if (this.getAttribute?.('aria-haspopup') === 'menu' || this.classList?.contains('ekd-menu')) return rect(100, triggerTop, 100, 40);
    return rect(0, 0, 0, 0);
  };
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1000, configurable: true });
  Object.defineProperty(document.documentElement, 'clientHeight', { value: 800, configurable: true });
  const view = await mount(h('div', { id: 'scroller' }, h(MenuButton, { id: 'scrolled', label: 'Account', items: [{ label: 'Sign out', onSelect() {} }] })));
  try {
    const button = document.getElementById('scrolled');
    const list = view.container.querySelector('[role="menu"]');
    const scroll = (target) => act(async () => target.dispatchEvent(new window.Event('scroll')));
    await act(async () => button.click());
    assert.equal(list.dataset.placement, 'below');
    triggerTop = 700;
    await scroll(document.getElementById('scroller'));
    assert.equal(list.dataset.placement, 'above', 'a container\'s scroll left the list under a button now at the foot');
    triggerTop = 100;
    await scroll(window);
    assert.equal(list.dataset.placement, 'below', 'the page\'s scroll left the list where it was');
    const before = measured;
    await scroll(list);
    assert.equal(measured, before, 'the list\'s own scroll placed it again');
    // Closed, it listens no more.
    await act(async () => key(document.activeElement, { key: 'Escape' }));
    await scroll(window);
    assert.equal(measured, before, 'a closed menu is still being placed');
  } finally {
    window.Element.prototype.getBoundingClientRect = getRect;
    delete document.documentElement.clientWidth;
    delete document.documentElement.clientHeight;
    await view.unmount();
  }
});

await it('The appearance panel with no anchor is held to the height of the window', async () => {
  const { readFileSync } = await import('node:fs');
  for (const file of ['appearance-only.css', 'components.css']) {
    const { ruleFor, declared } = cssRules(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''));
    assert.equal(declared(ruleFor('.appearance-menu[data-anchored] .appearance-panel'), 'max-block-size'), 'calc(100dvh - 2 * var(--sp-2))', `${file}: a panel taller than the window cannot be scrolled to its end`);
  }
});

await it('The appearance panel stands at the end of the line, which is the left of a right-to-left page', async () => {
  // With `right`, the panel under its own button ran off the window there: from -188px to 52px at 240px wide.
  const { readFileSync } = await import('node:fs');
  for (const file of ['appearance-only.css', 'components.css']) {
    const { ruleFor, declared } = cssRules(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''));
    for (const [selector, end] of [['.appearance-panel', '0'], ['.appearance-menu[data-anchored] .appearance-panel', 'var(--sp-4)']]) {
      assert.equal(declared(ruleFor(selector), 'inset-inline-end'), end, `${file}: ${selector} is not placed from the end of the line`);
      assert.equal(declared(ruleFor(selector), 'right'), undefined, `${file}: ${selector} is placed from a physical side`);
    }
  }
});

await it('AppearanceMenu names the theme group by its visible label', async () => {
  const view = await mount(h('div', null, h(AppearanceMenu), h(ThemeSwitcher)));
  const groups = view.container.querySelectorAll('.theme-switcher[role="radiogroup"]');
  const inMenu = groups[0];
  const ref = inMenu.getAttribute('aria-labelledby');
  assert.ok(ref, 'the theme group inside the menu is not named by the label beside it');
  assert.equal(document.getElementById(ref)?.textContent, 'Theme');
  assert.ok(!inMenu.hasAttribute('aria-label'), 'the group carries two names');
  // Standalone, it still names itself.
  assert.equal(groups[1].getAttribute('aria-label'), 'Colour theme');
  await view.unmount();
});

// --- StickyTableHead --------------------------------------------------------
await it('StickyTableHead', async () => {
  let narrow = true;
  const listeners = new Set();
  window.matchMedia = () => ({
    get matches() { return narrow; },
    addEventListener: (_type, fn) => listeners.add(fn),
    removeEventListener: (_type, fn) => listeners.delete(fn),
  });

  const table = h(
    Table,
    { caption: 'Risks' },
    h(TableHead, null, h(TableRow, null, h(TableHeaderCell, { id: 'col-name' }, 'Name'))),
    h(TableBody, null, h(TableRow, null, h(TableCell, null, 'Value'))),
  );
  const view = await mount(h('div', null, h(StickyTableHead), table));
  const clones = () => document.querySelectorAll('.tbl-sticky-clone');

  // One mirror per table — the mirror carries .tbl-wrap too, and must not be
  // mirrored in turn when the observer sees it arrive.
  await act(async () => {});
  assert.equal(clones().length, 1, `expected one mirror, found ${clones().length}`);
  const clone = clones()[0];
  assert.equal(clone.getAttribute('aria-hidden'), 'true');
  assert.ok(clone.hasAttribute('inert'), 'the mirror can take focus');
  assert.equal(document.querySelectorAll('#col-name').length, 1, 'the mirror duplicated an id');
  assert.ok(clone.querySelector('thead th'), 'the mirror has no header');

  // A table added after mount is picked up.
  await view.rerender(h('div', null, h(StickyTableHead), table, table));
  await act(async () => {});
  assert.equal(clones().length, 2, 'a table added after mount was not mirrored');

  // Leaving the narrow range tears every mirror down.
  narrow = false;
  await act(async () => listeners.forEach((fn) => fn({ matches: false })));
  assert.equal(clones().length, 0, 'the mirrors outlived the narrow viewport');

  narrow = true;
  await act(async () => listeners.forEach((fn) => fn({ matches: true })));
  assert.equal(clones().length, 2);
  await view.unmount();
  assert.equal(clones().length, 0, 'unmounting left mirrors in the document');

  // A table drawn as blocks at this width has no header row to mirror.
  const stacked = await mount(
    h('div', null, h(StickyTableHead),
      h(Table, { stack: true, label: 'Team' },
        h(TableHead, null, h(TableRow, null, h(TableHeaderCell, null, 'Name'))),
        h(TableBody, null, h(TableRow, null, h(TableCell, null, 'Value'))))),
  );
  await act(async () => {});
  assert.equal(clones().length, 0, 'a stacked table was mirrored');
  await stacked.unmount();
});

// --- AccessGate --------------------------------------------------------------
// Elements are compared with assert.ok rather than assert.equal throughout the
// cases below: a failing equal inspects both sides for its message, and
// inspecting a jsdom element walks the whole window, which exhausts memory
// before it prints anything.
await it('AccessGate', async () => {
  const gate = (extra) =>
    h(AccessGate, { title: 'Enter the access code', lede: 'Restricted.', action: '/unlock', from: '/next', ...extra });

  // A wrong code: the field is invalid and described by the message on screen.
  let view = await mount(gate({ digits: 6, error: 'The access code is incorrect.' }));
  const $ = (sel) => view.container.querySelector(sel);
  assert.ok($('main'), 'the gate renders no main landmark');
  assert.ok(!$('[role="dialog"]') && !$('[aria-modal]'), 'the gate claims to be a dialog');
  let input = $('input[name="code"]');
  assert.equal(document.querySelector(`label[for="${input.id}"]`)?.textContent, 'Access code');
  assert.equal(input.getAttribute('inputmode'), 'numeric');
  assert.equal(input.getAttribute('autocomplete'), 'one-time-code');
  assert.equal(input.getAttribute('pattern'), '[0-9]{6}');
  assert.equal(input.getAttribute('maxlength'), '6');
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  let described = document.getElementById(input.getAttribute('aria-describedby'));
  assert.equal(described?.textContent, 'The access code is incorrect.');
  assert.equal(described?.getAttribute('role'), 'alert');
  assert.equal($('input[name="from"]')?.value, '/next');
  await view.unmount();

  // A rate limit: described by the notice, and the field is not judged. With
  // both passed, the code was never checked, so the error does not render.
  view = await mount(gate({ error: 'Incorrect.', notice: 'The limit has been reached. Try again in about a minute.' }));
  input = view.container.querySelector('input[name="code"]');
  described = document.getElementById(input.getAttribute('aria-describedby'));
  assert.equal(described?.textContent, 'The limit has been reached. Try again in about a minute.',
    'the rendered notice is not what the field names');
  assert.ok(!input.hasAttribute('aria-invalid'), 'a rate limit marked the code invalid');
  assert.equal(view.container.querySelectorAll('[role="alert"]').length, 1);
  assert.equal(input.getAttribute('pattern'), '[0-9]{4}', 'the default is not four digits');
  await view.unmount();

  // Nothing to say: nothing named.
  view = await mount(gate({ idPrefix: 'research' }));
  input = view.container.querySelector('input[name="code"]');
  assert.equal(input.id, 'research-code');
  assert.ok(!input.hasAttribute('aria-describedby') && !input.hasAttribute('aria-invalid'));
  await view.unmount();
});

// --- GateSubmitButton ---------------------------------------------------------
await it('GateSubmitButton', async () => {
  const view = await mount(h(GateSubmitButton, { pending: true }));
  const button = view.container.querySelector('button');
  // Focusable while in flight: `disabled` would drop focus to <body>.
  assert.ok(!button.disabled, 'the pending button is disabled, which drops focus');
  assert.equal(button.getAttribute('aria-disabled'), 'true');
  assert.equal(button.getAttribute('aria-busy'), 'true');
  assert.equal(button.textContent, 'Checking the code…');
  button.focus();
  const click = new window.MouseEvent('click', { bubbles: true, cancelable: true });
  await act(async () => button.dispatchEvent(click));
  assert.ok(click.defaultPrevented, 'a second press was not refused');
  assert.ok(document.activeElement === button, 'focus left the button');

  await view.rerender(h(GateSubmitButton, { pending: false }, 'Continue'));
  assert.ok(!button.hasAttribute('aria-disabled'));
  assert.equal(button.textContent, 'Continue');
  const again = new window.MouseEvent('click', { bubbles: true, cancelable: true });
  await act(async () => button.dispatchEvent(again));
  assert.ok(!again.defaultPrevented, 'a press at rest was refused');
  await view.unmount();
});

// --- NavDrawer ------------------------------------------------------------------
await it('NavDrawer', async () => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  const page = (key) =>
    h('div', null,
      h('a', { href: '/behind', id: 'behind' }, 'Behind'),
      h(NavDrawer, { label: 'Site navigation', closeKey: key },
        h('nav', null, h('a', { href: '/one', id: 'one' }, 'One'))),
    );
  const view = await mount(page('/a'));
  const trigger = view.container.querySelector('.mobile-nav-trigger');
  const drawer = view.container.querySelector('[role="dialog"]');
  const $ = (id) => document.getElementById(id);

  assert.equal(trigger.getAttribute('aria-label'), 'Open navigation menu');
  assert.equal(trigger.getAttribute('aria-controls'), drawer.id);
  assert.equal(drawer.getAttribute('aria-label'), 'Site navigation');
  assert.ok(drawer.hasAttribute('inert'), 'the closed drawer is reachable');

  trigger.focus();
  await act(async () => trigger.click());
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  assert.ok(!drawer.hasAttribute('inert'), 'the open drawer is inert');
  assert.ok(drawer.contains(document.activeElement), 'focus did not move into the drawer');
  assert.ok($('behind').hasAttribute('inert'), 'the page behind the drawer stayed live');
  assert.ok(!view.container.querySelector('.mobile-nav-backdrop').hasAttribute('inert'), 'the backdrop was inerted');

  await act(async () => {
    key(document.activeElement, { key: 'Escape' });
  });
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  assert.ok(drawer.hasAttribute('inert'));
  assert.ok(!$('behind').hasAttribute('inert'), 'closing left the page inert');
  assert.ok(document.activeElement === trigger, 'focus did not return to the trigger');

  // A change of route closes it; the first render is not a change.
  await act(async () => trigger.click());
  await view.rerender(page('/b'));
  assert.equal(trigger.getAttribute('aria-expanded'), 'false', 'a new closeKey left the drawer open');
  await view.unmount();

  // Controlled: the drawer asks, and the owner decides.
  const asked = [];
  const controlled = await mount(
    h(NavDrawer, { label: 'Menu', open: true, onOpenChange: (v) => asked.push(v) }, h('a', { href: '/x' }, 'X')),
  );
  const closeButton = controlled.container.querySelector('.mobile-nav-close');
  assert.equal(closeButton.getAttribute('aria-label'), 'Close navigation menu');
  await act(async () => closeButton.click());
  assert.deepEqual(asked, [false]);
  assert.equal(controlled.container.querySelector('.mobile-nav-trigger').getAttribute('aria-expanded'), 'true',
    'a controlled drawer closed itself');
  await controlled.unmount();
});

// --- OnThisPage -----------------------------------------------------------------
await it('OnThisPage', async () => {
  const observed = [];
  let report = null;
  globalThis.IntersectionObserver = class {
    constructor(callback) { report = callback; }
    observe(el) { observed.push(el); }
    disconnect() {}
  };
  // The rail reads the page 30ms after it is asked to.
  const clock = fakeClock(30);
  const wait = () => clock.tick(30);

  const article = document.createElement('article');
  article.className = 'content-inner';
  article.innerHTML = `
    <h2 id="scope">Scope</h2>
    <h3>Terms</h3>
    <h2>Risks <span class="badge badge-warn">Draft</span></h2>
    <h2>Terms</h2>
    <h2 id="terms-1">Taken</h2>`;
  document.body.appendChild(article);

  const view = await mount(h(OnThisPage, { root: '.content-inner', rescanKey: 1 }));
  await wait();
  const nav = view.container.querySelector('nav');
  assert.ok(nav, 'the rail is not a nav');
  assert.equal(document.getElementById(nav.getAttribute('aria-labelledby'))?.textContent, 'On this page');

  const links = [...nav.querySelectorAll('a')];
  const hrefs = links.map((a) => a.getAttribute('href'));
  // A real id is read; made-up ones are de-duplicated against the document,
  // including an id a later heading already carries.
  assert.equal(hrefs[0], '#scope');
  assert.equal(new Set(hrefs).size, hrefs.length, `two entries share an id: ${hrefs.join(' ')}`);
  for (const href of hrefs) assert.equal(document.querySelectorAll(href).length, 1, `${href} is not one element`);
  assert.equal(nav.querySelectorAll('li.otp-l3').length, 1, 'the h3 is not a second-level entry');

  // The badge keeps its classes and leaves the name to the heading's text.
  const risks = links[2];
  assert.ok(risks.querySelector('.badge.badge-warn[aria-hidden="true"]'), 'the badge was flattened');
  assert.equal(risks.getAttribute('aria-label'), 'Risks Draft');

  assert.ok(!nav.querySelector('[aria-current]'));
  assert.equal(observed.length, links.length);
  await act(async () => report([{ isIntersecting: true, target: observed[2], boundingClientRect: { top: 10 } }]));
  assert.equal(risks.getAttribute('aria-current'), 'location', 'the heading being read is not marked');
  assert.equal(nav.querySelectorAll('[aria-current]').length, 1);

  // A new route: the rail reads the new page.
  article.innerHTML = '<h2 id="only">Only</h2>';
  await view.rerender(h(OnThisPage, { root: '.content-inner', rescanKey: 2 }));
  await wait();
  assert.deepEqual([...view.container.querySelectorAll('nav a')].map((a) => a.getAttribute('href')), ['#only']);

  article.innerHTML = '';
  await view.rerender(h(OnThisPage, { root: '.content-inner', rescanKey: 3 }));
  await wait();
  assert.ok(!view.container.querySelector('nav'), 'an empty rail rendered');
  await view.unmount();
  clock.restore();
  article.remove();
  delete globalThis.IntersectionObserver;
});

// --- The arrow on a link ----------------------------------------------------------
await it('The arrow is drawn on a link in reading text, and on no navigation link, listed title, contents entry or link in an editable surface', async () => {
  const { readFileSync } = await import('node:fs');
  const css = unscaleCss(readFileSync(new URL('../dist/styles/reset-only.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  // The rule that makes the box: the one with `content: ""`, whichever selector it has.
  const rule = [...css.matchAll(/([^{}]+)::after\s*\{([^}]*)\}/g)].find((m) => /content:\s*"";/.test(m[2]));
  assert.ok(rule, 'reset.css has no rule that draws the arrow');
  const selector = rule[1].trim();
  assert.ok(!/^a:where\(:not\(\[class\]\)\)$/.test(selector), 'the arrow is back on every unclassed link');

  const host = document.createElement('div');
  host.innerHTML = [
    '<header><nav><a id="nav" href="/guide">Guide</a></nav></header>',
    '<a id="bare-nav" href="/guide">Guide</a>',
    '<ul><li><a id="list" href="/doc/1">A document title</a></li></ul>',
    '<div class="ekd-toc"><ol><li><a id="toc" href="#one">One</a></li></ol></div>',
    '<div class="ekd-toc"><p><a id="toc-p" href="#one">One</a></p></div>',
    '<div contenteditable="true"><p><a id="editable" href="https://example.com">text</a></p><p contenteditable="false"><a id="island" href="/x">x</a></p></div>',
    '<p contenteditable="true"><a id="editable-p" href="/x">x</a></p>',
    '<table><tbody><tr><td><a id="cell" href="/x">x</a></td></tr></tbody></table>',
    '<h2><a id="heading" href="/x">x</a></h2>',
    '<p>Some copy with <a id="copy" href="/x">a link</a>, <a id="copy-out" href="https://example.com">another</a> and <a id="classed" class="x" href="/x">a classed one</a>.</p>',
    '<blockquote><p><a id="quote" href="/x">q</a></p></blockquote>',
    '<div><p>Ordinary copy <a id="page-copy" href="#top">here</a>.</p></div>',
  ].join('');
  document.body.append(host);
  const arrow = (id) => host.querySelector(`#${id}`).matches(selector);
  try {
    for (const id of ['copy', 'copy-out', 'quote', 'page-copy']) assert.ok(arrow(id), `the link ${id} in reading text has no arrow`);
    for (const id of ['nav', 'bare-nav', 'list', 'toc', 'toc-p', 'editable', 'island', 'editable-p', 'cell', 'heading', 'classed']) {
      assert.ok(!arrow(id), `the link ${id} outside reading text has an arrow`);
    }
  } finally {
    host.remove();
  }
});

// --- InPageLinkDirection ----------------------------------------------------------
await it('InPageLinkDirection', async () => {
  // The links are read 30ms after they are asked about.
  const clock = fakeClock(30);
  const wait = () => clock.tick(30);
  const article = document.createElement('article');
  article.innerHTML = `
    <h2 id="before">Before</h2>
    <section id="here">
      <p><a id="l-up" href="#before">a</a> <a id="l-self" href="#here">b</a>
         <a id="l-down" href="#after">c</a> <a id="l-top" href="#">d</a>
         <a id="l-missing" href="#nowhere" data-link-direction="up">e</a>
         <a id="l-encoded" href="#%C3%A9t%C3%A9">f</a></p>
    </section>
    <h2 id="after">After</h2>
    <h2 id="été">Été</h2>`;
  document.body.appendChild(article);

  const view = await mount(h(InPageLinkDirection, { rescanKey: 1 }));
  await wait();
  const dir = (id) => document.getElementById(id).getAttribute('data-link-direction');
  assert.equal(dir('l-up'), 'up', 'a target above the link is not up');
  assert.equal(dir('l-self'), 'up', 'a section linking to its own top is not up');
  assert.equal(dir('l-down'), 'down', 'a target below the link is not down');
  assert.equal(dir('l-top'), 'up', 'an empty fragment is not the top of the page');
  assert.equal(dir('l-missing'), null, 'a missing target kept a stale direction');
  assert.equal(dir('l-encoded'), 'down', 'a percent-encoded fragment was not decoded');

  // A new route: the links are read again.
  article.innerHTML = '<h2 id="x">X</h2><p><a id="l-again" href="#x">x</a></p>';
  await view.rerender(h(InPageLinkDirection, { rescanKey: 2 }));
  await wait();
  assert.equal(dir('l-again'), 'up');
  assert.equal(view.container.childNodes.length, 0, 'it rendered something');
  await view.unmount();
  clock.restore();
  article.remove();
});

// --- OpeningSequence ------------------------------------------------------------
await it('OpeningSequence', async () => {
  let reduce = true;
  window.matchMedia = (q) => ({ matches: q.includes('reduced-motion') && reduce, addEventListener() {}, removeEventListener() {} });
  window.sessionStorage.clear();
  // A short sequence, read back through the computed animation as the
  // component reads the stylesheet's.
  const style = document.createElement('style');
  style.textContent = '.opening-sequence.is-playing { animation-delay: 100ms; animation-duration: 100ms; }';
  document.head.appendChild(style);
  // The case's own clock: the end is timed only once the font wait is over, so on the wall's a late first timer put
  // the second one past the case's wait.
  const clock = fakeClock();
  const tree = () => h('div', null, h(OpeningSequence), h('a', { href: '/page', id: 'page' }, 'Page'));

  // Reduced motion: nothing is painted, nothing is covered, nothing is remembered.
  let view = await mount(tree());
  assert.ok(!view.container.querySelector('.opening-sequence'), 'the sequence rendered under reduced motion');
  assert.ok(!document.getElementById('page').hasAttribute('inert'));
  assert.equal(window.sessionStorage.getItem('ekd:intro-shown'), null);
  await view.unmount();

  reduce = false;
  view = await mount(tree());
  const overlay = view.container.querySelector('.opening-sequence');
  assert.equal(overlay?.getAttribute('aria-hidden'), 'true');
  assert.ok(overlay.classList.contains('is-covering'));
  assert.ok(document.getElementById('page').hasAttribute('inert'), 'the covered page is reachable');
  // The mark fades in rather than being traced, so it is the ordinary filled
  // glyph: one path, decorative, with no stroke length set on it.
  assert.equal(overlay.querySelectorAll('.opening-sequence-mark path').length, 1);
  assert.equal(overlay.querySelector('.opening-sequence-mark')?.getAttribute('aria-hidden'), 'true');
  assert.equal(overlay.querySelector('path')?.getAttribute('pathLength'), null);
  assert.equal(window.sessionStorage.getItem('ekd:intro-shown'), '1');
  // The font wait is capped at 400ms, and the sequence then runs 200ms.
  await clock.tick(600);
  assert.ok(!view.container.querySelector('.opening-sequence'), 'the overlay outlived its sequence');
  assert.ok(!document.getElementById('page').hasAttribute('inert'), 'the page stayed inert');
  await view.unmount();

  // Once per session.
  view = await mount(tree());
  assert.ok(!view.container.querySelector('.opening-sequence'), 'the sequence played twice in a session');
  await view.unmount();

  // Released once: the unmount does not release what another surface — an
  // open drawer — has inerted since the sequence ended.
  window.sessionStorage.clear();
  const outside = document.createElement('p');
  document.body.appendChild(outside);
  view = await mount(tree());
  assert.ok(outside.hasAttribute('inert'), 'the page outside the layout is reachable');
  await clock.tick(600);
  assert.ok(!outside.hasAttribute('inert'));
  outside.setAttribute('inert', '');
  await view.unmount();
  assert.ok(outside.hasAttribute('inert'), 'unmounting released an inert it no longer owned');
  outside.remove();
  style.remove();
  clock.restore();
});

// --- Button ---------------------------------------------------------------------
await it('Button', async () => {
  let pressed = 0;
  const view = await mount(h(Button, { onClick: () => pressed++ }, 'Cancel'));
  const button = view.container.querySelector('button');
  // Not the platform's default: a button dropped into a form must not submit it.
  assert.equal(button.getAttribute('type'), 'button');
  assert.equal(button.className, 'ekd-button');
  assert.equal(button.getAttribute('data-variant'), 'secondary');
  assert.ok(!button.hasAttribute('aria-live'), 'a button with no pending label is a live region');
  await act(async () => button.click());
  assert.equal(pressed, 1);

  await view.rerender(
    h(Button, { variant: 'primary', type: 'submit', pending: true, pendingLabel: 'Signing in…', onClick: () => pressed++ }, 'Sign in'),
  );
  assert.equal(button.getAttribute('data-variant'), 'primary');
  assert.equal(button.getAttribute('type'), 'submit');
  assert.ok(!button.disabled, 'the pending button is disabled, which drops focus');
  assert.equal(button.getAttribute('aria-disabled'), 'true');
  assert.equal(button.getAttribute('aria-busy'), 'true');
  assert.equal(button.getAttribute('aria-live'), 'polite');
  // Both labels are in the button, one cell on top of the other, so its width does not change; the one not shown is
  // marked `data-hidden`, which the stylesheet makes `visibility: hidden` and so out of the accessibility tree.
  const shown = () => [...button.querySelectorAll('.ekd-button-label:not([data-hidden])')].map((node) => node.textContent);
  const hidden = () => [...button.querySelectorAll('.ekd-button-label[data-hidden]')].map((node) => node.textContent);
  assert.deepEqual(shown(), ['Signing in…'], 'the pending label is not the one shown while in flight');
  assert.deepEqual(hidden(), ['Sign in'], 'the label at rest is not held, hidden, while in flight');
  // The label not shown is out of the accessibility tree by attribute as well as by the stylesheet, so the name is the
  // label shown whether or not the stylesheet is loaded.
  assert.equal(button.querySelector('.ekd-button-label[data-hidden]').getAttribute('aria-hidden'), 'true', 'the unseen label is read');
  assert.ok(!button.querySelector('.ekd-button-label:not([data-hidden])').hasAttribute('aria-hidden'), 'the shown label is hidden from a screen reader');
  assert.equal(button.querySelectorAll('.ekd-button-labels').length, 1, 'the two labels do not share one cell');
  const click = new window.MouseEvent('click', { bubbles: true, cancelable: true });
  await act(async () => button.dispatchEvent(click));
  assert.ok(click.defaultPrevented, 'a press in flight was not refused');
  assert.equal(pressed, 1, 'a press in flight reached the handler');
  // Back at rest the two swap, and the button keeps its own width by keeping both in the DOM.
  await view.rerender(h(Button, { variant: 'primary', type: 'submit', pending: false, pendingLabel: 'Signing in…' }, 'Sign in'));
  assert.deepEqual(shown(), ['Sign in']);
  assert.deepEqual(hidden(), ['Signing in…']);
  assert.ok(!button.hasAttribute('aria-busy') && !button.hasAttribute('aria-disabled'));

  // With an icon, the icon stands in both labels, so the pair stays whole whichever shows; a quiet button whose icon
  // and pending label stand as one pair takes the same padding on both sides, as the prototype's does.
  await view.rerender(h(Button, { variant: 'quiet', icon: icons.SearchIcon, pending: true, pendingLabel: 'Searching…' }, 'Search'));
  assert.equal(button.querySelectorAll('.ekd-button-label > svg').length, 2, 'the icon is not in both labels');
  assert.ok(!button.hasAttribute('data-leading-icon'), 'a quiet icon-and-pending pair takes the leading-icon nudge');
  await view.rerender(h(Button, { variant: 'secondary', icon: icons.SearchIcon, pending: true, pendingLabel: 'Searching…' }, 'Search'));
  assert.ok(button.hasAttribute('data-leading-icon'));

  // In flight with no label of its own: the label stays.
  await view.rerender(h(Button, { pending: true }, 'Save'));
  assert.equal(button.textContent, 'Save');
  assert.equal(button.querySelectorAll('.ekd-button-labels').length, 0, 'a button with no pending label stacks two');
  await view.unmount();
});

await it('Button: size, the icon at its size, and the filled danger variant', async () => {
  const view = await mount(h(Button, { size: 'small', icon: icons.SearchIcon, variant: 'quiet', edge: 'start' }, 'Find'));
  const button = view.container.querySelector('button');
  assert.equal(button.getAttribute('data-size'), 'small');
  assert.equal(button.getAttribute('data-leading-icon'), '');
  assert.equal(button.querySelector('svg').getAttribute('width'), '14', 'the small button\'s icon is not 14px');
  await view.rerender(h(Button, { icon: icons.SearchIcon }, 'Find'));
  assert.ok(!button.hasAttribute('data-size'), 'the medium button writes a size');
  assert.equal(button.querySelector('svg').getAttribute('width'), '16', 'the medium button\'s icon is not 16px');
  await view.rerender(h(Button, { icon: icons.SearchIcon, label: 'Find', size: 'small' }));
  // The tooltip wraps an icon-only button, so the button is a new element.
  const only = view.container.querySelector('button');
  assert.equal(only.getAttribute('data-icon-only'), '');
  assert.ok(!only.hasAttribute('data-leading-icon'), 'an icon-only button takes the nudge of a leading icon');
  assert.equal(only.querySelector('svg').getAttribute('width'), '14');
  await view.rerender(h(Button, { variant: 'destructive-filled' }, 'Delete account'));
  assert.equal(view.container.querySelector('button').getAttribute('data-variant'), 'destructive-filled');
  await view.unmount();
  const link = await mount(h(ButtonLink, { href: '/x', size: 'small', variant: 'destructive-filled', icon: icons.SearchIcon }, 'Go'));
  const a = link.container.querySelector('a');
  assert.equal(a.getAttribute('data-size'), 'small');
  assert.equal(a.getAttribute('data-variant'), 'destructive-filled');
  assert.equal(a.querySelector('svg').getAttribute('width'), '14');
  await link.unmount();
});

await it('ButtonLink', async () => {
  const view = await mount(h(ButtonLink, { href: '/apply', target: '_blank', rel: 'noreferrer', className: 'x' }, 'Apply'));
  const a = view.container.querySelector('a');
  assert.equal(a.getAttribute('href'), '/apply');
  assert.equal(a.getAttribute('target'), '_blank');
  assert.equal(a.getAttribute('rel'), 'noreferrer');
  assert.equal(a.className, 'ekd-button x');
  assert.equal(a.getAttribute('data-variant'), 'secondary');
  await view.rerender(h(ButtonLink, { href: '/a', variant: 'primary' }, 'Apply'));
  assert.equal(a.getAttribute('data-variant'), 'primary');
  assert.ok(!a.hasAttribute('aria-busy') && !a.hasAttribute('aria-disabled'));
  await view.unmount();
});

await it('the icon set exports its 97 names', () => {
  const names = Object.keys(icons).filter((name) => name.endsWith('Icon'));
  assert.equal(names.length, 97);
  assert.ok(names.includes('CircleDashedIcon'), 'the waiting mark is not exported');
  assert.ok(names.includes('BallpenIcon'), 'the glyph of the emphasis category is not exported');
  for (const name of [
    'PilcrowIcon', 'Heading1Icon', 'Heading2Icon', 'Heading3Icon', 'ListIcon', 'ListNumbersIcon',
    'PhotoIcon', 'CopyIcon', 'UsersIcon', 'TrashIcon', 'BellIcon', 'SettingsIcon',
    'RowInsertTopIcon', 'RowInsertBottomIcon', 'ColumnInsertLeftIcon', 'ColumnInsertRightIcon',
    'RowRemoveIcon', 'ColumnRemoveIcon', 'TableCellsMergeIcon', 'TableCellsSplitIcon', 'PanelTopIcon',
    'BorderAllIcon', 'BorderOuterIcon', 'BorderNoneIcon', 'RotateCcwIcon',
    'AlignLeftIcon', 'AlignCenterIcon', 'AlignRightIcon', 'AlignJustifyIcon',
    'IndentDecreaseIcon', 'IndentIncreaseIcon', 'TextWrapIcon', 'BanIcon',
    'PageBreakIcon', 'ListTreeIcon', 'CheckIcon', 'PanelRightCloseIcon',
    'PanelRightOpenIcon', 'CaseSensitiveIcon', 'RegexIcon', 'ReplaceIcon', 'ReplaceAllIcon',
    'WholeWordIcon', 'ChevronUpIcon',
    'SlidersHorizontalIcon', 'FilesIcon', 'LogOutIcon', 'EllipsisIcon', 'GripIcon', 'FilterIcon', 'SortIcon', 'BoardIcon', 'PageIcon', 'StarIcon',
    'LineSpacingIcon', 'LetterAIcon', 'FootnotesIcon',
  ]) {
    assert.equal(typeof icons[name], 'function', `${name} is not exported`);
  }
});

await it('Button and ButtonLink draw a leading icon, decorative, at 16px', async () => {
  const view = await mount(
    h('div', null, h(Button, { icon: SearchIcon }, 'Search'), h(ButtonLink, { href: '/x', icon: SearchIcon }, 'Open')),
  );
  for (const control of view.container.querySelectorAll('.ekd-button')) {
    const svg = control.firstElementChild;
    assert.equal(svg.tagName.toLowerCase(), 'svg');
    assert.equal(svg.getAttribute('width'), '16');
    assert.equal(svg.getAttribute('height'), '16');
    assert.equal(svg.getAttribute('aria-hidden'), 'true');
  }
  await view.unmount();
});

await it('an icon-only Button or ButtonLink is named, and its tooltip says the same', async () => {
  let pressed = 0;
  const view = await mount(
    h('div', null,
      h(Button, { icon: TrashIcon, label: 'Delete document', variant: 'destructive', onClick: () => pressed++ }),
      h(ButtonLink, { icon: TrashIcon, label: 'Open settings', href: '/settings' }),
    ),
  );
  const button = view.container.querySelector('button');
  const link = view.container.querySelector('a');
  for (const [control, name] of [[button, 'Delete document'], [link, 'Open settings']]) {
    const tip = control.closest('.ekd-tooltip').querySelector('[role="tooltip"]');
    assert.equal(control.getAttribute('aria-label'), name);
    assert.equal(tip.textContent, control.getAttribute('aria-label'), 'the tooltip and the name differ');
    // The tooltip is only the name, so it is a visual label and is not tied: tied it would be read twice.
    assert.ok(!control.hasAttribute('aria-describedby'), 'an icon-only control is described by its own name');
    assert.ok(control.hasAttribute('data-icon-only'));
    assert.equal(control.textContent, '', 'an icon-only control carries text');
    assert.equal(control.querySelector('svg').getAttribute('aria-hidden'), 'true');
  }
  assert.equal(button.getAttribute('type'), 'button');
  assert.equal(view.container.querySelectorAll('button').length, 1, 'the tooltip added a second control');
  await act(async () => button.click());
  assert.equal(pressed, 1);
  // With children there is no icon-only form, no tooltip and no `aria-label`.
  await view.rerender(h(Button, { icon: TrashIcon }, 'Delete document'));
  const labelled = view.container.querySelector('button');
  assert.ok(!labelled.hasAttribute('data-icon-only') && !labelled.hasAttribute('aria-label'));
  assert.ok(!view.container.querySelector('.ekd-tooltip'));
  await view.unmount();
});

// A tooltip that is only the trigger's name is a visual label and is not tied; one with more than the name stays tied
// (`v4-accessibility-corrections` (a), item 10, read as: what the tooltip adds is spoken, and a repeat adds nothing).
await it('A tooltip whose text is its trigger\'s name sets no aria-describedby, and one with more than the name stays tied', async () => {
  const view = await mount(
    h('div', null,
      h(Tooltip, { id: 'same', content: 'Bold' }, h('button', { id: 'same-b', 'aria-label': 'Bold' }, 'B')),
      h(Tooltip, { id: 'toggle', content: 'Italic' }, h(ToggleButton, { id: 'toggle-b', label: 'Italic', pressed: false }, 'I')),
      h(Tooltip, { id: 'more', content: 'Bold, for emphasis' }, h('button', { id: 'more-b', 'aria-label': 'Bold' }, 'B')),
      h(Tooltip, { id: 'key', content: h(React.Fragment, null, 'Bold', h(Kbd, { shortcut: 'b' })) }, h('button', { id: 'key-b', 'aria-label': 'Bold' }, 'B')),
      h(Tooltip, { id: 'text', content: 'Why' }, 'Not recorded'),
      h(Tooltip, { id: 'own', content: 'Bold' }, h('button', { id: 'own-b', 'aria-label': 'Bold', 'aria-describedby': 'hint' }, 'B')),
      h('span', { id: 'hint' }, 'The application\'s own hint'),
      h(Tooltip, { id: 'unnamed', content: 'Bold' }, h('button', { id: 'unnamed-b' }, 'B')),
      h(Tooltip, { id: 'labelled', content: 'Bold' }, h('button', { id: 'labelled-b', 'aria-label': 'Bold', 'aria-labelledby': 'hint' }, 'B')),
    ),
  );
  const $ = (id) => document.getElementById(id);
  // `aria-labelledby` wins over `aria-label`: the name is the other element's, and "Bold" is then news.
  assert.equal($('labelled-b').getAttribute('aria-describedby'), 'labelled', 'a trigger named by another element lost its tooltip');
  // The name and the text are one: a label, not a description.
  assert.ok(!$('same-b').hasAttribute('aria-describedby'), 'a tooltip that is only the name is read twice');
  assert.ok(!$('toggle-b').hasAttribute('aria-describedby'), 'a toggle\'s name is read twice by its tooltip');
  assert.equal($('same').getAttribute('role'), 'tooltip', 'a tooltip that is not tied lost its role');
  // More than the name: tied, whatever the more is.
  assert.equal($('more-b').getAttribute('aria-describedby'), 'more', 'a tooltip with an explanation is not tied');
  assert.equal($('key-b').getAttribute('aria-describedby'), 'key', 'a tooltip with a key hint written in it is not tied');
  assert.equal($('text').closest('.ekd-tooltip').querySelector('.ekd-tooltip-trigger').getAttribute('aria-describedby'), 'text', 'a text trigger\'s tooltip is not tied');
  assert.equal($('unnamed-b').getAttribute('aria-describedby'), 'unnamed', 'a trigger with no name of its own was left without its tooltip');
  // The application's own description is kept, and the tip is not added where it is only the name.
  assert.equal($('own-b').getAttribute('aria-describedby'), 'hint');
  await view.unmount();
});

// --- The fields -------------------------------------------------------------------
await it('TextField and OneTimeCodeField', async () => {
  const view = await mount(
    h('div', null,
      h(TextField, { id: 'email', name: 'email', type: 'email', label: 'Email address', autoComplete: 'username',
        required: true, hint: 'The address of the account.', error: 'Enter an email address.' }),
      h(TextField, { name: 'name', label: 'Name', disabled: true }),
      h(OneTimeCodeField, { id: 'code', name: 'code', label: 'Code' }),
      h(OneTimeCodeField, { name: 'short', label: 'Short code', digits: 4 }),
    ),
  );
  const [email, plain, code, short] = view.container.querySelectorAll('input');
  assert.equal(document.querySelector('label[for="email"]')?.textContent, 'Email address');
  assert.equal(email.getAttribute('type'), 'email');
  assert.equal(email.getAttribute('autocomplete'), 'username');
  assert.ok(email.required);
  assert.equal(email.getAttribute('aria-invalid'), 'true');
  // Hint first, then the message, and each id is an element on the page.
  const described = email.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id)?.textContent);
  assert.deepEqual(described, ['The address of the account.', 'Enter an email address.']);
  assert.ok(!view.container.querySelector('[role="alert"]'), 'a field message is an alert, beside the form fault');
  assert.ok(!email.hasAttribute('placeholder'));

  // Nothing to say: nothing named. And an id of its own, which its label uses.
  assert.ok(!plain.hasAttribute('aria-describedby') && !plain.hasAttribute('aria-invalid'));
  assert.ok(plain.id && document.querySelector(`label[for="${plain.id}"]`)?.textContent === 'Name');
  assert.ok(plain.disabled);

  assert.equal(view.container.querySelectorAll('input').length, 4, 'a code field is more than one input');
  assert.equal(code.getAttribute('inputmode'), 'numeric');
  assert.equal(code.getAttribute('autocomplete'), 'one-time-code');
  // No length limit, which would cut the last digit off a code pasted in two
  // groups. The pattern is tried the way the platform tries it: anchored, and
  // compiled with the `v` flag, under which an unescaped hyphen in a class is
  // a syntax error and the attribute is silently ignored.
  assert.ok(!code.hasAttribute('maxlength'), 'a pasted "123 456" is truncated');
  const accepts = (input, value) => new RegExp(`^(?:${input.getAttribute('pattern')})$`, 'v').test(value);
  for (const value of ['123456', '123 456', '123-456', '1 2 3 4 5 6']) {
    assert.ok(accepts(code, value), `the code pattern refuses "${value}"`);
  }
  for (const value of ['12345', '1234567', '123  456', '12345a', ' 123456', '123456 ']) {
    assert.ok(!accepts(code, value), `the code pattern accepts "${value}"`);
  }
  assert.ok(accepts(short, '12 34') && !accepts(short, '123456'), 'digits did not set the length');
  await view.unmount();
});

await it('the fields hand their element to a ref', async () => {
  const refs = { text: React.createRef(), code: React.createRef(), area: React.createRef(), box: React.createRef() };
  let password = null;
  const view = await mount(
    h('form', null,
      h(TextField, { ref: refs.text, name: 'a', label: 'A' }),
      h(OneTimeCodeField, { ref: refs.code, name: 'b', label: 'B' }),
      h(TextArea, { ref: refs.area, name: 'c', label: 'C' }),
      h(Checkbox, { ref: refs.box, name: 'd', label: 'D' }),
      // A callback ref, the other form a ref takes. The field keeps a ref of
      // its own to this input, and must not keep it instead of this one.
      h(PasswordField, { ref: (el) => { password = el; }, name: 'e', label: 'E', toggleLabel: 'Show password',
        autoComplete: 'new-password' }),
    ),
  );
  const named = (name) => view.container.querySelector(`[name="${name}"]`);
  assert.ok(refs.text.current === named('a'), 'TextField dropped its ref');
  assert.ok(refs.code.current === named('b'), 'OneTimeCodeField dropped its ref');
  assert.ok(refs.area.current === named('c'), 'TextArea dropped its ref');
  assert.ok(refs.box.current === named('d'), 'Checkbox dropped its ref');
  assert.ok(password === named('e'), 'PasswordField dropped its ref');
  // And still has its own: submitting hides the password again.
  await act(async () => view.container.querySelector('button').click());
  assert.equal(password.getAttribute('type'), 'text');
  await act(async () => {
    view.container.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  });
  assert.equal(password.getAttribute('type'), 'password', 'the field lost its own ref to the consumer’s');
  await view.unmount();
  assert.ok(password === null && refs.text.current === null, 'a ref was not released on unmount');
});

await it('a read-only field keeps its value, its focus and its place in the form', async () => {
  const view = await mount(
    h('form', null,
      h(TextField, { id: 'ro-email', name: 'email', type: 'email', label: 'Email address', value: 'reader@example.org',
        readOnly: true, hint: 'It cannot be changed here.' }),
      h(PasswordField, { name: 'secret', label: 'Password', toggleLabel: 'Show password', autoComplete: 'current-password',
        defaultValue: 'x', readOnly: true }),
      h(TextArea, { name: 'note', label: 'Note', defaultValue: 'y', readOnly: true }),
      h(TextField, { name: 'both', label: 'Both', defaultValue: 'z', readOnly: true, disabled: true }),
    ),
  );
  const email = document.getElementById('ro-email');
  // The native attribute, which is what the stylesheet reads and what a screen
  // reader states. Not `disabled`, and not `aria-disabled` standing in for it.
  assert.ok(email.readOnly && email.hasAttribute('readonly'), 'readOnly did not reach the input');
  assert.ok(!email.disabled && !email.hasAttribute('aria-disabled'), 'a read-only field was disabled');
  assert.ok(!email.hasAttribute('aria-readonly'), 'aria-readonly restates the native attribute');
  assert.ok(!email.hasAttribute('tabindex'), 'a read-only field was taken out of the Tab order');
  assert.ok(email.classList.contains('ekd-field-input'));
  assert.equal(document.getElementById(email.getAttribute('aria-describedby'))?.textContent, 'It cannot be changed here.');
  email.focus();
  assert.ok(document.activeElement === email, 'a read-only field did not take focus');
  // Submitted with the form, which a disabled field is not.
  const sent = new window.FormData(view.container.querySelector('form'));
  assert.equal(sent.get('email'), 'reader@example.org');
  assert.ok(!sent.has('both'), 'a disabled field was submitted');
  // The same class and the same attribute on the other fields, so one rule draws all of them.
  for (const name of ['secret', 'note']) {
    const field = view.container.querySelector(`[name="${name}"]`);
    assert.ok(field.readOnly && field.classList.contains('ekd-field-input'), `${name} lost readOnly or its class`);
  }
  await view.unmount();
});

// The state is drawn by one rule, and the rule is read here because jsdom
// applies no stylesheet: the attribute and not `:read-only`, which a disabled
// field also matches; no ground of its own; and a boundary with a shape.
await it('the read-only rule is the attribute, without the inset ground, with a dashed boundary', async () => {
  const { readFileSync } = await import('node:fs');
  const css = unscaleCss(readFileSync(new URL('../dist/styles/form.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = /\.ekd-field-input\[readonly\]:not\(:disabled\)\s*\{([^}]*)\}/.exec(css);
  assert.ok(rule, 'form.css has no read-only rule');
  assert.match(rule[1], /background:\s*transparent/);
  assert.match(rule[1], /border-style:\s*dashed/);
  assert.ok(!/(^|[;\s])color:|border-color:|opacity:/.test(rule[1]), 'the read-only rule changes an ink or fades the field');
  assert.ok(!/:read-only/.test(css), ':read-only also matches a disabled field');
});

await it('PasswordField shows and hides what is typed', async () => {
  const view = await mount(
    h('form', null,
      h(PasswordField, { id: 'password', name: 'password', label: 'Password', toggleLabel: 'Show password',
        autoComplete: 'current-password' })),
  );
  const input = view.container.querySelector('input');
  const toggle = view.container.querySelector('button');
  assert.equal(input.getAttribute('type'), 'password');
  assert.equal(input.getAttribute('autocomplete'), 'current-password');
  // A real button that cannot submit the form, named, with its state.
  assert.equal(toggle.getAttribute('type'), 'button');
  assert.equal(toggle.textContent, 'Show password');
  assert.equal(toggle.getAttribute('aria-pressed'), 'false');
  assert.equal(toggle.getAttribute('aria-controls'), 'password');

  await act(async () => toggle.click());
  assert.equal(input.getAttribute('type'), 'text', 'the toggle did not show the password');
  assert.equal(toggle.getAttribute('aria-pressed'), 'true');
  assert.equal(toggle.textContent, 'Show password', 'the name changed with the state');
  assert.ok(document.getElementById('password') === input, 'the field was replaced, and lost what was typed');

  // Submitting hides it again.
  await act(async () => {
    view.container.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  });
  assert.equal(input.getAttribute('type'), 'password', 'the password went to the form as plain text');
  assert.equal(toggle.getAttribute('aria-pressed'), 'false');
  await view.unmount();
});

await it('TextArea counts against a maximum, and announces after typing stops', async () => {
  const remaining = (n) => (n >= 0 ? `${n} characters remaining` : `${-n} characters over the limit`);
  const clock = fakeClock();
  const view = await mount(
    h(TextArea, { id: 'message', name: 'message', label: 'Message', maximum: 10, remainingLabel: remaining }),
  );
  const area = view.container.querySelector('textarea');
  const shown = view.container.querySelector('.ekd-field-count');
  const live = document.getElementById('message-count');
  const type = (text) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(area, text);
      area.dispatchEvent(new window.Event('input', { bubbles: true }));
    });

  assert.equal(shown.textContent, '10 characters remaining');
  assert.equal(shown.getAttribute('aria-hidden'), 'true');
  assert.equal(live.getAttribute('aria-live'), 'polite');
  assert.ok(area.getAttribute('aria-describedby').split(' ').includes('message-count'));
  // maxlength truncates a paste in silence.
  assert.ok(!area.hasAttribute('maxlength'));

  await type('abcd');
  assert.equal(shown.textContent, '6 characters remaining');
  assert.equal(live.textContent, '10 characters remaining', 'the count was announced on the keystroke');
  await clock.tick(1000);
  assert.equal(live.textContent, '6 characters remaining', 'the count was never announced');
  clock.restore();

  await type('abcdefghijkl');
  assert.equal(shown.textContent, '2 characters over the limit');
  assert.ok(shown.hasAttribute('data-over'));
  assert.equal(area.getAttribute('aria-invalid'), 'true', 'a message over the maximum is not marked');
  await view.unmount();

  // Without a maximum there is no count and no live region.
  const plain = await mount(h(TextArea, { name: 'note', label: 'Note' }));
  assert.ok(!plain.container.querySelector('[aria-live]') && !plain.container.querySelector('.ekd-field-count'));
  await plain.unmount();
});

await it('TextArea measures with `count` where the server counts otherwise', async () => {
  const remaining = (n) => (n >= 0 ? `${n} characters remaining` : `${-n} characters over the limit`);
  const points = (text) => [...text.trim()].length;
  const emoji = '\u{1F600}';
  // Uncontrolled, with a default.
  const view = await mount(
    h(TextArea, { name: 'message', label: 'Message', maximum: 3, count: points, remainingLabel: remaining, defaultValue: ` ${emoji} ` }),
  );
  const area = view.container.querySelector('textarea');
  const shown = () => view.container.querySelector('.ekd-field-count');
  assert.equal(shown().textContent, '2 characters remaining', 'the default was not measured by `count`');
  const type = (text) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(area, text);
      area.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
  // Three emoji are six UTF-16 units and three code points: at the maximum, not over it.
  await type(emoji.repeat(3));
  assert.equal(shown().textContent, '0 characters remaining');
  assert.ok(!shown().hasAttribute('data-over') && area.getAttribute('aria-invalid') !== 'true', 'units were counted');
  await type(emoji.repeat(4));
  assert.equal(shown().textContent, '1 characters over the limit');
  assert.equal(area.getAttribute('aria-invalid'), 'true');
  await view.unmount();
  // Controlled.
  const controlled = await mount(
    h(TextArea, { name: 'm', label: 'M', maximum: 3, count: points, remainingLabel: remaining, value: emoji.repeat(3), onChange() {} }),
  );
  assert.equal(controlled.container.querySelector('.ekd-field-count').textContent, '0 characters remaining');
  await controlled.unmount();
});

await it('RadioGroup and Checkbox', async () => {
  const options = [
    { value: 'problem', label: 'Problem' },
    { value: 'idea', label: 'Idea' },
    { value: 'other', label: 'Other' },
  ];
  const chosen = [];
  const view = await mount(
    h('div', null,
      h(RadioGroup, { id: 'kind', name: 'kind', legend: 'Kind of feedback', options, required: true,
        error: 'Choose a kind.', onChange: (v) => chosen.push(v) }),
      h(RadioGroup, { name: 'other', legend: 'Other', options, defaultValue: 'idea' }),
      h(Checkbox, { id: 'rename', name: 'rename', label: 'Editors can rename the document', error: 'Not available.' }),
    ),
  );
  const [group, preset] = view.container.querySelectorAll('fieldset');
  assert.equal(group.querySelector('legend')?.textContent, 'Kind of feedback');
  const radios = [...group.querySelectorAll('input[type="radio"]')];
  assert.equal(radios.length, 3);
  assert.ok(radios.every((r) => !r.checked), 'an answer was chosen for the reader');
  assert.ok(radios.every((r) => r.name === 'kind' && r.required));
  // The group's id is on a control that can take focus, for the form fault's link.
  assert.ok(document.getElementById('kind') === radios[0]);
  assert.equal(new Set(radios.map((r) => r.id)).size, 3);
  assert.ok(radios.every((r) => r.closest('label')?.textContent), 'a radio has no label');
  assert.equal(document.getElementById(group.getAttribute('aria-describedby'))?.textContent, 'Choose a kind.');
  assert.ok(group.hasAttribute('data-invalid'));
  await act(async () => radios[1].click());
  assert.deepEqual(chosen, ['idea']);
  assert.ok(radios[1].checked);

  assert.deepEqual([...preset.querySelectorAll('input')].map((r) => r.checked), [false, true, false]);
  assert.ok(!preset.hasAttribute('aria-describedby') && !preset.hasAttribute('data-invalid'));

  const box = document.getElementById('rename');
  assert.equal(box.getAttribute('type'), 'checkbox');
  assert.equal(box.closest('label')?.textContent, 'Editors can rename the document');
  assert.equal(box.getAttribute('aria-invalid'), 'true');
  assert.equal(document.getElementById(box.getAttribute('aria-describedby'))?.textContent, 'Not available.');
  await view.unmount();
});

// A box in a row of a table is named by what the row's header says, and the
// words beside it would repeat that. The label stays, for a screen reader, and
// is the containing block of its own hidden words.
await it('Checkbox labelHidden keeps the label for a screen reader, inside the control', async () => {
  const ref = React.createRef();
  const view = await mount(
    h('div', null,
      h(Checkbox, { id: 'shown', name: 'a', label: 'Shown' }),
      h(Checkbox, { ref, id: 'quiet', name: 'b', label: 'Editors can rename', labelHidden: true, hint: 'Hint.' }),
    ),
  );
  const shown = document.getElementById('shown');
  const quiet = document.getElementById('quiet');
  assert.ok(ref.current === quiet, 'a Checkbox with a hidden label dropped its ref');

  // Still named by its label, which is still the element the box sits in.
  assert.equal(quiet.labels.length, 1);
  assert.equal(quiet.labels[0].textContent, 'Editors can rename');
  assert.equal(quiet.closest('label'), quiet.labels[0]);
  assert.equal(document.getElementById(quiet.getAttribute('aria-describedby'))?.textContent, 'Hint.');

  // The words are .sr-only, and their label is the one that is positioned
  // (`ekd-choice--bare`), so they cannot lie outside an overflow container.
  const words = quiet.labels[0].querySelector('.ekd-choice-label');
  assert.ok(words.classList.contains('sr-only'), 'the label is drawn');
  assert.ok(quiet.labels[0].classList.contains('ekd-choice--bare'), 'the hidden words have no positioned label');

  // And the default is unchanged: a visible label, no modifier.
  assert.ok(!shown.labels[0].classList.contains('ekd-choice--bare'));
  assert.ok(!shown.labels[0].querySelector('.sr-only'), 'a label was hidden that was not asked to be');
  await view.unmount();

  // jsdom lays out nothing, so the rule that holds the words in is read.
  const { readFileSync } = await import('node:fs');
  const css = unscaleCss(readFileSync(new URL('../dist/styles/form.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const bare = /\.ekd-choice--bare\s*\{([^}]*)\}/.exec(css)?.[1];
  assert.ok(bare, 'form.css has no rule for a checkbox with a hidden label');
  assert.match(bare, /position:\s*relative/, 'the hidden words are not contained by their label');
  assert.match(bare, /inline-size:\s*fit-content/, 'the whole line toggles the box');
  assert.match(bare, /min-inline-size:\s*var\(--sp-6\)/, 'the target is under 24px');
});

// --- FormFault ------------------------------------------------------------------
await it('FormFault takes focus, and its links move focus to the field', async () => {
  const page = (attempt) =>
    h('form', null,
      h(FormFault, { title: 'The form has one fault', focusKey: attempt,
        faults: [{ fieldId: 'fault-email', message: 'Enter an email address' }] }),
      h(TextField, { id: 'fault-email', name: 'email', label: 'Email address' }),
    );
  const view = await mount(page(1));
  const fault = view.container.querySelector('.ekd-fault');
  assert.equal(fault.getAttribute('role'), 'alert');
  assert.equal(fault.getAttribute('tabindex'), '-1');
  const heading = document.getElementById(fault.getAttribute('aria-labelledby'));
  assert.equal(heading?.textContent, 'The form has one fault');
  assert.equal(heading?.tagName, 'H2');
  assert.ok(document.activeElement === fault, 'focus did not move to the statement');

  const link = fault.querySelector('a');
  assert.equal(link.getAttribute('href'), '#fault-email');
  const click = new window.MouseEvent('click', { bubbles: true, cancelable: true });
  await act(async () => link.dispatchEvent(click));
  assert.ok(document.activeElement === document.getElementById('fault-email'), 'the link left focus behind');
  assert.ok(click.defaultPrevented);

  // A second failed attempt, sent from the field by Enter, is met from the statement again.
  const send = () => act(async () => view.container.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })));
  const field = document.getElementById('fault-email');
  await send();
  await view.rerender(page(2));
  assert.ok(document.activeElement === fault, 'a new focusKey did not return focus to the statement');

  // Not from a field the reader went on typing in after it was sent.
  field.focus();
  await send();
  await act(async () => field.dispatchEvent(new window.Event('input', { bubbles: true })));
  await view.rerender(page(3));
  assert.ok(document.activeElement === field, 'the statement took focus from a field being typed in');
  await view.unmount();

  // A fault that is about no one field: no list, and focus left alone on request.
  const general = await mount(h(FormFault, { title: 'The request failed', autoFocus: false, headingLevel: 3 }, h('p', null, 'Try again.')));
  assert.ok(!general.container.querySelector('ul'));
  assert.ok(general.container.querySelector('h3'));
  assert.ok(document.activeElement !== general.container.querySelector('.ekd-fault'));
  await general.unmount();
});

await it('FormFault outside a form: the role follows announce, and only an alert takes focus', async () => {
  const before = document.createElement('button');
  document.body.appendChild(before);
  const state = async (props) => {
    before.focus();
    const view = await mount(h(FormFault, { title: 'This invitation is not open', ...props }, h('p', null, 'Ask for a new one.')));
    const fault = view.container.querySelector('.ekd-fault');
    return { view, fault, focused: document.activeElement === fault };
  };

  // Inserted after an action, with nothing said about it: an alert, focused.
  const alert = await state({});
  assert.equal(alert.fault.getAttribute('role'), 'alert');
  assert.ok(alert.focused, 'an alert outside a form did not take focus');
  await alert.view.unmount();

  // Beside a button that keeps focus: still an alert, and focus is left alone.
  const beside = await state({ autoFocus: false });
  assert.equal(beside.fault.getAttribute('role'), 'alert');
  assert.ok(!beside.focused);
  await beside.view.unmount();

  // Polite: a status, named by its heading, and no move of focus.
  const status = await state({ announce: 'polite' });
  assert.equal(status.fault.getAttribute('role'), 'status');
  assert.equal(document.getElementById(status.fault.getAttribute('aria-labelledby'))?.textContent, 'This invitation is not open');
  assert.ok(!status.focused, 'a polite statement moved focus, which is an interruption');
  assert.ok(!status.fault.hasAttribute('aria-live'), 'aria-live restates the role');
  await status.view.unmount();

  // Part of the page as served: no live region, so no role, and so no name,
  // which a block without a role may not take. The heading is how it is found.
  const fixed = await state({ announce: 'off' });
  assert.ok(!fixed.fault.hasAttribute('role') && !fixed.fault.hasAttribute('aria-live'), 'a static statement is a live region');
  assert.ok(!fixed.fault.hasAttribute('aria-labelledby'), 'a block with no role was given a name');
  assert.equal(fixed.fault.querySelector('h2')?.textContent, 'This invitation is not open');
  assert.ok(!fixed.focused, 'a static statement took focus on load');
  assert.ok(!fixed.view.container.querySelector('ul'));
  await fixed.view.unmount();

  // Either default gives way to what was asked for.
  const sent = await state({ announce: 'off', autoFocus: true });
  assert.ok(sent.focused, 'autoFocus was ignored on a statement that is not announced');
  assert.equal(sent.fault.getAttribute('tabindex'), '-1');
  await sent.view.unmount();
  before.remove();
});

// --- PageHeading ----------------------------------------------------------------
// The Greek is written as escapes, as it is in the component: a Greek character
// in a source file is read by check:discipline as text that needs a face.
await it('PageHeading is an h1, and sets a Greek run in the sans by itself', async () => {
  const ALPHA = 'α';
  const WORDS = 'Κλειστό α';
  const TONOS = 'ά';
  const ref = React.createRef();
  const runs = (root) => [...root.querySelectorAll('.ekd-page-heading-greek')].map((span) => span.textContent);

  const view = await mount(h(PageHeading, { ref, id: 'title', tabIndex: -1, className: 'mine' }, 'Account settings'));
  const heading = view.container.querySelector('h1');
  assert.ok(heading && ref.current === heading, 'PageHeading dropped its ref');
  assert.equal(heading.className, 'ekd-page-heading mine');
  assert.equal(heading.id, 'title');
  assert.equal(heading.getAttribute('tabindex'), '-1');
  assert.equal(heading.childElementCount, 0, 'a heading with no Greek was given a span');
  heading.focus();
  assert.ok(document.activeElement === heading, 'the heading could not be sent focus');

  // One letter in a Latin title: one span, and the text is what was passed.
  await view.rerender(h(PageHeading, null, `Closed ${ALPHA}`));
  assert.deepEqual(runs(view.container), [ALPHA]);
  assert.equal(view.container.querySelector('h1').textContent, `Closed ${ALPHA}`);

  // Two Greek words are one run, with the space between them; Latin either
  // side stays out. A separate accent stays with its letter.
  await view.rerender(h(PageHeading, null, `The ${WORDS} notice, ${TONOS}.`));
  assert.deepEqual(runs(view.container), [WORDS, TONOS]);
  assert.equal(view.container.querySelector('h1').textContent, `The ${WORDS} notice, ${TONOS}.`);

  // Several children, and text inside an element the application passed:
  // the element is kept, with its attributes, and its text is read.
  await view.rerender(
    h(PageHeading, { level: 2 }, 'Closed ', ALPHA, ' ', h('span', { lang: 'el', id: 'marked' }, WORDS), 7),
  );
  const second = view.container.querySelector('h2');
  assert.ok(second && !view.container.querySelector('h1'), 'level did not change the element');
  assert.equal(second.className, 'ekd-page-heading', 'level changed the class, and so the size');
  assert.deepEqual(runs(second), [ALPHA, WORDS]);
  const marked = document.getElementById('marked');
  assert.equal(marked?.getAttribute('lang'), 'el');
  assert.ok(marked.querySelector('.ekd-page-heading-greek'), 'Greek inside a passed element was left in the serif');
  assert.equal(second.textContent, `Closed ${ALPHA} ${WORDS}7`);

  // A component's own markup is its own: it is rendered and not rewritten.
  const Own = () => h('em', null, ALPHA);
  await view.rerender(h(PageHeading, null, h(Own)));
  assert.equal(view.container.querySelector('h1 em')?.textContent, ALPHA);
  assert.deepEqual(runs(view.container), []);
  await view.unmount();

  // The class the span carries sets the sans, at the size that brings it to
  // the serif's height, and the heading sets the serif.
  const { readFileSync } = await import('node:fs');
  const css = unscaleCss(readFileSync(new URL('../dist/styles/page-heading.css', import.meta.url), 'utf8'));
  assert.match(css, /\.ekd-page-heading-greek\s*\{\s*font-family:\s*var\(--font-sans\);\s*font-size:\s*var\(--serif-fit\);?\s*\}/);
  assert.match(css, /\.ekd-page-heading\s*\{[^}]*font-family:\s*var\(--font-serif\)/);
});

// --- EditableTitle --------------------------------------------------------------
await it('EditableTitle saves on Enter and on blur when changed, reverts on Escape, and guards while pending', async () => {
  const saved = [];
  const onSave = (v) => saved.push(v);
  const type = async (el, text) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    await act(async () => {
      setter.call(el, text);
      el.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
  };
  const view = await mount(h(EditableTitle, { id: 't', label: 'Title', value: 'Notes', onSave }));
  const heading = view.container.querySelector('h1');
  const field = heading.querySelector('textarea');
  assert.ok(heading && field, 'the field is not inside the h1');
  assert.equal(view.container.querySelectorAll('h1').length, 1);
  assert.equal(field.getAttribute('aria-label'), 'Title');
  assert.equal(field.getAttribute('placeholder'), null, 'a placeholder of its own');
  assert.equal(view.container.textContent, 'Notes', 'words of its own');
  assert.equal(field.hasAttribute('disabled'), false);

  // Enter with no change saves nothing; blur with no change likewise.
  field.focus();
  await act(async () => { key(field, { key: 'Enter' }); });
  await act(async () => field.blur());
  assert.deepEqual(saved, []);

  // Enter saves the draft and does not break the line.
  field.focus();
  await type(field, 'Notes 2');
  const enter = key(field, { key: 'Enter' });
  assert.ok(enter.defaultPrevented);
  assert.deepEqual(saved, ['Notes 2']);
  // A pasted line break becomes a space.
  await type(field, 'a\nb');
  assert.equal(field.value, 'a b');

  // Leaving the field saves a change.
  await act(async () => field.blur());
  assert.deepEqual(saved, ['Notes 2', 'a b']);

  // Escape puts the old title back, and the blur after it saves nothing.
  field.focus();
  await type(field, 'Changed');
  let escape;
  await act(async () => { escape = key(field, { key: 'Escape' }); });
  assert.equal(field.value, 'Notes');
  // The draft took the key, so a dialog round the title does not close on it.
  assert.ok(escape.defaultPrevented, 'the Escape that reverts is left to the dialog');
  // With nothing to revert the key is not the title's.
  await act(async () => { escape = key(field, { key: 'Escape' }); });
  assert.equal(escape.defaultPrevented, false, 'an unchanged title takes Escape');
  await act(async () => field.blur());
  assert.equal(saved.length, 2);

  // A new `value` replaces the draft.
  await view.rerender(h(EditableTitle, { id: 't', label: 'Title', value: 'Other', onSave }));
  assert.equal(field.value, 'Other');

  // Pending: not disabled, busy, and every route to a save or an edit is shut.
  await view.rerender(h(EditableTitle, { id: 't', label: 'Title', value: 'Other', onSave, pending: true }));
  assert.equal(field.getAttribute('aria-busy'), 'true');
  assert.equal(field.getAttribute('aria-disabled'), 'true');
  assert.equal(field.hasAttribute('disabled'), false);
  field.focus();
  await type(field, 'Typed while busy');
  assert.equal(field.value, 'Other');
  key(field, { key: 'Enter' });
  await act(async () => field.blur());
  assert.equal(saved.length, 2, 'saved while pending');

  // Error: the message is linked, and the field is invalid.
  await view.rerender(h(EditableTitle, { id: 't', label: 'Title', value: 'Other', onSave, error: 'Too long' }));
  const message = document.getElementById('t-error');
  assert.equal(message?.textContent, 'Too long');
  assert.equal(field.getAttribute('aria-describedby'), 't-error');
  assert.equal(field.getAttribute('aria-invalid'), 'true');
  assert.equal(view.container.querySelector('h1').contains(message), false, 'the message is in the heading');

  // With no id given, the message is still tied to the field, by an id of the component's own.
  await view.rerender(h(EditableTitle, { label: 'Title', value: 'Other', onSave, error: 'Too long' }));
  const ownField = view.container.querySelector('textarea');
  const ownMessage = view.container.querySelector('.ekd-editable-title-error');
  assert.ok(ownField.id && ownMessage.id, 'the field and its message each have an id');
  assert.equal(ownField.getAttribute('aria-describedby'), ownMessage.id);
  assert.equal(ownMessage.textContent, 'Too long');

  await view.rerender(h(EditableTitle, { label: 'Title', value: 'Other', onSave, maxLength: 9 }));
  assert.equal(view.container.querySelector('textarea').getAttribute('maxlength'), '9');

  // Read-only is a PageHeading and nothing more.
  await view.rerender(h(EditableTitle, { id: 'r', className: 'mine', label: 'Title', value: 'Closed', onSave, readOnly: true }));
  const plain = view.container.querySelector('h1');
  assert.equal(plain.outerHTML, '<h1 id="r" class="ekd-page-heading mine">Closed</h1>');
  assert.equal(view.container.querySelector('textarea'), null);
  // Where the title is not the page's main one, `level` says which heading it is, edited or read.
  await view.rerender(h(EditableTitle, { id: 't', label: 'Title', value: 'Other', onSave, level: 2, className: 'mine' }));
  const lower = view.container.querySelector('h2.ekd-page-heading.ekd-editable-title.mine');
  assert.ok(lower?.querySelector('textarea'), 'level 2 does not draw an h2 round the field');
  assert.equal(view.container.querySelector('h1'), null);
  await view.rerender(h(EditableTitle, { id: 'r', label: 'Title', value: 'Closed', onSave, level: 3, readOnly: true }));
  assert.equal(view.container.innerHTML, '<h3 id="r" class="ekd-page-heading">Closed</h3>');
  await view.unmount();

  const { readFileSync } = await import('node:fs');
  const css = unscaleCss(readFileSync(new URL('../dist/styles/page-heading.css', import.meta.url), 'utf8'));
  assert.match(css, /\.ekd-editable-title-input:hover\s*\{\s*border-color:\s*var\(--rule-control\)/);
  assert.match(css, /prefers-reduced-motion[^{]*\{\s*\.ekd-editable-title-input\s*\{\s*transition:\s*none/);

  // The editable title takes exactly the heading's height: the field's border above and below is taken back by the
  // box's block margin, and the two numbers are held together here (jsdom lays nothing out, so the rule is what can be
  // asserted; the pixel heights were compared in a browser).
  const border = /\.ekd-editable-title-input\s*\{[^}]*border:\s*(\d+)px solid transparent/.exec(
    css.replace(
      /\.ekd-editable-title-box::after,\s*\.ekd-editable-title-view,\s*\.ekd-editable-title-input/,
      '.ekd-editable-title-input',
    ),
  );
  const boxRule = /\.ekd-editable-title-box\s*\{([^}]*)\}/.exec(css);
  const blockMargin = /margin-block:\s*-(\d+)px/.exec(boxRule?.[1] ?? '');
  assert.ok(border && blockMargin, 'the field has a px border and the box a negative block margin');
  assert.equal(blockMargin[1], border[1], 'the box takes back exactly the border the field has above and below');

  // The view, the mirror and the field share one box model, so the face can change without the height moving.
  assert.match(
    css,
    /\.ekd-editable-title-box::after,\s*\.ekd-editable-title-view,\s*\.ekd-editable-title-input\s*\{[^}]*padding:\s*0 var\(--sp-1\)[^}]*border:\s*1px solid transparent/,
  );
  // The face while editing: the field and its mirror, together, on the sans.
  assert.match(
    css,
    /\.ekd-editable-title-box\[data-greek\]:focus-within::after,\s*\.ekd-editable-title-box\[data-greek\] \.ekd-editable-title-input:focus\s*\{\s*font-family:\s*var\(--font-sans\)/,
  );
});

await it('EditableTitle sets a title with a Greek letter in the sans while edited, by the heading\'s own test, and as the heading at rest', async () => {
  const { containsGreek } = await import('../dist/src/components/PageHeading.js');
  const type = async (el, text) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    await act(async () => {
      setter.call(el, text);
      el.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
  };
  const onSave = () => {};
  const mark = (view) => view.container.querySelector('.ekd-editable-title-box');
  const hasView = (view) => view.container.querySelector('.ekd-editable-title-view') !== null;
  // The two tests never disagree: a title is marked for the sans exactly where the heading wraps a run in a span.
  const samples = ['Notes', 'Research notes for the term', 'Εκδοτικό', 'Εκδοτικό notes', 'notes σημειώσεις term', 'ἀρχή', '', '12 / 34', 'café'];
  for (const sample of samples) {
    const heading = await mount(h(PageHeading, null, sample));
    const field = await mount(h(EditableTitle, { label: 'Title', value: sample, onSave }));
    const headingSetsGreek = heading.container.querySelector('.ekd-page-heading-greek') !== null;
    assert.equal(containsGreek(sample), headingSetsGreek, `containsGreek and PageHeading disagree on ${JSON.stringify(sample)}`);
    assert.equal(mark(field).hasAttribute('data-greek'), headingSetsGreek, `the field and the heading disagree on ${JSON.stringify(sample)}`);
    assert.equal(hasView(field), headingSetsGreek);
    await heading.unmount();
    await field.unmount();
  }

  // Latin: nothing of this is on the field. Greek: the view carries the heading's own runs and is hidden from a reader.
  const latin = await mount(h(EditableTitle, { label: 'Title', value: 'Research notes', onSave }));
  assert.equal(mark(latin).hasAttribute('data-greek'), false);
  assert.equal(hasView(latin), false);
  await latin.unmount();
  const mixed = await mount(h(EditableTitle, { label: 'Title', value: 'Εκδοτικό notes', onSave }));
  const viewEl = mixed.container.querySelector('.ekd-editable-title-view');
  assert.equal(viewEl.getAttribute('aria-hidden'), 'true');
  assert.equal(viewEl.querySelectorAll('.ekd-page-heading-greek').length, 1);
  assert.equal(viewEl.querySelector('.ekd-page-heading-greek').textContent, 'Εκδοτικό');
  assert.equal(viewEl.textContent, 'Εκδοτικό notes');
  assert.equal(mixed.container.querySelectorAll('h1').length, 1);
  assert.equal(mixed.container.querySelector('textarea').getAttribute('aria-label'), 'Title', 'the view is not what names the field');
  await mixed.unmount();

  // Typed: a title gains and loses its Greek letter, and the mark and the view follow it.
  const typed = await mount(h(EditableTitle, { label: 'Title', value: 'Notes', onSave }));
  const field = typed.container.querySelector('textarea');
  field.focus();
  assert.equal(mark(typed).hasAttribute('data-greek'), false);
  await type(field, 'Notes α');
  assert.equal(mark(typed).hasAttribute('data-greek'), true, 'gained a Greek letter');
  assert.equal(hasView(typed), true);
  assert.equal(field.value, 'Notes α', 'the text is the field\'s, whatever the view shows');
  await type(field, 'Notes');
  assert.equal(mark(typed).hasAttribute('data-greek'), false, 'lost it again');
  assert.equal(hasView(typed), false);
  await typed.unmount();
});

await it('EditableTitle carries the title\'s language on the field, and on the heading when read-only; "" stays "", and none is none', async () => {
  const onSave = () => {};
  const lang = (view, selector) => view.container.querySelector(selector).getAttribute('lang');
  const has = (view, selector) => view.container.querySelector(selector).hasAttribute('lang');

  // The field is the element whose text is the title; the heading round it, the box and the mirror carry none.
  const greek = await mount(h(EditableTitle, { label: 'Title', value: 'Σημειώσεις', onSave, lang: 'el' }));
  assert.equal(lang(greek, 'textarea'), 'el');
  assert.equal(has(greek, 'h1'), false, 'the heading does not repeat it');
  assert.equal(has(greek, '.ekd-editable-title-box'), false);
  // Edited, the Greek title still has its mirror: aria-hidden, and with no language of its own to be read.
  assert.equal(greek.container.querySelector('.ekd-editable-title-view').hasAttribute('lang'), false);
  await greek.rerender(h(EditableTitle, { label: 'Title', value: 'Σημειώσεις', onSave, lang: 'en-GB' }));
  assert.equal(lang(greek, 'textarea'), 'en-GB', 'a new language replaces the old');
  await greek.unmount();

  // An empty string is the language unknown, and must not be dropped: it stops the page's English being read in.
  const unknown = await mount(h(EditableTitle, { label: 'Title', value: 'Notes', onSave, lang: '' }));
  assert.equal(lang(unknown, 'textarea'), '');
  assert.match(unknown.container.innerHTML, /<textarea[^>]* lang=""/);
  await unknown.unmount();

  // Left out: no attribute at all, as before.
  const none = await mount(h(EditableTitle, { label: 'Title', value: 'Notes', onSave }));
  assert.equal(has(none, 'textarea'), false);
  assert.doesNotMatch(none.container.innerHTML, /\blang=/);
  await none.unmount();

  // Read-only is a PageHeading, and the language goes on the heading, which is the element whose text the title is.
  const closed = await mount(h(EditableTitle, { id: 'r', label: 'Title', value: 'Σημειώσεις', onSave, readOnly: true, lang: 'el' }));
  assert.equal(closed.container.querySelector('textarea'), null);
  assert.equal(lang(closed, 'h1'), 'el');
  await closed.rerender(h(EditableTitle, { id: 'r', label: 'Title', value: 'Notes', onSave, readOnly: true, lang: '' }));
  assert.equal(lang(closed, 'h1'), '');
  await closed.rerender(h(EditableTitle, { id: 'r', label: 'Title', value: 'Notes', onSave, readOnly: true }));
  assert.equal(has(closed, 'h1'), false);
  await closed.unmount();
});

// --- Dialog ---------------------------------------------------------------------
// jsdom has no showModal() and no close(). The two below are the least that
// stands in for them, so what this case asserts is the component's own half:
// that it calls them when `open` changes, that Escape asks the application
// rather than closing, and that focus is put back. The platform's half — the
// top layer, the inert page, the Tab cycle — is the browser's and is not
// something a DOM without layout can show.
await it('Dialog opens, asks before it closes, and returns focus', async () => {
  const proto = window.HTMLDialogElement.prototype;
  proto.showModal = function showModal() {
    this.setAttribute('open', '');
    this.querySelector('button, input, textarea, select, a[href]')?.focus();
  };
  // The event is queued, as the platform queues it: it lands after whatever
  // called close() has finished, and after any effect that ran in between.
  // A stub that fires it inside close() hides exactly the fault this guards.
  proto.close = function close() {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    setTimeout(() => this.dispatchEvent(new window.Event('close')), 0);
  };
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

  let asked = 0;
  const page = (open, extra) =>
    h('div', null,
      h('button', { id: 'opener' }, 'Send feedback'),
      h(Dialog, { open, onClose: () => asked++, title: 'Send feedback', closeLabel: 'Close', ...extra },
        h('input', { id: 'dialog-field' })),
    );
  const view = await mount(page(false));
  const dialog = view.container.querySelector('dialog');
  const opener = document.getElementById('opener');
  assert.ok(!dialog.open);
  assert.ok(!dialog.hasAttribute('aria-modal') && !dialog.hasAttribute('role'), 'the native element restated its role');
  assert.equal(document.getElementById(dialog.getAttribute('aria-labelledby'))?.textContent, 'Send feedback');
  assert.equal(dialog.querySelector('.ekd-dialog-close')?.getAttribute('aria-label'), 'Close');

  opener.focus();
  await view.rerender(page(true));
  assert.ok(dialog.open, 'open did not call showModal()');
  assert.ok(dialog.contains(document.activeElement), 'focus did not move into the dialog');

  // Escape: the application is asked, and the dialog waits for its answer.
  const cancel = new window.Event('cancel', { cancelable: true });
  await act(async () => dialog.dispatchEvent(cancel));
  assert.ok(cancel.defaultPrevented, 'Escape closed the dialog without asking');
  assert.equal(asked, 1, 'Escape did not call onClose');
  assert.ok(dialog.open);

  await act(async () => dialog.querySelector('.ekd-dialog-close').click());
  assert.equal(asked, 2, 'the close button did not call onClose');

  // A cancel that bubbled up from inside — a file input's picker, a nested
  // dialog — is not this dialog's Escape.
  const inner = new window.Event('cancel', { bubbles: true, cancelable: true });
  await act(async () => document.getElementById('dialog-field').dispatchEvent(inner));
  assert.ok(!inner.defaultPrevented && asked === 2, 'a cancel from inside the dialog was taken for its own');

  await view.rerender(page(false));
  await settle();
  assert.ok(!dialog.open, 'closing did not call close()');
  assert.ok(document.activeElement === opener, 'focus did not return to the opener');
  assert.equal(asked, 2, 'closing from the application called onClose again');

  // The platform closing it on its own is reported. The application did not
  // answer, so `open` is still true, and the dialog is shown again: a dialog
  // that is closed while its owner says open could never be opened.
  await view.rerender(page(true));
  await act(async () => dialog.close());
  await settle();
  assert.equal(asked, 3, 'a close the application did not make went unreported');
  assert.ok(dialog.open, 'the dialog stayed closed while `open` was true');

  // Where the application says focus goes, it goes. The ref is a new object on
  // every render here, which must not close and reopen the dialog.
  await view.rerender(page(false));
  await settle();
  const target = document.getElementById('dialog-field');
  await view.rerender(page(true, { initialFocusRef: { current: target }, closeLabel: undefined }));
  assert.ok(document.activeElement === target, 'initialFocusRef was ignored');
  assert.ok(!dialog.querySelector('.ekd-dialog-close'), 'a close button with no name rendered');
  await view.rerender(page(true, { initialFocusRef: { current: target }, closeLabel: undefined }));
  await settle();
  assert.ok(dialog.open && asked === 3, 'a new ref object closed the dialog');
  await view.unmount();

  // Mounted already open, under StrictMode, which runs the effect, its
  // cleanup, and the effect again. The cleanup's close() queues an event that
  // arrives after the second run; it is the component's own and says nothing.
  let strict = 0;
  const mounted = await mount(
    h(React.StrictMode, null, h(Dialog, { open: true, onClose: () => strict++, title: 'Delete account' }, h('button', null, 'Cancel'))),
  );
  await settle();
  assert.equal(strict, 0, 'a dialog mounted open asked to be closed');
  assert.ok(mounted.container.querySelector('dialog').open, 'a dialog mounted open is closed');
  await mounted.unmount();
  delete proto.showModal;
  delete proto.close;
});

// Slice D7: the footer, the origin and the drawer. The element, its name, its focus and its Escape are the case above's;
// what is held here is what D7 adds, and that adding it took none of those away.
await it('Dialog takes a footer, an origin and a drawer, and keeps its name, its focus and its Escape', async () => {
  const proto = window.HTMLDialogElement.prototype;
  proto.showModal = function showModal() {
    this.setAttribute('open', '');
    (this.dataset.focus ? this.querySelector(this.dataset.focus) : this.querySelector('button, input, textarea, select, a[href]'))?.focus();
  };
  proto.close = function close() {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    setTimeout(() => this.dispatchEvent(new window.Event('close')), 0);
  };
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
  let asked = 0;
  const cancel = React.createRef();
  const page = (open, extra) =>
    h('div', null,
      h('button', { id: 'opener' }, 'Rename'),
      h(Dialog, {
        open, onClose: () => asked++, title: 'Rename document', initialFocusRef: cancel,
        footer: h(React.Fragment, null, h(Button, { ref: undefined, id: 'cancel' }, 'Cancel'), h(Button, { id: 'save', variant: 'primary', type: 'submit', form: 'rename' }, 'Save')),
        ...extra,
      }, h('form', { id: 'rename' }, h('input', { id: 'field' }))),
    );
  const view = await mount(page(false));
  const dialog = view.container.querySelector('dialog');
  const opener = document.getElementById('opener');
  // The footer is after the body, in the order written, in the dialog's own box; the dialog is named by its heading.
  const kids = [...dialog.children].map((c) => c.className);
  assert.deepEqual(kids, ['ekd-dialog-header', 'ekd-double-rule ekd-dialog-rule', 'ekd-dialog-body', 'ekd-dialog-footer'], 'the dialog is not a heading row, its double rule, a body and a footer, in that order');
  const rule = dialog.querySelector('.ekd-dialog-rule');
  assert.equal(rule.tagName, 'HR');
  assert.equal(rule.getAttribute('aria-hidden'), 'true', 'the double rule is read out: it is a picture of a line');
  assert.deepEqual([...dialog.querySelectorAll('.ekd-dialog-footer button')].map((b) => b.textContent), ['Cancel', 'Save'], 'the footer\'s actions are not in the order written');
  assert.equal(document.getElementById(dialog.getAttribute('aria-labelledby')).textContent, 'Rename document');
  assert.ok(!dialog.hasAttribute('data-kind'), 'a dialog is marked as a drawer');
  // No footer, no element.
  await view.rerender(page(false, { footer: undefined }));
  assert.ok(!dialog.querySelector('.ekd-dialog-footer'), 'an empty footer was drawn');
  await view.rerender(page(false));

  // Opened from a point: the offsets are written for the entry before the dialog is shown, and dropped when it has none.
  Object.defineProperty(window, 'innerWidth', { value: 1000, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
  opener.focus();
  await view.rerender(page(true, { origin: { x: 900, y: 700 } }));
  assert.equal(dialog.style.getPropertyValue('--ekd-origin-x'), `${(900 - 500) * 0.02}px`, 'the entry does not lean toward the point it came from');
  assert.equal(dialog.style.getPropertyValue('--ekd-origin-sign'), '1', 'a point below the middle does not give a rise from below');
  assert.ok(dialog.open);
  assert.ok(!dialog.hasAttribute('inert'), 'an open dialog is inert');
  await view.rerender(page(false));
  // At once, in the task that closed it, whatever the exit does after: focus is on the opener and the closed dialog is
  // inert, so a dialog an engine still draws leaving can be neither reached nor found.
  same(document.activeElement, opener, 'focus is not on the opener the moment the dialog closes');
  assert.ok(dialog.hasAttribute('inert'), 'a closed dialog can be reached while it is still drawn leaving');
  await settle();
  assert.ok(document.activeElement === opener, 'focus did not return to the opener');
  await view.rerender(page(true, { origin: { x: 100, y: 100 } }));
  assert.ok(!dialog.hasAttribute('inert'), 'a dialog opened again is still inert');
  assert.equal(dialog.style.getPropertyValue('--ekd-origin-x'), `${(100 - 500) * 0.02}px`);
  assert.equal(dialog.style.getPropertyValue('--ekd-origin-sign'), '-1', 'a point above the middle does not give a fall from above');
  await view.rerender(page(false));
  await settle();
  await view.rerender(page(true));
  assert.equal(dialog.style.getPropertyValue('--ekd-origin-x'), '', 'the offsets of the last opening stayed for an opening with no point');
  assert.equal(dialog.style.getPropertyValue('--ekd-origin-sign'), '');
  await view.rerender(page(false));
  await settle();

  // A drawer is the same element: named, asked before it closes, and focus goes back.
  await view.rerender(page(true, { kind: 'drawer' }));
  assert.equal(dialog.getAttribute('data-kind'), 'drawer');
  assert.equal(document.getElementById(dialog.getAttribute('aria-labelledby')).textContent, 'Rename document', 'the drawer is not named by its title');
  const escape = new window.Event('cancel', { cancelable: true });
  const before = asked;
  await act(async () => dialog.dispatchEvent(escape));
  assert.ok(escape.defaultPrevented && asked === before + 1, 'Escape does not ask the application to close the drawer');
  await view.rerender(page(false, { kind: 'drawer' }));
  await settle();
  assert.ok(document.activeElement === opener, 'focus did not return from the drawer to its opener');
  // A size is a mark of its own, on either kind, and changes nothing else about the element.
  assert.ok(!dialog.hasAttribute('data-size'), 'a dialog that asks for no size is given one');
  await view.rerender(page(true, { size: 'full' }));
  assert.equal(dialog.getAttribute('data-size'), 'full', 'a full dialog is not marked as one');
  assert.ok(!dialog.hasAttribute('data-kind'), 'a size turned a dialog into a drawer');
  await view.rerender(page(true, { kind: 'drawer', size: 'wide' }));
  assert.equal(dialog.getAttribute('data-kind'), 'drawer', 'a wide drawer is no longer a drawer');
  assert.equal(dialog.getAttribute('data-size'), 'wide', 'a wide drawer is not marked as wide');
  await view.rerender(page(false));
  await settle();
  assert.ok(document.activeElement === opener, 'focus did not return from the sized dialog to its opener');
  await view.unmount();
  delete proto.showModal;
  delete proto.close;
  delete window.innerWidth;
  delete window.innerHeight;
});

/**
 * The test's own clock: `setTimeout` and `clearTimeout` are replaced for the length of one case, and `tick(ms)` runs
 * the timers that fall due, in order, each inside `act`. No timer the clock holds waits on the real one.
 *
 * A component calls either the bare function or `window`'s, and here those are two, so both are replaced.
 */
function fakeClock(shortest = 100) {
  const hosts = [globalThis, window].map((host) => ({ host, setTimeout: host.setTimeout, clearTimeout: host.clearTimeout }));
  const pending = new Map();
  let now = 0;
  // Below zero, so an id of the clock's is never one `window` gave for a real timer.
  let next = -1;
  for (const real of hosts) {
    // Only the timers the case is about, `shortest` and over: React and jsdom keep their own, on the real clock.
    real.host.setTimeout = (fn, ms = 0, ...rest) => {
      if (ms < shortest) return real.setTimeout.call(real.host, fn, ms, ...rest);
      const id = next--;
      pending.set(id, { at: now + ms, fn });
      return id;
    };
    real.host.clearTimeout = (id) => {
      if (!pending.delete(id)) real.clearTimeout.call(real.host, id);
    };
  }
  return {
    pending: () => pending.size,
    async tick(ms) {
      const to = now + ms;
      for (;;) {
        const due = [...pending].filter(([, t]) => t.at <= to).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        now = due[1].at;
        pending.delete(due[0]);
        await act(async () => due[1].fn());
      }
      now = to;
    },
    restore() {
      for (const { host, setTimeout, clearTimeout } of hosts) Object.assign(host, { setTimeout, clearTimeout });
    },
  };
}

/** A pointer event of the kind React's `onPointerEnter` and `onPointerLeave` are made from. */
const pointerOn = (target, type, init = {}) =>
  act(async () => {
    target.dispatchEvent(new window.PointerEvent(type, { bubbles: true, pointerType: 'mouse', relatedTarget: document.body, ...init }));
  });

// --- Tooltip --------------------------------------------------------------------
await it('Tooltip opens after 350ms of a mouse and at once on keyboard focus, and closes as the prototype\'s does', async () => {
  const clock = fakeClock();
  // jsdom answers false to :focus-visible for every element, having no input
  // modality to judge by. This stands in for it: focus is "visible" while the
  // case says the keyboard moved it.
  let keyboard = true;
  const matches = window.Element.prototype.matches;
  window.Element.prototype.matches = function patched(selector) {
    if (selector === ':focus-visible') return keyboard && document.activeElement === this;
    return matches.call(this, selector);
  };
  const view = await mount(
    h('div', null,
      h(Tooltip, { id: 'tip', content: 'Created without provenance recording.' }, 'Not recorded'),
      h(Tooltip, { content: 'Opens the list of past versions' }, h(Button, { 'aria-describedby': 'other' }, 'History')),
      h('button', { id: 'elsewhere' }, 'Elsewhere'),
    ),
  );
  try {
    const [wrapper, wrapped] = view.container.querySelectorAll('.ekd-tooltip');
    const trigger = wrapper.querySelector('button');
    const tip = document.getElementById('tip');
    const isOpen = (w = wrapper) => w.hasAttribute('data-open');
    const escape = async () => {
      let event;
      await act(async () => {
        event = key(document.activeElement ?? document.body, { key: 'Escape' });
      });
      return event;
    };
    const elsewhere = document.getElementById('elsewhere');

    // Text alone gets a trigger that takes focus, described by the tooltip.
    assert.equal(trigger.getAttribute('type'), 'button');
    assert.equal(trigger.textContent, 'Not recorded');
    assert.equal(trigger.getAttribute('aria-describedby'), 'tip');
    assert.equal(tip.getAttribute('role'), 'tooltip');
    assert.equal(tip.getAttribute('popover'), 'manual', 'the tip is not a manual popover, so an ancestor\'s overflow can clip it');
    assert.ok(wrapper.contains(tip), 'the content is outside the element the pointer is tracked on');
    // An element is described in place, and keeps the description it had.
    const history = wrapped.querySelector('button');
    assert.equal(wrapped.querySelectorAll('button').length, 1, 'a control was wrapped in a second control');
    assert.equal(history.getAttribute('aria-describedby'), `other ${wrapped.querySelector('[role="tooltip"]').id}`);

    // Closed: Escape is not the tooltip's, and is left for whatever encloses it.
    assert.ok(!isOpen());
    assert.ok(!(await escape()).defaultPrevented, 'a closed tooltip took Escape');

    // A mouse: nothing at 349ms, open at 350.
    await pointerOn(wrapper, 'pointerover');
    await clock.tick(349);
    assert.ok(!isOpen(), 'the tooltip opened before 350ms');
    await clock.tick(1);
    assert.ok(isOpen(), 'a mouse resting 350ms did not show the tooltip');
    // Leaving: it stays 119ms and is gone at 120.
    await pointerOn(wrapper, 'pointerout');
    await clock.tick(119);
    assert.ok(isOpen(), 'the tooltip closed before 120ms');
    await clock.tick(1);
    assert.ok(!isOpen(), 'the tooltip outlived the pointer by more than 120ms');
    assert.equal(clock.pending(), 0, 'a timer was left running');

    // Gone before 350ms: it never opens, and no timer is left to open it.
    await pointerOn(wrapper, 'pointerover');
    await clock.tick(200);
    await pointerOn(wrapper, 'pointerout');
    await clock.tick(1000);
    assert.ok(!isOpen(), 'a pointer that left in time still opened the tooltip');
    assert.equal(clock.pending(), 0);

    // A touch has no hover: its emulated enter opens nothing.
    await pointerOn(wrapper, 'pointerover', { pointerType: 'touch' });
    await clock.tick(1000);
    assert.ok(!isOpen(), 'a touch opened the tooltip by hover');

    // The pointer moves onto the tip, across the gap (1.4.13, hoverable): out of the wrapper, and back in within 120ms.
    await pointerOn(wrapper, 'pointerover');
    await clock.tick(350);
    assert.ok(isOpen());
    await pointerOn(wrapper, 'pointerout');
    await clock.tick(100);
    await pointerOn(tip, 'pointerover');
    await clock.tick(1000);
    assert.ok(isOpen(), 'the tooltip closed under a pointer that had moved onto it');
    assert.equal(clock.pending(), 0, 'coming back onto the tooltip started the opening wait again');
    await pointerOn(tip, 'pointerout');
    await clock.tick(120);
    assert.ok(!isOpen(), 'leaving the tip did not close the tooltip');

    // Hover, then Escape with the pointer still there: dismissed until the pointer arrives again.
    await pointerOn(wrapper, 'pointerover');
    await clock.tick(350);
    assert.ok(isOpen());
    assert.ok((await escape()).defaultPrevented, 'Escape reached the dialog behind an open tooltip');
    assert.ok(!isOpen(), 'Escape did not dismiss the tooltip');
    await pointerOn(wrapper, 'pointerout');
    await clock.tick(120);
    await pointerOn(wrapper, 'pointerover');
    await clock.tick(350);
    assert.ok(isOpen(), 'a dismissed tooltip never came back');
    // Back inside the 120ms, before the closing wait has run out: still an arrival, and it waits as one.
    await escape();
    await pointerOn(wrapper, 'pointerout');
    await clock.tick(50);
    await pointerOn(wrapper, 'pointerover');
    await clock.tick(349);
    assert.ok(!isOpen(), 'a dismissed tooltip came back without the wait');
    await clock.tick(1);
    assert.ok(isOpen(), 'a dismissed tooltip did not come back to a pointer that returned within 120ms');
    // Escape during the closing wait, with the pointer already gone: its next arrival shows it.
    await pointerOn(wrapper, 'pointerout');
    await clock.tick(50);
    await escape();
    await clock.tick(500);
    await pointerOn(wrapper, 'pointerover');
    await clock.tick(350);
    assert.ok(isOpen(), 'Escape during the closing wait left the tooltip not shown on the next arrival');
    // A press on the control puts it away at once; a scroll does too.
    await act(async () => history.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' })));
    assert.ok(isOpen(), 'a press on another control closed this tooltip');
    await pointerOn(wrapper, 'pointerout');
    await clock.tick(120);
    await pointerOn(wrapped, 'pointerover');
    await clock.tick(350);
    assert.ok(isOpen(wrapped));
    await act(async () => history.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' })));
    assert.ok(!isOpen(wrapped), 'a press on the control did not close its tooltip at once');
    await pointerOn(wrapped, 'pointerout');
    await clock.tick(120);
    await pointerOn(wrapped, 'pointerover');
    await clock.tick(350);
    assert.ok(isOpen(wrapped));
    await act(async () => window.dispatchEvent(new window.Event('scroll')));
    assert.ok(!isOpen(wrapped), 'a scroll did not close the tooltip at once');
    await pointerOn(wrapped, 'pointerout');
    await clock.tick(1000);

    // Keyboard focus opens it at once, with no wait; Escape with focus still there; blur closes at once.
    await act(async () => trigger.focus());
    assert.ok(isOpen(), 'keyboard focus did not show the tooltip');
    assert.equal(clock.pending(), 0, 'keyboard focus waited on a timer');
    await escape();
    assert.ok(!isOpen() && document.activeElement === trigger, 'Escape moved focus, or left the tooltip up');
    await act(async () => elsewhere.focus());
    await act(async () => trigger.focus());
    assert.ok(isOpen());
    await act(async () => elsewhere.focus());
    assert.ok(!isOpen(), 'the tooltip outlived the focus');

    // The focus a mouse press leaves behind is not a reason to show it: on the
    // application's own control the tooltip goes when the pointer does.
    keyboard = false;
    await pointerOn(wrapped, 'pointerover');
    await clock.tick(350);
    await act(async () => { history.focus(); history.click(); });
    assert.ok(isOpen(wrapped));
    await pointerOn(wrapped, 'pointerout');
    await clock.tick(120);
    assert.ok(document.activeElement === history, 'the case lost the focus it is about');
    assert.ok(!isOpen(wrapped), 'the tooltip stayed up on the focus a mouse press left');

    // An arriving pointer, pressed twice inside the opening wait: put away, and it stays away.
    await pointerOn(wrapper, 'pointerover');
    await act(async () => trigger.click());
    await act(async () => trigger.click());
    await clock.tick(400);
    assert.ok(!isOpen(), 'the opening wait brought back a tip that two presses had put away');
    await pointerOn(wrapper, 'pointerout');
    await clock.tick(120);

    // The package's own trigger, pressed with no hover and no keyboard: a touch.
    // The press pins it, the next unpins it, and a press elsewhere releases it.
    await act(async () => elsewhere.focus());
    await act(async () => trigger.click());
    assert.ok(isOpen(), 'a press on the trigger did not show the tooltip');
    await act(async () => trigger.click());
    assert.ok(!isOpen(), 'a second press did not hide it');
    // The press itself, a pointerdown on the package's trigger, is not the control's press that puts it away.
    await act(async () => trigger.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })));
    await act(async () => trigger.click());
    assert.ok(isOpen(), 'the press that pins the tooltip closed it');
    // A hover that opened just before the press must not be closed by it.
    await pointerOn(wrapper, 'pointerout');
    await clock.tick(120);
    assert.ok(isOpen(), 'a pinned tooltip left with the pointer');
    await act(async () => elsewhere.dispatchEvent(new window.Event('pointerdown', { bubbles: true })));
    assert.ok(!isOpen(), 'a press elsewhere left the tooltip up');
  } finally {
    window.Element.prototype.matches = matches;
    clock.restore();
    await view.unmount();
  }
});

await it('placeTooltip flips, keeps clear of the bars it is given, and stays inside the window', async () => {
  const { placeTooltip } = await import('../dist/src/components/Tooltip.js');
  const view = { width: 1000, height: 700 };
  const tip = { width: 120, height: 30 };
  const at = (left, top, w = 40, h = 40) => ({ left, top, right: left + w, bottom: top + h });
  const base = { tip, view, bars: [], placement: 'bottom', gap: 6, margin: 8 };
  const plain = placeTooltip({ ...base, trigger: at(400, 300) });
  assert.deepEqual([plain.placement, plain.y, plain.x], ['bottom', 346, 360], 'a tip with room is not 6px under its trigger, centred');
  assert.equal(placeTooltip({ ...base, placement: 'top', trigger: at(400, 300) }).placement, 'top');
  assert.equal(placeTooltip({ ...base, placement: 'top', trigger: at(400, 300) }).y, 264, 'a tip above is not 6px over its trigger');
  // No room below: it opens above. No room above: it opens below.
  assert.equal(placeTooltip({ ...base, trigger: at(400, 650) }).placement, 'top', 'a tip with no room below did not flip');
  assert.equal(placeTooltip({ ...base, placement: 'top', trigger: at(400, 10) }).placement, 'bottom', 'a tip with no room above did not flip');
  // The 8px margin counts: a tip that would stand 7px from the window's foot does not fit.
  assert.equal(placeTooltip({ ...base, trigger: at(400, 700 - 8 - 6 - 30 - 40 + 1) }).placement, 'top');
  assert.equal(placeTooltip({ ...base, trigger: at(400, 700 - 8 - 6 - 30 - 40) }).placement, 'bottom');
  // A bar it must keep clear of: a top bar 52px high, and a status line at the foot.
  const topBar = { left: 0, top: 0, right: 1000, bottom: 52 };
  const status = { left: 0, top: 668, right: 1000, bottom: 700 };
  assert.equal(placeTooltip({ ...base, bars: [topBar], placement: 'top', trigger: at(400, 60) }).placement, 'bottom', 'a tip opened over the top bar');
  assert.equal(placeTooltip({ ...base, bars: [topBar], placement: 'top', trigger: at(400, 100) }).placement, 'top', 'a tip flipped for a bar it clears');
  assert.equal(placeTooltip({ ...base, bars: [status], trigger: at(400, 600) }).placement, 'top', 'a tip opened over the status line');
  // 8px from a bar, not touching it.
  assert.equal(placeTooltip({ ...base, bars: [topBar], placement: 'top', trigger: at(400, 52 + 8 + 6 + 30) }).placement, 'top');
  assert.equal(placeTooltip({ ...base, bars: [topBar], placement: 'top', trigger: at(400, 52 + 8 + 6 + 30 - 1) }).placement, 'bottom');
  // A bar beside the tip, not over it, is no reason to flip.
  assert.equal(placeTooltip({ ...base, bars: [{ left: 0, top: 0, right: 100, bottom: 700 }], trigger: at(400, 300) }).placement, 'bottom');
  // Fits on neither side: below, as the prototype's does.
  assert.equal(placeTooltip({ ...base, bars: [topBar, status], placement: 'top', view: { width: 1000, height: 150 }, trigger: at(400, 60) }).placement, 'bottom');
  // Sideways: moved in to 8px from each edge, never off the window.
  assert.equal(placeTooltip({ ...base, trigger: at(0, 300) }).x, 8, 'a tip at the start edge is not 8px inside the window');
  assert.equal(placeTooltip({ ...base, trigger: at(960, 300) }).x, 1000 - 120 - 8, 'a tip at the end edge is not 8px inside the window');
});

await it('A tooltip that neither side has room for takes the side with more and stays inside the window', async () => {
  const { placeTooltip } = await import('../dist/src/components/Tooltip.js');
  const at = (left, top, w = 40, h = 32) => ({ left, top, right: left + w, bottom: top + h });
  // A window 320 by 256 (400% zoom), a tip 140 high, and a trigger mid-window: neither side has the 140 and the margin.
  const base = { tip: { width: 120, height: 140 }, view: { width: 320, height: 256 }, bars: [], gap: 6, margin: 8 };
  // 100px below the trigger and 96 above: below, and held to the window's foot margin, not past it.
  const below = placeTooltip({ ...base, placement: 'top', trigger: at(100, 110) });
  assert.deepEqual([below.placement, below.y], ['bottom', 108], 'a tip with more room below was not taken below, or left the window');
  assert.ok(below.y + 140 <= 256 - 8, 'the tip\'s foot is outside the window');
  // The other way round: 126 above, 70 below: above, held at the top margin.
  const above = placeTooltip({ ...base, placement: 'bottom', trigger: at(100, 140) });
  assert.deepEqual([above.placement, above.y], ['top', 8], 'a tip with more room above was not taken above, or left the window');
  // Equal room: below, as the prototype's does.
  assert.equal(placeTooltip({ ...base, placement: 'top', trigger: at(100, 112) }).placement, 'bottom');
  // A tip taller than the window is held at the top margin and goes no higher: it is not handled further.
  assert.equal(placeTooltip({ ...base, tip: { width: 120, height: 300 }, placement: 'bottom', trigger: at(100, 110) }).y, 8);
  // Where a side fits, nothing changes.
  assert.deepEqual(placeTooltip({ ...base, tip: { width: 120, height: 30 }, placement: 'bottom', trigger: at(100, 110) }), { x: 60, y: 148, placement: 'bottom' });
});

await it('A tooltip that keyboard focus holds survives a scroll and is placed again, and one whose trigger opens something goes', async () => {
  const clock = fakeClock();
  let keyboard = true;
  const matches = window.Element.prototype.matches;
  window.Element.prototype.matches = function patched(selector) {
    if (selector === ':focus-visible') return keyboard && document.activeElement === this;
    return matches.call(this, selector);
  };
  // The frame the component asks for is the test's to run.
  const frames = [];
  const raf = globalThis.requestAnimationFrame;
  const caf = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (fn) => frames.push(fn);
  globalThis.cancelAnimationFrame = (id) => { if (id) frames[id - 1] = null; };
  const frame = () => act(async () => { frames.splice(0).forEach((fn) => fn?.()); });
  // The trigger stands where `offset` puts it; the tip is 60 by 30; the window is 1024 by 768.
  let offset = 0;
  let innerOffset = 0;
  const rect = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top });
  const getRect = window.Element.prototype.getBoundingClientRect;
  const { useState } = React;
  function Disclosure() {
    const [expanded, setExpanded] = useState(false);
    return h(Tooltip, { id: 'tip-menu', content: 'Menu' },
      h('button', { id: 'menu', 'aria-haspopup': 'dialog', 'aria-expanded': expanded, onClick: () => setExpanded(!expanded) }, 'Aa'));
  }
  function Plain() {
    const [pressed, setPressed] = useState(false);
    return h(Tooltip, { id: 'tip-plain', content: 'Bold' },
      h('button', { id: 'plain', 'aria-pressed': pressed, onClick: () => setPressed(!pressed) }, 'B'));
  }
  // The scroller is 250 to 450 across and 60 to 360 down. A top layer stands between it and the second trigger (`layer`),
  // which jsdom cannot draw: `closest` is told where it is while `layered` says so. The text trigger is the one a press pins.
  let innerX = 0;
  let textOffset = 0;
  let layered = false;
  const closest = window.Element.prototype.closest;
  window.Element.prototype.closest = function patchedClosest(selector) {
    if (layered && /:popover-open/.test(selector) && this.querySelector?.('#inner-btn')) return document.getElementById('layer');
    return closest.call(this, selector);
  };
  const view = await mount(h('div', null, h(Tooltip, { id: 'tip', content: 'Bold' }, h('button', { id: 'bold' }, 'B')), h(Disclosure), h(Plain),
    h(Tooltip, { id: 'tip-text', content: 'Why' }, 'Not recorded'),
    h('div', { id: 'inner' }, h('div', { id: 'layer' }, h(Tooltip, { id: 'tip-inner', content: 'Inner' }, h('button', { id: 'inner-btn' }, 'I'))))));
  const scroller = document.createElement('div');
  document.body.appendChild(scroller);
  try {
    const $ = (id) => document.getElementById(id);
    const wrapperOf = (id) => $(id).closest('.ekd-tooltip');
    window.Element.prototype.getBoundingClientRect = function fake() {
      if (this.id === 'inner') return rect(250, 60, 200, 300);
      if (this.classList?.contains('ekd-tooltip')) {
        if (this.querySelector('#inner-btn')) return rect(300 + innerX, 100 + innerOffset, 40, 40);
        if (this.querySelector('.ekd-tooltip-trigger')) return rect(300, 500 + textOffset, 80, 20);
        return rect(300, 80 + offset, 40, 40);
      }
      if (this.classList?.contains('ekd-tooltip-content')) return rect(0, 0, 60, 30);
      return rect(0, 0, 0, 0);
    };
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 1024, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 768, configurable: true });
    const tip = $('tip');
    const isOpen = (id = 'bold') => wrapperOf(id).hasAttribute('data-open');

    // Focus opens it, 6px under the trigger.
    await act(async () => $('bold').focus());
    assert.ok(isOpen(), 'keyboard focus did not show the tooltip');
    assert.equal(tip.style.top, '126px');
    // The page scrolls under it (the trigger moves 200px): it stays open, and is placed again in the next frame.
    offset = 200;
    await act(async () => window.dispatchEvent(new window.Event('scroll')));
    assert.ok(isOpen(), 'a scroll closed a tooltip that keyboard focus holds');
    assert.equal(tip.style.top, '126px', 'the tip moved before the frame');
    await frame();
    assert.ok(isOpen());
    assert.equal(tip.style.top, '326px', 'the tip was not placed again beside its trigger after a scroll');
    // A scroll of a container the trigger is in does not bubble, and is heard on the way down (the capture phase).
    offset = 300;
    await act(async () => scroller.dispatchEvent(new window.Event('scroll')));
    await frame();
    assert.ok(isOpen(), 'the scroll of a container closed a tooltip that keyboard focus holds');
    assert.equal(tip.style.top, '426px', 'the scroll of a container did not place the tip again');
    // A scroll inside the tip itself is the reader reading it, and moves nothing.
    offset = 400;
    await act(async () => tip.dispatchEvent(new window.Event('scroll')));
    await frame();
    assert.equal(tip.style.top, '426px', 'a scroll inside the tip placed it again');
    // Two scrolls before the frame make one placing.
    offset = 100;
    await act(async () => { window.dispatchEvent(new window.Event('scroll')); window.dispatchEvent(new window.Event('scroll')); });
    assert.equal(frames.filter(Boolean).length, 1, 'each scroll asked for a frame of its own');
    await frame();
    assert.equal(tip.style.top, '226px');
    // The trigger leaves the window: it can no longer be pointed at, and the tip goes.
    offset = 2000;
    await act(async () => window.dispatchEvent(new window.Event('scroll')));
    await frame();
    assert.ok(!isOpen(), 'a tooltip stayed open for a trigger that is out of the window');
    offset = 0;
    await act(async () => $('bold').blur());

    // What the pointer alone holds ends with a scroll, as the trigger has moved from under it.
    const enter = () => act(async () => wrapperOf('bold').dispatchEvent(new window.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body })));
    const leave = () => act(async () => wrapperOf('bold').dispatchEvent(new window.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body })));
    await enter();
    await clock.tick(350);
    assert.ok(isOpen());
    await act(async () => window.dispatchEvent(new window.Event('scroll')));
    assert.ok(!isOpen(), 'a scroll did not close a tooltip that the pointer alone holds');
    await leave();
    await clock.tick(120);
    // The pointer and keyboard focus both hold it: a scroll does not end what focus holds (SC 1.4.13, persistent), and
    // the tip is placed again beside its trigger. The pointer resting on a control and focus on it is the usual case.
    await act(async () => $('bold').focus());
    await enter();
    await clock.tick(350);
    assert.ok(isOpen());
    offset = 40;
    await act(async () => window.dispatchEvent(new window.Event('scroll')));
    assert.ok(isOpen(), 'a scroll closed a tooltip that both the pointer and keyboard focus hold');
    await frame();
    assert.ok(isOpen());
    assert.equal(tip.style.top, '166px', 'a tooltip held by the pointer and focus was not placed again after a scroll');
    await leave();
    await clock.tick(120);
    assert.ok(isOpen(), 'the pointer leaving closed a tooltip that focus holds');
    offset = 0;
    await act(async () => $('bold').blur());

    // A container the trigger is in has scrolled it out of its own box: the tip goes. Scrolled less, it is placed again.
    const inner = () => wrapperOf('inner-btn');
    await act(async () => $('inner-btn').focus());
    assert.ok(isOpen('inner-btn'), 'keyboard focus did not show the tooltip in the scroller');
    innerOffset = 100;
    await act(async () => $('inner').dispatchEvent(new window.Event('scroll')));
    await frame();
    assert.ok(isOpen('inner-btn'), 'a container that still shows the trigger closed its tooltip');
    assert.equal($('tip-inner').style.top, '246px', 'the tip was not placed again beside a trigger in a container that scrolled');
    innerOffset = 300;
    await act(async () => $('inner').dispatchEvent(new window.Event('scroll')));
    await frame();
    assert.ok(!inner().hasAttribute('data-open'), 'a tooltip stayed beside a trigger that a container had scrolled out of its box');
    innerOffset = 0;
    await act(async () => $('inner-btn').blur());

    // A trigger that is half out of its container is still half there to be pointed at, and keeps its tip (T6): down
    // the block axis, and across the inline one (T5, the sideways scroller of a toolbar on a narrow window). Wholly
    // out, on either axis, it goes.
    await act(async () => $('inner-btn').focus());
    innerOffset = -60; // 40 to 80 down, against a scroller that starts at 60
    await act(async () => $('inner').dispatchEvent(new window.Event('scroll')));
    await frame();
    assert.ok(isOpen('inner-btn'), 'a trigger half out of its container at the top lost its tooltip');
    innerOffset = 0;
    innerX = 130; // 430 to 470 across, against a scroller that ends at 450
    await act(async () => $('inner').dispatchEvent(new window.Event('scroll')));
    await frame();
    assert.ok(isOpen('inner-btn'), 'a trigger half out of its container at the end lost its tooltip');
    innerX = 200; // 500 to 540: wholly out across, and wholly in down
    await act(async () => $('inner').dispatchEvent(new window.Event('scroll')));
    await frame();
    assert.ok(!isOpen('inner-btn'), 'a trigger a container had scrolled out sideways kept its tooltip');
    innerX = -200; // 100 to 140: wholly out at the start
    await act(async () => $('inner-btn').blur());
    await act(async () => $('inner-btn').focus());
    await act(async () => $('inner').dispatchEvent(new window.Event('scroll')));
    await frame();
    assert.ok(!isOpen('inner-btn'), 'a trigger a container had scrolled out at the start kept its tooltip');
    innerX = 0;
    await act(async () => $('inner-btn').blur());

    // A scroller and the window scroll in one frame: the trigger is clipped by the scroller, and the window's scroll,
    // which came last, does not hide that.
    await act(async () => $('inner-btn').focus());
    innerOffset = 300;
    await act(async () => {
      $('inner').dispatchEvent(new window.Event('scroll'));
      window.dispatchEvent(new window.Event('scroll'));
    });
    await frame();
    assert.ok(!isOpen('inner-btn'), 'the last scroll of a frame hid the one before it, and a clipped trigger kept its tooltip');
    innerOffset = 0;
    await act(async () => $('inner-btn').blur());

    // A trigger in a popover or a modal dialog is in the top layer, which a scroller that holds the popover in the page
    // does not clip: out of the scroller's box it is still in view, and keeps its tip. A scroller inside the layer
    // does clip it.
    layered = true;
    await act(async () => $('inner-btn').focus());
    innerOffset = 300;
    await act(async () => $('inner').dispatchEvent(new window.Event('scroll')));
    await frame();
    assert.ok(isOpen('inner-btn'), 'a trigger in the top layer lost its tip to a scroller that does not clip it');
    await act(async () => $('layer').dispatchEvent(new window.Event('scroll')));
    await frame();
    assert.ok(!isOpen('inner-btn'), 'the layer\'s own scroll, which clips what is inside it, did not hide a trigger out of its box');
    // (The layer's box is jsdom's empty one, so the trigger is out of it: the case is the scroller inside the layer.)
    layered = false;
    innerOffset = 0;
    await act(async () => $('inner-btn').blur());

    // A text trigger pinned by a press, with the pointer on it: a scroll does not end what the reader asked to keep (T2),
    // and the tip is placed again beside the trigger.
    const text = view.container.querySelector('.ekd-tooltip-trigger');
    const textWrapper = text.closest('.ekd-tooltip');
    await act(async () => text.click());
    assert.ok(textWrapper.hasAttribute('data-open'), 'a press did not pin the text trigger\'s tooltip');
    await pointerOn(textWrapper, 'pointerover');
    await clock.tick(350);
    textOffset = 40;
    await act(async () => window.dispatchEvent(new window.Event('scroll')));
    assert.ok(textWrapper.hasAttribute('data-open'), 'a scroll closed a pinned tooltip with the pointer on it');
    await frame();
    assert.ok(textWrapper.hasAttribute('data-open'));
    assert.equal(textWrapper.querySelector('.ekd-tooltip-content').style.top, '566px', 'a pinned tooltip was not placed again after a scroll');
    await pointerOn(textWrapper, 'pointerout');
    await clock.tick(120);
    await act(async () => text.click());
    assert.ok(!textWrapper.hasAttribute('data-open'));
    textOffset = 0;

    // A trigger that opens something (aria-expanded becomes true) puts its tip away, so it does not stand over it.
    await act(async () => $('menu').focus());
    assert.ok(isOpen('menu'), 'keyboard focus did not show the second tooltip');
    await act(async () => $('menu').click());
    assert.equal($('menu').getAttribute('aria-expanded'), 'true');
    assert.ok(!isOpen('menu'), 'a trigger that opened a panel kept its tooltip over it');
    // Closing it again does not bring the tip back; focus arriving again does.
    await act(async () => $('menu').click());
    assert.ok(!isOpen('menu'));
    await act(async () => $('plain').focus());
    await act(async () => $('menu').focus());
    assert.ok(isOpen('menu'));
    // A plain toggle (aria-pressed) keeps its tip when it is pressed, as the prototype's does.
    await act(async () => $('plain').focus());
    assert.ok(isOpen('plain'));
    await act(async () => $('plain').click());
    assert.equal($('plain').getAttribute('aria-pressed'), 'true');
    assert.ok(isOpen('plain'), 'a plain toggle lost its tooltip when it was pressed');
    // And a control inside the tip's own wrapper that changes its aria-expanded is only the trigger's to say: the tip is not.
    $('tip-plain').setAttribute('aria-expanded', 'true');
    await act(async () => {});
    assert.ok(isOpen('plain'), 'the tip itself closed the tooltip by an aria-expanded of its own');
  } finally {
    scroller.remove();
    globalThis.requestAnimationFrame = raf;
    globalThis.cancelAnimationFrame = caf;
    window.Element.prototype.getBoundingClientRect = getRect;
    window.Element.prototype.matches = matches;
    window.Element.prototype.closest = closest;
    clock.restore();
    await view.unmount();
  }
});

await it('Tooltip writes where it goes, flips for a bar the page marks, and stays in the top layer', async () => {
  const proto = window.HTMLElement.prototype;
  const calls = [];
  proto.showPopover = function showPopover() { this.dataset.top = ''; calls.push('show'); };
  proto.hidePopover = function hidePopover() { delete this.dataset.top; calls.push('hide'); };
  const matches = window.Element.prototype.matches;
  window.Element.prototype.matches = function patched(selector) {
    if (selector === ':popover-open') return 'top' in this.dataset;
    return matches.call(this, selector);
  };
  const clock = fakeClock();
  const rect = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top });
  const view = await mount(
    h('div', null,
      h('div', { id: 'bar', 'data-page-bar': '' }),
      h(Tooltip, { id: 'tip', content: 'Bold', placement: 'top' }, h('button', { id: 'bold' }, 'B')),
    ),
  );
  const getRect = window.Element.prototype.getBoundingClientRect;
  try {
    const wrapper = view.container.querySelector('.ekd-tooltip');
    const tip = document.getElementById('tip');
    // jsdom lays nothing out: the bar is the top 52px, the trigger stands under it, the tip is 60 by 30.
    let barOn = true;
    window.Element.prototype.getBoundingClientRect = function fake() {
      if (this.id === 'bar') return barOn ? rect(0, 0, 1024, 52) : rect(0, 0, 0, 0);
      if (this === wrapper) return rect(300, 80, 40, 40);
      if (this === tip) return rect(0, 0, 60, 30);
      return rect(0, 0, 0, 0);
    };
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 1024, configurable: true });
    await pointerOn(wrapper, 'pointerover');
    await clock.tick(350);
    assert.ok(wrapper.hasAttribute('data-open'));
    assert.deepEqual(calls, ['show'], 'the tip did not go to the top layer when it opened');
    // 80 - 6 - 30 = 44 is under the bar's foot (52) and its margin: so below, at 120 + 6.
    assert.equal(wrapper.getAttribute('data-placement'), 'bottom', 'the tip opened under the top bar instead of flipping');
    assert.equal(tip.style.top, '126px');
    assert.equal(tip.style.left, '290px', 'the tip is not centred on its trigger');
    // The bar goes: it opens on the side that was asked for.
    await pointerOn(wrapper, 'pointerout');
    await clock.tick(120);
    assert.deepEqual(calls, ['show', 'hide'], 'the tip stayed in the top layer after it closed');
    barOn = false;
    await pointerOn(wrapper, 'pointerover');
    await clock.tick(350);
    assert.equal(wrapper.getAttribute('data-placement'), 'top', 'the tip flipped with no bar and room');
    assert.equal(tip.style.top, '44px');
  } finally {
    window.Element.prototype.getBoundingClientRect = getRect;
    window.Element.prototype.matches = matches;
    delete proto.showPopover;
    delete proto.hidePopover;
    clock.restore();
    await view.unmount();
  }
});

// --- The editor's controls ------------------------------------------------------
await it('Callout draws its type as an icon, and the label says it in words', async () => {
  const view = await mount(
    h('div', null,
      h(Callout, { type: 'warning', icon: true, label: 'Warning' }, 'Body'),
      h(Callout, { type: 'tip', icon: true, label: 'Tip', title: 'Before you start' }, 'Body'),
      h(Callout, { type: 'note' }, 'Body'),
    ),
  );
  const [warning, titled, plain] = view.container.querySelectorAll('.callout');
  // The editor's name for the type is kept on the attribute the stylesheet reads.
  assert.equal(warning.getAttribute('data-type'), 'warning');
  assert.ok(warning.hasAttribute('data-icon'));
  // No title: the label names the note, and the icon is decoration beside it.
  assert.equal(warning.getAttribute('aria-label'), 'Warning');
  assert.equal(warning.querySelector('.callout-icon svg')?.getAttribute('aria-hidden'), 'true');
  // A title names the note, and the label is then the icon's text alternative.
  assert.ok(titled.hasAttribute('aria-labelledby') && !titled.hasAttribute('aria-label'));
  const icon = titled.querySelector('.callout-icon svg');
  assert.equal(icon?.getAttribute('role'), 'img');
  assert.equal(icon?.getAttribute('aria-label'), 'Tip');
  // Three types, three shapes: the icon is not one glyph in three colours.
  const shape = (callout) => callout.querySelector('.callout-icon svg')?.innerHTML;
  const note = await mount(h(Callout, { type: 'note', icon: true, label: 'Note' }, 'Body'));
  assert.equal(new Set([shape(warning), shape(titled), shape(note.container)]).size, 3);
  await note.unmount();
  // Asked for neither, a callout is what it was at 0.26.0.
  assert.ok(!plain.hasAttribute('data-icon') && !plain.hasAttribute('aria-label') && !plain.querySelector('.callout-icon'));
  await view.unmount();

  const { readFileSync } = await import('node:fs');
  const css = unscaleCss(readFileSync(new URL('../dist/styles/callout.css', import.meta.url), 'utf8'));
  assert.match(css, /\[data-type="warn"\], \[data-type="warning"\]/, 'warning is not drawn as warn');
});

await it('FormFault has a neutral tone, and states one sentence without a title', async () => {
  const view = await mount(
    h('div', null,
      h(FormFault, { announce: 'off', tone: 'neutral' }, h('p', null, 'Sign-up is by invitation.')),
      h(FormFault, { title: 'The request failed', autoFocus: false }, h('p', null, 'Try again.')),
      h(FormFault, { announce: 'polite', autoFocus: false }, h('p', null, 'The last change was not saved.')),
    ),
  );
  const [neutral, fault, untitled] = view.container.querySelectorAll('.ekd-fault');
  assert.equal(neutral.getAttribute('data-tone'), 'neutral');
  assert.ok(!neutral.hasAttribute('role'), 'a statement that is not announced has a role');
  assert.ok(!neutral.querySelector('h2, h3, h4'), 'a statement with no title rendered a heading');
  assert.equal(neutral.firstElementChild?.className, 'ekd-fault-body');
  assert.equal(neutral.textContent, 'Sign-up is by invitation.');
  // The default is the markup of 0.26.0: no tone attribute at all.
  assert.ok(!fault.hasAttribute('data-tone'));
  assert.equal(fault.getAttribute('role'), 'alert');
  // A live region with no title points at no heading.
  assert.equal(untitled.getAttribute('role'), 'status');
  assert.ok(!untitled.hasAttribute('aria-labelledby'), 'a statement with no title is named by an id that is not there');
  await view.unmount();
});

await it('Select is the native element, named by its label', async () => {
  const ref = React.createRef();
  const view = await mount(
    h('div', null,
      h(Select, { ref, id: 'language', name: 'language', label: 'Language', hint: 'Sets the highlighting.', error: 'Choose a language.', defaultValue: 'python' },
        h('option', { value: '' }, 'Plain text'), h('option', { value: 'python' }, 'Python')),
      h(Select, { label: 'Language', labelHidden: true, size: 'small' }, h('option', null, 'Plain text')),
    ),
  );
  const [full, small] = view.container.querySelectorAll('select');
  assert.ok(ref.current === full, 'Select dropped its ref');
  assert.equal(full.value, 'python');
  assert.equal(view.container.querySelector('label[for="language"]')?.textContent, 'Language');
  assert.equal(full.getAttribute('aria-invalid'), 'true');
  assert.deepEqual(
    full.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id)?.textContent),
    ['Sets the highlighting.', 'Choose a language.'],
  );
  assert.ok(!full.hasAttribute('role') && !full.hasAttribute('multiple'));
  // The chevron is decoration and takes no name.
  assert.equal(full.parentElement.querySelector('svg')?.getAttribute('aria-hidden'), 'true');
  // Hidden from the page, the label still names the control.
  const hidden = view.container.querySelector(`label[for="${small.id}"]`);
  assert.equal(hidden?.textContent, 'Language');
  assert.ok(hidden.classList.contains('sr-only') && hidden.classList.contains('ekd-field-label'));
  assert.equal(small.closest('.ekd-field').getAttribute('data-size'), 'small');
  assert.ok(!full.closest('.ekd-field').hasAttribute('data-size'));
  await view.unmount();
});

await it('Toolbar is one Tab stop, and the arrow keys move between its controls', async () => {
  const pressed = [];
  const view = await mount(
    h(Toolbar, { label: 'Formatting', floating: true },
      h(Tooltip, { content: 'Bold, Ctrl+B' }, h(ToggleButton, { id: 'bold', label: 'Bold', pressed: true, onClick: () => pressed.push('bold') }, h('svg'))),
      h(ToggleButton, { id: 'italic', label: 'Italic', pressed: false }, h('svg')),
      h(ToggleButton, { id: 'off', label: 'Underline', pressed: false, disabled: true }, h('svg')),
      h(ToolbarSeparator),
      h(Select, { id: 'style', label: 'Style', labelHidden: true }, h('option', null, 'Paragraph'), h('option', null, 'Heading 1')),
      h(Button, { id: 'copy' }, 'Copy'),
    ),
  );
  const bar = view.container.querySelector('[role="toolbar"]');
  const $ = (id) => document.getElementById(id);
  // A disabled control reports tabIndex 0 and takes no focus, so it is no stop.
  const stops = () =>
    [...bar.querySelectorAll('button, select')].filter((el) => el.tabIndex === 0 && !el.disabled).map((el) => el.id);
  const press = async (init) => {
    let event;
    await act(async () => {
      event = key(document.activeElement, init);
    });
    return event;
  };

  assert.equal(bar.getAttribute('aria-label'), 'Formatting');
  assert.ok(bar.hasAttribute('data-floating'));
  assert.equal(bar.querySelector('[role="separator"]')?.getAttribute('aria-orientation'), 'vertical');

  // The toggle: a button with a state and one name.
  assert.equal($('bold').getAttribute('type'), 'button');
  assert.equal($('bold').getAttribute('aria-pressed'), 'true');
  assert.equal($('italic').getAttribute('aria-pressed'), 'false');
  assert.equal($('bold').getAttribute('aria-label'), 'Bold');
  // Described by its tooltip, which is found inside the toolbar like any control.
  assert.equal(document.getElementById($('bold').getAttribute('aria-describedby'))?.textContent, 'Bold, Ctrl+B');
  await act(async () => $('bold').click());
  assert.deepEqual(pressed, ['bold']);
  assert.equal($('bold').getAttribute('aria-pressed'), 'true', 'a press changed a state the application holds');

  // One stop, on the first control.
  assert.deepEqual(stops(), ['bold']);
  $('bold').focus();
  await press({ key: 'ArrowRight' });
  assert.equal(document.activeElement.id, 'italic');
  assert.deepEqual(stops(), ['italic'], 'the stop did not follow focus');
  // A disabled control is passed over.
  await press({ key: 'ArrowRight' });
  assert.equal(document.activeElement.id, 'style');
  // Up, Down, Home and End are the select's. Left and Right are the row's, and
  // are kept from changing the select's value on the way.
  assert.ok(!(await press({ key: 'ArrowDown' })).defaultPrevented, 'the toolbar took Down from a select');
  assert.ok(!(await press({ key: 'Home' })).defaultPrevented, 'the toolbar took Home from a select');
  assert.equal(document.activeElement.id, 'style');
  assert.ok((await press({ key: 'ArrowRight' })).defaultPrevented);
  assert.equal(document.activeElement.id, 'copy');
  // It wraps at both ends.
  await press({ key: 'ArrowRight' });
  assert.equal(document.activeElement.id, 'bold');
  await press({ key: 'ArrowLeft' });
  assert.equal(document.activeElement.id, 'copy');
  await press({ key: 'Home' });
  assert.equal(document.activeElement.id, 'bold');
  await press({ key: 'End' });
  assert.equal(document.activeElement.id, 'copy');
  // A chord is the browser's or the application's.
  assert.ok(!(await press({ key: 'ArrowLeft', altKey: true })).defaultPrevented);
  assert.equal(document.activeElement.id, 'copy');
  // Focus that arrives by a press makes that control the stop Tab returns to.
  await act(async () => $('italic').focus());
  assert.deepEqual(stops(), ['italic']);

  // A control that goes takes the stop with it, and the row still has one.
  await view.rerender(h(Toolbar, { label: 'Formatting' }, h(Button, { id: 'copy' }, 'Copy'), h(Button, { id: 'paste' }, 'Paste')));
  assert.deepEqual(stops(), ['copy']);
  assert.ok(!bar.hasAttribute('data-floating'));
  await view.unmount();
});

await it('A panel inside a toolbar is left to itself, and the documented pattern closes it and returns focus', async () => {
  const { useState, useRef, useEffect } = React;
  // The pattern of the README, line for line.
  function TextSettings() {
    const [open, setOpen] = useState(false);
    const holder = useRef(null);
    useEffect(() => {
      if (!open) return;
      const away = (event) => {
        if (!holder.current?.contains(event.target)) setOpen(false);
      };
      const escape = (event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        if (holder.current?.querySelector('[data-toolbar-panel]')?.contains(document.activeElement)) {
          document.getElementById('text-settings-button')?.focus();
        }
        setOpen(false);
      };
      document.addEventListener('pointerdown', away);
      document.addEventListener('keydown', escape, true);
      return () => {
        document.removeEventListener('pointerdown', away);
        document.removeEventListener('keydown', escape, true);
      };
    }, [open]);
    return h('div', { ref: holder },
      h(Button, { id: 'text-settings-button', variant: 'quiet', 'aria-haspopup': 'dialog', 'aria-expanded': open, 'aria-controls': open ? 'text-settings' : undefined, onClick: () => setOpen(!open) }, 'Aa'),
      open
        ? h('div', { id: 'text-settings', role: 'dialog', 'aria-label': 'Font and size', 'data-toolbar-panel': '' },
            h('button', { id: 'serif' }, 'Serif'),
            h('button', { id: 'sans' }, 'Sans'),
            h('select', { id: 'size', 'aria-label': 'Size' }, h('option', null, '12'), h('option', null, '14')))
        : null,
    );
  }
  const view = await mount(
    h('div', null,
      h(Toolbar, { label: 'Formatting', floating: true },
        h(ToggleButton, { id: 'bold', label: 'Bold', pressed: false }, h('svg')),
        h(TextSettings),
        h(ToggleButton, { id: 'italic', label: 'Italic', pressed: false }, h('svg')),
      ),
      h('button', { id: 'outside' }, 'Outside'),
    ),
  );
  const $ = (id) => document.getElementById(id);
  const bar = view.container.querySelector('[role="toolbar"]');
  // The row's stops: its own controls. The panel's keep the tab order the browser gives them (no tabindex written).
  const stops = () => [...bar.querySelectorAll('button, select')].filter((el) => el.tabIndex === 0 && !el.closest('[data-toolbar-panel]')).map((el) => el.id);
  const press = async (init) => {
    let event;
    await act(async () => {
      event = key(document.activeElement, init);
    });
    return event;
  };

  // Closed: the row has its one stop, on the first control, and the disclosure button is a control of the row.
  assert.deepEqual(stops(), ['bold']);
  assert.equal($('text-settings-button').getAttribute('aria-expanded'), 'false');
  assert.ok(!$('text-settings-button').hasAttribute('aria-controls'), 'a button named a panel that is not there');
  // Open: the button says what it opens, and the panel's controls are not the row's.
  await act(async () => $('text-settings-button').click());
  assert.equal($('text-settings-button').getAttribute('aria-expanded'), 'true');
  assert.equal($('text-settings-button').getAttribute('aria-controls'), 'text-settings');
  assert.equal($('text-settings').getAttribute('role'), 'dialog');
  assert.equal($('text-settings').getAttribute('aria-label'), 'Font and size');
  assert.ok(!$('text-settings').hasAttribute('aria-modal'), 'a panel that takes no focus trap claims to be modal');
  assert.deepEqual(stops(), ['bold'], 'the panel\'s controls became stops of the row');
  for (const id of ['serif', 'sans', 'size']) assert.ok(!$(id).hasAttribute('tabindex'), `the row set a tabindex on ${id}, a control of the panel`);
  // The row's arrow keys go round the row without entering the panel.
  $('bold').focus();
  await press({ key: 'ArrowRight' });
  assert.equal(document.activeElement.id, 'text-settings-button');
  await press({ key: 'ArrowRight' });
  assert.equal(document.activeElement.id, 'italic', 'the row went into the open panel');
  await press({ key: 'ArrowLeft' });
  assert.equal(document.activeElement.id, 'text-settings-button');
  // Inside the panel the arrow keys and Home and End are the panel's: the row takes none of them.
  await act(async () => $('serif').focus());
  assert.deepEqual(stops(), ['text-settings-button'], 'focus in the panel moved the row\'s stop');
  for (const init of [{ key: 'ArrowRight' }, { key: 'ArrowLeft' }, { key: 'Home' }, { key: 'End' }]) {
    assert.ok(!(await press(init)).defaultPrevented, `the toolbar took ${init.key} from a control in its panel`);
    assert.equal(document.activeElement.id, 'serif');
  }
  // Escape from inside the panel closes it and puts focus back on the button; it is not left for a dialog behind.
  const escape = await press({ key: 'Escape' });
  assert.ok(escape.defaultPrevented);
  assert.ok(!$('text-settings'), 'Escape did not close the panel');
  assert.equal(document.activeElement.id, 'text-settings-button', 'focus did not return to the button that opened the panel');
  assert.equal($('text-settings-button').getAttribute('aria-expanded'), 'false');
  // Escape from the text, with the panel open and focus elsewhere, closes it and leaves focus where it was.
  await act(async () => $('text-settings-button').click());
  await act(async () => $('outside').focus());
  await press({ key: 'Escape' });
  assert.ok(!$('text-settings'));
  assert.equal(document.activeElement.id, 'outside', 'Escape took focus from where it was');
  // A press outside closes it; a press inside does not.
  await act(async () => $('text-settings-button').click());
  await act(async () => $('serif').dispatchEvent(new window.Event('pointerdown', { bubbles: true })));
  assert.ok($('text-settings'), 'a press inside the panel closed it');
  await act(async () => $('outside').dispatchEvent(new window.Event('pointerdown', { bubbles: true })));
  assert.ok(!$('text-settings'), 'a press outside left the panel open');
  await view.unmount();
});

await it('MenuButton opens a menu, moves through it with the arrow keys, and returns focus', async () => {
  const ran = [];
  const items = [
    { label: 'Add row above', onSelect: () => ran.push('above') },
    { label: 'Add row below', onSelect: () => ran.push('below') },
    { label: 'Split cell', onSelect: () => ran.push('split'), disabled: true, separatorBefore: true },
    { label: 'Delete row', onSelect: () => ran.push(`delete, focus on ${document.activeElement?.id}`) },
  ];
  const view = await mount(
    h('div', null,
      h(Toolbar, { label: 'Table' }, h(MenuButton, { id: 'table-actions', label: 'Table', items }), h(Button, { id: 'beside' }, 'Beside')),
      h('button', { id: 'outside' }, 'Outside'),
    ),
  );
  const wrapper = view.container.querySelector('.ekd-menu');
  const button = document.getElementById('table-actions');
  const menu = wrapper.querySelector('[role="menu"]');
  const actions = [...menu.querySelectorAll('[role="menuitem"]')];
  const isOpen = () => wrapper.hasAttribute('data-open');
  const press = async (init) => {
    let event;
    await act(async () => {
      event = key(document.activeElement, init);
    });
    return event;
  };
  const focused = () => document.activeElement?.textContent;

  assert.equal(button.getAttribute('aria-haspopup'), 'menu');
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(button.getAttribute('aria-controls'), menu.id);
  assert.equal(menu.getAttribute('aria-labelledby'), button.id);
  assert.equal(actions.length, 4);
  assert.ok(actions.every((a) => a.tabIndex === -1 && a.getAttribute('type') === 'button'), 'an action is a Tab stop');
  assert.equal(menu.querySelectorAll('[role="separator"]').length, 1);
  assert.equal(actions[2].getAttribute('aria-disabled'), 'true');
  // The actions are not the toolbar's controls: the row has two.
  assert.equal([...view.container.querySelectorAll('[role="toolbar"] button')].filter((b) => b.tabIndex === 0).length, 1);

  // A press opens it on the first action.
  await act(async () => button.click());
  assert.ok(isOpen() && button.getAttribute('aria-expanded') === 'true');
  assert.equal(focused(), 'Add row above');
  // Down and Up move and wrap; Home and End go to the ends. None reaches the toolbar.
  await press({ key: 'ArrowDown' });
  assert.equal(focused(), 'Add row below');
  await press({ key: 'ArrowUp' });
  await press({ key: 'ArrowUp' });
  assert.equal(focused(), 'Delete row', 'Up did not wrap to the last action');
  await press({ key: 'ArrowDown' });
  assert.equal(focused(), 'Add row above', 'Down did not wrap to the first action');
  await press({ key: 'End' });
  assert.equal(focused(), 'Delete row', 'End went to the end of the toolbar');
  await press({ key: 'Home' });
  assert.equal(focused(), 'Add row above');
  await press({ key: 'ArrowRight' });
  assert.equal(focused(), 'Add row above', 'the toolbar moved focus out of an open menu');

  // Escape closes it and puts focus back on the button.
  const escape = await press({ key: 'Escape' });
  assert.ok(escape.defaultPrevented, 'Escape went on to whatever encloses the menu');
  assert.ok(!isOpen() && document.activeElement === button, 'Escape did not return focus to the button');

  // Down opens it on the first action and Up on the last.
  await press({ key: 'ArrowUp' });
  assert.ok(isOpen());
  assert.equal(focused(), 'Delete row');
  // An action closes the menu and returns focus before it runs.
  await act(async () => document.activeElement.click());
  assert.deepEqual(ran, ['delete, focus on table-actions']);
  assert.ok(!isOpen());

  // An unavailable action takes focus and does not run.
  await press({ key: 'ArrowDown' });
  await press({ key: 'ArrowDown' });
  await press({ key: 'ArrowDown' });
  assert.equal(focused(), 'Split cell', 'an unavailable action was skipped, so the list changes shape');
  await act(async () => document.activeElement.click());
  assert.equal(ran.length, 1, 'an unavailable action ran');
  assert.ok(isOpen());

  // Tab is not taken, and the menu goes.
  assert.ok(!(await press({ key: 'Tab' })).defaultPrevented, 'the menu trapped Tab');
  assert.ok(!isOpen());

  // A press outside closes it, and so does focus that goes elsewhere.
  await act(async () => button.click());
  await act(async () => document.getElementById('outside').dispatchEvent(new window.Event('pointerdown', { bubbles: true })));
  assert.ok(!isOpen(), 'a press outside left the menu open');
  await act(async () => button.click());
  await act(async () => document.getElementById('outside').focus());
  assert.ok(!isOpen(), 'the menu outlived its focus');
  // A second press on the button closes what the first opened.
  await act(async () => button.click());
  await act(async () => button.click());
  assert.ok(!isOpen());
  await view.unmount();
});

await it('placeMenu hangs the list from the button\'s edge, under it where it fits, above it where it does not, clear of the bars', async () => {
  const { placeMenu } = await import('../dist/src/components/menuPlacement.js');
  const view = { width: 1000, height: 800 };
  const trigger = (left, top) => ({ x: left, y: top, width: 100, height: 40 });
  const size = { width: 220, height: 200 };
  const place = (extra) => placeMenu({ trigger: trigger(400, 100), size, viewport: view, bars: [], align: 'start', ...extra });
  // Under the start edge, 6px away, where it fits.
  assert.deepEqual(place(), { x: 400, y: 146, placement: 'below', maxHeight: null });
  // The end edge, for a button at the end of a bar.
  assert.equal(place({ align: 'end' }).x, 400 + 100 - 220, 'the list does not end where the button ends');
  // Right to left: the start edge is the right one.
  assert.equal(place({ rtl: true }).x, 400 + 100 - 220);
  assert.equal(place({ rtl: true, align: 'end' }).x, 400);
  // Held 16px from the window's edge, either way.
  assert.equal(place({ trigger: trigger(950, 100) }).x, 1000 - 16 - 220, 'a list at the end of a line left the window');
  assert.equal(place({ trigger: trigger(0, 100), align: 'end' }).x, 16);
  // No room below: above it, 6px away.
  const low = place({ trigger: trigger(400, 700) });
  assert.equal(low.placement, 'above');
  assert.equal(low.y, 700 - 6 - 200);
  // Neither side has room for all of it: the side with more, held to it, and scrolling.
  const tall = place({ size: { width: 220, height: 900 }, trigger: trigger(400, 300) });
  assert.ok(tall.maxHeight !== null && tall.maxHeight < 900, 'a list taller than the window was not held');
  assert.ok(tall.y >= 16 && tall.y + tall.maxHeight <= 800 - 16);
  // A bar docked at the foot (a status line, 32px high): the list stays clear of it, 4px away.
  const foot = place({ trigger: trigger(400, 520), bars: [{ top: 768, bottom: 800 }] });
  assert.equal(foot.placement, 'above', 'the list opened under a button where the status line stands');
  const crowded = place({ trigger: trigger(400, 500), size: { width: 220, height: 200 }, bars: [{ top: 768, bottom: 800 }] });
  assert.ok(crowded.y + 200 <= 768 - 4 || crowded.placement === 'above', 'the list is over the status line');
  // A bar at the top (a top bar 56px high): a list above the button stays 4px under it.
  const aboveBar = place({ trigger: trigger(400, 180), bars: [{ top: 0, bottom: 56 }], size: { width: 220, height: 300 } });
  assert.ok(aboveBar.placement === 'below' && aboveBar.y >= 226, 'a list opened under the top bar');
  // A bar the page keeps in the middle of the window, a sticky row not docked, is no limit.
  assert.equal(place({ bars: [{ top: 300, bottom: 340 }] }).placement, 'below');
  // At interface scale 1.5 the gap and the margins are 1.5 times as long.
  assert.equal(place({ scale: 1.5 }).y, 140 + 9);
  assert.equal(place({ scale: 1.5, trigger: trigger(950, 100) }).x, 1000 - 24 - 220);
});

await it('MenuButton: icons, choices that are told by a check, the chosen one first, the edge it hangs from, and where it is placed', async () => {
  const chosen = [];
  const items = [
    { label: 'Light', icon: icons.SunIcon, choice: 'radio', checked: false, onSelect: () => chosen.push('light') },
    { label: 'Dark', icon: icons.MoonIcon, choice: 'radio', checked: true, onSelect: () => chosen.push('dark') },
    { label: 'Follow the system', icon: icons.MonitorIcon, choice: 'radio', checked: false, onSelect: () => chosen.push('system') },
    { label: 'Delete', onSelect: () => chosen.push('delete'), separatorBefore: true },
  ];
  const getRect = window.Element.prototype.getBoundingClientRect;
  const rect = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top });
  let triggerAt = { left: 700, top: 100 };
  let listHeight = 200;
  // What the list carries when it is measured: it is measured as the stylesheet draws it, without the place or the
  // height the last placement gave it, or a second opening measures the first one's.
  // A placement takes the list's size and then reads the button, so the list's last read before the button's is the
  // one it was measured by. The other reads of the list, for the focused row, are not measurements.
  const measured = [];
  let carried = null;
  window.Element.prototype.getBoundingClientRect = function fake() {
    if (this.classList?.contains('ekd-menu-list')) {
      carried = { left: this.style.left, right: this.style.right, top: this.style.top, maxBlockSize: this.style.maxBlockSize };
      return rect(0, 0, 220, listHeight);
    }
    if (this.tagName === 'BUTTON' && this.getAttribute('aria-haspopup') === 'menu') {
      if (carried) measured.push(carried);
      carried = null;
      return rect(triggerAt.left, triggerAt.top, 100, 40);
    }
    if (this.classList?.contains('ekd-menu')) return rect(triggerAt.left, triggerAt.top, 100, 40);
    if (this.id === 'status-bar') return rect(0, 640, 1000, 160);
    return rect(0, 0, 0, 0);
  };
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1000, configurable: true });
  Object.defineProperty(document.documentElement, 'clientHeight', { value: 800, configurable: true });
  const view = await mount(h('div', null, h(MenuButton, { id: 'mode', label: 'Appearance', items, align: 'end', variant: 'quiet', size: 'small' }), h('div', { id: 'status-bar' })));
  try {
    const wrapper = view.container.querySelector('.ekd-menu');
    const button = document.getElementById('mode');
    const list = wrapper.querySelector('[role="menu"]');
    const rows = [...list.querySelectorAll('button')];
    assert.equal(button.getAttribute('data-size'), 'small', 'the menu button does not pass its size on');
    assert.equal(button.getAttribute('data-variant'), 'quiet');
    assert.deepEqual(rows.map((r) => r.getAttribute('role')), ['menuitemradio', 'menuitemradio', 'menuitemradio', 'menuitem']);
    assert.deepEqual(rows.map((r) => r.getAttribute('aria-checked')), ['false', 'true', 'false', null], 'a choice is not told by aria-checked');
    assert.equal(list.getAttribute('data-align'), 'end');
    // The icon is a picture, hidden; the check is drawn for every choice, so the list is as wide whichever is chosen.
    assert.equal(rows[0].querySelectorAll('.ekd-menu-icon svg').length, 1);
    assert.equal(rows[0].querySelector('.ekd-menu-icon svg').getAttribute('aria-hidden'), 'true');
    assert.equal(rows.slice(0, 3).filter((r) => r.querySelector('.ekd-menu-check')).length, 3, 'a choice has no check');
    assert.ok(!rows[3].querySelector('.ekd-menu-check') && !rows[3].querySelector('.ekd-menu-icon'), 'an action drew an icon or a check it was not given');
    assert.equal(rows[1].querySelector('.ekd-menu-label').textContent, 'Dark');
    assert.equal(rows[1].textContent, 'Dark', 'a row\'s name has the icon or the check in it');
    // Opens on the chosen one, not the first, and is placed: hung from the end edge, 6px under the button, inside the window.
    await act(async () => button.click());
    same(document.activeElement, rows[1], 'the menu did not open on the chosen item');
    assert.equal(list.dataset.placement, 'below');
    assert.equal(list.style.left, `${(700 + 100 - 220) - 700}px`, 'the list does not end where the button ends (the offset is the wrapper\'s)');
    assert.equal(list.style.top, `${(100 + 40 + 6) - 100}px`);
    // In either direction the list stands where it was put: `right`, which a right-to-left line takes from the
    // stylesheet's start edge and which over-constrains `left`, is taken away first.
    assert.equal(list.style.right, 'auto', 'the list keeps the stylesheet\'s right, which a right-to-left line prefers to left');
    // Open, it is live; closed, it is inert, so the leaving list, which an engine may still draw, cannot be reached.
    assert.ok(!list.hasAttribute('inert'), 'an open list is inert');
    // Down moves and wraps over the chosen, the others and the action alike.
    await act(async () => { key(document.activeElement, { key: 'ArrowDown' }); });
    same(document.activeElement, rows[2]);
    await act(async () => { key(document.activeElement, { key: 'End' }); });
    same(document.activeElement, rows[3]);
    // A choice closes the menu, returns focus to the button, then runs.
    await act(async () => rows[2].click());
    assert.deepEqual(chosen, ['system']);
    // Focus is on the button in the same task, and the closed list is inert, whatever its exit does.
    same(document.activeElement, button);
    assert.ok(!wrapper.hasAttribute('data-open'));
    assert.ok(list.hasAttribute('inert'), 'a closed list can be reached while an engine still draws it leaving');
    // A list with room on neither side is held to the room it has and scrolls: its last rows can be reached.
    listHeight = 900;
    await act(async () => button.click());
    assert.ok(Number.parseFloat(list.style.maxBlockSize) > 0 && Number.parseFloat(list.style.maxBlockSize) < 800, 'a list taller than the window was not held to the room it has');
    await act(async () => key(document.activeElement, { key: 'Escape' }));
    listHeight = 200;
    // Near the foot there is no room below: it opens above.
    triggerAt = { left: 40, top: 740 };
    await act(async () => button.click());
    assert.equal(list.dataset.placement, 'above', 'the list opened under a button at the foot of the window');
    assert.equal(list.style.top, `${(740 - 6 - 200) - 740}px`);
    assert.equal(list.style.left, `${Math.max(16, 40 + 100 - 220) - 40}px`, 'a list at the start of a line left the window');
    // An open menu's trigger is the expanded one, which the stylesheet washes.
    assert.equal(button.getAttribute('aria-expanded'), 'true');
    // A resize places it again.
    triggerAt = { left: 700, top: 100 };
    await act(async () => window.dispatchEvent(new window.Event('resize')));
    assert.equal(list.dataset.placement, 'below', 'a resize left the list where it was');
    await act(async () => key(document.activeElement, { key: 'Escape' }));
    same(document.activeElement, button);
    // A bar the page keeps at the foot (a status line, 160px of it here): the window has room under the button, 446 to
    // 646 against 800, and the list still opens above, because the bar begins at 640. Without the bar it is below.
    triggerAt = { left: 700, top: 400 };
    await act(async () => button.click());
    assert.equal(list.dataset.placement, 'below', 'a bar nobody marked kept the list from opening below');
    await act(async () => key(document.activeElement, { key: 'Escape' }));
    document.getElementById('status-bar').setAttribute('data-page-bar', '');
    await act(async () => button.click());
    assert.equal(list.dataset.placement, 'above', 'the list opened over a bar the page marks data-page-bar');
    await act(async () => key(document.activeElement, { key: 'Escape' }));
    assert.ok(measured.length > 4, 'the list was not measured as often as it was placed');
    for (const [index, seen] of measured.entries()) {
      assert.deepEqual(seen, { left: '', right: '', top: '', maxBlockSize: '' }, `measurement ${index + 1} of the list carried the last placement's ${JSON.stringify(seen)}`);
    }
  } finally {
    window.Element.prototype.getBoundingClientRect = getRect;
    delete document.documentElement.clientWidth;
    delete document.documentElement.clientHeight;
    await view.unmount();
  }
});

await it('MenuButton with an icon alone is named by its label, shows it in a tooltip that goes when the list opens, and has no chevron', async () => {
  const clock = fakeClock();
  let keyboard = true;
  const matches = window.Element.prototype.matches;
  window.Element.prototype.matches = function patched(selector) {
    if (selector === ':focus-visible') return keyboard && document.activeElement === this;
    return matches.call(this, selector);
  };
  const ran = [];
  const items = [{ label: 'Account settings', onSelect: () => ran.push('settings') }, { label: 'Sign out', onSelect: () => ran.push('out') }];
  const view = await mount(h('div', null,
    h(MenuButton, { id: 'account', iconOnly: true, icon: icons.SettingsIcon, label: 'Account', items, align: 'end', variant: 'quiet' }),
    h(MenuButton, { id: 'words', icon: icons.SettingsIcon, label: 'Account words', items }),
    h(MenuButton, { id: 'plain', label: 'Plain', items }),
    h(MenuButton, { id: 'small-only', iconOnly: true, icon: icons.SettingsIcon, label: 'Small', items, size: 'small' }),
    h(MenuButton, { id: 'small-words', icon: icons.SettingsIcon, label: 'Small words', items, size: 'small' }),
    h(Button, { id: 'small-plain', icon: icons.SettingsIcon, label: 'Small plain', size: 'small' })));
  try {
    const $ = (id) => document.getElementById(id);
    // The prototype's icon-only menu trigger is the small square with a 16px icon (it asks 18 and draws 15.75); its
    // labelled small button's icon is 14, and so is any other small icon-only button's, which this does not change.
    assert.equal($('small-only').querySelector('svg').getAttribute('width'), '16', 'the small icon-only menu trigger does not draw the 16px icon');
    assert.equal($('small-words').querySelector('svg').getAttribute('width'), '14', 'a small menu button with words draws a 16px icon');
    assert.equal($('small-plain').querySelector('svg').getAttribute('width'), '14', 'the menu\'s 16px icon reached a small icon-only Button that is not a menu trigger');
    const only = $('account');
    // Button's own icon-only form: named by the label, a square, the icon and nothing after it.
    assert.equal(only.getAttribute('aria-label'), 'Account');
    assert.equal(only.getAttribute('data-icon-only'), '');
    assert.equal(only.querySelectorAll('svg').length, 1, 'an icon-only menu button draws a chevron');
    assert.equal(only.textContent, '');
    assert.equal(only.getAttribute('aria-haspopup'), 'menu');
    assert.equal(only.getAttribute('aria-controls'), 'account-menu');
    assert.equal(only.getAttribute('data-variant'), 'quiet');
    const wrapper = only.closest('.ekd-tooltip');
    assert.ok(wrapper, 'the icon-only trigger is not in the tooltip that repeats its name');
    assert.equal(wrapper.querySelector('[role="tooltip"]').textContent, 'Account');
    // A trigger with words keeps its chevron, and the icon before them.
    assert.equal($('words').querySelectorAll('svg').length, 2);
    assert.ok($('words').hasAttribute('data-leading-icon'));
    assert.ok(!$('words').closest('.ekd-tooltip'), 'a button with words has a tooltip');
    assert.equal($('plain').querySelectorAll('svg').length, 1);
    // The tip shows on keyboard focus and goes when the list opens, which returns focus to the button on Escape.
    await act(async () => only.focus());
    assert.ok(wrapper.hasAttribute('data-open'), 'keyboard focus did not show the name');
    await act(async () => only.click());
    assert.equal(only.getAttribute('aria-expanded'), 'true');
    assert.ok(!wrapper.hasAttribute('data-open'), 'the tooltip stayed over the list the button opened');
    const list = $('account-menu');
    assert.equal(list.closest('.ekd-menu').hasAttribute('data-open'), true);
    assert.equal(document.activeElement.textContent, 'Account settings');
    // The pointer goes away and comes back, and rests: the button says its list is open, and the name stays down.
    await pointerOn(wrapper, 'pointerout');
    await pointerOn(wrapper, 'pointerover');
    await clock.tick(400);
    assert.ok(!wrapper.hasAttribute('data-open'), 'a resting pointer showed the tooltip over the open list');
    await act(async () => only.focus());
    assert.equal(only.getAttribute('aria-expanded'), 'true');
    assert.ok(!wrapper.hasAttribute('data-open'), 'keyboard focus showed the tooltip over the open list');
    await act(async () => list.querySelector('button').focus());
    await pointerOn(wrapper, 'pointerout');
    await clock.tick(1000);
    // The list closes and focus comes back in one act: the name shows again.
    await act(async () => { key(document.activeElement, { key: 'Escape' }); });
    same(document.activeElement, only, 'Escape did not return focus to the icon-only button, which the tooltip wraps');
    assert.ok(wrapper.hasAttribute('data-open'), 'the name does not show on the button focus came back to');
    // Down from the button opens it; choosing runs the action after focus is back.
    await act(async () => { key(only, { key: 'ArrowDown' }); });
    await act(async () => document.activeElement.click());
    assert.deepEqual(ran, ['settings']);
    same(document.activeElement, only);
  } finally {
    window.Element.prototype.matches = matches;
    clock.restore();
    await view.unmount();
  }
});

await it('SyncStatus has three states, and is announced when it settles and not when it flips', async () => {
  let verified = 0;
  const status = (state, label, extra) => h(SyncStatus, { state, label, announceAfterMs: 100, onClick: () => verified++, ...extra });
  const clock = fakeClock();
  const wait = (ms) => clock.tick(ms);
  const view = await mount(status('synced', 'Saved'));
  const root = view.container.querySelector('.ekd-sync');
  const live = root.querySelector('[role="status"]');
  const control = () => root.querySelector('.ekd-sync-control');

  assert.equal(root.getAttribute('data-state'), 'synced');
  // A button, named by its words; the mark is decoration beside them.
  assert.equal(control().tagName, 'BUTTON');
  assert.equal(control().getAttribute('type'), 'button');
  assert.equal(control().textContent, 'Saved');
  assert.equal(control().querySelector('svg')?.getAttribute('aria-hidden'), 'true');
  assert.ok(!control().hasAttribute('aria-label'));
  await act(async () => control().click());
  assert.equal(verified, 1);
  // The state a document opens in is not announced.
  assert.ok(!live.hasAttribute('aria-live'), 'aria-live restates the role');
  assert.equal(live.textContent, '');
  assert.ok(!control().contains(live), 'the live region is inside the button it would rename');

  // Typing: syncing and back inside the interval. The page follows; nothing is said.
  const marks = new Set([control().querySelector('svg').innerHTML]);
  await view.rerender(status('syncing', 'Saving'));
  assert.equal(root.getAttribute('data-state'), 'syncing');
  assert.equal(control().textContent, 'Saving');
  marks.add(control().querySelector('svg').innerHTML);
  await wait(20);
  await view.rerender(status('synced', 'Saved'));
  await wait(120);
  assert.equal(live.textContent, '', 'a save that completed at once was announced');

  // A state that stands is announced, once, and so is the way out of it.
  await view.rerender(status('error', 'Not connected. Editing is paused.'));
  marks.add(control().querySelector('svg').innerHTML);
  assert.equal(marks.size, 3, 'two states share a mark, so one of them is carried by colour');
  assert.equal(live.textContent, '', 'the announcement did not wait for the state to settle');
  await wait(120);
  assert.equal(live.textContent, 'Not connected. Editing is paused.');
  // Reconnecting is the syncing state with its own words.
  await view.rerender(status('syncing', 'Reconnecting'));
  await wait(120);
  assert.equal(live.textContent, 'Reconnecting');
  await view.rerender(status('synced', 'Saved'));
  await wait(120);
  assert.equal(live.textContent, 'Saved');

  // With nothing to do it is text, not a control.
  await view.rerender(h(SyncStatus, { state: 'synced', label: 'Saved' }));
  assert.equal(control().tagName, 'SPAN');
  assert.ok(!control().hasAttribute('tabindex') && !control().hasAttribute('role'));
  await view.unmount();
  clock.restore();
});

// --- The avatar -----------------------------------------------------------------
// A person as a picture, and the people who have a document open as a list.
// The letters, the name a screen reader hears, and the colour are each held
// here, because each can be wrong while the picture still draws.
await it('avatarInitials cuts a name by grapheme, in any script', () => {
  assert.equal(avatarInitials('Maria Papadopoulou'), 'MP');
  assert.equal(avatarInitials('Μαρία Παπαδοπούλου'), 'ΜΠ', 'Greek');
  assert.equal(avatarInitials('ηλίας ράπτης'), 'ΗΡ', 'a lower-case Greek name is capitalised');
  assert.equal(avatarInitials('Jean-Luc Picard'), 'JP', 'the first and the last word, not the first two');
  assert.equal(avatarInitials('Ada Augusta King Lovelace'), 'AL');
  assert.equal(avatarInitials('Madonna'), 'M', 'one word is one letter');
  assert.equal(avatarInitials('  Ada   Lovelace '), 'AL', 'space around and inside is not a word');
  assert.equal(avatarInitials(''), '');
  assert.equal(avatarInitials(' \n\t '), '');
  // A grapheme is more than a code unit and more than a code point.
  assert.equal(avatarInitials('Émile Zola'), 'ÉZ');
  assert.equal(avatarInitials('Émile Zola'), 'ÉZ', 'a letter keeps its combining accent');
  assert.equal(avatarInitials('\u{1D49C}da Ng'), '\u{1D49C}N', 'a letter outside the BMP is not cut into surrogates');
  assert.equal(avatarInitials('👩‍💻 Ada'), '👩‍💻A', 'a joined emoji is one character');
  assert.equal(avatarInitials('🇬🇷 Ada'), '🇬🇷A', 'a flag is one character');
  assert.equal(avatarInitials('ΑΘΗΝΑ'), 'Α');
});

await it('Avatar is named or decorative, draws its slot, and its letters or its image', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const root = (view) => view.container.firstElementChild;

  // Alone: an image with a name. The letters inside it are not read as well.
  let view = await mount(h(Avatar, { name: 'Maria Papadopoulou', collaboratorSlot: 3, label: 'Maria Papadopoulou' }));
  assert.equal(root(view).getAttribute('role'), 'img');
  assert.equal(root(view).getAttribute('aria-label'), 'Maria Papadopoulou');
  assert.ok(!root(view).hasAttribute('aria-hidden'));
  assert.equal(root(view).textContent, 'MP');
  assert.equal(root(view).className, 'ekd-avatar ekd-avatar-slot-3');
  await view.unmount();

  // Beside a name, or in a stack: hidden from a screen reader, no name, no role.
  view = await mount(h(Avatar, { name: 'Μαρία Παπαδοπούλου', collaboratorSlot: 10, size: 'lg', decorative: true, id: 'a', className: 'mine' }));
  assert.equal(root(view).getAttribute('aria-hidden'), 'true');
  assert.ok(!root(view).hasAttribute('role') && !root(view).hasAttribute('aria-label'));
  assert.equal(root(view).textContent, 'ΜΠ');
  assert.equal(root(view).className, 'ekd-avatar ekd-avatar--lg ekd-avatar-slot-10 mine');
  assert.equal(root(view).id, 'a', 'other attributes pass through');
  assert.ok(!root(view).hasAttribute('tabindex'), 'a picture is not a Tab stop');
  await view.unmount();

  // Sizes: medium is the default and has no modifier, the other two have one.
  view = await mount(h('div', null,
    h(Avatar, { initials: 'A', collaboratorSlot: 1, decorative: true }),
    h(Avatar, { initials: 'B', collaboratorSlot: 1, decorative: true, size: 'sm' }),
    h(Avatar, { initials: 'C', collaboratorSlot: 1, decorative: true, size: 'md' })));
  assert.deepEqual([...view.container.querySelectorAll('.ekd-avatar')].map((el) => el.className),
    ['ekd-avatar ekd-avatar-slot-1', 'ekd-avatar ekd-avatar--sm ekd-avatar-slot-1', 'ekd-avatar ekd-avatar-slot-1']);
  await view.unmount();

  // The letters: the caller's initials, cut to two graphemes; the name's when
  // there are none, or they are empty.
  const letters = (props) => renderToStaticMarkup(h(Avatar, { collaboratorSlot: 1, decorative: true, ...props }))
    .match(/<span class="ekd-avatar-letters">([^<]*)<\/span>/)[1];
  assert.equal(letters({ initials: 'ΜΠ' }), 'ΜΠ');
  assert.equal(letters({ initials: 'ΜΠΧΩ' }), 'ΜΠ', 'initials are cut to two');
  assert.equal(letters({ initials: 'ÉŹQ' }), 'ÉŹ', 'by grapheme');
  assert.equal(letters({ initials: 'x', name: 'Ada Lovelace' }), 'x', 'the caller\'s initials are not capitalised or replaced');
  assert.equal(letters({ initials: '', name: 'Ada Lovelace' }), 'AL');
  assert.equal(letters({ initials: '  ', name: 'Ada Lovelace' }), 'AL');
  assert.equal(letters({ name: 'Ada Lovelace' }), 'AL');

  // A slot outside the ten has no colour, and is refused rather than drawn.
  for (const slot of [0, 11, -1, 1.5, NaN, undefined, '3']) {
    assert.throws(
      () => renderToStaticMarkup(h(Avatar, { name: 'Ada', collaboratorSlot: slot, decorative: true })),
      (error) => error instanceof RangeError && /collaboratorSlot/.test(error.message),
      `slot ${String(slot)} was drawn`,
    );
  }
  for (let slot = 1; slot <= 10; slot++) {
    assert.match(renderToStaticMarkup(h(Avatar, { name: 'Ada', collaboratorSlot: slot, decorative: true })), new RegExp(`ekd-avatar-slot-${slot}"`));
  }

  // An image is drawn over the letters, with no alternative text of its own,
  // and the letters are what is left when it fails.
  view = await mount(h(Avatar, { name: 'Ada Lovelace', collaboratorSlot: 2, src: '/a.png', decorative: true }));
  let img = view.container.querySelector('img.ekd-avatar-image');
  assert.equal(img.getAttribute('src'), '/a.png');
  assert.equal(img.getAttribute('alt'), '', 'the picture names no one: the label or the text beside it does');
  assert.equal(root(view).querySelector('.ekd-avatar-letters').textContent, 'AL', 'the letters are not removed for an image');
  assert.ok(!img.hasAttribute('tabindex'));
  await act(async () => img.dispatchEvent(new window.Event('error')));
  assert.equal(view.container.querySelector('img'), null, 'a failed image was left on the picture');
  assert.equal(root(view).textContent, 'AL');
  // A different address is tried afresh.
  await view.rerender(h(Avatar, { name: 'Ada Lovelace', collaboratorSlot: 2, src: '/b.png', decorative: true }));
  img = view.container.querySelector('img');
  assert.equal(img?.getAttribute('src'), '/b.png', 'a new src was not tried after the last one failed');
  await view.rerender(h(Avatar, { name: 'Ada Lovelace', collaboratorSlot: 2, decorative: true }));
  assert.equal(view.container.querySelector('img'), null);
  await view.unmount();
  // Without a document, as a server renders it.
  assert.ok(renderToStaticMarkup(h(Avatar, { name: 'Ada', collaboratorSlot: 1, src: '/a.png', decorative: true })).includes('<img'));
});

await it('AvatarStack is a named list whose items say who and in what role, and are not focusable', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const people = [
    { id: 'u1', name: 'Maria Papadopoulou', role: 'Editor', collaboratorSlot: 1, you: 'you' },
    { id: 'u2', name: 'Nikos Georgiou', role: 'Viewer', collaboratorSlot: 2 },
    { id: 'u3', name: 'Ελένη Δήμου', collaboratorSlot: 3 },
    { id: 'u4', name: 'Sam Lee', role: 'Editor', collaboratorSlot: 4, initials: 'SL' },
    { id: 'u5', name: 'Ana Ruiz', role: 'Viewer', collaboratorSlot: 5 },
    { id: 'u6', name: 'Tom Kay', role: 'Viewer', collaboratorSlot: 6 },
    { id: 'u7', name: 'Una Fox', role: 'Viewer', collaboratorSlot: 7 },
  ];
  const calls = [];
  const more = (n) => {
    calls.push(n);
    return n === 1 ? 'and 1 more person' : `and ${n} more people`;
  };
  const stack = (props) => h(AvatarStack, { label: 'People in this document', people, more, ...props });

  const view = await mount(stack({ id: 'who', className: 'mine' }));
  const list = view.container.querySelector('ul');
  assert.equal(view.container.children.length, 1);
  assert.equal(list.getAttribute('role'), 'list', 'Safari drops the list when its markers are removed');
  assert.equal(list.getAttribute('aria-label'), 'People in this document');
  assert.equal(list.id, 'who');
  assert.equal(list.className, 'ekd-avatar-stack mine');

  // Four people and the count of the other three, in the order given.
  const items = [...list.children];
  assert.ok(items.every((li) => li.tagName === 'LI' && li.className === 'ekd-avatar-stack-item'));
  assert.equal(items.length, 5);
  const said = (li) => li.querySelector('.ekd-avatar-text').textContent;
  assert.deepEqual(items.map(said), [
    'Maria Papadopoulou (you), Editor',
    'Nikos Georgiou, Viewer',
    'Ελένη Δήμου',
    'Sam Lee, Editor',
    'and 3 more people',
  ]);
  assert.deepEqual(calls.slice(-1), [3]);

  // Every picture is hidden from a screen reader: the text beside it is the
  // name, and a screen reader that read both would say it twice. The hidden
  // words are inside their own item, which is what contains them.
  for (const li of items) {
    assert.equal(li.querySelector('.ekd-avatar').getAttribute('aria-hidden'), 'true');
    assert.ok(li.querySelector('.ekd-avatar-text'), 'an item has no words');
    assert.equal(li.querySelectorAll('.ekd-avatar-text').length, 1);
    assert.ok(li.querySelector('.ekd-avatar-text').parentElement === li, 'the hidden words are not a child of their item');
  }
  assert.deepEqual(
    items.slice(0, 4).map((li) => li.querySelector('.ekd-avatar-letters').textContent),
    ['MP', 'NG', 'ΕΔ', 'SL'], 'letters: derived, derived, Greek, given',
  );
  assert.deepEqual(
    items.slice(0, 4).map((li) => /ekd-avatar-slot-(\d+)/.exec(li.querySelector('.ekd-avatar').className)[1]),
    ['1', '2', '3', '4'],
  );
  // The count is drawn and not read; its words are the application's.
  const last = items[4];
  assert.equal(last.querySelector('.ekd-avatar-letters').textContent, '+3');
  assert.equal(last.querySelector('.ekd-avatar').getAttribute('aria-hidden'), 'true');
  assert.ok(!/ekd-avatar-slot/.test(last.querySelector('.ekd-avatar').className), 'the count took a person\'s colour');

  // The reader is marked by the application's word, in the text and in a
  // hook for the ring. No one else is.
  assert.equal(items[0].getAttribute('data-you'), 'true');
  assert.deepEqual(items.slice(1).map((li) => li.hasAttribute('data-you')), [false, false, false, false]);

  // Nothing in it is a control: read in order, as a list, with no Tab stop.
  assert.equal(list.querySelectorAll('a, button, input, select, textarea, [tabindex], [role="button"], [role="link"]').length, 0);
  // And the one accessible name is the list's: nothing inside is named in a
  // way that would repeat it.
  assert.equal(list.querySelectorAll('[aria-label], [aria-labelledby], img, [role="img"]').length, 0);

  // A smaller picture is a modifier on every picture, the count's included.
  await view.rerender(stack({ size: 'sm' }));
  assert.ok([...view.container.querySelectorAll('.ekd-avatar')].every((el) => el.classList.contains('ekd-avatar--sm')));
  assert.ok(view.container.querySelector('ul').classList.contains('ekd-avatar-stack--sm'), 'the small stack has the small overlap');
  await view.rerender(stack({ size: 'lg' }));
  assert.ok([...view.container.querySelectorAll('.ekd-avatar')].every((el) => el.classList.contains('ekd-avatar--lg')));
  assert.equal(view.container.querySelector('ul').className, 'ekd-avatar-stack');

  // `max` is how many people are drawn; the rest are counted, in the words
  // of the application, and `more` is asked only when someone is not drawn.
  const texts = (props) => {
    calls.length = 0;
    const html = renderToStaticMarkup(stack(props));
    return { html, said: [...html.matchAll(/<span class="ekd-avatar-text">([^<]*)<\/span>/g)].map((m) => m[1]) };
  };
  assert.equal(texts({ max: 2 }).said.length, 3);
  assert.deepEqual(calls, [5]);
  assert.match(texts({ max: 2 }).said[2], /and 5 more people/);
  assert.equal(texts({ max: 6 }).said.slice(-1)[0], 'and 1 more person', 'the count of one is the application\'s to word');
  assert.deepEqual(texts({ max: 7 }).said.length, 7);
  assert.deepEqual(calls, [], 'the words for the others were asked for when no one was left out');
  assert.equal(texts({ max: 100 }).said.length, 7);
  assert.equal(texts({ max: Infinity }).said.length, 7);
  assert.equal(texts({ max: 0 }).said.length, 1, 'max 0 is the count alone');
  assert.deepEqual(texts({ max: 2.9 }).said.length, 3, 'max is a whole number of people');
  assert.equal(texts({}).said.length, 5, 'the default is four');
  assert.equal(texts({ max: NaN }).said.length, 5, 'NaN is not a maximum');
  assert.equal(texts({ max: -3 }).said.length, 5, 'a negative maximum is not one');
  // And what is not drawn is not read: a person past the maximum is not in the list.
  assert.ok(!texts({ max: 2 }).html.includes('Sam Lee'));

  // One person, and none. An empty list is not announced as a list of nothing.
  assert.equal(texts({ people: [people[1]] }).said.length, 1);
  assert.equal(renderToStaticMarkup(stack({ people: [] })), '');
  // A role is absent without a comma, and `you` without a role is not followed by one.
  const only = texts({ people: [{ id: 'a', name: 'Ada', collaboratorSlot: 1, you: 'you' }, { id: 'b', name: 'Bo', collaboratorSlot: 2 }] }).said;
  assert.deepEqual(only, ['Ada (you)', 'Bo']);
  await view.unmount();

  // A slot outside the ten is the application's fault, and the stack says so.
  assert.throws(
    () => renderToStaticMarkup(stack({ people: [{ id: 'x', name: 'Ada', collaboratorSlot: 11 }] })),
    RangeError,
  );

  // A picture is the person's own, and a failed one is not the stack's concern.
  const shown = await mount(stack({ people: [{ id: 'p', name: 'Ada Lovelace', collaboratorSlot: 2, src: '/a.png' }] }));
  assert.equal(shown.container.querySelector('.ekd-avatar img').getAttribute('src'), '/a.png');
  assert.equal(shown.container.querySelector('.ekd-avatar img').getAttribute('alt'), '');
  assert.equal(shown.container.querySelector('li').textContent, 'ALAda Lovelace');
  await shown.unmount();
});

await it('The avatar is typed so that an unnamed picture, a missing colour and a mute stack do not compile', async () => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const tsc = spawnSync(
    process.execPath,
    [
      'node_modules/typescript/bin/tsc', '--noEmit', '--strict', '--skipLibCheck', '--jsx', 'react-jsx',
      '--module', 'esnext', '--moduleResolution', 'bundler', '--target', 'es2022', '--lib', 'es2022,dom',
      'scripts/fixtures/avatar-types.tsx',
    ],
    { cwd: root, encoding: 'utf8' },
  );
  assert.equal(tsc.status, 0, `scripts/fixtures/avatar-types.tsx does not compile:\n${tsc.stdout}${tsc.stderr}`);
});

await it('avatar.css maps each slot to its own colour and ink, keeps its ring, wraps, and holds nothing that moves', async () => {
  const { readFileSync } = await import('node:fs');
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const css = strip(unscaleCss(readFileSync(new URL('../dist/styles/avatar.css', import.meta.url), 'utf8')));
  const block = (selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1];
  };

  // Ten slots, each mapped to its own two tokens and to no other: a rule that
  // named slot 7's ink for slot 6 would draw, and would pass nothing that is
  // measured about the pair it actually drew.
  const slotRules = [...css.matchAll(/\.ekd-avatar-slot-(\d+)\s*\{([^}]*)\}/g)];
  assert.deepEqual(slotRules.map((m) => Number(m[1])), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'avatar.css does not map slots 1 to 10, once each');
  for (const [, n, body] of slotRules) {
    assert.match(body, new RegExp(`--ekd-avatar-solid:\\s*var\\(--collab-${n}\\);`), `slot ${n} is not on --collab-${n}`);
    assert.match(body, new RegExp(`--ekd-avatar-ink:\\s*var\\(--collab-${n}-ink\\);`), `slot ${n} is not in --collab-${n}-ink`);
  }

  // And each of those pairs is one `check:contrast` measures, at its threshold.
  const pairs = JSON.parse(
    spawnSync(process.execPath, ['scripts/check-contrast.mjs', '--pairs'], { cwd: root, encoding: 'utf8' }).stdout,
  );
  const threshold = (fg, bg) => pairs.find(([a, b]) => a === fg && b === bg)?.[2];
  for (let n = 1; n <= 10; n++) {
    assert.ok(threshold(`collab-${n}-ink`, `collab-${n}`) >= 4.5, `check:contrast does not hold the initials of slot ${n} at 4.5:1`);
    assert.ok(threshold(`collab-${n}`, 'bg-surface') >= 3, `check:contrast does not hold slot ${n} against the ring`);
    assert.ok(threshold(`collab-${n}`, 'bg-canvas') >= 3, `check:contrast does not hold slot ${n} against the canvas`);
  }
  // The neutral count, and the ring that marks the reader.
  assert.ok(threshold('fg-1', 'bg-surface-2') >= 4.5, 'the count\'s pair is not measured');
  assert.ok(threshold('fg-1', 'bg-surface') >= 4.5, 'the reader\'s ring is not measured');

  // The picture: a minimum that grows with its letters, a square, the sans
  // (the serif has no Greek), tokens for its ring, and no shadow for it.
  const picture = block('.ekd-avatar');
  assert.ok(picture, 'avatar.css has no rule for a picture');
  assert.match(picture, /min-inline-size:\s*var\(--ekd-avatar-size\)/, 'the circle is a fixed size, and cuts the letters of a reader who raised the text size');
  assert.ok(!/(?:^|[;\s])(?:inline-size|width|block-size|height)\s*:/.test(picture), 'the circle has a fixed size');
  assert.match(picture, /aspect-ratio:\s*1;/);
  assert.match(picture, /font-family:\s*var\(--font-sans\)/, 'the letters are not in the sans, which has Greek');
  assert.match(picture, /border:\s*2px solid var\(--bg-surface\)/, 'the ring is not the border in --bg-surface');
  assert.ok(!/box-shadow/.test(css), 'the ring is a shadow, which forced colours remove');
  assert.match(picture, /border-radius:\s*var\(--radius-pill\)/);
  assert.match(picture, /overflow:\s*hidden/);
  assert.match(picture, /background:\s*var\(--ekd-avatar-solid\)/);
  assert.match(picture, /color:\s*var\(--ekd-avatar-ink\)/);
  assert.match(block('.ekd-avatar--sm'), /--ekd-avatar-size:\s*var\(--sp-6\)/);
  assert.match(picture, /--ekd-avatar-size:\s*var\(--sp-7\)/);
  assert.match(block('.ekd-avatar--lg'), /--ekd-avatar-size:\s*var\(--sp-8\)/);
  for (const sized of ['.ekd-avatar', '.ekd-avatar--sm', '.ekd-avatar--lg']) {
    assert.match(block(sized), /font-size:\s*var\(--fs-(?:2xs|xs|sm)\)/, `${sized} has no type token`);
  }
  assert.match(block('.ekd-avatar-image'), /object-fit:\s*cover/);
  assert.match(block('.ekd-avatar-image'), /background:\s*var\(--bg-surface\)/, 'a transparent image shows the letters through');
  assert.match(css, /@media \(forced-colors: active\)\s*\{\s*\.ekd-avatar\s*\{\s*border-color:\s*CanvasText;/, 'in forced colours the circle has no edge');

  // The stack: it wraps, so ten large pictures at 320px are two lines and not
  // a scroll bar, and each item is positioned, which contains its hidden words.
  const stackRule = block('.ekd-avatar-stack');
  assert.match(stackRule, /flex-wrap:\s*wrap/);
  assert.match(stackRule, /list-style:\s*none/);
  assert.match(stackRule, /max-inline-size:\s*100%/);
  // The overlap is one number, taken by the items as a margin and by the list as
  // the padding that matches it, or the first picture is pulled out of the container.
  assert.match(stackRule, /--ekd-avatar-overlap:\s*var\(--sp-1\)/, 'the overlap is not 4px');
  assert.match(block('.ekd-avatar-stack--sm'), /--ekd-avatar-overlap:\s*calc\(var\(--sp-1\) \/ 2\)/, 'the small overlap is not 2px');
  assert.match(stackRule, /padding-inline-start:\s*var\(--ekd-avatar-overlap\)/, 'the first picture is pulled out of the container by the overlap');
  const item = block('.ekd-avatar-stack-item');
  assert.match(item, /position:\s*relative/, 'the hidden words are not contained by their item');
  assert.match(item, /margin-inline-start:\s*calc\(var\(--ekd-avatar-overlap\) \* -1\)/, 'the pictures do not overlap, or the list does not take the matching padding');
  assert.match(block('.ekd-avatar-stack-item:focus-within'), /z-index:\s*1/, 'a later picture covers the focus ring of an earlier one');
  assert.match(block('.ekd-avatar-stack-item[data-you="true"] .ekd-avatar'), /border-color:\s*var\(--fg-1\)/);
  const words = block('.ekd-avatar-text');
  assert.ok(words, 'the hidden words of an item are not hidden by this entry alone');
  for (const declaration of [/position:\s*absolute/, /width:\s*1px/, /height:\s*1px/, /overflow:\s*hidden/, /clip:\s*rect\(0, 0, 0, 0\)/]) {
    assert.match(words, declaration);
  }

  // Tokens, not literals: no colour, no font size, no font family but a token.
  assert.ok(!/#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklch)a?\(/i.test(css), 'avatar.css carries a literal colour');
  assert.ok(!/font-size:\s*[^;]*\d(?:px|pt)\b/.test(css), 'avatar.css sets a type size in pixels');
  assert.ok(!/var\([^)]*,/.test(css), 'avatar.css writes a fallback into var()');
  assert.ok(!/text-transform/.test(css), 'avatar.css applies case');
  // Nothing moves, so there is nothing to reduce; the day something does, the
  // reduced-motion query comes with it.
  if (/transition|animation/.test(css)) {
    assert.match(css, /prefers-reduced-motion:\s*reduce/, 'avatar.css moves and does not respect a request for reduced motion');
  }

  // The same rules are in the two aggregates, and the entry is exported.
  for (const entry of ['base.css', 'components.css']) {
    const shipped = strip(readFileSync(new URL(`../dist/styles/${entry}`, import.meta.url), 'utf8'));
    assert.ok(shipped.includes(picture.trim()), `styles/${entry} does not carry the avatar`);
    assert.ok(shipped.includes(item.trim()), `styles/${entry} does not carry the avatar stack`);
  }
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(manifest.exports['./styles/avatar.css'], './dist/styles/avatar.css');
});

// --- The option list ------------------------------------------------------------
// The list at the text cursor. It never has focus, so half of it is three
// functions the application calls, and those are held first, with no document.
const COMMANDS = [
  { id: 'text', label: 'Text', detail: '/text' },
  { id: 'h1', label: 'Heading 1', detail: '/h1' },
  { id: 'h2', label: 'Heading 2', detail: '/h2' },
  { id: 'h3', label: 'Heading 3', detail: '/h3' },
  { id: 'bullet', label: 'Bulleted list', detail: '/bullet' },
  { id: 'numbered', label: 'Numbered list', detail: '/numbered' },
  { id: 'quote', label: 'Quotation', detail: '/quote' },
  { id: 'table', label: 'Table', detail: '/table' },
  { id: 'code', label: 'Code block', detail: '/code' },
  { id: 'image', label: 'Image', detail: '/image' },
  { id: 'callout', label: 'Callout' },
  { id: 'divider', label: 'Divider', detail: '/divider' },
];

await it('optionListKey answers every key of the list, and leaves the rest to the text', () => {
  const options = COMMANDS;
  const press = (init, activeId, extra) => optionListKey(typeof init === 'string' ? { key: init } : init, { options, activeId, ...extra });

  // Down and Up move by one, and stop at the ends: they do not wrap.
  assert.deepEqual(press('ArrowDown', 'text'), { activeId: 'h1' });
  assert.deepEqual(press('ArrowUp', 'h1'), { activeId: 'text' });
  assert.deepEqual(press('ArrowDown', 'divider'), { activeId: 'divider' }, 'Down wrapped, or gave the key back to the text');
  assert.deepEqual(press('ArrowUp', 'text'), { activeId: 'text' }, 'Up wrapped, or gave the key back to the text');
  // With no active option, and with one that has been filtered away.
  assert.deepEqual(press('ArrowDown', null), { activeId: 'text' });
  assert.deepEqual(press('ArrowUp', null), { activeId: 'divider' });
  assert.deepEqual(press('ArrowDown', 'gone'), { activeId: 'text' });
  // Home and End are the text's: a document has lines, and the keys go to
  // the start and the end of one. With an option active and with none.
  for (const activeId of ['quote', null]) {
    assert.equal(press('Home', activeId), null, 'Home was taken from the text');
    assert.equal(press('End', activeId), null, 'End was taken from the text');
  }
  // A page is maxVisible, eight unless given, and stops at the ends.
  assert.deepEqual(press('PageDown', 'text'), { activeId: 'code' });
  assert.deepEqual(press('PageDown', 'code'), { activeId: 'divider' });
  assert.deepEqual(press('PageUp', 'divider'), { activeId: 'h3' });
  assert.deepEqual(press('PageUp', 'h3'), { activeId: 'text' });
  assert.deepEqual(press('PageDown', 'text', { maxVisible: 3 }), { activeId: 'h3' });
  assert.deepEqual(press('PageUp', 'h3', { maxVisible: 3 }), { activeId: 'text' });
  // With no active option a Page key enters the list as Down and Up do: at
  // the first option and at the last.
  assert.deepEqual(press('PageDown', null), { activeId: 'text' });
  assert.deepEqual(press('PageUp', null), { activeId: 'divider' });
  assert.deepEqual(press('PageDown', 'gone'), { activeId: 'text' });
  assert.deepEqual(press('PageUp', 'gone'), { activeId: 'divider' });
  // Enter chooses the active option, and is the text's where there is none.
  assert.deepEqual(press('Enter', 'h2'), { select: 'h2' });
  assert.equal(press('Enter', null), null);
  assert.equal(press('Enter', 'gone'), null);
  assert.deepEqual(press('Escape', 'h2'), { dismiss: true });

  // Every other key reaches the text, which is what filters the list.
  for (const key of ['a', '/', ' ', 'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab', 'Shift', 'F1', 'Dead', 'Process']) {
    assert.equal(press(key, 'h2'), null, `${key} was taken from the text`);
  }

  // Which keys are a move in the list: the ones that name an option, and no
  // other. Choosing, dismissing and every key of the text end the moving,
  // and so does a closed list, which the application passes as null.
  // Each is asked with the writer moving before the key and with the writer
  // not: for a key that is not a modifier, what went before does not matter.
  const moving = (init, activeId, previous) => {
    const event = typeof init === 'string' ? { key: init } : init;
    return optionListNavigating(event, press(event, activeId), previous);
  };
  for (const previous of [true, false]) {
    for (const key of ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp']) {
      assert.equal(moving(key, 'h2', previous), true, `${key} did not begin a move in the list`);
      assert.equal(moving(key, null, previous), true, `${key} from the text did not begin a move in the list`);
    }
    // At an end the key is still a move: the writer is still in the list.
    assert.equal(moving('ArrowDown', 'divider', previous), true);
    for (const key of ['Enter', 'Escape', 'a', 'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab', 'Process', 'Insert']) {
      assert.equal(moving(key, 'h2', previous), false, `${key} left the writer moving in the list`);
    }
    // A closed list, which the application passes as null.
    assert.equal(optionListNavigating({ key: 'a' }, null, previous), false);
    assert.equal(optionListNavigating({ key: 'ArrowDown' }, null, previous), false, 'a closed list has a move in it');
    assert.equal(moving({ key: 'ArrowDown', isComposing: true }, 'h2', previous), false);
    // A chord is a key of the text's or the platform's, and ends the move.
    assert.equal(moving({ key: 'ArrowDown', shiftKey: true }, 'h2', previous), false);
    assert.equal(moving({ key: 'c', ctrlKey: true }, 'h2', previous), false);
    // A modifier going down by itself is no key of the list's and none of
    // the text's. Control silences a screen reader and CapsLock begins its
    // commands: the writer is where they were, moving or not. Each arrives
    // as a browser sends it, with its own flag set where it has one.
    for (const [key, flag] of [
      ['Control', 'ctrlKey'], ['Shift', 'shiftKey'], ['Alt', 'altKey'], ['Meta', 'metaKey'],
      ['AltGraph'], ['CapsLock'], ['NumLock'], ['ScrollLock'], ['Fn'], ['OS'],
    ]) {
      const event = flag ? { key, [flag]: true } : { key };
      assert.equal(press(event, 'h2'), null, `${key} by itself was taken from the text`);
      assert.equal(moving(event, 'h2', previous), previous, `${key} by itself ${previous ? 'ended' : 'began'} a move in the list`);
      assert.equal(optionListNavigating(event, null, previous), previous, `${key} by itself changed the move with the list closed`);
    }
  }
  // A held modifier is the selection's or the platform's.
  for (const modifier of ['shiftKey', 'altKey', 'ctrlKey', 'metaKey']) {
    for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp', 'Enter']) {
      assert.equal(press({ key, [modifier]: true }, 'h2'), null, `${modifier} with ${key} was taken`);
    }
  }
  // An input method composing: Enter commits its candidate and the arrows
  // move through its window. Three ways an event says so.
  for (const key of ['Enter', 'ArrowDown', 'ArrowUp', 'Escape', 'Home', 'End', 'PageDown', 'PageUp']) {
    assert.equal(press({ key, isComposing: true }, 'h2'), null, `${key} was taken during composition`);
    assert.equal(press({ key, keyCode: 229 }, 'h2'), null, `${key} was taken at keyCode 229`);
    assert.equal(press({ key, nativeEvent: { isComposing: true } }, 'h2'), null, `${key} was taken from a React event`);
  }
  // A real event, as the DOM builds it.
  assert.deepEqual(press(new window.KeyboardEvent('keydown', { key: 'ArrowDown' }), 'text'), { activeId: 'h1' });
  assert.equal(press(new window.KeyboardEvent('keydown', { key: 'Enter', isComposing: true }), 'text'), null);

  // Nothing to move through: only Escape is the list's.
  for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp', 'Enter']) {
    assert.equal(optionListKey({ key }, { options: [], activeId: null }), null, `${key} was taken by an empty list`);
  }
  assert.deepEqual(optionListKey({ key: 'Escape' }, { options: [], activeId: null }), { dismiss: true });
});

await it('optionListAttributes gives the text region two attributes while the list shows, names the active option only during a move, and takes them off', () => {
  // The whole set, and nothing else. Not `aria-autocomplete`, whose value
  // WAI-ARIA 1.2 says is not to be changed to say that a list is showing;
  // not `aria-haspopup`, which was owed to it; not `aria-expanded`, which a
  // textbox does not support; and no role.
  const NAMES = ['aria-activedescendant', 'aria-controls'];
  const open = optionListAttributes('slash', { open: true, options: COMMANDS, activeId: 'h1', navigating: true });
  assert.deepEqual(open, {
    'aria-controls': 'slash',
    'aria-activedescendant': 'slash-option-h1',
  });
  assert.equal(open['aria-activedescendant'], optionListOptionId('slash', 'h1'));
  assert.deepEqual(Object.keys(open).sort(), NAMES);

  // An option is active from the first render, and is not named until the
  // writer has moved in the list: typing the query is not a move.
  assert.deepEqual(optionListAttributes('slash', { open: true, options: COMMANDS, activeId: 'h1', navigating: false }), {
    'aria-controls': 'slash',
    'aria-activedescendant': undefined,
  }, 'the active option was named while the query was being typed');

  // No active option, or one that is not in the list: nothing is named.
  for (const activeId of [null, 'gone']) {
    const none = optionListAttributes('slash', { open: true, options: COMMANDS, activeId, navigating: true });
    assert.equal(none['aria-activedescendant'], undefined, 'an option that is not in the document was named');
    assert.equal(none['aria-controls'], 'slash');
  }
  // Closed, and open with nothing in it: there is no listbox to point at.
  for (const state of [
    { open: false, options: COMMANDS, activeId: 'h1', navigating: true },
    { open: true, options: [], activeId: null, navigating: true },
  ]) {
    const off = optionListAttributes('slash', state);
    // Every key present and undefined, so a spread removes what the last one set.
    assert.deepEqual(Object.keys(off).sort(), NAMES);
    assert.ok(Object.values(off).every((value) => value === undefined), 'an attribute outlived the list');
  }
});

await it('placeOptionList puts the list under the cursor, above it for want of room, and inside the viewport', () => {
  const desktop = { width: 1280, height: 800 };
  const size = { width: 320, height: 266 };
  const caret = (x, y) => ({ x, y, width: 1, height: 20 });

  // Room below: under the cursor, at its start edge, a gap away.
  assert.deepEqual(placeOptionList({ anchor: caret(400, 200), size, viewport: desktop }), {
    x: 400, y: 224, placement: 'below', maxHeight: null,
  });
  // The last place it fits below, to the pixel: 224 + 266 is 784, the viewport less the gutter.
  assert.equal(placeOptionList({ anchor: caret(400, 494), size, viewport: desktop }).placement, 'below');
  // No room below: above, its bottom edge a gap over the cursor.
  assert.deepEqual(placeOptionList({ anchor: caret(400, 495), size, viewport: desktop }), {
    x: 400, y: 225, placement: 'above', maxHeight: null,
  });
  assert.deepEqual(placeOptionList({ anchor: caret(400, 700), size, viewport: desktop }), {
    x: 400, y: 430, placement: 'above', maxHeight: null,
  });

  // Near the right edge: moved in, a gutter from the edge.
  assert.equal(placeOptionList({ anchor: caret(1200, 200), size, viewport: desktop }).x, 1280 - 16 - 320);
  // Near the left edge, as a list that ends at the cursor would be.
  assert.equal(placeOptionList({ anchor: caret(100, 200), size, viewport: desktop, rtl: true }).x, 16);
  // Right to left with room: the list ends where the cursor is.
  assert.equal(placeOptionList({ anchor: caret(900, 200), size, viewport: desktop, rtl: true }).x, 901 - 320);

  // 320 CSS pixels wide. The stylesheet makes the list 288 there; wherever
  // the cursor is, it runs from one gutter to the other and no further.
  const phone = { width: 320, height: 568 };
  const narrow = { width: 288, height: 266 };
  for (const x of [0, 16, 160, 300, 319]) {
    const placed = placeOptionList({ anchor: caret(x, 100), size: narrow, viewport: phone });
    assert.equal(placed.x, 16, `at ${x} the list left the viewport`);
    assert.ok(placed.x + narrow.width <= phone.width - 16);
  }
  // A list wider than the viewport, which the stylesheet prevents: the start edge is kept.
  assert.equal(placeOptionList({ anchor: caret(300, 100), size, viewport: { width: 300, height: 568 } }).x, 16);

  // 200% zoom: 1280 by 720 is 640 by 360 in CSS pixels, and the list fits
  // on neither side of a cursor in the middle. It takes the side with more
  // room and is held to that room, so the line being typed in stays in view.
  const zoomed = { width: 640, height: 360 };
  assert.deepEqual(placeOptionList({ anchor: caret(200, 180), size, viewport: zoomed }), {
    x: 200, y: 16, placement: 'above', maxHeight: 160,
  });
  assert.deepEqual(placeOptionList({ anchor: caret(200, 100), size, viewport: zoomed }), {
    x: 200, y: 124, placement: 'below', maxHeight: 220,
  });
  // A viewport a few lines tall, with under two rows of room on either side:
  // the list takes the viewport's height and covers the cursor.
  assert.deepEqual(placeOptionList({ anchor: caret(200, 65), size, viewport: { width: 640, height: 150 } }), {
    x: 200, y: 16, placement: 'below', maxHeight: 118,
  });
  // In every case the box is inside the viewport, a gutter from each edge.
  for (const viewport of [desktop, phone, zoomed, { width: 320, height: 256 }]) {
    const fits = { width: Math.min(320, viewport.width - 32), height: 266 };
    for (const x of [-500, 0, viewport.width / 2, viewport.width, viewport.width + 500]) {
      for (const y of [-500, 0, viewport.height / 2, viewport.height - 10, viewport.height + 500]) {
        const placed = placeOptionList({ anchor: caret(x, y), size: fits, viewport });
        const height = placed.maxHeight ?? fits.height;
        const where = `cursor ${x},${y} in ${viewport.width}x${viewport.height}`;
        assert.ok(placed.x >= 16 && placed.x + fits.width <= viewport.width - 16, `${where}: off the side`);
        assert.ok(placed.y >= 16 && placed.y + height <= viewport.height - 16, `${where}: off the top or the bottom`);
        assert.ok(height >= Math.min(64, viewport.height - 32), `${where}: a list ${height}px high`);
      }
    }
  }

  // A cursor that has scrolled out of view is treated as on the nearest edge.
  assert.deepEqual(placeOptionList({ anchor: caret(400, -300), size, viewport: desktop }), {
    x: 400, y: 20, placement: 'below', maxHeight: null,
  });
  assert.deepEqual(placeOptionList({ anchor: caret(400, 2000), size, viewport: desktop }), {
    x: 400, y: 514, placement: 'above', maxHeight: null,
  });
  assert.equal(placeOptionList({ anchor: caret(-900, 200), size, viewport: desktop }).x, 16);
  assert.equal(placeOptionList({ anchor: caret(5000, 200), size, viewport: desktop }).x, 944);

  // The viewport is a rectangle: where a person can see, in the anchor's
  // coordinates. A phone of 390 by 844 with an on-screen keyboard over the
  // lower 40%: 506 pixels are left. By the layout viewport the list would go
  // under a cursor at 300, down to 590, behind the keyboard. It fits above.
  const phoneSize = { width: 358, height: 266 };
  const keyboard = { x: 0, y: 0, width: 390, height: 506 };
  assert.deepEqual(placeOptionList({ anchor: caret(40, 300), size: phoneSize, viewport: { width: 390, height: 844 } }), {
    x: 16, y: 324, placement: 'below', maxHeight: null,
  });
  assert.deepEqual(placeOptionList({ anchor: caret(40, 300), size: phoneSize, viewport: keyboard }), {
    x: 16, y: 30, placement: 'above', maxHeight: null,
  }, 'the list went behind the keyboard');
  // The browser has scrolled the visual viewport up the layout viewport to
  // keep the cursor above the keyboard, by 200. The list fits under the
  // cursor inside what shows, and its bottom is above the keyboard's top.
  const pushed = placeOptionList({ anchor: caret(40, 380), size: phoneSize, viewport: { ...keyboard, y: 200 } });
  assert.deepEqual(pushed, { x: 16, y: 404, placement: 'below', maxHeight: null });
  assert.ok(pushed.y + phoneSize.height <= 200 + 506 - 16);
  // Pinch-zoomed to twice the size: 640 by 400 of a 1280 by 800 page shows,
  // starting 500 across and 300 down. Every edge is the visual viewport's.
  const pinched = { x: 500, y: 300, width: 640, height: 400 };
  assert.deepEqual(placeOptionList({ anchor: caret(700, 400), size, viewport: pinched }), {
    x: 700, y: 424, placement: 'below', maxHeight: 260,
  });
  assert.deepEqual(placeOptionList({ anchor: caret(700, 600), size, viewport: pinched }), {
    x: 700, y: 330, placement: 'above', maxHeight: null,
  });
  // A cursor outside what shows is on its nearest edge, and the list is
  // moved in from each side of what shows, not of the page.
  assert.equal(placeOptionList({ anchor: caret(100, 400), size, viewport: pinched }).x, 500 + 16);
  assert.equal(placeOptionList({ anchor: caret(1200, 400), size, viewport: pinched }).x, 500 + 640 - 16 - 320);
  assert.equal(placeOptionList({ anchor: caret(700, 100), size, viewport: pinched }).y, 300 + 16 + 4);
  for (const x of [0, 500, 820, 1140, 1280]) {
    for (const y of [0, 300, 500, 700, 800]) {
      const placed = placeOptionList({ anchor: caret(x, y), size, viewport: pinched });
      const height = placed.maxHeight ?? size.height;
      assert.ok(placed.x >= 516 && placed.x + size.width <= 1124, `cursor ${x},${y}: off the side of what shows`);
      assert.ok(placed.y >= 316 && placed.y + height <= 684, `cursor ${x},${y}: off the top or the bottom of what shows`);
    }
  }
});

await it('OptionList is a listbox that never takes focus: one option active, a press chooses, a press outside dismisses', async () => {
  const log = [];
  const list = (props) =>
    h('div', null,
      h('div', { id: 'text', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Document', tabIndex: 0,
        ...optionListAttributes('slash', { open: props.open ?? true, options: props.options ?? COMMANDS, activeId: props.activeId ?? null, navigating: true }) }),
      h(OptionList, {
        id: 'slash', label: 'Blocks', open: true, options: COMMANDS, activeId: null,
        onActiveChange: (id) => log.push(`active ${id}`),
        onSelect: (id) => log.push(`select ${id}`),
        onDismiss: (reason) => log.push(`dismiss ${reason}`),
        anchor: { x: 400, y: 200, width: 1, height: 20 },
        empty: 'No block matches.', status: '12 blocks', announceAfterMs: 40,
        ...props,
      }),
    );

  // Closed: the status region, empty, and nothing else in the document, and
  // the text region says nothing of a list. The region stays because it is
  // what says that the list has closed, and a region that went with the list
  // could not.
  const view = await mount(list({ open: false }));
  const text = document.getElementById('text');
  assert.equal(view.container.querySelector('.ekd-option-list'), null, 'a closed list left an element behind');
  assert.deepEqual([...view.container.querySelectorAll('[role]')].map((el) => el.getAttribute('role')), ['textbox', 'status'], 'a closed list left a role behind');
  assert.ok(!document.getElementById('slash'), 'a closed list left its listbox behind');
  assert.equal(view.container.children[0].children.length, 2);
  const live = view.container.querySelector('[role="status"]');
  assert.equal(live.outerHTML, '<span class="ekd-option-list-announce" role="status"></span>', 'the region of a list that was never open holds something');
  // So nothing of a closed list can be reached: no option, and no popover
  // waiting to be shown.
  assert.equal(document.querySelectorAll('[role="listbox"], [role="option"], [popover], [id^="slash"]').length, 0, 'a closed list left something a reader can reach');
  for (const name of ['aria-controls', 'aria-activedescendant', 'aria-autocomplete', 'aria-haspopup', 'aria-expanded']) {
    assert.ok(!text.hasAttribute(name), `${name} on the text with the list closed`);
  }

  await act(async () => text.focus());
  assert.ok(document.activeElement === text, 'the case lost the focus it is about');

  await view.rerender(list({ activeId: 'h1' }));
  const box = view.container.querySelector('.ekd-option-list');
  const listbox = document.getElementById('slash');
  const options = () => [...listbox.querySelectorAll('[role="option"]')];
  same(document.activeElement, text, 'opening the list moved focus');

  // A listbox, named, holding options and nothing else.
  assert.equal(listbox.getAttribute('role'), 'listbox');
  assert.equal(listbox.getAttribute('aria-label'), 'Blocks');
  assert.equal(options().length, 12);
  assert.deepEqual([...listbox.children].map((child) => child.getAttribute('role')), Array(12).fill('option'));
  // Each option has the id the application can derive, and no two share one.
  assert.deepEqual(options().map((o) => o.id), COMMANDS.map((c) => `slash-option-${c.id}`));
  assert.deepEqual(options().map((o) => o.id), COMMANDS.map((c) => optionListOptionId('slash', c.id)));
  assert.equal(new Set(options().map((o) => o.id)).size, 12);
  // The label and the detail are both the option's text.
  assert.equal(options()[1].querySelector('.ekd-option-label').textContent, 'Heading 1');
  assert.equal(options()[1].querySelector('.ekd-option-detail').textContent, '/h1');
  assert.equal(options()[10].querySelector('.ekd-option-detail'), null, 'an option with no detail drew an empty one');
  // Exactly one is selected, and it is the active one.
  const selected = () => options().filter((o) => o.getAttribute('aria-selected') === 'true').map((o) => o.id);
  assert.deepEqual(selected(), ['slash-option-h1']);
  assert.ok(options().every((o) => ['true', 'false'].includes(o.getAttribute('aria-selected'))));
  // Nothing in it is a control, and nothing in it is a Tab stop. The listbox
  // says so itself: it scrolls once it holds more than `maxVisible` options,
  // and Chromium and Firefox put a box that scrolls and holds nothing
  // focusable in the Tab order by themselves, so Tab from the text went into
  // the list. jsdom has no Tab order and no layout, so what is held here is
  // the attribute; where Tab goes was read in Chromium, with 13 options.
  assert.equal(box.querySelectorAll('button, a, input, select, textarea, [contenteditable]').length, 0, 'something in the list takes focus');
  assert.equal(listbox.getAttribute('tabindex'), '-1', 'the listbox is a Tab stop where it scrolls');
  assert.deepEqual([...box.querySelectorAll('[tabindex]')], [listbox], 'something else in the list has a tabindex');
  assert.ok(!box.hasAttribute('tabindex'), 'the surface has a tabindex, and it does not scroll');
  // What the text region points at exists, and is what it says it is.
  assert.ok(document.getElementById(text.getAttribute('aria-controls')) === listbox, 'aria-controls does not name the listbox');
  assert.ok(document.getElementById(text.getAttribute('aria-activedescendant')) === options()[1], 'aria-activedescendant does not name the active option');
  assert.equal(text.getAttribute('role'), 'textbox');
  for (const name of ['aria-autocomplete', 'aria-haspopup', 'aria-expanded']) {
    assert.ok(!text.hasAttribute(name), `${name} was set to say that the list is open`);
  }
  // The detail is part of the option's name unless the product takes it out.
  assert.ok(!options()[1].querySelector('.ekd-option-detail').hasAttribute('aria-hidden'), 'the detail was hidden from the name by default');
  await view.rerender(list({ activeId: 'h1', detailInName: false }));
  const details = [...listbox.querySelectorAll('.ekd-option-detail')];
  assert.equal(details.length, 11);
  assert.ok(details.every((detail) => detail.getAttribute('aria-hidden') === 'true'), 'detailInName={false} left a detail in a name');
  assert.equal(options()[1].querySelector('.ekd-option-detail').textContent, '/h1', 'the detail left the page with the name');
  assert.ok(!options()[1].querySelector('.ekd-option-label').hasAttribute('aria-hidden'));
  await view.rerender(list({ activeId: 'h1' }));
  // The live region is after the list and not in it, and it is the element
  // that was there while the list was closed: a region put in the document
  // as the list opens is a new one, and would be a new one again at closing.
  // Elements are compared with `===` inside `assert.ok`, here and below.
  // `assert.equal` of two elements that differ writes both out to say how,
  // and an element of jsdom leads to its whole document: the process ran out
  // of memory and was killed before it could name the assertion.
  assert.equal(view.container.querySelectorAll('[role="status"]').length, 1);
  assert.ok(view.container.querySelector('[role="status"]') === live, 'opening the list replaced the status region: the element that says the closing is not the one that was in the page');
  assert.ok(box.nextElementSibling === live, 'the status region is not the element after the list');
  assert.ok(!live.hasAttribute('aria-live'), 'aria-live restates the role');

  // The active option follows the prop, and none is active when none is given.
  await view.rerender(list({ activeId: 'quote' }));
  assert.deepEqual(selected(), ['slash-option-quote']);
  await view.rerender(list({ activeId: null }));
  assert.deepEqual(selected(), []);
  await view.rerender(list({ activeId: 'h1' }));

  // A press on an option: the default of both events is prevented, which is
  // what keeps focus and the selection in the text, and the click chooses.
  const fire = async (target, type) => {
    const event = new window.Event(type, { bubbles: true, cancelable: true });
    await act(async () => target.dispatchEvent(event));
    return event;
  };
  const row = options()[2];
  assert.ok((await fire(row.querySelector('.ekd-option-label'), 'pointerdown')).defaultPrevented, 'pointerdown on an option would move focus');
  assert.ok((await fire(row.querySelector('.ekd-option-label'), 'mousedown')).defaultPrevented, 'mousedown on an option would move focus');
  assert.deepEqual(log, [], 'a press inside the list dismissed it, or chose before the click');
  await act(async () => row.querySelector('.ekd-option-label').click());
  assert.deepEqual(log, ['select h2']);
  same(document.activeElement, text, 'choosing an option moved focus out of the text');
  // The padding round the rows and the empty text are the list too.
  assert.ok((await fire(box, 'mousedown')).defaultPrevented, 'a press on the edge of the list would move focus');
  assert.ok((await fire(box, 'pointerdown')).defaultPrevented);
  assert.equal(log.length, 1);
  // Anywhere on the list, the listbox itself among them. `tabindex="-1"`
  // makes the listbox a box a press can focus, on its scrollbar as well,
  // which a box with no tabindex is not: in Chromium such a press took focus
  // from the text unless its default was prevented. A press in jsdom moves no
  // focus, so the prevented default is what is held, on every element.
  for (const target of [box, ...box.querySelectorAll('*')]) {
    const name = target.id || target.className;
    for (const type of ['pointerdown', 'mousedown']) {
      assert.ok((await fire(target, type)).defaultPrevented, `${type} on ${name} would move focus out of the text`);
      same(document.activeElement, text, `${type} on ${name} moved focus`);
    }
  }
  assert.equal(log.length, 1, 'a press that went down on the list chose an option or dismissed the list');
  // The context menu is the browser's and is not taken: what keeps a
  // right-click from moving the selection is the stylesheet, held below.
  assert.ok(!(await fire(row, 'contextmenu')).defaultPrevented, 'the context menu was prevented on an option');
  assert.equal(log.length, 1, 'a right-click chose an option or dismissed the list');

  // The pointer moving onto another option makes it the active one, through
  // the application. Moving on the active one says nothing.
  log.length = 0;
  await fire(options()[4], 'pointermove');
  assert.deepEqual(log, ['active bullet']);
  await fire(options()[1], 'pointermove');
  assert.deepEqual(log, ['active bullet'], 'the active option reported itself');
  assert.deepEqual(selected(), ['slash-option-h1'], 'the control changed the active option by itself');
  same(document.activeElement, text, 'hover moved focus');

  // A press outside dismisses, with the reason. The text is outside too.
  log.length = 0;
  await fire(text, 'pointerdown');
  assert.deepEqual(log, ['dismiss press-outside']);
  await fire(document.body, 'pointerdown');
  assert.equal(log.length, 2);
  // A handler that stops the event on its way up does not keep the list open.
  const stop = (event) => event.stopPropagation();
  text.addEventListener('pointerdown', stop);
  await fire(text, 'pointerdown');
  text.removeEventListener('pointerdown', stop);
  assert.equal(log.length, 3, 'an editor that stops pointerdown kept the list open');

  // A finger or a pen outside the list. Going down it may be the start of a
  // pan or a pinch, so it dismisses when it lifts, and not at all where the
  // browser took the gesture and said so with `pointercancel`. These are
  // synthetic events: what a device sends for a pan is not run here.
  const point = (target, type, pointerType, pointerId = 1) => {
    const event = Object.assign(new window.Event(type, { bubbles: true, cancelable: true }), { pointerType, pointerId });
    return act(async () => target.dispatchEvent(event));
  };
  log.length = 0;
  for (const kind of ['touch', 'pen']) {
    // A tap: down, then up.
    await point(text, 'pointerdown', kind);
    assert.deepEqual(log, [], `a ${kind} going down outside dismissed the list before it lifted`);
    await point(text, 'pointerup', kind);
    assert.deepEqual(log, ['dismiss press-outside'], `a ${kind} tap outside did not dismiss the list`);
    await point(text, 'pointerup', kind);
    assert.equal(log.length, 1, `one ${kind} tap dismissed twice`);
    log.length = 0;
    // A pan: down, then the browser takes it. Nothing lifts that went down.
    await point(document.body, 'pointerdown', kind);
    await point(document.body, 'pointercancel', kind);
    await point(document.body, 'pointerup', kind);
    assert.deepEqual(log, [], `a ${kind} that became a pan dismissed the list`);
    // A pinch: two go down, and the browser takes both.
    await point(document.body, 'pointerdown', kind, 1);
    await point(document.body, 'pointerdown', kind, 2);
    await point(document.body, 'pointercancel', kind, 1);
    await point(document.body, 'pointercancel', kind, 2);
    assert.deepEqual(log, [], `a ${kind} pinch dismissed the list`);
    // It is the pointer that went down outside that dismisses, and no other.
    await point(document.body, 'pointerdown', kind, 1);
    await point(document.body, 'pointerup', kind, 2);
    assert.deepEqual(log, [], `a ${kind} that never went down dismissed the list by lifting`);
    await point(document.body, 'pointercancel', kind, 1);
    // One that went down on the list is not a press outside wherever it lifts.
    await point(options()[3], 'pointerdown', kind);
    await point(document.body, 'pointerup', kind);
    assert.deepEqual(log, [], `a ${kind} that went down on the list dismissed it`);
  }
  // A mouse is as it was: it dismisses going down, and once.
  await point(text, 'pointerdown', 'mouse');
  assert.deepEqual(log, ['dismiss press-outside'], 'a mouse press outside waited for the button to come up');
  await point(text, 'pointerup', 'mouse');
  assert.equal(log.length, 1, 'one mouse press dismissed twice');

  // Closed, it listens for nothing.
  log.length = 0;
  await view.rerender(list({ open: false }));
  assert.ok(!document.getElementById('slash'), 'closing left the listbox behind');
  assert.ok(view.container.querySelector('[role="status"]') === live, 'closing the list replaced the status region: a region put in the page as the list closes is not certain to be spoken');
  await fire(document.body, 'pointerdown');
  await point(document.body, 'pointerdown', 'touch');
  await point(document.body, 'pointerup', 'touch');
  assert.deepEqual(log, [], 'a closed list still dismisses');

  // No options: no listbox, since a listbox owes an option, and the empty
  // text in its place. The text region then points at nothing.
  await view.rerender(list({ options: [], activeId: null }));
  assert.ok(!view.container.querySelector('[role="listbox"]'), 'a listbox with no option in it was rendered');
  assert.ok(!view.container.querySelector('[role="option"]'), 'an option was rendered for an empty list');
  assert.equal(view.container.querySelector('.ekd-option-list-empty').textContent, 'No block matches.');
  assert.ok(!text.hasAttribute('aria-controls') && !text.hasAttribute('aria-activedescendant'));
  assert.ok((await fire(view.container.querySelector('.ekd-option-list-empty'), 'mousedown')).defaultPrevented);
  await view.unmount();
});

await it('placeOptionList takes the side asked for where it fits, and optionListBand finds the room between two bars', async () => {
  const { optionListBand } = await import('../dist/src/components/optionListHelpers.js');
  const desktop = { width: 1280, height: 800 };
  const size = { width: 320, height: 266 };
  const caret = (x, y) => ({ x, y, width: 1, height: 20 });
  // Room on both sides: below unless it prefers above; and the side asked for is given up where it does not fit.
  assert.equal(placeOptionList({ anchor: caret(400, 400), size, viewport: desktop }).placement, 'below');
  assert.deepEqual(placeOptionList({ anchor: caret(400, 400), size, viewport: desktop, prefer: 'above' }), { x: 400, y: 130, placement: 'above', maxHeight: null });
  assert.equal(placeOptionList({ anchor: caret(400, 100), size, viewport: desktop, prefer: 'above' }).placement, 'below', 'a list with no room above stayed above');
  assert.equal(placeOptionList({ anchor: caret(400, 700), size, viewport: desktop, prefer: 'below' }).placement, 'above');
  // Neither side has room for all of it: the side with more, as before, whatever was preferred.
  assert.equal(placeOptionList({ anchor: caret(400, 150), size, viewport: { width: 1280, height: 400 }, prefer: 'above' }).placement, 'below');
  // Four pixels from the top and the foot, where the gutter says so.
  const tight = placeOptionList({ anchor: caret(400, 40), size, viewport: { ...desktop, y: 52, height: 716 }, gutterBlock: 4, prefer: 'above' });
  // The cursor is under the top bar and is taken to stand at its foot, 4px in: the list goes below it.
  assert.deepEqual([tight.placement, tight.y], ['below', 64], 'a list under a bar is not 4px from the cursor taken to the band\'s edge');
  const atFoot = placeOptionList({ anchor: caret(400, 760), size, viewport: { ...desktop, y: 52, height: 716 }, gutterBlock: 4 });
  assert.deepEqual([atFoot.placement, atFoot.y], ['above', 490]);
  assert.ok(atFoot.y + 266 <= 764, 'a list over a status line is not 4px from it');

  // The band: the bars docked at the top and the foot take their share, and a bar that is not docked takes none.
  const top = { top: 0, bottom: 52 };
  const foot = { top: 768, bottom: 800 };
  assert.deepEqual(optionListBand([top, foot], { height: 800 }), { top: 52, bottom: 768 });
  assert.deepEqual(optionListBand([foot, top], { height: 800 }), { top: 52, bottom: 768 }, 'the band depends on the order of the bars');
  assert.deepEqual(optionListBand([top], { height: 800 }), { top: 52, bottom: 800 });
  assert.deepEqual(optionListBand([], { height: 800 }), { top: 0, bottom: 800 });
  // A sticky row that has met the top bar counts; one that has not, standing in the page, does not.
  assert.deepEqual(optionListBand([top, { top: 52, bottom: 96 }], { height: 800 }), { top: 96, bottom: 800 });
  assert.deepEqual(optionListBand([top, { top: 300, bottom: 344 }], { height: 800 }), { top: 52, bottom: 800 }, 'a row in the page narrowed the band');
  // The viewport may start part of the way into the page, as it does under an on-screen keyboard.
  assert.deepEqual(optionListBand([{ top: 200, bottom: 252 }], { y: 200, height: 300 }), { top: 252, bottom: 500 });
  // Bars that leave nothing leave the viewport whole.
  assert.deepEqual(optionListBand([{ top: 0, bottom: 500 }, { top: 400, bottom: 800 }], { height: 800 }), { top: 0, bottom: 800 });
});

await it('OptionList sets an icon or a character before a label, marks the letters typed, and stays between the bars the page keeps', async () => {
  const root = document.documentElement;
  Object.defineProperty(root, 'clientWidth', { value: 1280, configurable: true });
  Object.defineProperty(root, 'clientHeight', { value: 800, configurable: true });
  const rect = (top, height, width = 1280) => ({ x: 0, y: top, top, left: 0, width, height, bottom: top + height, right: width });
  const native = window.HTMLElement.prototype.getBoundingClientRect;
  window.HTMLElement.prototype.getBoundingClientRect = function patched() {
    if (this.hasAttribute('data-top-bar')) return rect(0, 52);
    if (this.hasAttribute('data-status-line')) return rect(768, 32);
    if (this.classList.contains('ekd-option-list')) return rect(0, 266, 320);
    return rect(0, 0, 0);
  };
  const options = [
    { id: 'h1', label: 'Heading 1', detail: '/h1', icon: '§' },
    { id: 'text', label: 'Text', detail: '/text', icon: h('svg', { id: 'glyph', 'data-ekd-icon': '' }) },
    { id: 'plain', label: 'Plain', detail: '/plain' },
  ];
  let cursor = { x: 400, y: 400, width: 1, height: 20 };
  const list = (props) => h(OptionList, {
    id: 'slash', label: 'Blocks', open: true, options, activeId: 'h1',
    onActiveChange() {}, onSelect() {}, onDismiss() {}, anchor: () => cursor,
    empty: 'No block matches.', status: '3 blocks', ...props,
  });
  // The page: two bars the application marks `data-page-bar` once where they are drawn, or none, and the list.
  const page = (props, bars = true) => h('div', null,
    bars ? h('div', { 'data-top-bar': '', 'data-page-bar': '' }) : null,
    bars ? h('div', { 'data-status-line': '', 'data-page-bar': '' }) : null,
    list(props));
  const view = await mount(page({}));
  try {
    const box = () => view.container.querySelector('.ekd-option-list');
    const rows = () => [...view.container.querySelectorAll('[role="option"]')];
    const at = () => `${box().style.left} ${box().style.top} ${box().dataset.placement}`;
    // What a screen reader would be given for an element: its text, and nothing from what is hidden from it.
    const nameOf = (node) => (node.nodeType === 3 ? node.textContent : node.getAttribute?.('aria-hidden') === 'true' ? '' : [...node.childNodes].map(nameOf).join(''));

    // The leading slot: a cell for an icon or a character, hidden from a screen reader, and none where there is none.
    const cells = rows().map((row) => row.querySelector('.ekd-option-icon'));
    assert.equal(cells[0]?.textContent, '§');
    assert.equal(cells[0].getAttribute('aria-hidden'), 'true', 'a character before a label is read out');
    assert.ok(cells[1]?.querySelector('svg#glyph'), 'an icon was not drawn in the slot');
    assert.equal(cells[1].getAttribute('aria-hidden'), 'true', 'an icon before a label is read out');
    assert.equal(cells[2], null, 'a row with no icon was given an empty cell');
    assert.deepEqual(rows().map((row) => row.firstElementChild.className), ['ekd-option-icon', 'ekd-option-icon', 'ekd-option-label'], 'the slot is not first');
    assert.equal(rows()[0].children.length, 3);
    assert.equal(rows()[2].children.length, 2);
    // The accessible name is the words: the picture contributes nothing a screen reader reads.
    assert.equal(nameOf(rows()[0]), 'Heading 1/h1');

    // Marked letters: a prefix, ignoring case and the space around it; nothing for other text, or for none. Marking
    // changes what is drawn and not what is read: the option is named by its whole label with letters marked or not.
    const labelOf = (row) => row.querySelector('.ekd-option-label');
    assert.equal(box().querySelectorAll('.ekd-option-match').length, 0, 'letters were marked with nothing typed');
    await view.rerender(page({ query: 'hea' }));
    assert.equal(labelOf(rows()[0]).querySelector('.ekd-option-match')?.textContent, 'Hea');
    assert.equal(labelOf(rows()[0]).textContent, 'Heading 1', 'marking the letters changed the words');
    assert.equal(nameOf(rows()[0]), 'Heading 1/h1', 'with letters marked the option is not named by its whole label');
    assert.ok(![...box().querySelectorAll('.ekd-option-match')].some((m) => m.closest('[aria-hidden]')), 'the typed letters are hidden from a screen reader');
    assert.equal(labelOf(rows()[1]).querySelectorAll('.ekd-option-match').length, 0, 'a label that does not start with the letters was marked');
    await view.rerender(page({ query: ' HEADING 1 ' }));
    assert.equal(labelOf(rows()[0]).querySelector('.ekd-option-match')?.textContent, 'Heading 1', 'the match is not case-blind, or took the spaces');
    assert.equal(nameOf(rows()[0]), 'Heading 1/h1');
    await view.rerender(page({ query: 'ing' }));
    assert.equal(box().querySelectorAll('.ekd-option-match').length, 0, 'letters inside a label were marked');
    await view.rerender(page({ query: '   ' }));
    assert.equal(box().querySelectorAll('.ekd-option-match').length, 0, 'a query of spaces marked a label');

    // Where it opens, by the style attribute. With no bar on the page: 16px from the window, below unless it prefers
    // above.
    await view.rerender(page({}, false));
    assert.equal(at(), '400px 424px below');
    await view.rerender(page({ prefer: 'above' }, false));
    assert.equal(at(), '400px 130px above', 'a list that prefers above opened below');
    // Between the two bars the page marks, 4px from each: the band is 52 to 768, so 56 to 764.
    await view.rerender(page({ prefer: 'above' }));
    assert.equal(at(), '400px 130px above');
    cursor = { x: 400, y: 80, width: 1, height: 20 };
    await view.rerender(page({ prefer: 'above' }));
    assert.equal(at(), '400px 104px below', 'a list with no room above, under a bar, did not go below');
    cursor = { x: 400, y: 700, width: 1, height: 20 };
    await view.rerender(page({}));
    // Below would leave 764 - 724 = 40px, too little for 266; above has room, and the list stands 4px over the line.
    assert.equal(at(), '400px 430px above');
    // A cursor at the foot: the list goes above it and never under the status line.
    cursor = { x: 400, y: 740, width: 1, height: 20 };
    await view.rerender(page({}));
    assert.equal(box().dataset.placement, 'above');
    assert.ok(parseFloat(box().style.top) + 266 <= 764 + 0.01, 'the list went under the status line');
    // `overFoot`: the status line limits the list at 764, unless the list may pass over it. At 490 the room below is
    // 250 to the line and 282 to the window's foot (less the 4px), for a list of 266.
    cursor = { x: 400, y: 490, width: 1, height: 20 };
    await view.rerender(page({}));
    assert.equal(at(), '400px 220px above', 'a list kept clear of the status line has room below it');
    await view.rerender(page({ overFoot: true }));
    assert.equal(at(), '400px 514px below', 'a list that may pass over the status line did not use the room under it');
    assert.ok(parseFloat(box().style.top) + 266 > 764, 'the list stopped above the status line');
    await view.rerender(page({ overFoot: true, prefer: 'above' }));
    assert.equal(box().dataset.placement, 'above', 'the top bar and the cursor decide the side as before');
    cursor = { x: 400, y: 5, width: 1, height: 20 };
    await view.rerender(page({ overFoot: true }));
    assert.ok(parseFloat(box().style.top) >= 56, 'passing over the foot let the list pass under the top bar');
    // The band decides where the bars are what decides it: 4px from the top bar's foot, and not 16. A list that
    // prefers above has 240px above a caret at 300 (room from 56), which is short of its 266, and 270px above a
    // caret at 330, which is enough; without the bars it would have 280 and 310, and go above at both.
    cursor = { x: 400, y: 300, width: 1, height: 20 };
    await view.rerender(page({ prefer: 'above' }));
    assert.equal(box().dataset.placement, 'below', 'a list had room above it that the top bar takes');
    cursor = { x: 400, y: 330, width: 1, height: 20 };
    await view.rerender(page({ prefer: 'above' }));
    assert.equal(at(), '400px 60px above', 'a list is not 4px from the top bar');
    cursor = { x: 400, y: 300, width: 1, height: 20 };
    await view.rerender(page({ prefer: 'above' }, false));
    assert.equal(box().dataset.placement, 'above', 'a page with no bar kept a list from going above');
    // A bar the application did not mark is no bar.
    await view.rerender(h('div', null, h('div', { 'data-top-bar': '' }), h('div', { 'data-status-line': '' }), list({ prefer: 'above' })));
    assert.equal(box().dataset.placement, 'above', 'an element with no data-page-bar was taken for a bar');
  } finally {
    window.HTMLElement.prototype.getBoundingClientRect = native;
    await view.unmount();
  }
});

await it('OptionList is placed at its anchor, placed again on scroll and resize, and keeps the active option in view', async () => {
  // jsdom lays nothing out: every box is 0 by 0 at 0,0 and the viewport is 0
  // wide. The case supplies the geometry a browser would, and holds what the
  // component does with it. A row is 32px, the list shows eight, and the
  // viewport is 1280 by 800.
  const ROW = 32;
  const root = document.documentElement;
  Object.defineProperty(root, 'clientWidth', { value: 1280, configurable: true });
  Object.defineProperty(root, 'clientHeight', { value: 800, configurable: true });
  const scroll = new WeakMap();
  const rectOf = (element) => {
    const rect = (top, height, width = 320) => ({ x: 0, y: top, top, left: 0, width, height, bottom: top + height, right: width });
    if (element.classList.contains('ekd-option-list')) return rect(0, 8 * ROW + 10);
    if (element.getAttribute('role') === 'listbox') return rect(100, 8 * ROW);
    if (element.getAttribute('role') === 'option') {
      const listbox = element.parentElement;
      return rect(100 + [...listbox.children].indexOf(element) * ROW - listbox.scrollTop, ROW);
    }
    return rect(0, 0, 0);
  };
  const native = window.HTMLElement.prototype.getBoundingClientRect;
  window.HTMLElement.prototype.getBoundingClientRect = function patched() { return rectOf(this); };
  // jsdom keeps no scroll position, so the listbox is given one that holds.
  const scrollTop = Object.getOwnPropertyDescriptor(window.Element.prototype, 'scrollTop');
  Object.defineProperty(window.Element.prototype, 'scrollTop', {
    configurable: true,
    get() { return scroll.get(this) ?? 0; },
    set(value) { scroll.set(this, Math.max(0, value)); },
  });

  let cursor = { x: 400, y: 200, width: 1, height: 20 };
  let reads = 0;
  const list = (props) => h(OptionList, {
    id: 'slash', label: 'Blocks', open: true, options: COMMANDS, activeId: 'text',
    onActiveChange() {}, onSelect() {}, onDismiss() {},
    anchor: () => { reads++; return cursor; },
    empty: 'No block matches.', status: '12 blocks', ...props,
  });
  const view = await mount(list({}));
  const box = view.container.querySelector('.ekd-option-list');
  const listbox = document.getElementById('slash');
  const at = () => `${box.style.left} ${box.style.top} ${box.dataset.placement}`;

  // Under the cursor, by the style attribute and nothing else.
  assert.equal(at(), '400px 224px below');
  assert.equal(document.querySelectorAll('style').length, 0, 'the component injected a stylesheet');
  // The page scrolls and the cursor moves with it: the list is placed again, from a fresh reading.
  const before = reads;
  cursor = { x: 400, y: 700, width: 1, height: 20 };
  await act(async () => document.dispatchEvent(new window.Event('scroll')));
  assert.ok(reads > before, 'a scroll did not read the cursor again');
  assert.equal(at(), '400px 430px above', 'a scroll left the list where it was');
  // A container the text is in scrolls: the event does not bubble, and is still heard.
  cursor = { x: 1200, y: 200, width: 1, height: 20 };
  const scroller = document.createElement('div');
  document.body.appendChild(scroller);
  await act(async () => scroller.dispatchEvent(new window.Event('scroll')));
  assert.equal(at(), '944px 224px below', 'a scrolling container left the list where it was');
  scroller.remove();
  // The window changes size.
  Object.defineProperty(root, 'clientWidth', { value: 320, configurable: true });
  await act(async () => window.dispatchEvent(new window.Event('resize')));
  assert.equal(box.style.left, '16px', 'a resize left the list where it was');
  Object.defineProperty(root, 'clientWidth', { value: 1280, configurable: true });
  await act(async () => window.dispatchEvent(new window.Event('resize')));
  assert.equal(at(), '944px 224px below');
  // The list's own scrolling places nothing.
  const quiet = reads;
  await act(async () => listbox.dispatchEvent(new window.Event('scroll')));
  assert.equal(reads, quiet, 'scrolling the list placed it again');
  // A cursor that is gone leaves the list where it is.
  cursor = null;
  Object.defineProperty(root, 'clientWidth', { value: 320, configurable: true });
  await act(async () => window.dispatchEvent(new window.Event('resize')));
  assert.equal(at(), '944px 224px below', 'a cursor that is gone moved the list');
  Object.defineProperty(root, 'clientWidth', { value: 1280, configurable: true });
  cursor = { x: 400, y: 200, width: 1, height: 20 };
  // A plain rectangle is placed too, and again when it changes.
  await view.rerender(list({ anchor: { x: 500, y: 300, width: 1, height: 20 } }));
  assert.equal(at(), '500px 324px below');
  await view.rerender(list({ anchor: { x: 520, y: 300, width: 1, height: 20 } }));
  assert.equal(at(), '520px 324px below');

  // The active option in view. Eight rows show; the ninth is below the fold.
  assert.equal(listbox.scrollTop, 0);
  await view.rerender(list({ activeId: 'table' }));
  assert.equal(listbox.scrollTop, 0, 'the eighth option was in view and the list scrolled');
  await view.rerender(list({ activeId: 'code' }));
  assert.equal(listbox.scrollTop, ROW, 'the ninth option was left under the fold');
  await view.rerender(list({ activeId: 'divider' }));
  assert.equal(listbox.scrollTop, 4 * ROW, 'End left the last option under the fold');
  // Back up: by as little as shows it, so the list does not jump.
  await view.rerender(list({ activeId: 'callout' }));
  assert.equal(listbox.scrollTop, 4 * ROW, 'an option in view scrolled the list');
  await view.rerender(list({ activeId: 'h2' }));
  assert.equal(listbox.scrollTop, 2 * ROW, 'an option above the fold was left there');
  await view.rerender(list({ activeId: 'text' }));
  assert.equal(listbox.scrollTop, 0);
  // A scroll of the page while the list is scrolled does not lose its place.
  await view.rerender(list({ activeId: 'divider' }));
  await act(async () => document.dispatchEvent(new window.Event('scroll')));
  assert.equal(listbox.scrollTop, 4 * ROW, 'placing the list again reset its scroll position');

  // Where the browser has the Popover API the list goes to the top layer,
  // once, as a manual popover: no focus moved, nothing dismissed for it.
  await view.unmount();
  let shown = 0;
  window.HTMLElement.prototype.showPopover = function showPopover() {
    shown++;
    this.setAttribute('data-shown', '');
  };
  const matches = window.Element.prototype.matches;
  window.Element.prototype.matches = function patched(selector) {
    return selector === ':popover-open' ? this.hasAttribute('data-shown') : matches.call(this, selector);
  };
  const top = await mount(list({}));
  assert.equal(top.container.querySelector('.ekd-option-list').getAttribute('popover'), 'manual');
  assert.equal(shown, 1, 'the list was not shown as a popover');
  await top.rerender(list({ activeId: 'h1' }));
  assert.equal(shown, 1, 'an open popover was shown again, which throws');
  await top.unmount();
  delete window.HTMLElement.prototype.showPopover;
  window.Element.prototype.matches = matches;

  // A cursor with no rectangle when the list opens. The list is not left
  // unplaced, which the stylesheet would keep out of sight while the text
  // region went on naming it: it goes to the start of the top of the
  // viewport, and to the cursor as soon as there is one.
  cursor = null;
  const lost = await mount(list({}));
  const lostBox = lost.container.querySelector('.ekd-option-list');
  const lostAt = () => `${lostBox.style.left} ${lostBox.style.top} ${lostBox.dataset.placement}`;
  assert.ok(lostBox.hasAttribute('data-placement'), 'a list with no cursor to place it by was left unplaced, and so invisible');
  assert.equal(lostAt(), '16px 20px below');
  cursor = { x: 400, y: 200, width: 1, height: 20 };
  await act(async () => window.dispatchEvent(new window.Event('resize')));
  assert.equal(lostAt(), '400px 224px below', 'a cursor that came back did not take the list with it');
  // Gone again: now the list has a place, and keeps it.
  cursor = null;
  await act(async () => window.dispatchEvent(new window.Event('resize')));
  assert.equal(lostAt(), '400px 224px below');
  await lost.unmount();
  // Right to left, the start is the right edge.
  document.documentElement.dir = 'rtl';
  const computed = window.getComputedStyle;
  window.getComputedStyle = (element) => ({ direction: element.closest('[dir]')?.getAttribute('dir') ?? 'ltr' });
  const lostRtl = await mount(list({}));
  assert.equal(lostRtl.container.querySelector('.ekd-option-list').style.left, `${1280 - 16 - 320}px`);
  await lostRtl.unmount();
  window.getComputedStyle = computed;
  document.documentElement.removeAttribute('dir');

  // The visual viewport, where the browser has one, is what the list is
  // placed in: the layout viewport is still 1280 by 800, and an on-screen
  // keyboard has left 480 of the 800 showing.
  const visual = Object.assign(new window.EventTarget(), { offsetLeft: 0, offsetTop: 0, width: 1280, height: 480, scale: 1 });
  Object.defineProperty(window, 'visualViewport', { value: visual, configurable: true });
  cursor = { x: 400, y: 300, width: 1, height: 20 };
  const small = await mount(list({}));
  const smallBox = small.container.querySelector('.ekd-option-list');
  const smallAt = () => `${smallBox.style.left} ${smallBox.style.top} ${smallBox.dataset.placement}`;
  // Under the cursor it would end at 590, behind the keyboard. Above: 300 - 4 - 266.
  assert.equal(smallAt(), '400px 30px above', 'the list was placed by the layout viewport, behind the keyboard');
  // The keyboard goes: the visual viewport says so, and the window says nothing.
  visual.height = 800;
  await act(async () => visual.dispatchEvent(new window.Event('resize')));
  assert.equal(smallAt(), '400px 324px below', 'a change of the visual viewport left the list where it was');
  // A pinch-zoomed page is panned: the visual viewport scrolls inside the layout viewport.
  Object.assign(visual, { offsetLeft: 600, offsetTop: 250, width: 640, height: 300 });
  await act(async () => visual.dispatchEvent(new window.Event('scroll')));
  assert.equal(smallAt(), '616px 324px below', 'a pan of the visual viewport left the list where it was');
  assert.equal(smallBox.style.maxBlockSize, `${250 + 300 - 16 - 324}px`, 'the list was not held to what shows under the cursor');
  // Closed, it listens for neither.
  await small.rerender(list({ open: false }));
  const closedReads = reads;
  await act(async () => { visual.dispatchEvent(new window.Event('resize')); visual.dispatchEvent(new window.Event('scroll')); });
  assert.equal(reads, closedReads, 'a closed list still listens to the visual viewport');
  await small.unmount();
  delete window.visualViewport;

  window.HTMLElement.prototype.getBoundingClientRect = native;
  Object.defineProperty(window.Element.prototype, 'scrollTop', scrollTop);
  delete root.clientWidth;
  delete root.clientHeight;
});

await it('OptionList holds the height it has been, as an option that is off by default', async () => {
  // A row is 32px and the list shows eight, in a viewport of 1280 by 800; a list of fewer rows is as tall as its rows.
  const ROW = 32;
  const root = document.documentElement;
  Object.defineProperty(root, 'clientWidth', { value: 1280, configurable: true });
  Object.defineProperty(root, 'clientHeight', { value: 800, configurable: true });
  const native = window.HTMLElement.prototype.getBoundingClientRect;
  window.HTMLElement.prototype.getBoundingClientRect = function patched() {
    const rect = (top, height, width = 320) => ({ x: 0, y: top, top, left: 0, width, height, bottom: top + height, right: width });
    if (this.classList.contains('ekd-option-list')) {
      const rows = Math.min(8, this.querySelectorAll('[role="option"]').length);
      // A minimum is a floor under the height of the rows, as the stylesheet makes it.
      return rect(0, Math.max(10 + rows * ROW, Number.parseFloat(this.style.minBlockSize) || 0));
    }
    return rect(0, 0, 0);
  };
  const cursor = { x: 400, y: 400, width: 1, height: 20 };
  const list = (count, props) => h(OptionList, {
    id: 'slash', label: 'Blocks', open: true, options: COMMANDS.slice(0, count), activeId: 'text', prefer: 'above',
    onActiveChange() {}, onSelect() {}, onDismiss() {}, anchor: cursor, empty: 'No block matches.', status: `${count} blocks`, ...props,
  });
  try {
    // Off: the list closes up to its rows, and a list above the cursor moves its top edge down.
    const view = await mount(list(12));
    const box = () => view.container.querySelector('.ekd-option-list');
    assert.equal(box().style.top, `${400 - 4 - 266}px`);
    await view.rerender(list(2));
    assert.equal(box().style.minBlockSize, '', 'a list that does not hold its height set a minimum');
    assert.equal(box().style.top, `${400 - 4 - 74}px`, 'the list did not close up to its rows');
    await view.unmount();

    // On: it stays as tall as it opened while the options are filtered, and its top edge stays.
    const held = await mount(list(12, { holdHeight: true }));
    const heldBox = () => held.container.querySelector('.ekd-option-list');
    assert.equal(heldBox().style.top, `${400 - 4 - 266}px`);
    assert.equal(heldBox().style.minBlockSize, '266px');
    await held.rerender(list(2, { holdHeight: true }));
    assert.equal(heldBox().style.minBlockSize, '266px', 'the list shrank under a filter');
    assert.equal(heldBox().style.top, `${400 - 4 - 266}px`, 'the top edge of a list above the cursor moved as the rows closed up');
    await held.rerender(list(5, { holdHeight: true }));
    assert.equal(heldBox().style.minBlockSize, '266px');
    // Closed, the height is dropped: the next opening holds the height it opens at.
    await held.rerender(list(2, { holdHeight: true, open: false }));
    await held.rerender(list(2, { holdHeight: true }));
    assert.equal(heldBox().style.minBlockSize, '74px', 'a list that opened again held the height of the one before');
    assert.equal(heldBox().style.top, `${400 - 4 - 74}px`);
    // The floor is never past the room the window has: a minimum wins over a maximum in CSS, so it follows the maximum.
    Object.defineProperty(root, 'clientHeight', { value: 200, configurable: true });
    await held.rerender(list(12, { holdHeight: true }));
    await held.rerender(list(12, { holdHeight: true, open: false }));
    await held.rerender(list(12, { holdHeight: true }));
    const room = Number.parseFloat(heldBox().style.maxBlockSize);
    assert.ok(room > 0 && room < 266, 'the short window did not hold the list to the room it has');
    assert.ok(Number.parseFloat(heldBox().style.minBlockSize) <= room, 'the held height is taller than the room, and outranks the maximum');
    await held.unmount();
  } finally {
    window.HTMLElement.prototype.getBoundingClientRect = native;
    delete root.clientWidth;
    delete root.clientHeight;
  }
});

await it('OptionList announces its count once it has settled, and not at every key', async () => {
  // The case's own clock: on the wall's, keys 15ms apart against a 60ms count asked the machine to be quick.
  const clock = fakeClock();
  const wait = (ms) => clock.tick(ms);
  const list = (count, extra) => h(OptionList, {
    id: 'slash', label: 'Blocks', open: true, options: COMMANDS.slice(0, count), activeId: null,
    onActiveChange() {}, onSelect() {}, onDismiss() {}, anchor: { x: 0, y: 0, width: 1, height: 20 },
    empty: 'No block matches.', status: count === 1 ? '1 block' : `${count} blocks`, announceAfterMs: 100, ...extra,
  });
  const view = await mount(list(12));
  const live = () => view.container.querySelector('[role="status"]');
  // Every text the region is ever given, in order: what a screen reader hears.
  const said = [];
  let last = '';
  const observer = new window.MutationObserver(() => {
    const text = live()?.textContent ?? '';
    if (text && text !== last) said.push(text);
    last = text;
  });
  observer.observe(view.container, { childList: true, subtree: true, characterData: true });

  // The region is in the document, empty, before it is given anything.
  assert.equal(live().textContent, '', 'the count was said before it could have settled');
  await wait(120);
  assert.equal(live().textContent, '12 blocks');

  // Four keys in quick succession: one announcement, of where the typing stopped.
  for (const count of [7, 4, 2, 1]) {
    await view.rerender(list(count));
    await wait(15);
  }
  assert.equal(live().textContent, '12 blocks', 'the region followed the typing');
  await wait(120);
  assert.deepEqual(said, ['12 blocks', '1 block'], 'a count on the way was announced');

  // A key that leaves the count as it was: the active option moves, the
  // list is rendered again, and nothing is said.
  await view.rerender(list(1, { activeId: 'text' }));
  await view.rerender(list(1, { activeId: null }));
  await wait(120);
  assert.deepEqual(said, ['12 blocks', '1 block'], 'an unchanged count was announced again');

  // Nothing matches: the empty text is what is said, and what is shown.
  await view.rerender(list(0));
  await wait(120);
  assert.equal(live().textContent, 'No block matches.');
  // Closed, the region says so; opened again on the same count, the count is said again.
  await view.rerender(list(0, { open: false }));
  await wait(250);
  assert.equal(live().textContent, 'List closed.');
  await view.rerender(list(0));
  assert.equal(live().textContent, '', 'the last announcement was still in the region on opening');
  await wait(120);
  assert.equal(live().textContent, 'No block matches.');
  assert.deepEqual(said, ['12 blocks', '1 block', 'No block matches.', 'List closed.', 'No block matches.']);
  observer.disconnect();
  await view.unmount();
  clock.restore();
});

await it('OptionList announces that it has closed, in the region that outlives it, and only where its opening was announced', async () => {
  // The waits are the case's own clock and not the wall's, so a loaded machine cannot miss one (this case once failed
  // one run in ten on windows of 20 and 40ms). The count settles after 500ms and the closing after 150, both timers the
  // clock holds, and a wait stands for the stretch of that sequence it stood for at 60: 120 is "the count has settled"
  // and 250 is "everything that is due has been said". The short ones, 20 and 40, are inside every timer.
  const clock = fakeClock();
  const wait = (ms) => clock.tick(ms === 120 ? 520 : ms === 250 ? 700 : ms);
  const list = (extra) => h(OptionList, {
    id: 'slash', label: 'Blocks', open: true, options: COMMANDS.slice(0, 3), activeId: 'text',
    onActiveChange() {}, onSelect() {}, onDismiss() {}, anchor: { x: 0, y: 0, width: 1, height: 20 },
    empty: 'No block matches.', status: '3 blocks. Text first.', announceAfterMs: 500, ...extra,
  });
  // Mounted closed: there is a region, and it is told nothing.
  const view = await mount(list({ open: false }));
  const live = view.container.querySelector('[role="status"]');
  assert.ok(live, 'a closed list has no region to say that it closed');
  // Every text the region is given, in order: what a screen reader hears.
  const said = [];
  let last = '';
  const observer = new window.MutationObserver(() => {
    const text = live.textContent;
    if (text && text !== last) said.push(text);
    last = text;
  });
  observer.observe(view.container, { childList: true, subtree: true, characterData: true });
  const region = () => view.container.querySelector('[role="status"]');
  await wait(250);
  assert.deepEqual(said, [], 'a list that was never open was announced as closed');

  // Opened, announced, closed: the closing is said, by the same element.
  // After the wait of a move in the list and not at once.
  await view.rerender(list());
  await wait(120);
  await view.rerender(list({ open: false }));
  assert.ok(region() === live, 'the region that says the closing is not the one that said the opening');
  assert.equal(view.container.children.length, 1, 'a closed list left more than its region');
  assert.equal(live.textContent, '3 blocks. Text first.', 'the closing was said before it could have settled');
  await wait(250);
  assert.deepEqual(said, ['3 blocks. Text first.', 'List closed.']);
  // It stays, and a render of the closed list does not take it back or say it again.
  await view.rerender(list({ open: false, options: [], activeId: null, status: '' }));
  await wait(250);
  assert.equal(live.textContent, 'List closed.');
  assert.equal(said.length, 2);

  // A render of the closed list while the closing is waiting does not lose it.
  await view.rerender(list());
  assert.equal(live.textContent, '', 'the last closing was still in the region of an open list');
  await wait(120);
  await view.rerender(list({ open: false }));
  await wait(20);
  await view.rerender(list({ open: false, options: [], activeId: null, status: '' }));
  await wait(250);
  assert.deepEqual(said.slice(2), ['3 blocks. Text first.', 'List closed.'], 'a render after the closing took the announcement back');

  // Closed before the count settled: the opening was never said, so the
  // closing is not. A writer who types " /usr/" hears nothing of a list.
  said.length = 0;
  await view.rerender(list());
  await wait(20);
  await view.rerender(list({ open: false }));
  await wait(250);
  assert.deepEqual(said, [], 'a list that was never announced as open was announced as closed');
  assert.equal(live.textContent, '');

  // Closed and opened again inside the wait: nothing of the closing, and
  // the count again, since closing forgot it.
  await view.rerender(list());
  await wait(120);
  await view.rerender(list({ open: false }));
  await wait(40);
  await view.rerender(list());
  await wait(250);
  assert.deepEqual(said, ['3 blocks. Text first.', '3 blocks. Text first.'], 'a list that opened again at once was announced as closed');

  // That list closes again before its count has settled a second time. The
  // writer was told of it, and the closing that was taken back told them
  // nothing, so this closing is said.
  said.length = 0;
  await view.rerender(list({ open: false }));
  await wait(40);
  await view.rerender(list());
  await wait(20);
  await view.rerender(list({ open: false }));
  await wait(250);
  assert.deepEqual(said, ['List closed.'], 'a list the writer was told of closed without a word, after a closing that was taken back');
  // Said once: the next list, closed before its count, is one nobody was told of.
  said.length = 0;
  await view.rerender(list());
  await wait(20);
  await view.rerender(list({ open: false }));
  await wait(250);
  assert.deepEqual(said, [], 'the closing of one list was owed again by the next');

  // The application's own word for the closing, read on the one render in
  // which `open` becomes false. The render after it gives another, or none.
  await view.rerender(list());
  await wait(120);
  said.length = 0;
  await view.rerender(list({ open: false, closed: 'Blocks closed.' }));
  await view.rerender(list({ open: false }));
  await wait(250);
  assert.deepEqual(said, ['Blocks closed.'], 'the text of the closing was not the one given as the list closed');
  // And a `closed` that arrives a render late is not read, as the README says.
  await view.rerender(list());
  await wait(120);
  said.length = 0;
  await view.rerender(list({ open: false }));
  await view.rerender(list({ open: false, closed: 'Text inserted.' }));
  await wait(250);
  assert.deepEqual(said, ['List closed.'], 'a `closed` given after the list had closed was said');

  // `closed` is not a way to announce a choice, and the README says so: a
  // writer who chooses before the count has settled hears nothing of it,
  // whatever the application gave. Held so that the two do not part.
  said.length = 0;
  await view.rerender(list());
  await wait(20);
  await view.rerender(list({ open: false, closed: 'Text inserted.' }));
  await wait(250);
  assert.deepEqual(said, [], 'a list that closed before its opening was said announced its `closed`: the README says it does not');
  assert.equal(live.textContent, '');
  const readme = (await import('node:fs')).readFileSync(new URL('../README.md', import.meta.url), 'utf8').replace(/\s+/g, ' ');
  for (const sentence of [
    '`closed` is the word for a closing, and not a way to announce a choice.',
    'A `closed` given on a later render is not read.',
    'An application that confirms a choice says so in a status region of its own',
  ]) {
    assert.ok(readme.includes(sentence), `the README no longer says: ${sentence}`);
  }
  assert.ok(!/closed=\{[^}]*inserted/.test(readme), 'the README passes the chosen block as `closed`, which is silent for a choice made at speed');

  // An empty text says nothing, and empties the region of the count.
  await view.rerender(list());
  await wait(120);
  assert.equal(live.textContent, '3 blocks. Text first.');
  said.length = 0;
  await view.rerender(list({ open: false, closed: '' }));
  await wait(250);
  assert.deepEqual(said, [], 'a closing was announced that the application gave no words for');
  assert.equal(live.textContent, '', 'the count of a closed list stayed in the region');
  observer.disconnect();
  clock.restore();
  await view.unmount();
});

await it('OptionList says the active option in the same region only when asked to, and gives the count and the option as one text where both are due', async () => {
  // The case's own clock and not the wall's, as in the case before: the component's timers (150ms and up) are held by
  // it, so a loaded machine can neither miss one nor outlast the stretch a wait stands for.
  const clock = fakeClock();
  const wait = (ms) => clock.tick(ms);
  const calls = [];
  const announceActive = (option, index, count) => {
    calls.push([option.id, index, count]);
    return `${option.label}, ${index + 1} of ${count}`;
  };
  // The count settles in 400ms; the active option in 150, which is the component's own.
  const list = (ids, activeId, extra) => h(OptionList, {
    id: 'slash', label: 'Blocks', open: true, options: COMMANDS.filter((c) => ids.includes(c.id)), activeId,
    onActiveChange() {}, onSelect() {}, onDismiss() {}, anchor: { x: 0, y: 0, width: 1, height: 20 },
    empty: 'No block matches.', status: ids.length === 1 ? '1 block' : `${ids.length} blocks`, announceAfterMs: 400,
    announceActive, ...extra,
  });
  const HEADINGS = ['h1', 'h2', 'h3'];
  const view = await mount(list(HEADINGS, 'h1'));
  const regions = () => view.container.querySelectorAll('[role="status"]');
  // Every text the one region is given: what a screen reader hears, in order.
  const said = [];
  let last = '';
  const observer = new window.MutationObserver(() => {
    const text = regions()[0]?.textContent ?? '';
    if (text && text !== last) said.push({ text });
    last = text;
  });
  observer.observe(view.container, { childList: true, subtree: true, characterData: true });
  const texts = () => said.map((entry) => entry.text);

  // On opening: the count and the active option, the count first, as one
  // text in one write. Two writes close together are two texts, and a polite
  // region is not certain to speak the first once it has been replaced.
  // Two waits, here and below: React renders what happened inside one `act`
  // once, at its end, so a second write would be seen after the second wait.
  assert.equal(regions().length, 1, 'the active option was given a region of its own');
  assert.deepEqual(calls[0], ['h1', 0, 3], 'announceActive was not given the option, its index from 0, and the count');
  await wait(300);
  assert.deepEqual(texts(), [], 'something was said before the count had settled');
  await wait(180);
  assert.deepEqual(texts(), ['3 blocks Heading 1, 1 of 3'], 'the count and the option were not one text, the count first');
  await wait(300);
  assert.deepEqual(texts(), ['3 blocks Heading 1, 1 of 3'], 'the region was written twice on opening: the count could be lost under the option');

  // An arrow: the active option, by itself, soon. The count is not said again.
  said.length = 0;
  await view.rerender(list(HEADINGS, 'h2'));
  await wait(60);
  assert.deepEqual(texts(), [], 'the option was said before the key could have been held');
  // 220ms in all, short of the count's 400: what is said here is the option's own timer.
  await wait(160);
  assert.deepEqual(texts(), ['Heading 2, 2 of 3']);
  // A held arrow: one announcement, of where it stopped.
  said.length = 0;
  for (const id of ['h3', 'h2', 'h1', 'h2', 'h3']) {
    await view.rerender(list(HEADINGS, id));
    await wait(20);
  }
  await wait(250);
  assert.deepEqual(texts(), ['Heading 3, 3 of 3'], 'an option passed on the way was said');
  // Down on the last option names it again, and it is not said again.
  await view.rerender(list(HEADINGS, 'h3'));
  await wait(250);
  assert.deepEqual(texts(), ['Heading 3, 3 of 3']);

  // The filter changes, the count with it and the active option with it:
  // one text, the count first.
  said.length = 0;
  await view.rerender(list(['bullet', 'numbered'], 'bullet'));
  await wait(250);
  assert.deepEqual(texts(), [], 'the new first match was said over the typing, before the count');
  await wait(200);
  assert.deepEqual(texts(), ['2 blocks Bulleted list, 1 of 2'], 'the count and the new first match were not one text');
  await wait(250);
  assert.deepEqual(texts(), ['2 blocks Bulleted list, 1 of 2'], 'the region was written twice after a change of filter');
  // The filter changes and the count does not: the option, once the typing has stopped.
  said.length = 0;
  await view.rerender(list(['h1', 'h2'], 'h1'));
  await wait(250);
  assert.deepEqual(texts(), [], 'a new first match was said at the speed of an arrow, over the typing');
  await wait(300);
  assert.deepEqual(texts(), ['Heading 1, 1 of 2'], 'a count that did not change was said, or the new option was not');
  // The filter changes the count and leaves the active option: the count alone.
  said.length = 0;
  await view.rerender(list(HEADINGS, 'h1'));
  await wait(700);
  assert.deepEqual(texts(), ['3 blocks'], 'an active option that did not change was said again after the count');

  // An arrow while the count is waiting: the count is still said, first, and the option with it.
  said.length = 0;
  await view.rerender(list(['h1', 'h2'], 'h1'));
  await wait(200);
  await view.rerender(list(['h1', 'h2'], 'h2'));
  await wait(250);
  assert.deepEqual(texts(), [], 'an arrow let the option out ahead of a count that was waiting');
  await wait(200);
  assert.deepEqual(texts(), ['2 blocks Heading 2, 2 of 2'], 'an arrow during the wait dropped the count or the option, or parted them');
  await wait(250);
  assert.equal(said.length, 1, 'the region was written twice after an arrow during the wait');

  // Nothing matches: the empty text, and no option to say.
  said.length = 0;
  await view.rerender(list([], null));
  await wait(700);
  assert.deepEqual(texts(), ['No block matches.']);
  // Closed and opened again: both are news again.
  await view.rerender(list(['h1', 'h2'], 'h2', { open: false }));
  said.length = 0;
  await view.rerender(list(['h1', 'h2'], 'h2'));
  await wait(450);
  await wait(250);
  assert.deepEqual(texts(), ['2 blocks Heading 2, 2 of 2']);

  // Off, which is the default: the region never holds an option, at any speed.
  said.length = 0;
  await view.rerender(list(['h1', 'h2'], 'h2', { open: false }));
  await view.rerender(list(['h1', 'h2'], 'h2', { announceActive: undefined }));
  await wait(500);
  await view.rerender(list(['h1', 'h2'], 'h1', { announceActive: undefined }));
  await wait(500);
  assert.deepEqual(texts(), ['2 blocks'], 'the active option was announced without being asked for');
  observer.disconnect();
  clock.restore();
  await view.unmount();
});

// The README's editor, line for line: the query read from the selection, read
// again when the selection changes, `onBlur`, and the status that names the
// first match. Three things differ and none is behaviour. `insert` records
// the choice and replaces no text, as the README's leaves that to the editor.
// The anchor is a rectangle, since jsdom lays nothing out. And the region
// has a `tabIndex`, because jsdom gives an editable region no Tab stop where
// a browser does, and the surface would put focus elsewhere. jsdom moves no
// caret for a key, so the case moves it as a browser would and jsdom then
// fires `selectionchange` by itself. What is held is the pattern the helpers
// are documented with, inside a modal surface.
await it('The documented pattern names no option while the query is typed, closes when the cursor leaves the query, keeps a dismissed list closed, and lets one Escape close one thing', async () => {
  let surfaceClosed = 0;
  const chosen = [];
  function queryAtCursor(text) {
    const selection = window.getSelection();
    const node = selection?.focusNode;
    if (!selection?.isCollapsed || node?.nodeType !== Node.TEXT_NODE || !text?.contains(node)) return null;
    const before = (node.textContent ?? '').slice(0, selection.focusOffset);
    return /(?:^|\s)\/(\S*)$/.exec(before)?.[1] ?? null;
  }
  function Editor() {
    const text = React.useRef(null);
    const [query, setQuery] = React.useState(null);
    const [dismissed, setDismissed] = React.useState(false);
    const [activeId, setActiveId] = React.useState(null);
    const [navigating, setNavigating] = React.useState(false);

    React.useEffect(() => {
      const onCursorMove = () => {
        const next = queryAtCursor(text.current);
        setQuery((shown) => (shown === null ? null : next));
        setNavigating(false);
      };
      document.addEventListener('selectionchange', onCursorMove);
      return () => document.removeEventListener('selectionchange', onCursorMove);
    }, []);

    const open = query !== null && !dismissed;
    const options = open
      ? COMMANDS.filter((command) => [command.id, ...(command.aliases ?? [])].some((name) => name.startsWith(query.toLowerCase())))
      : [];
    const active = options.some((option) => option.id === activeId) ? activeId : (options[0]?.id ?? null);
    const dismiss = () => { setDismissed(true); setActiveId(null); };
    const insert = (id) => { chosen.push(id); setQuery(null); setActiveId(null); };

    const onInput = (event) => {
      const next = queryAtCursor(text.current);
      setQuery(next);
      setNavigating(false);
      setActiveId(null);
      const typed = event.nativeEvent.data ?? '';
      if (typed.includes('/') || next === null) setDismissed(false);
    };
    const onKeyDown = (event) => {
      const result = open ? optionListKey(event, { options, activeId: active }) : null;
      setNavigating(optionListNavigating(event, result, navigating));
      if (!result) return;
      event.preventDefault();
      if ('activeId' in result) setActiveId(result.activeId);
      else if ('select' in result) insert(result.select);
      else dismiss();
    };

    const count = options.length === 1 ? '1 block' : `${options.length} blocks`;
    const status = options[0] ? `${count}. ${options[0].label} first.` : '';

    return h(React.Fragment, null,
      h('div', {
        ref: text, id: 'text', className: 'ekd-editor', contentEditable: true, suppressContentEditableWarning: true, tabIndex: 0,
        role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Document',
        ...optionListAttributes('slash', { open, options, activeId: active, navigating }),
        onInput, onKeyDown, onBlur: dismiss,
      }),
      h(OptionList, {
        id: 'slash', label: 'Blocks', open, options, activeId: active,
        onActiveChange: setActiveId, onSelect: insert, onDismiss: dismiss,
        anchor: { x: 0, y: 0, width: 1, height: 20 },
        empty: 'No block matches. Delete a letter to see more.', status,
      }),
    );
  }
  function Surface() {
    const surface = React.useRef(null);
    useModalSurface({ open: true, surfaceRef: surface, onClose: () => surfaceClosed++ });
    return h('div', { ref: surface, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Note', tabIndex: -1 },
      h(Editor),
      h(MenuButton, { id: 'note-actions', label: 'Note', items: [{ label: 'Delete note', onSelect() {} }] }),
    );
  }
  const view = await mount(h('div', null, h(Surface), h('button', { id: 'elsewhere' }, 'Elsewhere')));
  const text = document.getElementById('text');
  same(document.activeElement, text, 'the case lost the focus it is about');
  const wait = (ms) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
  const press = async (init) => {
    let event;
    await act(async () => { event = key(document.activeElement, typeof init === 'string' ? { key: init } : init); });
    return event;
  };
  // Where the caret is, as an offset in the text, and putting it somewhere:
  // collapsed, or as a range to `extent`. jsdom fires `selectionchange` in a
  // task of its own, so the case waits for it.
  const caret = () => {
    const selection = window.getSelection();
    return text.firstChild && selection.focusNode === text.firstChild ? selection.focusOffset : 0;
  };
  const place = async (offset, extent) => {
    const node = text.firstChild ?? text;
    if (extent == null) window.getSelection().collapse(node, offset);
    else window.getSelection().setBaseAndExtent(node, offset, node, extent);
    await wait(10);
  };
  // Text that changes at the caret, as a browser changes it: the text, the
  // caret after it, the input event, and then `selectionchange`.
  // A browser reports the cursor's move after `input`. jsdom's task for it
  // can run while React settles the input, so it is held at the window until
  // `afterInput` has looked, and the move is then reported once.
  const change = async (inserted, data, afterInput) => {
    const at = caret();
    const value = text.textContent;
    text.textContent = inserted === null ? value.slice(0, at - 1) + value.slice(at) : value.slice(0, at) + inserted + value.slice(at);
    window.getSelection().collapse(text.firstChild ?? text, inserted === null ? at - 1 : at + inserted.length);
    const hold = (event) => event.stopImmediatePropagation();
    window.addEventListener('selectionchange', hold, true);
    await act(async () => text.dispatchEvent(new window.InputEvent('input', { bubbles: true, data })));
    await wait(10);
    afterInput?.();
    window.removeEventListener('selectionchange', hold, true);
    await act(async () => document.dispatchEvent(new window.Event('selectionchange')));
  };
  // A key that changes the text: the keydown, and the change where the key was the text's.
  const type = async (character) => {
    if ((await press(character)).defaultPrevented) return;
    await (character === 'Backspace' ? change(null, null) : change(character, character));
  };
  // Text that arrives with no key at all. A paste into an editable region carries no `data`.
  const paste = (pasted, afterInput) => change(pasted, null, afterInput);
  // A key of the text's that moves the caret: the keydown, and the move a browser makes for it.
  const move = async (name) => {
    const down = await press(name);
    if (down.defaultPrevented) return down;
    const length = text.textContent.length;
    const at = caret();
    await place({ ArrowLeft: Math.max(0, at - 1), ArrowRight: Math.min(length, at + 1), Home: 0, End: length }[name]);
    return down;
  };
  const listbox = () => document.getElementById('slash');
  const marked = () => listbox()?.querySelector('[aria-selected="true"]')?.id ?? null;
  const named = () => text.getAttribute('aria-activedescendant');
  const region = () => view.container.querySelector('[role="status"]')?.textContent ?? null;

  // The query is typed. The first match is marked, and is not named.
  await type('/');
  assert.ok(listbox(), 'the trigger character did not open the list');
  assert.equal(text.getAttribute('aria-controls'), 'slash');
  assert.equal(marked(), 'slash-option-text');
  assert.equal(named(), null, 'the first match was named as the list opened');
  await type('h');
  assert.equal(marked(), 'slash-option-h1');
  assert.equal(named(), null, 'the first match was named over a letter of the query');
  // The query is read back: the keys are the text's, and name nothing. The
  // list follows the cursor while the cursor is in the query.
  assert.ok(!(await move('ArrowLeft')).defaultPrevented, 'Left was taken from the text');
  assert.equal(named(), null, 'Left named an option');
  assert.equal(marked(), 'slash-option-text', 'the list did not follow the cursor back to the "/"');
  assert.ok(!(await move('ArrowRight')).defaultPrevented, 'Right was taken from the text');
  assert.equal(named(), null, 'Right named an option');
  assert.equal(marked(), 'slash-option-h1');
  // A move in the list names the option it reaches.
  assert.ok((await press('ArrowDown')).defaultPrevented);
  assert.equal(named(), 'slash-option-h2', 'Down did not name the option it moved to');
  assert.equal(marked(), 'slash-option-h2');
  // Reading the query again ends the move: the name goes and the mark stays.
  await move('ArrowLeft');
  assert.equal(named(), null, 'Left left an option named, to be said in place of the character');
  assert.equal(marked(), 'slash-option-h2', 'the mark left with the name');
  await move('ArrowRight');
  await press('ArrowUp');
  assert.equal(named(), 'slash-option-h1');
  // So does the next letter, and Backspace.
  await type('2');
  assert.equal(named(), null, 'a letter left an option named');
  assert.equal(marked(), 'slash-option-h2');
  await press('ArrowDown');
  assert.equal(named(), 'slash-option-h2');
  await type('Backspace');
  assert.equal(named(), null, 'Backspace left an option named');

  // A modifier pressed by itself ends nothing. Control silences a screen
  // reader, and a writer who then asks where they are is still on the option.
  // Backspace was a new filter, which starts at its first match: Down is the second.
  await press('ArrowDown');
  assert.equal(named(), 'slash-option-h2');
  for (const modifier of [{ key: 'Control', ctrlKey: true }, { key: 'Shift', shiftKey: true }, { key: 'Alt', altKey: true }, { key: 'CapsLock' }]) {
    assert.ok(!(await press(modifier)).defaultPrevented, `${modifier.key} was taken from the text`);
    assert.equal(named(), 'slash-option-h2', `${modifier.key} by itself took the name off the active option`);
  }
  // Text that arrives with no key ends the move: a paste, dictation.
  // The `input` ends it by itself, before the cursor's move is reported.
  await paste('3', () => {
    assert.equal(named(), null, 'a paste left an option named until the cursor’s move was reported');
  });
  assert.equal(text.textContent, '/h3');
  assert.equal(named(), null, 'a paste left an option named: no keydown came to end the move');
  await type('Backspace');
  // And so does a cursor moved with no key, by a press in the text.
  await press('ArrowDown');
  assert.ok(named(), 'the case is not moving in the list');
  await place(1);
  assert.equal(named(), null, 'a cursor moved by a press left an option named');
  assert.ok(listbox(), 'a cursor moved inside the query closed the list');
  await place(2);

  // The cursor leaves the query by a key of the text's, which fires no
  // `input`. The list closes, and its keys are the text's again: before, it
  // stayed open, and Enter replaced text the cursor was not in.
  await press('ArrowDown');
  assert.ok(listbox() && named(), 'the case is not in the list');
  assert.ok(!(await move('Home')).defaultPrevented, 'Home was taken from the text');
  assert.ok(!listbox(), 'Home took the cursor out of the query and the list stayed open');
  assert.ok(!text.hasAttribute('aria-controls') && !text.hasAttribute('aria-activedescendant'), 'the text still names a list after Home');
  for (const listKey of ['ArrowDown', 'ArrowUp', 'PageDown', 'Enter']) {
    assert.ok(!(await press(listKey)).defaultPrevented, `${listKey} was taken from the text with the cursor outside the query`);
  }
  assert.deepEqual(chosen, [], 'Enter chose an option for a query the cursor is not in');
  assert.equal(surfaceClosed, 0);
  // A cursor that comes back to the query opens nothing: only typing asks.
  await move('End');
  assert.ok(!listbox(), 'a cursor that arrived after a "/" opened the list');
  await type('1');
  assert.ok(listbox(), 'typing in the query did not open the list again');
  assert.equal(marked(), 'slash-option-h1');
  await type('Backspace');
  // A selection that is a range has no cursor in the query either.
  await place(0, 2);
  assert.ok(!listbox(), 'the list stayed open over a selected range');
  await place(2);
  await type('1');
  await type('Backspace');
  assert.ok(listbox());

  // Escape closes the list and nothing else. The "/" and the query stay as text.
  const escape = await press('Escape');
  assert.ok(escape.defaultPrevented);
  assert.ok(!listbox(), 'Escape left the list open');
  assert.equal(surfaceClosed, 0, 'one Escape closed the list and the surface that holds the text');
  assert.equal(text.textContent, '/h');
  assert.ok(!text.hasAttribute('aria-controls') && !text.hasAttribute('aria-activedescendant'));
  // The next letter of the same word does not open it again.
  await type('1');
  assert.equal(text.textContent, '/h1');
  assert.ok(!listbox(), 'a letter typed after Escape put the writer back in the list');
  // With the list closed, Escape is the surface's.
  assert.ok(!(await press('Escape')).defaultPrevented);
  assert.equal(surfaceClosed, 1, 'the second Escape did not reach the surface');
  // The trigger character typed again is a new request.
  await type(' ');
  await type('/');
  assert.ok(listbox(), 'the trigger character did not open the list after a dismissal');
  assert.equal(named(), null);
  // Enter with nothing moved chooses the marked first match, and the status
  // has said which option that is: a writer who cannot see the mark is told
  // what Enter does before pressing it.
  // The count's own 500ms, on the case's clock. The case's `wait` is a turn for jsdom's `selectionchange`, below it.
  const clock = fakeClock();
  await type('h');
  await clock.tick(500);
  assert.equal(region(), '3 blocks. Heading 1 first.', 'the status did not name the option Enter chooses');
  clock.restore();
  assert.equal(named(), null);
  assert.ok((await press('Enter')).defaultPrevented);
  assert.deepEqual(chosen, ['h1']);
  assert.ok(!listbox());

  // A press outside while the writer is moving in the list. The dismissal is
  // remembered as Escape's is, and the move is not carried into the next list.
  await type(' ');
  await type('/');
  await press('ArrowDown');
  assert.equal(named(), 'slash-option-h1');
  await act(async () => document.body.dispatchEvent(new window.Event('pointerdown', { bubbles: true })));
  assert.ok(!listbox(), 'a press outside left the list open');
  await type('t');
  assert.ok(!listbox(), 'a letter typed after a press outside opened the list again');
  // Deleting back through the "/" and typing it again is a new request too.
  await type('Backspace');
  await type('Backspace');
  await type('/');
  assert.ok(listbox());
  assert.equal(named(), null, 'the move in the last list was still in force in this one');

  // Focus leaves the text: the list closes, and stays closed when focus
  // comes back, as after Escape.
  const button = document.getElementById('note-actions');
  await act(async () => button.focus());
  assert.ok(!listbox(), 'the list stayed open with focus out of the text');
  await act(async () => text.focus());
  // A browser puts the cursor back where it was; jsdom is told to.
  await place(text.textContent.length);
  assert.ok(!listbox(), 'focus coming back to the text opened the list');
  await type('t');
  assert.equal(text.textContent, '/h1 /h /t', 'the case typed somewhere other than the query');
  assert.ok(!listbox(), 'a letter typed after a blur opened the list again');
  assert.equal(surfaceClosed, 1);

  // A menu in the same surface: its Escape is its own as well.
  await act(async () => button.click());
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.ok((await press('Escape')).defaultPrevented);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(surfaceClosed, 1, 'one Escape closed the menu and the surface that holds it');
  await press('Escape');
  assert.equal(surfaceClosed, 2);
  await view.unmount();
});

await it('OptionList renders on the server, hydrates without a mismatch, and shows at most maxVisible rows', async () => {
  const { readFileSync } = await import('node:fs');
  const server = await import('react-dom/server');
  const { hydrateRoot } = await import('react-dom/client');
  // This process has jsdom's `window`, so the component takes the layout
  // effect it takes in a browser, and React 18 warns that a server runs none.
  // A real server has no `window` and gets the plain effect and no warning.
  // That one warning is dropped; anything else React says fails the case.
  const renderToString = (element) => {
    const said = [];
    const error = console.error;
    console.error = (...args) => said.push(args.join(' '));
    let html;
    try {
      html = server.renderToString(element);
    } finally {
      console.error = error;
    }
    assert.deepEqual(said.filter((line) => !line.includes('useLayoutEffect does nothing on the server')), []);
    return html;
  };
  const list = (props) => h(OptionList, {
    id: 'slash', label: 'Blocks', open: true, options: COMMANDS, activeId: 'h1',
    onActiveChange() {}, onSelect() {}, onDismiss() {}, anchor: () => ({ x: 400, y: 200, width: 1, height: 20 }),
    empty: 'No block matches.', status: '12 blocks', ...props,
  });

  // Closed: the status region, empty, and nothing else. It is in the server's
  // markup so that the element which says a closing is in the page before
  // the list first opens.
  assert.equal(renderToString(list({ open: false })), '<span class="ekd-option-list-announce" role="status"></span>');
  // Open: the whole list, with the height of eight rows as its most, set on
  // the element. jsdom drops a declaration it does not know, so the style is
  // read from the markup a server sends.
  const html = renderToString(list({}));
  assert.match(html, /^<div popover="manual" class="ekd-option-list">/);
  // With its `tabindex`, which a server's markup needs as much as the
  // hydrated list does: the browser decides the Tab order from the markup.
  assert.match(html, /<div id="slash" role="listbox" aria-label="Blocks" tabindex="-1" class="ekd-option-list-options" style="max-block-size:calc\(8 \* max\(var\(--sp-8\), 1lh \+ 2 \* var\(--sp-1\) \+ 2px\)\)">/);
  // The cap is counted in rows that follow the text size: one line of the
  // row's text, in `lh`, where that is more than the fixed least height.
  // Counted in `--sp-7` alone it is 256px at every text size (WCAG 1.4.4).
  assert.ok(!/max-block-size:calc\(\d+ \* var\(--sp-8\)\)/.test(html), 'the row cap does not follow the text size');
  assert.equal(html.match(/role="option"/g).length, 12);
  assert.equal(html.match(/aria-selected="true"/g).length, 1);
  assert.match(html, /<div id="slash-option-h1" role="option" aria-selected="true"/);
  // The region is after the list and not in it, so it is still there when the list is not.
  assert.match(html, /<\/div><\/div><span class="ekd-option-list-announce" role="status"><\/span>$/);
  assert.ok(!/<style|<script/.test(html), 'the server markup carries a style or a script element');
  // No position from the server, which has no viewport: the stylesheet keeps
  // an unplaced list out of sight until the browser has placed it.
  assert.ok(!/data-placement|top:|left:/.test(html));
  assert.match(renderToString(list({ maxVisible: 5 })), /style="max-block-size:calc\(5 \* max\(var\(--sp-8\), 1lh \+/);
  assert.match(renderToString(list({ maxVisible: 0 })), /style="max-block-size:calc\(1 \* max\(var\(--sp-8\), 1lh \+/);
  assert.match(renderToString(list({ options: [] })), /<p class="ekd-option-list-empty">No block matches\.<\/p>/);

  // Hydration: React reports a mismatch through console.error.
  for (const props of [{}, { open: false }, { options: [] }]) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    container.innerHTML = renderToString(list(props));
    const errors = [];
    const error = console.error;
    console.error = (...args) => errors.push(args.join(' '));
    let root;
    await act(async () => { root = hydrateRoot(container, list(props)); });
    console.error = error;
    assert.deepEqual(errors, [], 'hydration reported a mismatch');
    if (props.open !== false) assert.ok(container.querySelector('.ekd-option-list').hasAttribute('data-placement'), 'a hydrated list was left unplaced');
    await act(async () => root.unmount());
    container.remove();
  }

  // The component is a client module, and the helpers beside it are not.
  const read = (path) => unscaleCss(readFileSync(new URL(path, import.meta.url), 'utf8'));
  assert.match(read('../dist/src/components/OptionList.js'), /^['"]use client['"]/);
  const helpers = read('../dist/src/components/optionListHelpers.js');
  assert.ok(!/['"]use client['"]/.test(helpers) && !/\buse[A-Z]\w*\(/.test(helpers), 'the helpers need a client boundary');

  // The stylesheet: the row height the component counts in, the two carriers
  // of the active option, forced colours, and no motion.
  const css = read('../dist/styles/option-list.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /\.ekd-option \{[^}]*min-block-size:\s*var\(--sp-8\)/);
  assert.match(css, /\.ekd-option-list \{[^}]*position:\s*fixed/);
  assert.match(css, /\.ekd-option-list \{[^}]*inline-size:\s*min\(20rem, calc\(100vw - 2 \* var\(--sp-4\)\)\)/);
  assert.match(css, /\.ekd-option-list-options \{[^}]*overflow-y:\s*auto/);
  assert.match(css, /\.ekd-option-list:not\(\[data-placement\]\) \{ visibility: hidden; \}/);
  // The list's text cannot be selected, so a right-click, a Control-click or
  // a long press on an option cannot move the page's one selection out of
  // the text. jsdom selects nothing on a press, so the rule is held here and
  // the behaviour was read in a browser.
  const surface = css.match(/\.ekd-option-list \{([^}]*)\}/)[1];
  for (const declaration of ['user-select: none;', '-webkit-user-select: none;', '-webkit-touch-callout: none;']) {
    assert.ok(surface.split('\n').some((line) => line.trim() === declaration), `the list does not declare ${declaration}`);
  }
  assert.ok(!/user-select:\s*(auto|text|all)/.test(css), 'part of the list can be selected');
  // One rule's declarations, by its whole selector, as a map. jsdom computes
  // no layout and no cascade worth reading, so each declaration that an
  // accessibility property rests on is held by name and by value. The rules
  // of the forced-colours block are read from that block alone.
  const escaped = (selector) => selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rule = (source, selector) => {
    const body = source.match(new RegExp(`(?:^|\\n)[ \\t]*${escaped(selector)} \\{([^}]*)\\}`))?.[1];
    assert.ok(body != null, `the stylesheet has no rule for ${selector}`);
    return new Map(body.split(';').map((line) => line.trim()).filter(Boolean).map((line) => {
      const colon = line.indexOf(':');
      return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
    }));
  };
  const forced = css.match(/@media \(forced-colors: active\) \{\n([\s\S]*?)\n\}/)?.[1];
  assert.ok(forced, 'the option list has no forced-colours block');
  const base = css.replace(/@media [^{]*\{\n[\s\S]*?\n\}/g, '');
  const holds = (declared, expected, where) => {
    for (const [property, value] of Object.entries(expected)) {
      assert.equal(declared.get(property), value, `${where} does not declare ${property}: ${value}`);
    }
  };

  // The active option: two carriers, and a boundary that has a width. The
  // row's border is what the accent is drawn in, so a border of no width is
  // an active row marked by its wash alone, which is 1.33:1 at most.
  const row = rule(base, '.ekd-option');
  assert.match(row.get('border') ?? '', /^[1-9]\d*px solid transparent$/, 'the row has no border for the active option to colour');
  holds(rule(base, '.ekd-option[aria-selected="true"]'), {
    background: 'var(--accent-soft)',
    'border-color': 'var(--accent)',
    'box-shadow': 'inset 0 0 0 1px var(--accent)',
  }, 'the active option');

  // The label and the detail share the row and both wrap (WCAG 1.4.10). The
  // detail had no limit once, and a citation key of forty characters left
  // the label one letter to a line and the list scrolling sideways at 320px.
  // The detail is as wide as its text up to half the row, and wraps inside
  // that; the label shrinks into the rest and wraps. Read in Chromium at
  // 320px; held here by the declarations.
  const label = rule(base, '.ekd-option-label');
  const detail = rule(base, '.ekd-option-detail');
  holds(label, { flex: '0 1 auto', 'min-inline-size': '0', 'overflow-wrap': 'anywhere' }, 'the label');
  holds(detail, { flex: 'none', 'max-inline-size': '50%', 'overflow-wrap': 'anywhere' }, 'the detail');
  for (const [name, declared] of [['label', label], ['detail', detail], ['row', row]]) {
    assert.ok(!declared.has('white-space'), `the ${name} sets white-space, and may no longer wrap`);
    for (const property of ['flex-shrink', 'flex-basis', 'inline-size', 'width', 'min-width']) {
      assert.ok(!declared.has(property), `the ${name} is held to a width by ${property}`);
    }
  }
  assert.ok(!detail.has('min-inline-size'), 'the detail has a least width, and can take the row from the label');
  // Each takes its direction from its own text, so "/h1" is not "h1/" in a
  // page that reads right to left. Text so marked is aligned by its own
  // direction too, so neither box grows to hold its text away from its edge
  // of the row: the label is first and the detail's auto margin takes it to the end.
  holds(label, { 'unicode-bidi': 'plaintext' }, 'the label');
  holds(detail, { 'unicode-bidi': 'plaintext' }, 'the detail');
  assert.ok(!row.has('justify-content'), 'the row distributes its items, and an icon would be set in the middle');
  assert.equal(detail.get('margin-inline-start'), 'auto', 'the detail is not pushed to the row\'s end');
  assert.ok(!label.has('text-align') && !detail.has('text-align'));
  // The detail's ink: --fg-2, which `check:contrast` holds at 4.5:1 on the
  // surface and on the active row's wash. --fg-3 does not hold in sepia dark.
  holds(detail, { color: 'var(--fg-2)' }, 'the detail');

  // Forced colours: the active row is taken out of them to be given the
  // system's selection pair, and the detail, which has an ink of its own, is
  // given the same pair's text colour. Without the first declaration the
  // pair is not drawn; without the last the detail keeps an ink chosen for
  // another ground.
  holds(rule(forced, '.ekd-option[aria-selected="true"]'), {
    'forced-color-adjust': 'none',
    background: 'Highlight',
    color: 'HighlightText',
    'border-color': 'Highlight',
    'box-shadow': 'none',
  }, 'the active option in forced colours');
  holds(rule(forced, '.ekd-option[aria-selected="true"] .ekd-option-detail'), { color: 'HighlightText' }, 'the detail of the active option in forced colours');

  assert.ok(!/transition|:hover|:focus|outline|text-overflow|nowrap|white-space:\s*pre/.test(css.replace(/\.ekd-option-list-announce \{[^}]*\}/, '')),
    'the list marks a hover or a focus, glides a row, or cuts a label short');
  // The one motion is the list coming in, and a reader who asks for reduced motion has none of it.
  assert.deepEqual(css.match(/animation:[^;]*;/g), ['animation: ekd-option-list-in var(--dur-base) var(--ease-soft);', 'animation: none;']);
  assert.ok(read('../dist/styles/base.css').includes('.ekd-option-list {'), 'styles.css does not carry the option list');
  assert.ok(read('../dist/styles/components.css').includes('.ekd-option-list {'));
});

/**
 * The stylesheet as a list of rules, read as the browser takes them: a selector's rule is every rule that names it,
 * in file order, and a property is read from the last that sets it (`ruleFor`, `declared`); `at` and `placeOf` say
 * where a rule and an at-rule stand among every block of the file. D4's case wrote these and D5's case reads with
 * them. `raw` is the stylesheet as it is built, comments stripped; `css` the same through `unscaleCss`.
 */
// The listbox draws the option list's surface and rows under its own class, with a shorter entry and two row states
// where the option list has one. Its own case holds those, so the option list's readers pass over them.
// So does a command dialog where several rows can be chosen, and so has it a case of its own.
// Only the list and what is inside it: a sibling combinator reaches out to an option list that is not the listbox's.
const ofTheListbox = (selector) => /^\.ekd-command-list\[aria-multiselectable="true"\] /.test(selector)
  || /^(?:\.ekd-option-list)?\.ekd-listbox-list/.test(selector)
  && !/[~+]/.test(selector.replace(/\([^()]*\)|\[[^\]]*\]/g, ''));

function cssRules(raw) {
  const css = unscaleCss(raw);
  const blocks = (text) => {
    const out = [];
    for (let i = 0; i < text.length;) {
      const open = text.indexOf('{', i);
      if (open < 0) break;
      let depth = 1;
      let j = open + 1;
      while (j < text.length && depth) {
        if (text[j] === '{') depth++;
        else if (text[j] === '}') depth--;
        j++;
      }
      const prelude = text.slice(i, open).trim();
      const body = text.slice(open + 1, j - 1);
      out.push(prelude.startsWith('@') ? { prelude, body, inner: blocks(body) } : { prelude, body });
      i = j;
    }
    return out;
  };
  const selectors = (prelude) => {
    const out = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i < prelude.length; i++) {
      if (prelude[i] === '(' || prelude[i] === '[') depth++;
      if (prelude[i] === ')' || prelude[i] === ']') depth--;
      if (prelude[i] === ',' && depth === 0) { out.push(prelude.slice(from, i).trim()); from = i + 1; }
    }
    out.push(prelude.slice(from).trim());
    return out;
  };
  const everything = blocks(css);
  const top = everything.filter((b) => !b.inner);
  const media = everything.filter((b) => b.inner);
  const rawTop = blocks(raw).filter((b) => !b.inner);
  // The browser takes the last declaration among rules of equal weight, and a rule that names a selector twice
  // is two rules of one weight: so a selector's rule is every rule that names it, in file order, and a property
  // is read from the last that sets it. A rule added later in the file that undoes a promise is seen here.
  const ruleFor = (selector, list = top) => {
    const same = list.filter((b) => selectors(b.prelude).includes(selector));
    return same.length ? { prelude: same.at(-1).prelude, body: same.map((b) => b.body).join(';'), count: same.length } : undefined;
  };
  // Where the last rule that names a selector stands, among every block of the file, `@media` and `@supports` included.
  const at = (selector) => everything.findLastIndex((b) => !b.inner && selectors(b.prelude).includes(selector));
  // Where the last at-rule with this query that holds a rule for the selector stands.
  const placeOf = (query, selector) => everything.findLastIndex((b) => b.inner && b.prelude === query && b.inner.some((r) => selectors(r.prelude).includes(selector)));
  const declared = (rule, property) => rule?.body.split(';').map((d) => d.trim()).findLast((d) => d.startsWith(`${property}:`))?.slice(property.length + 1).trim();
  return { css, blocks, selectors, everything, top, media, rawTop, ruleFor, at, placeOf, declared };
}

// The shared controls take the prototype's values (slice D5): the button, the
// pressed toggle, the tooltip and the option list. Each promise below is held
// three ways, because each way alone is undone by a rule that the others see.
//
// 1. By the browser's own order: `cssRules` (D4's readers, shared) reads a
//    selector's rule as every rule that names it, a property from the last
//    that sets it, and `at` and `placeOf` say where a rule and an at-rule stand.
// 2. By who sets what: for each promised property, every rule in the whole
//    aggregate stylesheet that names the control's class, in a media query or
//    out of one, in any weight, is listed, and the list is compared to the
//    rules that are meant to set it. A later rule, a heavier selector or a
//    block moved above the rule it overrides is another entry in that list.
//    `!important` is refused in the five families.
// 3. By the cascade in jsdom, on the markup the package draws, inside its
//    wrappers (a button inside `.ekd-tooltip`, the tooltip's content inside
//    `.ekd-tooltip[data-open]`, a row in the list): jsdom applies rules in file
//    order and resolves no `var()`, so a value is the token it names.
//
// jsdom runs no media query and draws no generated content, so those are held by
// the text and the place of the rule; and a scaled length is read raw as well as
// through `unscaleCss`, since the factor is the promise and the strip hides it.
await it('The button, the pressed toggle, the tooltip and the option list take the prototype\'s values', async () => {
  const { readFileSync } = await import('node:fs');
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const raw = (file) => strip(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8'));
  const agg = cssRules(raw('components.css'));
  const { css, selectors, everything, ruleFor, at, placeOf, declared } = agg;
  const COARSE = '@media (pointer: coarse), (max-width: 759px)';
  const FORCED = '@media (forced-colors: active)';
  const escaped = (selector) => selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const styleOf = (markup, id) => {
    const win = new JSDOM(`<style>${css}</style>${markup}`).window;
    return win.getComputedStyle(win.document.getElementById(id));
  };
  // The token values, as the pixels they are at --scale 1.
  const tokens = unscaleCss(readFileSync(new URL('../tokens/generated/tokens.css', import.meta.url), 'utf8'));
  const px = (name) => {
    const value = tokens.match(new RegExp(`--${name}:\\s*(-?[\\d.]+)(px|rem);`));
    assert.ok(value, `--${name} is not a length in the token layer`);
    return Number(value[1]) * (value[2] === 'rem' ? 16 : 1);
  };

  // Every rule of the aggregate with the at-rule it stands in, one entry per selector of a list, in file order.
  const rules = [];
  const walk = (list, context) => list.forEach((b) => {
    if (b.inner) walk(b.inner, b.prelude);
    else selectors(b.prelude).forEach((selector) => rules.push({ selector, context, body: b.body }));
  });
  walk(everything, '');
  // The rules that name a control's class and set a property, as "selector" or "selector @ at-rule", in file order.
  const setters = (family, ...properties) => rules
    .filter((r) => !ofTheListbox(r.selector) && family.test(r.selector) && properties.some((p) => new RegExp(`(^|;)\\s*${escaped(p)}\\s*:`).test(r.body)))
    .map((r) => (r.context ? `${r.selector} @ ${r.context}` : r.selector));
  const only = (family, property, expected, what) => assert.deepEqual(setters(family, property), expected, `${what}: a rule other than the intended ones sets ${property}`);
  const none = (family, properties, what) => properties.forEach((p) => only(family, p, [], what));

  const BUTTON = /\.ekd-button(?![\w-])/;
  const TOGGLE = /\.ekd-toggle(?![\w-])/;
  const TIP = /\.ekd-tooltip-content(?![\w-])/;
  const ROW = /\.ekd-option(?![\w-])/;
  const LIST = /\.ekd-option-list(?![\w-])/;
  // No `!important` in any of the five families: it outranks every order and weight that is read here.
  for (const [name, family] of [['button', BUTTON], ['toggle', TOGGLE], ['tooltip', TIP], ['option row', ROW], ['option list', LIST]]) {
    const bad = rules.filter((r) => family.test(r.selector) && /!important/.test(r.body)).map((r) => r.selector);
    assert.deepEqual(bad, [], `the ${name} family has an !important, which outranks every rule read here`);
  }

  // ---- The button -----------------------------------------------------------
  const ICON = '.ekd-button[data-icon-only]';
  const base = ruleFor('.ekd-button');
  const val = (rule, property) => declared(rule, property);
  assert.equal(val(base, 'font-size'), 'var(--fs-base)', 'the button is not 15px');
  assert.equal(val(base, 'font-weight'), 'var(--fw-medium)', 'the button is not at weight 500');
  assert.equal(val(base, 'letter-spacing'), 'var(--tr-normal)', 'the button is tracked, and its label is wider than the prototype\'s');
  assert.equal(val(base, 'line-height'), 'var(--lh-normal)');
  assert.equal(val(base, 'min-block-size'), 'var(--sp-8)', 'the button is not 40px high');
  assert.equal(val(base, 'gap'), '6px', 'the button has not a 6px gap');
  for (const property of ['weight', 'letter-spacing', 'line-height', 'gap']) only(BUTTON, property === 'weight' ? 'font-weight' : property, ['.ekd-button'], `the button's ${property}`);
  // The small button is the one other size of type, and says so in a rule of its own: 13px, `--fs-sm`.
  const SMALL = '.ekd-button[data-size="small"]';
  const SMALL_ICON = '.ekd-button[data-size="small"][data-icon-only]';
  only(BUTTON, 'font-size', ['.ekd-button', SMALL], 'the button\'s font-size');
  assert.equal(val(ruleFor(SMALL), 'font-size'), 'var(--fs-sm)', 'the small button is not 13px');
  assert.equal(val(ruleFor(SMALL), 'min-block-size'), 'var(--sp-7)', 'the small button is not 32px high');
  assert.equal(val(ruleFor(SMALL), 'padding-inline'), 'var(--sp-3)', 'the small button\'s padding is not 12px');
  assert.equal(val(ruleFor(SMALL_ICON), 'inline-size'), 'var(--sp-7)', 'the small icon-only square is not 32px');
  assert.equal(val(ruleFor(SMALL_ICON), 'block-size'), 'var(--sp-7)', 'the small icon-only square is not 32px');
  // The target is a height, and only the icon-only square has a width of its own; a least width, a fixed height
  // or `nowrap` on the labelled button would take away the floor a flex item has, or the room a wrapped label needs.
  const both = (selector) => [selector, `${selector} @ ${COARSE}`];
  // File order: the rule, the small one, and then the same two on touch, which come last so they win.
  const sizes = (a, b) => [a, b, `${a} @ ${COARSE}`, `${b} @ ${COARSE}`];
  only(BUTTON, 'min-block-size', sizes('.ekd-button', SMALL), 'the button\'s target');
  // `holdWidth={false}` gives no size to the button: it takes the room from the label not shown (case below).
  const FITTED = '.ekd-button[data-hold-width="false"] .ekd-button-label[data-hidden]';
  for (const property of ['block-size', 'height', 'max-block-size', 'max-height']) only(BUTTON, property, property === 'block-size' ? [FITTED, ...sizes(ICON, SMALL_ICON)] : [], `a button's ${property}`);
  only(BUTTON, 'inline-size', [FITTED, ...sizes(ICON, SMALL_ICON)], 'the icon-only square\'s width');
  none(BUTTON, ['width', 'min-inline-size', 'min-width', 'max-inline-size', 'max-width', 'white-space', 'text-wrap'], 'the button');
  only(BUTTON, 'padding', ['.ekd-button', ICON], 'the button\'s padding');
  none(BUTTON, ['padding-block', 'padding-top', 'padding-bottom', 'padding-left', 'padding-right', 'padding-block-start', 'padding-block-end', 'padding-inline-end'], 'the button');
  // The inline padding is three things and no others: the small button's and the quiet button's 12px, and the nudge
  // an icon before the label takes from whichever padding the button has. Written in that order, so the later wins.
  const QUIET = '.ekd-button[data-variant="quiet"]';
  const LEAD = '.ekd-button[data-leading-icon]';
  const QUIET_LEAD = '.ekd-button[data-variant="quiet"][data-leading-icon]';
  only(BUTTON, 'padding-inline', [SMALL, QUIET], 'the button\'s inline padding');
  only(BUTTON, 'padding-inline-start', [LEAD, QUIET_LEAD], 'the button\'s start padding, the icon\'s nudge');
  assert.equal(val(ruleFor(QUIET), 'padding-inline'), 'var(--sp-3)', 'the quiet button\'s padding is not 12px');
  assert.equal(val(ruleFor(LEAD), 'padding-inline-start'), 'calc(var(--sp-4) - 2px * var(--scale))', 'a bordered button\'s icon is not nudged 2px in from 16px');
  assert.equal(val(ruleFor(QUIET_LEAD), 'padding-inline-start'), 'calc(var(--sp-3) - 2px * var(--scale))', 'a quiet button\'s icon is not nudged 2px in from 12px');
  assert.ok(at(SMALL) < at(LEAD) && at(QUIET) < at(QUIET_LEAD) && at(LEAD) < at(QUIET_LEAD), 'the padding rules are not in the order that lets the nudge win');
  assert.ok(at(QUIET) < at(ICON) && at(SMALL) < at(ICON), 'the icon-only square\'s padding of 0 comes before a padding that would win over it');
  only(BUTTON, 'flex', ['.ekd-button > svg', ICON], 'the button\'s flex');
  none(BUTTON, ['flex-shrink', 'flex-basis', 'flex-grow'], 'the button');
  assert.equal(val(ruleFor(ICON), 'flex'), 'none', 'an icon-only button can shrink below its square in a squeezed row');
  assert.equal(val(ruleFor(ICON), 'inline-size'), 'var(--sp-8)');
  assert.equal(val(ruleFor(ICON), 'block-size'), 'var(--sp-8)');
  assert.equal(val(ruleFor(ICON), 'padding'), '0');
  assert.ok(!rules.some((r) => BUTTON.test(r.selector) && /::(?:after|before)/.test(r.selector) && /\[data-icon-only\]/.test(r.selector)), 'the icon-only button draws a pseudo-element past its box');
  // Every variant, as a button and as a link, and inside the tooltip that wraps an icon-only one: the cascade in jsdom.
  for (const tag of ['button', 'a']) {
    for (const variant of ['primary', 'secondary', 'quiet', 'destructive']) {
      const style = styleOf(`<span class="ekd-tooltip"><${tag} id="b" class="ekd-button" data-variant="${variant}"${tag === 'a' ? ' href="/"' : ''}>x</${tag}></span>`, 'b');
      const where = `a ${variant} ${tag === 'a' ? 'ButtonLink' : 'Button'}`;
      assert.equal(style.getPropertyValue('font-size'), 'var(--fs-base)', `${where} is not 15px`);
      assert.equal(style.getPropertyValue('font-weight'), 'var(--fw-medium)', `${where} is not at weight 500`);
      assert.equal(style.getPropertyValue('letter-spacing'), 'var(--tr-normal)', `${where} is tracked`);
      assert.equal(style.getPropertyValue('min-block-size'), 'var(--sp-8)', `${where} is not 40px high`);
      assert.equal(style.getPropertyValue('gap'), '6px', `${where} has not a 6px gap`);
      assert.ok(['', '0', 'auto'].includes(style.getPropertyValue('min-inline-size')), `${where} has a least width`);
      assert.ok(['', 'auto', 'none'].includes(style.getPropertyValue('block-size')) && ['', 'auto', 'none'].includes(style.getPropertyValue('height')), `${where} has a fixed height, and a wrapped label overflows it`);
    }
  }
  const iconStyle = styleOf('<span class="ekd-tooltip"><button id="i" class="ekd-button" data-variant="quiet" data-icon-only></button></span>', 'i');
  assert.equal(iconStyle.getPropertyValue('block-size'), 'var(--sp-8)', 'the icon-only button, inside its tooltip, is not 40px high');
  assert.equal(iconStyle.getPropertyValue('inline-size'), 'var(--sp-8)', 'the icon-only button, inside its tooltip, is not 40px wide');
  assert.equal(px('fs-base'), 15, '--fs-base is no longer 15px');
  assert.equal(px('sp-8'), 40, '--sp-8 is no longer 40px');
  assert.match(tokens, /--fw-medium:\s*500;/, '--fw-medium is no longer 500');
  // One line of text never reaches the least height, so a button of one line is the target and not a fraction over it.
  const [padBlock, padInline] = val(base, 'padding').split(' ');
  const line = px('fs-base') * Number(tokens.match(/--lh-normal:\s*([\d.]+);/)[1]);
  assert.equal(padBlock, 'var(--sp-1)', 'the block padding is not the step that keeps one line under the target');
  assert.ok(line + 2 * px('sp-1') + 2 < px('sp-8'), `one line is ${line + 2 * px('sp-1') + 2}px, which meets the ${px('sp-8')}px target and makes a button taller than it`);
  assert.ok(line + 2 * px('sp-1') + 2 > px('sp-8') - 12, 'the block padding is so small that a wrapped label touches the border');
  // The gap and the touch sizes are lengths with the interface scale in them: read raw, since `unscaleCss` strips the factor.
  assert.match(raw('components.css'), /\.ekd-button \{[^}]*gap:\s*calc\(6px \* var\(--scale\)\);/, 'the gap beside an icon does not take the interface scale');
  const coarseRaw = agg.blocks(raw('components.css')).filter((b) => b.inner && b.prelude === COARSE);
  // The block is one, comes after the rules it overrides, and holds the button's and the row's targets, 44px, scaled.
  const holders = (selector) => everything.filter((b) => b.inner && b.prelude === COARSE && b.inner.some((r) => selectors(r.prelude).includes(selector))).length;
  for (const selector of ['.ekd-button', ICON, '.ekd-option']) {
    assert.equal(holders(selector), 1, `${selector} is in ${holders(selector)} blocks of ${COARSE}, not one`);
    assert.ok(at(selector) < placeOf(COARSE, selector), `the ${COARSE} block comes before ${selector}, so the base rule wins on touch`);
  }
  const coarseBody = (selector) => coarseRaw.flatMap((b) => b.inner).find((r) => selectors(r.prelude).includes(selector))?.body.replace(/\s+/g, ' ').trim();
  assert.equal(coarseBody('.ekd-button'), 'min-block-size: calc(44px * var(--scale));', 'a coarse pointer, or a narrow window, does not give the button a 44px target');
  assert.equal(coarseBody(ICON), 'inline-size: calc(44px * var(--scale)); block-size: calc(44px * var(--scale));', 'it does not give the icon-only square 44px');
  assert.equal(coarseBody('.ekd-option'), 'min-block-size: calc(44px * var(--scale));', 'it does not give a row 44px');
  // The tooltip's long press (slice D8) names a button under a coarse pointer to keep the browser's own long press off
  // it. A rule that declares only those three properties sets no size; one that declares anything else is still caught.
  const sizesNothing = (r) => r.body.split(';').map((d) => d.split(':')[0].trim()).filter(Boolean).every((p) => /^(?:-webkit-)?user-select$|^-webkit-touch-callout$/.test(p));
  assert.ok(!everything.some((b) => b.inner && /pointer|max-width: 759px/.test(b.prelude) && b.prelude !== COARSE && b.inner.some((r) => !sizesNothing(r) && selectors(r.prelude).some((s) => BUTTON.test(s) || ROW.test(s)))), 'another media query sets a size of the button or a row');
  // The edge margins are the inline padding and the border: the quiet button's 12px, and where an icon leads the
  // start edge, the 2px less its padding has there. Only the quiet button has an edge.
  assert.equal(padInline, 'var(--sp-4)');
  const quietPad = val(ruleFor(QUIET), 'padding-inline');
  for (const edge of ['start', 'end']) {
    assert.equal(
      val(ruleFor(`.ekd-button[data-variant="quiet"][data-edge="${edge}"]:not([data-icon-only])`), `margin-inline-${edge}`),
      `calc(-1 * (${quietPad} + 1px))`,
      `the ${edge} margin is not the quiet button's inline padding and the border`,
    );
  }
  assert.equal(
    val(ruleFor('.ekd-button[data-variant="quiet"][data-edge="start"][data-leading-icon]'), 'margin-inline-start'),
    `calc(-1 * (${quietPad} - 2px * var(--scale) + 1px))`,
    'the start margin of a button with a leading icon is not the padding it has there and the border',
  );
  assert.ok(at('.ekd-button[data-variant="quiet"][data-edge="start"]:not([data-icon-only])') < at('.ekd-button[data-variant="quiet"][data-edge="start"][data-leading-icon]'), 'the icon\'s margin comes before the margin it must win over');

  // ---- The pressed toggle ---------------------------------------------------
  const BAR = '.ekd-toggle[aria-pressed="true"]::after';
  const PRESSED = '.ekd-toggle[aria-pressed="true"]';
  // A toolbar's category button that holds something on (slice D12) is drawn by the same rules, beside the pressed one.
  const ON = '.ekd-toggle[data-on]';
  const ON_BAR = '.ekd-toggle[data-on]::after';
  // Mixed (slice D16) has a dash and no wash; a toggle that opens a panel takes the wash while it is open.
  const MIXED = '.ekd-toggle[aria-pressed="mixed"]';
  const MIXED_BAR = '.ekd-toggle[aria-pressed="mixed"]::after';
  const OPEN = '.ekd-toggle[aria-expanded="true"]:not(.ekd-toolbar-category, :disabled, [aria-disabled="true"])';
  assert.equal(val(ruleFor('.ekd-toggle'), 'position'), 'relative', 'the toggle does not hold its bar');
  assert.equal(val(ruleFor('.ekd-toggle'), 'min-inline-size'), 'var(--sp-7)', 'the toggle is not 32px');
  assert.equal(val(ruleFor('.ekd-toggle'), 'min-block-size'), 'var(--sp-7)', 'the toggle is not 32px');
  only(TOGGLE, 'min-block-size', both('.ekd-toggle'), 'the toggle\'s size');
  only(TOGGLE, 'min-inline-size', both('.ekd-toggle'), 'the toggle\'s size');
  assert.equal(val(ruleFor(PRESSED), 'background'), 'var(--accent-soft)', 'the pressed toggle has no wash');
  // The bar is the only mark, so no later rule draws a boundary beside it, in colour or in the bar's size.
  only(TOGGLE, 'border-color', ['.ekd-toggle:disabled', '.ekd-toggle[aria-disabled="true"]'], 'the toggle\'s boundary');
  only(TOGGLE, 'border-width', [`${PRESSED}:not(:disabled, [aria-disabled="true"]) @ ${FORCED}`, `${ON}:not(:disabled, [aria-disabled="true"]) @ ${FORCED}`, `${MIXED}:not(:disabled, [aria-disabled="true"]) @ ${FORCED}`, `${OPEN} @ ${FORCED}`], 'the toggle\'s boundary');
  none(TOGGLE, ['border-top-color', 'border-bottom-color', 'border-left-color', 'border-right-color', 'border-block-color', 'border-inline-color', 'outline', 'box-shadow'], 'the toggle');
  only(TOGGLE, 'border', ['.ekd-toggle'], 'the toggle\'s border');
  assert.equal(val(ruleFor('.ekd-toggle'), 'border'), '1px solid transparent');
  const bar = ruleFor(BAR);
  assert.equal(bar?.count, 1, 'the bar is drawn by more than one rule');
  for (const [property, value] of Object.entries({ content: '""', position: 'absolute', 'block-size': '2px', 'inset-block-end': '1px', 'margin-inline': '-1px', background: 'var(--accent)' })) {
    assert.equal(val(bar, property), value, `the pressed toggle's bar does not declare ${property}: ${value}`);
  }
  assert.match(raw('components.css'), /\.ekd-toggle\[aria-pressed="true"\]::after,\s*\.ekd-toggle\[data-on\]::after \{[^}]*inset-inline:\s*calc\(6px \* var\(--scale\)\);/, 'the bar\'s inset does not take the interface scale');
  assert.equal(val(bar, 'inset-inline'), '6px');
  only(TOGGLE, 'block-size', [BAR, ON_BAR, MIXED_BAR], 'the bar\'s height');
  none(TOGGLE, ['height', 'max-block-size', 'width', 'inset-block-start', 'top'], 'the toggle and its bar');
  only(TOGGLE, 'inline-size', [MIXED_BAR], 'the dash\'s length');
  only(TOGGLE, 'content', [BAR, ON_BAR, MIXED_BAR], 'the bar\'s content');
  only(TOGGLE, 'inset-inline', [BAR, ON_BAR, MIXED_BAR], 'the bar\'s inset');
  only(TOGGLE, 'margin-inline', [BAR, ON_BAR, MIXED_BAR], 'the bar\'s margin');
  assert.deepEqual(setters(TOGGLE, 'background'), ['.ekd-toggle', '.ekd-toggle:hover', PRESSED, ON, BAR, ON_BAR, MIXED_BAR, OPEN, '.ekd-toggle:disabled', '.ekd-toggle[aria-disabled="true"]', `${BAR} @ ${FORCED}`, `${ON_BAR} @ ${FORCED}`, `${MIXED_BAR} @ ${FORCED}`], 'a rule other than the intended ones sets the toggle\'s ground, or the bar\'s');
  // No motion on a surface already on screen: no transition, animation or transform on the bar.
  assert.deepEqual(rules.filter((r) => TOGGLE.test(r.selector) && /::after/.test(r.selector) && /(^|;)\s*(transition|animation|transform|translate|scale|rotate)\s*:/.test(r.body)).map((r) => r.selector), [], 'the bar draws in, and moves a surface already on screen');
  // Order: hover, then pressed (so hover does not hide the wash), then the bar, then unavailable (which holds over them).
  assert.ok(at('.ekd-toggle:hover') < at(PRESSED) && at(PRESSED) < at(BAR) && at(BAR) < at('.ekd-toggle:disabled'), 'the toggle\'s rules are out of order: hover, pressed, bar, unavailable');
  // Unavailable shows no bar and, in forced colours, no heavier boundary either: the two modes agree.
  assert.equal(val(ruleFor('.ekd-toggle:disabled::after'), 'display'), 'none', 'a disabled pressed toggle still shows its bar');
  assert.equal(val(ruleFor('.ekd-toggle[aria-disabled="true"]::after'), 'display'), 'none', 'a pressed toggle that is aria-disabled still shows its bar');
  only(TOGGLE, 'display', ['.ekd-toggle', '.ekd-toggle:disabled::after', '.ekd-toggle[aria-disabled="true"]::after'], 'the toggle\'s display');
  const forcedBlock = everything.find((b) => b.inner && b.prelude === FORCED && b.inner.some((r) => selectors(r.prelude).includes(BAR)));
  assert.ok(forcedBlock, 'the pressed bar does not survive forced colours');
  const forcedBar = ruleFor(BAR, forcedBlock.inner);
  assert.equal(val(forcedBar, 'forced-color-adjust'), 'none', 'the bar is forced to the ground in forced colours');
  assert.equal(val(forcedBar, 'background'), 'ButtonText', 'the bar is not the button\'s text colour in forced colours');
  assert.equal(val(ruleFor(`${PRESSED}:not(:disabled, [aria-disabled="true"])`, forcedBlock.inner), 'border-width'), '2px', 'the pressed toggle has no heavier boundary in forced colours, or an unavailable one has');
  assert.ok(placeOf(FORCED, BAR) > at(BAR), 'the forced-colours rule for the bar comes before the bar, and loses to it');

  // ---- The tooltip ----------------------------------------------------------
  const tip = ruleFor('.ekd-tooltip-content');
  for (const [property, value] of Object.entries({ background: 'var(--fg-1)', color: 'var(--bg-surface)', border: '0', outline: '1px solid transparent', 'outline-offset': '-1px', 'box-shadow': 'var(--shadow-2)' })) {
    assert.equal(val(tip, property), value, `the tooltip does not declare ${property}: ${value}`);
    // The key hint inside the tip takes the tip's ink: its own color, which is the tip's text colour inherited.
    only(TIP, property, property === 'color' ? ['.ekd-tooltip-content', '.ekd-tooltip-content .ekd-kbd'] : ['.ekd-tooltip-content'], `the tooltip's ${property}`);
  }
  none(TIP, ['background-color', 'filter', 'mix-blend-mode', 'border-width', 'border-style', 'outline-color', 'outline-width', 'outline-style'], 'the tooltip');
  only(TIP, 'border-color', ['.ekd-tooltip-content .ekd-kbd'], 'the tooltip');
  assert.ok(!/#[0-9a-f]{3,8}\b|rgb\(|hsl\(|oklch\(|color-mix\(/i.test(tip.body), 'the tooltip names a raw colour');
  const open = styleOf('<span class="ekd-tooltip" data-open data-placement="bottom"><button class="ekd-button">x</button><span id="t" class="ekd-tooltip-content">Bold</span></span>', 't');
  assert.equal(open.getPropertyValue('color'), 'var(--bg-surface)', 'the open tooltip\'s text is not the surface colour');
  assert.ok(['var(--fg-1)'].includes(open.getPropertyValue('background-color')) || open.getPropertyValue('background') === 'var(--fg-1)' || open.getPropertyValue('background-color') === '', 'the open tooltip\'s ground is not the ink');

  // ---- The option list ------------------------------------------------------
  const row = ruleFor('.ekd-option');
  assert.equal(val(row, 'min-block-size'), 'var(--sp-8)', 'a row is not 40px');
  assert.equal(val(row, 'box-sizing'), 'border-box');
  assert.equal(val(row, 'border'), '1px solid transparent');
  assert.equal(val(row, 'border-radius'), '0', 'a plain row has a radius, and its hairline ends in a hook at each corner');
  only(ROW, 'min-block-size', both('.ekd-option'), 'a row\'s height');
  none(ROW, ['block-size', 'height', 'max-block-size', 'max-height'], 'a row');
  only(ROW, 'border-radius', ['.ekd-option', '.ekd-option[aria-selected="true"]'], 'a row\'s radius');
  assert.equal(val(ruleFor('.ekd-option[aria-selected="true"]'), 'border-radius'), 'var(--radius-sm)', 'the chosen row has no radius, so its frame is square');
  assert.equal(val(ruleFor('.ekd-option-list'), 'font-size'), 'var(--fs-base)', 'the list\'s text is not 15px');
  only(LIST, 'font-size', ['.ekd-option-list'], 'the list\'s text');
  none(ROW, ['font-size'], 'a row');
  // The hairline: the first row has none, every row after it has --rule above it, the chosen row's frame is whole on four
  // sides, and the row after the chosen one has none, so the frame stands alone. By the rules that set the top border
  // and their order, since jsdom reads a shorthand with a `var()` as nothing.
  only(ROW, 'border-block-start-color', ['.ekd-option + .ekd-option', '.ekd-option[aria-selected="true"] + .ekd-option'], 'the hairline between rows');
  none(ROW, ['border-top', 'border-top-color', 'border-block-start', 'border-block', 'border-block-color', 'border-top-width', 'border-block-start-width', 'border-width', 'border-bottom', 'border-bottom-color', 'border-block-end', 'border-block-end-color', 'border-left', 'border-left-color', 'border-right', 'border-right-color', 'border-inline', 'border-inline-start', 'border-inline-end', 'border-inline-color', 'border-inline-start-color', 'border-inline-end-color', 'border-inline-width', 'border-inline-start-width', 'border-inline-end-width', 'outline'], 'a row');
  only(ROW, 'border-color', ['.ekd-option[aria-selected="true"]', `.ekd-option[aria-selected="true"] @ ${FORCED}`], 'the chosen row\'s frame');
  assert.equal(val(ruleFor('.ekd-option + .ekd-option'), 'border-block-start-color'), 'var(--rule)');
  assert.equal(val(ruleFor('.ekd-option[aria-selected="true"] + .ekd-option'), 'border-block-start-color'), 'transparent', 'the row after the chosen one has a hairline touching the frame');
  assert.equal(val(ruleFor('.ekd-option[aria-selected="true"]'), 'border-color'), 'var(--accent)', 'the chosen row is not framed on every side');
  assert.equal(val(ruleFor('.ekd-option[aria-selected="true"]'), 'background'), 'var(--accent-soft)', 'the chosen row has no wash');
  assert.equal(val(ruleFor('.ekd-option[aria-selected="true"]'), 'box-shadow'), 'inset 0 0 0 1px var(--accent)');
  // Order: the row, the hairline, the chosen row's frame over it, and the frame standing alone over the hairline below.
  assert.ok(at('.ekd-option') < at('.ekd-option + .ekd-option') && at('.ekd-option + .ekd-option') < at('.ekd-option[aria-selected="true"]') && at('.ekd-option[aria-selected="true"]') < at('.ekd-option[aria-selected="true"] + .ekd-option'), 'the row, the hairline, the chosen row and the row after it are out of order, and a frame is met by a hairline');
  // The same in jsdom, on four rows and the chosen one third: row 1 none, row 2 the hairline, row 4 none.
  const rows = '<div class="ekd-option-list"><div class="ekd-option-list-options"><div id="r1" class="ekd-option" aria-selected="false">a</div><div id="r2" class="ekd-option" aria-selected="false">b</div><div id="r3" class="ekd-option" aria-selected="true">c</div><div id="r4" class="ekd-option" aria-selected="false">d</div></div></div>';
  const above = (id) => styleOf(rows, id).getPropertyValue('border-block-start-color');
  assert.notEqual(above('r1'), 'var(--rule)', 'the first row has a hairline above it');
  assert.equal(styleOf(rows, 'r1').getPropertyValue('border-top-color'), 'rgba(0, 0, 0, 0)', 'the first row\'s top border is drawn');
  assert.equal(above('r2'), 'var(--rule)', 'a row after the first has no hairline above it');
  assert.equal(above('r4'), 'rgba(0, 0, 0, 0)', 'the row after the chosen one has a hairline above it');
  assert.equal(styleOf(rows, 'r1').getPropertyValue('min-block-size'), 'var(--sp-8)');
  assert.ok(['0', '0px'].includes(styleOf(rows, 'r1').getPropertyValue('border-radius')), 'a plain row is rounded');
  // No stripe at one edge, by any mechanism: no pseudo-element on a row, no gradient, no one-sided border.
  assert.deepEqual(rules.filter((r) => ROW.test(r.selector) && /::(?:before|after)/.test(r.selector)).map((r) => r.selector), [], 'a row draws a pseudo-element, which is how a stripe is made');
  assert.deepEqual(rules.filter((r) => (ROW.test(r.selector) || LIST.test(r.selector)) && /gradient\(/.test(r.body)).map((r) => r.selector), [], 'the option list draws a gradient');
  assert.deepEqual(rules.filter((r) => ROW.test(r.selector) && /inset \d/.test(r.body.replace('inset 0 0 0 1px var(--accent)', ''))).map((r) => r.selector), [], 'a row draws an inset line other than the frame\'s own');
  // Hairlines and the frame are 1px on every screen: nothing takes the interface scale in a border.
  assert.ok(!/border[^;]*var\(--scale\)/.test(raw('components.css').match(/\.ekd-option \{[\s\S]*?\.ekd-option-list-empty/)[0]), 'a border in the option list takes the interface scale');
  // The sum the component counts in is the row: the least term is the row's height, the padding is the row's, and the
  // 2px are the two borders. Hold them together, or a reader at 200% sees fewer rows than `maxVisible`.
  const sum = readFileSync(new URL('../dist/src/components/OptionList.js', import.meta.url), 'utf8').match(/max\(var\(--sp-(\d+)\), 1lh \+ 2 \* var\(--sp-(\d+)\) \+ (\d+)px\)/);
  assert.ok(sum, 'the component no longer counts a row as `max(least, 1lh + 2 * padding + borders)`');
  assert.equal(`var(--sp-${sum[1]})`, val(row, 'min-block-size'), 'the component counts rows of a height the stylesheet does not give them');
  assert.equal(`var(--sp-${sum[2]})`, val(row, 'padding').split(' ')[0], 'the component counts a row\'s padding as one the stylesheet does not give it');
  assert.equal(Number(sum[3]), 2 * Number(val(row, 'border').match(/^(\d+)px/)[1]), 'the component counts a row\'s borders as other than its two');

  // ---- Held since the reviews of slice D5 (d5-b.md, "the limit the method has") ---------------------------------
  // The reader above looks for rules by the class a family is named by. A rule can reach the same box by another
  // name, and each of the five mistakes below did: a child combinator on the list's own class, a second attribute
  // on the icon-only button, a token set in the tooltip's scope, a descendant of the toolbar. So these look at every
  // rule that names any class of a family, and compare what it sets to what is meant to set it.
  const OPTION = /\.ekd-option(?![\w-])|\.ekd-option-(?:list-options|label|detail|icon|match)(?![\w-])/;
  // The chosen row's top side is the frame's, and a hairline for another row only: whatever rule names an option
  // class and sets a colour, a width or a style for the top side is one of the four the case already reads.
  assert.deepEqual(setters(OPTION, 'border-top-color', 'border-top', 'border-top-style', 'border-top-width', 'border-block', 'border-block-color', 'border-block-style', 'border-block-width', 'border-block-start', 'border-block-start-style', 'border-block-start-width'), [], 'a rule that names an option class sets the top side of a row, and can take it back from the chosen row\'s frame');
  assert.deepEqual(setters(OPTION, 'border-block-start-color'), ['.ekd-option + .ekd-option', '.ekd-option[aria-selected="true"] + .ekd-option'], 'a rule other than the two hairline rules sets the colour of a row\'s top side');
  assert.deepEqual(setters(OPTION, 'border-color'), ['.ekd-option[aria-selected="true"]', `.ekd-option[aria-selected="true"] @ ${FORCED}`], 'a rule other than the chosen row\'s sets a row\'s border colour');
  assert.deepEqual(setters(OPTION, 'border', 'border-width', 'border-style'), ['.ekd-option'], 'a rule other than the row\'s own sets its border');
  // In jsdom, the chosen row among its siblings, as the component draws them: no rule reaches its top side but its own.
  const among = '<div class="ekd-option-list"><div class="ekd-option-list-options"><div id="a" class="ekd-option" aria-selected="false">a</div><div id="b" class="ekd-option" aria-selected="true">b</div><div id="c" class="ekd-option" aria-selected="false">c</div></div></div>';
  // The physical side only: jsdom reads the logical longhand the hairline rule sets, and not the shorthand with a var() the frame sets.
  for (const property of ['border-top-color']) {
    assert.notEqual(styleOf(among, 'b').getPropertyValue(property), 'var(--rule)', `the chosen row's top side is the hairline's, by ${property}`);
  }
  // A tooltip's wrapper is as wide as what it holds: nothing gives it a floor or lets it give way in a squeezed row.
  const WRAPPER = /\.ekd-tooltip(?![\w-])/;
  for (const property of ['min-inline-size', 'min-width', 'flex', 'flex-shrink', 'flex-basis', 'overflow', 'inline-size', 'width', 'max-inline-size', 'max-width', 'contain', 'zoom']) {
    assert.deepEqual(setters(WRAPPER, property).filter((s) => !/-content|-trigger/.test(s)), [], `the tooltip's wrapper has ${property}, and an icon-only button in it can give way in a squeezed row`);
  }
  // The pressed bar survives forced colours, and nothing takes it back: no other rule sets forced-color-adjust on the
  // toggle or its bar, and the bar's own rule is the forced block's.
  assert.deepEqual(setters(TOGGLE, 'forced-color-adjust'), [`${BAR} @ ${FORCED}`, `${ON_BAR} @ ${FORCED}`, `${MIXED_BAR} @ ${FORCED}`],'a rule other than the forced block\'s sets forced-color-adjust on a toggle or its bar');
  assert.deepEqual(setters(TOGGLE, 'color').filter((s) => !/:disabled|aria-disabled/.test(s)), ['.ekd-toggle'], 'a rule other than the intended ones sets the toggle\'s ink');
  // An icon-only button is a 40px square that neither grows nor shrinks, whatever attribute it is selected by.
  const ICONONLY = /data-icon-only/;
  assert.deepEqual(setters(ICONONLY, 'flex', 'flex-grow', 'flex-shrink', 'flex-basis'), [ICON], 'a rule that names data-icon-only sets how the icon-only button grows or shrinks');
  for (const property of ['inline-size', 'block-size']) assert.deepEqual(setters(ICONONLY, property), sizes(ICON, SMALL_ICON), `a rule that names data-icon-only sets the icon-only button's ${property} beside the four intended ones`);
  for (const property of ['width', 'height', 'min-inline-size', 'min-block-size', 'min-width', 'min-height', 'max-inline-size', 'max-block-size', 'max-width', 'max-height', 'aspect-ratio']) assert.deepEqual(setters(ICONONLY, property), [], `a rule that names data-icon-only sets the icon-only button's ${property}`);
  assert.equal(iconStyle.getPropertyValue('flex'), '0 0 auto', 'a rule undoes `flex: none` on the icon-only button, and it grows in a row');
  // No rule redefines a colour token in the scope of a control: a ground, an ink or a line turned back to another
  // surface's colour by the cascade of a token, which no rule above sees as a colour. The one custom property the
  // controls set is the distance a surface rises by.
  const owned = rules.filter((r) => /\.ekd-(button|toggle|toolbar|tooltip|kbd|option)/.test(r.selector));
  const customs = owned.flatMap((r) => r.body.split(';').map((d) => d.trim()).filter((d) => d.startsWith('--')).map((d) => d.split(':')[0]));
  assert.deepEqual([...new Set(customs)], ['--ekd-rise'], 'a rule that names a control sets a custom property other than the rise of its entry, which can turn a token back to another colour');
});

// Slice D7: the button's danger variants, pending cell and pressed shadow, the menu's rows and hairline, and the dialog's
// footer, entry and drawer. Each promise is read from the built stylesheet by selector and property, so a rule that
// is removed, renamed or turned into another value is the case that fails. The menu was outside the D5 case, and the
// hairline of its list was the one mutation that case could not catch (B19 of `d5-b.md`).
await it('The button\'s danger variants, the menu\'s rows and hairline, and the dialog\'s footer, entry and drawer are the rules that make them', async () => {
  const { readFileSync } = await import('node:fs');
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const raw = strip(readFileSync(new URL('../dist/styles/components.css', import.meta.url), 'utf8'));
  const { css, selectors, everything, ruleFor, at, declared, blocks } = cssRules(raw);
  const val = (selector, property) => declared(ruleFor(selector), property);
  const COARSE = '@media (pointer: coarse), (max-width: 759px)';
  const FORCED = '@media (forced-colors: active)';
  const REDUCED = '@media (prefers-reduced-motion: reduce)';
  const inside = (query, selector, property) => {
    const found = everything.filter((b) => b.inner && b.prelude === query).flatMap((b) => b.inner).filter((r) => selectors(r.prelude).includes(selector));
    return found.length ? declared({ body: found.map((r) => r.body).join(';') }, property) : undefined;
  };

  // The danger variants. The outline keeps its wash on hover (the owner's colour decision) and takes the filled look
  // while pressed; the filled one is --danger with --danger-ink, and --danger-hover under the pointer.
  const OUT = '.ekd-button[data-variant="destructive"]';
  const FILL = '.ekd-button[data-variant="destructive-filled"]';
  assert.equal(val(OUT, 'border-color'), 'var(--danger)');
  assert.equal(val(`${OUT}:hover`, 'background'), 'var(--danger-soft)', 'the destructive outline does not fill with the wash on hover');
  const pressedOut = `${OUT}:active:not(:disabled, [aria-disabled="true"], [aria-busy="true"])`;
  assert.equal(val(pressedOut, 'background'), 'var(--danger-hover)', 'the pressed outline is not --danger-hover');
  assert.equal(val(pressedOut, 'color'), 'var(--danger-ink)');
  assert.equal(val(pressedOut, 'border-color'), 'var(--danger-hover)');
  assert.equal(val(FILL, 'background'), 'var(--danger)', 'the filled danger button is not on --danger');
  assert.equal(val(FILL, 'color'), 'var(--danger-ink)', 'the filled danger button\'s label is not --danger-ink');
  assert.equal(val(FILL, 'border-color'), 'var(--danger)');
  assert.equal(val(`${FILL}:hover`, 'background'), 'var(--danger-hover)', 'the filled danger button does not darken under the pointer');
  assert.equal(val(`${FILL}:hover`, 'color'), 'var(--danger-ink)');
  assert.equal(val(`a.ekd-button[data-variant="destructive-filled"]:is(:any-link, :focus-visible)`, 'background'), 'var(--danger)', 'the link form of the filled danger button is not on --danger');
  assert.equal(val(`a.ekd-button[data-variant="destructive-filled"]:is(:hover, :active)`, 'background'), 'var(--danger-hover)');
  assert.equal(val(`a.ekd-button[data-variant="destructive"]:active`, 'background'), 'var(--danger-hover)');
  // No filling on focus: the prototype's does, and α's keeps the ring alone (v4-colour-alpha-wins).
  assert.ok(!/destructive[^{]*:focus-visible\s*\{[^}]*background:\s*var\(--danger\)/.test(css.replace(/a\.ekd-button\[[^{]*\{/g, '')), 'a danger button fills on focus');
  // The pressed button's inset shadow is the token, in every variant, and no raw colour, line or foot stripe.
  const pressed = '.ekd-button:active:not(:disabled, [aria-disabled="true"], [aria-busy="true"])';
  assert.equal(val(pressed, 'box-shadow'), 'var(--shadow-inset)', 'the pressed button\'s shadow is not --shadow-inset');
  // Pending: both labels in one cell, the one not shown out of the accessibility tree, the pending one italic.
  assert.equal(val('.ekd-button-labels', 'display'), 'inline-grid');
  assert.equal(val('.ekd-button-label', 'grid-area'), '1 / 1', 'the two labels do not stand in one cell');
  assert.equal(val('.ekd-button-label[data-hidden]', 'visibility'), 'hidden', 'the label not shown stays in the accessibility tree');
  assert.equal(val('.ekd-button-label[data-pending-label]', 'font-style'), 'italic');
  assert.ok(!/\.ekd-button-label[^{]*\{[^}]*(?:display:\s*none)/.test(css), 'a label is taken out of the cell by display: none, and the button changes width');
  // An open trigger takes the wash, and not the filled variants'.
  const open = '.ekd-button[aria-expanded="true"]:not([data-variant="primary"], [data-variant="destructive-filled"], :disabled, [aria-disabled="true"])';
  assert.equal(val(open, 'background'), 'var(--accent-soft)', 'an open trigger does not take the wash');
  assert.ok(at(open) > at(OUT), 'the open trigger\'s wash comes before a variant that would outweigh it');

  // The menu: a row is 40px (44 on touch), 15px, square, with a transparent border all round and a hairline above
  // every row that has one before it. The hairline is the one of the list (B19): without it the rows run together.
  assert.equal(val('.ekd-menu-item', 'min-block-size'), 'var(--sp-8)', 'a menu row is not 40px');
  assert.equal(val('.ekd-menu-item', 'font-size'), 'var(--fs-base)', 'a menu row is not 15px');
  assert.equal(val('.ekd-menu-item', 'border'), '1px solid transparent');
  assert.equal(val('.ekd-menu-item', 'border-radius'), '0', 'a plain menu row is rounded, and its hairline ends in a hook');
  assert.equal(val('.ekd-menu-item + .ekd-menu-item', 'border-block-start-color'), 'var(--rule)', 'the menu has no hairline between its rows');
  assert.equal(inside(COARSE, '.ekd-menu-item', 'min-block-size'), '44px', 'a menu row is not 44px on touch');
  assert.equal(val('.ekd-menu-separator + .ekd-menu-item', 'border-block-start-color'), 'transparent', 'a group rule is doubled by a hairline');
  assert.equal(val('.ekd-menu-list', 'border'), '1px solid var(--rule)', 'the menu list has no hairline of its own');
  assert.equal(val('.ekd-menu-list', 'box-shadow'), 'var(--shadow-2)', 'the menu list is not on α\'s floating shadow');
  assert.equal(val('.ekd-menu-list', 'border-radius'), 'var(--radius-lg)');
  assert.equal(val('.ekd-menu-list', 'background'), 'var(--bg-raised)');
  // A choice that is chosen takes the frame and the wash on every side and the check (never a stripe, never hue alone).
  const chosen = '.ekd-menu-item[aria-checked="true"]';
  assert.equal(val(chosen, 'background'), 'var(--accent-soft)');
  assert.equal(val(chosen, 'border-color'), 'var(--accent)', 'the chosen menu row has no frame');
  assert.equal(val(chosen, 'box-shadow'), 'inset 0 0 0 1px var(--accent)');
  assert.equal(val('.ekd-menu-item[aria-checked="false"] .ekd-menu-check', 'visibility'), 'hidden', 'an unchosen row draws a check');
  assert.ok(at(chosen) > at('.ekd-menu-item:hover'), 'the pointer\'s wash outweighs the chosen row\'s');
  assert.equal(inside(FORCED, chosen, 'background'), 'Highlight', 'a chosen menu row is lost in forced colours');
  assert.ok(!/\.ekd-menu-item[^{]*(::before|::after)/.test(css), 'a menu row draws a stripe');
  assert.equal(inside(FORCED, `${chosen} .ekd-menu-check`, 'color'), 'HighlightText', 'in forced colours the check of the chosen row is lost against Highlight');
  assert.equal(val('.ekd-menu-label', 'overflow-wrap'), 'anywhere', 'a long label does not wrap, and pushes the list past a narrow window');
  assert.equal(val('.ekd-menu-label', 'min-inline-size'), '0');
  // A least width beats a greatest, so the least is held to the window's room too.
  assert.equal(val('.ekd-menu-list', 'min-inline-size'), 'min(max(100%, 216px), calc(100vw - 2 * var(--sp-4)))', 'the list\'s least width can be wider than a narrow window at a larger scale');
  assert.equal(val('.ekd-menu-list', 'max-inline-size'), 'min(20rem, calc(100vw - 2 * var(--sp-4)))');
  assert.equal(val('.appearance-panel', 'min-width'), 'min(240px, calc(100vw - 2 * var(--sp-4)))', 'the panel\'s least width can be wider than a narrow window at a larger scale');
  // The entry is the prototype's, with keyframes of the menu's own (so menu.css is whole alone): 220ms (`--dur-base`), soft,
  // rising 6px from below on whichever side the list opens, and no `--ekd-rise`, which is the option list's.
  const OPEN_LIST = '.ekd-menu[data-open] > .ekd-menu-list';
  const CLOSED_LIST = '.ekd-menu:not([data-open]) > .ekd-menu-list';
  assert.equal(val(OPEN_LIST, 'animation'), 'ekd-menu-in var(--dur-base) var(--ease-soft)', 'the menu list does not fade in over 220ms');
  assert.equal(val(OPEN_LIST, 'display'), 'block');
  assert.equal(val('.ekd-menu-list', 'display'), 'none', 'the closed menu list is laid out');
  assert.equal(val('.ekd-menu-list', 'overflow-y'), 'auto', 'a menu list held to the room it has does not scroll: its last rows cannot be reached');  const menuIn = everything.find((b) => b.prelude === '@keyframes ekd-menu-in');
  assert.ok(menuIn, 'the menu has no keyframes of its own, and borrows the option list\'s');
  assert.match(menuIn.body, /opacity:\s*0/);
  assert.match(menuIn.body, /translate:\s*0 6px/, 'the menu list does not rise 6px from below');
  assert.ok(!ruleFor('.ekd-menu-list')?.body.includes('--ekd-rise') && !/\.ekd-menu-list\[data-placement/.test(css), 'the menu list takes the option list\'s rise, which is 4px and flips with its side');
  // The exit: the closed list stays display: none and the engine holds its drawing for --dur-fast, with a discrete display
  // transition on the closed state only; it takes no press. Not visibility, which widens the page at 320px.
  assert.equal(val(CLOSED_LIST, 'opacity'), '0');
  assert.equal(val(CLOSED_LIST, 'translate'), '0 calc(6px / 2)', 'the menu list does not fall 3px as it leaves');
  assert.equal(raw.match(/translate: 0 calc\(calc\(6px \* var\(--scale\)\) \/ 2\);/g)?.length, 2, 'an exit\'s 3px fall is not scaled, where the entry\'s 6px is');
  assert.equal(val(CLOSED_LIST, 'pointer-events'), 'none', 'a leaving menu list takes a press');
  assert.equal(
    val(CLOSED_LIST, 'transition').replace(/\s+/g, ' '),
    'opacity var(--dur-fast) var(--ease-crisp), translate var(--dur-fast) var(--ease-crisp), display var(--dur-fast) allow-discrete',
    'the menu list\'s exit is not --dur-fast on --ease-crisp, held by display',
  );
  assert.ok(!/\.ekd-menu-list[^{,]*\{[^}]*visibility/.test(css) && !/\.ekd-menu[^{,]*> \.ekd-menu-list[^{]*\{[^}]*visibility/.test(css), 'the menu list is hidden by visibility, which still counts towards the page\'s width');
  assert.equal(inside(REDUCED, OPEN_LIST, 'animation'), 'none', 'reduced motion still plays the menu list\'s entry');
  assert.equal(inside(REDUCED, CLOSED_LIST, 'transition'), 'none', 'reduced motion still holds the menu list\'s exit');
  // Where it hangs from and where it starts: the component moves it, the stylesheet begins at the start edge, under the button.
  assert.equal(val('.ekd-menu-list', 'inset-inline-start'), '0');
  assert.equal(val('.ekd-menu-list', 'position'), 'absolute');

  // The dialog: a footer under a hairline at the end of the row, and an entry that fades and does not grow.
  // The box is the prototype's (v4-shared-controls, a): 440px, the parts 24px in, the title in the sans at 17px under the
  // editor's double rule in --double, a body that is a grid, and a footer that is edge to edge. The colours are α's.
  const BOX = '.ekd-dialog';
  assert.equal(val(BOX, 'inline-size'), '440px', 'the dialog is not 440px wide');
  assert.equal(val(BOX, 'padding'), '0', 'the dialog has a padding of its own, and the parts are 24px in from it');
  assert.equal(val(BOX, 'border-radius'), 'var(--radius-lg)');
  assert.equal(val(BOX, 'box-shadow'), 'var(--shadow-3)', 'the dialog is not on α\'s shadow');
  assert.equal(val(BOX, 'background'), 'var(--bg-raised)');
  assert.equal(val('.ekd-dialog-header', 'padding'), 'var(--sp-6) var(--sp-6) 0', 'the heading row is not 24px in from the edge');
  assert.equal(val('.ekd-dialog-title', 'font-family'), 'var(--font-sans)', 'the dialog\'s title is not in the sans');
  assert.equal(val('.ekd-dialog-title', 'font-size'), 'var(--fs-md)', 'the dialog\'s title is not 17px');
  assert.equal(val('.ekd-dialog-title', 'font-weight'), 'var(--fw-medium)');
  assert.equal(val('.ekd-dialog > .ekd-dialog-rule', 'margin'), 'var(--sp-3) var(--sp-6) 0', 'the double rule is not 12px under the title and 24px in');
  assert.ok(!selectors(css).includes('.ekd-dialog-rule'), 'a rule with one class sets the double rule\'s margin, and loses to the editor\'s');
  assert.ok(!/ekd-dialog-rule[^{]*\{[^}]*(background|border|--double)/.test(css), 'the dialog draws its own double rule, and the editor\'s is the one');
  assert.equal(val('.ekd-dialog-body', 'display'), 'grid');
  assert.equal(val('.ekd-dialog-body', 'gap'), 'var(--sp-4)', 'the body\'s gap is not 16px');
  assert.equal(val('.ekd-dialog-body', 'padding'), 'var(--sp-6)', 'the body is not 24px in');
  assert.equal(val('.ekd-dialog-body', 'font-size'), 'var(--fs-base)');
  assert.equal(val('.ekd-dialog-footer', 'padding'), 'var(--sp-4) var(--sp-6)', 'the footer is not 16px by 24px');
  assert.equal(val('.ekd-dialog-footer', 'margin'), '0', 'the footer is pulled out of the dialog by a margin, and the dialog has no padding');
  assert.equal(val('.ekd-double-rule', 'background').includes('var(--double)'), true, 'the editor\'s double rule is not in --double');
  assert.equal(val('.ekd-dialog-close', 'margin-block'), 'calc(-1 * var(--sp-2))', 'the close button makes the heading row taller than its title');
  const foot = '.ekd-dialog-footer';
  assert.equal(val(foot, 'border-block-start'), '1px solid var(--rule)', 'the dialog\'s footer has no divider');
  assert.equal(val(foot, 'justify-content'), 'flex-end', 'the footer\'s actions are not at the end');
  assert.equal(val(foot, 'flex-wrap'), 'wrap');
  assert.equal(val(foot, 'gap'), 'var(--sp-3)');
  const keyframes = (name) => everything.find((b) => b.prelude === `@keyframes ${name}`);
  for (const name of ['ekd-dialog-in', 'ekd-drawer-in', 'ekd-drawer-in-rtl']) {
    assert.ok(keyframes(name), `${name} is missing`);
  }
  const moves = (name) => keyframes(name).body;
  assert.ok(!/scale|rotate|skew|blur|bounce/.test(moves('ekd-dialog-in')), 'the dialog\'s entry grows or turns, which the house rule refuses');
  assert.match(moves('ekd-dialog-in'), /opacity:\s*0/);
  assert.match(moves('ekd-drawer-in'), /translate:\s*100% 0/);
  assert.match(moves('ekd-drawer-in-rtl'), /translate:\s*-100% 0/);
  assert.equal(val('.ekd-dialog[open]', 'animation'), 'ekd-dialog-in var(--dur-base) var(--ease-soft)', 'the dialog\'s entry is not 220ms, soft');
  assert.equal(inside(REDUCED, '.ekd-dialog[open]', 'animation'), 'none', 'reduced motion still plays the dialog\'s entry');
  assert.equal(inside(REDUCED, '.ekd-dialog[data-kind="drawer"][open]', 'animation'), 'none', 'reduced motion still slides the drawer');
  assert.equal(inside(REDUCED, '.ekd-dialog[open]::backdrop', 'animation'), 'none');
  // Wide: 560px, and a drawer no wider than the window.
  assert.equal(val('.ekd-dialog[data-size="wide"]', 'inline-size'), '560px');
  assert.equal(val('.ekd-dialog[data-kind="drawer"][data-size="wide"]', 'inline-size'),
    'min(560px, 100%)', 'a wide drawer can be wider than the window');
  // Full: the window less 16px, the header and footer fixed and the body scrolling. It is laid out as a column only
  // while open, or a closed one would be drawn.
  const FULL = '.ekd-dialog[data-size="full"]';
  assert.equal(val(FULL, 'margin'), 'auto', 'a full drawer stays docked at the end of the window');
  assert.equal(val(FULL, 'inline-size'), 'calc(100% - 2 * var(--sp-4))');
  assert.equal(val(FULL, 'block-size'), 'calc(100% - 2 * var(--sp-4))');
  assert.equal(val(FULL, 'max-inline-size'), 'none', 'the dialog\'s 100% less 32px still bounds a full one');
  assert.equal(val(FULL, 'display'), undefined, 'a closed full dialog is displayed');
  assert.equal(val(`${FULL}[open]`, 'display'), 'flex');
  assert.equal(val(`${FULL} > .ekd-dialog-body`, 'overflow'), 'auto', 'a long document has nothing to scroll it');
  assert.equal(val(`${FULL} > .ekd-dialog-body`, 'min-block-size'), '96px', 'a short window squeezes the body to nothing');
  assert.equal(inside('@media (max-width: 759px)', FULL, 'block-size'), '100dvh', 'a narrow window leaves the page round a full dialog');
  // The exit: the component closes at once and the engine holds the drawing, for --dur-fast, with display and overlay
  // transitions on the closed state, only where overlay is known; the closed dialog takes no press, and the drawer
  // slides out as it came. Nothing waits on a timer or on transitionend.
  const supports = everything.filter((b) => b.inner && b.prelude === '@supports (overlay: auto)').flatMap((b) => b.inner);
  const inSupports = (selector, property) => {
    const found = supports.filter((r) => selectors(r.prelude).includes(selector));
    return found.length ? declared({ body: found.map((r) => r.body).join(';') }, property) : undefined;
  };
  const ONE = (v) => v?.replace(/\s+/g, ' ');
  assert.equal(inSupports('.ekd-dialog:not([open])', 'opacity'), '0', 'a leaving dialog stays at full strength');
  assert.equal(inSupports('.ekd-dialog:not([open])', 'translate'), '0 calc(6px / 2)', 'the dialog does not fall 3px as it leaves');
  assert.equal(inSupports('.ekd-dialog:not([open])', 'pointer-events'), 'none', 'a leaving dialog takes a press');
  assert.equal(
    ONE(inSupports('.ekd-dialog:not([open])', 'transition')),
    'opacity var(--dur-fast) var(--ease-crisp), translate var(--dur-fast) var(--ease-crisp), display var(--dur-fast) allow-discrete, overlay var(--dur-fast) allow-discrete',
    'the dialog\'s exit is not --dur-fast on --ease-crisp, held by display and overlay',
  );
  assert.equal(inSupports('.ekd-dialog:not([open])::backdrop', 'opacity'), '0', 'the backdrop does not leave with the dialog');
  assert.equal(
    ONE(inSupports('.ekd-dialog:not([open])::backdrop', 'transition')),
    'opacity var(--dur-fast) var(--ease-crisp), display var(--dur-fast) allow-discrete, overlay var(--dur-fast) allow-discrete',
    'the backdrop\'s exit is not --dur-fast on --ease-crisp',
  );
  assert.equal(inSupports('.ekd-dialog[data-kind="drawer"]:not([open])', 'opacity'), '1', 'the drawer fades as it slides out, where the prototype\'s only slides');
  assert.equal(inSupports('.ekd-dialog[data-kind="drawer"]:not([open])', 'translate'), '100% 0', 'the drawer does not slide out');
  assert.equal(inSupports('.ekd-dialog[data-kind="drawer"]:not([open]):dir(rtl)', 'translate'), '-100% 0');
  assert.ok(/@supports \(overlay: auto\) \{\s*@media \(prefers-reduced-motion: reduce\) \{[^}]*\.ekd-dialog:not\(\[open\]\)[^}]*transition: none/.test(raw), 'reduced motion still holds the dialog\'s exit');
  assert.ok(!/\.ekd-dialog:not\(\[open\]\)[^{]*\{[^}]*(?:display|overlay):\s*(?!var)/.test(css.replace(/transition:[^;]*;/g, '')), 'the closed dialog sets display, which shows it');
  for (const source of ['Dialog.tsx', 'MenuButton.tsx']) {
    const code = readFileSync(new URL(`../src/components/${source}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    assert.ok(!/setTimeout|transitionend|animationend|onAnimationEnd|onTransitionEnd/.test(code), `${source} waits on a timer or on an animation or transition event`);
  }
  const drawer = '.ekd-dialog[data-kind="drawer"]';
  assert.equal(val(drawer, 'inline-size'), 'min(320px, 86vw)', 'the drawer is not 320px at its widest');
  assert.equal(val(drawer, 'block-size'), '100dvh', 'the drawer is not the height of the window');
  assert.equal(val(drawer, 'margin-inline'), 'auto 0', 'the drawer is not docked at the inline end');
  assert.equal(val(drawer, 'border-radius'), '0');
  // The drawer is a block, as the prototype's is: not a flex column, whose empty rule would shrink to nothing under a long
  // body, and whose footer follows the body in the dialog and the drawer alike.
  assert.equal(val(`${drawer}[open]`, 'display'), undefined, 'the open drawer sets display, and is a flex column that shrinks its double rule');
  assert.equal(val(`${drawer}[open]`, 'animation-name'), 'ekd-drawer-in');
  assert.ok(!/\.ekd-dialog\[data-kind="drawer"\][^{]*(?:\.ekd-dialog-footer|\.ekd-dialog-body|\.ekd-dialog-rule)/.test(css), 'a rule of the drawer moves its footer, body or rule away from where the dialog\'s are');
  assert.ok(!ruleFor('.ekd-dialog-footer')?.body.includes('margin-block-start'), 'the footer is held at the foot of a short dialog');
  assert.equal(inside('@media (min-width: 760px)', '.ekd-dialog', 'max-block-size'), 'calc(100% - 2 * var(--sp-6))', 'from 760px the dialog does not keep 24px above and below');
  // The appearance panel with no trigger: fixed, at the top of the window at its end until the component has placed it.
  const PANEL = '.appearance-menu[data-anchored] .appearance-panel';
  assert.equal(val('.appearance-menu[data-anchored]', 'display'), 'contents', 'the wrapper of a trigger-less panel draws a box');
  assert.equal(val(PANEL, 'position'), 'fixed');
  assert.equal(val(PANEL, 'top'), 'var(--sp-2)');
  assert.equal(val(PANEL, 'inset-inline-end'), 'var(--sp-4)', 'a panel with no anchor is not at the end of the window');
  // `display` is never set on the closed dialog, which would show it.
  assert.ok(!ruleFor('.ekd-dialog')?.body.includes('display:'), 'the dialog sets display, which shows it closed');
  void blocks;
});

// The cascade, read the way a browser reads it, over the sheets a consumer loads: a declaration read alone is not what
// is drawn (the dialog's double rule lost its margin to the editor's rule in `styles.css`, and a case that read the
// declaration passed). Every rule of every sheet in load order that matches the element is collected, with its
// specificity and its place, and the winner of each property is the one with the most specificity and then the last.
await it('The dialog\'s double rule keeps its margin and its ink in every sheet a consumer loads, and in the split sheet alone', async () => {
  const { readFileSync } = await import('node:fs');
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const sheet = (name) => strip(readFileSync(new URL(`../dist/styles/${name}`, import.meta.url), 'utf8'));
  // (ids, classes + attributes + pseudo-classes, elements); :where() counts for nothing and :not() and :is() for their arguments.
  const specificity = (selector) => {
    const s = selector.replace(/:where\([^)]*\)/g, '').replace(/::[\w-]+(\([^)]*\))?/g, ' ');
    const ids = (s.match(/#[\w-]+/g) ?? []).length;
    const classes = (s.match(/\.[\w-]+|\[[^\]]*\]|:(?!not\(|is\(|where\(|has\()[\w-]+(\([^)]*\))?/g) ?? []).length;
    const elements = (s.replace(/\[[^\]]*\]|\([^)]*\)/g, '').match(/(?:^|[\s>+~(,])[a-zA-Z][\w-]*/g) ?? []).length;
    return ids * 10000 + classes * 100 + elements;
  };
  const dom = new JSDOM('<!doctype html><html><body><dialog class="ekd-dialog" open><div class="ekd-dialog-header"></div><hr class="ekd-double-rule ekd-dialog-rule" aria-hidden="true"><div class="ekd-dialog-body"></div></dialog></body></html>');
  const rule = dom.window.document.querySelector('hr');
  const declarations = (sheets) => {
    const out = [];
    let order = 0;
    for (const text of sheets) {
      for (const block of cssRules(text).top) {
        for (const selector of cssRules(text).selectors(block.prelude)) {
          let matched = false;
          try { matched = rule.matches(selector); } catch { matched = false; }
          if (!matched) continue;
          for (const part of block.body.split(';')) {
            const at = part.indexOf(':');
            if (at < 0) continue;
            out.push({ property: part.slice(0, at).trim(), value: part.slice(at + 1).trim(), selector, specificity: specificity(selector), order: order++ });
          }
        }
        order += 0;
      }
    }
    return out;
  };
  const winner = (list, property) => list.filter((d) => d.property === property).sort((a, b) => a.specificity - b.specificity || a.order - b.order).at(-1);
  const loadings = {
    'styles.css (base.css)': ['base.css'],
    'components.css': ['components.css'],
    'dialog.css alone': ['dialog.css'],
    'dialog.css then editor.css': ['dialog.css', 'editor.css'],
    'editor.css then dialog.css': ['editor.css', 'dialog.css'],
  };
  for (const [name, files] of Object.entries(loadings)) {
    const list = declarations(files.map(sheet));
    assert.equal(winner(list, 'margin')?.value, 'var(--sp-3) var(--sp-6) 0', `under ${name} the double rule's margin is not 12px under the title and 24px in: it is ${winner(list, 'margin')?.value} by ${winner(list, 'margin')?.selector}`);
    const others = list.filter((d) => /^margin-/.test(d.property));
    assert.deepEqual(others, [], `under ${name} a longhand margin reaches the double rule`);
    assert.match(winner(list, 'background')?.value ?? '', /var\(--double\)/, `under ${name} the double rule is not drawn in --double (a split sheet that lacks the rule draws the browser's own)`);
    assert.equal(winner(list, 'block-size')?.value, 'calc(3px + var(--sp-1) / 2)', `under ${name} the double rule is not 5px tall`);
    assert.equal(winner(list, 'border')?.value, '0', `under ${name} the double rule has the browser's border`);
  }
  // The forced-colours block comes with the rule, in the dialog's sheet as in the editor's.
  for (const file of ['dialog.css', 'editor.css', 'base.css']) {
    assert.match(sheet(file), /@media \(forced-colors: active\) \{\s*\.ekd-double-rule \{\s*background: none;/, `${file} has the double rule and not its forced-colours block`);
  }
});

// A split sheet is whole alone. Each entry that carries a component is read against what the component's markup writes
// and what its styles use: every class its source names is defined in the entry or in the one it documents as its
// companion (an icon-only `Button` renders a `Tooltip`; a `MenuButton` renders a `Button`); every keyframes name
// an `animation` or an `animation-name` reads is defined in the same sheet (the menu once read the option list's, so
// its entry silently did not play); and the rules of the whole stylesheet for those classes are in the entry as
// written, under the same at-rules, with the same selector and body (the double rule's forced-colours block stood in
// the editor's section and not the dialog's).
await it('Each split stylesheet defines every class its component writes, every keyframes its animations read, and every rule for its classes', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const sheet = (name) => strip(readFileSync(new URL(`../dist/styles/${name}.css`, import.meta.url), 'utf8'));
  const source = (file) => strip(readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')).replace(/\/\/[^\n]*/g, '');
  const aggregates = new Set(['base', 'base-only', 'reset-only', 'type-only', 'components', 'appearance-only', 'primitives', 'frame']);
  const entries = readdirSync(new URL('../dist/styles/', import.meta.url)).map((f) => f.replace(/\.css$/, '')).filter((n) => !aggregates.has(n));
  const classesIn = (text) => new Set([...text.matchAll(/\.((?:ekd|appearance|theme|mode)-[\w-]+)/g)].map((m) => m[1]));
  // The classes a component's markup writes: the ekd- words inside its string literals.
  const written = (file) => new Set([...source(file).matchAll(/(['"`])((?:(?!\1)[^\n])*?)\1/g)].flatMap((m) => m[2].split(/\s+/)).filter((w) => /^ekd-[a-z][\w-]*$/.test(w)));
  const COMPONENT_SHEETS = {
    'components/Dialog.tsx': ['dialog'],
    'components/MenuButton.tsx': ['menu', 'button', 'tooltip'],
    'components/Button.tsx': ['button', 'tooltip'],
    'components/Tooltip.tsx': ['tooltip'],
    'components/OptionList.tsx': ['option-list'],
    'components/optionRow.tsx': ['option-list'],
    'components/Listbox.tsx': ['listbox', 'form'],
    'components/QuietTrigger.tsx': ['quiet-trigger'],
    'components/Toolbar.tsx': ['toolbar'],
    'components/Kbd.tsx': ['kbd'],
    'components/SyncStatus.tsx': ['sync-status'],
    'components/Avatar.tsx': ['avatar'],
    'components/AvatarStack.tsx': ['avatar'],
    'components/TextArea.tsx': ['form'],
    'components/Choice.tsx': ['form'],
  };
  for (const [file, sheets] of Object.entries(COMPONENT_SHEETS)) {
    const have = new Set(sheets.flatMap((s) => [...classesIn(sheet(s))]));
    // Classes the markup writes as hooks and a stylesheet never draws are named here, with why.
    // The avatar's letters and a choice's words: spans their parents place, with nothing of their own to draw.
    const hooks = new Set(['ekd-tooltip-trigger-text', 'ekd-avatar-letters', 'ekd-choice-label']);
    const missing = [...written(file)].filter((c) => !have.has(c) && !hooks.has(c));
    assert.deepEqual(missing, [], `${file} writes classes that ${sheets.join(' + ')}.css does not define`);
  }
  // Keyframes: every name an animation reads is defined in the sheet that reads it.
  for (const name of entries) {
    const text = sheet(name);
    const defined = new Set([...text.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]));
    const read = [...text.matchAll(/animation(?:-name)?:\s*([^;}]+)/g)].flatMap((m) => m[1].split(/[\s,]+/)).filter((w) => /^(?:ekd|v4)-[\w-]+$/.test(w));
    const missing = read.filter((n) => !defined.has(n));
    assert.deepEqual(missing, [], `${name}.css reads keyframes it does not define: the animation silently does not play there`);
  }
  // Rules, compared whole: the at-rules above it, the selector and the body. A selector found somewhere else in the
  // sheet is not the rule (a reduced-motion block repeats the selectors of the rules it takes the motion from). Two
  // readings, since a sheet may name another component's class as context without shipping that component:
  const norm = (text) => text.replace(/\s+/g, ' ').trim();
  const flat = (list, path = '') => list.flatMap((b) => (b.prelude.startsWith('@keyframes') ? []
    : b.inner ? flat(b.inner, `${path}${norm(b.prelude)} / `)
      : [{ path, prelude: norm(b.prelude), body: norm(b.body) }]));
  const key = (r) => `${r.path}${r.prelude} { ${r.body} }`;
  // Each missing rule with the at-rule it stands in, so a lost reduced-motion block or forced-colours line is named in
  // the failure and nobody has to compare two sheets to find it.
  const lost = (missing) => missing.map((m) => `\n    ${m}`).join('');
  const rulesOf = (name) => flat(cssRules(sheet(name)).everything);
  const whole = rulesOf('components');
  const onlyOf = (rule, classes) => {
    const named = [...classesIn(rule.prelude)];
    return named.length > 0 && named.every((c) => classes.has(c));
  };
  // Every rule that names only classes a component's markup writes is in that component's sheets.
  for (const [file, sheets] of Object.entries(COMPONENT_SHEETS)) {
    const present = new Set(sheets.flatMap((name) => rulesOf(name).map(key)));
    const mine = written(file);
    const missing = whole.filter((r) => onlyOf(r, mine) && !present.has(key(r))).map(key);
    assert.deepEqual(missing, [], `${sheets.join(' + ')}.css lacks rules for the classes ${file} writes:${lost(missing)}`);
  }
  // And every entry has, of the forced-colours, reduced-motion and `@supports` rules, those for the classes it draws
  // outside any at-rule.
  for (const name of entries) {
    const own = rulesOf(name);
    const present = new Set(own.map(key));
    const drawn = classesIn(own.filter((r) => !r.path).map((r) => r.prelude).join(','));
    const missing = whole.filter((r) => {
      if (!/(?:^| \/ )@(?:media \((?:forced-colors|prefers-reduced-motion)|supports)/.test(r.path)) return false;
      // Found by this case and older than it: the editable title's forced-colours and reduced-motion rules are in the
      // aggregate and not in `editor.css`, whose classes they name. Booked for the slice that owns the title.
      if (name === 'editor' && [...classesIn(r.prelude)].every((c) => /^ekd-editable-title-/.test(c))) return false;
      return onlyOf(r, drawn) && !present.has(key(r));
    }).map(key);
    assert.deepEqual(missing, [], `${name}.css draws these classes and lacks their rules:${lost(missing)}`);
  }
});

// The tooltip's box and its place (slice D6): the prototype's radius, padding, greatest width and fade, drawn in the top
// layer from the coordinates the component writes. The colours are the D5 case's.
await it('The tooltip is a fixed box in the top layer, with the prototype\'s radius, padding, width and fade, and a bridge as wide as the component\'s gap', async () => {
  const { readFileSync } = await import('node:fs');
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const raw = strip(readFileSync(new URL('../dist/styles/components.css', import.meta.url), 'utf8'));
  const { css, selectors, everything, ruleFor, at, placeOf, declared } = cssRules(raw);
  const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rules = [];
  const walk = (list, context) => list.forEach((b) => {
    if (b.inner) walk(b.inner, b.prelude);
    else selectors(b.prelude).forEach((selector) => rules.push({ selector, context, body: b.body }));
  });
  walk(everything, '');
  const setters = (family, ...properties) => rules
    .filter((r) => family.test(r.selector) && properties.some((p) => new RegExp(`(^|;)\\s*${escaped(p)}\\s*:`).test(r.body)))
    .map((r) => (r.context ? `${r.selector} @ ${r.context}` : r.selector));
  const TIP = /\.ekd-tooltip-content(?![\w-])/;
  const CONTENT = '.ekd-tooltip-content';
  const OPEN = '.ekd-tooltip[data-open] > .ekd-tooltip-content';
  const REDUCED = '@media (prefers-reduced-motion: reduce)';

  const tip = ruleFor(CONTENT);
  for (const [property, value] of Object.entries({
    display: 'none', position: 'fixed', inset: 'auto', margin: '0', overflow: 'visible', 'z-index': '1000', 'inline-size': 'max-content',
    padding: '6px 10px 7px', 'border-radius': 'var(--radius-lg)', 'font-size': 'var(--fs-sm)', 'line-height': 'var(--lh-snug)', 'white-space': 'normal',
    'max-inline-size': 'min(22rem, calc(100vw - 2 * var(--sp-2)))',
  })) assert.equal(declared(tip, property), value, `the tooltip does not declare ${property}: ${value}`);
  for (const property of ['position', 'inset', 'margin', 'overflow', 'z-index', 'inline-size', 'max-inline-size', 'padding', 'border-radius', 'font-size', 'line-height', 'white-space']) {
    assert.deepEqual(setters(TIP, property).filter((s) => !/::/.test(s)), [CONTENT], `a rule other than the intended one sets the tooltip's ${property}`);
  }
  // The lengths that follow the interface scale, read raw: 6, 10 and 7px of padding, the 22rem greatest width.
  assert.match(raw, /\.ekd-tooltip-content \{[^}]*padding:\s*calc\(6px \* var\(--scale\)\) calc\(10px \* var\(--scale\)\) calc\(7px \* var\(--scale\)\);/, 'the tooltip\'s padding does not take the interface scale');
  assert.match(raw, /\.ekd-tooltip-content \{[^}]*max-inline-size:\s*min\(calc\(22rem \* var\(--scale\)\), calc\(100vw - 2 \* var\(--sp-2\)\)\);/, 'the tooltip\'s greatest width does not take the interface scale');
  // It is drawn closed with nothing laid out, and opens from the wrapper's `data-open` alone.
  assert.deepEqual(setters(TIP, 'display'), [CONTENT, OPEN], 'a rule other than the intended ones sets the tooltip\'s display');
  assert.equal(declared(ruleFor(OPEN), 'display'), 'block');
  assert.ok(at(CONTENT) < at(OPEN), 'the open rule comes before the closed one, which wins');
  assert.ok(!rules.some((r) => TIP.test(r.selector) && !/::/.test(r.selector) && /(^|;)\s*(top|left|right|bottom|inset-block|inset-inline|inset-block-start|inset-inline-start|translate|transform)\s*:/.test(r.body)), 'a rule places or moves the tooltip, which the component does in viewport pixels');
  assert.ok(!rules.some((r) => TIP.test(r.selector) && /!important/.test(r.body)), 'the tooltip has an !important');
  // The fade in: one animation, 220ms, from nothing, taken away for a reader who asks for reduced motion.
  assert.equal(declared(ruleFor(OPEN), 'animation'), 'ekd-tooltip-in var(--dur-base) var(--ease-crisp)');
  assert.deepEqual(setters(TIP, 'animation', 'transition'), [OPEN, `${OPEN} @ ${REDUCED}`], 'a rule other than the intended ones sets the tooltip\'s motion');
  const keyframes = everything.find((b) => b.prelude === '@keyframes ekd-tooltip-in');
  assert.ok(keyframes, 'the tooltip has no keyframes');
  assert.deepEqual(keyframes.inner.map((k) => k.prelude), ['from']);
  assert.equal(keyframes.inner[0].body.replace(/\s+/g, ' ').trim(), 'opacity: 0;');
  const reduced = everything.find((b) => b.inner && b.prelude === REDUCED && b.inner.some((r) => selectors(r.prelude).includes(OPEN)));
  assert.ok(reduced, 'a reader who asks for reduced motion still has the fade');
  assert.equal(declared(ruleFor(OPEN, reduced.inner), 'animation'), 'none');
  assert.ok(at(OPEN) < placeOf(REDUCED, OPEN), 'the reduced-motion rule comes before the fade, which wins');
  assert.ok(readFileSync(new URL('../dist/styles/tooltip.css', import.meta.url), 'utf8').includes('@keyframes ekd-tooltip-in'), 'tooltip.css does not carry its keyframes');
  // The bridge is the gap: 6px, on the side the tip took, and the component's own constant is the same number.
  const bridge = ruleFor(`${CONTENT}::before`);
  assert.equal(declared(bridge, 'block-size'), '6px', 'the bridge across the gap is not 6px');
  assert.match(raw, /\.ekd-tooltip-content::before \{[^}]*block-size:\s*calc\(6px \* var\(--scale\)\);/, 'the bridge does not take the interface scale');
  assert.equal(declared(bridge, 'inset-block-end'), '100%');
  assert.equal(declared(ruleFor('.ekd-tooltip[data-placement="top"] > .ekd-tooltip-content::before'), 'inset-block-start'), '100%', 'the bridge is not on the foot of a tip that opens above');
  assert.ok(at(`${CONTENT}::before`) < at('.ekd-tooltip[data-placement="top"] > .ekd-tooltip-content::before'));
  const script = readFileSync(new URL('../dist/src/components/Tooltip.js', import.meta.url), 'utf8');
  assert.match(script, /const GAP = 6;/, 'the component\'s gap is not the bridge\'s 6px');
  assert.match(script, /const MARGIN = 8;/, 'the component\'s margin is not the 8px the greatest width leaves');
  assert.match(script, /TOOLTIP_OPEN_MS = 350/);
  assert.match(script, /TOOLTIP_CLOSE_MS = 120/);
  // The ink the key hint and the box share: the tip's own colours are the D5 case's, and nothing here redefines them.
  assert.equal(declared(tip, 'background'), 'var(--fg-1)');
  assert.equal(declared(tip, 'color'), 'var(--bg-surface)');
});

// The key hint (slice D6): the prototype's chip, in Domico's tokens. Held the same three ways as the D5 case: the
// browser's own order (`cssRules`), who sets what across the aggregate, and the cascade in jsdom. jsdom runs no media
// query, so the rule that hides the chip on a touch screen is held by its text and its place.
await it('The key hint is the prototype\'s chip, in tokens, hidden where there are no keys, and inside a tooltip takes its ink', async () => {
  const { readFileSync } = await import('node:fs');
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const raw = strip(readFileSync(new URL('../dist/styles/components.css', import.meta.url), 'utf8'));
  const agg = cssRules(raw);
  const { css, selectors, everything, ruleFor, at, placeOf, declared } = agg;
  const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rules = [];
  const walk = (list, context) => list.forEach((b) => {
    if (b.inner) walk(b.inner, b.prelude);
    else selectors(b.prelude).forEach((selector) => rules.push({ selector, context, body: b.body }));
  });
  walk(everything, '');
  const KBD = /\.ekd-kbd(?![\w-])/;
  const setters = (...properties) => rules
    .filter((r) => KBD.test(r.selector) && properties.some((p) => new RegExp(`(^|;)\\s*${escaped(p)}\\s*:`).test(r.body)))
    .map((r) => (r.context ? `${r.selector} @ ${r.context}` : r.selector));
  const IN_TIP = '.ekd-tooltip-content .ekd-kbd';
  const NO_KEYS = '@media (hover: none) and (pointer: coarse)';

  const chip = ruleFor('.ekd-kbd');
  for (const [property, value] of Object.entries({
    'min-inline-size': '20px', 'min-block-size': '20px', 'padding-inline': '5px', 'padding-block-end': '1px',
    border: '1px solid var(--rule-control)', 'border-radius': 'var(--radius-md)', color: 'var(--fg-2)',
    'font-family': 'var(--font-mono)', 'font-size': 'var(--fs-2xs)', 'font-weight': 'var(--fw-medium)',
    'line-height': '1', 'letter-spacing': 'var(--tr-wide)', 'white-space': 'nowrap',
  })) assert.equal(declared(chip, property), value, `the key hint does not declare ${property}: ${value}`);
  assert.equal(declared(chip, 'display'), 'inline-flex');
  // The two lengths of the box and its padding take the interface scale; the pixel under the text does not.
  assert.match(raw, /\.ekd-kbd \{[^}]*min-inline-size:\s*calc\(20px \* var\(--scale\)\);[^}]*min-block-size:\s*calc\(20px \* var\(--scale\)\);[^}]*padding-inline:\s*calc\(5px \* var\(--scale\)\);/, 'the key hint\'s box does not take the interface scale');
  // Who sets what: the chip's ink and line are the base rule's, and inside a tooltip the tooltip's own.
  assert.deepEqual(setters('color'), ['.ekd-kbd', IN_TIP], 'a rule other than the intended ones sets the key hint\'s colour');
  assert.deepEqual(setters('border-color', 'border-top-color', 'border-bottom-color', 'border-left-color', 'border-right-color', 'border-block-color', 'border-inline-color'), [IN_TIP], 'a rule other than the intended ones sets the key hint\'s line');
  assert.deepEqual(setters('border', 'border-width', 'border-style', 'outline', 'box-shadow'), ['.ekd-kbd'], 'a rule other than the base sets the key hint\'s line');
  assert.deepEqual(setters('display'), ['.ekd-kbd', `.ekd-kbd @ ${NO_KEYS}`], 'a rule other than the intended ones sets the key hint\'s display');
  assert.deepEqual(setters('font-size', 'font-family', 'font-weight', 'line-height', 'block-size', 'min-block-size', 'min-inline-size', 'height', 'width', 'padding', 'padding-inline', 'letter-spacing'), ['.ekd-kbd'], 'a rule other than the base sets the key hint\'s type or box');
  assert.deepEqual(setters('background', 'background-color', 'text-transform', 'font-variant-caps', 'animation', 'transition', 'transform'), [], 'the key hint has a ground, a case or a motion');
  assert.ok(!rules.some((r) => KBD.test(r.selector) && /!important/.test(r.body)), 'the key hint has an !important');
  assert.ok(!rules.some((r) => KBD.test(r.selector) && r.selector !== IN_TIP && /#[0-9a-f]{3,8}\b|rgb\(|hsl\(|oklch\(|color-mix\(|gilt/i.test(r.body)), 'the key hint names a raw colour, a mix, or gilt');
  assert.ok(!/#[0-9a-f]{3,8}\b|rgb\(|hsl\(|oklch\(|gilt/i.test(ruleFor(IN_TIP).body), 'the key hint in a tooltip names a raw colour or gilt');
  assert.equal(declared(ruleFor(IN_TIP), 'color'), 'inherit', 'inside a tooltip the key hint does not take the tooltip\'s ink');
  assert.equal(declared(ruleFor(IN_TIP), 'border-color'), 'color-mix(in srgb, currentColor 45%, transparent)', 'inside a tooltip the key hint\'s line is not 45% of the ink, as the prototype draws it');
  assert.equal(declared(ruleFor(IN_TIP), 'vertical-align'), '0.1em', 'inside a tooltip the key hint is not centred on the name by a share of the text');
  assert.deepEqual(setters('vertical-align'), [IN_TIP], 'a rule other than the tooltip\'s sets the key hint\'s vertical alignment');
  assert.deepEqual(setters('block-size'), [], 'the key hint has a fixed height, and enlarged text spills out of it');
  assert.equal(declared(ruleFor(IN_TIP), 'margin-inline-start'), 'var(--sp-2)');
  // Order: the tooltip's rule is heavier by a class, and after the base; the no-keys block is one, and after the base.
  assert.ok(at('.ekd-kbd') < at(IN_TIP), 'the tooltip\'s rule for the key hint comes before the base');
  const holders = everything.filter((b) => b.inner && b.prelude === NO_KEYS && b.inner.some((r) => selectors(r.prelude).includes('.ekd-kbd')));
  assert.equal(holders.length, 1, `the key hint is in ${holders.length} blocks of ${NO_KEYS}, not one`);
  assert.equal(declared(ruleFor('.ekd-kbd', holders[0].inner), 'display'), 'none', 'a touch screen with no hover is shown the key hint');
  assert.ok(at('.ekd-kbd') < placeOf(NO_KEYS, '.ekd-kbd'), 'the no-keys block comes before the base, which wins');
  assert.ok(!everything.some((b) => b.inner && b.prelude !== NO_KEYS && b.inner.some((r) => selectors(r.prelude).some((s) => KBD.test(s)))), 'another at-rule styles the key hint');
  // The entry ships on its own, and the aggregate and the tooltip's stylesheet do not need it.
  assert.ok(readFileSync(new URL('../dist/styles/kbd.css', import.meta.url), 'utf8').includes('.ekd-kbd {'), 'kbd.css does not carry the key hint');
  assert.ok(!readFileSync(new URL('../dist/styles/tooltip.css', import.meta.url), 'utf8').includes('.ekd-kbd {'), 'the tooltip\'s stylesheet draws the base key hint');
  // In jsdom, on the markup the package draws: the chip is a flex box; in a tooltip it is the same box.
  const win = new JSDOM(`<style>${css}</style><kbd id="k" class="ekd-kbd">⌘B</kbd><span class="ekd-tooltip" data-open><button>B</button><span class="ekd-tooltip-content">Bold<kbd id="t" class="ekd-kbd">⌘B</kbd></span></span>`).window;
  assert.equal(win.getComputedStyle(win.document.getElementById('k')).getPropertyValue('color'), 'var(--fg-2)');
  assert.equal(win.getComputedStyle(win.document.getElementById('t')).getPropertyValue('color'), 'var(--bg-surface)', 'inside a tooltip the key hint is not in the tooltip\'s text colour');
});

// The toolbar and its toggles (slice D6): 44px targets where the pointer is coarse or the window narrow, 1px apart,
// five over four under 460px, and the floating surface the prototype draws and brings in.
await it('The toolbar takes the prototype\'s gap, wrap, touch size and entry, and its panel is left alone', async () => {
  const { readFileSync } = await import('node:fs');
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const raw = strip(readFileSync(new URL('../dist/styles/components.css', import.meta.url), 'utf8'));
  const { css, selectors, everything, ruleFor, at, placeOf, declared } = cssRules(raw);
  const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rules = [];
  const walk = (list, context) => list.forEach((b) => {
    if (b.inner) walk(b.inner, b.prelude);
    else selectors(b.prelude).forEach((selector) => rules.push({ selector, context, body: b.body }));
  });
  walk(everything, '');
  // Not the rules a `narrow` toolbar repeats from the query for its groups and slots (the query's own, held against it
  // one for one in the case that follows this one), and not the look of an unavailable button in the row, which is the
  // button's and not the row's (held in the case after that).
  const setters = (family, ...properties) => rules
    .filter((r) => !/^\.ekd-toolbar(\[data-narrow\])? (\.ekd-toolbar-|\[data-variant\])/.test(r.selector) && family.test(r.selector) && properties.some((p) => new RegExp(`(^|;)\\s*${escaped(p)}\\s*:`).test(r.body)))
    .map((r) => (r.context ? `${r.selector} @ ${r.context}` : r.selector));
  const BAR = /\.ekd-toolbar(?![\w-])/;
  const SEP = /\.ekd-toolbar-separator/;
  const TOGGLE = /\.ekd-toggle(?![\w-])/;
  const WRAPPER = /\.ekd-tooltip(?![\w-])(?!-)/;
  const COARSE = '@media (pointer: coarse), (max-width: 759px)';
  const NARROW = '@media (max-width: 459px)';
  const REDUCED = '@media (prefers-reduced-motion: reduce)';
  const FLOATING = '.ekd-toolbar[data-floating]';

  // The toggles stand 1px apart, and nothing else sets the row's gap.
  assert.equal(declared(ruleFor('.ekd-toolbar'), 'gap'), '1px', 'the toggles are not 1px apart');
  assert.deepEqual(setters(BAR, 'gap', 'column-gap', 'row-gap'), ['.ekd-toolbar'], 'a rule other than the intended one sets the toolbar\'s gap');
  assert.equal(declared(ruleFor('.ekd-toolbar'), 'flex-wrap'), 'wrap', 'the toolbar does not wrap');
  assert.equal(declared(ruleFor('.ekd-toolbar'), 'display'), 'inline-flex');
  assert.deepEqual(setters(BAR, 'flex-wrap', 'display'), ['.ekd-toolbar'], 'a rule other than the intended one sets the toolbar\'s wrap or display');
  // The floating surface: 3px of padding, the lifted radius, Domico's colours and shadow, and the entry.
  const floating = ruleFor(FLOATING);
  for (const [property, value] of Object.entries({
    padding: '3px', background: 'var(--bg-raised)', border: '1px solid var(--rule)', 'border-radius': 'var(--radius-lg)', 'box-shadow': 'var(--shadow-2)',
    animation: 'ekd-toolbar-in var(--dur-base) var(--ease-soft)', '--ekd-rise': '4px',
  })) assert.equal(declared(floating, property), value, `the floating toolbar does not declare ${property}: ${value}`);
  assert.match(raw, /\.ekd-toolbar\[data-floating\] \{[^}]*--ekd-rise:\s*calc\(4px \* var\(--scale\)\);/, 'the rise does not take the interface scale');
  const expected = { padding: [FLOATING], background: [FLOATING], border: [FLOATING], 'border-radius': [FLOATING], 'box-shadow': [FLOATING], animation: [FLOATING, `${FLOATING} @ ${REDUCED}`], translate: [], transform: [], opacity: [] };
  for (const [property, who] of Object.entries(expected)) {
    assert.deepEqual(setters(BAR, property), who, `a rule other than the intended ones sets the floating toolbar's ${property}`);
  }
  assert.ok(!rules.some((r) => BAR.test(r.selector) && /!important/.test(r.body)), 'the toolbar has an !important');
  // The keyframes move nothing but the entry: a rise and a fade, from the rise the row names.
  const keyframes = everything.find((b) => b.prelude === '@keyframes ekd-toolbar-in');
  assert.ok(keyframes, 'the entry has no keyframes');
  assert.deepEqual(keyframes.inner.map((k) => k.prelude), ['from'], 'the entry animates to something other than the element\'s own state');
  assert.equal(keyframes.inner[0].body.replace(/\s+/g, ' ').trim(), 'opacity: 0; translate: 0 var(--ekd-rise);');
  // Reduced motion: no rise and no fade, after the rule it takes back, and no other motion rule.
  const reduced = everything.find((b) => b.inner && b.prelude === REDUCED && b.inner.some((r) => selectors(r.prelude).includes(FLOATING)));
  assert.ok(reduced, 'a reader who asks for reduced motion still sees the toolbar come in');
  assert.equal(declared(ruleFor(FLOATING, reduced.inner), 'animation'), 'none');
  assert.ok(at(FLOATING) < placeOf(REDUCED, FLOATING), 'the reduced-motion rule comes before the entry, which wins');
  // The separator's space: 3px beside it and 4px above and below, so with the gap it is 4px on both sides.
  assert.equal(declared(ruleFor('.ekd-toolbar-separator'), 'margin-inline'), '3px');
  assert.equal(declared(ruleFor('.ekd-toolbar-separator'), 'margin-block'), 'var(--sp-1)');
  assert.deepEqual(setters(SEP, 'margin', 'margin-inline', 'margin-block'), ['.ekd-toolbar-separator'], 'a rule other than the intended one sets the separator\'s space');
  // Under 460px: five at the most to a row, a short last row centred, and not the width of every toggle in a row; on the
  // toolbar over a selection, which is the prototype's, and not on a plain one, and with a rule in a row the row is short.
  const narrow = everything.filter((b) => b.inner && b.prelude === NARROW && b.inner.some((r) => selectors(r.prelude).includes(FLOATING)));
  assert.equal(narrow.length, 1, `the toolbar is in ${narrow.length} blocks of ${NARROW}, not one`);
  assert.ok(!everything.some((b) => b.inner && b.prelude === NARROW && b.inner.some((r) => selectors(r.prelude).includes('.ekd-toolbar'))), 'the cap of five reaches a plain toolbar, where a rule or a word makes it short');
  assert.equal(declared(ruleFor(FLOATING, narrow[0].inner), 'justify-content'), 'center', 'the short last row is not centred');
  assert.match(raw, /@media \(max-width: 459px\) \{\s*\.ekd-toolbar\[data-floating\] \{[^}]*max-inline-size:\s*min\(100%, calc\(5 \* calc\(44px \* var\(--scale\)\) \+ 4 \* 1px \+ 2 \* 3px \+ 2 \* 1px\)\);/, 'the cap is not five toggles, their gaps, the padding and the border');
  assert.ok(at(FLOATING) < placeOf(NARROW, FLOATING), 'the narrow block comes before the base rule, which wins');
  // The toggle: 32px, and 44px (scaled) where the pointer is coarse or the window is under 760px, one block, after the base.
  assert.deepEqual(setters(TOGGLE, 'min-inline-size', 'min-block-size'), ['.ekd-toggle', `.ekd-toggle @ ${COARSE}`], 'a rule other than the intended ones sets the toggle\'s size');
  assert.deepEqual(setters(TOGGLE, 'inline-size', 'block-size', 'width', 'height', 'max-inline-size', 'max-block-size').filter((s) => !/::/.test(s)), [], 'a toggle has a fixed size, and a word in it overflows');
  const touch = everything.filter((b) => b.inner && b.prelude === COARSE && b.inner.some((r) => selectors(r.prelude).includes('.ekd-toggle')));
  assert.equal(touch.length, 1, `the toggle is in ${touch.length} blocks of ${COARSE}, not one`);
  assert.equal(declared(ruleFor('.ekd-toggle', touch[0].inner), 'min-inline-size'), '44px');
  assert.equal(declared(ruleFor('.ekd-toggle', touch[0].inner), 'min-block-size'), '44px');
  assert.match(raw, /@media \(pointer: coarse\), \(max-width: 759px\) \{\s*\.ekd-toggle \{\s*min-inline-size:\s*calc\(44px \* var\(--scale\)\);\s*min-block-size:\s*calc\(44px \* var\(--scale\)\);\s*\}/, 'the toggle\'s touch size does not take the interface scale');
  assert.ok(at('.ekd-toggle') < placeOf(COARSE, '.ekd-toggle'), 'the touch block comes before the toggle, so the base wins on touch');
  assert.equal(declared(ruleFor('.ekd-toggle'), 'min-inline-size'), 'var(--sp-7)');
  // The tooltip's wrapper is a flex box that cannot shrink below what it holds: nothing gives it a size or a floor.
  assert.equal(declared(ruleFor('.ekd-tooltip'), 'display'), 'inline-flex', 'the tooltip wrapper is not a flex box, and a toggle in it has a line under it');
  // The segmented bar's wrapper is the one other: it hands the bar's columns to the segment inside it (slice D9).
  assert.deepEqual(setters(WRAPPER, 'display').filter((s) => !/::|content|trigger/.test(s)), ['.ekd-segmented > .ekd-tooltip', '.ekd-tooltip'], 'a rule other than the intended ones sets the tooltip wrapper\'s display');
  // In jsdom, a toggle in its wrapper in a toolbar: the same 1px gap and floating rule apply.
  const win = new JSDOM(`<style>${css}</style><div id="b" class="ekd-toolbar" data-floating><span class="ekd-tooltip"><button id="t" class="ekd-toggle" aria-pressed="false"></button></span></div>`).window;
  assert.equal(win.getComputedStyle(win.document.getElementById('b')).getPropertyValue('gap'), '1px');
  assert.equal(win.getComputedStyle(win.document.getElementById('b')).getPropertyValue('border-radius'), 'var(--radius-lg)');
  assert.equal(win.getComputedStyle(win.document.getElementById('t')).getPropertyValue('min-block-size'), 'var(--sp-7)');
});

// The option list's box, entry and leading slot (slice D6): the larger radius, the entry by side, the cell for an icon or a
// character, and the highlight behind the letters typed.
await it('The option list takes the prototype\'s radius and entry, a cell for an icon or a character, and a weight for typed letters', async () => {
  const { readFileSync } = await import('node:fs');
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const raw = strip(readFileSync(new URL('../dist/styles/components.css', import.meta.url), 'utf8'));
  const { css, selectors, everything, ruleFor, at, placeOf, declared } = cssRules(raw);
  const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rules = [];
  const walk = (list, context) => list.forEach((b) => {
    if (b.inner) walk(b.inner, b.prelude);
    else selectors(b.prelude).forEach((selector) => rules.push({ selector, context, body: b.body }));
  });
  walk(everything, '');
  const setters = (family, ...properties) => rules
    .filter((r) => !ofTheListbox(r.selector) && family.test(r.selector) && properties.some((p) => new RegExp(`(^|;)\\s*${escaped(p)}\\s*:`).test(r.body)))
    .map((r) => (r.context ? `${r.selector} @ ${r.context}` : r.selector));
  const LIST = /\.ekd-option-list(?![\w-])/;
  const ICON = /\.ekd-option-icon(?![\w-])/;
  const MATCH = /\.ekd-option-match(?![\w-])/;
  const ROW = /\.ekd-option(?![\w-])/;
  const REDUCED = '@media (prefers-reduced-motion: reduce)';
  const FORCED = '@media (forced-colors: active)';
  const SELECTED = '.ekd-option[aria-selected="true"]';
  const ABOVE = '.ekd-option-list[data-placement="above"]';

  // The box: 10px, Domico's own colours and shadow (the colour map's row for floating surfaces), and 15px text.
  const list = ruleFor('.ekd-option-list');
  assert.equal(declared(list, 'border-radius'), 'var(--radius-lg)', 'the list is not 10px at the corners');
  assert.equal(declared(list, 'box-shadow'), 'var(--shadow-2)', 'the list does not keep Domico\'s shadow');
  assert.equal(declared(list, 'background'), 'var(--bg-raised)');
  assert.equal(declared(list, 'border'), '1px solid var(--rule)');
  for (const property of ['border-radius', 'box-shadow', 'background', 'border', 'padding']) {
    assert.deepEqual(setters(LIST, property), ['.ekd-option-list'], `a rule other than the intended one sets the list's ${property}`);
  }
  // The entry: one animation, by a length that the side changes; nothing else of the list moves.
  assert.equal(declared(list, 'animation'), 'ekd-option-list-in var(--dur-base) var(--ease-soft)');
  assert.deepEqual(setters(LIST, 'animation'), ['.ekd-option-list', `.ekd-option-list @ ${REDUCED}`], 'a rule other than the intended ones sets the list\'s animation');
  assert.deepEqual(setters(LIST, '--ekd-rise'), ['.ekd-option-list', ABOVE], 'a rule other than the intended ones sets the list\'s rise');
  assert.equal(declared(list, '--ekd-rise'), '-4px', 'a list opening below does not drop 4px');
  assert.equal(declared(ruleFor(ABOVE), '--ekd-rise'), '4px', 'a list opening above does not rise 4px');
  assert.match(raw, /\.ekd-option-list \{[^}]*--ekd-rise:\s*calc\(-4px \* var\(--scale\)\);/, 'the drop does not take the interface scale');
  assert.match(raw, /\.ekd-option-list\[data-placement="above"\] \{\s*--ekd-rise:\s*calc\(4px \* var\(--scale\)\);/, 'the rise does not take the interface scale');
  assert.deepEqual(setters(LIST, 'transition', 'transform', 'translate', 'opacity', 'scale', 'rotate'), [], 'the list moves or fades by another rule');
  assert.deepEqual(setters(ROW, 'transition', 'transform', 'translate', 'animation', 'scale', 'rotate'), [], 'a row glides, or moves as the list is filtered');
  const keyframes = everything.find((b) => b.prelude === '@keyframes ekd-option-list-in');
  assert.ok(keyframes, 'the list\'s entry has no keyframes');
  assert.deepEqual(keyframes.inner.map((k) => k.prelude), ['from']);
  assert.equal(keyframes.inner[0].body.replace(/\s+/g, ' ').trim(), 'opacity: 0; translate: 0 var(--ekd-rise);');
  assert.equal(everything.filter((b) => b.prelude === '@keyframes ekd-option-list-in').length, 1, 'the keyframes are written twice');
  const reduced = everything.find((b) => b.inner && b.prelude === REDUCED && b.inner.some((r) => selectors(r.prelude).includes('.ekd-option-list')));
  assert.ok(reduced, 'a reader who asks for reduced motion still sees the list come in');
  assert.equal(declared(ruleFor('.ekd-option-list', reduced.inner), 'animation'), 'none');
  assert.ok(at('.ekd-option-list') < placeOf(REDUCED, '.ekd-option-list'), 'the reduced-motion rule comes before the entry, which wins');
  assert.ok(at('.ekd-option-list') < at(ABOVE), 'the rise for a list above comes before the list\'s own, which wins');
  // The keyframes reach the stylesheet of the entry that needs them.
  assert.ok(readFileSync(new URL('../dist/styles/option-list.css', import.meta.url), 'utf8').includes('@keyframes ekd-option-list-in'), 'option-list.css does not carry its keyframes');

  // The row: the label first, and the detail's auto margin takes it to the end, so an icon before the label does not
  // set the label in the middle.
  assert.deepEqual(setters(ROW, 'justify-content'), [], 'the row distributes its items, and a leading cell sets the label in the middle');
  assert.equal(declared(ruleFor('.ekd-option-detail'), 'margin-inline-start'), 'auto');
  assert.equal(declared(ruleFor('.ekd-option-detail'), 'font-size'), 'var(--fs-xs)');
  // The leading cell: 28 by 24, taking 4px from each side of the row's gap and padding, in the serif at 17px.
  const icon = ruleFor('.ekd-option-icon');
  for (const [property, value] of Object.entries({
    flex: 'none', display: 'inline-grid', 'place-items': 'center', 'inline-size': '28px', 'block-size': '24px',
    'margin-inline': 'calc(-1 * var(--sp-1))', color: 'var(--fg-2)', 'font-family': 'var(--font-serif)', 'font-size': 'var(--fs-md)',
    'line-height': '1',
  })) assert.equal(declared(icon, property), value, `the leading cell does not declare ${property}: ${value}`);
  assert.match(raw, /\.ekd-option-icon \{[^}]*inline-size:\s*calc\(28px \* var\(--scale\)\);[^}]*block-size:\s*calc\(24px \* var\(--scale\)\);/, 'the leading cell does not take the interface scale');
  assert.deepEqual(setters(ICON, 'color'), ['.ekd-option-icon', `${SELECTED} .ekd-option-icon`, `${SELECTED} .ekd-option-icon @ ${FORCED}`], 'a rule other than the intended ones sets the leading cell\'s ink');
  assert.equal(declared(ruleFor(`${SELECTED} .ekd-option-icon`), 'color'), 'var(--accent)');
  assert.equal(declared(ruleFor(`${SELECTED} .ekd-option-icon`, everything.find((b) => b.prelude === FORCED && b.inner.some((r) => selectors(r.prelude).includes(`${SELECTED} .ekd-option-icon`))).inner), 'color'), 'HighlightText');
  assert.ok(at('.ekd-option-icon') < at(`${SELECTED} .ekd-option-icon`), 'the chosen row\'s ink for the cell comes before the cell\'s own, which wins');
  assert.deepEqual(setters(ICON, 'font-size', 'font-family', 'inline-size', 'block-size', 'margin-inline', 'margin'), ['.ekd-option-icon'], 'a rule other than the intended one sets the leading cell\'s size');
  assert.ok(!rules.some((r) => ICON.test(r.selector) && (/!important/.test(r.body) || /#[0-9a-f]{3,8}\b|rgb\(|hsl\(|oklch\(|color-mix\(/i.test(r.body))), 'the leading cell has an !important or a raw colour');
  // The typed letters: a weight, semibold, in the row's own ink with no ground and no colour; underlined where forced colours
  // may take the weight away. Not the highlight a writer applies, which the catalogue keeps for a writer's own, nor burgundy.
  const match = ruleFor('.ekd-option-match');
  assert.equal(declared(match, 'font-weight'), 'var(--fw-semi)', 'the typed letters are not semibold');
  assert.deepEqual(setters(MATCH, 'font-weight'), ['.ekd-option-match'], 'a rule other than the intended one sets the typed letters\' weight');
  // No ground, no colour of their own, no shape: the row's ink, so they read the same in every palette and on the chosen row.
  assert.deepEqual(setters(MATCH, 'background', 'background-color', 'background-image', 'color', 'border-radius', 'box-shadow', 'outline', 'border', 'padding', 'margin'), [], 'the typed letters have a ground, a colour of their own or a shape');
  assert.deepEqual(setters(MATCH, 'text-decoration'), [`.ekd-option-match @ ${FORCED}`]);
  assert.deepEqual(setters(MATCH, 'font-style', 'font-size', 'font-family', 'text-transform', 'letter-spacing', 'font-variant-caps'), [], 'the typed letters change the size or the case of the word');
  assert.ok(!/--hl-|burgundy|gilt|--accent/.test(rules.filter((r) => MATCH.test(r.selector)).map((r) => r.body).join(' ')), 'the typed letters take a highlight, burgundy, gilt or the accent');
  assert.ok(!rules.some((r) => MATCH.test(r.selector) && /!important/.test(r.body)), 'the typed letters have an !important');
  // In jsdom, on the markup the component draws: a row with an icon, a label with typed letters, a detail.
  const win = new JSDOM(`<style>${css}</style><div class="ekd-option-list"><div class="ekd-option-list-options"><div id="r" class="ekd-option" aria-selected="true"><span id="i" class="ekd-option-icon">§</span><span class="ekd-option-label"><span id="m" class="ekd-option-match">He</span>ading</span><span class="ekd-option-detail">/h1</span></div></div></div>`).window;
  const style = (id) => win.getComputedStyle(win.document.getElementById(id));
  assert.equal(style('i').getPropertyValue('color'), 'var(--accent)', 'the chosen row\'s cell is not in the accent');
  assert.equal(style('i').getPropertyValue('font-family'), 'var(--font-serif)');
  assert.equal(style('m').getPropertyValue('color'), 'var(--fg-1)', 'the typed letters are not in the text\'s own ink');
});

// The two entries with no component. What can be held here is the contract:
// the names an application's editor writes, and that the package still needs
// no editor to be installed.
await it('The editor and code stylesheets answer to the documented names, and import no editor', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (path) => unscaleCss(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const editor = read('../dist/styles/editor.css');
  const code = read('../dist/styles/code.css');
  for (const name of [
    '.ekd-editor', '[data-placeholder]', '[data-node-selected]', '[data-cell-selected]', '.ekd-table-wrap',
    '.ekd-column-resize', '[data-column-resizing]', '.ekd-table-caption', '.ekd-page-break', '.ekd-toc',
    '.ekd-toc-title', '.ekd-toc-list', '[data-level="3"]', 'var(--hl-mark)', 'var(--measure)', 'var(--serif-fit)',
  ]) {
    assert.ok(editor.includes(name), `editor.css has no rule for ${name}`);
  }
  for (const name of ['.ekd-code', '.ekd-code-header', 'var(--bg-inset)']) {
    assert.ok(code.includes(name), `code.css has no rule for ${name}`);
  }
  // Every syntax token is used, and every scope of highlight.js that carries a
  // colour here is spelt as highlight.js spells it.
  for (const token of ['keyword', 'string', 'number', 'title', 'attr', 'comment']) {
    assert.ok(code.includes(`var(--syntax-${token})`), `code.css does not use --syntax-${token}`);
  }
  for (const scope of [
    'keyword', 'built_in', 'type', 'literal', 'number', 'regexp', 'string', 'symbol', 'variable', 'title', 'comment',
    'doctag', 'meta', 'section', 'name', 'attr', 'attribute', 'bullet', 'quote', 'emphasis', 'strong', 'link',
    'selector-tag', 'selector-id', 'selector-class', 'selector-attr', 'selector-pseudo', 'template-tag',
    'template-variable', 'addition', 'deletion', 'property',
  ]) {
    assert.ok(code.includes(`.hljs-${scope}`), `code.css has no rule for .hljs-${scope}`);
  }
  // A comment and a keyword are not carried by hue alone.
  assert.match(code, /\.hljs-comment[^}]*\{[^}]*font-style:\s*italic/);
  assert.match(code, /\.hljs-keyword[^}]*\{[^}]*font-weight:\s*var\(--fw-medium\)/);
  // A table scrolls in its own wrapper.
  assert.match(editor, /\.ekd-table-wrap[^}]*\{[^}]*overflow-x:\s*auto/);

  // No kerning on the surface. A run with no space in it is broken where the
  // line ends (`overflow-wrap`), and with kerning on Chromium lays such a run
  // out in time that grows with the square of its length: 32,000 asterisks
  // in a paragraph took 430 ms at every key, and 1 ms with kerning off. jsdom
  // lays nothing out, so the declaration is held by name: on the root, whose
  // value every block inherits, with nothing under it turning kerning back
  // on by the property or by the feature. Measured in Chromium.
  const rules = editor.replace(/\/\*[\s\S]*?\*\//g, '');
  const root = rules.match(/(?:^|\n)\.ekd-editor \{([^}]*)\}/)?.[1];
  assert.ok(root, 'editor.css has no rule for the root alone');
  const declared = new Map(root.split(';').map((line) => line.trim()).filter(Boolean).map((line) => {
    const colon = line.indexOf(':');
    return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
  }));
  assert.equal(declared.get('font-kerning'), 'none', 'the document surface does not turn kerning off, and a long run with no space in it freezes the page');
  assert.equal(declared.get('overflow-wrap'), 'break-word', 'the document surface no longer wraps a run with no break in it');
  assert.deepEqual(rules.match(/font-kerning:[^;}]*/g), ['font-kerning: none'], 'a rule under the document surface sets kerning again');
  assert.ok(!/["']kern["']/.test(rules), 'a rule under the document surface sets the kerning feature by hand');
  assert.ok(!/text-rendering/.test(rules), 'the document surface sets text-rendering, which changes nothing here');
  for (const entry of ['base.css', 'components.css']) {
    assert.ok(read(`../dist/styles/${entry}`).replace(/\/\*[\s\S]*?\*\//g, '').includes(root), `styles/${entry} does not carry the document surface as editor.css has it`);
  }

  // The prompt of an empty block, and of an empty caption, is drawn and not
  // said. Generated text is read as the text of the element, so a screen
  // reader read an empty caption as "Caption". The stylesheet gives it an
  // empty alternative text. jsdom reads no generated content and computes
  // no accessible name, so the shape is held by name, in two parts and in
  // their order.
  //
  // The plain rule, with the plain declaration and no other: it is what
  // draws the prompt in a browser that does not have the `/`. The
  // alternative text is not a second declaration in it. Where `attr()` is a
  // substitution function, a declaration that holds it is kept whatever
  // else it holds, and fails only when the value is computed: it would win
  // over the plain one and draw nothing.
  const PROMPT = '.ekd-editor [data-placeholder]::before';
  const escaped = PROMPT.replace(/[.[\]]/g, '\\$&');
  const plain = new RegExp(`(?:^|\\n)${escaped} \\{([^}]*)\\}`).exec(rules);
  assert.ok(plain, 'editor.css has no rule of its own that draws the prompt of an empty block');
  const contents = (body) => [...body.matchAll(/(?:^|[;\s])content\s*:\s*([^;}]+)/g)].map(([, value]) => value.trim());
  // As wide as the line and taking that width back with its end margin, so the
  // caret stays at the start of the line, and as tall as its text, so a prompt
  // that wraps makes its block as tall as the wrapped text. Not a float of no
  // height, whose second line is drawn outside the block, and not a block
  // inside the span an editor draws the prompt in.
  for (const [pattern, why] of [
    [/display:\s*inline-block/, 'is not an inline box, so it moves the caret or cannot hold a wrapped line'],
    [/vertical-align:\s*top/, 'does not sit on the top of its line, so a one-line prompt changes the height of its block'],
    [/inline-size:\s*100%/, 'is not as wide as the line, so it does not wrap with it'],
    [/margin-inline-end:\s*-100%/, 'does not take its width back, so the caret is not at the start of the line'],
    [/padding-inline-start:\s*var\(--ekd-editor-placeholder-offset, 0\)/, 'does not take the offset'],
  ]) assert.match(plain[1], pattern, `the prompt of an empty block ${why}`);
  assert.ok(!/float|block-size/.test(plain[1]), 'the prompt of an empty block is a float or has a height of its own');
  assert.deepEqual(contents(plain[1]), ['attr(data-placeholder)'],
    'the plain rule for the prompt does not hold the plain declaration alone: without it no prompt is drawn where the alternative text is not known, and with the alternative text beside it a browser that keeps a declaration it cannot compute draws none');
  // The rule that takes the prompt out of what is read: the same selector,
  // inside a query about a string, which a browser answers when it parses
  // the stylesheet. A query about `attr()` would be answered yes by a
  // browser that keeps the declaration and cannot compute it.
  const silent = new RegExp(`@supports \\(content: "a" / ""\\) \\{\\s*${escaped} \\{([^}]*)\\}\\s*\\}`).exec(rules);
  assert.ok(silent, 'the prompt of an empty block has no empty alternative text inside `@supports (content: "a" / "")`: a screen reader reads it as the text of the block');
  assert.deepEqual(contents(silent[1]), ['attr(data-placeholder) / ""'], 'the rule inside `@supports` does not give the prompt an empty alternative text');
  // The same selector, so the later rule wins: the one in `@supports` is the later.
  assert.ok(silent.index > plain.index, 'the plain rule for the prompt comes after the one in `@supports` and wins over it: the prompt is read everywhere');
  // And these two are all: no third rule draws a prompt, read or not.
  assert.equal(rules.match(/content\s*:[^;}]*data-placeholder[^;}]*/g).length, 2, 'another rule draws a prompt from data-placeholder');
  const drawn = [[PROMPT, plain[1]]];
  const guarded = silent[0];
  // The caption has no generated text of its own: its prompt is the rule above.
  assert.ok(!/\.ekd-table-caption[^{]*::?(?:before|after)/.test(rules), 'the caption of a table draws a prompt of its own');
  // In forced colours the prompt is the system's ink for text that is not
  // live: the ink that told it from the writer's text is gone there.
  const forced = [...rules.matchAll(/@media \(forced-colors: active\) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map(([, body]) => body).join('\n');
  assert.match(forced, /\.ekd-editor \[data-placeholder\]::before \{\s*color:\s*GrayText;?\s*\}/, 'the prompt of an empty block has no colour of its own in forced colours');
  assert.match(drawn[0][1], /color:\s*var\(--fg-3\)/, 'the prompt is not --fg-3, the ink check:contrast holds on the canvas and the two surfaces');
  for (const entry of ['base.css', 'components.css']) {
    const shipped = read(`../dist/styles/${entry}`).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(shipped.includes(drawn[0][1]), `styles/${entry} does not carry the prompt as editor.css has it`);
    assert.ok(shipped.indexOf(guarded) > shipped.indexOf(drawn[0][1]), `styles/${entry} does not carry the prompt's empty alternative text after the plain rule`);
    assert.match(shipped, /\.ekd-editor \[data-placeholder\]::before \{\s*color:\s*GrayText;?\s*\}/, `styles/${entry} does not carry the prompt's colour in forced colours`);
  }

  const manifest = JSON.parse(read('../package.json'));
  const all = { ...manifest.dependencies, ...manifest.peerDependencies, ...manifest.devDependencies };
  const editors = Object.keys(all).filter((name) => /tiptap|prosemirror|lowlight|highlight\.js|^yjs$|^y-/.test(name));
  assert.deepEqual(editors, [], 'the package depends on an editor');
  assert.equal(manifest.dependencies, undefined, 'a runtime dependency was added');
});

// --- The image block ------------------------------------------------------------
// The block is drawn by `styles/editor.css` and its handle is made to work by
// `attachImageResize`. jsdom lays nothing out and applies no stylesheet, so the
// helper is run against a column whose width the test gives it, and the
// stylesheet is read by name, as the editor's other rules are.
const {
  attachImageResize, clampImageWidth, imageWidthForKey, imageWidthForDrag,
  IMAGE_RESIZE_EVENT, IMAGE_WIDTH_PROPERTY, IMAGE_WIDTH_MIN, IMAGE_WIDTH_MAX, IMAGE_WIDTH_STEP, IMAGE_WIDTH_PAGE_STEP,
} = await import('../dist/src/a11y/index.js');

/** A block as an editor writes it, with the column (the figure) 400px wide. */
const imageBlock = (attributes = '', columnPx = 400) => {
  document.body.innerHTML = `
    <figure class="ekd-image" id="block">
      <div class="ekd-image-frame" id="frame">
        <img class="ekd-image-img" alt="A plate" src="data:,">
        <div class="ekd-image-resize" id="handle" ${attributes}></div>
      </div>
      <figcaption class="ekd-image-caption">Plate 3</figcaption>
    </figure>`;
  const $ = (id) => document.getElementById(id);
  Object.defineProperty($('block'), 'clientWidth', { value: columnPx, configurable: true });
  const events = [];
  $('handle').addEventListener(IMAGE_RESIZE_EVENT, (e) => events.push(e.detail));
  return { block: $('block'), frame: $('frame'), handle: $('handle'), events };
};

/** A pointer event. jsdom has the constructor and no pointer capture, so capture is recorded. */
const pointer = (target, type, init) => {
  const event = new window.PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0, ...init });
  target.dispatchEvent(event);
  return event;
};
const recordCapture = (handle) => {
  const calls = [];
  const held = new Set();
  handle.setPointerCapture = (id) => { calls.push(['set', id]); held.add(id); };
  handle.hasPointerCapture = (id) => held.has(id);
  handle.releasePointerCapture = (id) => { calls.push(['release', id]); held.delete(id); };
  return calls;
};

await it('attachImageResize makes the handle a named slider and writes the width where the stylesheet reads it', () => {
  const { frame, handle } = imageBlock('aria-label="Image width"');
  const control = attachImageResize({ handle, frame, width: 50 });
  assert.equal(handle.getAttribute('role'), 'slider');
  assert.equal(handle.getAttribute('aria-orientation'), 'horizontal');
  assert.equal(handle.getAttribute('aria-valuemin'), '10');
  assert.equal(handle.getAttribute('aria-valuemax'), '100');
  assert.equal(handle.getAttribute('aria-valuenow'), '50');
  assert.equal(handle.getAttribute('aria-valuetext'), '50%');
  assert.equal(handle.getAttribute('tabindex'), '0', 'a slider that cannot be focused cannot be moved by a keyboard');
  assert.equal(frame.style.getPropertyValue(IMAGE_WIDTH_PROPERTY), '50%');
  assert.equal(IMAGE_WIDTH_PROPERTY, '--ekd-image-width');
  // What it is called is the application's words, and the helper keeps them.
  assert.equal(handle.getAttribute('aria-label'), 'Image width');
  control.destroy();

  // It invents no name for a handle that was given none, and keeps a tabindex it was given.
  const bare = imageBlock('tabindex="-1"');
  attachImageResize({ handle: bare.handle, frame: bare.frame, width: 100 });
  assert.ok(!bare.handle.hasAttribute('aria-label') && !bare.handle.hasAttribute('aria-labelledby'), 'the helper wrote a name of its own');
  assert.equal(bare.handle.getAttribute('tabindex'), '-1');

  // The words for the value are the application's, and are written again at each width.
  const worded = imageBlock();
  const words = attachImageResize({ handle: worded.handle, frame: worded.frame, width: 25, valueText: (w) => `${w} of 100` });
  assert.equal(worded.handle.getAttribute('aria-valuetext'), '25 of 100');
  words.update(75);
  assert.equal(worded.handle.getAttribute('aria-valuetext'), '75 of 100');
});

await it('The handle takes the arrow keys, Page Up and Page Down, Home and End, in steps, and says each as a commit', () => {
  const { block, frame, handle, events } = imageBlock('aria-label="Image width"');
  attachImageResize({ handle, frame, width: 50 });
  const press = (init) => key(handle, init);
  const widthNow = () => handle.getAttribute('aria-valuenow');

  assert.equal([IMAGE_WIDTH_MIN, IMAGE_WIDTH_MAX, IMAGE_WIDTH_STEP, IMAGE_WIDTH_PAGE_STEP].join(), '10,100,5,25');

  let e = press({ key: 'ArrowRight' });
  assert.equal(widthNow(), '55');
  assert.deepEqual(events.at(-1), { width: 55, phase: 'commit', source: 'keyboard' });
  assert.ok(e.defaultPrevented, 'the editor round the block moves its caret as well');
  press({ key: 'ArrowLeft' });
  assert.equal(widthNow(), '50');
  press({ key: 'ArrowUp' });
  assert.equal(widthNow(), '55');
  press({ key: 'ArrowDown' });
  assert.equal(widthNow(), '50');
  press({ key: 'PageUp' });
  assert.equal(widthNow(), '75');
  press({ key: 'PageDown' });
  assert.equal(widthNow(), '50');
  press({ key: 'End' });
  assert.equal(widthNow(), '100');
  press({ key: 'Home' });
  assert.equal(widthNow(), '10');
  assert.equal(frame.style.getPropertyValue(IMAGE_WIDTH_PROPERTY), '10%', 'the stylesheet is not told');
  assert.equal(handle.getAttribute('aria-valuetext'), '10%');

  // At an end the key is still the slider's, and nothing is said.
  const before = events.length;
  e = press({ key: 'ArrowLeft' });
  assert.ok(e.defaultPrevented);
  assert.equal(events.length, before, 'a key that changed nothing sent an event');
  press({ key: 'End' });
  const atEnd = events.length;
  press({ key: 'ArrowRight' });
  assert.equal(events.length, atEnd);

  // A key that is not the slider's, and a chord, are left to the page.
  for (const init of [{ key: 'a' }, { key: 'Tab' }, { key: 'ArrowRight', ctrlKey: true }, { key: 'ArrowRight', metaKey: true }, { key: 'ArrowRight', altKey: true }]) {
    const sent = events.length;
    e = press(init);
    assert.ok(!e.defaultPrevented, `${JSON.stringify(init)} was taken`);
    assert.equal(events.length, sent);
  }

  // The event bubbles, so a node view can listen on its own element.
  let seen = null;
  block.addEventListener(IMAGE_RESIZE_EVENT, (event) => { seen = event.detail; });
  press({ key: 'Home' });
  press({ key: 'ArrowRight' });
  assert.deepEqual(seen, { width: 15, phase: 'commit', source: 'keyboard' });

  // A key stops at the handle: the editor's own key handler is not run.
  let reached = false;
  block.addEventListener('keydown', () => { reached = true; });
  press({ key: 'ArrowRight' });
  assert.ok(!reached, 'an arrow key on the handle went on to the editor');
});

await it('A key lands on a multiple of the step, and in a right to left block Left widens', () => {
  const { frame, handle, events } = imageBlock();
  const control = attachImageResize({ handle, frame, width: 53 });
  key(handle, { key: 'ArrowRight' });
  assert.equal(events.at(-1).width, 55, 'a width of 53 went to 58');
  control.update(53);
  key(handle, { key: 'ArrowLeft' });
  assert.equal(events.at(-1).width, 50, 'a width of 53 went to 48');
  control.update(53);
  key(handle, { key: 'PageUp' });
  assert.equal(events.at(-1).width, 75);

  handle.style.direction = 'rtl';
  control.update(50);
  key(handle, { key: 'ArrowLeft' });
  assert.equal(events.at(-1).width, 55, 'Left does not widen a right to left block');
  key(handle, { key: 'ArrowRight' });
  assert.equal(events.at(-1).width, 50, 'Right does not narrow a right to left block');
  key(handle, { key: 'ArrowUp' });
  assert.equal(events.at(-1).width, 55, 'Up is not the same in both directions');
  key(handle, { key: 'ArrowDown' });
  assert.equal(events.at(-1).width, 50);

  // The same, without a handle.
  assert.equal(imageWidthForKey('ArrowRight', 50, { rtl: true }), 45);
  assert.equal(imageWidthForKey('ArrowRight', 50), 55);
  assert.equal(imageWidthForKey('Home', 50), 10);
  assert.equal(imageWidthForKey('End', 50), 100);
  assert.equal(imageWidthForKey('PageDown', 10), 10);
  assert.equal(imageWidthForKey('PageUp', 90), 100);
  assert.equal(imageWidthForKey('Enter', 50), null);
  assert.equal(imageWidthForKey('ArrowRight', 40, { step: 10, max: 60 }), 50);
  assert.equal(imageWidthForKey('ArrowRight', 60, { step: 10, max: 60 }), 60);
});

await it('A drag along the line changes the width by twice the pointer\'s travel, as a share of the column, and says it only when it ends', () => {
  const { frame, handle, events } = imageBlock('aria-label="Image width"');
  const capture = recordCapture(handle);
  attachImageResize({ handle, frame, width: 50 });
  const widthNow = () => handle.getAttribute('aria-valuenow');

  const down = pointer(handle, 'pointerdown', { clientX: 100 });
  assert.ok(down.defaultPrevented, 'the press selects the text under it');
  assert.deepEqual(capture, [['set', 1]], 'the drag does not follow the pointer off the handle');
  assert.ok(frame.hasAttribute('data-resizing'));
  same(document.activeElement, handle, 'a press on the handle does not leave focus where it was');

  // The frame is centred, so it grows from both sides: 40px of travel in a
  // 400px column changes the width by 80px, which is 20 points, and the end
  // edge, which moves by half of that, stays under the pointer.
  pointer(handle, 'pointermove', { clientX: 140 });
  assert.equal(widthNow(), '70');
  assert.equal(frame.style.getPropertyValue(IMAGE_WIDTH_PROPERTY), '70%');
  assert.deepEqual(events, [{ width: 70, phase: 'move', source: 'pointer' }]);
  pointer(handle, 'pointermove', { clientX: 140 });
  assert.equal(events.length, 1, 'a move that changed nothing was said');
  pointer(handle, 'pointermove', { clientX: 5000 });
  assert.equal(widthNow(), '100', 'a drag past the column widened the block past it');
  pointer(handle, 'pointermove', { clientX: -5000 });
  assert.equal(widthNow(), '10', 'a drag past the start made the block narrower than a tenth');
  pointer(handle, 'pointermove', { clientX: 125 });
  assert.equal(widthNow(), '63', 'twice 25px of 400 is 12.5 points, to the nearest whole');
  pointer(handle, 'pointermove', { clientX: 160 });
  assert.equal(widthNow(), '80');

  // Another pointer is not this drag.
  pointer(handle, 'pointermove', { clientX: 300, pointerId: 2 });
  pointer(handle, 'pointerup', { clientX: 300, pointerId: 2 });
  assert.equal(widthNow(), '80');
  assert.ok(frame.hasAttribute('data-resizing'));
  // The keys do not move a width that is being dragged, and a remote change does not fight it.
  key(handle, { key: 'ArrowRight' });
  assert.equal(widthNow(), '80');

  pointer(handle, 'pointerup', { clientX: 160 });
  assert.deepEqual(events.at(-1), { width: 80, phase: 'commit', source: 'pointer' });
  assert.equal(events.filter((e) => e.phase === 'commit').length, 1, 'a drag was committed more than once');
  assert.ok(!frame.hasAttribute('data-resizing'));
  assert.deepEqual(capture.at(-1), ['release', 1]);
  const after = events.length;
  pointer(handle, 'pointermove', { clientX: 10 });
  assert.equal(events.length, after, 'the handle follows a pointer that is up');
  assert.equal(widthNow(), '80');

  // The same, without a handle: the function takes the change of the width, and is as it was.
  assert.equal(imageWidthForDrag(50, 40, 400), 60);
  assert.equal(imageWidthForDrag(50, -40, 400), 40);
  assert.equal(imageWidthForDrag(50, 40, 400, { rtl: true }), 40);
  assert.equal(imageWidthForDrag(50, 9999, 400), 100);
  assert.equal(imageWidthForDrag(50, -9999, 400), 10);
  assert.throws(() => imageWidthForDrag(50, 10, 0), RangeError);
});

await it('Escape, a cancelled pointer, and a drag that ends where it began put the width back and write nothing', () => {
  const { frame, handle, events } = imageBlock();
  recordCapture(handle);
  const control = attachImageResize({ handle, frame, width: 50 });
  const widthNow = () => handle.getAttribute('aria-valuenow');

  pointer(handle, 'pointerdown', { clientX: 100 });
  pointer(handle, 'pointermove', { clientX: 140 });
  assert.equal(widthNow(), '70');
  const e = key(handle, { key: 'Escape' });
  assert.ok(e.defaultPrevented, 'Escape went on to close what the block is in');
  assert.equal(widthNow(), '50');
  assert.equal(frame.style.getPropertyValue(IMAGE_WIDTH_PROPERTY), '50%');
  assert.ok(!frame.hasAttribute('data-resizing'));
  assert.deepEqual(events.at(-1), { width: 50, phase: 'cancel', source: 'pointer' });
  pointer(handle, 'pointerup', { clientX: 140 });
  assert.ok(!events.some((x) => x.phase === 'commit'), 'a drag that was cancelled was committed');

  pointer(handle, 'pointerdown', { clientX: 100 });
  pointer(handle, 'pointermove', { clientX: 140 });
  pointer(handle, 'pointercancel', { clientX: 140 });
  assert.equal(widthNow(), '50', 'the browser took the pointer and the width stayed where it had got to');
  assert.deepEqual(events.at(-1), { width: 50, phase: 'cancel', source: 'pointer' });

  pointer(handle, 'pointerdown', { clientX: 100 });
  pointer(handle, 'pointermove', { clientX: 140 });
  pointer(handle, 'lostpointercapture', { clientX: 140 });
  assert.equal(widthNow(), '50');
  assert.ok(!frame.hasAttribute('data-resizing'));

  // There and back again is no change, and is not written.
  pointer(handle, 'pointerdown', { clientX: 100 });
  pointer(handle, 'pointermove', { clientX: 140 });
  pointer(handle, 'pointermove', { clientX: 100 });
  pointer(handle, 'pointerup', { clientX: 100 });
  assert.deepEqual(events.at(-1), { width: 50, phase: 'cancel', source: 'pointer' });
  assert.ok(!events.some((x) => x.phase === 'commit'));

  // A remote change is shown between drags and not during one.
  control.update(30);
  assert.equal(widthNow(), '30');
  pointer(handle, 'pointerdown', { clientX: 100 });
  control.update(80);
  assert.equal(widthNow(), '30', 'a change from elsewhere moved the block under the pointer');
  pointer(handle, 'pointerup', { clientX: 100 });
  control.update(80);
  assert.equal(widthNow(), '80');
  control.update(900);
  assert.equal(widthNow(), '100');
  assert.throws(() => control.update(Number.NaN), RangeError);
});

await it('A drag is not begun by a right button, a second finger, or a column with no width, and in a right to left block it runs the other way', () => {
  const { frame, handle } = imageBlock();
  attachImageResize({ handle, frame, width: 50 });
  assert.ok(!pointer(handle, 'pointerdown', { clientX: 100, button: 2 }).defaultPrevented, 'a right button began a drag');
  assert.ok(!pointer(handle, 'pointerdown', { clientX: 100, isPrimary: false, pointerId: 7 }).defaultPrevented, 'a second finger began a drag');
  assert.ok(!frame.hasAttribute('data-resizing'));

  const flat = imageBlock('', 0);
  attachImageResize({ handle: flat.handle, frame: flat.frame, width: 50 });
  assert.ok(!pointer(flat.handle, 'pointerdown', { clientX: 100 }).defaultPrevented, 'a column with no width began a drag');

  const rtl = imageBlock();
  rtl.handle.style.direction = 'rtl';
  attachImageResize({ handle: rtl.handle, frame: rtl.frame, width: 50 });
  pointer(rtl.handle, 'pointerdown', { clientX: 300 });
  pointer(rtl.handle, 'pointermove', { clientX: 260 });
  assert.equal(rtl.handle.getAttribute('aria-valuenow'), '70', 'a drag toward the end of the line, which is the left, does not widen, by twice its travel');
  pointer(rtl.handle, 'pointerup', { clientX: 260 });
});

await it('destroy removes every listener, and the limits are held', () => {
  const { frame, handle, events } = imageBlock();
  recordCapture(handle);
  const control = attachImageResize({ handle, frame, width: 50 });
  pointer(handle, 'pointerdown', { clientX: 100 });
  control.destroy();
  assert.ok(!frame.hasAttribute('data-resizing'), 'a drag was left in progress');
  key(handle, { key: 'ArrowRight' });
  pointer(handle, 'pointerdown', { clientX: 100 });
  pointer(handle, 'pointermove', { clientX: 200 });
  assert.equal(events.length, 0, 'a handle that was destroyed still sends');
  assert.equal(handle.getAttribute('aria-valuenow'), '50');

  assert.equal(clampImageWidth(3), 10);
  assert.equal(clampImageWidth(150), 100);
  assert.equal(clampImageWidth(54.6), 55);
  assert.equal(clampImageWidth(20, { min: 25 }), 25);
  assert.throws(() => clampImageWidth(Number.NaN), RangeError);
  assert.throws(() => clampImageWidth(Infinity), RangeError);
  assert.throws(() => clampImageWidth(50, { min: 60, max: 40 }), RangeError, 'a minimum above the maximum');
  assert.throws(() => clampImageWidth(50, { max: 140 }), RangeError, 'a block wider than the column');
  assert.throws(() => clampImageWidth(50, { min: 0 }), RangeError, 'a block no wider than nothing');
  assert.throws(() => imageWidthForKey('ArrowRight', 50, { step: 0 }), RangeError);
  assert.throws(() => attachImageResize({ handle, frame, width: 50, min: 90, max: 20 }), RangeError);
});

await it('The helper has no side effect on load, and its types are held against the built declarations', async () => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));

  // Loaded where there is no window or document, as a server module is.
  const bare = spawnSync(
    process.execPath,
    ['--input-type=module', '--eval', "const m = await import('./dist/src/a11y/index.js'); if (typeof m.attachImageResize !== 'function') process.exit(3);"],
    { cwd: root, encoding: 'utf8' },
  );
  assert.equal(bare.status, 0, `the a11y entry does not load without a document:\n${bare.stderr}`);

  const tsc = spawnSync(
    process.execPath,
    [
      'node_modules/typescript/bin/tsc', '--noEmit', '--strict', '--skipLibCheck', '--module', 'esnext',
      '--moduleResolution', 'bundler', '--target', 'es2022', '--lib', 'es2022,dom', 'scripts/fixtures/image-resize-types.ts',
    ],
    { cwd: root, encoding: 'utf8' },
  );
  assert.equal(tsc.status, 0, `scripts/fixtures/image-resize-types.ts does not compile:\n${tsc.stdout}${tsc.stderr}`);
});

await it('The image block is styled by the documented names, in tokens, and holds the target, the focus ring, the states and the media queries', async () => {
  const { readFileSync } = await import('node:fs');
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const read = (path) => unscaleCss(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const css = strip(read('../dist/styles/editor.css'));
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const block = (selector, source = css) => new RegExp(`(?:^|\\})\\s*${escape(selector)}\\s*\\{([^}]*)\\}`).exec(source)?.[1];
  const must = (selector, source) => {
    const body = block(selector, source);
    assert.ok(body !== undefined, `editor.css has no rule for ${selector}`);
    return body;
  };
  /** The body of each `@media (query) { … }`, braces counted. */
  const media = (query) => {
    const bodies = [];
    for (let at = css.indexOf(`@media ${query} {`); at >= 0; at = css.indexOf(`@media ${query} {`, at + 1)) {
      let depth = 0;
      let start = css.indexOf('{', at);
      for (let i = start; i < css.length; i++) {
        if (css[i] === '{') depth++;
        if (css[i] === '}' && --depth === 0) { bodies.push(css.slice(start + 1, i)); break; }
      }
    }
    return bodies.join('\n');
  };

  // The section the rules above are in, for the checks that are about all of it.
  const start = css.indexOf('.ekd-image {');
  const end = css.indexOf('.ekd-editor .callout-body');
  assert.ok(start > 0 && end > start, 'the image block is not in the editor stylesheet');
  const section = css.slice(start, end);

  // The frame: a share of the column, clamped here, with no fallback written into var().
  const frame = must('.ekd-image-frame');
  assert.match(frame, /position:\s*relative;/, 'the handle has nothing to be placed on');
  assert.match(frame, /inline-size:\s*clamp\(max\(10%, var\(--sp-7\)\), var\(--ekd-image-width\), 100%\);/, 'the width is not clamped to a tenth of the column and the room the handle needs, and to the column');
  assert.match(frame, /max-inline-size:\s*100%;/, 'a frame can be wider than the column');
  assert.ok(!/var\(--ekd-image-width\s*,/.test(css), 'the width has a fallback written into var()');
  const img = must('.ekd-image-img');
  assert.match(img, /inline-size:\s*100%;/);
  assert.match(img, /block-size:\s*auto;/, 'a picture is stretched to the height of its box');
  assert.match(img, /max-inline-size:\s*100%;/);
  // The picture is square and has no border, as the prototype draws it (the owner's decision of 4 December 2026).
  assert.match(img, /border:\s*0;/);
  assert.match(img, /border-radius:\s*0;/);
  assert.match(img, /display:\s*block;/);

  // The caption is the table's caption: one rule for both.
  assert.match(css, /\.ekd-table-caption,\s*\.ekd-image-caption\s*\{[^}]*color:\s*var\(--fg-2\);/, 'the image caption is not drawn as the table caption is');

  // The handle: placed at the end edge in logical properties, inside the frame, 24px at the least.
  const handle = must('.ekd-image-resize');
  assert.match(handle, /position:\s*absolute;/);
  assert.match(handle, /inset-inline-end:\s*var\(--sp-1\);/, 'the handle is not on the inline-end edge, inside the frame: at the full width it widens the page');
  assert.match(handle, /inline-size:\s*var\(--sp-6\);/);
  assert.match(handle, /block-size:\s*var\(--sp-7\);/);
  // At --scale: 1, the least the factor can be on a phone.
  const tokens = unscaleCss(read('../tokens/generated/tokens.css'));
  const px = (name) => Number(new RegExp(`${escape(name)}:\\s*(\\d+(?:\\.\\d+)?)px`).exec(tokens)?.[1]);
  assert.ok(px('--sp-6') >= 24, 'the handle is narrower than the 24px of WCAG 2.5.8');
  assert.ok(px('--sp-7') >= 24, 'the handle is shorter than the 24px of WCAG 2.5.8');
  assert.match(handle, /touch-action:\s*none;/, 'a touch on the handle scrolls the page instead of dragging it');
  assert.match(handle, /cursor:\s*ew-resize;/);
  assert.match(handle, /background:\s*var\(--bg-raised\);/, 'the handle has no ground of its own, and cannot be seen on every picture');
  assert.match(handle, /color:\s*var\(--fg-2\);/);
  assert.match(handle, /border:\s*1px solid var\(--rule-control\);/);
  assert.match(handle, /user-select:\s*none;/);
  assert.ok(!/(?:^|[;\s])(?:left|right|margin-left|margin-right|padding-left|padding-right)\s*:/.test(section), 'the block uses a physical side, and is wrong in a right to left document');
  // The grip is two lines, a shape, and not a colour.
  assert.match(must('.ekd-image-resize::before'), /border-inline:\s*2px solid currentColor;/, 'the grip is not drawn in lines');
  // Hover and drag, in inks that are measured.
  assert.match(must('.ekd-image-resize:hover,\n.ekd-image-frame[data-resizing] .ekd-image-resize'), /background:\s*var\(--bg-surface-2\);\s*color:\s*var\(--fg-1\);/);
  assert.match(must('.ekd-image-frame[data-resizing] .ekd-image-resize'), /border-color:\s*var\(--fg-1\);/);
  assert.match(must('.ekd-image-frame[data-resizing]'), /outline:\s*2px solid var\(--accent\);/);
  // The focus ring is two rings: the accent, and the ground between it and the handle.
  const focus = must('.ekd-image-resize:focus-visible');
  assert.match(focus, /outline:\s*2px solid var\(--accent\);/, 'the handle has no focus ring');
  assert.match(focus, /outline-offset:\s*2px;/);
  assert.match(focus, /box-shadow:\s*0 0 0 2px var\(--bg-raised\);/, 'the ring has no second edge, and is lost on a picture of its colour');
  assert.ok(!/:focus\s*\{|outline:\s*none|outline:\s*0/.test(section), 'a rule removes the focus ring');

  // The two states with no picture.
  const states = '.ekd-image:is([data-state="uploading"], [data-state="unavailable"])';
  const stated = must(`${states} .ekd-image-frame`);
  assert.match(stated, /background:\s*var\(--bg-surface-2\);/);
  assert.match(stated, /border:\s*1px solid var\(--rule-control\);/);
  assert.match(stated, /min-block-size:\s*var\(--sp-10\);/);
  assert.match(stated, /padding-inline-end:\s*calc\(var\(--sp-6\) \+ var\(--sp-3\)\);/, 'the status runs under the handle');
  assert.match(must('.ekd-image[data-state="unavailable"] .ekd-image-frame'), /border-style:\s*dashed;/, 'uploading and unavailable differ by colour or by nothing');
  assert.match(must(`${states} .ekd-image-img`), /display:\s*none;/, 'a picture that is not there is drawn');
  const status = must('.ekd-image-status');
  assert.match(status, /font-family:\s*var\(--font-sans\);/);
  assert.match(status, /color:\s*var\(--fg-1\);/);
  assert.match(status, /overflow-wrap:\s*anywhere;/, 'a status in a narrow block widens the page');

  // Tokens only, in everything the block draws: no colour literal, and no length
  // but the hairline and the two-pixel ring that the other rules also write.
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/.test(section), 'the block writes a colour');
  for (const [length] of section.matchAll(/(?<![\w-])\d+(?:\.\d+)?px/g)) {
    assert.ok(['1px', '2px'].includes(length), `the block writes the length ${length}`);
  }
  assert.ok(!/text-transform|font-size:\s*\d|transition:[^;]*\d+m?s\b|cubic-bezier|var\(--[\w-]+\s*,/.test(section), 'the block writes a literal, or a fallback');
  assert.ok(!/@keyframes|animation\s*:/.test(section), 'the block moves, and has a reduced-motion rule to keep');

  // Reduced motion, forced colours, print.
  assert.match(media('(prefers-reduced-motion: reduce)'), /\.ekd-image-resize\s*\{\s*transition:\s*none;\s*\}/, 'the handle moves for a reader who asked for no motion');
  assert.match(handle, /transition:\s*background var\(--dur-fast\) var\(--ease-soft\);/);
  const forced = media('(forced-colors: active)');
  assert.match(forced, /\.ekd-image-resize\s*\{[^}]*background:\s*Canvas;[^}]*color:\s*ButtonText;[^}]*border-color:\s*ButtonText;/, 'the handle has no ground or border in forced colours');
  assert.match(forced, /\.ekd-image-resize:focus-visible\s*\{[^}]*outline-color:\s*Highlight;[^}]*box-shadow:\s*none;/, 'the ring is not the system\'s in forced colours');
  assert.match(forced, /\.ekd-image-frame\[data-resizing\]\s*\{\s*outline-color:\s*Highlight;/);
  assert.match(forced, /\.ekd-image:is\(\[data-state="uploading"\], \[data-state="unavailable"\]\) \.ekd-image-frame\s*\{\s*border-color:\s*CanvasText;/);
  assert.match(media('print'), /\.ekd-image-resize\s*\{\s*display:\s*none;\s*\}/, 'the handle is printed');

  // Every pair of inks that the block draws is one `check:contrast` measures,
  // at the threshold the use owes: 4.5:1 for text, 3:1 for a boundary or a mark.
  const pairs = JSON.parse(spawnSync(process.execPath, ['scripts/check-contrast.mjs', '--pairs'], { cwd: root, encoding: 'utf8' }).stdout);
  const threshold = (fg, bg) => pairs.find(([a, b]) => a === fg && b === bg)?.[2];
  for (const [fg, bg, owed, what] of [
    ['fg-2', 'bg-raised', 4.5, 'the grip'],
    ['rule-control', 'bg-raised', 3, 'the boundary of the handle'],
    ['accent', 'bg-raised', 3, 'the focus ring against the ground between it and the handle'],
    ['fg-1', 'bg-surface-2', 4.5, 'the handle under the pointer, and the status'],
    ['fg-2', 'bg-canvas', 4.5, 'the caption'],
    ['fg-3', 'bg-canvas', 4.5, 'the prompt of an empty caption'],
    ['rule-control', 'bg-canvas', 3, 'the edge of a block with no picture'],
  ]) {
    assert.ok(threshold(fg, bg) >= owed, `check:contrast does not hold ${what}: --${fg} on --${bg} at ${owed}:1`);
  }

  // The same rules are in every entry that carries the editor.
  for (const entry of ['base.css', 'components.css']) {
    const shipped = strip(read(`../dist/styles/${entry}`));
    for (const selector of ['.ekd-image-frame', '.ekd-image-resize', '.ekd-image-resize:focus-visible']) {
      assert.equal(block(selector, shipped), block(selector), `styles/${entry} does not carry ${selector} as editor.css has it`);
    }
  }

  // The README says what the code does: every class, the state, the property,
  // and every name the helper exports.
  const readme = read('../README.md');
  for (const name of [
    'ekd-image', 'ekd-image-frame', 'ekd-image-img', 'ekd-image-status', 'ekd-image-caption', 'ekd-image-resize',
    'data-state="uploading"', 'data-state="unavailable"', 'data-resizing', '--ekd-image-width',
    'attachImageResize', 'clampImageWidth', 'imageWidthForKey', 'imageWidthForDrag', 'IMAGE_RESIZE_EVENT',
    'ImageResizeDetail', 'ekd-image-resize', 'WCAG 2.5.7', 'WCAG 2.5.8',
  ]) {
    assert.ok(readme.includes(name), `the README does not say ${name}`);
  }
});

await it('Footnotes are styled by the documented names, in tokens, and hold the focus ring, no enlarged target, the numbering, the highlight and the media queries', async () => {
  const { readFileSync } = await import('node:fs');
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const read = (path) => unscaleCss(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const css = strip(read('../dist/styles/editor.css'));
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const block = (selector, source = css) => new RegExp(`(?:^|[{}])\\s*${escape(selector)}\\s*\\{([^}]*)\\}`).exec(source)?.[1];
  const must = (selector, source) => {
    const body = block(selector, source);
    assert.ok(body !== undefined, `editor.css has no rule for ${selector}`);
    return body;
  };
  /** The body of each `@media (query) { … }`, braces counted. */
  const media = (query) => {
    const bodies = [];
    for (let at = css.indexOf(`@media ${query} {`); at >= 0; at = css.indexOf(`@media ${query} {`, at + 1)) {
      let depth = 0;
      const open = css.indexOf('{', at);
      for (let i = open; i < css.length; i++) {
        if (css[i] === '{') depth++;
        if (css[i] === '}' && --depth === 0) { bodies.push(css.slice(open + 1, i)); break; }
      }
    }
    return bodies.join('\n');
  };

  // The section the checks about all of it read: the marker to the end of the
  // stylesheet, which is the editor's last rules (the code block is code.css).
  const start = css.indexOf('.ekd-footnote-ref {');
  assert.ok(start > 0, 'the footnotes are not in the editor stylesheet');
  const section = css.slice(start);

  // The marker is the accent, and is told from the text by its size, its face and its place, and not by a hue
  // alone (a small raised sans figure: it has no underline); and it is not given a height in the line, so it
  // cannot open it. It is raised by its own offset, which is a place and not an enlarged target.
  const ref = must('.ekd-footnote-ref');
  assert.match(ref, /color:\s*var\(--accent\);/, 'the marker is not the colour of a link');
  assert.match(ref, /font-size:\s*0\.7em;/, 'the marker differs from the text by a hue alone: it is not smaller');
  assert.match(ref, /font-family:\s*var\(--font-sans\);/, 'the marker differs from the text by a hue alone: it is not in another face');
  assert.match(ref, /inset-block-start:\s*-0\.5em;/, 'the marker differs from the text by a hue alone: it is not raised');
  assert.match(ref, /font-weight:\s*var\(--fw-semi\);/);
  assert.match(ref, /text-decoration:\s*none;/);
  assert.ok(!/(?:^|[;\s])(?:display|line-height|height|block-size|padding-block[\w-]*|margin-block[\w-]*)\s*:/.test(ref), 'the marker is given a box that can open the line');
  assert.match(must('.ekd-footnote-ref:hover'), /background:\s*var\(--accent-soft\);/, 'the marker shows nothing under the pointer');
  assert.match(css, /mark \.ekd-footnote-ref\s*\{\s*color:\s*inherit;/, 'a marker in a highlight takes the accent, which does not hold there');

  // No enlarged target: a marker in a sentence is exempt from 24px (WCAG 2.5.8,
  // Inline), and an invisible square beside the number caught clicks meant for
  // the text. Nothing draws a pseudo-element on the marker, or positions it.
  assert.equal(block('.ekd-footnote-ref::after'), undefined, 'the marker draws an enlarged target again');
  assert.ok(!/\.ekd-footnote-ref[^{}]*::(?:after|before)/.test(section), 'a rule draws a pseudo-element on the marker');

  // The focus ring is the system's, written out, and nothing removes it.
  const focus = must('.ekd-footnote-ref:focus-visible');
  assert.match(focus, /outline:\s*2px solid var\(--accent\);/, 'the marker has no focus ring');
  assert.match(focus, /outline-offset:\s*2px;/);
  assert.ok(!/:focus\s*\{|outline:\s*none|outline:\s*0/.test(section), 'a rule removes the focus ring');

  // The list: set apart by space and the dagger on its short rule (held by the editor's own guard), numbered by the list.
  const list = must('.ekd-footnotes');
  assert.match(list, /margin-block-start:\s*2\.4em;/);
  assert.match(list, /padding-block-start:\s*1\.4em;/);
  const ol = must('.ekd-footnotes > ol');
  assert.match(ol, /list-style:\s*decimal;/, 'the numbers are not the list\'s own, and can disagree with the markers');
  assert.match(ol, /padding-inline-start:\s*1\.6em;/, 'the numbers have no room');
  assert.ok(!/counter-(?:reset|increment)/.test(section), 'the notes are numbered by a counter, which can disagree with the markers');
  assert.match(must('.ekd-footnotes > ol > li::marker'), /color:\s*var\(--fg-2\);/);

  // One note: editable text with its line breaks.
  const note = must('.ekd-footnote');
  assert.match(note, /white-space:\s*pre-wrap;/, 'a line break in a note is lost');
  assert.match(note, /overflow-wrap:\s*anywhere;/, 'an address in a note widens the page');
  assert.match(note, /transition:\s*background-color var\(--dur-slow\) var\(--ease-soft\);/);
  assert.match(must('.ekd-footnote + .ekd-footnote'), /margin-block-start:\s*0\.45em;/);

  // The highlight, and the media queries.
  assert.match(must('.ekd-footnote[data-footnote-target]'), /background-color:\s*var\(--accent-soft\);/, 'the jump is not shown');
  assert.match(media('(prefers-reduced-motion: reduce)'), /\.ekd-footnote,\s*\.ekd-footnote-ref\s*\{\s*transition:\s*none;\s*\}/, 'the note or the marker fades for a reader who asked for no motion');
  assert.match(media('(forced-colors: active)'), /\.ekd-footnote\[data-footnote-target\]\s*\{[^}]*outline:\s*2px solid Highlight;/, 'the jump is not shown in forced colours, where a wash is not drawn');
  assert.ok(!/@keyframes|animation\s*:/.test(section), 'the highlight moves by a means the reduced-motion rule does not reach');

  // Tokens only: no colour literal, no length but the hairline and the 2px ring,
  // no fallback in a var(), no case change, no physical side.
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/.test(section), 'the footnotes write a colour');
  for (const [length] of section.matchAll(/(?<![\w-])\d+(?:\.\d+)?px/g)) {
    assert.ok(['1px', '2px'].includes(length), `the footnotes write the length ${length}`);
  }
  assert.ok(!/text-transform|font-size:\s*\d[\d.]*px|transition:[^;]*\d+m?s\b|cubic-bezier|var\(--[\w-]+\s*,/.test(section), 'the footnotes write a literal, or a fallback');
  assert.ok(!/(?:^|[;\s{])(?:left|right|margin-left|margin-right|padding-left|padding-right)\s*:/.test(section), 'the footnotes use a physical side, and are wrong in a right to left document');

  // Every pair of inks that the footnotes draw is one `check:contrast` measures.
  const pairs = JSON.parse(spawnSync(process.execPath, ['scripts/check-contrast.mjs', '--pairs'], { cwd: root, encoding: 'utf8' }).stdout);
  const threshold = (fg, bg) => pairs.find(([a, b]) => a === fg && b === bg)?.[2];
  for (const [fg, bg, what] of [
    ['accent', 'bg-canvas', 'the marker and its focus ring'],
    ['fg-2', 'bg-canvas', 'the numbers of the notes'],
    ['fg-1', 'accent-soft', 'a note that has been jumped to'],
    ['fg-2', 'accent-soft', 'the number of a note that has been jumped to'],
    ['accent', 'bg-surface', 'the marker on the sheet'],
    ['accent', 'accent-soft', 'the marker under the pointer, on its wash'],
    ['fg-3', 'bg-surface', 'the dagger on the sheet'],
  ]) {
    assert.ok(pairs.some(([a, b, t]) => a === fg && b === bg && t >= 4.5), `check:contrast does not hold ${what}: --${fg} on --${bg} at 4.5:1`);
  }
  // A writer's border on a cell, against the wash of a selected cell: a boundary, 3:1.
  assert.ok(pairs.some(([a, b, t]) => a === 'rule-control' && b === 'accent-soft' && t >= 3), 'check:contrast does not hold a writer\'s cell border on a selected cell: --rule-control on --accent-soft at 3:1');

  // The same rules are in every entry that carries the editor.
  for (const entry of ['base.css', 'components.css']) {
    const shipped = strip(read(`../dist/styles/${entry}`));
    for (const selector of ['.ekd-footnote-ref', '.ekd-footnotes', '.ekd-footnote']) {
      assert.equal(block(selector, shipped), block(selector), `styles/${entry} does not carry ${selector} as editor.css has it`);
    }
  }

  // The README says every name, and the ruleset says the footnotes.
  const readme = read('../README.md');
  for (const name of ['ekd-footnote-ref', 'ekd-footnotes', 'ekd-footnote', 'data-footnote-target', 'WCAG 2.5.8']) {
    assert.ok(readme.includes(name), `the README does not say ${name}`);
  }
  assert.ok(read('../docs/visual-ruleset.md').includes('data-footnote-target'), 'the visual ruleset does not say the footnotes');
});

// --- The QR code --------------------------------------------------------------
// The fixture is another encoder's output, and three of them agreed on it. A
// matrix this package wrote for itself would hold nothing.
const qrFixture = async () => {
  const { readFileSync } = await import('node:fs');
  return JSON.parse(readFileSync(new URL('./fixtures/qr-code.json', import.meta.url), 'utf8')).symbols;
};

await it('The QR encoder writes the symbol another encoder writes, in every module', async () => {
  const { encodeQr, QR_MAX_BYTES } = await import('../dist/src/components/qr.js');
  const symbols = await qrFixture();
  assert.ok(symbols.length >= 2, 'the fixture holds fewer than two symbols');

  // A finder: seven by seven, a dark ring, a light ring, a dark three by three.
  const FINDER = ['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111'];
  for (const { value, rows } of symbols) {
    const mine = encodeQr(value).map((row) => row.map((dark) => (dark ? '1' : '0')).join(''));
    assert.deepEqual(mine, rows, `the symbol for ${value}`);

    const size = mine.length;
    assert.equal((size - 17) % 4, 0, 'a symbol is 17 modules and four for each version');
    for (const [x, y] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
      assert.deepEqual(mine.slice(y, y + 7).map((row) => row.slice(x, x + 7)), FINDER, `the finder at ${x},${y}`);
    }
    // And no fourth, where the alignment pattern stands instead.
    assert.notDeepEqual(mine.slice(size - 7).map((row) => row.slice(size - 7)), FINDER);
    // The separator: a light line on the inner sides of each finder.
    for (let i = 0; i < 8; i++) {
      for (const [x, y] of [[7, i], [i, 7], [size - 8, i], [size - 1 - i, 7], [7, size - 1 - i], [i, size - 8]]) {
        assert.equal(mine[y][x], '0', `the separator at ${x},${y}`);
      }
    }
  }

  // The largest value fits the largest version, and one byte more is refused.
  assert.equal(QR_MAX_BYTES, 2331);
  assert.equal(encodeQr('a'.repeat(QR_MAX_BYTES)).length, 177);
  assert.throws(() => encodeQr('a'.repeat(QR_MAX_BYTES + 1)), RangeError);
  // Bytes, not characters: a Greek letter is two.
  assert.throws(() => encodeQr('α'.repeat(QR_MAX_BYTES / 2 + 1)), /2332 bytes/);
});

await it('QrCode is an image named by its label, dark on light, with a quiet zone of four modules', async () => {
  const { readFileSync } = await import('node:fs');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const [{ value, rows }] = await qrFixture();
  const size = rows.length;
  const label = 'QR code for your authenticator app';

  const view = await mount(h(QrCode, { value, label, className: 'mine', id: 'totp' }));
  const svg = view.container.querySelector('svg');
  assert.equal(svg.getAttribute('role'), 'img');
  assert.equal(svg.getAttribute('aria-label'), label);
  assert.equal(svg.getAttribute('class'), 'ekd-qr mine');
  assert.equal(svg.id, 'totp', 'other attributes pass through');
  assert.equal(view.container.querySelector('img, canvas, image'), null);

  // The plate is the whole image, and the image is the symbol and four
  // modules on each side.
  assert.equal(svg.getAttribute('viewBox'), `0 0 ${size + 8} ${size + 8}`);
  assert.equal(svg.getAttribute('width'), '200');
  assert.equal(svg.getAttribute('height'), '200');
  const plate = svg.querySelector('rect');
  assert.equal(plate.getAttribute('width'), String(size + 8));
  assert.equal(plate.getAttribute('height'), String(size + 8));

  // Paint the path onto a grid. Nothing dark may fall in the quiet zone, and
  // what is inside it has to be the fixture's symbol.
  const d = svg.querySelector('path').getAttribute('d');
  const painted = Array.from({ length: size + 8 }, () => new Array(size + 8).fill('0'));
  const runs = [...d.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)];
  assert.equal(runs.map((run) => run[0]).join(''), d, 'the path holds something other than runs of modules');
  for (const [, x, y, length, back] of runs) {
    assert.equal(length, back);
    for (let i = 0; i < Number(length); i++) painted[Number(y)][Number(x) + i] = '1';
  }
  const grid = painted.map((row) => row.join(''));
  const empty = '0'.repeat(size + 8);
  for (let i = 0; i < 4; i++) {
    assert.equal(grid[i], empty, 'a dark module above the symbol');
    assert.equal(grid[size + 7 - i], empty, 'a dark module below the symbol');
  }
  for (const row of grid) assert.ok(row.startsWith('0000') && row.endsWith('0000'), 'a dark module beside the symbol');
  assert.deepEqual(grid.slice(4, size + 4).map((row) => row.slice(4, size + 4)), rows);

  await view.rerender(h(QrCode, { value, label, size: 264 }));
  assert.equal(view.container.querySelector('svg').getAttribute('width'), '264');
  await view.unmount();

  // On the server, with no document: the same path, and the two colours as
  // tokens. jsdom drops a declaration it does not know, so the colours are
  // read from the markup a server sends.
  const html = renderToStaticMarkup(h(QrCode, { value, label }));
  assert.match(html, /^<svg [^>]*role="img"/);
  assert.ok(html.includes(`aria-label="${label}"`));
  assert.ok(html.includes(`d="${d}"`), 'the server and the browser draw different paths');
  assert.match(html, /<rect [^>]*style="fill:var\(--scan-plate\)"/);
  assert.match(html, /<path [^>]*style="fill:var\(--scan-ink\)"/);
  assert.match(html, /<svg [^>]*style="forced-color-adjust:none"/);
  assert.ok(!/data:|<img|<canvas|href=/.test(html), 'the image refers to something outside itself');

  // No client boundary, and no hook to need one.
  const read = (path) => unscaleCss(readFileSync(new URL(path, import.meta.url), 'utf8'));
  for (const file of ['QrCode.js', 'qr.js']) {
    const source = read(`../dist/src/components/${file}`);
    assert.ok(!/['"]use client['"]/.test(source), `${file} is a client module`);
    assert.ok(!/\buse[A-Z]\w*\(/.test(source), `${file} calls a hook`);
    assert.ok(!/from ['"](?!react\/jsx-runtime['"]|\.\/qr\.js['"])/.test(source), `${file} imports something else`);
  }

  // A value that fits no version is a fault in the application, raised at render.
  assert.throws(() => renderToStaticMarkup(h(QrCode, { value: 'a'.repeat(2332), label })), RangeError);

  // The two colours are the same in every palette: declared once, in no theme.
  const tokens = read('../tokens/generated/tokens.css');
  assert.equal(tokens.match(/--scan-plate:/g).length, 1);
  assert.equal(tokens.match(/--scan-ink:/g).length, 1);
});

// --- The margin note --------------------------------------------------------
// A note, named by its label, and not a landmark. In a table it is inside the
// last cell of its row, so the table keeps its columns and the note is read
// with the row.
await it('MarginNote is a note named by its label, and a row carries it in its last cell', async () => {
  const view = await mount(
    h('div', null,
      h(MarginNote, { label: 'Amendment' }, h('p', null, 'The limit was raised.')),
      h(MarginNote, null, 'No label'),
      h(Table, { caption: 'Requirements' },
        h(TableHead, null, h(TableRow, null,
          h(TableHeaderCell, { scope: 'col' }, 'ID'),
          h(TableHeaderCell, { scope: 'col' }, 'Requirement'))),
        h(TableBody, null,
          h(TableRow, null,
            h(TableCell, null, 'R-01'),
            h(TableCell, { note: [h(MarginNote, { key: 1, label: 'First' }, 'One'), h(MarginNote, { key: 2, label: 'Second' }, 'Two')] }, 'The text')),
          h(TableRow, null, h(TableCell, { colSpan: 2, note: null }, 'Plain'))))),
  );
  const [named, bare] = view.container.querySelectorAll(':scope > div > .ekd-margin-note');
  assert.equal(named.tagName, 'ASIDE');
  assert.equal(named.getAttribute('role'), 'note', 'a bare aside is a landmark; forty notes are forty landmarks');
  const label = view.container.ownerDocument.getElementById(named.getAttribute('aria-labelledby'));
  assert.equal(label?.textContent, 'Amendment');
  assert.equal(label.tagName, 'P', 'the label of a note is not a heading');
  assert.equal(named.querySelector('.ekd-margin-note-body')?.textContent, 'The limit was raised.');
  assert.ok(!bare.hasAttribute('aria-labelledby'), 'a note with no label points at a label that is not there');
  assert.equal(bare.querySelector('.ekd-margin-note-label'), null);
  assert.equal(view.container.querySelector('[tabindex]:not(.tbl-wrap)'), null, 'a note is text, not a tab stop');

  // The table is the table it was: two columns, two rows, no cell added.
  const rows = view.container.querySelectorAll('tbody tr');
  assert.equal(rows.length, 2, 'the note added a row');
  assert.equal(rows[0].children.length, 2, 'the note added a cell to its row');
  const noted = rows[0].lastElementChild;
  assert.equal(noted.querySelector(':scope > .tbl-noted > .tbl-noted-text')?.textContent, 'The text');
  const notes = noted.querySelectorAll(':scope > .tbl-noted > .tbl-notes > .ekd-margin-note');
  assert.equal(notes.length, 2, 'the notes of the row are not both in its cell');
  // Without a note, the cell is the bare cell it always was.
  assert.equal(rows[1].firstElementChild.innerHTML, 'Plain');
  assert.equal(rows[1].firstElementChild.getAttribute('colspan'), '2');
  await view.unmount();

  // jsdom applies no stylesheet, so the rules are read.
  const { readFileSync } = await import('node:fs');
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const note = strip(unscaleCss(readFileSync(new URL('../dist/styles/margin-note.css', import.meta.url), 'utf8')));
  const table = strip(unscaleCss(readFileSync(new URL('../dist/styles/table.css', import.meta.url), 'utf8')));
  // The gutter is the application's to declare, and paper has none.
  for (const [name, css] of [['margin-note.css', note], ['table.css', table]]) {
    assert.match(
      css,
      /@media not print\s*\{\s*(?:@media \(min-width: 921px\)\s*\{\s*)?@container style\(--ekd-margin-gutter:\s*on\)/,
      `${name} takes the gutter without being told there is one, or takes it in print`,
    );
  }
  // At 920px and below the wrapper scrolls across, and a box that scrolls
  // clips a note moved out of it. The two numbers are one breakpoint.
  assert.match(table, /@media \(max-width: 920px\)\s*\{\s*\.tbl-wrap\s*\{\s*overflow-x:\s*auto/);
  assert.match(
    table,
    /@media not print\s*\{\s*@media \(min-width: 921px\)\s*\{\s*@container style\(--ekd-margin-gutter:\s*on\)\s*\{\s*\.tbl-wrap:has\(\.tbl-notes\)/,
    'a row note is moved out of a wrapper that clips it',
  );
  // Below the breakpoint a declared gutter leaves the note in the form with no
  // gutter, in every cell.
  assert.match(
    table,
    /@media not print\s*\{\s*@media \(max-width: 920px\)\s*\{\s*@container style\(--ekd-margin-gutter:\s*on\)\s*\{\s*\.tbl-wrap \.tbl-notes > \.ekd-margin-note\s*\{[^}]*float:\s*none[^}]*border-inline-start:\s*1px solid var\(--rule\)/,
    'under the content at a narrow width, a note keeps the form of the gutter',
  );
  // As one query the `not` negates the width too, and it holds at any width.
  assert.ok(!/@media not print and/.test(table + note), 'a query negates more than the medium');
  assert.ok(!/box-shadow|text-transform|url\(/.test(note), 'margin-note.css has a shadow, a case transform or a url');
  assert.match(note, /\.ekd-margin-note\s*\{[^}]*border-inline-start:\s*1px solid var\(--rule\)/, 'the rule of the note is not a hairline');
  assert.match(note, /\.ekd-margin-note\s*\{[^}]*break-inside:\s*avoid/);
  // Only the last cell touches the end edge the gutter is measured from.
  assert.match(table, /\.tbl-wrap :is\(td, th\):is\(:last-child, \.req-text\) > \.tbl-noted\s*\{\s*display:\s*grid/);
  assert.match(table, /inset-inline-end:\s*100cqi/);
  assert.match(table, /\.tbl-wrap:has\(\.tbl-notes\)\s*\{\s*container-type:\s*inline-size/);
  // A size container is 0 wide in a parent that fits its content. It is told
  // the least width of a table, and the two numbers are one.
  assert.match(table, /\.tbl-wrap table\s*\{[^}]*min-width:\s*480px/);
  assert.match(table, /\.tbl-wrap:has\(\.tbl-notes\)\s*\{[^}]*contain-intrinsic-inline-size:\s*480px/);

  for (const entry of ['base.css', 'components.css']) {
    const shipped = strip(readFileSync(new URL(`../dist/styles/${entry}`, import.meta.url), 'utf8'));
    assert.ok(shipped.includes('.ekd-margin-note-label'), `styles/${entry} does not carry the margin note`);
    assert.ok(shipped.includes('.tbl-notes'), `styles/${entry} does not carry the notes of a row`);
  }
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(manifest.exports['./styles/margin-note.css'], './dist/styles/margin-note.css');
});

// --- The requirement table --------------------------------------------------
// `Table` with the columns decided. The words are strings, and the application
// says what a string becomes.
await it('RequirementTable is the table, renders every string through renderText, and gives a row its notes', async () => {
  const seen = [];
  const renderText = (text) => { seen.push(text); return h('span', { 'data-rendered': '' }, text); };
  const requirements = [
    { id: 'FR-AA-01', text: 'Lead', priority: 'M', notes: [{ label: 'Amendment', text: 'Was other' }, { text: 'Bare' }],
      blocks: [
        { kind: 'p', text: 'Para' },
        { kind: 'list', ordered: true, items: ['Item a'] },
        { kind: 'list', ordered: false, items: ['Item b'] },
        { kind: 'table', headers: ['Head'], rows: [['Cell']], align: ['right'] },
      ] },
    { id: 'FR-AA-02', text: 'Plain' },
  ];
  const view = await mount(h('div', null,
    h(RequirementTable, { requirements, caption: 'Accounts', renderText }),
    h(RequirementTable, { requirements: [{ id: 'FR-BB-01', text: 'A **shall**', notes: [{ text: 'N' }] }] })));
  const [first, second] = view.container.querySelectorAll('.tbl-wrap');

  // The wrapper is the table's: a named group that holds focus.
  assert.equal(first.getAttribute('role'), 'group');
  assert.equal(first.getAttribute('tabindex'), '0');
  assert.equal(view.container.ownerDocument.getElementById(first.getAttribute('aria-labelledby'))?.textContent, 'Accounts');
  assert.equal(second.getAttribute('aria-label'), 'Requirements');
  assert.equal(second.querySelector('.tbl-caption'), null);

  // Three columns where a row has a priority, two where none has.
  const heads = [...first.querySelectorAll(':scope > table > thead th')];
  // What is drawn, and what a screen reader is given: the drawn letter is
  // hidden from it and the word is hidden from the page.
  const drawn = (el) => el.querySelector('[aria-hidden="true"]')?.textContent ?? el.textContent;
  const heard = (el) => {
    const copy = el.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
    return copy.textContent;
  };
  assert.deepEqual(heads.map(drawn), ['ID', 'Requirement', 'P']);
  assert.deepEqual(heads.map(heard), ['ID', 'Requirement', 'Priority']);
  assert.ok(heads.every((th) => th.getAttribute('scope') === 'col'));
  assert.ok(!heads[2].hasAttribute('abbr'), '`abbr` is for the short form of a long header, and this is the reverse');
  assert.ok(heads[2].querySelector('.req-drawn > .req-spoken'));
  assert.equal(second.querySelectorAll(':scope > table > thead th').length, 2);

  const [noted, plain] = first.querySelectorAll(':scope > table > tbody > tr');
  assert.equal(noted.id, 'fr-aa-01', 'the row is not the target of a link to its requirement');
  assert.equal(noted.children.length, 3, 'a note added a cell to its row');
  assert.equal(noted.children[0].className, 'td-id');
  const badge = noted.children[2].querySelector('.badge.badge-M');
  assert.equal(drawn(badge), 'M');
  assert.equal(heard(badge), 'Must have');
  // The dash has no word until the application gives it one.
  const none = plain.children[2].querySelector('.req-none');
  assert.equal(none.textContent, '—');
  assert.equal(none.querySelector('.req-spoken'), null, 'the package gave the dash a word of its own');

  // The notes are in the cell that holds the requirement, after its text and
  // its blocks, and each is a note.
  const cell = noted.children[1];
  assert.ok(cell.classList.contains('req-text'));
  const text = cell.querySelector(':scope > .tbl-noted > .tbl-noted-text');
  assert.ok(text.querySelector('p.req-p') && text.querySelector('ol.req-list[type="a"]') && text.querySelector('ul.req-list'));
  assert.equal(text.querySelector('table.req-subtable td')?.getAttribute('data-align'), 'right');
  assert.equal(text.querySelector('table.req-subtable th')?.getAttribute('scope'), 'col');
  assert.equal(text.querySelector('[style]'), null, 'an alignment was written as an inline style');
  const notes = cell.querySelectorAll(':scope > .tbl-noted > .tbl-notes > .ekd-margin-note[role="note"]');
  assert.equal(notes.length, 2);
  assert.equal(view.container.ownerDocument.getElementById(notes[0].getAttribute('aria-labelledby'))?.textContent, 'Amendment');
  assert.ok(!notes[1].hasAttribute('aria-labelledby'));
  // A row with no notes has the bare cell.
  assert.equal(plain.children[1].querySelector('.tbl-noted'), null);

  // Every string of the data went through the application's function, and
  // the words the component writes itself did not.
  assert.deepEqual(
    [...seen].sort(),
    ['Bare', 'Cell', 'Head', 'Item a', 'Item b', 'Lead', 'Para', 'Plain', 'Was other'].sort(),
  );
  // Without one, a string is shown as it is.
  assert.equal(second.querySelector('.tbl-noted-text')?.textContent, 'A **shall**');
  await view.unmount();

  // Every word the table writes is the application's to replace, and an empty
  // list of notes is no notes.
  const worded = await mount(h(RequirementTable, {
    requirements: [
      { id: 'X-1', text: 'One', priority: 'S', notes: [] },
      { id: 'X-2', text: 'Two' },
    ],
    labels: {
      id: 'Κωδικός', requirement: 'Απαίτηση', priority: 'Προτεραιότητα', priorityShort: 'Π', name: 'Απαιτήσεις',
      priorities: { S: 'Θα έπρεπε' }, noPriority: 'Καμία',
    },
  }));
  const wordedWrap = worded.container.querySelector('.tbl-wrap');
  assert.equal(wordedWrap.getAttribute('aria-label'), 'Απαιτήσεις');
  const wordedHeads = [...wordedWrap.querySelectorAll('thead th')];
  assert.deepEqual(wordedHeads.map(drawn), ['Κωδικός', 'Απαίτηση', 'Π']);
  assert.equal(heard(wordedHeads[2]), 'Προτεραιότητα');
  const [wordedFirst, wordedSecond] = wordedWrap.querySelectorAll('tbody tr');
  assert.equal(wordedFirst.querySelector('.tbl-noted'), null, 'an empty list of notes drew the box of one');
  assert.equal(heard(wordedFirst.querySelector('.badge')), 'Θα έπρεπε');
  assert.equal(drawn(wordedSecond.querySelector('.req-none')), '—');
  assert.equal(heard(wordedSecond.querySelector('.req-none')), 'Καμία');
  await worded.unmount();

  // A note that holds nothing is no note, in each form it can take.
  for (const [name, empty] of [['null', null], ['false', false], ['true', true], ['an empty string', ''], ['0', 0], ['an empty array', []], ['an array of empty values', [null, false, '']]]) {
    const bare = await mount(h(Table, { label: 'T' }, h(TableBody, null, h(TableRow, null, h(TableCell, { note: empty }, 'Text')))));
    const td = bare.container.querySelector('td');
    assert.equal(td.querySelector('.tbl-noted, .tbl-notes'), null, `${name} drew the box of a note`);
    assert.equal(td.textContent, 'Text', `${name} was written into the cell`);
    await bare.unmount();
  }

  // No hook and no client boundary of its own, so a server component can pass
  // it a function.
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../dist/src/components/RequirementTable.js', import.meta.url), 'utf8');
  assert.ok(!/['"]use client['"]/.test(source), 'RequirementTable is a client module');
  assert.ok(!/\buse[A-Z]\w*\(/.test(source), 'RequirementTable calls a hook');

  const css = unscaleCss(readFileSync(new URL('../dist/styles/table.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /\.tbl-wrap th\.col-priority\s*\{\s*width:\s*60px/);
  // The priority column lies between the text cell and the end of the table.
  assert.match(css, /td\.req-text:not\(:last-child\) > \.tbl-noted > \.tbl-notes\s*\{\s*inset-inline-end:\s*calc\(100cqi - 58px\)/);
  // The matrix inside a cell does not take the card's header.
  assert.match(css, /\.req-subtable thead th\s*\{[^}]*position:\s*static/);
});

// The text's headings are styled by a level the application sets, and look as
// the tag of that level does: an h2, h3 and h4 carrying level 1, 2 and 3 are
// compared with the stylesheet's own h1, h2 and h3 with no level, each of
// which names the writing size of its level (a document's headings follow the
// text, since the release that applied --fs-writing). jsdom resolves the
// cascade and specificity but not `var()`, so each value is the token it
// names: the themes change what a token holds, never which token a rule names,
// so one comparison holds in every theme and mode.
await it('A heading with data-level looks as the tag of that level does', async () => {
  const { readFileSync } = await import('node:fs');
  const NEW = unscaleCss(readFileSync(new URL('../dist/styles/editor.css', import.meta.url), 'utf8'));
  const props = ['font-size', 'line-height', 'font-weight', 'letter-spacing', 'color', 'font-family', 'font-style', 'margin-top', 'margin-bottom', 'margin-block-start', 'max-inline-size'];
  const look = (css, tag, level) => {
    const win = new JSDOM(
      `<style>${css}</style><div class="ekd-editor"><p>a</p><${tag}${level ? ` data-level="${level}"` : ''} id="h">b</${tag}><p>c</p></div>`,
    ).window;
    const style = win.getComputedStyle(win.document.getElementById('h'));
    const after = win.getComputedStyle(win.document.querySelector('p:last-child'));
    return [...props.map((p) => style.getPropertyValue(p)), after.getPropertyValue('margin-block-start')].join('|');
  };
  for (const level of [1, 2, 3]) {
    const before = look(NEW, `h${level}`);
    assert.ok(before.includes(`var(--fs-writing-h${level})`), `h${level} does not name the writing size of level ${level}`);
    for (const tag of [`h${level + 1}`, `h${level}`, `h${level + 2}`, 'h1', 'h2', 'h3', 'h4'].filter((t) => t !== 'h5')) {
      assert.equal(look(NEW, tag, level), before, `${tag} with data-level="${level}" does not look as h${level} did`);
    }
  }
  // A list item of the table of contents, inside the document, is no heading.
  const win = new JSDOM(`<style>${NEW}</style><div class="ekd-editor"><ul><li data-level="3" id="t">x</li></ul></div>`).window;
  assert.equal(win.getComputedStyle(win.document.getElementById('t')).getPropertyValue('font-size'), 'calc(var(--fs-writing) * var(--ekd-text-scale, 1))', 'a data-level on a list item took a heading size');
});

// The look of the document's blocks and the rules that are promises, held as the
// stylesheet states them. jsdom computes no generated content and no media
// query, so the notice, the forced-colours form and the scoping are held by the
// rule's text, as the other rules here are; the heading look and the spacing
// are held by computing the cascade. Each assertion was broken in turn and seen
// to fail (the review of the pull request that added them).
await it('The editor holds its heading look, its spacing, its link notice, its double rule, its sheet and its scoping', async () => {
  const { readFileSync } = await import('node:fs');
  const css = unscaleCss(readFileSync(new URL('../dist/styles/editor.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks = (text) => {
    const out = [];
    for (let i = 0; i < text.length;) {
      const open = text.indexOf('{', i);
      if (open < 0) break;
      let depth = 1;
      let j = open + 1;
      while (j < text.length && depth) {
        if (text[j] === '{') depth++;
        else if (text[j] === '}') depth--;
        j++;
      }
      const prelude = text.slice(i, open).trim();
      const body = text.slice(open + 1, j - 1);
      out.push(prelude.startsWith('@') ? { prelude, body, inner: blocks(body) } : { prelude, body });
      i = j;
    }
    return out;
  };
  const selectors = (prelude) => {
    const out = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i < prelude.length; i++) {
      if (prelude[i] === '(' || prelude[i] === '[') depth++;
      if (prelude[i] === ')' || prelude[i] === ']') depth--;
      if (prelude[i] === ',' && depth === 0) { out.push(prelude.slice(from, i).trim()); from = i + 1; }
    }
    out.push(prelude.slice(from).trim());
    return out;
  };
  const top = blocks(css).filter((b) => !b.inner);
  const media = blocks(css).filter((b) => b.inner);
  const ruleFor = (selector) => top.find((b) => selectors(b.prelude).includes(selector));
  const declared = (rule, property) => rule?.body.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${property}:`))?.slice(property.length + 1).trim();
  const at = (selector) => top.findIndex((b) => selectors(b.prelude).includes(selector));

  // The headings: the look is frozen, so a later slice that edits this
  // stylesheet cannot move it without this test saying so. jsdom resolves
  // `em` against its own 16px, so 1.6em is 25.6px, 1.3em 20.8px, 0.5em 8px.
  const look = (markup, id, property) => {
    const win = new JSDOM(`<style>${css}</style><div class="ekd-editor">${markup}</div>`).window;
    return win.getComputedStyle(win.document.getElementById(id)).getPropertyValue(property);
  };
  const FROZEN = {
    1: { leading: '1.15', tracking: 'var(--tr-tight)', style: 'normal', above: '25.6px' },
    2: { leading: '1.2', tracking: 'var(--tr-normal)', style: 'normal', above: '20.8px' },
    3: { leading: '1.3', tracking: 'var(--tr-normal)', style: 'italic', above: '20.8px' },
  };
  for (const level of [1, 2, 3]) {
    const want = FROZEN[level];
    for (const [form, markup] of [
      ['tag', `<p>a</p><h${level} id="h">b</h${level}><p id="n">c</p>`],
      ['level', `<p>a</p><h${level + 1} data-level="${level}" id="h">b</h${level + 1}><p id="n">c</p>`],
    ]) {
      assert.equal(look(markup, 'h', 'line-height'), want.leading, `the leading of a ${form} heading of level ${level} moved`);
      assert.equal(look(markup, 'h', 'letter-spacing'), want.tracking, `the tracking of a ${form} heading of level ${level} moved`);
      assert.equal(look(markup, 'h', 'font-style'), want.style, `level ${level} is not ${want.style} as a ${form} heading`);
      assert.equal(look(markup, 'h', 'margin-block-start'), want.above, `the space above a ${form} heading of level ${level} moved`);
      assert.equal(look(markup, 'n', 'margin-block-start'), '8px', `the space below a ${form} heading of level ${level} moved`);
    }
  }
  // A code block stands 0.2em under a paragraph and keeps the heading's 0.5em
  // under a heading, with a level or without.
  // jsdom does not take `:where()` into its cascade, so this is held by the
  // rule's text and its place: one class, after the flow rule and before the
  // heading rules, which then win by order (measured in Chromium: 3.2px under
  // a paragraph and 8px under a plain heading and under one with a level).
  const code = at('.ekd-editor > :where(.ekd-code)');
  assert.ok(code > at('.ekd-editor > * + *') && code < at('.ekd-editor > :where(h1, h2, h3):not([data-level]) + *'), 'the code block spacing is not between the flow rule and the heading rules');
  assert.ok(code < at('.ekd-editor > :where(h1, h2, h3, h4, h5, h6)[data-level] + *'), 'the code block spacing is after the heading rules, and would win over the 0.5em under a heading');
  assert.equal(declared(top[code], 'margin-block'), '0.2em', 'a code block is not 0.2em from the text before it');
  // A list or a quote is 0.7em (11.2px) from the block before it and after it,
  // a heading's own space included, and `data-after` still wins over it.
  for (const tag of ['ul', 'ol', 'blockquote']) {
    assert.equal(look(`<h3 data-level="2">a</h3><${tag} id="l"><li>x</li></${tag}>`, 'l', 'margin-block-start'), '11.2px', `a ${tag} is not 0.7em under a heading`);
    assert.equal(look(`<${tag}><li>x</li></${tag}><h3 data-level="2" id="h">a</h3>`, 'h', 'margin-block-start'), '11.2px', `a heading is not 0.7em under a ${tag}`);
    assert.equal(look(`<p data-after="none">a</p><${tag} id="l"><li>x</li></${tag}>`, 'l', 'margin-block-start'), '0px', `data-after no longer wins over the space before a ${tag}`);
  }
  const list = at('.ekd-editor.ekd-editor > * + :where(blockquote, ul, ol)');
  assert.ok(list > at('.ekd-editor > :where(h1, h2, h3, h4, h5, h6)[data-level] + *'), 'the list and quote spacing is not written twice and after the heading rules');
  assert.equal(declared(top[list], 'margin-block-start'), '0.7em');
  assert.equal(declared(ruleFor('.ekd-editor.ekd-editor > :where(blockquote, ul, ol) + *'), 'margin-block-start'), '0.7em');

  // The five layout attributes are named with an element, under .ekd-editor,
  // and never alone: data-align and data-size already mean other things.
  for (const b of top) {
    for (const s of selectors(b.prelude)) {
      if (/\[data-(align|spacing|after|indent|first-line)/.test(s)) {
        assert.match(s, /^\.ekd-editor :where\((p|h1)[^)]*\)\[data-(align|spacing|after|indent|first-line)=/, `${s} names a layout attribute outside .ekd-editor or with no element`);
      }
    }
  }

  // The notice after a link that opens a new tab: the alternative text of a word
  // joiner, so it is read and no glyph is drawn, only on a link under the
  // editor, and not twice. The joiner is not decoration: after an empty string
  // WebKit starts lines with the punctuation that follows a link. An element has
  // one ::after, and in a document that is not edited the reset's arrow is in
  // it, so the rules set `content`, and `overflow` so the joiner is not that
  // box's baseline, and nothing else: a box or a position here takes the arrow's
  // drawing away, as 0.52.0's .sr-only drawing did.
  const declarations = (rule) => rule?.body.split(';').map((d) => d.trim()).filter(Boolean);
  const JOINER = '"\\2060"';
  const notice = ruleFor('.ekd-editor :where(a)[target="_blank"]::after');
  assert.ok(notice, 'a link that opens a new tab has no notice');
  assert.equal(declarations(notice)[0], `content: ${JOINER} / " (opens in a new tab)"`, 'the notice is not the alternative text of a word joiner: WebKit breaks before the punctuation after a link');
  assert.ok(declarations(notice).includes('overflow: hidden'), 'without overflow: hidden the joiner is the arrow box\'s baseline, and a read-only line with an arrow grows');
  assert.equal(declarations(notice).length, 2, 'the notice sets more than its words: a drawing here takes the place of the arrow');
  const cancel = ruleFor('.ekd-editor :where(a)[target="_blank"]:has(.sr-only)::after');
  assert.deepEqual(declarations(cancel), [`content: ${JOINER} / ""`], 'a link with its own notice is told twice, or has the joiner in its name, or loses it before punctuation');
  assert.ok(!selectors(notice.prelude).some((s) => s.includes(':has(')), 'the notice has :has() in its own selector, and a browser without it would draw no notice');
  for (const b of top) {
    for (const s of selectors(b.prelude)) {
      if (s.includes('[target="_blank"]')) assert.ok(s.startsWith('.ekd-editor '), `${s} puts the notice on a link outside the editor`);
    }
  }

  // The double rule: the ink is --double and not a rule, and under forced
  // colours, where a gradient is not drawn, it is two borders.
  const rule = ruleFor('.ekd-double-rule');
  assert.ok(rule && rule.body.includes('var(--double)') && !rule.body.includes('--rule'), 'the double rule is not drawn in --double');
  // Under the interface scale the lines stay 2px and 1px and the gap scales
  // (half of --sp-1, which is 2px at the scale of 1), in the drawn form and in
  // the forced-colours form, which has the same box.
  assert.match(declared(rule, 'background'), /0 0 \/ 100% 2px no-repeat/, 'the double rule has no 2px line');
  assert.match(declared(rule, 'background'), /0 calc\(2px \+ var\(--sp-1\) \/ 2\) \/ 100% 1px no-repeat/, 'the hairline of the double rule is not 1px, 2px of gap (scaled) below the line');
  assert.equal(declared(rule, 'block-size'), 'calc(3px + var(--sp-1) / 2)', 'the double rule is not the two lines and the gap tall');
  const forced = media.find((m) => m.prelude === '@media (forced-colors: active)')?.inner.find((b) => selectors(b.prelude).includes('.ekd-double-rule'));
  assert.equal(declared(forced, 'background'), 'none', 'a gradient is left under forced colours');
  assert.equal(declared(forced, 'border-block-start'), '2px solid CanvasText', 'the double rule has no 2px line under forced colours');
  assert.equal(declared(forced, 'border-block-end'), '1px solid CanvasText', 'the double rule has no hairline under forced colours');

  // The sheet is square and has no shadow, on the page's ground, one hairline round it.
  const sheet = ruleFor('.ekd-sheet');
  assert.equal(declared(sheet, 'border-radius'), '0', 'the sheet has a radius');
  assert.equal(declared(sheet, 'box-shadow'), 'none', 'the sheet has a shadow');
  assert.equal(declared(sheet, 'background'), 'var(--bg-surface)');
  assert.equal(declared(sheet, 'border'), '1px solid var(--rule)');

  // Greek in a document is the serif's, with the companion: no rule sets the
  // sans on a language.
  for (const b of top) {
    for (const s of selectors(b.prelude)) {
      if (/:lang\(el\)|\[lang[|~^$*]?=["']?el/.test(s) && !s.includes('[target="_blank"]')) {
        assert.ok(!/font-family:\s*var\(--font-sans\)/.test(b.body), `${s} sets the sans on Greek in a document`);
      }
    }
  }

  // The notice is Greek in a passage marked Greek (the owner's words, 4 December
  // 2026, written here as code points). The rule changes `content` and nothing
  // else, and stands after the English rule, which it outranks by one class, and
  // before the cancelling rule, which it ties and which comes after it.
  const GREEK_NOTICE = ' (ανοίγει σε νέα καρτέλα)';
  const greekNotice = ruleFor('.ekd-editor :where(a)[target="_blank"]:lang(el)::after');
  assert.ok(greekNotice, 'a link in a passage marked Greek has no Greek notice');
  assert.deepEqual(declarations(greekNotice), [`content: ${JOINER} / "${GREEK_NOTICE}"`], 'the Greek notice does not say what the owner approved, has no joiner, or sets more than its words');
  assert.ok(at('.ekd-editor :where(a)[target="_blank"]::after') < at('.ekd-editor :where(a)[target="_blank"]:lang(el)::after'), 'the Greek notice is before the English rule and loses to it');
  assert.ok(at('.ekd-editor :where(a)[target="_blank"]:lang(el)::after') < at('.ekd-editor :where(a)[target="_blank"]:has(.sr-only)::after'), 'the Greek notice is after the cancelling rule, and a link with its own notice is told twice in Greek');

  // Greek in the title of a document is the serif's companion, as in the text:
  // under .ekd-document-title the span a PageHeading writes round a Greek run,
  // and the edited field of an EditableTitle, take the title's own face, and
  // a page heading elsewhere is as it was. The rules are held by their text,
  // and the span by the cascade, which jsdom can compute for classes.
  const all = unscaleCss(readFileSync(new URL('../dist/styles/components.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const span = (cls) => {
    const win = new JSDOM(`<style>${all}</style><h1 class="ekd-page-heading ${cls}"><span class="ekd-page-heading-greek" id="g">x</span></h1>`).window;
    const s = win.getComputedStyle(win.document.getElementById('g'));
    return [s.getPropertyValue('font-family'), s.getPropertyValue('font-size')];
  };
  assert.deepEqual(span(''), ['var(--font-sans)', 'var(--serif-fit)'], 'a page heading outside a document title lost the sans and the serif-fit size on its Greek');
  const inTitle = span('ekd-document-title');
  assert.ok(inTitle[0] !== 'var(--font-sans)' && inTitle[1] !== 'var(--serif-fit)', 'Greek in the title of a document is still set in the sans or at its own size');
  const allBlocks = blocks(all).filter((b) => !b.inner);
  const inRule = (selector) => allBlocks.find((b) => selectors(b.prelude).includes(selector));
  assert.equal(inRule('.ekd-document-title .ekd-page-heading-greek')?.body.trim(), 'font: inherit;', 'the title\'s Greek span undoes more than the face and the size, or less');
  const editing = inRule('.ekd-document-title .ekd-editable-title-box[data-greek]:focus-within::after');
  assert.ok(editing && selectors(editing.prelude).includes('.ekd-document-title .ekd-editable-title-box[data-greek] .ekd-editable-title-input:focus'), 'the field of an editable title is still in the sans while a document title is edited');
  assert.equal(editing.body.trim(), 'font: inherit;');
  // The page heading's own rules are untouched.
  assert.match(inRule('.ekd-page-heading-greek')?.body ?? '', /font-family:\s*var\(--font-sans\);\s*font-size:\s*var\(--serif-fit\);/, 'the Greek run of a page heading no longer sets the sans at the serif-fit size');
  assert.match(inRule('.ekd-editable-title-box[data-greek]:focus-within::after')?.body ?? '', /font-family:\s*var\(--font-sans\);/, 'the edited field of an editable title outside a document title is no longer in the sans while it holds Greek');
});

// The blocks of a document and the tables: held as the stylesheet states them, by
// computing the cascade where jsdom can (the figure's lines, the gaps, the
// captions, the head cell's label) and by the rule's text and its place where it
// cannot (`:has()`, generated content, media queries, and the order of rules that
// tie). jsdom reads a custom property as it is declared and resolves none, so the
// lines of a table are compared as the names they hold. Each assertion was broken
// in turn and seen to fail (the pull request that added them lists each).
await it('The editor draws its tables, captions, images, callouts and footnotes as the prototype does, and keeps their promises', async () => {
  const { readFileSync } = await import('node:fs');
  const raw = readFileSync(new URL('../dist/styles/editor.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  // The width of a line is not scaled, and `unscaleCss` strips the factor, so a line
  // that scaled would read as one that did not: the stylesheet is also read as it is built.
  const { css, blocks, selectors, everything, top, media, rawTop, ruleFor, at, placeOf, declared } = cssRules(raw);
  const computed = (markup, id, property) => {
    const win = new JSDOM(`<style>${css}</style><div class="ekd-editor" lang="en">${markup}</div>`).window;
    return win.getComputedStyle(win.document.getElementById(id)).getPropertyValue(property);
  };
  const figure = (attrs, id = 'f') => `<figure class="ekd-table" ${attrs} id="${id}"></figure>`;
  const lines = (attrs) => {
    const win = new JSDOM(`<style>${css}</style><div class="ekd-editor">${figure(attrs)}</div>`).window;
    const style = win.getComputedStyle(win.document.getElementById('f'));
    return Object.fromEntries(['head', 'foot', 'gradient-head', 'gradient-foot', 'edge-head', 'edge-foot', 'edge-px', 'edge-style', 'edge-room', 'cell-style', 'forced-style', 'forced-px', 'forced-head', 'forced-foot']
      .map((name) => [name, style.getPropertyValue(`--ekd-table-${name}`)]));
  };

  // The lines of a table. Each figure writes its own, in custom properties the wrapper and the
  // cells read, so a table in a cell of another does not take the lines of the table round it.
  const DEFAULTS = {
    head: 'var(--double)', foot: 'var(--double)',
    'gradient-head': 'var(--ekd-table-head)', 'gradient-foot': 'var(--ekd-table-foot)',
    'edge-head': 'transparent', 'edge-foot': 'transparent', 'edge-px': '0', 'edge-style': 'solid',
    'edge-room': 'calc(3px + var(--sp-1)/2)', 'cell-style': 'solid',
    'forced-style': 'double', 'forced-px': '5',
    'forced-head': 'var(--ekd-table-forced-style)', 'forced-foot': 'var(--ekd-table-forced-style)',
  };
  assert.deepEqual(lines(''), DEFAULTS, 'a table with no attribute does not draw the double rule at its head and its foot, in solid cells');
  assert.deepEqual(lines('data-frame="both"'), DEFAULTS, 'data-frame="both" is not the default, and draws something else');
  assert.deepEqual(lines('data-frame="sideways" data-line-style="wavy"'), DEFAULTS, 'a value outside the set draws something');
  assert.deepEqual(lines('data-frame="top"'), { ...DEFAULTS, foot: 'transparent', 'forced-foot': 'none' }, 'data-frame="top" does not leave the foot bare');
  assert.deepEqual(lines('data-frame="bottom"'), { ...DEFAULTS, head: 'transparent', 'forced-head': 'none' }, 'data-frame="bottom" does not leave the head bare');
  assert.deepEqual(lines('data-frame="none"'), { ...DEFAULTS, head: 'transparent', foot: 'transparent', 'forced-head': 'none', 'forced-foot': 'none' }, 'data-frame="none" draws a rule');
  // Another line style draws the rule as the wrapper's own border, in place of the double rule, and styles the cells' borders.
  const STYLED = { 'gradient-head': 'transparent', 'gradient-foot': 'transparent', 'edge-head': 'var(--ekd-table-head)', 'edge-foot': 'var(--ekd-table-foot)', 'edge-px': '2' };
  assert.deepEqual(lines('data-line-style="dashed"'), { ...DEFAULTS, ...STYLED, 'edge-style': 'dashed', 'cell-style': 'dashed', 'forced-style': 'dashed', 'forced-px': '2' }, 'dashed is not two dashed lines and dashed cells');
  assert.deepEqual(lines('data-line-style="dotted"'), { ...DEFAULTS, ...STYLED, 'edge-style': 'dotted', 'cell-style': 'dotted', 'forced-style': 'dotted', 'forced-px': '2' }, 'dotted is not two dotted lines and dotted cells');
  assert.deepEqual(lines('data-line-style="double"'), { ...DEFAULTS, ...STYLED, 'edge-style': 'double', 'edge-px': '4', 'edge-room': '1px', 'forced-px': '4' }, 'double is not a 4px double line with the cells solid');
  assert.deepEqual(lines('data-line-style="dashed" data-frame="top"'), { ...DEFAULTS, ...STYLED, 'edge-style': 'dashed', 'cell-style': 'dashed', 'forced-style': 'dashed', 'forced-px': '2', foot: 'transparent', 'forced-foot': 'none' }, 'the frame and the line style do not combine');
  // A table in a cell of another starts from the defaults and not from the lines of the table round it.
  const nested = new JSDOM(`<style>${css}</style><div class="ekd-editor"><figure class="ekd-table" data-frame="none" data-line-style="dashed"><figure class="ekd-table" id="inner"></figure></figure></div>`).window;
  const inner = nested.getComputedStyle(nested.document.getElementById('inner'));
  assert.equal(inner.getPropertyValue('--ekd-table-cell-style'), 'solid', 'a table in a cell takes the dashed cells of the table round it');
  assert.equal(inner.getPropertyValue('--ekd-table-head'), 'var(--double)', 'a table in a cell takes the missing frame of the table round it');
  // The defaults also stand on the editor, for a table that is in no figure.
  const defaults = ruleFor('.ekd-editor :where(.ekd-table)');
  assert.equal(declared(defaults, '--ekd-table-cell-style'), 'solid', 'a table in no figure has no default line style, and its cells would have none');
  assert.ok(top.some((b) => selectors(b.prelude).includes('.ekd-editor') && selectors(b.prelude).includes('.ekd-editor :where(.ekd-table)') && b.body.includes('--ekd-table-cell-style')), 'the defaults of a table are not on the editor as well as on every figure');
  assert.ok(!top.some((b) => selectors(b.prelude).some((s) => /\.ekd-table\)?\[data-(frame|line-style)[^ ]*\] /.test(s))), 'a rule reads data-frame or data-line-style on a figure by a descendant selector, and a table in a cell would take it');

  // The wrapper draws the double rule as four gradients: the 2px line at the head and the
  // hairline under it, and the foot turned over, in --double through the figure's own inks, 1px
  // and 2px on every screen and the gap between them the scaled half of --sp-1.
  const wrap = ruleFor('.ekd-editor :is(.ekd-table-wrap, .tableWrapper)');
  const background = declared(wrap, 'background') ?? '';
  const gradient = (side, position, size) => `linear-gradient(var(--ekd-table-gradient-${side}), var(--ekd-table-gradient-${side})) ${position} / ${size} no-repeat`;
  assert.ok(background.includes(gradient('head', '0 0', '100% 2px')), 'the head has no 2px line');
  assert.ok(background.includes(gradient('head', '0 calc(2px + var(--sp-1) / 2)', '100% 1px')), 'the head has no hairline 2px (scaled) under its line');
  assert.ok(background.includes(gradient('foot', '0 calc(100% - 2px - var(--sp-1) / 2)', '100% 1px')), 'the foot has no hairline above its line, the head turned over');
  assert.ok(background.includes(gradient('foot', '0 100%', '100% 2px')), 'the foot has no 2px line at its bottom edge');
  assert.equal(declared(wrap, 'padding-block'), 'var(--ekd-table-edge-room)');
  // A background is left out of a print unless it is told it is the page, and these are rules.
  assert.equal(declared(wrap, 'print-color-adjust'), 'exact', 'the rules at the head and the foot of a table are left out of a print');
  assert.equal(declared(defaults, '--ekd-table-edge-room'), declared(ruleFor('.ekd-double-rule'), 'block-size'), 'the room round a table is not the double rule\'s height');
  assert.equal(declared(wrap, 'border-block'), 'calc(var(--ekd-table-edge-px) * 1px) var(--ekd-table-edge-style) transparent');
  assert.equal(declared(wrap, 'border-block-start-color'), 'var(--ekd-table-edge-head)');
  assert.equal(declared(wrap, 'border-block-end-color'), 'var(--ekd-table-edge-foot)');
  // A line's width is not scaled by the interface, and `unscaleCss` hides a scale: the stylesheet as built is read.
  for (const b of rawTop) {
    if (b.prelude.includes('.ekd-table') || b.prelude.includes('tableWrapper') || b.prelude.includes('.ekd-editor, ')) {
      assert.ok(!/(?:^|[\s;])(?:--ekd-table-edge-px|--ekd-table-forced-px|border-block|background)[^;]*var\(--scale\)/.test(b.body), `${b.prelude} scales the width of a line with the interface`);
    }
  }
  // No rule at all where every cell of this table has an empty data-borders: its own cells only, after the wrapper's rule.
  const bare = ruleFor('.ekd-editor :is(.ekd-table-wrap, .tableWrapper):not(:has(> table > :is(tbody, thead, tfoot) > tr > :is(td, th):not([data-borders=""])))');
  assert.ok(bare, 'a table whose every cell has no borders still has its double rule, or the rule that removes it reaches the cells of a table in a cell');
  assert.equal(declared(bare, 'background'), 'none');
  assert.equal(declared(bare, 'border-block-color'), 'transparent');
  // Under forced colours a transparent border is drawn in the text colour, so the borderless table's head and foot are off by style.
  assert.equal(declared(bare, '--ekd-table-forced-head'), 'none', 'a table with no borders still has its head rule under forced colours');
  assert.equal(declared(bare, '--ekd-table-forced-foot'), 'none', 'a table with no borders still has its foot rule under forced colours');
  const WRAP = '.ekd-editor :is(.ekd-table-wrap, .tableWrapper)';
  const BARE = '.ekd-editor :is(.ekd-table-wrap, .tableWrapper):not(:has(> table > :is(tbody, thead, tfoot) > tr > :is(td, th):not([data-borders=""])))';
  assert.ok(at(BARE) > at(WRAP), 'the rule for a table with no borders is before the wrapper\'s rule, which wins over it');
  // Under forced colours a gradient is not drawn and a transparent border is forced to the text colour: the
  // head and foot are borders, each with a style that is none where it is off. The block comes after the
  // wrapper's own rule, which it overrides, and no rule in a forced-colours block takes a cell's border away.
  const FORCED = '@media (forced-colors: active)';
  const forcedRules = media.filter((m) => m.prelude === FORCED).flatMap((m) => m.inner);
  const forced = ruleFor(WRAP, forcedRules);
  assert.ok(forced, 'the head and the foot of a table have no form under forced colours');
  assert.ok(placeOf(FORCED, WRAP) > at(WRAP), 'the forced-colours rule for the head and the foot is before the wrapper\'s own rule, which wins over it');
  assert.ok(placeOf(FORCED, WRAP) > at(BARE), 'the forced-colours rule for the head and the foot is before the borderless rule');
  for (const rule of forcedRules) {
    // A pseudo-element of a cell is not the cell's own border: the current table's grid and the drag edge draw there.
    if (selectors(rule.prelude).some((s) => !/::(?:before|after)$/.test(s) && /(?:^|[^\w-])(?:td|th)(?![\w-])/.test(s))) {
      assert.ok(!/(?:^|;)\s*border(?:-[a-z-]+)?\s*:/.test(rule.body), `${rule.prelude} takes the borders of a cell away under forced colours, where every cell is edged`);
    }
  }
  assert.equal(declared(forced, 'background'), 'none', 'a gradient is left under forced colours');
  assert.equal(declared(forced, 'border-block-width'), 'calc(var(--ekd-table-forced-px) * 1px)');
  assert.equal(declared(forced, 'border-block-start-style'), 'var(--ekd-table-forced-head)');
  assert.equal(declared(forced, 'border-block-end-style'), 'var(--ekd-table-forced-foot)');

  // The cells. Padding in em, the first row a little deeper at the top, a 1px border on every side that is
  // transparent unless a rule colours it, the rule under a row in --rule and under a head cell in --rule-control, none
  // under the last row (a head cell in it included), and the sides a writer asks for in --rule-control.
  const cell = (markup, id, property) => computed(`<table><tbody>${markup}</tbody></table>`, id, property);
  // jsdom resolves an em against its own 16px, and the table is 0.92 of it: 14.72px, so 0.45em is 6.624px, 0.7em 10.304px, 0.5em 7.36px.
  assert.equal(cell('<tr><td id="c">x</td></tr><tr><td>y</td></tr>', 'c', 'padding'), '6.624px 10.304px 7.36px', 'a cell is not padded 0.45em 0.7em 0.5em');
  assert.equal(cell('<tr><td>x</td></tr><tr><td id="c">y</td></tr>', 'c', 'min-inline-size'), '44.16px', 'a cell is not 3em wide at the least');
  // jsdom cannot resolve a `var()` in the shorthand it follows, so the declaration is read, with its place after `border`.
  const cells = ruleFor('.ekd-editor :where(th, td)');
  assert.equal(declared(cells, 'border-style'), 'var(--ekd-table-cell-style)', 'a cell does not take the line style of its table');
  assert.equal(declared(cells, 'border'), '1px solid transparent', 'a cell does not keep 1px on every side, transparent until a rule colours it');
  assert.ok(cells.body.indexOf('border-style:') > cells.body.indexOf('border:'), 'the line style of a cell is before the border it styles');
  assert.equal(cell('<tr><td id="c">x</td></tr><tr><td>y</td></tr>', 'c', 'border-block-end-color'), 'var(--rule)', 'the rule under a row is not --rule');
  assert.equal(cell('<tr><th>x</th></tr><tr><th id="c">y</th></tr>', 'c', 'border-block-end-color'), 'rgba(0, 0, 0, 0)', 'the last row has a rule under it');
  assert.equal(cell('<tr><th id="c">x</th></tr><tr><td>y</td></tr>', 'c', 'border-block-end-color'), 'var(--rule-control)', 'a head cell has no --rule-control under it');
  assert.equal(cell('<tr><th id="c">x</th></tr>', 'c', 'border-block-end-color'), 'rgba(0, 0, 0, 0)', 'a head cell in the last row has a rule under it');
  assert.equal(cell('<tr><th id="c">x</th></tr><tr><td>y</td></tr>', 'c', 'background'), 'var(--bg-surface-2)', 'a head cell has lost its ground');
  assert.equal(cell('<tr><td id="c">x</td></tr><tr><td>y</td></tr>', 'c', 'text-transform'), 'none', 'a cell sets its text in capitals');
  const sides = { t: 'border-top-color', r: 'border-right-color', b: 'border-bottom-color', l: 'border-left-color' };
  for (const [letter, property] of Object.entries(sides)) {
    const rule = ruleFor(`.ekd-editor :where(td, th)[data-borders*="${letter}"]`);
    assert.equal(declared(rule, property), 'var(--rule-control)', `data-borders="${letter}" does not draw the ${property} in --rule-control`);
    assert.equal(rule.body.split(';').filter((d) => d.trim()).length, 1, `data-borders="${letter}" sets more than its side`);
  }
  const own = ruleFor('.ekd-editor :where(td, th)[data-borders]');
  assert.equal(declared(own, 'border-color'), 'transparent', 'a cell with data-borders does not set all four of its sides, and an empty one keeps the rule under its row');
  for (const letter of Object.keys(sides)) {
    assert.ok(at(`.ekd-editor :where(td, th)[data-borders*="${letter}"]`) > at('.ekd-editor :where(td, th)[data-borders]'), `the side ${letter} is before the rule that clears the cell's sides`);
  }
  assert.ok(at('.ekd-editor :where(td, th)[data-borders]') > at('.ekd-editor :where(tr:last-child > td, tr:last-child > th)'), 'data-borders is before the last row\'s rule, and loses to it');
  assert.ok(at('.ekd-editor :where(tr:last-child > td, tr:last-child > th)') > at('.ekd-editor :where(th)'), 'the last row\'s rule is before the head cell\'s, and a lone head row has a rule under it');
  assert.equal(declared(ruleFor('.ekd-editor :where(tr:first-child > td, tr:first-child > th)'), 'padding-block-start'), '0.65em');
  // The table itself: the text's serif at 0.92 of its size, separate borders, tabular lining figures, no sans.
  const table = ruleFor('.ekd-editor :where(table)');
  assert.equal(declared(table, 'font-size'), '0.92em');
  assert.equal(declared(table, 'line-height'), '1.45');
  assert.equal(declared(table, 'font-variant-numeric'), 'lining-nums tabular-nums');
  assert.equal(declared(table, 'border-collapse'), 'separate', 'a table with collapsed borders lets a neighbour\'s transparent side win the shared edge');
  assert.equal(declared(table, 'font-family'), undefined, 'the cells of a table are set in a face of their own, and not in the text\'s serif');
  assert.ok(ruleFor('.ekd-editor :where(table):has(> colgroup > col:is([style^="width"], [style*=" width"]))'), 'a column with a width given does not set the table in a fixed layout');
  // The wash of a selected cell, and the ink of a head cell on it.
  const selected = ruleFor('.ekd-editor :is(th, td):is([data-cell-selected], .selectedCell)');
  assert.equal(declared(selected, 'background'), 'var(--accent-soft)');
  assert.equal(declared(selected, 'box-shadow'), 'inset 0 0 0 1px var(--accent)');
  assert.equal(declared(ruleFor('.ekd-editor :is(th, td):is([data-cell-selected], .selectedCell) :where(p)'), 'color'), 'var(--fg-1)', 'a head cell\'s label on the selection wash is not in the ink of the text');
  assert.equal(computed('<table><tbody><tr><th class="selectedCell"><p id="p">x</p></th></tr></tbody></table>', 'p', 'color'), 'var(--fg-1)');
  assert.equal(declared(ruleFor('.ekd-editor :is(th, td):is([data-cell-selected], .selectedCell)', forcedRules), 'outline'), '2px solid Highlight', 'a selected cell has no outline under forced colours');
  assert.ok(placeOf(FORCED, '.ekd-editor :is(th, td):is([data-cell-selected], .selectedCell)') > at('.ekd-editor :is(th, td):is([data-cell-selected], .selectedCell)'), 'the forced-colours outline of a selected cell is before the wash it replaces');

  // The head cell is the small label: the paragraph of the cell, not the cell, so that the cell's padding is the
  // table's own em and the head text starts where the text under it does. The one rule is the label's.
  const label = ruleFor('.ekd-label');
  assert.ok(label && selectors(label.prelude).includes('.ekd-editor :where(th) > :where(p)'), 'a head cell is not set in the small label');
  // The label is a head cell's paragraph and nothing else of a table: a body cell's paragraph is not the label.
  assert.deepEqual(selectors(label.prelude), ['.ekd-label', '.ekd-editor :where(th) > :where(p)'], 'the label rule names a selector that is not a head cell\'s paragraph');
  const row = (head, body) => `<tr><th><p id="hp">${head}</p></th></tr><tr><td><p id="bp">${body}</p></td></tr>`;
  assert.equal(cell(row('h', 'b'), 'hp', 'letter-spacing'), 'var(--tr-label)', 'a head cell\'s paragraph is not the label');
  assert.equal(cell(row('h', 'b'), 'bp', 'letter-spacing'), 'normal', 'the paragraph of a body cell is the label');
  assert.equal(cell(row('h', 'b'), 'bp', 'font-size'), '14.72px', 'the paragraph of a body cell is given a size of its own, and does not take the table\'s 0.92 of the text');
  // A head cell's label follows the reader's text size, as the cells under it do; a running head keeps the label's own size.
  assert.equal(cell(row('h', 'b'), 'hp', 'font-size'), 'calc(var(--fs-2xs) * var(--ekd-text-scale, 1))', 'a head cell\'s label does not follow the reader\'s text size');
  assert.equal(computed('<p class="ekd-label" id="r">x</p>', 'r', 'font-size'), 'var(--fs-2xs)', 'a running head follows the text size, and it is not in the text');
  // A head cell that holds no paragraph is semibold and not the browser's bold.
  assert.equal(cell('<tr><th id="c">x</th></tr>', 'c', 'font-weight'), 'var(--fw-semi)', 'a head cell with no paragraph is the browser\'s bold');
  // A cell keeps a word whole and the table scrolls: `break-word` leaves the cell's least width at its longest word,
  // where `anywhere` lowers it to one letter and squeezes the table to the width of its cells' minimum.
  assert.equal(cell('<tr><td id="c">x</td></tr>', 'c', 'overflow-wrap'), 'break-word', 'a cell breaks words in the middle where it should keep them whole and scroll');
  assert.equal(cell('<tr><th id="c">x</th></tr>', 'c', 'overflow-wrap'), 'break-word', 'a head cell breaks words in the middle');
  for (const b of top) {
    if (selectors(b.prelude).some((s) => /(?:^|[^\w-])(?:td|th)(?![\w-])/.test(s) && !/ > :where\(p\)|:where\(p\)/.test(s))) {
      assert.ok(!/overflow-wrap:\s*anywhere|word-break:\s*break-all|line-break:\s*anywhere/.test(b.body), `${b.prelude} lowers a cell's least width to one letter`);
    }
  }
  for (const [property, value] of [['font-family', 'var(--font-sans)'], ['font-size', 'var(--fs-2xs)'], ['font-weight', 'var(--fw-semi)'], ['letter-spacing', 'var(--tr-label)'], ['color', 'var(--fg-3)']]) {
    assert.equal(declared(label, property), value, `the label's ${property} moved`);
  }
  assert.ok(!label.body.includes('text-transform'), 'the small label sets capitals');
  assert.ok(!top.some((b) => /text-transform/.test(b.body) && selectors(b.prelude).some((s) => /\bth\b|\.ekd-label/.test(s))), 'a head cell or a label takes capitals from a rule');

  // The caption of a table and of an image: the text's serif in italic, the quiet ink; the table's below it.
  for (const [cls, gap] of [['ekd-table-caption', 'var(--sp-3)'], ['ekd-image-caption', 'var(--sp-2)']]) {
    const caption = (property) => computed(`<figure class="${cls === 'ekd-table-caption' ? 'ekd-table' : 'ekd-image'}"><figcaption class="${cls}" id="c">x</figcaption></figure>`, 'c', property);
    assert.equal(caption('font-family'), 'var(--font-serif)', `the ${cls} is not in the serif`);
    assert.equal(caption('font-style'), 'italic');
    assert.equal(caption('font-size'), 'var(--fs-md)');
    assert.equal(caption('line-height'), '1.4');
    assert.equal(caption('color'), 'var(--fg-2)');
    assert.equal(caption('margin-block-start'), gap, `the ${cls} is not ${gap} from what it is below`);
  }

  // The gaps. A table, a figure, a callout and a cell take the paragraph gap, 0.7em, between their paragraphs; a table
  // stands 0.8em off its neighbours, the larger of its own margin and its wrapper's, after the flow rule and the
  // reset; a heading is 0.5em above whatever follows it, a heading included, with a level or without.
  assert.equal(computed('<div class="callout"><div class="callout-body"><div><div><p>a</p><p id="x">b</p></div></div></div></div>', 'x', 'margin-block-start'), '11.2px', 'the second paragraph of a callout is not 0.7em under the first');
  assert.equal(computed('<table><tbody><tr><td><p>a</p><p id="x">b</p></td></tr></tbody></table>', 'x', 'margin-block-start'), '10.304px', 'the second paragraph of a cell is not 0.7em of the cell\'s text under the first');
  for (const [first, second] of [['h1', 'h2'], ['h1', 'h3'], ['h2', 'h3']]) {
    assert.equal(computed(`<p>a</p><${first}>a</${first}><${second} id="x">b</${second}>`, 'x', 'margin-block-start'), '8px', `a plain ${second} under a plain ${first} is not 0.5em`);
  }
  assert.equal(computed('<p>a</p><h2 data-level="1">a</h2><h3 data-level="2" id="x">b</h3>', 'x', 'margin-block-start'), '8px', 'a heading with a level under one is not 0.5em');
  const tableGap = ruleFor('.ekd-editor :where(.ekd-table)');
  assert.equal(declared(tableGap, 'margin-block'), '0.8em', 'a table does not stand 0.8em off the blocks round it');
  assert.ok(at('.ekd-editor :where(.ekd-table)') > at('.ekd-editor > * + *'), 'the table\'s margin is before the flow rule, which wins over it');
  assert.ok(at('.ekd-editor :where(.ekd-table)') > at('.ekd-editor :where(p, h1, h2, h3, h4, h5, h6, ul, ol, li, blockquote, hr, figure, pre, table)'), 'the table\'s margin is before the reset of figures, which wins over it');
  for (const s of ['.ekd-editor :where(td, th) > * + *', '.ekd-editor :where(.callout-body) :where(p + p)']) {
    assert.equal(declared(ruleFor(s), 'margin-block-start'), '0.7em', `${s} is not 0.7em`);
  }
  assert.ok(!/margin-block-start:\s*var\(--sp-/.test(top.filter((b) => /callout-body|td, th/.test(b.prelude) && /\* \+ \*|p \+ p/.test(b.prelude)).map((b) => b.body).join('')), 'a gap in a cell or a callout is a token and not the paragraph gap');

  // The image: the picture is square and has no border; the two states with no picture keep their edge (solid
  // and dashed) and are square. The frame is centred since D4b, with the drag of its handle doubled to follow it.
  const image = ruleFor('.ekd-image-img');
  assert.equal(declared(image, 'border'), '0', 'the picture has a border');
  assert.equal(declared(image, 'border-radius'), '0', 'the picture has rounded corners');
  const lost = ruleFor('.ekd-image:is([data-state="uploading"], [data-state="unavailable"]) .ekd-image-frame');
  assert.equal(declared(lost, 'border'), '1px solid var(--rule-control)');
  assert.equal(declared(lost, 'border-radius'), '0');
  assert.equal(declared(ruleFor('.ekd-image[data-state="unavailable"] .ekd-image-frame'), 'border-style'), 'dashed', 'a missing picture\'s edge is not told from an arriving one\'s');
  assert.equal(declared(ruleFor('.ekd-image-frame'), 'margin-inline'), 'auto', 'the frame is not centred');

  // Footnotes. The marker: a small raised figure in the sans, the accent, no underline, a wash under the pointer;
  // the superscript that holds it is set back to the text and the baseline (the marker does the raising once).
  const sup = ruleFor('.ekd-editor :where(sup):has(> .ekd-footnote-ref)');
  assert.equal(declared(sup, 'font-size'), 'inherit', 'the marker is shrunk twice, by its superscript and by itself');
  assert.equal(declared(sup, 'vertical-align'), 'baseline', 'the marker is raised twice');
  const ref = ruleFor('.ekd-footnote-ref');
  for (const [property, value] of [['position', 'relative'], ['inset-block-start', '-0.5em'], ['font-size', '0.7em'], ['font-family', 'var(--font-sans)'], ['font-weight', 'var(--fw-semi)'], ['color', 'var(--accent)'], ['text-decoration', 'none'], ['font-variant-numeric', 'lining-nums tabular-nums'], ['border-radius', 'var(--radius-md)']]) {
    assert.equal(declared(ref, property), value, `the footnote marker's ${property} moved`);
  }
  assert.equal(declared(ruleFor('.ekd-footnote-ref:hover'), 'background'), 'var(--accent-soft)', 'the marker has no wash under the pointer');
  // The marker is computed as it is drawn, so that a rule added later that undoes its size, its face or the
  // superscript's reset is seen whatever it is written as: the marker is 0.7em (jsdom: 11.2px) of the text in the sans,
  // relative, and the sup that holds it is the text's size on the baseline.
  const markerOf = '<p><sup id="s"><a class="ekd-footnote-ref" id="x">1</a></sup></p>';
  assert.equal(computed(markerOf, 'x', 'font-size'), '11.2px', 'the footnote marker is not 0.7em of the text');
  assert.equal(computed(markerOf, 'x', 'font-family'), 'var(--font-sans)', 'the footnote marker is not in the sans');
  assert.equal(computed(markerOf, 'x', 'position'), 'relative', 'the footnote marker is not raised');
  assert.equal(computed(markerOf, 's', 'font-size'), 'calc(var(--fs-writing) * var(--ekd-text-scale, 1))', 'the sup that holds a marker is not the text\'s size, and the marker is shrunk twice');
  assert.equal(computed(markerOf, 's', 'vertical-align'), 'baseline', 'the sup that holds a marker is raised, and the marker is raised twice');
  const MOTION = '@media (prefers-reduced-motion: reduce)';
  for (const selector of ['.ekd-footnote-ref', '.ekd-footnote']) {
    assert.equal(declared(ruleFor(selector, media.filter((m) => m.prelude === MOTION).flatMap((m) => m.inner)), 'transition'), 'none', `${selector} fades under reduced motion`);
    assert.ok(placeOf(MOTION, selector) > at(selector), `the reduced-motion rule for ${selector} is before the rule it overrides`);
  }
  // The list: a dagger on a short rule, drawn and not said; the entries at 17px; old-style numbers.
  const notes = ruleFor('.ekd-footnotes');
  assert.equal(declared(notes, 'margin-block-start'), '2.4em');
  assert.equal(declared(notes, 'padding-block-start'), '1.4em');
  assert.ok(!declared(notes, 'border-block-start'), 'the list of notes has a rule across its top as well as the dagger');
  const dagger = ruleFor('.ekd-footnotes::before');
  assert.equal(declared(dagger, 'content'), '"†"', 'the dagger is not a dagger');
  assert.equal(declared(dagger, 'inline-size'), '40%');
  assert.equal(declared(dagger, 'color'), 'var(--fg-3)');
  assert.equal(declared(dagger, 'print-color-adjust'), 'exact', 'the rules beside the dagger are left out of a print');
  // The two hairlines are the live application's ink for the rule above its notes, --rule-strong, and decorative.
  const hairlines = declared(dagger, 'background') ?? '';
  assert.equal((hairlines.match(/linear-gradient\(var\(--rule-strong\), var\(--rule-strong\)\) (?:left|right) center \/ calc\(50% - 0\.8em\) 1px no-repeat/g) ?? []).length, 2, 'the dagger has not a hairline of 1px in --rule-strong on each side');
  // The empty alternative is a rule of its own that overrides the plain content, so it comes after it.
  const SUPPORTS = '@supports (content: "a" / "")';
  assert.equal(declared(ruleFor('.ekd-footnotes::before', media.filter((m) => m.prelude === SUPPORTS).flatMap((m) => m.inner)), 'content'), '"†" / ""', 'the dagger is read by a screen reader, with no empty alternative');
  assert.ok(placeOf(SUPPORTS, '.ekd-footnotes::before') > at('.ekd-footnotes::before'), 'the dagger\'s empty alternative is before the plain content, which wins over it: the dagger is read');
  assert.equal(declared(ruleFor('.ekd-footnotes > ol'), 'padding-inline-start'), '1.6em');
  assert.equal(declared(ruleFor('.ekd-footnotes > ol > li::marker'), 'font-variant-numeric'), 'oldstyle-nums tabular-nums');
  assert.equal(declared(ruleFor('.ekd-footnotes > ol > li::marker'), 'color'), 'var(--fg-2)');
  const entry = ruleFor('.ekd-footnote');
  assert.equal(declared(entry, 'font-size'), 'var(--fs-md)');
  assert.equal(declared(entry, 'line-height'), '1.5');
  assert.equal(declared(entry, 'padding-inline'), '0.15em');
  assert.equal(declared(ruleFor('.ekd-footnote + .ekd-footnote'), 'margin-block-start'), '0.45em');
  // The wash on the entry a reader has jumped to is the text's: it stops at the entry's padding, nothing reaches past it.
  assert.equal(declared(ruleFor('.ekd-footnote[data-footnote-target]'), 'background-color'), 'var(--accent-soft)', 'the entry a reader has jumped to has lost its wash');
  assert.equal(declared(ruleFor('.ekd-footnote[data-footnote-target]'), 'background-clip'), 'content-box', 'the wash on a note reaches into its padding');
  assert.equal(declared(ruleFor('.ekd-footnote[data-footnote-target]'), 'box-shadow'), undefined, 'the wash on a note reaches past the entry');
  assert.equal(computed('<ol class="ekd-footnotes"><li class="ekd-footnote" data-footnote-target id="n">a</li></ol>', 'n', 'background-clip'), 'content-box');
  assert.equal(declared(ruleFor('.ekd-footnote[data-footnote-target]', forcedRules), 'outline'), '2px solid Highlight', 'the jump is not shown under forced colours');
  assert.ok(placeOf(FORCED, '.ekd-footnote[data-footnote-target]') > at('.ekd-footnote[data-footnote-target]'), 'the forced-colours outline of the jumped-to note is before the wash it replaces');
  assert.equal(declared(ruleFor('.ekd-footnotes', forcedRules), 'border-block-start'), '1px solid CanvasText', 'the list of notes has no rule under forced colours, where a gradient is not drawn');
  assert.equal(declared(ruleFor('.ekd-footnotes::before', forcedRules), 'background'), 'none');
  assert.ok(placeOf(FORCED, '.ekd-footnotes::before') > at('.ekd-footnotes::before'), 'the forced-colours form of the dagger is before its gradient, which wins over it');
  assert.ok(placeOf(FORCED, '.ekd-footnotes') > at('.ekd-footnotes'), 'the forced-colours rule of the notes is before the notes\' own rule');

  // The callout keeps the package's frame and wash (no line at one edge): no rule in this stylesheet draws a
  // coloured stripe on a block of the document, and no colour is the prototype's own.
  assert.ok(!/--v4-/.test(css), 'a colour of the prototype\'s own is in the editor stylesheet');
  assert.ok(!top.some((b) => /\.callout/.test(b.prelude) && /border-inline-start|border-left|inset 0\.?\d*(px|em) 0 /.test(b.body)), 'a callout has a coloured edge');
});

// The states of a table and an image (slice D4b): the crop marks round an image, the frame and its caption centred,
// the faint grid of the table that has the cursor, a row's drag edge and cursor, and an empty caption hidden until its
// table has the cursor. Each promise is held three ways, because each way alone is undone by a rule that the others see:
//
// 1. By the browser's own order: `cssRules` reads a selector's rule as every rule that names it, in file order, a
//    property from the last that sets it, and `at` and `placeOf` say where a rule and an at-rule stand.
// 2. By who sets what: every rule of the aggregate stylesheet that names a state's selector and sets a promised
//    property, in a media query or out of one, in any weight, is listed, and the list is compared to the rules that are
//    meant to set it. A later rule, a heavier selector or a block moved above the rule it overrides is another entry.
// 3. By the cascade in jsdom, on the markup the app writes, inside its wrappers, where jsdom can (it applies no media
//    query, draws no pseudo-element and orders by file and not by weight, so 1 and 2 hold what it cannot).
await it('The editor draws the states of a table and an image, and keeps their promises', async () => {
  const { readFileSync } = await import('node:fs');
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const strip = (c) => c.replace(/\/\*[\s\S]*?\*\//g, '');
  const raw = (file) => strip(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8'));
  const agg = cssRules(raw('components.css'));
  const { css, selectors, everything, rawTop, ruleFor, at, placeOf, declared } = agg;
  const FORCED = '@media (forced-colors: active)';
  const PRINT = '@media print';
  const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const styleOf = (markup, id) => {
    const win = new JSDOM(`<style>${css}</style>${markup}`).window;
    return win.getComputedStyle(win.document.getElementById(id));
  };
  const rules = [];
  const walk = (list, context) => list.forEach((b) => {
    if (b.inner) walk(b.inner, b.prelude);
    else selectors(b.prelude).forEach((selector) => rules.push({ selector, context, body: b.body }));
  });
  walk(everything, '');
  const setters = (family, ...properties) => rules
    .filter((r) => family.test(r.selector) && properties.some((p) => new RegExp(`(^|;)\\s*${escaped(p)}\\s*:`).test(r.body)))
    .map((r) => (r.context ? `${r.selector} @ ${r.context}` : r.selector));
  const only = (family, property, expected, what) => assert.deepEqual(setters(family, property), expected, `${what}: a rule other than the intended ones sets ${property}`);
  const sameBlock = (selector) => assert.ok(rules.filter((r) => r.selector === selector).every((r) => !/!important/.test(r.body)), `${selector} has an !important`);

  // ---- Crop marks ------------------------------------------------------------
  const BASE = '.ekd-editor .ekd-image-frame::before';
  const FOCUS = '.ekd-editor .ekd-image:focus-within .ekd-image-frame::before';
  const UPLOAD = '.ekd-editor .ekd-image[data-state="uploading"] .ekd-image-frame::before';
  const PICKED = '.ekd-editor :is([data-node-selected], .ProseMirror-selectednode):is(.ekd-image, :has(> .ekd-image)) .ekd-image-frame::before';
  const MARKS = /\.ekd-image-frame::before$/;
  const MOTION_OFF = '@media (prefers-reduced-motion: reduce)';
  for (const selector of [BASE, FOCUS, UPLOAD, PICKED]) sameBlock(selector);
  // One rule draws the marks, at rest and out of sight: the box is there so that a fade has something to fade.
  const base = ruleFor(BASE);
  assert.ok(base, 'the crop marks have no rule');
  assert.equal(declared(base, 'content'), '""', 'the crop marks have no box at rest, and cannot fade in');
  assert.equal(declared(base, 'position'), 'absolute');
  assert.equal(declared(base, 'pointer-events'), 'none', 'the crop marks take the pointer from the picture');
  assert.equal(declared(base, 'opacity'), '0', 'the crop marks are drawn at rest');
  const layers = selectors(declared(base, 'background') ?? '');
  assert.equal(layers.length, 8, 'the crop marks are not eight lines, two at each corner');
  for (const corner of ['left top', 'right top', 'left bottom', 'right bottom']) {
    for (const size of ['var(--sp-3) 1px', '1px var(--sp-3)']) {
      assert.ok(layers.includes(`linear-gradient(var(--fg-3), var(--fg-3)) ${corner} / ${size} no-repeat`), `the crop marks have no arm ${size} at ${corner}, 1px in --fg-3`);
    }
  }
  const PICKED_UP = '.ekd-editor :is([data-node-selected], .ProseMirror-selectednode):is(.ekd-image[data-state="uploading"], :has(> .ekd-image[data-state="uploading"])) .ekd-image-frame::before';
  // A fade, at Domico's duration and easing, of the opacity alone, and nothing moves. On the way in each state's rule
  // transitions opacity alone, so the distance changes at once with the box still at opacity 0; on the way out the rest
  // rule holds the distance until the fade has ended: `inset` takes the fade's duration with a step easing, which gives no
  // value between the two, so that the marks do not jump outward at full strength and then fade (`0s` with a delay says the
  // same and is a literal duration, which check:discipline refuses). `inset` is never transitioned over time: the easing
  // is a step, and no other easing is read as the hold.
  const FADE = 'opacity var(--dur-base) var(--ease-soft)';
  const HOLD = 'inset var(--dur-base) step-end';
  assert.equal(declared(base, 'transition'), `${FADE}, ${HOLD}`, 'the crop marks do not fade, or the distance moves with them, or it changes before they have faded: they jump before they go');
  assert.deepEqual(selectors(declared(base, 'transition')), [FADE, HOLD], 'the crop marks transition more than their opacity and the holding of their distance');
  for (const state of [FOCUS, UPLOAD, PICKED, PICKED_UP]) {
    sameBlock(state);
    assert.equal(declared(ruleFor(state), 'transition'), FADE, `the crop marks of ${state} transition more than their opacity, or do not fade in: their distance is held back, or moves`);
  }
  // A reader who asked for no motion gets none, from the rest rule and from every state's rule, which weigh more than it
  // and so would win over a rule on the rest selector alone; the block is after them all.
  const motionOff = (selector) => rules.find((r) => r.context === MOTION_OFF && r.selector === selector);
  for (const selector of [BASE, FOCUS, UPLOAD, PICKED, PICKED_UP]) {
    assert.ok(motionOff(selector) && /(^|;)\s*transition:\s*none\s*;?\s*$/.test(motionOff(selector).body.trim()), `the crop marks of ${selector} fade for a reader who asked for no motion`);
    assert.ok(placeOf(MOTION_OFF, selector) > at(selector), `the reduced-motion rule of ${selector} is before the rule it overrides`);
  }
  for (const state of [FOCUS, UPLOAD, PICKED]) assert.equal(declared(ruleFor(state), 'opacity'), '1', `the crop marks of ${state} are not shown`);
  // Where each state stands: 12px for focus (the box's own), 6px for a selection, 2px from the line that is seen for an upload.
  assert.equal(declared(base, 'inset'), 'calc(var(--sp-3) * -1)', 'the crop marks of focus are not 12px out');
  assert.equal(declared(ruleFor(FOCUS), 'inset'), undefined, 'focus moves the crop marks from their place at rest');
  assert.equal(declared(ruleFor(PICKED), 'inset'), 'calc(var(--sp-3) / -2)', 'the crop marks of a selection are not 6px out');
  assert.equal(declared(ruleFor(UPLOAD), 'inset'), 'calc(var(--sp-1) / -2 - 1px)', 'the crop marks of an upload are not 2px from its border');
  // Equal in weight, so the order is the decision: focus, an upload, then a selection, which wins over both.
  assert.ok(at(BASE) < at(FOCUS) && at(FOCUS) < at(UPLOAD) && at(UPLOAD) < at(PICKED), 'the crop marks of a state are before the state they override: a selection wins over an upload, and an upload over focus');
  // A selected upload stands 6px from the line that is seen: the upload's border is added to the selection's distance.
  assert.equal(declared(ruleFor(PICKED_UP), 'inset'), 'calc(var(--sp-3) / -2 - 1px)', 'the crop marks of a selected upload are not 6px from its border');
  assert.ok(at(PICKED_UP) > at(PICKED), 'the crop marks of a selected upload are before the selection\'s, which wins over them');
  only(MARKS, 'inset', [BASE, UPLOAD, PICKED, PICKED_UP], 'the crop marks\' distance');
  only(MARKS, 'opacity', [BASE, FOCUS, UPLOAD, PICKED], 'the crop marks\' opacity');
  only(MARKS, 'transition', [BASE, FOCUS, UPLOAD, PICKED, PICKED_UP, ...[BASE, FOCUS, UPLOAD, PICKED, PICKED_UP].map((s) => `${s} @ ${MOTION_OFF}`)], 'the crop marks\' transition');
  only(MARKS, 'transition-delay', [], 'the crop marks\' delay');
  only(MARKS, 'transition-duration', [], 'the crop marks\' duration');
  only(MARKS, 'transition-property', [], 'the crop marks\' transitioned property');
  for (const property of ['content', 'position', 'background', 'pointer-events']) only(MARKS, property, [BASE], `the crop marks' ${property}`);
  // They do not move or replace the outline of a selection or the ring of the handle (which has focus when they show).
  for (const property of ['animation', 'animation-name', 'outline', 'outline-color', 'outline-width', 'box-shadow', 'filter', 'transform', 'translate', 'z-index', 'visibility', 'display']) {
    only(MARKS, property, property === 'display' ? [`.ekd-image-frame::before @ ${PRINT}`] : [], `the crop marks' ${property}`);
  }
  assert.ok(!/@keyframes/.test(css.slice(css.indexOf('.ekd-image {'), css.indexOf('.ekd-editor .callout-body'))), 'the image block moves: a keyframe in its rules');
  // A line is 1px on every screen, and the build does not scale a length of 3px or less: read as it is built.
  const built = rawTop.find((b) => selectors(b.prelude).includes(BASE));
  assert.ok(built && !/1px\s*\*\s*var\(--scale\)/.test(built.body) && !/calc\([^)]*1px[^)]*\)/.test(built.body.replace(/linear-gradient[^;]*/g, '')), 'a line of the crop marks scales with the interface');
  assert.ok(/(?:var\(--sp-3\) 1px|1px var\(--sp-3\))/.test(built.body), 'the arms of the crop marks are not written in the token');
  assert.equal(declared(ruleFor('.ekd-editor :is([data-node-selected], .ProseMirror-selectednode)'), 'outline'), '2px solid var(--accent)', 'a selected block has lost its accent outline to the crop marks');
  assert.equal(declared(ruleFor(`.ekd-image-resize:focus-visible`), 'outline'), '2px solid var(--accent)', 'the handle has lost its focus ring to the crop marks');
  const printed = rules.filter((r) => r.context === PRINT && MARKS.test(r.selector));
  assert.deepEqual(printed.map((r) => [r.selector, /display:\s*none/.test(r.body)]), [['.ekd-image-frame::before', true]], 'the crop marks are printed');
  // The marks are the prototype's muted ink, which is --fg-3 here: 4.5:1 against the sheet at the least, and 3:1 is owed.
  const pairs = JSON.parse(spawnSync(process.execPath, ['scripts/check-contrast.mjs', '--pairs'], { cwd: root, encoding: 'utf8' }).stdout);
  const threshold = (fg, bg) => pairs.find(([a, b]) => a === fg && b === bg)?.[2];
  for (const [fg, bg, owed, what] of [
    ['fg-3', 'bg-surface', 3, 'the crop marks on the sheet'],
    ['fg-3', 'bg-canvas', 3, 'the crop marks on the desk'],
    ['accent', 'bg-surface', 3, 'the drag edge of a row on the sheet'],
    ['accent', 'bg-surface-2', 3, 'the drag edge under a head cell'],
    ['accent', 'accent-soft', 3, 'the drag edge under a selected cell'],
  ]) assert.ok(threshold(fg, bg) >= owed, `check:contrast does not hold ${what}: --${fg} on --${bg} at ${owed}:1`);
  // Which frames the marks answer to, on markup as the app writes it (a React node view puts the selection on the
  // element round the figure): the selected image, on the figure or on that element, and no other selected node.
  const frameMatches = (markup, selector) => {
    const win = new JSDOM(markup).window;
    return win.document.getElementById('fr').matches(selector.replace(/::before$/, ''));
  };
  const frame = '<div id="fr" class="ekd-image-frame"></div>';
  for (const [what, markup] of [
    ['the node view\'s element selected', `<div class="ekd-editor"><div class="react-renderer ProseMirror-selectednode"><figure class="ekd-image">${frame}</figure></div></div>`],
    ['the node view\'s element selected, by the package\'s attribute', `<div class="ekd-editor"><div class="react-renderer" data-node-selected=""><figure class="ekd-image">${frame}</figure></div></div>`],
    ['the figure selected', `<div class="ekd-editor"><figure class="ekd-image ProseMirror-selectednode">${frame}</figure></div>`],
  ]) assert.ok(frameMatches(markup, PICKED), `a selected image has no crop marks: ${what}`);
  for (const [what, markup] of [
    ['a selected callout round the image', `<div class="ekd-editor"><aside class="callout ProseMirror-selectednode"><div class="react-renderer"><figure class="ekd-image">${frame}</figure></div></aside></div>`],
    ['a selected list item round the image', `<div class="ekd-editor"><li data-node-selected=""><div class="react-renderer"><figure class="ekd-image">${frame}</figure></div></li></div>`],
    ['a selected table round the image', `<div class="ekd-editor"><figure class="ekd-table ProseMirror-selectednode"><div><div class="react-renderer"><figure class="ekd-image">${frame}</figure></div></div></figure></div>`],
    ['nothing selected', `<div class="ekd-editor"><div class="react-renderer"><figure class="ekd-image">${frame}</figure></div></div>`],
  ]) assert.ok(!frameMatches(markup, PICKED), `an image has the crop marks of a selection because of ${what}`);
  // The selected upload's distance is read on the uploading image alone, selected on the figure or on its holder.
  for (const [what, markup, expected] of [
    ['a selected upload, on its holder', `<div class="ekd-editor"><div class="react-renderer ProseMirror-selectednode"><figure class="ekd-image" data-state="uploading">${frame}</figure></div></div>`, true],
    ['a selected upload, on the figure', `<div class="ekd-editor"><figure class="ekd-image ProseMirror-selectednode" data-state="uploading">${frame}</figure></div>`, true],
    ['a selected image that is not uploading', `<div class="ekd-editor"><div class="react-renderer ProseMirror-selectednode"><figure class="ekd-image" data-state="ready">${frame}</figure></div></div>`, false],
    ['an upload in a selected callout', `<div class="ekd-editor"><aside class="callout ProseMirror-selectednode"><div class="react-renderer"><figure class="ekd-image" data-state="uploading">${frame}</figure></div></aside></div>`, false],
  ]) assert.equal(frameMatches(markup, PICKED_UP), expected, `the distance of a selected upload is ${expected ? 'not read' : 'read'} for ${what}`);
  // Focus marks answer inside the editor and nowhere else: a focused link in the caption of an image in a reading view
  // draws none. (jsdom's selector engine cannot match `:focus-within` against a focused element, so the selectors are read.)
  assert.deepEqual(rules.filter((r) => /\.ekd-image(?:\[[^\]]*\])?:focus-within|:focus-within \.ekd-image/.test(r.selector) && !r.selector.startsWith('.ekd-editor ')).map((r) => r.selector), [], 'the crop marks of focus answer outside the editor');
  assert.ok(FOCUS.startsWith('.ekd-editor ') && ruleFor(FOCUS), 'the crop marks of focus are not scoped to the editor');

  // ---- The frame and its caption, centred ------------------------------------
  only(/\.ekd-image-frame$/, 'margin-inline', ['.ekd-image-frame'], 'the frame\'s centring');
  for (const property of ['margin', 'margin-left', 'margin-right', 'margin-inline-start', 'margin-inline-end', 'float']) only(/\.ekd-image-frame$/, property, [], `the frame's ${property}`);
  const image = '<div class="ekd-editor"><div id="w" class="react-renderer ProseMirror-selectednode"><figure class="ekd-image"><div id="fr" class="ekd-image-frame"></div><figcaption id="ic" class="ekd-image-caption">x</figcaption></figure></div>';
  assert.equal(styleOf(`${image}</div>`, 'fr').getPropertyValue('margin-inline'), 'auto', 'the frame of an image is not centred in its column');
  assert.equal(styleOf(`${image}</div>`, 'ic').getPropertyValue('text-align'), 'center', 'the caption of an image is not centred');
  assert.equal(styleOf(`${image}</div>`, 'w').getPropertyValue('outline'), '2px solid var(--accent)', 'a selected image has no accent outline beside its crop marks');
  assert.equal(styleOf('<div class="ekd-editor"><figure class="ekd-table"><figcaption id="tc" class="ekd-table-caption">x</figcaption></figure></div>', 'tc').getPropertyValue('text-align'), 'start', 'the caption of a table is centred');
  only(/\.ekd-(?:table|image)-caption$/, 'text-align', ['.ekd-table-caption', '.ekd-image-caption', '.ekd-image-caption'], 'the captions\' alignment');
  assert.ok(at('.ekd-image-caption') > at('.ekd-table-caption'), 'the centring of the image\'s caption is before the shared rule, which wins over it');

  // ---- The faint grid of the table that has the cursor -----------------------
  // The attribute is read on the figure and on the element that holds it: a decoration on a node that a React node view
  // draws lands on the element round the view, and not on the figure in it.
  const CURRENT = '.ekd-editor :is(.ekd-table[data-table-current], [data-table-current] > .ekd-table)';
  const SHOW = '.ekd-editor :is(.ekd-table[data-table-current], [data-table-current] > .ekd-table, .ekd-table:focus-within) .ekd-table-caption[data-caption-empty]';
  const NOT_SELECTED = ':not(:where([data-cell-selected], .selectedCell))::before';
  const GRID = `${CURRENT} :where(td, th)${NOT_SELECTED}`;
  const GRID_ROW = `${CURRENT} :where(tr:first-child > td, tr:first-child > th)${NOT_SELECTED}`;
  const GRID_COL = `${CURRENT} :where(tr > td:first-child, tr > th:first-child)${NOT_SELECTED}`;
  const HOLDS = /data-table-current/;
  // The option that keeps an empty caption's room (`data-caption-room`, on the editor) has the same two rules, one level in.
  const ROOM = '.ekd-editor[data-caption-room] .ekd-table-caption[data-caption-empty]';
  const ROOM_SHOW = SHOW.replace('.ekd-editor ', '.ekd-editor[data-caption-room] ');
  // The empty caption's rule (below) is the one other reader of it, and reads it on the figure too.
  assert.ok(rules.filter((r) => HOLDS.test(r.selector)).every((r) => r.selector.startsWith(`${CURRENT} `) || r.selector === SHOW || r.selector === ROOM_SHOW), 'a rule reads data-table-current anywhere but on the figure of a table and on the element that holds it');
  // Both forms of the markup draw the grid: the cells match when the attribute is on the figure, and when it is on its holder.
  for (const [what, markup] of [
    ['on the figure', '<div class="ekd-editor"><figure class="ekd-table" data-table-current=""><table><tbody><tr><td id="c">a</td></tr></tbody></table></figure></div>'],
    ['on the element that holds the figure', '<div class="ekd-editor"><div class="react-renderer" data-table-current=""><figure class="ekd-table"><table><tbody><tr><td id="c">a</td></tr></tbody></table></figure></div></div>'],
  ]) {
    const win = new JSDOM(markup).window;
    assert.ok(win.document.getElementById('c').matches(`${CURRENT} :where(td, th)${NOT_SELECTED}`.replace(/::before$/, '')), `the table that has the cursor draws no grid when the attribute is ${what}`);
  }
  assert.ok(!new JSDOM('<div class="ekd-editor"><figure class="ekd-table"><table><tbody><tr><td id="c">a</td></tr></tbody></table></figure></div>').window.document.getElementById('c').matches(`${CURRENT} :where(td, th)`), 'a table with no cursor draws a grid');
  for (const selector of [GRID, GRID_ROW, GRID_COL]) sameBlock(selector);
  const grid = ruleFor(GRID);
  assert.ok(grid, 'the current table has no grid');
  assert.equal(declared(grid, 'content'), '""');
  assert.equal(declared(grid, 'position'), 'absolute');
  assert.equal(declared(grid, 'inset'), '0', 'the grid is not the box of the cell');
  assert.equal(declared(grid, 'pointer-events'), 'none', 'the grid takes the pointer from the cell\'s text');
  assert.equal(declared(grid, 'border'), '0 solid var(--rule)', 'the grid has not the hairline for a browser that cannot mix');
  assert.equal(declared(grid, 'border-color'), 'color-mix(in oklch, var(--rule-control) 35%, transparent)', 'the grid is not the prototype\'s line');
  assert.equal(declared(grid, 'border-inline-end-width'), '1px', 'the grid has not a line of 1px at the end of a cell');
  assert.equal(declared(grid, 'border-block-end-width'), '1px', 'the grid has not a line of 1px at the foot of a cell');
  assert.ok(declared(grid, 'border-color') && rules.find((r) => r.selector === GRID).body.indexOf('border:') < rules.find((r) => r.selector === GRID).body.indexOf('border-color:'), 'the grid\'s mixed line is before its hairline, which would win over it');
  assert.equal(declared(ruleFor(GRID_ROW), 'border-block-start-width'), '1px', 'the first row of the grid has no line above it');
  assert.equal(declared(ruleFor(GRID_COL), 'border-inline-start-width'), '1px', 'the first column of the grid has no line at its start');
  assert.ok(at(GRID_ROW) > at(GRID) && at(GRID_COL) > at(GRID), 'the lines of the first row or column are before the cell\'s, which win over them');
  // Only the cells' pseudo-element draws, and only on logical sides, so a selected cell keeps its frame and a table that
  // reads from the right has its grid on the right sides.
  for (const property of ['box-shadow', 'outline', 'background', 'transition', 'animation', 'z-index', 'position', 'inset']) only(HOLDS, property, property === 'position' || property === 'inset' ? [GRID] : [], `the current table's ${property}`);
  // Only the box of the cells' pseudo-element is drawn, and only by the rule for the cell: a rule in forced colours that
  // gave the pseudo-element a box of its own would draw a dotted box in the cell that is selected.
  only(HOLDS, 'content', [GRID], 'the grid\'s box');
  assert.deepEqual(setters(HOLDS, 'border-left-width', 'border-right-width', 'border-top-width', 'border-bottom-width', 'border-left', 'border-right', 'border-top', 'border-bottom'), [], 'the grid has a physical side');
  only(HOLDS, 'border-inline-end-width', [GRID], 'the grid\'s end line');
  only(HOLDS, 'border-block-start-width', [GRID_ROW], 'the grid\'s head line');
  only(HOLDS, 'border-inline-start-width', [GRID_COL], 'the grid\'s start line');
  const gridRaw = rawTop.find((b) => selectors(b.prelude).includes(GRID));
  assert.ok(gridRaw && !/\*\s*var\(--scale\)/.test(gridRaw.body), 'a line of the grid scales with the interface');
  // Under forced colours the ink is the system's, dotted, after the rule it overrides; in a print there is no grid.
  const forcedGrid = rules.find((r) => r.context === FORCED && r.selector === `${CURRENT} :where(td, th)::before`);
  assert.ok(forcedGrid && /border-style:\s*dotted/.test(forcedGrid.body) && /border-color:\s*GrayText/.test(forcedGrid.body), 'the grid is not dotted in the system\'s ink under forced colours');
  assert.ok(placeOf(FORCED, `${CURRENT} :where(td, th)::before`) > at(GRID_COL), 'the forced-colours grid is before the rules it overrides');
  assert.ok(rules.some((r) => r.context === PRINT && r.selector === `${CURRENT} :where(td, th)::before` && /display:\s*none/.test(r.body)), 'the grid is printed');

  // ---- A row's drag edge and cursor ------------------------------------------
  const EDGE = '.ekd-editor :where(tr)[data-row-resize] > :where(td, th)::after';
  const ROWCELL = '.ekd-editor :where(tr)[data-row-resize] > :where(td, th)';
  const ROOT = '.ekd-editor[data-row-resizing]';
  const ROW = /data-row-resiz/;
  sameBlock(EDGE);
  const edge = ruleFor(EDGE);
  assert.ok(edge, 'a row has no drag edge');
  assert.equal(declared(edge, 'content'), '""');
  assert.equal(declared(edge, 'position'), 'absolute');
  assert.equal(declared(edge, 'inset-inline'), '0');
  assert.equal(declared(edge, 'inset-block-end'), '0', 'the drag edge is not along the foot of the cell');
  assert.equal(declared(edge, 'block-size'), '2px', 'the drag edge is not 2px');
  assert.equal(declared(edge, 'background'), 'var(--accent)', 'the drag edge is not the accent');
  assert.equal(declared(edge, 'pointer-events'), 'none', 'the drag edge takes the pointer from the row\'s cells');
  const edgeRaw = rawTop.find((b) => selectors(b.prelude).includes(EDGE));
  assert.ok(edgeRaw && /block-size:\s*2px;/.test(edgeRaw.body) && !/\*\s*var\(--scale\)/.test(edgeRaw.body), 'the drag edge scales with the interface');
  for (const property of ['box-shadow', 'border', 'border-block-end', 'border-block-end-color', 'outline', 'transition', 'animation', 'height', 'block-size', 'z-index', 'content']) {
    only(ROW, property, property === 'block-size' || property === 'content' ? [EDGE] : [], `the drag edge's ${property}`);
  }
  only(ROW, 'background', [EDGE, `${EDGE} @ ${FORCED}`], 'the drag edge\'s ink');
  assert.equal(declared(ruleFor(ROWCELL), 'cursor'), 'row-resize', 'a row whose border is under the pointer has not the resize cursor');
  assert.equal(declared(ruleFor(ROOT), 'cursor'), 'row-resize', 'the editor in a row\'s drag has not the resize cursor');
  only(/data-row-resiz/, 'cursor', [ROWCELL, ROOT], 'the row\'s cursor');
  // The root answers an attribute of the package's own, the twin of `data-column-resizing`, and not a bare class.
  assert.deepEqual(rules.filter((r) => /row-resize-cursor/.test(r.selector)).map((r) => r.selector), [], 'the editor answers a bare class for the row\'s cursor');
  assert.equal(styleOf('<div id="r" class="ekd-editor" data-row-resizing=""></div>', 'r').getPropertyValue('cursor'), 'row-resize', 'the editor in a row\'s drag has not the resize cursor');
  assert.equal(styleOf('<div id="r" class="ekd-editor"></div>', 'r').getPropertyValue('cursor'), 'auto', 'the editor has the resize cursor when no row is dragged');
  assert.equal(declared(ruleFor(`${EDGE}`, rules.filter((r) => r.context === FORCED).map((r) => ({ prelude: r.selector, body: r.body }))), 'background'), 'Highlight', 'the drag edge has not the system\'s ink under forced colours');
  assert.ok(placeOf(FORCED, EDGE) > at(EDGE), 'the forced-colours drag edge is before the rule it overrides');
  assert.ok(rules.some((r) => r.context === PRINT && r.selector === EDGE && /display:\s*none/.test(r.body)), 'the drag edge is printed');
  const row = (extra = '') => `<div class="ekd-editor${extra}"><table><tbody><tr id="r" data-row-resize=""><td id="c">a</td></tr></tbody></table></div>`;
  assert.equal(styleOf(row(), 'c').getPropertyValue('cursor'), 'row-resize', 'a cell of the row under the pointer has not the resize cursor');
  assert.equal(styleOf('<div class="ekd-editor"><table><tbody><tr><td id="c">a</td></tr></tbody></table></div>', 'c').getPropertyValue('cursor'), 'auto', 'a row that is not under the pointer has the resize cursor');

  // ---- An empty caption, hidden until its table has the cursor ---------------
  const HIDE = '.ekd-table-caption[data-caption-empty]';
  sameBlock(HIDE); sameBlock(SHOW);
  assert.equal(declared(ruleFor(HIDE), 'display'), 'none', 'an empty caption is drawn');
  assert.equal(declared(ruleFor(SHOW), 'display'), 'block', 'an empty caption is not drawn where its table has the cursor');
  assert.ok(at(SHOW) > at(HIDE), 'the rule that shows an empty caption is before the one that hides it');
  // Every rule that sets the display of anything that carries the attribute or is a table's caption: the two, and the
  // print rule that takes the prompt out of a print, after the rule it overrides and at its weight.
  // And the option's three: the line kept while the table has no cursor, and the two print rules that take it back.
  only(
    /data-caption-empty|\.ekd-table-caption(?![\w-])|\.ekd-image-caption/,
    'display',
    [HIDE, SHOW, `${SHOW} @ ${PRINT}`, ROOM, `${ROOM} @ ${PRINT}`, `${ROOM_SHOW} @ ${PRINT}`],
    'a caption\'s display',
  );
  const printedCaption = rules.find((r) => r.context === PRINT && r.selector === SHOW);
  assert.ok(printedCaption && /display:\s*none/.test(printedCaption.body), 'the empty caption of a table that has the cursor is printed, prompt and all');
  assert.ok(placeOf(PRINT, SHOW) > at(SHOW), 'the print rule for the empty caption is before the rule that shows it, which wins over it');
  for (const property of ['visibility', 'opacity', 'block-size', 'height', 'max-block-size', 'max-height', 'overflow', 'clip', 'clip-path', 'position', 'transition', 'animation']) {
    // Only the option takes `visibility`, to keep the line's room without drawing it: hidden, and visible where the cursor is.
    only(/data-caption-empty/, property, property === 'visibility' ? [ROOM, ROOM_SHOW] : [], `an empty caption's ${property}`);
  }
  // Keyed on the attribute of its own: not on the figure's name, not on :empty.
  assert.deepEqual(rules.filter((r) => /\.ekd-table-caption/.test(r.selector) && /aria-label|:empty|:placeholder-shown|:blank/.test(r.selector)).map((r) => r.selector), [], 'a caption is hidden by its name or by :empty');
  const caption = (figure, attrs, text = '', nested = false) => {
    const inner = `<figcaption id="cap" class="ekd-table-caption"${attrs}>${text}</figcaption>`;
    return `<div class="ekd-editor"><figure class="ekd-table"${figure}>${nested ? `<figure class="ekd-table">${inner}</figure>` : inner}<button id="b">b</button></figure></div>`;
  };
  const display = (markup) => styleOf(markup, 'cap').getPropertyValue('display');
  assert.equal(display(caption('', ' data-caption-empty=""')), 'none', 'an empty caption of a table with no cursor is drawn');
  assert.equal(display(caption(' aria-label="A table"', ' data-caption-empty=""')), 'none', 'an empty caption is shown because its figure has a name');
  assert.equal(display(caption(' data-table-current=""', ' data-caption-empty=""')), 'block', 'an empty caption of the table that has the cursor is not drawn');
  assert.notEqual(display(caption('', '', 'Table 1. Rates')), 'none', 'a caption that has text is hidden');
  assert.notEqual(display(caption(' aria-label="Table 1. Rates"', '', 'Table 1. Rates')), 'none', 'a caption that has text is hidden when its figure has a name');
  assert.notEqual(display(caption('', ' data-placeholder="Caption"', '')), 'none', 'a caption is hidden for being empty, with no attribute to say so');
  assert.equal(display(caption(' data-table-current=""', ' data-caption-empty=""', '', true)), 'block', 'an empty caption in a table in a cell is not drawn while the table round it has the cursor');
  // The attribute on the element that holds the figure, where a decoration on a React node view lands.
  const held = (attrs, text = '') => `<div class="ekd-editor"><div class="react-renderer" data-table-current=""><figure class="ekd-table"><figcaption id="cap" class="ekd-table-caption"${attrs}>${text}</figcaption></figure></div></div>`;
  assert.equal(display(held(' data-caption-empty=""')), 'block', 'an empty caption is not drawn where the attribute is on the element that holds the figure');
  assert.notEqual(display(held('', 'Table 1. Rates')), 'none', 'a caption that has text is hidden where the attribute is on the element that holds the figure');
  assert.equal(display('<div class="ekd-editor"><div class="react-renderer"><figure class="ekd-table"><figcaption id="cap" class="ekd-table-caption" data-caption-empty=""></figcaption></figure></div></div>'), 'none', 'an empty caption is drawn in a table with no cursor, in the node view\'s own element');
  {
    const win = new JSDOM(`<style>${css}</style>${caption('', ' data-caption-empty=""')}`).window;
    win.document.getElementById('b').focus();
    assert.equal(win.getComputedStyle(win.document.getElementById('cap')).getPropertyValue('display'), 'block', 'an empty caption cannot be reached while something in its figure has focus');
  }
  // The option: with `data-caption-room` on the editor, the empty caption of a table with no cursor keeps its line and
  // does not draw it; where the cursor is it is drawn; a caption with text is as it was; and without the attribute
  // nothing changes. jsdom does not run the print rules, which are held above.
  {
    const room = (editor, figure, attrs, text = '') =>
      `<div class="ekd-editor"${editor}><figure class="ekd-table"${figure}><figcaption id="cap" class="ekd-table-caption"${attrs}>${text}</figcaption></figure></div>`;
    const look = (markup) => ['display', 'visibility'].map((p) => styleOf(markup, 'cap').getPropertyValue(p)).join(' ');
    assert.equal(look(room(' data-caption-room=""', '', ' data-caption-empty=""')), 'block hidden', 'an empty caption keeps no room, or is drawn, with the option on');
    assert.equal(look(room(' data-caption-room=""', ' data-table-current=""', ' data-caption-empty=""')), 'block visible', 'an empty caption is not drawn where its table has the cursor, with the option on');
    assert.equal(look(room('', ' data-table-current=""', ' data-caption-empty=""')), 'block visible', 'the option is read from the editor, and its absence changes where the cursor is');
    assert.equal(look(room('', '', ' data-caption-empty=""')), 'none visible', 'an empty caption keeps its room without the option');
    assert.notEqual(look(room(' data-caption-room=""', '', '', 'Table 1. Rates')).split(' ')[1], 'hidden', 'the option hides a caption that has text');
    assert.equal(look(room(' data-caption-room=""', '', '', 'Table 1. Rates')), 'block visible');
  }

  // ---- No colour of the prototype's own, no literal ink, and the words are the README's ----
  const states = rules.filter((r) => /data-table-current|data-row-resize|data-caption-empty|\.ekd-image-frame::before/.test(r.selector));
  assert.ok(states.length >= 12, 'the rules of the states are not found');
  for (const r of states) {
    assert.ok(!/--v4-|#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\((?!\))/i.test(r.body.replace(/color-mix\(in oklch,[^;]*/g, '')), `${r.selector} writes a colour of its own`);
    assert.ok(!/text-transform|font-variant-caps/.test(r.body), `${r.selector} sets the case`);
  }
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  for (const name of ['data-table-current', 'data-row-resize', 'data-row-resizing', 'data-caption-empty']) assert.ok(readme.includes(name), `the README does not say ${name}`);
  assert.ok(!/row-resize-cursor/.test(readme), 'the README names a bare class for the row\'s cursor');

  // ---- A selected cell in forced colours -------------------------------------
  // Its wash and its frame are not drawn there, and the grid of the table that has the cursor is dotted on every other
  // cell: its outline is the sign that it is selected. The rule is the editor's own since its first release (in the
  // forced-colours block that holds the footnotes' rules, which is where it is read from), and measured in Chromium
  // under forced colours, light and dark, as 2px solid at an offset of -2px; D4b holds it, and adds none.
  const SELECTED = '.ekd-editor :is(th, td):is([data-cell-selected], .selectedCell)';
  const selectedForced = rules.find((r) => r.context === FORCED && r.selector === SELECTED);
  assert.ok(selectedForced && /(^|;)\s*outline:\s*2px solid Highlight\s*;/.test(selectedForced.body) && /outline-offset:\s*-2px/.test(selectedForced.body), 'a selected cell has no outline in the system\'s selection ink under forced colours');
  assert.ok(placeOf(FORCED, SELECTED) > at(SELECTED), 'the forced-colours outline of a selected cell is before the rule for the cell');
});

// The two consumer guards that came out of D4's reviews: `check:discipline` refuses an application's stylesheet that sets
// an `--ekd-table-*` property or declares on a class the package draws, and `check:styles` refuses `font-variant-caps`
// (and the `font-variant` shorthand) as it refuses `text-transform`. Each is run on a repository of its own, made here.
await it('check:discipline refuses an application that overrides a class the package draws, and check:styles one that sets the case by font-variant-caps', async () => {
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const app = mkdtempSync(join(tmpdir(), 'domico-consumer-'));
  try {
    // The installed package, as far as the guards read it: its exports and the classes its stylesheets draw.
    const pkg = join(app, 'node_modules/@ekdotico/domico');
    mkdirSync(join(pkg, 'dist/src/components'), { recursive: true });
    mkdirSync(join(pkg, 'dist/styles'), { recursive: true });
    writeFileSync(join(pkg, 'dist/src/components/index.d.ts'), 'export { Button } from "./Button";\n');
    writeFileSync(join(pkg, 'dist/styles/components.css'), '.ekd-editor td { color: var(--fg-1); }\n.ekd-table-caption { color: var(--fg-2); }\n.ekd-button { color: var(--fg-1); }\n');
    mkdirSync(join(app, 'app'), { recursive: true });
    const run = (script, ...extra) => spawnSync(process.execPath, [join(root, 'scripts', script), app, ...extra], { encoding: 'utf8' });
    const sheet = (name, css) => writeFileSync(join(app, 'app', name), css);

    // check:discipline
    sheet('clean.module.css', '.page { margin: var(--sp-4); }\n.page :not(.ekd-button) { color: var(--fg-1); }\n.x:not(:has(.ekd-button)) { color: var(--fg-1); }\n.y:not(:is(.a, :has(.ekd-button, .b)), .c) { color: var(--fg-1); }\n.z:not(:not(.a)) { color: var(--fg-1); }\n.row:has(.ekd-button) { color: var(--fg-1); }\n.row:has(> .ekd-button, [class~="ekd-button"]) .cell { color: var(--fg-1); }\n.ekd-flash { animation: none; }\n.page { --ekd-sheet-margin: 240px; --ekd-image-width: 50%; }\n.row:has([data-label=")"] .ekd-button) { color: var(--fg-1); }\n.x .ekd\\2d button { color: var(--fg-1); }\n.x [class~="EKD-BUTTON"] { color: var(--fg-1); }\n');
    let result = run('check-discipline.mjs');
    assert.equal(result.status, 0, `an application that overrides nothing fails: ${result.stdout}`);
    assert.match(result.stdout, /ok\s+overrides/);

    for (const [css, what] of [
      ['.table { --ekd-table-head: transparent; }\n', 'sets --ekd-table-head'],
      ['.table { --ekd-table-cell-style: dashed; }\n', 'sets --ekd-table-cell-style'],
      [':global(.ekd-editor) td { padding: 0; }\n', 'declares on .ekd-editor'],
      ['.page :global(.ekd-table-caption) { margin: 0; }\n', 'declares on .ekd-table-caption'],
      ['@media (min-width: 1px) { .waitlist .ekd-button { margin: 0; } }\n', 'declares on .ekd-button inside a media query'],
      ['.a, .ekd-button { margin: 0; }\n', 'declares on .ekd-button last in a list'],
      ['.ekd-button, .a { margin: 0; }\n', 'declares on .ekd-button first in a list'],
      ['.x:not(:has(.a)) .ekd-button { margin: 0; }\n', 'declares on .ekd-button after a :not() with parentheses in it'],
      ['.x:not(.a) .y:not(:has(.b)) .ekd-button { margin: 0; }\n', 'declares on .ekd-button after two :not()'],
      ['.x:not(:not(.ekd-button)) { margin: 0; }\n', 'selects .ekd-button by a :not() inside a :not()'],
      ['.page :not(:not(.ekd-button)) { margin: 0; }\n', 'selects .ekd-button by a double negation after a descendant combinator'],
      ['.x:not(.a, :not(.ekd-button)) { margin: 0; }\n', 'selects .ekd-button by a :not() inside a :not() with another argument'],
      ['.x [class~="ekd-button"] { margin: 0; }\n', 'selects .ekd-button by [class~=]'],
      ['.x [class=\'ekd-button\'] { margin: 0; }\n', 'selects .ekd-button by [class=]'],
      ['.x [class^="ekd-but"] { margin: 0; }\n', 'selects .ekd-button by the beginning of its name'],
      ['.x [class*="-butt"] { margin: 0; }\n', 'selects .ekd-button by a part of its name'],
      ['.x [class$="-button"] { margin: 0; }\n', 'selects .ekd-button by the end of its name'],
      ['.x .ekd\\-button { margin: 0; }\n', 'selects .ekd-button with an escaped hyphen'],
      ['.x .ekd\\2d button { margin: 0; }\n', 'selects .ekd-button with a hexadecimal escape'],
      ['.x:has(.a) .ekd-button { margin: 0; }\n', 'declares on .ekd-button after a :has()'],
      ['.x:has(.ekd-button):not(.a) .ekd-table-caption { margin: 0; }\n', 'declares on a class the package draws after a :has() that names another'],
      ['.row[data-label=":has("] .ekd-button { margin: 0; }\n', 'declares on .ekd-button after a quoted value that reads like :has('],
      ['.row[data-label=":not("] .ekd-button { margin: 0; }\n', 'declares on .ekd-button after a quoted value that reads like :not('],
      ['.row:has([data-label="("]) .ekd-button { margin: 0; }\n', 'declares on .ekd-button after a :has() with a quoted parenthesis in it'],
      ['.x [class~="EKD-BUTTON" i] { margin: 0; }\n', 'selects .ekd-button by a value in another case, with the flag that allows it'],
    ]) {
      sheet('breach.module.css', css);
      result = run('check-discipline.mjs');
      assert.equal(result.status, 1, `check:discipline passes an application that ${what}: ${result.stdout}`);
      assert.match(result.stdout, /FAIL\s+overrides\s+1 /, `check:discipline names no override for an application that ${what}`);
    }
    rmSync(join(app, 'app', 'breach.module.css'));
    // Where the package's stylesheet cannot be read, every `.ekd-` class counts.
    rmSync(join(pkg, 'dist/styles'), { recursive: true });
    sheet('own.module.css', '.ekd-flash { animation: none; }\n');
    result = run('check-discipline.mjs');
    assert.equal(result.status, 1, 'a stylesheet that cannot be read is read as the package drawing every .ekd- class');
    rmSync(join(app, 'app', 'own.module.css'));
    // The package itself is not audited: it is where the rules live.
    result = spawnSync(process.execPath, [join(root, 'scripts/check-discipline.mjs'), root, '--quiet'], { encoding: 'utf8' });
    assert.equal(result.status, 0, `the package fails its own discipline check: ${result.stdout}`);

    // check:styles
    mkdirSync(join(app, 'app'), { recursive: true });
    sheet('clean.module.css', '.a { font-variant-caps: normal; font-variant-numeric: tabular-nums; font-variant: normal; }\n.b { font: 1em/1.4 serif; font: italic 600 1rem sans-serif; font-family: serif; font-style: italic; }\n');
    result = run('check-styles.mjs');
    assert.equal(result.status, 0, `check:styles refuses font-variant-caps: normal or a numeric variant: ${result.stdout}${result.stderr}`);
    for (const [css, what] of [
      ['.a { font-variant-caps: all-small-caps; }', 'all-small-caps'],
      ['.a { font-variant-caps: small-caps; }', 'small-caps'],
      ['.a { font-variant-caps: petite-caps; }', 'petite-caps'],
      ['.a { font-variant-caps: all-petite-caps; }', 'all-petite-caps'],
      ['.a { font-variant-caps: unicase; }', 'unicase'],
      ['.a { font-variant-caps: titling-caps; }', 'titling-caps'],
      ['.a { font-variant: small-caps; }', 'the shorthand with small-caps'],
      ['.a { font-variant: common-ligatures small-caps; }', 'the shorthand with another value before it'],
      ['.a { font: small-caps 1em serif; }', 'the font shorthand with small-caps'],
      ['.a { font: italic small-caps 600 1em/1.4 serif; }', 'the font shorthand with small-caps among its values'],
      ['.a { font-variant-caps: ALL-SMALL-CAPS; }', 'a keyword in capitals'],
      ['.a { FONT-VARIANT-CAPS: small-caps; }', 'a property name in capitals'],
      ['.a { Font: Small-Caps 1em serif; }', 'the font shorthand in mixed case'],
      ['.a { text-transform: uppercase; }', 'text-transform (still)'],
      ['.a { font-variant-caps : small-caps; }', 'a space before the colon of font-variant-caps'],
      ['.a { font-variant-caps\t:\tsmall-caps; }', 'tabs round the colon of font-variant-caps'],
      ['.a { font-variant-caps\n  : small-caps; }', 'a line break before the colon of font-variant-caps'],
      ['.a { font-variant : small-caps; }', 'a space before the colon of the shorthand'],
      ['.a { font : small-caps 1em serif; }', 'a space before the colon of the font shorthand'],
      ['.a { text-transform : uppercase; }', 'a space before the colon of text-transform'],
      ['.a { text-transform\n  : capitalize; }', 'a line break before the colon of text-transform'],
      ['.a { TEXT-TRANSFORM: UPPERCASE; }', 'text-transform in capitals'],
    ]) {
      sheet('breach.module.css', `${css}\n`);
      result = run('check-styles.mjs');
      assert.notEqual(result.status, 0, `check:styles passes ${what}`);
    }
    // The package keeps one: `.smallcaps`, in its own type.css, and only there.
    sheet('breach.module.css', '.smallcaps { font-variant-caps: all-small-caps; }\n');
    assert.notEqual(run('check-styles.mjs').status, 0, 'check:styles lets an application have the package\'s .smallcaps');
    rmSync(join(app, 'app', 'breach.module.css'));
    sheet('type.css', '.smallcaps { font-variant-caps: all-small-caps; }\n');
    assert.notEqual(run('check-styles.mjs').status, 0, 'check:styles lets an application\'s type.css have the package\'s .smallcaps');
    result = spawnSync(process.execPath, [join(root, 'scripts/check-styles.mjs')], { encoding: 'utf8' });
    assert.equal(result.status, 0, `the package fails its own style check: ${result.stdout}`);
    const { readFileSync } = await import('node:fs');
    const fromType = /\.smallcaps\s*\{[^}]*font-variant-caps/.test(readFileSync(new URL('../dist/styles/type-only.css', import.meta.url), 'utf8'));
    assert.ok(fromType, 'the package no longer has the .smallcaps role the exception is written for: delete the exception');
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
});

// --- The writing sizes, the danger fill and the double rule, and the serif's Greek companion --------
await it('the writing sizes are rem, and take the scale once: at both limits and in the middle, or through --fs-writing', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../tokens/generated/tokens.css', import.meta.url), 'utf8');
  const value = (name) => css.match(new RegExp(`--${name}: ([^;]+);`))?.[1];
  // The text: 19px to 21px at a 16px root, both limits and the middle term in rem, each with the factor.
  assert.equal(unscaleCss(value('fs-writing')), 'clamp(1.1875rem, 1rem + 0.45vw, 1.3125rem)');
  assert.equal(
    value('fs-writing'),
    'clamp(calc(1.1875rem * var(--scale)), calc((1rem + 0.45vw) * var(--scale)), calc(1.3125rem * var(--scale)))',
  );
  // The headings and the title are the prototype's values, on the owner's answer to the type-scale decision.
  assert.equal(
    value('fs-writing-h1'),
    'clamp(calc(1.75rem * var(--scale)), calc((1.45rem + 1.2vw) * var(--scale)), var(--fs-3xl))',
  );
  assert.equal(unscaleCss(value('fs-writing-h2')), 'clamp(var(--fs-xl), 1.25rem + 1vw, var(--fs-2xl))');
  // 1.1 times the text: the factor is in --fs-writing, so it is applied once and not twice.
  assert.equal(value('fs-writing-h3'), 'calc(var(--fs-writing) * 1.1)');
  assert.equal(
    value('fs-writing-title'),
    'clamp(calc(2.25rem * var(--scale)), calc((1.6rem + 2.4vw) * var(--scale)), calc(3.25rem * var(--scale)))',
  );
  for (const name of ['fs-writing', 'fs-writing-h1', 'fs-writing-h2', 'fs-writing-h3', 'fs-writing-title']) {
    assert.ok(!/\bpx\b/.test(value(name)), `a px length in --${name} ignores the reader's text size`);
  }
  // Nothing applies them yet, and the 17px of every other long-form text is as it was.
  assert.equal(unscaleCss(value('fs-md')), '1.0625rem');
});

await it('--danger-hover, --danger-ink and --double are declared in all eight palette files, and measured', async () => {
  const { readFileSync } = await import('node:fs');
  for (const theme of ['parchment', 'library', 'sepia', 'mono']) {
    for (const mode of ['light', 'dark']) {
      const source = JSON.parse(readFileSync(new URL(`../tokens/source/color.${theme}.${mode}.json`, import.meta.url), 'utf8'));
      assert.match(source['danger-hover']?.$value ?? '', /^oklch\(/, `${theme}/${mode} has no --danger-hover`);
      // An alias is declared in every file, as --bg-elevated is: a theme set below the root resolves it in its own palette.
      assert.equal(source['danger-ink']?.$value, 'var(--accent-ink)', `${theme}/${mode} does not declare --danger-ink`);
      // The double rule is a written colour, not an alias and not a transparent mix.
      assert.match(source.double?.$value ?? '', /^oklch\(/, `${theme}/${mode} has no written --double`);
    }
  }
  // Held by check:contrast, which this reads back rather than restating.
  const { execFileSync } = await import('node:child_process');
  const pairs = JSON.parse(execFileSync('node', [new URL('./check-contrast.mjs', import.meta.url).pathname, '--pairs'], { encoding: 'utf8' }));
  const has = (fg, bg) => pairs.some(([a, b]) => a === fg && b === bg);
  for (const [fg, bg] of [
    ['danger-ink', 'danger'], ['danger-ink', 'danger-hover'],
    ['danger-hover', 'bg-surface'], ['danger-hover', 'bg-canvas'], ['danger-hover', 'bg-raised'],
    ['double', 'bg-surface'], ['double', 'bg-surface-2'], ['double', 'bg-canvas'], ['double', 'bg-raised'],
  ]) {
    assert.ok(has(fg, bg), `check:contrast does not measure --${fg} on --${bg}`);
  }
});

await it('the serif stack names Crimson Pro, then Gentium Book Plus, by family name and ahead of the variable', async () => {
  const { readFileSync } = await import('node:fs');
  const { fontConfig, fontLicences, fontFamilies } = await import('../dist/src/fonts/index.js');
  const css = readFileSync(new URL('../tokens/generated/tokens.css', import.meta.url), 'utf8');
  const stack = css.match(/--font-serif:\s*([^;]+);/)[1];
  const at = (needle) => stack.indexOf(needle);
  // next/font declares every subset of a family, Latin included, so the companion may never stand first.
  assert.equal(at(`'${fontFamilies.serif}'`), 0, 'Crimson Pro does not stand first in --font-serif');
  assert.equal(at(`'${fontFamilies.greekSerif}'`), `'${fontFamilies.serif}', `.length, 'the companion does not follow Crimson Pro');
  // The variable of Crimson Pro carries a face with no unicode-range that would take the Greek: the names come first.
  assert.ok(at('var(--font-crimson-pro)') > at(`'${fontFamilies.greekSerif}'`), 'the variable of Crimson Pro stands before the companion');
  assert.ok(!stack.includes('var(--font-gentium-book-plus'), 'the stack reads the companion\'s variable, which a missing variable would break');
  // `subsets` only picks what is preloaded, and nothing is while preload is false.
  assert.equal(fontConfig.greekSerif.preload, false, 'the companion is preloaded on every page');
  assert.deepEqual([...fontConfig.greekSerif.style], [...fontConfig.serif.style], 'the italics differ from Crimson Pro');
  assert.deepEqual([...fontConfig.greekSerif.weight], ['400', '700']);
  assert.equal(fontLicences[fontFamilies.greekSerif], 'OFL-1.1');
  const notices = readFileSync(new URL('../THIRD-PARTY-NOTICES.md', import.meta.url), 'utf8');
  assert.ok(notices.includes(fontFamilies.greekSerif), 'THIRD-PARTY-NOTICES.md does not name the companion');
});

// --- The long press on touch (slice D8) --------------------------------------
// A finger has no hover, so a button with a tooltip had no way to say its name (owner, 7 December 2026,
// `v4d6-touch-name`: "A long press on the button shows its name").
/** A finger, and what a browser sends after it, for the long press's cases. */
function fingers() {
  const send = async (target, event) => {
    await act(async () => {
      target.dispatchEvent(event);
    });
    return event;
  };
  return {
    pointer: (target, type, init = {}) =>
      send(target, new window.PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 1, clientX: 10, clientY: 10, ...init })),
    click: (target) => send(target, new window.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })),
    menu: (target) => send(target, new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
  };
}

await it('A long press on a button with a tooltip shows its name, and lifting the finger does not press the button', async () => {
  const clock = fakeClock();
  let pressed = 0;
  const view = await mount(
    h('div', null,
      h(Button, { icon: TrashIcon, label: 'Delete', onClick: () => pressed++ }),
      h(Tooltip, { content: 'Why it is not recorded' }, 'Not recorded'),
      h(Tooltip, { content: 'Opens in the list' }, h('a', { href: '#x' }, 'A link')),
      h(Tooltip, { content: 'A field of its own' }, h('input', { 'aria-label': 'Title' })),
      h(Tooltip, { content: 'A button by its role' }, h('span', { role: 'button', tabIndex: 0, 'aria-label': 'Pin' }, h('svg'))),
      h(Tooltip, { content: 'A link drawn as a button' }, h('a', { className: 'ekd-button', href: '#y', 'aria-label': 'Open' }, h('svg'))),
      h('button', { id: 'elsewhere' }, 'Elsewhere'),
    ),
  );
  try {
    const [wrapper, texted, linked, fielded, roled, drawn] = view.container.querySelectorAll('.ekd-tooltip');
    const button = wrapper.querySelector('button');
    const elsewhere = document.getElementById('elsewhere');
    const isOpen = (w = wrapper) => w.hasAttribute('data-open');
    const { pointer, click, menu } = fingers();
    const away = async () => {
      await pointer(elsewhere, 'pointerdown');
      await pointer(elsewhere, 'pointerup');
      await clock.tick(1000);
    };

    // A short tap is the press it always was.
    await pointer(button, 'pointerdown');
    await clock.tick(200);
    await pointer(button, 'pointerup');
    await click(button);
    assert.equal(pressed, 1, 'a tap no longer presses the button');
    await clock.tick(1000);
    assert.ok(!isOpen(), 'a tap showed the tooltip');

    // Held: nothing before 500ms, the name at 500, no menu, and the lift presses nothing.
    await pointer(button, 'pointerdown');
    await clock.tick(499);
    assert.ok(!isOpen(), 'the tooltip opened before the press was long');
    await clock.tick(1);
    assert.ok(isOpen(), 'a long press did not show the tooltip');
    assert.ok((await menu(button)).defaultPrevented, 'the context menu opened over a long press');
    await pointer(button, 'pointerup');
    // The browser's click follows the lift by a moment, not always in the same task.
    await clock.tick(300);
    const lifted = await click(button);
    assert.equal(pressed, 1, 'lifting the finger after a long press pressed the button');
    assert.ok(lifted.defaultPrevented, 'the click of a long press kept its default action');
    await clock.tick(5000);
    assert.ok(isOpen(), 'the name did not stay once the finger had lifted');
    // The next touch elsewhere closes it.
    await away();
    assert.ok(!isOpen(), 'a touch elsewhere left the tooltip up');

    // A second tap on the same button presses it and puts the name away.
    await pointer(button, 'pointerdown');
    await clock.tick(500);
    await pointer(button, 'pointerup');
    await click(button);
    await pointer(button, 'pointerdown');
    assert.ok(!isOpen(), 'a new press on the button left the name up');
    await pointer(button, 'pointerup');
    await click(button);
    assert.equal(pressed, 2, 'the tap after a long press was swallowed');
    await clock.tick(1000);

    // A finger that moves is scrolling or has thought again. A tremor is neither.
    await pointer(button, 'pointerdown');
    await pointer(button, 'pointermove', { clientX: 10, clientY: 40 });
    await clock.tick(1000);
    assert.ok(!isOpen(), 'a finger that moved 30px still opened the tooltip');
    await pointer(button, 'pointerup', { clientY: 40 });
    await pointer(button, 'pointerdown');
    await pointer(button, 'pointermove', { clientX: 14, clientY: 13 });
    await clock.tick(500);
    assert.ok(isOpen(), 'a tremor of 5px cancelled the long press');
    await pointer(button, 'pointerup');
    await away();
    // Taken by the browser for a scroll, or lifted early: nothing opens.
    await pointer(button, 'pointerdown');
    await clock.tick(200);
    await pointer(button, 'pointercancel');
    await clock.tick(1000);
    assert.ok(!isOpen(), 'a cancelled press opened the tooltip');
    await pointer(button, 'pointerdown');
    await clock.tick(200);
    await pointer(button, 'pointerup');
    await clock.tick(1000);
    assert.ok(!isOpen(), 'a press lifted early opened the tooltip');

    // A system whose own long press is shorter asks for its menu first: that is the long press.
    await pointer(button, 'pointerdown');
    await clock.tick(400);
    assert.ok((await menu(button)).defaultPrevented, 'an early context menu was let through');
    assert.ok(isOpen(), 'an early context menu did not show the name');
    await pointer(button, 'pointerup');
    await click(button);
    assert.equal(pressed, 2, 'lifting after an early context menu pressed the button');
    await away();

    // An engine that sends no click after a long press must not eat a later one: a screen reader's activation
    // arrives as a click alone, and a key as a key and a click.
    await pointer(button, 'pointerdown');
    await clock.tick(500);
    await pointer(button, 'pointerup');
    await clock.tick(1000);
    await click(button);
    assert.equal(pressed, 3, 'a click long after the long press was swallowed');
    await away();
    await pointer(button, 'pointerdown');
    await clock.tick(500);
    await pointer(button, 'pointerup');
    await act(async () => {
      key(button, { key: 'Enter' });
    });
    await click(button);
    assert.equal(pressed, 4, 'a key press after a long press was swallowed');
    assert.ok(!(await menu(button)).defaultPrevented, 'the context-menu key is blocked after the finger has gone');
    await away();

    // A mouse and a pen hold nothing: they press and right-click as before.
    for (const pointerType of ['mouse', 'pen']) {
      await pointer(button, 'pointerdown', { pointerType });
      await clock.tick(2000);
      assert.ok(!isOpen(), `a held ${pointerType} press opened the tooltip`);
      assert.ok(!(await menu(button)).defaultPrevented, `the context menu of a ${pointerType} is blocked`);
      await pointer(button, 'pointerup', { pointerType });
    }
    await click(button);
    assert.equal(pressed, 5);

    // A long press whose click never came, and a tap at once after it: the tap is its own press.
    await away();
    await pointer(button, 'pointerdown');
    await clock.tick(500);
    await pointer(button, 'pointerup');
    await pointer(button, 'pointerdown');
    await pointer(button, 'pointerup');
    await click(button);
    assert.equal(pressed, 6, 'a tap right after a long press was taken for its lift');
    await away();

    // Only the one click is the lift's: the next, with no pointer of its own, is a screen reader's.
    await pointer(button, 'pointerdown');
    await clock.tick(500);
    await pointer(button, 'pointerup');
    await click(button);
    await click(button);
    assert.equal(pressed, 7, 'a second activation after the lift was swallowed too');
    await away();

    // What is a button by its role, or drawn as one, is held as a button is.
    for (const [other, selector] of [[roled, '[role="button"]'], [drawn, 'a.ekd-button']]) {
      const target = other.querySelector(selector);
      await pointer(target, 'pointerdown');
      await clock.tick(500);
      assert.ok(isOpen(other), `a long press on ${selector} showed nothing`);
      await pointer(target, 'pointerup');
      assert.ok((await click(target)).defaultPrevented, `lifting from ${selector} activated it`);
      await away();
    }

    // The package's own text trigger has its words on it: the long press is the platform's, and the press pins as it did.
    const words = texted.querySelector('.ekd-tooltip-trigger');
    await pointer(words, 'pointerdown');
    await clock.tick(1000);
    assert.ok(!isOpen(texted), 'a long press on words took the platform\'s own');
    assert.ok(!(await menu(words)).defaultPrevented, 'the context menu of a worded trigger is blocked');
    await pointer(words, 'pointerup');
    assert.ok(!(await click(words)).defaultPrevented);
    assert.ok(isOpen(texted), 'a press no longer pins the text trigger\'s tooltip');
    await away();

    // A link keeps the platform's long press (open in a new tab), and a field its own (paste).
    for (const [other, selector] of [[linked, 'a'], [fielded, 'input']]) {
      const target = other.querySelector(selector);
      await pointer(target, 'pointerdown');
      await clock.tick(1000);
      assert.ok(!isOpen(other), `a long press on a plain ${selector} took the platform's own`);
      assert.ok(!(await menu(target)).defaultPrevented, `the context menu of a plain ${selector} is blocked`);
      await pointer(target, 'pointerup');
    }
  } finally {
    clock.restore();
    await view.unmount();
  }
});

await it('A button under a tooltip opens no selection and no callout on a touch screen, in every sheet that has the tooltip', async () => {
  const { readFileSync } = await import('node:fs');
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const file of ['tooltip.css', 'components.css']) {
    const { media, selectors, declared } = cssRules(strip(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8')));
    const rule = media
      // Any coarse pointer and not the first one: a laptop's touch screen takes a long press beside its mouse.
      .filter((b) => b.prelude === '@media (any-pointer: coarse)')
      .flatMap((b) => b.inner)
      .find((r) => selectors(r.prelude).includes('.ekd-tooltip[data-wordless] > :is(button, [role="button"], .ekd-button, .ekd-segment)'));
    assert.ok(rule, `${file} does not hold a button's long press for its tooltip where a finger can reach it`);
    for (const property of ['user-select', '-webkit-user-select', '-webkit-touch-callout']) {
      assert.equal(declared(rule, property), 'none', `${file}: ${property} is not none`);
    }
    // A control with words keeps its selection and the platform's callout.
    const every = media
      .flatMap((b) => b.inner)
      .some((r) => selectors(r.prelude).includes('.ekd-tooltip > :is(button, [role="button"], .ekd-button)'));
    assert.ok(!every, `${file}: a worded control under a tooltip loses its selection`);
  }
});

await it('After a long press has shown a name, the next press on that control presses, however long it is held', async () => {
  const clock = fakeClock();
  let pressed = 0;
  const followed = [];
  const view = await mount(
    h('div', null,
      h(Button, { icon: TrashIcon, label: 'Delete', onClick: () => pressed++ }),
      h(ButtonLink, { icon: TrashIcon, label: 'Settings', href: '#settings', onClick: (event) => followed.push(event.defaultPrevented) }),
      h('button', { id: 'elsewhere' }, 'Elsewhere'),
    ),
  );
  try {
    const { pointer, click, menu } = fingers();
    const [wrapper, linking] = view.container.querySelectorAll('.ekd-tooltip');
    const button = wrapper.querySelector('button');
    const isOpen = (w = wrapper) => w.hasAttribute('data-open');
    // The first long press, as an engine sends it: no click after the lift.
    const showName = async (target = button, w = wrapper) => {
      await pointer(target, 'pointerdown');
      await clock.tick(500);
      assert.ok(isOpen(w), 'a long press did not show the name');
      await pointer(target, 'pointerup');
      await clock.tick(1000);
    };

    // Past its own delay a browser asks for the menu and sends no click at all: the component presses.
    await showName();
    assert.equal(pressed, 0);
    await pointer(button, 'pointerdown');
    assert.ok(!isOpen(), 'a second press left the name up');
    await clock.tick(500);
    assert.ok(!isOpen(), 'a second press showed the name again instead of pressing');
    assert.ok((await menu(button)).defaultPrevented, 'the context menu opened on the second press');
    await clock.tick(200);
    await pointer(button, 'pointerup');
    await clock.tick(399);
    assert.equal(pressed, 0, 'the component pressed before the browser could');
    await clock.tick(1);
    assert.equal(pressed, 1, 'a second press of 700ms did not press');

    // A browser that sends neither a menu nor a click for a held finger.
    await showName();
    await pointer(button, 'pointerdown');
    await clock.tick(700);
    await pointer(button, 'pointerup');
    await clock.tick(400);
    assert.equal(pressed, 2, 'a slow second press with no menu did not press');

    // A system whose delay is shorter than 500ms takes a 450ms press for a long one.
    await showName();
    await pointer(button, 'pointerdown');
    await clock.tick(400);
    await menu(button);
    await clock.tick(50);
    await pointer(button, 'pointerup');
    await clock.tick(400);
    assert.equal(pressed, 3, 'a second press the system took for a long one did not press');

    // A browser that does send the click: once, not twice.
    await showName();
    await pointer(button, 'pointerdown');
    await clock.tick(700);
    await pointer(button, 'pointerup');
    await clock.tick(100);
    assert.ok(!(await click(button)).defaultPrevented, 'the click of a slow second press was swallowed');
    await clock.tick(1000);
    assert.equal(pressed, 4, 'a slow second press pressed twice');

    // The component presses only for a press the browser took away: not a tap, a scroll or a thought again.
    await showName();
    await pointer(button, 'pointerdown');
    await clock.tick(100);
    await pointer(button, 'pointerup');
    await clock.tick(1000);
    assert.equal(pressed, 4, 'a tap with no click was pressed by the component');
    await showName();
    await pointer(button, 'pointerdown');
    await clock.tick(700);
    await pointer(button, 'pointercancel');
    await clock.tick(1000);
    assert.equal(pressed, 4, 'a press the browser took for a scroll was pressed');
    await showName();
    await pointer(button, 'pointerdown');
    await pointer(button, 'pointermove', { clientY: 40 });
    await clock.tick(700);
    await pointer(button, 'pointerup', { clientY: 40 });
    await clock.tick(1000);
    assert.equal(pressed, 4, 'a finger that moved away was pressed');

    // A new touch before the component's own press takes its place: one press, not two.
    await showName();
    await pointer(button, 'pointerdown');
    await clock.tick(700);
    await pointer(button, 'pointerup');
    await pointer(button, 'pointerdown');
    await pointer(button, 'pointerup');
    await click(button);
    await clock.tick(1000);
    assert.equal(pressed, 5, 'a touch right after a slow press was pressed twice');
    // The same where the new touch leaves no click of its own: it scrolls.
    await showName();
    await pointer(button, 'pointerdown');
    await clock.tick(700);
    await pointer(button, 'pointerup');
    await pointer(button, 'pointerdown');
    await pointer(button, 'pointermove', { clientY: 40 });
    await pointer(button, 'pointercancel');
    await clock.tick(1000);
    assert.equal(pressed, 5, 'a press still owed was made after a new touch had begun');

    // With the name put away again, a held finger shows it again.
    await pointer(button, 'pointerdown');
    await clock.tick(500);
    assert.ok(isOpen(), 'the next long press showed no name');
    await pointer(button, 'pointerup');
    await click(button);
    assert.equal(pressed, 5);

    // A link drawn as a button is followed.
    const link = linking.querySelector('a');
    await showName(link, linking);
    await pointer(link, 'pointerdown');
    await clock.tick(700);
    await menu(link);
    await pointer(link, 'pointerup');
    await clock.tick(400);
    assert.deepEqual(followed, [false], 'a slow second press did not follow the link');
    // jsdom follows a fragment a task later; a timer this short is the real one.
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    assert.equal(window.location.hash, '#settings');
  } finally {
    window.history.replaceState(null, '', window.location.pathname);
    clock.restore();
    await view.unmount();
  }
});

await it('The component presses nothing that is no longer there to press', async () => {
  const clock = fakeClock();
  const view = await mount(h('div', null, h('div', { id: 'home' }, h(Button, { icon: TrashIcon, label: 'Delete' }))));
  try {
    const { pointer } = fingers();
    const button = view.container.querySelector('.ekd-tooltip button');
    const home = button.parentElement;
    let pressed = 0;
    // The component's own press, counted at the method: jsdom itself ignores one on a disabled button, and the page
    // hears one on a button that has left it.
    button.click = () => pressed++;
    // jsdom has no checkVisibility. This one answers as a browser does for the two ways a page hides a control, from
    // the control and from what holds it, and looks at visibility only where it is asked to.
    button.checkVisibility = (options) => {
      for (let node = button; node && node.nodeType === 1; node = node.parentElement) {
        if (window.getComputedStyle(node).display === 'none') return false;
      }
      return !((options?.visibilityProperty || options?.checkVisibilityCSS) && window.getComputedStyle(button).visibility === 'hidden');
    };
    // A long press shows the name, then a slow second press is lifted, and the page changes before the component acts.
    const slowPress = async (change, undo) => {
      await pointer(button, 'pointerdown');
      await clock.tick(500);
      await pointer(button, 'pointerup');
      await clock.tick(1000);
      await pointer(button, 'pointerdown');
      await clock.tick(700);
      await pointer(button, 'pointerup');
      change();
      await clock.tick(400);
      undo();
    };

    await slowPress(() => {}, () => {});
    assert.equal(pressed, 1, 'a control that is still there was not pressed');
    await slowPress(() => (button.disabled = true), () => (button.disabled = false));
    assert.equal(pressed, 1, 'a control disabled after the lift was pressed');
    await slowPress(() => (button.style.display = 'none'), () => (button.style.display = ''));
    assert.equal(pressed, 1, 'a control no longer displayed was pressed');
    await slowPress(() => (button.style.visibility = 'hidden'), () => (button.style.visibility = ''));
    assert.equal(pressed, 1, 'a control made invisible was pressed');
    // Asked of the browser and not read from the control's own style, which says nothing of what holds it.
    const holder = view.container.querySelector('#home');
    await slowPress(() => (holder.style.display = 'none'), () => (holder.style.display = ''));
    assert.equal(pressed, 1, 'a control in something no longer displayed was pressed');
    await slowPress(() => button.remove(), () => home.prepend(button));
    assert.equal(pressed, 1, 'a control taken out of the page was pressed');
  } finally {
    clock.restore();
    await view.unmount();
  }
});

await it('The long press is for a control whose name is not written on it', async () => {
  const clock = fakeClock();
  const tip = (content, control) => h(Tooltip, { content }, control);
  const own = (name, ...children) => h('button', { type: 'button', 'aria-label': name }, ...children);
  const wordless = {
    'an icon-only Button': h(Button, { icon: TrashIcon, label: 'Delete' }),
    'a toggle with an icon, in the application\'s own tooltip': tip('Bold', h(ToggleButton, { label: 'Bold', pressed: false }, h('svg'))),
    'a plain button with a label and an icon': tip('Insert', own('Insert', h(TrashIcon))),
    'a letter standing for a command': tip('Bold', own('Bold', 'B')),
    'words for a screen reader alone': tip('Search', h('button', null, h('svg'), h('span', { className: 'sr-only' }, 'Search'))),
    'words not drawn': tip('Documents', h('button', null, h('svg'), h('span', { style: { display: 'none' } }, 'Documents'))),
    'words made invisible': tip('Documents', h('button', null, h('svg'), h('span', { style: { visibility: 'hidden' } }, 'Documents'))),
    'words clipped to a pixel': tip('Documents', h('button', null, h('span', { style: { position: 'absolute', width: '1px' } }, 'Documents'))),
    'a picture of initials': tip('Account', own('Account', h('span', { role: 'img', 'aria-label': 'Eleni Markou' }, 'EM'))),
    'decoration in letters': tip('Account', own('Account', h('span', { 'aria-hidden': true }, 'EM'))),
    'a drawing that titles itself': tip('Help', own('Help', h('svg', null, h('title', null, 'Help')))),
    'letters inside a drawing': tip('Text size', own('Text size', h('svg', null, h('text', null, 'Aa')))),
    'an icon with a count': tip('Notifications', own('Notifications', h('svg'), h('span', null, '12'))),
    'words at no opacity': tip('Documents', h('button', null, h('svg'), h('span', { style: { opacity: 0 } }, 'Documents'))),
    'words at no size': tip('Documents', h('button', null, h('svg'), h('span', { style: { fontSize: 0 } }, 'Documents'))),
    'words squeezed to nothing': tip('Documents', h('button', null, h('svg'), h('span', { style: { width: 0, overflow: 'hidden' } }, 'Documents'))),
    'words clipped away': tip('Documents', h('button', null, h('svg'), h('span', { style: { clipPath: 'inset(50%)' } }, 'Documents'))),
  };
  const worded = {
    'letters sized again inside a box of none': tip('Opens', h('button', null, h('span', { style: { fontSize: 0 } }, h('span', { style: { fontSize: '13px' } }, 'Open')))),
    'words spilling out of a box of no width': tip('Opens', h('button', null, h('span', { style: { width: 0 } }, 'Open'))),
    // Cut from above alone: the lower half is still there to be read.
    'words with only their upper half clipped': tip('Opens', h('button', null, h('span', { style: { clipPath: 'inset(50% 0 0)' } }, 'Open'))),
    'a word of one character': tip('Save the document', own('Save the document', '存')),
    'a word of one letter and its vowel sign': tip('Of the document', own('Of the document', 'की')),
    'a button with words': tip('Opens the past versions', h(Button, { variant: 'quiet' }, 'History')),
    'an icon with words': tip('Starts again', h(Button, { icon: TrashIcon }, 'Reset')),
    'Greek words': tip('Νέο έγγραφο', h('button', null, 'Νέο')),
    'words beside a fuller name': tip('Delete document', own('Delete document', h('span', null, 'Delete'))),
    'words in a row not yet shown': h('div', { style: { visibility: 'hidden' } }, tip('Sort by date', h('button', null, h('span', null, 'Sort')))),
  };
  const view = await mount(
    h('div', null,
      ...Object.entries({ ...wordless, ...worded }).map(([what, element]) => h('div', { key: what, 'data-what': what }, element)),
      tip('Documents', h('button', { id: 'narrowing' }, h('svg'), h('span', { id: 'narrowed' }, 'Documents'))),
      h('button', { id: 'elsewhere' }, 'Elsewhere'),
    ),
  );
  try {
    const { pointer, click, menu } = fingers();
    const elsewhere = document.getElementById('elsewhere');
    const away = async () => {
      await pointer(elsewhere, 'pointerdown');
      await pointer(elsewhere, 'pointerup');
      await clock.tick(1000);
    };
    const hold = async (what) => {
      const wrapper = view.container.querySelector(`[data-what="${what.replace(/"/g, '\\"')}"] .ekd-tooltip`);
      const control = wrapper.querySelector('button, a');
      const marked = wrapper.hasAttribute('data-wordless');
      await pointer(control, 'pointerdown');
      await clock.tick(500);
      const shown = wrapper.hasAttribute('data-open');
      const held = (await menu(control)).defaultPrevented;
      await pointer(control, 'pointerup');
      const swallowed = (await click(control)).defaultPrevented;
      await away();
      return { marked, shown, held, swallowed };
    };
    for (const what of Object.keys(wordless)) {
      assert.deepEqual(await hold(what), { marked: true, shown: true, held: true, swallowed: true }, `${what} is not held`);
    }
    for (const what of Object.keys(worded)) {
      assert.deepEqual(await hold(what), { marked: false, shown: false, held: false, swallowed: false }, `${what} lost the platform's long press`);
    }

    // Words the page stops drawing with no render, as a narrower window does: read again at the touch.
    const narrowing = document.getElementById('narrowing');
    const wrapper = narrowing.closest('.ekd-tooltip');
    assert.ok(!wrapper.hasAttribute('data-wordless'));
    document.getElementById('narrowed').style.display = 'none';
    await pointer(narrowing, 'pointerdown');
    assert.ok(wrapper.hasAttribute('data-wordless'), 'the stylesheet was not told at the touch');
    await clock.tick(500);
    assert.ok(wrapper.hasAttribute('data-open'), 'a button whose words went was not read again');
    await pointer(narrowing, 'pointerup');
    await away();
  } finally {
    clock.restore();
    await view.unmount();
  }
});

// --- The small props (slice D8) ----------------------------------------------
await it('Avatar xs is the 20px picture with its letters and no ring of the surface', async () => {
  const { readFileSync } = await import('node:fs');
  const view = await mount(h(Avatar, { name: 'Maria Papadopoulou', collaboratorSlot: 2, size: 'xs', decorative: true }));
  assert.equal(view.container.firstElementChild.className, 'ekd-avatar ekd-avatar--xs ekd-avatar-slot-2');
  assert.equal(view.container.textContent, 'MP');
  await view.unmount();
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const file of ['avatar.css', 'components.css']) {
    const { ruleFor, declared, at, media, selectors } = cssRules(strip(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8')));
    const rule = ruleFor('.ekd-avatar--xs');
    assert.equal(declared(rule, '--ekd-avatar-size'), 'var(--sp-5)', `${file}: the xs picture is not 20px`);
    // No border at all: a 2px one, seen or not, left 16px for the letters and grew the disc to 26px for "MW".
    assert.equal(declared(rule, 'border-width'), '0', `${file}: the xs picture keeps a border inside its 20px`);
    // Its edge in forced colours is an outline drawn inside it, which takes none of that room.
    const edge = media.filter((b) => b.prelude === '@media (forced-colors: active)').flatMap((b) => b.inner)
      .find((r) => selectors(r.prelude).includes('.ekd-avatar--xs'));
    assert.ok(edge, `${file}: in forced colours the xs picture has no edge`);
    assert.equal(declared(edge, 'outline'), '1px solid CanvasText', `${file}: in forced colours the xs picture has no edge`);
    assert.equal(declared(edge, 'outline-offset'), '-1px');
    assert.equal(declared(rule, 'font-size'), 'var(--fs-2xs)');
    assert.equal(declared(rule, 'line-height'), '1');
    assert.equal(declared(rule, 'letter-spacing'), 'var(--tr-wide)');
    assert.ok(at('.ekd-avatar--xs') > at('.ekd-avatar'), `${file}: the size is declared before the rule it changes`);
  }
});

await it('Logo draws the tile by default, the glyph in the ink when asked, and says the name once either way', async () => {
  const { readFileSync } = await import('node:fs');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { Logo } = await import('../dist/src/components/index.js');
  const parse = (props) => {
    const box = document.createElement('div');
    box.innerHTML = renderToStaticMarkup(h(Logo, props));
    return box.firstElementChild;
  };
  const said = (root) => [...root.childNodes].filter((n) => n.getAttribute('aria-hidden') !== 'true').map((n) => n.textContent).join('');

  const tile = parse({});
  assert.equal(tile.className, 'logo', 'the default lockup changed its classes');
  assert.ok(tile.querySelector('svg.logo-mark--tile rect'), 'the default lockup lost its tile');

  const ink = parse({ variant: 'ink' });
  const mark = ink.querySelector('svg');
  assert.equal(ink.className, 'logo logo--ink');
  assert.equal(mark.getAttribute('class'), 'logo-mark', 'the ink mark is drawn as a tile');
  assert.equal(mark.querySelector('rect'), null, 'the ink lockup has a tile');
  assert.equal(mark.getAttribute('viewBox'), '74.57 70.71 210.86 218.57', 'the glyph is not cropped to its own box');
  assert.equal(mark.querySelector('path').getAttribute('d'), tile.querySelector('path').getAttribute('d'), 'the epsilon was redrawn');
  assert.equal(mark.querySelector('path').getAttribute('style'), 'fill:currentColor', 'the glyph is not drawn in the text\'s colour');
  assert.equal(mark.getAttribute('aria-hidden'), 'true');
  assert.equal(ink.querySelector('.logo-wordmark').textContent, 'kdotico');
  assert.equal(said(ink), 'Ekdotico');
  assert.equal(said(tile), 'Ekdotico');
  assert.equal(parse({ compact: true }).className, 'logo logo--compact');
  assert.equal(parse({ variant: 'ink', compact: true }).className, 'logo logo--ink logo--compact');

  // A size passed to the ink lockup is its wordmark's, in px at a scale of 1; with none, the stylesheet's step stands.
  assert.equal(ink.getAttribute('style'), null, 'an ink lockup with no size writes one');
  assert.equal(mark.getAttribute('width'), '22');
  const large = parse({ variant: 'ink', size: 40 });
  assert.equal(large.getAttribute('style'), '--ekd-logo-size:calc(2.5rem * var(--scale))', 'the ink lockup ignores the size it was passed');
  assert.equal(large.querySelector('svg').getAttribute('width'), '40');
  assert.equal(parse({ size: 40 }).getAttribute('style'), null, 'the tile lockup\'s size became the stylesheet\'s business');

  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const file of ['logo.css', 'components.css']) {
    const { ruleFor, declared, media, selectors } = cssRules(strip(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8')));
    assert.equal(declared(ruleFor('.logo--ink'), 'font-weight'), undefined, `${file}: the weight is the word's own`);
    assert.equal(declared(ruleFor('.logo--ink'), 'font-size'), 'var(--ekd-logo-size, var(--fs-lg))', `${file}: the lockup is not 20px, or does not take the size it is passed`);
    const glyph = ruleFor('.logo--ink .logo-mark');
    assert.equal(declared(glyph, 'height'), '0.655em', `${file}: the glyph is not 0.655em tall`);
    assert.equal(declared(glyph, 'width'), 'calc(0.655em * 210.86 / 218.57)');
    assert.equal(declared(glyph, 'margin-inline-end'), '0.018em');
    assert.equal(declared(glyph, 'transform'), 'none', `${file}: the glyph keeps the tile's drop below the line`);
    const word = ruleFor('.logo--ink .logo-wordmark');
    assert.equal(declared(word, 'font-weight'), 'var(--fw-medium)');
    assert.equal(declared(word, 'letter-spacing'), 'var(--tr-normal)');
    // Hidden from sight only: the name a screen reader hears is the other span.
    const narrow = media.filter((b) => b.prelude === '@media (max-width: 519px)').flatMap((b) => b.inner);
    const hidden = narrow.find((r) => selectors(r.prelude).includes('.logo--compact .logo-wordmark'));
    assert.equal(declared(hidden, 'display'), 'none', `${file}: a compact lockup keeps the word on a phone`);
    // The mark's own colour keeps the page's ink under a system's palette: dark on black, or light on white.
    const forced = media.filter((b) => b.prelude === '@media (forced-colors: active)').flatMap((b) => b.inner);
    const inked = forced.find((r) => selectors(r.prelude).includes('.logo--ink .logo-mark'));
    assert.ok(inked, `${file}: in forced colours the ink mark keeps the page's colour`);
    assert.equal(declared(inked, 'color'), 'inherit', `${file}: in forced colours the ink mark keeps the page's colour`);
  }
});

await it('RadioGroup draws its hint under the legend, named by the group, before the choices', async () => {
  const view = await mount(
    h(RadioGroup, {
      id: 'to', name: 'to', legend: 'Transfer to', hint: 'They become the owner.', error: 'Choose a person.',
      options: [{ value: 'a', label: 'Ada' }, { value: 'b', label: 'Ben' }],
    }),
  );
  const group = view.container.querySelector('fieldset');
  const [hint, error] = group.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id));
  assert.equal(hint?.textContent, 'They become the owner.');
  assert.equal(error?.textContent, 'Choose a person.');
  same(group.querySelector('legend').nextElementSibling, hint, 'the hint is not directly under the legend');
  assert.ok(group.querySelector('input').closest('label').compareDocumentPosition(hint) & window.Node.DOCUMENT_POSITION_PRECEDING);
  await view.unmount();
});

await it('SyncStatus waits with a mark of its own, takes the application\'s mark, and says each new label once', async () => {
  const { readFileSync } = await import('node:fs');
  const clock = fakeClock();
  const wait = (ms) => clock.tick(ms);
  const status = (state, label, extra) => h(SyncStatus, { state, label, announceAfterMs: 100, onClick: () => {}, ...extra });
  const view = await mount(status('synced', 'Saved'));
  const root = view.container.querySelector('.ekd-sync');
  const mark = () => root.querySelector('.ekd-sync-mark');
  const live = root.querySelector('[role="status"]');
  const said = [];
  const watcher = new window.MutationObserver(() => said.push(live.textContent));
  watcher.observe(live, { childList: true, characterData: true, subtree: true });

  const drawn = new Set();
  for (const state of ['synced', 'syncing', 'error', 'waiting']) {
    await view.rerender(status(state, 'Saved'));
    drawn.add(mark().innerHTML);
  }
  assert.equal(drawn.size, 4, 'two states share a mark, so one of them is carried by colour');
  assert.equal(root.getAttribute('data-state'), 'waiting');
  assert.equal(mark().getAttribute('aria-hidden'), 'true');

  await view.rerender(status('waiting', 'Not yet saved'));
  await wait(100);
  await view.rerender(status('waiting', 'Not yet saved'));
  await view.rerender(status('syncing', 'Not yet saved'));
  await wait(100);
  assert.deepEqual(said, ['Not yet saved'], 'the new label was not said exactly once');

  // The application's own mark stands where the package's did, hidden as it was, and is no part of the name.
  await view.rerender(status('syncing', 'Saving', { mark: h('span', { id: 'own-mark' }, '+') }));
  assert.ok(document.getElementById('own-mark') && mark().contains(document.getElementById('own-mark')), 'the mark is not in the mark\'s cell');
  assert.equal(mark().querySelector('svg'), null, 'the package\'s mark is drawn beside the application\'s');
  assert.equal(mark().getAttribute('aria-hidden'), 'true', 'the application\'s mark is read as part of the name');
  assert.ok(!root.querySelector('.ekd-sync-control').hasAttribute('mark'), 'the prop reached the element');
  watcher.disconnect();
  await view.unmount();
  clock.restore();

  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const file of ['sync-status.css', 'components.css']) {
    const { css, ruleFor, declared, media, selectors, rawTop } = cssRules(strip(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8')));
    assert.ok(rawTop.length);
    assert.equal(declared(ruleFor('.ekd-sync[data-state="waiting"] .ekd-sync-label'), 'font-style'), 'italic', `${file}: the waiting words are not italic`);
    assert.equal(declared(ruleFor('.ekd-sync[data-state="waiting"] .ekd-sync-mark'), 'color'), 'var(--fg-3)', `${file}: the waiting mark is not muted`);
    assert.doesNotMatch(css, /data-state="waiting"\][^{]*\{[^}]*animation/, `${file}: the waiting mark moves`);
    const coarse = media.filter((b) => b.prelude === '@media (pointer: coarse), (max-width: 759px)').flatMap((b) => b.inner)
      .find((r) => selectors(r.prelude).includes('button.ekd-sync-control'));
    assert.equal(declared(coarse, 'min-block-size'), '44px', `${file}: the button is under 44px on a touch screen`);
    assert.equal(declared(coarse, 'min-inline-size'), '44px');
  }
});

await it('A mono text area or line draws an x between two figures as an x', async () => {
  // Fira Code's contextual alternate draws it as a times sign, so a code copied by hand is wrong. Computed through
  // the reset, which turns the feature on for the body: only the control's own declaration of it beats that.
  const { readFileSync } = await import('node:fs');
  for (const sheets of [['reset-only.css', 'form.css'], ['base.css']]) {
    const { window: page } = new JSDOM('<body><textarea class="ekd-field-input" data-mono></textarea><input class="ekd-field-input" data-mono></body>');
    for (const file of sheets) {
      const style = page.document.createElement('style');
      style.textContent = readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8');
      page.document.head.append(style);
    }
    for (const control of ['textarea', 'input']) {
      const computed = page.getComputedStyle(page.document.querySelector(control));
      assert.equal(computed.getPropertyValue('font-feature-settings'), '"ss01", "cv11", "calt" 0', `${sheets.join(' + ')}: contextual alternates are on in a mono ${control}`);
      assert.equal(computed.getPropertyValue('font-family'), 'var(--font-mono)', `${sheets.join(' + ')}: a mono ${control} is not in the mono face`);
    }
    page.close();
  }
});

await it('Every rule that sets the code font draws what was typed, in every sheet', async () => {
  // Fira Code's contextual alternates draw `0x1f` with a times sign and `=>` or `!=` as one sign. The property is one
  // list, so the switch repeats the body's other features rather than dropping them.
  const { readFileSync, readdirSync } = await import('node:fs');
  const css = (file) => readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const reset = cssRules(css('reset-only.css'));
  const inherited = reset.declared(reset.ruleFor('body'), 'font-feature-settings');
  assert.match(inherited, /"calt"$/, 'the body no longer sets the list the code rules repeat');
  const typed = `${inherited} 0`;
  const ELEMENTS = ':where(code, kbd, samp, pre)';
  let found = 0;
  for (const file of readdirSync(new URL('../dist/styles/', import.meta.url)).filter((f) => f.endsWith('.css'))) {
    // Every innermost block, the rules inside @media and @container among them.
    for (const [, prelude, block] of css(file).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = prelude.trim();
      const feature = /font-feature-settings\s*:\s*([^;]+?)\s*(?:;|$)/.exec(block)?.[1];
      if (/--font-mono|monospace/.test(block)) {
        found++;
        assert.equal(feature, typed, `${file}: ${selector} sets the code font and not the switch`);
      } else if (feature !== undefined && selector !== 'body' && selector !== ELEMENTS) {
        assert.fail(`${file}: ${selector} sets font-feature-settings, which would undo the switch on code`);
      }
    }
  }
  assert.ok(found >= 11, `only ${found} rules found: the scan no longer sees the sheets`);
  // The elements themselves, whose face is the browser's own or an application's.
  for (const file of ['reset-only.css', 'base-only.css', 'base.css']) {
    const sheet = cssRules(css(file));
    assert.equal(sheet.declared(sheet.ruleFor(ELEMENTS), 'font-feature-settings'), typed, `${file}: a bare code element is drawn with the joined signs`);
  }
});

await it('A single-line field takes mono when asked, and not otherwise', async () => {
  const { TextField } = await import('../dist/src/components/TextField.js');
  const plain = await mount(h(TextField, { label: 'Title' }));
  assert.ok(!plain.container.querySelector('input').hasAttribute('data-mono'), 'a plain field got the mono face');
  await plain.unmount();
  const mono = await mount(h(TextField, { label: 'Identifier', mono: true }));
  const input = mono.container.querySelector('input');
  assert.ok(input.hasAttribute('data-mono'), 'mono does not reach the input');
  assert.ok(!input.hasAttribute('mono'), 'mono is written to the input as an attribute of its own');
  await mono.unmount();
});

await it('TextArea ruled, numbered and mono: the numbers follow the lines, and are neither read nor copied', async () => {
  const { readFileSync } = await import('node:fs');
  const type = (area, text) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(area, text);
      area.dispatchEvent(new window.Event('input', { bubbles: true }));
    });

  // Unasked, the markup is what it was.
  const plain = await mount(h(TextArea, { name: 'note', label: 'Note', rows: 3 }));
  const bare = plain.container.querySelector('textarea');
  assert.equal(bare.parentElement.className, 'ekd-field');
  for (const name of ['data-ruled', 'data-mono', 'wrap', 'style']) assert.ok(!bare.hasAttribute(name), `a plain text area got ${name}`);
  await plain.unmount();

  const ruled = await mount(h(TextArea, { name: 'note', label: 'Note', rows: 3, ruled: true, mono: true, style: { color: 'red' } }));
  const lined = ruled.container.querySelector('textarea');
  assert.ok(lined.hasAttribute('data-ruled') && lined.hasAttribute('data-mono'));
  assert.equal(lined.getAttribute('rows'), '3');
  assert.equal(lined.style.getPropertyValue('--ekd-area-rows'), '3', 'the rows are not the least height of an area that grows');
  assert.equal(lined.style.color, 'red', 'the application\'s style was dropped');
  assert.ok(!ruled.container.querySelector('.ekd-field-numbers') && !lined.hasAttribute('wrap'));
  await ruled.unmount();

  // A value that is there at first is numbered at first, past the rows asked for.
  const given = await mount(h(TextArea, { name: 'codes', label: 'Recovery codes', numbered: true, defaultValue: 'a\nb\nc\nd' }));
  assert.equal(given.container.querySelector('.ekd-field-numbers').children.length, 4, 'the first value is not counted');
  assert.equal(given.container.querySelector('textarea').getAttribute('rows'), '4');
  // A numbered area sizes itself, so its rows are its least height whether or not it is ruled.
  assert.equal(given.container.querySelector('textarea').style.getPropertyValue('--ekd-area-rows'), '4', 'a numbered area has no least height of its own');
  await given.unmount();
  // The sideways scrollbar of a long line takes height of its own below the last one, where it would otherwise cover
  // that line and let the area scroll off its numbers (WebKit and classic scrollbars: 10 to 15px).
  for (const file of ['form.css', 'components.css']) {
    const { ruleFor, declared } = cssRules(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''));
    const numbered = ruleFor('.ekd-field-numbered > textarea.ekd-field-input');
    assert.equal(declared(numbered, 'field-sizing'), 'content', `${file}: a numbered area's scrollbar is drawn over its last line`);
    assert.equal(declared(numbered, 'min-block-size'), 'calc(var(--ekd-area-rows) * var(--ekd-area-line) + 2 * var(--sp-1))', `${file}: a numbered area that sizes itself loses its rows`);
  }

  let seen = '';
  const view = await mount(h(TextArea, { id: 'codes', name: 'codes', label: 'Recovery codes', rows: 3, numbered: true, defaultValue: 'a\nb', onChange: (e) => { seen = e.target.value; } }));
  const area = view.container.querySelector('textarea');
  const gutter = view.container.querySelector('.ekd-field-numbers');
  assert.equal(area.parentElement.className, 'ekd-field-numbered');
  same(area.previousElementSibling, gutter, 'the numbers are not at the start of the lines');
  assert.equal(gutter.getAttribute('aria-hidden'), 'true');
  // Drawn by the stylesheet's counter, so there is no text to select, copy or find.
  assert.equal(gutter.textContent, '', 'the numbers are text, which a selection copies');
  assert.equal(area.getAttribute('wrap'), 'off', 'a wrapped line would take two lines for one number');
  assert.equal(gutter.children.length, 3);
  assert.equal(area.getAttribute('rows'), '3');
  await type(area, 'a\nb\nc\nd\ne');
  assert.equal(seen, 'a\nb\nc\nd\ne', 'the application\'s onChange was lost');
  assert.equal(gutter.children.length, 5, 'the numbers did not follow the lines typed');
  assert.equal(area.getAttribute('rows'), '5', 'the area scrolls under numbers that do not');
  await type(area, 'a');
  assert.equal(gutter.children.length, 3);
  await view.rerender(h(TextArea, { id: 'codes', name: 'codes', label: 'Recovery codes', numbered: true, readOnly: true, value: '1\n2\n3\n4', onChange: () => {} }));
  assert.equal(view.container.querySelector('.ekd-field-numbers').children.length, 4, 'a controlled value is not counted');
  assert.equal(view.container.querySelector('label').getAttribute('for'), 'codes');
  await view.unmount();

  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const file of ['form.css', 'components.css']) {
    const { ruleFor, declared, media, selectors } = cssRules(strip(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8')));
    const lines = ruleFor('textarea.ekd-field-input[data-ruled]');
    assert.equal(declared(lines, 'field-sizing'), 'content', `${file}: a ruled area does not grow`);
    assert.equal(declared(lines, 'background-attachment'), 'local', `${file}: the rules do not scroll with the words`);
    assert.equal(declared(lines, 'background-clip'), 'content-box, border-box');
    assert.equal(declared(lines, 'resize'), 'none');
    assert.match(declared(lines, 'background-image'), /repeating-linear-gradient\([^;]*var\(--rule\)/);
    const number = ruleFor('.ekd-field-numbers > span::before');
    assert.equal(declared(number, 'content'), 'counter(ekd-line)', `${file}: the numbers are not generated`);
    const column = ruleFor('.ekd-field-numbers');
    assert.equal(declared(column, 'user-select'), 'none', `${file}: the numbers can be selected`);
    assert.equal(declared(column, 'color'), 'var(--burgundy)');
    for (const ground of ['dialog .ekd-field-numbers', '[popover] .ekd-field-numbers']) {
      assert.equal(declared(ruleFor(ground), 'color'), 'var(--fg-2)', `${file}: ${ground} is red on a raised ground, where it is 4.27:1`);
    }
    assert.equal(declared(ruleFor('.ekd-field-numbered:focus-within'), 'border-color'), 'var(--accent)', `${file}: the shared box shows no focus`);
    assert.match(declared(ruleFor('.ekd-field-numbered:focus-within'), 'outline'), /var\(--accent\)/);
    assert.equal(declared(ruleFor('.ekd-field-numbered:has(> [aria-invalid="true"])'), 'border-color'), 'var(--danger)');
    const mono = ruleFor('textarea.ekd-field-input[data-mono]');
    assert.equal(declared(mono, 'font-family'), 'var(--font-mono)');
    assert.equal(declared(mono, 'font-variant-numeric'), 'slashed-zero');
    const forced = media.filter((b) => b.prelude === '@media (forced-colors: active)').flatMap((b) => b.inner);
    const marked = forced.find((r) => selectors(r.prelude).includes('.ekd-field-numbered:has(> [aria-invalid="true"])'));
    assert.equal(declared(marked, 'border-width'), '2px', `${file}: in forced colours an invalid numbered area differs by hue alone`);
    // The line is the prose line at 17px, for the area and for the numbers beside it.
    assert.equal(declared(ruleFor('.ekd-field-numbered'), '--ekd-area-line'), 'calc(var(--fs-md) * var(--lh-prose))', `${file}: the line is not the prose line`);
    // The column is set in the area's own face, so its baseline is the words'; only the figure is in the serif.
    assert.equal(declared(column, 'font-family'), 'var(--font-sans)', `${file}: the numbers stand on a baseline of their own`);
    assert.equal(declared(column, 'font-size'), 'var(--fs-md)');
    const monoColumn = ruleFor('.ekd-field-numbered:has(> [data-mono]) > .ekd-field-numbers');
    assert.equal(declared(monoColumn, 'font-family'), 'var(--font-mono)');
    assert.equal(declared(monoColumn, 'font-size'), 'var(--fs-base)');
    assert.equal(declared(number, 'font-family'), 'var(--font-serif)');
    assert.equal(declared(number, 'font-size'), 'var(--fs-base)');
    // Read-only, as the prototype draws it: no writing lines (the read-only ground clears them, so no rule may put
    // them back), no box, and a dashed rule under the words, in the ruled area and in the numbered one.
    assert.equal(declared(column, 'font-variant-numeric'), 'oldstyle-nums tabular-nums');
    for (const selector of ['textarea.ekd-field-input[data-ruled][readonly]:not(:disabled)', '.ekd-field-numbered > textarea.ekd-field-input[readonly]:not(:disabled)']) {
      const written = ruleFor(selector);
      assert.equal(declared(written, 'border-color'), 'transparent', `${file}: ${selector} keeps a box`);
      assert.equal(declared(written, 'border-block-end'), '1px dashed var(--rule-control)', `${file}: ${selector} has no rule under it`);
      assert.equal(declared(written, 'padding-inline'), '0');
      assert.equal(declared(written, 'background-image'), undefined, `${file}: ${selector} draws writing lines the prototype does not`);
    }
  }
});

// --- The segmented control (slice D9) ----------------------------------------
const ROLES = [{ value: 'editor', label: 'Editor' }, { value: 'viewer', label: 'Viewer' }, { value: 'owner', label: 'Owner', disabled: true }];

await it('RadioGroup look="segmented" is the same native radios drawn as one bar, and a group not asking for it is unchanged', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const base = { id: 'role', name: 'role', legend: 'Role', options: ROLES };
  const listed = renderToStaticMarkup(h(RadioGroup, base));
  assert.ok(!/ekd-segment|data-size|sr-only/.test(listed), `a group that asked for nothing writes the bar's markup: ${listed}`);
  assert.equal(renderToStaticMarkup(h(RadioGroup, { ...base, look: 'list', size: 'small', fill: true })), listed);

  const chosen = [];
  const view = await mount(h('form', null, h(RadioGroup, { ...base, look: 'segmented', defaultValue: 'editor', hint: 'Who may write.', onChange: (v) => chosen.push(v) })));
  const group = view.container.querySelector('fieldset');
  assert.equal(group.querySelector('legend').textContent, 'Role');
  assert.equal(group.querySelector('legend').className, 'ekd-choice-legend');
  assert.equal(document.getElementById(group.getAttribute('aria-describedby')).textContent, 'Who may write.');
  const radios = [...group.querySelectorAll('.ekd-segmented > label.ekd-segment > input[type="radio"].ekd-segment-input')];
  assert.deepEqual(
    radios.map((r) => [r.id, r.name, r.value, r.checked, r.disabled]),
    [['role', 'role', 'editor', true, false], ['role-1', 'role', 'viewer', false, false], ['role-2', 'role', 'owner', false, true]],
  );
  assert.deepEqual(radios.map((r) => r.closest('label').textContent), ['Editor', 'Viewer', 'Owner']);
  for (const radio of radios) assert.ok(radio.nextElementSibling?.matches('.ekd-segment-face'), 'the face does not follow its radio, so no rule can draw it chosen');
  // The drawing and the word are one box: the face's middle column. Loose in the face they would share it badly.
  for (const radio of radios) {
    const parts = [...radio.nextElementSibling.children];
    assert.ok(parts.length === 1 && parts[0].matches('.ekd-segment-content'), 'a face holds something other than its one content box');
  }
  assert.equal(group.querySelector('.ekd-segmented').getAttribute('data-size'), null);
  await act(async () => radios[1].closest('label').click());
  assert.deepEqual(chosen, ['viewer'], 'a press on the segment did not choose it');
  assert.equal(new window.FormData(view.container.querySelector('form')).get('role'), 'viewer');
  await view.unmount();

  const compact = await mount(h(RadioGroup, { ...base, look: 'segmented', size: 'small', fill: true, legendHidden: true, value: 'viewer', onChange: () => {}, error: 'Choose a role.' }));
  const bar = compact.container.querySelector('.ekd-segmented');
  assert.equal(bar.getAttribute('data-size'), 'small');
  assert.ok(bar.classList.contains('ekd-segmented--fill'));
  assert.equal(compact.container.querySelector('legend').className, 'ekd-choice-legend sr-only', 'a hidden name is not left to a screen reader');
  assert.equal(compact.container.querySelector('legend').textContent, 'Role');
  assert.deepEqual([...bar.querySelectorAll('input')].map((r) => r.checked), [false, true, false]);
  assert.ok(compact.container.querySelector('fieldset').hasAttribute('data-invalid'));
  assert.ok(compact.container.querySelector('.ekd-field-error'));
  await compact.unmount();
});

const ALIGN = [
  { value: 'start', label: 'Align start', icon: h(SearchIcon), iconOnly: true },
  { value: 'end', label: 'Align end', icon: h(TrashIcon), iconOnly: true },
  { value: 'both', label: 'Both', icon: h(SearchIcon) },
  { value: 'none', label: 'None', iconOnly: true },
];

await it('An icon-only segment keeps its word for a screen reader, and a tooltip shows it', async () => {
  const view = await mount(h(RadioGroup, { name: 'align', legend: 'Alignment', look: 'segmented', options: ALIGN }));
  const [start, , both, none] = view.container.querySelectorAll('label.ekd-segment');
  assert.equal(start.querySelector('.sr-only')?.textContent, 'Align start', 'the word is not left to a screen reader');
  assert.equal(start.querySelector('.ekd-segment-icon').getAttribute('aria-hidden'), 'true');
  assert.ok(start.parentElement.classList.contains('ekd-tooltip'), 'a drawing with no word has no tooltip');
  assert.equal(start.parentElement.querySelector('[role="tooltip"]').textContent, 'Align start');
  assert.ok(start.hasAttribute('data-glyph-only'));
  assert.equal(start.querySelector('input').getAttribute('aria-describedby'), null, 'the name would be read twice');
  // A word beside its drawing is a word: no tooltip, and it is drawn.
  assert.equal(both.parentElement.className, 'ekd-segmented');
  assert.equal(both.querySelector('.ekd-segment-word')?.textContent, 'Both');
  assert.equal(both.querySelector('.sr-only'), null);
  // `iconOnly` with no drawing would be an empty segment.
  assert.equal(none.querySelector('.ekd-segment-word')?.textContent, 'None', 'a segment with no drawing lost its word');
  assert.equal(none.parentElement.className, 'ekd-segmented');
  await view.unmount();
});

await it('A finger held on an icon-only segment shows its name and chooses nothing, and a tap chooses', async () => {
  const clock = fakeClock();
  const chosen = [];
  const view = await mount(h(RadioGroup, { name: 'align', legend: 'Alignment', look: 'segmented', options: ALIGN, onChange: (v) => chosen.push(v) }));
  try {
    const segment = view.container.querySelector('label.ekd-segment');
    const wrapper = segment.parentElement;
    const face = segment.querySelector('.ekd-segment-face');
    const { pointer, click } = fingers();
    assert.ok(wrapper.hasAttribute('data-wordless'), 'the stylesheet is not told to keep the phone\'s own long press off');
    await pointer(face, 'pointerdown');
    await clock.tick(500);
    assert.ok(wrapper.hasAttribute('data-open'), 'a long press did not show the segment\'s name');
    await pointer(face, 'pointerup');
    await clock.tick(100);
    await click(face);
    assert.deepEqual(chosen, [], 'lifting the finger after a long press chose the segment');
    assert.equal(segment.querySelector('input').checked, false);
    await clock.tick(1000);
    await pointer(face, 'pointerdown');
    await clock.tick(100);
    await pointer(face, 'pointerup');
    await click(face);
    assert.deepEqual(chosen, ['start'], 'a tap did not choose');
  } finally {
    await view.unmount();
    clock.restore();
  }
});

await it('The segmented bar has the prototype\'s sizes and Domico\'s colours, changes its thumb by a fade, and has 44px targets by touch', async () => {
  const { readFileSync } = await import('node:fs');
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const file of ['form.css', 'components.css']) {
    const { ruleFor, declared, media, selectors } = cssRules(strip(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8')));
    const value = (selector, property) => declared(ruleFor(selector), property);
    const has = (selector, expected) => {
      for (const [property, wanted] of Object.entries(expected)) assert.equal(value(selector, property), wanted, `${file}: ${selector} { ${property} }`);
    };
    has('.ekd-segmented', { background: 'var(--bg-inset)', border: '1px solid var(--rule)', 'border-radius': 'var(--radius-md)', 'padding-inline': '1px' });
    // The target is the label, over the track's own border: face and 4px, which is /4's 44px by touch.
    has('.ekd-segment', { 'margin-block': '-1px', 'padding-block': '2px', position: 'relative' });
    has('.ekd-segment-input', { position: 'absolute', inset: '0', opacity: '0', 'pointer-events': 'none' });
    has('.ekd-segment-face', {
      'min-block-size': '36px', 'font-size': 'var(--fs-base)', 'font-weight': 'var(--fw-medium)',
      color: 'var(--fg-2)', border: '1px solid transparent', 'border-radius': 'var(--radius-sm)',
    });
    assert.equal(value('.ekd-segmented[data-size="medium"] .ekd-segment-face', 'min-block-size'), '28px');
    assert.equal(value('.ekd-segmented[data-size="small"] .ekd-segment-face', 'min-block-size'), '26px');
    has('.ekd-segment-input:checked + .ekd-segment-face', { background: 'var(--bg-raised)', 'border-color': 'var(--rule-control)', 'box-shadow': 'var(--shadow-1)', color: 'var(--fg-1)' });
    has('.ekd-segment-input:focus-visible + .ekd-segment-face', { outline: '2px solid var(--accent)' });
    // Short of room, the words are served first: a segment is padding, words, padding in the bar's own columns, and the
    // browser gives the `fr` columns only what the middle ones leave. Inside the middle one the drawing gives way ten
    // thousand times as fast as the word, and a word breaks only in a box narrower than itself.
    has('.ekd-segmented', { display: 'grid', 'grid-auto-flow': 'column', 'grid-auto-columns': 'minmax(1px, 1fr) minmax(0, max-content) minmax(1px, 1fr)' });
    assert.equal(value('.ekd-segmented[data-size]', 'display'), 'inline-grid', `${file}: a sized bar does not share its room`);
    for (const selector of ['.ekd-segment', '.ekd-segmented > .ekd-tooltip']) has(selector, { display: 'grid', 'grid-column': 'span 3', 'grid-template-columns': 'subgrid' });
    has('.ekd-tooltip > .ekd-segment', { 'grid-column': '1 / -1' });
    has('.ekd-segment-face', { display: 'grid', 'grid-column': '1 / -1', 'grid-template-columns': 'subgrid' });
    has('.ekd-segment-face::before', { content: '""', 'grid-column': '1', 'inline-size': 'var(--sp-3)' });
    has('.ekd-segment-face::after', { content: '""', 'grid-column': '3', 'inline-size': 'var(--sp-3)' });
    has('.ekd-segment-content', { display: 'flex', 'grid-column': '2', 'min-inline-size': '0' });
    assert.equal(value('.ekd-segment-face', 'padding-inline'), undefined, `${file}: padding that cannot give way`);
    assert.equal(value('.ekd-segment-face', 'gap'), undefined, `${file}: a gap that cannot give way`);
    has('.ekd-segment-icon', { flex: '0 10000 22px', 'min-inline-size': '0', container: 'ekd-segment-icon / inline-size' });
    has('.ekd-segment[data-glyph-only] .ekd-segment-icon', { flex: 'none', 'inline-size': '16px', 'container-type': 'normal' });
    has('.ekd-segment-word', { 'min-inline-size': '0', 'overflow-wrap': 'break-word' });
    assert.equal(value('.ekd-segment-word', 'flex'), undefined, `${file}: the word shrinks at the same rate as ever: 1`);
    const fade = value('.ekd-segment-face', 'transition');
    assert.ok(fade.includes('background-color var(--dur-fast)') && !/transform|left|translate|inset|all/.test(fade), `${file}: the thumb does not change by a fade alone: ${fade}`);
    const within = (prelude, selector, property) => {
      const rules = media.filter((b) => b.prelude === prelude).flatMap((b) => b.inner);
      const rule = rules.find((r) => selectors(r.prelude).includes(selector) && declared(r, property) !== undefined);
      return rule && declared(rule, property);
    };
    const TOUCH = '@media (pointer: coarse), (max-width: 759px)';
    for (const size of ['', '[data-size="medium"]', '[data-size="small"]']) {
      assert.equal(within(TOUCH, `.ekd-segmented${size} .ekd-segment-face`, 'min-block-size'), '40px', `${file}: a segment of size ${size || 'large'} is under 44px by touch`);
    }
    // 42px and the face's two 1px lines, with no padding to be squeezed out of it.
    assert.equal(within(TOUCH, '.ekd-segment[data-glyph-only] .ekd-segment-content', 'min-inline-size'), '42px', `${file}: a drawing alone is under 44px wide by touch`);
    assert.equal(within(TOUCH, '.ekd-segment[data-glyph-only] .ekd-segment-face::before', 'inline-size'), '0', file);
    assert.equal(within('@media (prefers-reduced-motion: reduce)', '.ekd-segment-face', 'transition'), 'none');
    assert.equal(within('@media (forced-colors: active)', '.ekd-segment-input:checked + .ekd-segment-face', 'background'), 'Highlight', `${file}: in forced colours the chosen segment is not told apart`);
    assert.equal(within('@media (forced-colors: active)', '.ekd-segment-input:checked + .ekd-segment-face', 'color'), 'HighlightText');
    // The chosen face keeps its own colours there, so its ring is told which system colour to take.
    assert.equal(within('@media (forced-colors: active)', '.ekd-segment-input:focus-visible + .ekd-segment-face', 'outline-color'), 'CanvasText', `${file}: in forced colours the chosen segment's ring keeps the page's accent`);
    // A drawing in less than its own room is not drawn at all, rather than cut.
    assert.equal(within('@container ekd-segment-icon (max-width: 1.2em)', '.ekd-segment-icon > svg', 'display'), 'none', `${file}: a squeezed drawing is cut`);
    // A narrow bar that fills draws its drawings closer, then leaves out together the ones beside a word.
    assert.equal(within('@container (max-width: 16rem)', '.ekd-segment-icon', 'flex-basis'), '20px', file);
    assert.equal(within('@container (max-width: 13.5rem)', '.ekd-segment:not([data-glyph-only]) .ekd-segment-icon', 'display'), 'none', file);
  }
  // The phone's selection and callout are kept off a wordless segment as off a wordless button.
  for (const file of ['tooltip.css', 'components.css']) {
    const sheet = strip(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8'));
    assert.match(sheet, /\.ekd-tooltip\[data-wordless\] > :is\(button, \[role="button"\], \.ekd-button, \.ekd-segment\)/, file);
    // A listbox with its label hidden stands one element further in.
    assert.match(sheet, /\.ekd-tooltip\[data-wordless\] > \.ekd-listbox-bare > :is\(\.ekd-listbox, \.ekd-quiet-trigger\)/, file);
  }
});

await it('A quiet trigger is a button with its words and one glyph, passes on what a button takes, and is what a quiet listbox is drawn with', async () => {
  const { Listbox } = await import('../dist/src/components/index.js');
  const pressed = [];
  const ref = { current: null };
  const view = await mount(h('form', { onSubmit: () => pressed.push('sent') },
    h(QuietTrigger, { ref, id: 'due', className: 'own', 'aria-label': 'No due date, task 4', 'aria-expanded': false, onClick: () => pressed.push('due') }, 'No due date'),
    h(Listbox, { label: 'Status', labelHidden: true, variant: 'quiet', className: 'own', value: 'a', onChange: () => {}, options: [{ value: 'a', label: 'To do' }] })));
  const [due, status] = view.container.querySelectorAll('.ekd-quiet-trigger');
  same(ref.current, due, 'the ref is not the button');
  assert.equal(due.type, 'button', 'it sends the form it stands in');
  assert.equal(due.getAttribute('aria-label'), 'No due date, task 4');
  assert.equal(due.textContent, 'No due date', 'the glyph has words');
  assert.equal(status.getAttribute('role'), 'combobox', 'the quiet box is not the quiet trigger');
  const shape = (button) => [button.className, ...[...button.children].map((child) => `${child.tagName.toLowerCase()} ${child.getAttribute('class')}`)];
  assert.deepEqual(shape(status), shape(due), 'the two are drawn as different things');
  assert.equal(due.querySelector('svg').getAttribute('aria-hidden'), 'true');
  await act(async () => due.click());
  assert.deepEqual(pressed, ['due']);
  await view.unmount();
});

await it('A listbox is one button whatever its variant, and keeps focus, its ref and an open list as that changes', async () => {
  const { Listbox } = await import('../dist/src/components/index.js');
  const ref = { current: null };
  const drawn = (variant) => h(Listbox, { ref, label: 'Status', labelHidden: true, variant, value: 'a', onChange: () => {}, options: [{ value: 'a', label: 'To do' }] });
  const view = await mount(drawn('compact'));
  const button = view.container.querySelector('button');
  button.focus();
  await act(async () => button.click());
  for (const variant of ['quiet', 'field', 'quiet', 'compact']) {
    await view.rerender(drawn(variant));
    same(view.container.querySelector('button'), button, `${variant}: the button is another one`);
    same(ref.current, button, `${variant}: the ref holds a button that is not on the page`);
    same(document.activeElement, button, `${variant}: focus is lost`);
    assert.equal(button.getAttribute('aria-expanded'), 'true', `${variant}: the list closed`);
  }
  await view.unmount();
});

// --- The listbox (slice D9) --------------------------------------------------
const LANGUAGES = [
  { value: 'el', label: 'Greek' },
  { value: 'en', label: 'English' },
  { value: 'de', label: 'German', disabled: true },
  { value: 'es', label: 'Spanish' },
  { value: 'sv', label: 'Swedish' },
];

/** A `Listbox` the application controls, mounted, with what it was told and the parts a case reads. */
async function listbox(props = {}, around = (el) => el) {
  const { Listbox } = await import('../dist/src/components/index.js');
  const chosen = [];
  const outer = [];
  function Held() {
    const [value, setValue] = React.useState(props.value ?? 'en');
    return h('div', { onKeyDown: (event) => outer.push(event.key) },
      around(h(Listbox, { id: 'lang', label: 'Language', options: LANGUAGES, ...props, value, onChange: (next) => { chosen.push(next); setValue(next); } })));
  }
  const view = await mount(h(Held));
  const button = view.container.querySelector('[role="combobox"]');
  const list = view.container.querySelector('[role="listbox"]');
  const surface = list.closest('.ekd-option-list');
  const rows = () => [...list.querySelectorAll('[role="option"]')];
  const active = () => {
    const id = button.getAttribute('aria-activedescendant');
    return id == null ? null : document.getElementById(id)?.querySelector('.ekd-option-label')?.textContent ?? `no element ${id}`;
  };
  const open = () => button.getAttribute('aria-expanded') === 'true';
  const press = async (key, init = {}) => {
    let event;
    await act(async () => { event = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }); button.dispatchEvent(event); });
    return event;
  };
  return { ...view, button, list, surface, rows, active, open, press, chosen, outer };
}

await it('Listbox is a combobox named by its label, showing the chosen value, with its list in the page and closed', async () => {
  const box = await listbox({ hint: 'The document\'s language.', error: 'Choose one.' });
  assert.equal(box.button.tagName, 'BUTTON');
  assert.equal(box.button.type, 'button');
  assert.equal(box.button.id, 'lang');
  assert.equal(box.container.querySelector('label').htmlFor, 'lang');
  assert.equal(box.container.querySelector('label').textContent, 'Language');
  assert.equal(box.button.getAttribute('aria-haspopup'), 'listbox');
  assert.equal(box.button.getAttribute('aria-expanded'), 'false');
  assert.equal(box.button.getAttribute('aria-controls'), box.list.id);
  assert.equal(box.button.getAttribute('aria-activedescendant'), null);
  assert.equal(box.button.getAttribute('aria-invalid'), 'true');
  assert.deepEqual(box.button.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent), ['The document\'s language.', 'Choose one.']);
  assert.equal(box.button.textContent, 'English');
  assert.equal(box.list.getAttribute('aria-label'), 'Language');
  assert.equal(box.list.getAttribute('tabindex'), '-1', 'a list that scrolls would be a Tab stop');
  assert.equal(box.surface.getAttribute('popover'), 'manual');
  assert.ok(!box.surface.hasAttribute('data-open'));
  assert.deepEqual(box.rows().map((row) => [row.textContent, row.getAttribute('aria-selected'), row.getAttribute('aria-disabled')]),
    [['Greek', 'false', null], ['English', 'true', null], ['German', 'false', 'true'], ['Spanish', 'false', null], ['Swedish', 'false', null]]);
  assert.deepEqual(box.rows().map((row) => row.querySelector('.ekd-listbox-tick') != null), [false, true, false, false, false], 'the tick is not on the chosen row alone');
  assert.equal(box.container.querySelector('.ekd-listbox-tick').getAttribute('aria-hidden'), 'true');
  await box.unmount();

  const bare = await listbox({ labelHidden: true, value: 'zz', variant: 'quiet' });
  assert.equal(bare.container.querySelector('label'), null);
  assert.equal(bare.button.getAttribute('aria-label'), 'Language');
  assert.equal(bare.button.textContent, '', 'a value that is no option was drawn as one');
  assert.equal(bare.button.getAttribute('data-variant'), 'quiet');
  assert.ok(!bare.button.classList.contains('ekd-field-input'), 'a quiet box is drawn as a form field');
  assert.equal(bare.button.getAttribute('aria-describedby'), null);
  await bare.unmount();
});

await it('Listbox takes the authoring practice\'s keys: arrows, Home, End and Page keys move, Enter and Space choose, Escape and Tab leave', async () => {
  const box = await listbox();
  const { press, button } = box;
  await act(async () => button.focus());
  for (const [key, at] of [['ArrowDown', 'English'], ['ArrowUp', 'English'], ['Enter', 'English'], [' ', 'English'], ['Home', 'Greek'], ['End', 'Swedish']]) {
    const event = await press(key);
    assert.ok(box.open(), `${JSON.stringify(key)} did not open the list`);
    assert.ok(event.defaultPrevented, `${JSON.stringify(key)} kept its default action`);
    assert.equal(box.active(), at, `${JSON.stringify(key)} opened on the wrong option`);
    assert.ok(box.surface.hasAttribute('data-open'));
    await press('Escape');
    assert.ok(!box.open());
  }
  assert.deepEqual(box.chosen, [], 'opening and leaving chose something');

  await press('ArrowDown');
  await press('ArrowDown');
  assert.equal(box.active(), 'Spanish', 'the disabled option was not passed over');
  assert.equal(box.rows()[3].hasAttribute('data-active'), true);
  assert.equal(box.rows()[1].getAttribute('aria-selected'), 'true', 'moving changed what is chosen');
  await press('ArrowDown');
  await press('ArrowDown');
  assert.equal(box.active(), 'Swedish', 'the list wrapped past its end');
  await press('Home');
  assert.equal(box.active(), 'Greek');
  await press('ArrowUp');
  assert.equal(box.active(), 'Greek', 'the list wrapped past its start');
  await press('PageDown');
  assert.equal(box.active(), 'Swedish');
  await press('PageUp');
  assert.equal(box.active(), 'Greek');
  await press('End');
  assert.equal(box.active(), 'Swedish');
  const entered = await press('Enter');
  assert.ok(entered.defaultPrevented);
  assert.ok(!box.open());
  assert.deepEqual(box.chosen, ['sv']);
  assert.equal(button.textContent, 'Swedish');
  assert.equal(button.getAttribute('aria-activedescendant'), null);
  same(document.activeElement, button, 'focus left the box');

  // Enter on what is already chosen says nothing new.
  await press('Enter');
  await press('Enter');
  assert.deepEqual(box.chosen, ['sv']);
  await press('ArrowDown');
  await press('Home');
  await press(' ');
  assert.deepEqual(box.chosen, ['sv', 'el'], 'Space did not choose');
  await press('ArrowDown', { altKey: true });
  assert.ok(box.open(), 'Alt and Down did not open the list');
  await press('ArrowDown');
  await press('ArrowUp', { altKey: true });
  assert.ok(!box.open());
  assert.deepEqual(box.chosen, ['sv', 'el', 'en'], 'Alt and Up did not choose and close');

  await press('ArrowDown');
  await press('ArrowDown');
  const tab = await press('Tab');
  assert.ok(!tab.defaultPrevented, 'Tab was taken from the page');
  assert.ok(!box.open());
  assert.equal(box.chosen.length, 3, 'Tab chose the highlighted option');

  // Escape is the list's while it is open, and the dialog's or the panel's once it is not.
  await press('ArrowDown');
  box.outer.length = 0;
  const closing = await press('Escape');
  assert.ok(closing.defaultPrevented, 'Escape would close an enclosing dialog with the list');
  assert.deepEqual(box.outer, [], 'Escape reached what holds the list');
  const again = await press('Escape');
  assert.ok(!again.defaultPrevented);
  assert.deepEqual(box.outer, ['Escape'], 'Escape on a closed box never reaches what holds it');
  // Left and Right are a toolbar's while it is closed and nobody's while it is open.
  assert.ok(!(await press('ArrowRight')).defaultPrevented);
  await press('ArrowDown');
  assert.ok((await press('ArrowRight')).defaultPrevented);
  assert.ok((await press('ArrowLeft')).defaultPrevented);
  await press('Escape');
  // A chord is the browser's.
  for (const init of [{ ctrlKey: true }, { metaKey: true }]) {
    assert.ok(!(await press('f', init)).defaultPrevented);
    assert.ok(!(await press('ArrowDown', init)).defaultPrevented);
    assert.ok(!box.open());
  }
  // Of Alt's chords, Down alone opens a closed box.
  for (const key of ['Enter', ' ', 'Home', 'End', 'ArrowUp']) {
    assert.ok(!(await press(key, { altKey: true })).defaultPrevented, `Alt and ${JSON.stringify(key)} was taken from the page`);
    assert.ok(!box.open(), `Alt and ${JSON.stringify(key)} opened the list`);
  }
  let released;
  await act(async () => { released = new window.KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true }); button.dispatchEvent(released); });
  assert.ok(released.defaultPrevented, 'an engine that presses on the release of Space would open the list again');
  await box.unmount();
});

await it('Listbox type-ahead moves among the options by what is typed, and chooses nothing by itself', async () => {
  const clock = fakeClock();
  // Chosen is not the one the letters below end on: a highlight that falls back to the chosen one would then look like
  // one that stayed.
  const box = await listbox({ value: 'en' });
  try {
    await box.press('s');
    assert.ok(box.open(), 'a letter did not open the list');
    assert.equal(box.active(), 'Spanish');
    // The same letter again goes round the options that start with it.
    await box.press('s');
    assert.equal(box.active(), 'Swedish');
    await box.press('s');
    assert.equal(box.active(), 'Spanish');
    await clock.tick(500);
    // Letters typed together are one word, and a space among them is part of it.
    await box.press('s');
    await box.press('w');
    assert.equal(box.active(), 'Swedish');
    await box.press(' ');
    assert.ok(box.open(), 'a space in a word chose the option');
    await clock.tick(500);
    await box.press('g');
    assert.equal(box.active(), 'Greek', 'a disabled option was matched, or the word was not begun afresh');
    // The next one in the list that starts with it is disabled.
    await box.press('g');
    assert.equal(box.active(), 'Greek', 'type-ahead moved to a disabled option');
    await box.press('q');
    assert.equal(box.active(), 'Greek', 'a letter that matches nothing moved the highlight');
    assert.deepEqual(box.chosen, []);
  } finally {
    await box.unmount();
    clock.restore();
  }
});

await it('Listbox opens and chooses by a press, highlights under the pointer, and closes on a press outside or on leaving', async () => {
  const box = await listbox({}, (el) => h('div', null, el, h('button', { id: 'elsewhere' }, 'Elsewhere')));
  const elsewhere = document.getElementById('elsewhere');
  const click = (target) => act(async () => target.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true })));
  const point = async (target, type, init = {}) => {
    const event = new window.PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 1, ...init });
    await act(async () => { target.dispatchEvent(event); });
    return event;
  };
  await click(box.button);
  assert.ok(box.open());
  same(document.activeElement, box.button, 'a press did not leave focus on the box, so no key reaches it');
  assert.equal(box.active(), 'English');
  await click(box.button);
  assert.ok(!box.open(), 'a second press did not close the list');

  await click(box.button);
  assert.ok((await point(box.rows()[0], 'pointerdown')).defaultPrevented, 'a press on a row would move focus out of the box');
  await point(box.rows()[3], 'pointermove');
  assert.equal(box.active(), 'Spanish');
  await point(box.rows()[2], 'pointermove');
  assert.equal(box.active(), 'Spanish', 'the pointer highlighted a disabled option');
  await click(box.rows()[2]);
  assert.ok(box.open(), 'a press on a disabled option closed the list');
  assert.deepEqual(box.chosen, []);
  await click(box.rows()[3]);
  assert.ok(!box.open());
  assert.deepEqual(box.chosen, ['es']);

  await click(box.button);
  await point(box.surface, 'pointerdown');
  assert.ok(box.open(), 'a press on the list itself closed it');
  await point(elsewhere, 'pointerdown');
  assert.ok(!box.open(), 'a press outside left the list open');
  await click(box.button);
  const label = box.container.querySelector('label');
  let down;
  await act(async () => { down = new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }); label.dispatchEvent(down); });
  assert.ok(down.defaultPrevented, 'a press on the box\'s own label would close the list and open it again');
  assert.ok(box.open());
  await act(async () => elsewhere.focus());
  assert.ok(!box.open(), 'the list stayed open after focus left');
  await box.unmount();

  const off = await listbox({ disabled: true });
  assert.ok(off.button.disabled);
  await off.unmount();
});

await it('A listbox value drawn as a glyph keeps its name for a screen reader, and under a tooltip is named once', async () => {
  const options = [{ value: 'solid', label: 'Solid', icon: h(SearchIcon) }, { value: 'dashed', label: 'Dashed', icon: h(TrashIcon) }];
  const box = await listbox(
    { options, value: 'dashed', valueAs: 'icon', variant: 'quiet', labelHidden: true, label: 'Line style' },
    (el) => h(Tooltip, { content: 'Line style' }, el),
  );
  const value = box.button.querySelector('.ekd-quiet-trigger-words');
  assert.equal(value.querySelector('.sr-only')?.textContent, 'Dashed', 'a glyph has no name');
  assert.equal(value.querySelector('[aria-hidden="true"] svg') != null, true);
  assert.equal(box.button.textContent, 'Dashed');
  same(box.button.parentElement.parentElement, box.container.querySelector('.ekd-tooltip'), 'the box is not the tooltip\'s control, so no long press finds it');
  assert.equal(box.button.parentElement.className, 'ekd-listbox-bare', 'the tooltip\'s control stands in something that takes room');
  assert.equal(box.button.getAttribute('aria-describedby'), null, 'the name would be read twice');
  assert.deepEqual(box.rows().map((row) => [row.querySelector('.ekd-option-label').textContent, row.querySelector('.ekd-option-icon') != null]), [['Solid', true], ['Dashed', true]]);
  assert.ok(box.container.querySelector('.ekd-tooltip').hasAttribute('data-wordless'), 'a glyph box gets no long press');
  await box.press('ArrowDown');
  await box.press('ArrowUp');
  await box.press('Enter');
  assert.deepEqual(box.chosen, ['solid']);
  await box.unmount();

  const worded = await listbox({}, (el) => h(Tooltip, { content: 'The language of the whole document' }, el));
  assert.equal(worded.button.getAttribute('aria-describedby'), worded.container.querySelector('[role="tooltip"]').id);
  await worded.unmount();
});

await it('Listbox opens under its box or above where there is no room, and is placed again when the page or a container scrolls', async () => {
  let box = { x: 40, y: 100, width: 200, height: 40 };
  const rect = ({ x, y, width, height }) => ({ x, y, width, height, left: x, top: y, right: x + width, bottom: y + height });
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1000, configurable: true });
  Object.defineProperty(document.documentElement, 'clientHeight', { value: 600, configurable: true });
  const view = await listbox();
  // On the two elements themselves, so no stub another case left on a prototype is read in their place.
  view.button.getBoundingClientRect = () => rect(box);
  view.surface.getBoundingClientRect = () => rect({ x: 0, y: 0, width: 220, height: 160 });
  try {
    await view.press('ArrowDown');
    assert.equal(view.surface.dataset.placement, 'below');
    assert.deepEqual([view.surface.style.left, view.surface.style.top], ['40px', '144px'], 'not 4px under the box, from its start edge');
    assert.equal(view.surface.style.minInlineSize, '200px', 'the list may be narrower than its box');
    box = { x: 40, y: 540, width: 200, height: 40 };
    await act(async () => document.body.dispatchEvent(new window.Event('scroll')));
    assert.equal(view.surface.dataset.placement, 'above', 'a scroll did not place the list again');
    assert.equal(view.surface.style.top, '376px');
    box = { x: 40, y: 100, width: 200, height: 40 };
    await act(async () => window.dispatchEvent(new window.Event('resize')));
    assert.equal(view.surface.style.top, '144px', 'a resize did not place the list again');
    await view.press('Escape');
    assert.equal(view.surface.dataset.placement, undefined, 'the next opening would be seen at the last place before it is placed');
    box = { x: 40, y: 540, width: 200, height: 40 };
    await act(async () => window.dispatchEvent(new window.Event('resize')));
    assert.equal(view.surface.style.top, '144px', 'a closed list is still placed on resize');

    // A list two rows tall. Measuring the surface puts the list back at its head, as lifting its height limit does.
    box = { x: 40, y: 100, width: 200, height: 40 };
    Object.defineProperty(view.list, 'scrollTop', { value: 0, writable: true, configurable: true });
    view.surface.getBoundingClientRect = () => {
      view.list.scrollTop = 0;
      return rect({ x: 0, y: 0, width: 220, height: 160 });
    };
    view.list.getBoundingClientRect = () => rect({ x: 0, y: 0, width: 220, height: 72 });
    view.rows().forEach((row, i) => {
      row.getBoundingClientRect = () => rect({ x: 0, y: i * 36 - view.list.scrollTop, width: 220, height: 36 });
    });
    await view.press('ArrowDown');
    await view.press('End');
    assert.equal(view.list.scrollTop, 108, 'the highlighted option was left out of sight');
    await act(async () => window.dispatchEvent(new window.Event('resize')));
    assert.equal(view.list.scrollTop, 108, 'placing the list again lost the reader\'s place in it');
    box = { x: 40, y: 540, width: 200, height: 40 };
    await act(async () => view.list.dispatchEvent(new window.Event('scroll')));
    assert.equal(view.surface.style.top, '144px', 'the list\'s own scrolling placed it again');
  } finally {
    await view.unmount();
    delete document.documentElement.clientWidth;
    delete document.documentElement.clientHeight;
  }
  const { placeMenu } = await import('../dist/src/components/menuPlacement.js');
  const menu = { trigger: { x: 0, y: 100, width: 40, height: 40 }, size: { width: 100, height: 100 }, viewport: { width: 1000, height: 600 }, bars: [], align: 'start' };
  assert.equal(placeMenu(menu).y, 146, 'the menu\'s own gap changed');
  assert.equal(placeMenu({ ...menu, gap: 4 }).y, 144);
  assert.equal(placeMenu({ ...menu, gap: 4, scale: 1.5 }).y, 146);
});

await it('Listbox in a toolbar is one of its controls: Left and Right pass it, and its own keys stay its own', async () => {
  const box = await listbox({ variant: 'quiet', labelHidden: true }, (el) =>
    h(Toolbar, { label: 'Table' }, h('button', { id: 'before' }, 'Before'), el, h('button', { id: 'after' }, 'After')));
  const before = document.getElementById('before');
  await act(async () => before.focus());
  await act(async () => key(before, { key: 'ArrowRight' }));
  same(document.activeElement, box.button, 'the toolbar did not reach the box');
  await act(async () => key(box.button, { key: 'ArrowRight' }));
  same(document.activeElement, document.getElementById('after'), 'the toolbar could not leave the box');
  await act(async () => box.button.focus());
  await box.press('End');
  assert.ok(box.open());
  same(document.activeElement, box.button, 'End moved the toolbar and not the list');
  await box.press('ArrowLeft');
  same(document.activeElement, box.button, 'Left left an open list behind');
  assert.ok(box.open());
  await box.unmount();
});

/**
 * A listbox with its label hidden, focused and open, round which the application then says a hint or an error. Each
 * change moves the box 30px down the page, as a line above it would; `after` is run once the change is drawn.
 */
async function aroundAHiddenListbox(after) {
  const { Listbox } = await import('../dist/src/components/index.js');
  const ref = React.createRef();
  let say;
  function Held() {
    const [lines, setLines] = React.useState({});
    say = setLines;
    return h(Listbox, { ref, id: 'lang', label: 'Language', labelHidden: true, options: LANGUAGES, value: 'en', onChange: () => {}, ...lines });
  }
  const view = await mount(h(Held));
  const button = view.container.querySelector('[role="combobox"]');
  const surface = view.container.querySelector('.ekd-listbox-list');
  let top = 100;
  const rect = (y, width, height) => ({ x: 40, y, width, height, left: 40, top: y, right: 40 + width, bottom: y + height });
  button.getBoundingClientRect = () => rect(top, 200, 40);
  surface.getBoundingClientRect = () => rect(0, 220, 160);
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1000, configurable: true });
  Object.defineProperty(document.documentElement, 'clientHeight', { value: 600, configurable: true });
  try {
    await act(async () => button.focus());
    await act(async () => key(button, { key: 'ArrowDown' }));
    for (const [what, lines] of [['an error comes', { error: 'Choose one.' }], ['a hint joins it', { error: 'Choose one.', hint: 'Of the document.' }], ['both go', {}]]) {
      top += 30;
      await act(async () => say(lines));
      const now = view.container.querySelector('[role="combobox"]');
      after({ what, button, surface, now, ref, top, container: view.container });
    }
  } finally {
    await view.unmount();
    delete document.documentElement.clientWidth;
    delete document.documentElement.clientHeight;
  }
}

await it('A listbox with its label hidden keeps focus on its box when a hint or an error comes or goes', async () => {
  await aroundAHiddenListbox(({ what, button, now }) => {
    same(now, button, `${what}: the box was made again`);
    same(document.activeElement, button, `${what}: focus left the box`);
  });
});

await it('A listbox with its label hidden keeps its open list, and places it again, when a hint or an error comes or goes', async () => {
  await aroundAHiddenListbox(({ what, surface, now, top, container }) => {
    same(container.querySelector('.ekd-listbox-list'), surface, `${what}: the list was made again`);
    assert.equal(now.getAttribute('aria-expanded'), 'true', `${what}: the list was closed`);
    assert.equal(surface.dataset.placement, 'below', `${what}: an open list is not placed`);
    assert.equal(surface.style.top, `${top + 44}px`, `${what}: the list was left where its box had been`);
  });
});

await it('A listbox with its label hidden hands the application the live box when a hint or an error comes or goes', async () => {
  await aroundAHiddenListbox(({ what, now, ref }) => same(ref.current, now, `${what}: the ref holds a box that is not on the page`));
});

await it('Listbox keeps its highlight by value when the options change under it, and never names a row that has gone', async () => {
  const { Listbox } = await import('../dist/src/components/index.js');
  const chosen = [];
  let give;
  function Held() {
    const [options, setOptions] = React.useState(LANGUAGES);
    const [value, setValue] = React.useState('en');
    give = (next) => act(async () => setOptions(next));
    return h(Listbox, { id: 'lang', label: 'Language', options, value, onChange: (next) => { chosen.push(next); setValue(next); } });
  }
  const view = await mount(h(Held));
  const button = view.container.querySelector('[role="combobox"]');
  const press = async (name) => {
    let event;
    await act(async () => { event = new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }); button.dispatchEvent(event); });
    return event;
  };
  // What is named, and what is framed: one row, the same, or neither.
  const highlight = () => {
    const id = button.getAttribute('aria-activedescendant');
    const framed = [...view.container.querySelectorAll('[role="option"][data-active]')];
    if (id == null) return framed.length ? 'framed and not named' : null;
    const row = document.getElementById(id);
    if (!row) return 'a row that is not there';
    return framed.length === 1 && framed[0] === row ? row.querySelector('.ekd-option-label').textContent : 'named and not framed';
  };
  const [el, en, de, es, sv] = LANGUAGES;
  const off = (option) => ({ ...option, disabled: true });

  await press('ArrowDown');
  await press('End');
  assert.equal(highlight(), 'Swedish');
  await give([en, de, es, sv]);
  assert.equal(highlight(), 'Swedish', 'the highlight stayed at its place and left its option');
  await give([el, en, de, es]);
  assert.equal(highlight(), 'English', 'an option that has gone did not hand the highlight to the chosen one');
  await press('End');
  await give([de, el, sv]);
  assert.equal(highlight(), 'Greek', 'with the chosen one gone too, the highlight is not the first that can be chosen');
  // Put there by a key, so that it is Greek's own highlight and not one handed on.
  await press('Home');
  await give([off(el), sv]);
  assert.equal(highlight(), 'Swedish', 'a highlighted option that can no longer be chosen kept the highlight');

  await give([off(el), off(sv)]);
  assert.equal(highlight(), null, 'with nothing to choose, something is still highlighted');
  for (const name of ['Enter', ' ']) {
    assert.ok((await press(name)).defaultPrevented, `${JSON.stringify(name)} with nothing highlighted was left to press the box`);
    assert.equal(button.getAttribute('aria-expanded'), 'true');
  }
  assert.deepEqual(chosen, []);

  await give([el, es, sv]);
  await press('End');
  await give([el, es]);
  await press('Enter');
  assert.deepEqual(chosen, ['el'], 'Enter did not choose what was highlighted');
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  await view.unmount();
});

await it('The listbox\'s box and rows have the prototype\'s measures and Domico\'s marks, in its own sheet and the whole one', async () => {
  const { readFileSync } = await import('node:fs');
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const file of ['listbox.css', 'components.css']) {
    const { ruleFor, declared, media, selectors, at } = cssRules(strip(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8')));
    const has = (selector, expected) => {
      for (const [property, wanted] of Object.entries(expected)) assert.equal(declared(ruleFor(selector), property), wanted, `${file}: ${selector} { ${property} }`);
    };
    const within = (prelude, selector, property) => {
      const rule = media.filter((b) => b.prelude === prelude).flatMap((b) => b.inner).find((r) => selectors(r.prelude).includes(selector) && declared(r, property) !== undefined);
      return rule && declared(rule, property);
    };
    // The open border has to outlast the compact box's own `border`, which is the same weight: so it stands after it.
    // The compact box takes it for keyboard focus too. The quiet box is the quiet trigger, and keeps its one line.
    has('.ekd-listbox[data-variant="compact"]:focus-visible', { 'border-color': 'var(--accent)' });
    assert.ok(at('.ekd-listbox[aria-expanded="true"]') > at('.ekd-listbox[data-variant="compact"]'), `${file}: the compact box's own border takes back the open one`);
    assert.ok(at('.ekd-listbox[data-variant="compact"]:focus-visible') > at('.ekd-listbox[data-variant="compact"]'), `${file}: the compact box's own border takes back the focused one`);
    // A disabled quiet box is the word and nothing after it.
    has('.ekd-quiet-trigger:disabled > .ekd-quiet-trigger-chevron', { display: 'none' });
    has('.ekd-quiet-trigger[aria-disabled="true"] > .ekd-quiet-trigger-chevron', { visibility: 'hidden' });
    assert.equal(within('@media (forced-colors: active)', '.ekd-quiet-trigger[aria-disabled="true"]', 'color'), 'GrayText', `${file}: in forced colours a trigger that says it is disabled looks live`);
    // The element a box with its label hidden stands in takes no room: the box is laid out by what holds it.
    has('.ekd-listbox-bare', { display: 'contents' });
    const LIST = '.ekd-option-list.ekd-listbox-list';
    const ROW = '.ekd-listbox-list .ekd-option-list-options > .ekd-option';
    has('.ekd-listbox', { display: 'flex', 'min-block-size': '40px', cursor: 'pointer' });
    has('.ekd-listbox[aria-expanded="true"]', { 'border-color': 'var(--accent)' });
    has('.ekd-listbox[data-variant="compact"]', { 'min-block-size': '28px', 'font-size': 'var(--fs-sm)', border: '1px solid var(--rule-control)' });
    has('.ekd-quiet-trigger', { 'min-block-size': '24px', 'border-block-end': '1px solid transparent', font: 'inherit' });
    has('.ekd-quiet-trigger:is(:hover, [aria-expanded="true"]):not(:disabled, [aria-disabled="true"])', { 'border-block-end-color': 'var(--rule-control)' });
    // The list is not shown until it is open: the option list's own `display` beats the popover's.
    has(`${LIST}:not([data-open])`, { display: 'none' });
    has(LIST, { 'inline-size': 'max-content', 'max-block-size': 'min(20rem, 60vh)', 'animation-duration': 'var(--dur-fast)', '--ekd-rise': '-2px' });
    has(`${LIST}[data-placement="above"]`, { '--ekd-rise': '2px' });
    has(ROW, { 'min-block-size': '36px', 'border-radius': 'var(--radius-md)', 'border-color': 'transparent', background: 'transparent', 'box-shadow': 'none' });
    has(`${ROW}[data-active]`, { background: 'var(--accent-soft)', 'border-color': 'var(--accent)', 'box-shadow': 'inset 0 0 0 1px var(--accent)' });
    has(`${ROW}[aria-disabled="true"]`, { color: 'var(--fg-3)', cursor: 'default' });
    has('.ekd-listbox-tick', { 'margin-inline-start': 'auto', color: 'var(--accent)' });
    const TOUCH = '@media (pointer: coarse), (max-width: 759px)';
    assert.equal(within(TOUCH, ROW, 'min-block-size'), '44px', `${file}: a row is under 44px by touch`);
    for (const selector of ['.ekd-listbox', '.ekd-listbox[data-variant]', '.ekd-quiet-trigger']) assert.equal(within(TOUCH, selector, 'min-block-size'), '44px', `${file}: ${selector} is under 44px by touch`);
    assert.equal(within(TOUCH, '.ekd-listbox', 'min-inline-size'), '44px');
    const FORCED_COLOURS = '@media (forced-colors: active)';
    assert.equal(within(FORCED_COLOURS, ROW, 'border-color'), 'Canvas', `${file}: in forced colours every row at rest is framed, its transparent border being inked`);
    assert.equal(within(FORCED_COLOURS, `${ROW}[aria-selected="true"]`, 'forced-color-adjust'), 'auto', `${file}: a chosen row that is not highlighted is painted as the highlight's text on nothing`);
    assert.equal(within(FORCED_COLOURS, `${ROW}[data-active]`, 'background'), 'Highlight', `${file}: in forced colours the highlighted row is not told apart`);
    assert.equal(within(FORCED_COLOURS, `${ROW}[data-active]`, 'color'), 'HighlightText');
  }
});

// A writer's own colours (slice D10). The names are the ones the editor stores,
// so they are written out here and not read from the stylesheet. jsdom cascades
// by specificity, then order, and inherits `color`, so what a nesting draws is
// computed; for forced colours, which it does not emulate, the blocks of that
// query are unwrapped where they stand, so that a rule which loses to a heavier
// one outside it loses here too.
await it('A writer\'s text colour and highlight are drawn by the names the editor stores, keep through forced colours, and are all measured', async () => {
  const { readFileSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const TONES = ['red', 'orange', 'green', 'blue', 'purple', 'grey'];
  const WASHES = ['green', 'blue', 'pink', 'orange'];
  const tone = (name, inner = 'x', id = '') => `<span data-text-tone data-tone="${name}"${id && ` id="${id}"`}>${inner}</span>`;
  const markup = [
    ...TONES.map((n) => tone(n, 'x', `tone-${n}`)),
    ...[...WASHES, 'yellow', 'teal'].map((n) => `<mark data-tone="${n}" id="wash-${n}">x</mark>`),
    '<mark id="wash-none">x</mark>',
    tone('teal', 'x', 'tone-teal'),
    '<span data-tone="red" id="not-a-tone">x</span>',
    tone('blue', '<mark id="mark-in-tone">x</mark>'),
    `<mark data-tone="pink">${tone('green', 'x', 'tone-in-mark')}</mark>`,
    `<a href="#">${tone('red', 'x', 'tone-in-link')}</a>`,
    ...TONES.map((n) => `<a href="#">${tone(n, `<mark id="mark-in-${n}-in-link">x</mark>`)}</a>`),
    `<a href="#">${tone('teal', '<mark id="mark-in-unknown-in-link">x</mark>')}</a>`,
    '<a href="#"><mark id="mark-in-link">x</mark></a>',
    '<mark data-tone="green"><a href="#" id="link-in-mark">x</a></mark>',
  ].join(' ');

  for (const file of ['editor.css', 'components.css']) {
    const raw = readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const { css, everything } = cssRules(raw);
    const drawn = (sheet) => {
      const win = new JSDOM(`<style>${sheet}</style><div class="ekd-editor"><p id="text">${markup}</p></div>`).window;
      return (id, property) => win.getComputedStyle(win.document.getElementById(id)).getPropertyValue(property);
    };
    const look = drawn(css);
    const ink = look('text', 'color');
    for (const n of TONES) assert.equal(look(`tone-${n}`, 'color'), `var(--fg-mark-${n})`, `${file}: the ${n} text colour is not drawn`);
    for (const n of WASHES) assert.equal(look(`wash-${n}`, 'background'), `var(--hl-mark-${n})`, `${file}: the ${n} highlight is not drawn`);
    for (const n of ['none', 'yellow', 'teal']) assert.equal(look(`wash-${n}`, 'background'), 'var(--hl-mark)', `${file}: a highlight named "${n}" is not the yellow of --hl-mark`);
    for (const id of ['tone-teal', 'not-a-tone']) assert.equal(look(id, 'color'), ink, `${file}: ${id} draws a colour for a name or an element outside the contract`);
    assert.equal(look('mark-in-tone', 'color'), 'var(--fg-mark-blue)', `${file}: a highlight inside a coloured run loses the colour`);
    assert.equal(look('tone-in-mark', 'color'), 'var(--fg-mark-green)', `${file}: a coloured run inside a highlight loses the colour`);
    assert.equal(look('tone-in-link', 'color'), 'var(--fg-mark-red)', `${file}: a coloured run in a link loses the colour`);
    for (const n of TONES) assert.equal(look(`mark-in-${n}-in-link`, 'color'), `var(--fg-mark-${n})`, `${file}: a highlight in a ${n} run in a link loses the colour`);
    assert.equal(look('mark-in-link', 'color'), 'var(--fg-1)', `${file}: a highlight in a link takes the accent, which does not hold on a wash`);
    assert.equal(look('mark-in-unknown-in-link', 'color'), 'var(--fg-1)', `${file}: a highlight in a run with an unknown name, in a link, takes the accent, which does not hold on a wash`);
    assert.equal(look('link-in-mark', 'color'), ink, `${file}: a link in a highlight takes the accent, which does not hold on a wash`);

    // Forced colours: one text colour and one highlight, the system's.
    const FORCED = '@media (forced-colors: active)';
    const forced = drawn(everything
      .flatMap((b) => (b.inner ? (b.prelude === FORCED ? b.inner : []) : [b]))
      .map((r) => `${r.prelude} {${r.body}}`)
      .join('\n')
      // jsdom resolves a system colour to an RGB triplet, which a token could not be told from: each
      // stands as a name it keeps.
      .replace(/\bMarkText\b/g, 'var(--system-marktext)')
      .replace(/\bMark\b/g, 'var(--system-mark)'));
    for (const n of TONES) assert.equal(forced(`tone-${n}`, 'color'), forced('text', 'color'), `${file}: in forced colours the ${n} text keeps a colour of its own`);
    for (const n of [...WASHES, 'yellow', 'none']) {
      assert.equal(forced(`wash-${n}`, 'background'), 'var(--system-mark)', `${file}: in forced colours the ${n} highlight is not drawn`);
      assert.equal(forced(`wash-${n}`, 'color'), 'var(--system-marktext)', `${file}: in forced colours the text of the ${n} highlight is not MarkText`);
    }
    for (const id of ['tone-in-mark', 'mark-in-tone', ...TONES.map((n) => `mark-in-${n}-in-link`), 'mark-in-unknown-in-link', 'mark-in-link']) {
      assert.equal(forced(id, 'color'), 'var(--system-marktext)', `${file}: in forced colours ${id} is not MarkText on Mark`);
    }

    // Every colour the sheet draws by these names is one the contrast guard holds, tone on wash included.
    const pairs = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('./check-contrast.mjs', import.meta.url)), '--pairs'], { encoding: 'utf8' }));
    const held = (fg, bg) => pairs.some(([f, b, t]) => f === fg && b === bg && t >= 4.5);
    const used = (prefix) => [...new Set([...raw.matchAll(new RegExp(`var\\(--(${prefix}-[a-z]+)\\)`, 'g'))].map((m) => m[1]))].sort();
    assert.deepEqual(used('fg-mark'), TONES.map((n) => `fg-mark-${n}`).sort(), `${file}: the tones it draws are not the six the editor stores`);
    assert.deepEqual(used('hl-mark'), WASHES.map((n) => `hl-mark-${n}`).sort(), `${file}: the washes it draws are not the four beside --hl-mark`);
    for (const wash of ['hl-mark', ...used('hl-mark')]) {
      for (const fg of ['fg-1', 'fg-2', ...used('fg-mark')]) assert.ok(held(fg, wash), `--${fg} on --${wash} is not a pair check:contrast holds`);
    }
    for (const fg of used('fg-mark')) {
      for (const bg of ['bg-surface', 'bg-surface-2', 'accent-soft', 'ok-soft', 'warn-soft']) assert.ok(held(fg, bg), `--${fg} on --${bg} is not a pair check:contrast holds`);
    }
  }
});

// A writer's face and size for a run (slice D15). The names are the ones the editor stores, written out here and not
// read from the stylesheet. The sizes are in em of the text round the run, so they are asserted as written; the face
// is always a token, never a family named in a rule.
await it('A writer\'s font and size for a run are drawn by the names the editor stores, relative to the text round it, and nothing else draws', async () => {
  const { readFileSync } = await import('node:fs');
  const SIZES = { small: 0.85, large: 1.2, larger: 1.45 };
  const run = (id, attrs, inner = 'x') => `<span ${attrs} id="${id}">${inner}</span>`;
  const markup = [
    run('font-sans', 'data-text-font data-font="sans"'),
    run('font-mono', 'data-text-font data-font="mono"'),
    run('font-serif', 'data-text-font data-font="serif"'),
    run('font-other', 'data-text-font data-font="fantasy"'),
    run('font-no-marker', 'data-font="mono"'),
    '<em data-text-font data-font="mono" id="font-wrong-element">x</em>',
    ...Object.keys(SIZES).map((n) => run(`size-${n}`, `data-text-size data-size="${n}"`)),
    run('size-smaller', 'data-text-size data-size="smaller"'),
    run('size-no-marker', 'data-size="large"'),
    // data-size is also written by other components in the package (a Button's, a Spinner's), which are not runs of text.
    '<button data-size="large" id="size-on-button">x</button>',
    '<em data-text-size data-size="large" id="size-wrong-element">x</em>',
    run('size-in-font', 'data-text-font data-font="mono"', run('size-in-font-inner', 'data-text-size data-size="larger"')),
  ].join(' ');

  for (const file of ['editor.css', 'components.css']) {
    const raw = readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const { css } = cssRules(raw);
    const win = new JSDOM(`<style>${css}</style><div class="ekd-editor"><p id="text">${markup}</p></div>`).window;
    const look = (id, property) => win.getComputedStyle(win.document.getElementById(id)).getPropertyValue(property);
    const own = (property) => look('text', property);
    // jsdom resolves an em against the parent's size, so a size is asserted as the ratio to the run round it. The
    // editor's own size is a calc of tokens, which it does not resolve, so the text stands at the browser's 16px.
    const px = (id) => parseFloat(look(id, 'font-size')) || 16;
    const ratio = (id, parentId) => Math.round((px(id) / px(parentId)) * 1000) / 1000;

    assert.equal(look('font-sans', 'font-family'), 'var(--font-sans)', `${file}: the sans run is not drawn`);
    assert.equal(look('font-mono', 'font-family'), 'var(--font-mono)', `${file}: the mono run is not drawn`);
    assert.equal(ratio('font-mono', 'text'), 0.9, `${file}: the mono run is not 0.9em`);
    assert.equal(look('font-mono', 'hyphens'), 'none', `${file}: an identifier in a mono run may be hyphenated`);
    assert.equal(look('font-sans', 'font-size'), own('font-size'), `${file}: the sans run changes the size`);
    for (const [name, size] of Object.entries(SIZES)) assert.equal(ratio(`size-${name}`, 'text'), size, `${file}: ${name} is not ${size}em`);
    assert.equal(look('size-larger', 'line-height'), '1.25', `${file}: the largest run has no leading of its own`);
    for (const n of ['small', 'large']) assert.equal(look(`size-${n}`, 'line-height'), own('line-height'), `${file}: ${n} sets a leading`);
    for (const n of ['small', 'large', 'larger']) assert.equal(look(`size-${n}`, 'font-family'), own('font-family'), `${file}: a size sets a face`);

    // The serif is the default and is no value; any other name, a marker with no value, a value with no marker and
    // the wrong element draw nothing.
    for (const id of ['font-serif', 'font-other', 'font-no-marker', 'font-wrong-element']) {
      assert.equal(look(id, 'font-family'), own('font-family'), `${file}: ${id} draws a face`);
      assert.equal(look(id, 'font-size'), own('font-size'), `${file}: ${id} draws a size`);
    }
    for (const id of ['size-smaller', 'size-no-marker', 'size-on-button', 'size-wrong-element']) {
      assert.equal(look(id, 'font-size'), own('font-size'), `${file}: ${id} draws a size`);
    }

    // A face and a size on two nested runs are two rules, and the size is of the run round it.
    assert.equal(ratio('size-in-font-inner', 'font-mono'), 1.45, `${file}: a size in a mono run is not of the run round it`);

    // The face is a token, and the sizes are the only lengths these rules name.
    const rules = [...raw.matchAll(/[^{}]*\[data-(?:text-font|text-size)\][^{}]*\{[^}]*\}/g)].map((m) => m[0]);
    assert.equal(rules.length, 5, `${file}: five rules draw a run's face and size`);
    for (const rule of rules) assert.doesNotMatch(rule, /font-family:\s*(?!var\(--font-)\S/, `${file}: a family is named in a rule: ${rule.trim()}`);
  }
});

// --- The editor's spaces hang ------------------------------------------------
// Tiptap appends `.ProseMirror { white-space: break-spaces }` to the head, after the application's sheets, and with
// `hyphens: auto` Chromium then begins wrapped lines with the space. The package's rule has to outweigh that one
// wherever it lands, so the cascade is computed with Tiptap's rule after the package's.
await it('The editor keeps pre-wrap against Tiptap\'s own rule, editable and read-only, and leaves a static surface alone', async () => {
  const { readFileSync } = await import('node:fs');
  const TIPTAP = '.ProseMirror { white-space: pre-wrap; white-space: break-spaces; }';
  for (const file of ['editor.css', 'components.css']) {
    const css = readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const win = new JSDOM(`<style>${css}</style><style>${TIPTAP}</style>
      <div class="ekd-editor ProseMirror" contenteditable="true" id="editable"></div>
      <div class="ekd-editor ProseMirror" contenteditable="false" id="readonly"></div>
      <div class="ekd-editor" id="static"></div>`).window;
    const whiteSpace = (id) => win.getComputedStyle(win.document.getElementById(id)).getPropertyValue('white-space');
    for (const id of ['editable', 'readonly']) assert.equal(whiteSpace(id), 'pre-wrap', `${file}: the ${id} editor takes Tiptap's break-spaces`);
    assert.notEqual(whiteSpace('static'), 'pre-wrap', `${file}: a surface no editor mounts would show its markup's own line breaks`);
  }
});

// --- A quiet button's pending pair -------------------------------------------
// The two labels share a cell as wide as the longer. A bordered button centres the shorter in it, inside a box the
// reader sees. A quiet button has no box, so a centred word reads as moved off its column.
await it('A quiet button\'s pending pair stands on the button\'s edge, and a bordered button\'s stays centred', async () => {
  const { readFileSync } = await import('node:fs');
  const button = (id, attributes) => `<button class="ekd-button" ${attributes}><span class="ekd-button-labels" id="${id}"></span></button>`;
  for (const file of ['button.css', 'components.css']) {
    const css = readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const win = new JSDOM(`<style>${css}</style>${[
      button('plain', 'data-variant="quiet"'),
      button('start', 'data-variant="quiet" data-edge="start"'),
      button('end', 'data-variant="quiet" data-edge="end"'),
      button('square', 'data-variant="quiet" data-icon-only=""'),
      button('secondary', 'data-variant="secondary"'),
      button('primary', 'data-variant="primary"'),
    ].join('')}`).window;
    const items = (id) => win.getComputedStyle(win.document.getElementById(id)).getPropertyValue('justify-items');
    assert.equal(items('plain'), 'start', `${file}: a quiet button centres its word in the longer label's width`);
    assert.equal(items('start'), 'start', `${file}: a quiet button at the start edge does not stand on it`);
    assert.equal(items('end'), 'end', `${file}: a quiet button at the end edge does not stand on it`);
    for (const id of ['square', 'secondary', 'primary']) assert.equal(items(id), 'center', `${file}: the ${id} button's labels are no longer centred`);
  }
});

// --- An empty live region in a dialog -----------------------------------------
// A live region stands in the page before it speaks. The dialog's body is a grid with a gap, and an empty region took
// a row and its gap: out of flow it takes neither, and is still rendered, which `display: none` would not be.
await it('An empty live region in a dialog\'s body takes no gap, and takes its place when it speaks', async () => {
  const { readFileSync } = await import('node:fs');
  for (const file of ['dialog.css', 'components.css']) {
    const css = readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const win = new JSDOM(`<style>${css}</style><div class="ekd-dialog-body">
      <div role="status" id="status"></div><div role="alert" id="alert"></div>
      <div role="status" id="speaking">Sent.</div><div id="plain"></div>
      <div><div role="status" id="deeper"></div></div></div>`).window;
    const of = (id, property) => win.getComputedStyle(win.document.getElementById(id)).getPropertyValue(property);
    for (const id of ['status', 'alert']) {
      assert.equal(of(id, 'position'), 'absolute', `${file}: an empty ${id} region takes a row of the body, and its gap`);
      assert.notEqual(of(id, 'display'), 'none', `${file}: the empty ${id} region is not rendered, and may not be announced`);
      assert.equal(of(id, 'clip-path'), 'inset(50%)', `${file}: a box an application gives the empty ${id} region is painted`);
    }
    for (const id of ['speaking', 'plain', 'deeper']) {
      assert.notEqual(of(id, 'position'), 'absolute', `${file}: ${id} was taken out of the body's flow`);
      assert.notEqual(of(id, 'clip-path'), 'inset(50%)', `${file}: ${id} is clipped away`);
    }
  }
});

// --- The toolbar in categories (slice D12) ------------------------------------
// The owner, 8 December 2026: "I think on phone we should show categories, click should open specific tools of said
// category (with the first item being a back button)".

// Two widths, and each is its own. D6's: under it a floating toolbar given children wraps at five. The categories':
// under it a toolbar given `categories` shows them (the owner, 10 December 2026: "Under 760px").
const D6_BLOCK = '@media (max-width: 459px)';
const CATEGORIES_BLOCK = '@media (max-width: 759px)';

/**
 * The page at a width, as far as jsdom can be taken: the shipped toolbar and tooltip stylesheets, with each `max-width`
 * block that a window of that width is within unwrapped and the rest left out (jsdom answers no media query), and an
 * element under `display: none` reporting no box, which is what the toolbar reads to know which controls are on screen.
 * `narrow` is a phone and `wide` a desktop; a number is a window of that many CSS pixels.
 */
async function atWidth(width) {
  const { readFileSync } = await import('node:fs');
  const px = { narrow: 375, wide: 1280 }[width] ?? width;
  const within = (prelude) => px <= Number(prelude.match(/^@media \(max-width: (\d+)px\)$/)?.[1] ?? 0);
  const sheet = (name) => readFileSync(new URL(`../dist/styles/${name}.css`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const { everything } = cssRules(`${sheet('tooltip')}\n${sheet('toolbar')}`);
  const style = document.createElement('style');
  style.textContent = everything
    .flatMap((b) => (!b.inner ? [b] : within(b.prelude) ? b.inner : []))
    .filter((b) => !b.prelude.startsWith('@') && !/::|:popover|:dir/.test(b.prelude))
    .map((b) => `${b.prelude} {${b.body}}`)
    .join('\n');
  document.head.appendChild(style);
  const boxes = window.HTMLElement.prototype.getClientRects;
  window.HTMLElement.prototype.getClientRects = function getClientRects() {
    for (let el = this; el; el = el.parentElement) if (window.getComputedStyle(el).display === 'none') return [];
    return [{ width: 1, height: 1 }];
  };
  return () => {
    style.remove();
    window.HTMLElement.prototype.getClientRects = boxes;
  };
}

/** The default grouping, as an application would write it: three categories, then two single actions. */
function categorised({ bold = false, textOn, textTools, ...props } = {}) {
  const toggle = (id, label, pressed = false, extra = {}) =>
    h(Tooltip, { key: id, content: label },
      h(ToggleButton, { id, label, pressed, onMouseDown: (event) => event.preventDefault(), ...extra }, h('svg')));
  return h(Toolbar, {
    label: 'Formatting',
    floating: true,
    categories: [
      { label: 'Emphasis', icon: h('svg'), tools: [toggle('bold', 'Bold', bold), toggle('italic', 'Italic'), toggle('code', 'Inline code')] },
      { label: 'Text', icon: h('svg'), on: textOn, tools: textTools ?? toggle('font', 'Font and size') },
      { label: 'Paragraph', icon: h('svg'), tools: toggle('align', 'Alignment') },
      { tool: toggle('link', 'Link') },
      { tool: toggle('comment', 'Comment') },
    ],
    ...props,
  });
}

/** The row as it is on screen, and the keys and presses of these cases. */
function onScreen(view) {
  const bar = view.container.querySelector('[role="toolbar"]');
  const shown = () => [...bar.querySelectorAll('button, select')].filter((el) => !el.closest('[data-toolbar-panel]') && el.getClientRects().length);
  const name = (el) => el?.getAttribute('aria-label') ?? el?.textContent;
  return {
    bar,
    name,
    row: () => shown().map(name),
    stops: () => shown().filter((el) => el.tabIndex === 0).map(name),
    byName: (label) => {
      const found = shown().find((el) => name(el) === label);
      assert.ok(found, `no control named ${label} on screen: ${shown().map(name).join(', ')}`);
      return found;
    },
    focused: () => name(document.activeElement),
    press: async (init) => {
      let event;
      await act(async () => {
        event = key(document.activeElement, init);
      });
      return event;
    },
    /** Enter or Space on a control: focus is on it, and the click it makes counts no pointer press. */
    enter: async (el) => {
      await act(async () => el.focus());
      await act(async () => el.click());
    },
    /** A pointer's press: focus moves to the control unless its mousedown is cancelled. */
    point: async (el) => {
      const down = new window.MouseEvent('mousedown', { bubbles: true, cancelable: true, detail: 1 });
      await act(async () => {
        el.dispatchEvent(down);
        if (!down.defaultPrevented) el.focus();
        el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
      });
      return down;
    },
  };
}

const TOOLS = ['Bold', 'Italic', 'Inline code', 'Font and size', 'Alignment', 'Link', 'Comment'];
const TOP = ['Emphasis', 'Text', 'Paragraph', 'Link', 'Comment'];

await it('Toolbar in categories, wide: the row is the tools in order, a hairline between entries, and each category a named group', async () => {
  const restore = await atWidth('wide');
  const view = await mount(categorised());
  try {
    const s = onScreen(view);
    assert.deepEqual(s.row(), TOOLS, 'the wide row is not the tools alone');
    const rules = [...s.bar.querySelectorAll('.ekd-toolbar-separator')].filter((el) => el.getClientRects().length);
    assert.equal(rules.length, 4, 'the five entries do not have four hairlines between them');
    assert.ok(rules.every((r) => r.getAttribute('role') === 'separator'));
    const groups = [...s.bar.querySelectorAll('[role="group"]')];
    assert.deepEqual(groups.map((g) => g.getAttribute('aria-label')), ['Emphasis', 'Text', 'Paragraph']);
    // The group is no box in a wide window, so its tools are the row's own flex items, laid out as without it.
    for (const g of groups) assert.equal(window.getComputedStyle(g).display, 'contents', 'a category is a box of its own in a wide window');
    assert.deepEqual(s.stops(), ['Bold'], 'not one Tab stop on the first tool');
    s.byName('Bold').focus();
    await s.press({ key: 'End' });
    assert.equal(s.focused(), 'Comment');
    await s.press({ key: 'ArrowRight' });
    assert.equal(s.focused(), 'Bold', 'the arrows did not wrap over the tools');
    // Escape is nobody's here, as before.
    assert.ok(!(await s.press({ key: 'Escape' })).defaultPrevented);
  } finally {
    await view.unmount();
    restore();
  }
});

await it('Toolbar in categories, narrow: one button per category, the single actions as themselves, one Tab stop', async () => {
  const restore = await atWidth('narrow');
  const view = await mount(categorised());
  try {
    const s = onScreen(view);
    assert.equal(view.container.querySelectorAll('[role="toolbar"]').length, 1);
    assert.deepEqual(s.row(), TOP, 'the narrow row is not the categories and the single actions');
    assert.equal([...s.bar.querySelectorAll('.ekd-toolbar-separator')].filter((el) => el.getClientRects().length).length, 0, 'a hairline stands in the narrow row, which has no room for it');
    for (const label of ['Emphasis', 'Text', 'Paragraph']) {
      const button = s.byName(label);
      assert.equal(button.getAttribute('type'), 'button');
      assert.equal(button.getAttribute('aria-expanded'), 'false', `${label} does not say it opens something`);
      assert.ok(!button.hasAttribute('aria-pressed'), `${label} claims to be a toggle`);
      const group = document.getElementById(button.getAttribute('aria-controls'));
      assert.equal(group?.getAttribute('aria-label'), label, `${label} does not name what it opens`);
      assert.ok(button.classList.contains('ekd-toggle'), `${label} does not take the toggle's size and states`);
    }
    for (const label of ['Link', 'Comment']) {
      assert.ok(!s.byName(label).hasAttribute('aria-expanded'), `${label}, a single action, claims to open something`);
    }
    assert.deepEqual(s.stops(), ['Emphasis']);
    s.byName('Emphasis').focus();
    for (const label of ['Text', 'Paragraph', 'Link', 'Comment', 'Emphasis']) {
      await s.press({ key: 'ArrowRight' });
      assert.equal(s.focused(), label);
      assert.deepEqual(s.stops(), [label]);
    }
    await s.press({ key: 'ArrowLeft' });
    assert.equal(s.focused(), 'Comment');
    await s.press({ key: 'Home' });
    assert.equal(s.focused(), 'Emphasis');
  } finally {
    await view.unmount();
    restore();
  }
});

await it('Toolbar in categories: a category opens its tools after Back, with focus on its first tool, and says which it is', async () => {
  const restore = await atWidth('narrow');
  const view = await mount(categorised());
  try {
    const s = onScreen(view);
    const emphasis = s.byName('Emphasis');
    await s.enter(emphasis);
    assert.deepEqual(s.row(), ['Back', 'Bold', 'Italic', 'Inline code'], 'the row is not Back and then the category\'s tools');
    assert.equal(emphasis.getAttribute('aria-expanded'), 'true');
    assert.equal(s.focused(), 'Bold', 'focus did not go to the first tool after Back');
    assert.deepEqual(s.stops(), ['Bold']);
    const group = document.activeElement.closest('[role="group"]');
    assert.equal(group?.getAttribute('aria-label'), 'Emphasis', 'nothing says which category is shown');
    await s.press({ key: 'ArrowLeft' });
    assert.equal(s.focused(), 'Back');
    await s.press({ key: 'ArrowLeft' });
    assert.equal(s.focused(), 'Inline code', 'the arrows left the open category');
    await s.press({ key: 'Home' });
    assert.equal(s.focused(), 'Back');
    assert.equal(s.byName('Back').getAttribute('type'), 'button');
    // A category with every tool unavailable opens with focus on Back.
    await view.rerender(categorised({ textTools: h(ToggleButton, { id: 'font', label: 'Font and size', pressed: false, disabled: true }, h('svg')) }));
    await act(async () => s.byName('Back').click());
    await s.enter(s.byName('Text'));
    assert.equal(s.focused(), 'Back');
  } finally {
    await view.unmount();
    restore();
  }
});

await it('Toolbar in categories: Back and Escape return to the categories, with focus on the one that was open', async () => {
  const restore = await atWidth('narrow');
  // jsdom answers false to :focus-visible; with this, focus opens a tooltip as the keyboard's does.
  let keyboard = false;
  const matches = window.Element.prototype.matches;
  window.Element.prototype.matches = function patched(selector) {
    if (selector === ':focus-visible') return keyboard && document.activeElement === this;
    return matches.call(this, selector);
  };
  // What reaches the page behind the toolbar, and whether it had been answered on the way.
  const heard = [];
  const listen = (event) => event.key === 'Escape' && heard.push(event.defaultPrevented);
  const view = await mount(categorised({ backLabel: 'Back to categories' }));
  document.addEventListener('keydown', listen);
  try {
    const s = onScreen(view);
    await s.enter(s.byName('Paragraph'));
    await s.enter(s.byName('Back to categories'));
    assert.deepEqual(s.row(), TOP, 'Back did not return to the categories');
    assert.equal(s.focused(), 'Paragraph', 'focus did not return to the category that was open');
    assert.equal(s.byName('Paragraph').getAttribute('aria-expanded'), 'false');
    assert.deepEqual(s.stops(), ['Paragraph']);

    // No tooltip showing: one Escape returns, and goes no further than the toolbar.
    await s.enter(s.byName('Text'));
    const escape = await s.press({ key: 'Escape' });
    assert.ok(escape.defaultPrevented);
    assert.deepEqual(s.row(), TOP, 'Escape did not return to the categories');
    assert.equal(s.focused(), 'Text', 'Escape did not leave focus on the category that was open');
    assert.deepEqual(heard, [], 'the Escape that returned went on to what is behind the toolbar');

    // A tooltip showing takes the first press, as everywhere, and the application is told it was answered.
    keyboard = true;
    await s.enter(s.byName('Emphasis'));
    const tip = document.activeElement.closest('.ekd-tooltip');
    assert.ok(tip.hasAttribute('data-open'), 'the case has no tooltip showing, and proves nothing');
    await s.press({ key: 'Escape' });
    assert.ok(!tip.hasAttribute('data-open'), 'the first Escape did not hide the tooltip');
    assert.equal(s.row()[0], 'Back to categories', 'one Escape hid the tooltip and left the category');
    assert.deepEqual(heard, [true], 'the application was not told that the first Escape was answered');
    heard.length = 0;
    keyboard = false;
    await s.press({ key: 'Escape' });
    assert.deepEqual(s.row(), TOP);
    assert.equal(s.focused(), 'Emphasis');
    assert.deepEqual(heard, []);

    // At the top level it is what it was: not prevented, not stopped.
    await s.press({ key: 'Escape' });
    assert.deepEqual(heard, [false], 'Escape at the top level was taken by the toolbar');
    assert.deepEqual(s.row(), TOP);
  } finally {
    document.removeEventListener('keydown', listen);
    window.Element.prototype.matches = matches;
    await view.unmount();
    restore();
  }
});

await it('Toolbar in categories: a pointer press over a selection leaves focus in the text', async () => {
  const restore = await atWidth('narrow');
  const view = await mount(h('div', null, h('input', { id: 'text', 'aria-label': 'The text' }), categorised()));
  try {
    const s = onScreen(view);
    const text = document.getElementById('text');
    text.focus();
    assert.ok((await s.point(s.byName('Emphasis'))).defaultPrevented, 'a press on a category takes the selection from the text');
    assert.deepEqual(s.row(), ['Back', 'Bold', 'Italic', 'Inline code']);
    same(document.activeElement, text, 'opening a category took focus from the text');
    assert.ok((await s.point(s.byName('Back'))).defaultPrevented, 'a press on Back takes the selection from the text');
    assert.deepEqual(s.row(), TOP);
    same(document.activeElement, text, 'Back took focus from the text');
    // A screen reader's activation is a click with no pointer press behind it, and focus follows the row.
    await act(async () => s.byName('Emphasis').click());
    assert.equal(s.focused(), 'Bold');
    // A plain toolbar, in a block's header, does not cancel the press.
    await view.rerender(h('div', null, h('input', { id: 'text', 'aria-label': 'The text' }), categorised({ floating: false })));
    await s.point(s.byName('Back'));
    assert.equal(s.focused(), 'Emphasis');
    assert.ok(!(await s.point(s.byName('Text'))).defaultPrevented);
  } finally {
    await view.unmount();
    restore();
  }
});

await it('Toolbar in categories: a category that holds a tool that is on says so, and stops saying it', async () => {
  const restore = await atWidth('narrow');
  const view = await mount(categorised({ bold: true }));
  try {
    const s = onScreen(view);
    const on = (label) => s.byName(label).hasAttribute('data-on');
    const description = (label) => document.getElementById(s.byName(label).getAttribute('aria-describedby') ?? '')?.textContent;
    assert.ok(on('Emphasis'), 'bold is on and the category does not show it');
    assert.equal(description('Emphasis'), 'A tool in it is on', 'a screen reader is not told');
    assert.ok(!on('Text') && !on('Paragraph'));
    assert.equal(description('Text'), undefined);
    await view.rerender(categorised({ bold: false }));
    assert.ok(!on('Emphasis'), 'the category still shows a tool that went off');
    assert.equal(description('Emphasis'), undefined);
    // The application's own word for it, for a state no pressed toggle says.
    await view.rerender(categorised({ textOn: true, onDescription: 'Holds a setting' }));
    assert.ok(on('Text'));
    assert.equal(description('Text'), 'Holds a setting');
    // A pressed segment inside a panel is a setting's value and not a mark, and an unavailable toggle is not on.
    await view.rerender(categorised({
      textTools: [
        h('div', { key: 'p', 'data-toolbar-panel': '' }, h(ToggleButton, { label: 'Left', pressed: true }, h('svg'))),
        h(ToggleButton, { key: 'd', label: 'Highlight', pressed: true, disabled: true }, h('svg')),
      ],
    }));
    assert.ok(!on('Text'), 'a toggle in a panel, or an unavailable one, lights the category');
  } finally {
    await view.unmount();
    restore();
  }
});

await it('Toolbar in categories: a panel opens from inside a category, stays outside the arrow keys, and Back closes it', async () => {
  const { useState, useEffect, useRef } = React;
  function TextSettings() {
    const [open, setOpen] = useState(false);
    const holder = useRef(null);
    useEffect(() => {
      if (!open) return;
      const escape = (event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        document.getElementById('aa')?.focus();
        setOpen(false);
      };
      document.addEventListener('keydown', escape, true);
      return () => document.removeEventListener('keydown', escape, true);
    }, [open]);
    return h('div', { ref: holder },
      h(Button, { id: 'aa', variant: 'quiet', 'aria-label': 'Font and size', 'aria-haspopup': 'dialog', 'aria-expanded': open, onClick: () => setOpen(!open) }, 'Aa'),
      open ? h('div', { role: 'dialog', 'aria-label': 'Font and size', 'data-toolbar-panel': '' }, h('button', { id: 'serif' }, 'Serif'), h('button', { id: 'sans' }, 'Sans')) : null);
  }
  const restore = await atWidth('narrow');
  const view = await mount(categorised({ textTools: h(TextSettings) }));
  try {
    const s = onScreen(view);
    await s.enter(s.byName('Text'));
    assert.equal(s.focused(), 'Font and size');
    await act(async () => document.activeElement.click());
    const panel = view.container.querySelector('[data-toolbar-panel]');
    assert.ok(panel?.getClientRects().length, 'the panel is not on screen inside its category');
    assert.deepEqual(s.row(), ['Back', 'Font and size'], 'the panel\'s controls joined the row');
    await s.press({ key: 'ArrowRight' });
    assert.equal(s.focused(), 'Back', 'the arrows went into the panel');
    // Escape is the panel's first, and the category stays.
    await act(async () => document.getElementById('serif').focus());
    await s.press({ key: 'Escape' });
    assert.ok(!view.container.querySelector('[data-toolbar-panel]'), 'Escape did not close the panel');
    assert.deepEqual(s.row(), ['Back', 'Font and size'], 'one Escape closed the panel and the category');
    assert.equal(s.focused(), 'Font and size');
    // Back with the panel open closes it, so nothing stays open where it cannot be seen.
    await act(async () => document.activeElement.click());
    assert.ok(view.container.querySelector('[data-toolbar-panel]'));
    await s.enter(s.byName('Back'));
    assert.deepEqual(s.row(), TOP);
    assert.ok(!view.container.querySelector('[data-toolbar-panel]'), 'a panel stayed open behind the categories');
  } finally {
    await view.unmount();
    restore();
  }
});

await it('Toolbar in categories: a long press shows the name of a category button and of Back, and presses nothing', async () => {
  const clock = fakeClock();
  const restore = await atWidth('narrow');
  const view = await mount(categorised());
  try {
    const s = onScreen(view);
    const { pointer, click } = fingers();
    const held = async (button, label) => {
      const wrapper = button.closest('.ekd-tooltip');
      assert.ok(wrapper?.hasAttribute('data-wordless'), `${label} is not taken as a button with no words`);
      assert.equal(wrapper.querySelector('[role="tooltip"]').textContent, label);
      await pointer(button, 'pointerdown');
      await clock.tick(500);
      assert.ok(wrapper.hasAttribute('data-open'), `a long press did not show the name of ${label}`);
      await pointer(button, 'pointerup');
      await click(button);
      await clock.tick(1000);
    };
    await held(s.byName('Emphasis'), 'Emphasis');
    assert.deepEqual(s.row(), TOP, 'lifting the finger after a long press opened the category');
    await act(async () => s.byName('Text').click());
    await held(s.byName('Back'), 'Back');
    assert.deepEqual(s.row(), ['Back', 'Font and size'], 'lifting the finger after a long press went back');
  } finally {
    await view.unmount();
    clock.restore();
    restore();
  }
});

await it('Toolbar in categories: the tooltips take the side asked for, and a toolbar with no categories is as it was', async () => {
  const view = await mount(categorised({ tooltipPlacement: 'top' }));
  const own = (selector) => [...view.container.querySelectorAll(`${selector} .ekd-tooltip`)].map((el) => el.getAttribute('data-placement'));
  assert.deepEqual(own('.ekd-toolbar-category-slot'), ['top', 'top', 'top']);
  assert.deepEqual(own('.ekd-toolbar-back-slot'), ['top', 'top', 'top']);
  assert.ok(view.container.querySelector('[role="toolbar"]').hasAttribute('data-categories'));
  await view.rerender(h(Toolbar, { label: 'Formatting', floating: true }, h(ToggleButton, { id: 'b', label: 'Bold', pressed: false }, h('svg'))));
  const bar = view.container.querySelector('[role="toolbar"]');
  assert.ok(!bar.hasAttribute('data-categories'));
  assert.equal(bar.children.length, 1, 'a toolbar with no categories draws something of its own');
  await view.unmount();
});

await it('Toolbar in categories, in the stylesheet: one row with no cap of five, the same height, the swap, and the state in forced colours', async () => {
  const { readFileSync } = await import('node:fs');
  const raw = readFileSync(new URL('../dist/styles/toolbar.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const { everything, ruleFor, declared, selectors, placeOf } = cssRules(raw);
  const block = (query, selector) => everything.find((b) => b.inner && b.prelude === query && b.inner.some((r) => selectors(r.prelude).includes(selector)));
  const inside = (query, selector, property) => declared(ruleFor(selector, block(query, selector)?.inner ?? []), property);
  const REDUCED = '@media (prefers-reduced-motion: reduce)';
  const FORCED = '@media (forced-colors: active)';

  // Wide: the component's own boxes are not there, and a category is no box.
  assert.equal(declared(ruleFor('.ekd-toolbar-category-slot'), 'display'), 'none');
  assert.equal(declared(ruleFor('.ekd-toolbar-back-slot'), 'display'), 'none');
  assert.equal(declared(ruleFor('.ekd-toolbar-group'), 'display'), 'contents');
  assert.equal(declared(ruleFor('.ekd-toolbar-single'), 'display'), 'contents');
  // The cap of five is D6's, so it is lifted under D6's width.
  assert.equal(inside(D6_BLOCK, '.ekd-toolbar[data-floating][data-categories]', 'max-inline-size'), '100%', 'a row of categories is capped at five and wraps');
  assert.equal(inside(CATEGORIES_BLOCK, '.ekd-toolbar-group', 'display'), 'none');
  assert.equal(inside(CATEGORIES_BLOCK, '.ekd-toolbar-group[data-open]', 'display'), 'flex');
  // The same height in both states: the open group adds no space of its own and keeps the row's gap.
  const open = ruleFor('.ekd-toolbar-group[data-open]', block(CATEGORIES_BLOCK, '.ekd-toolbar-group[data-open]').inner);
  assert.equal(declared(open, 'gap'), '1px');
  assert.equal(declared(open, 'align-items'), 'center');
  // By longhand too: a `padding-block: 1px` makes the open row 2px taller than the closed one.
  const taller = open.body.split(';').map((d) => d.split(':')[0].trim()).filter((p) => /^(padding|margin|border|inset)(-|$)|^(block-size|height)$|^min-(?!inline-size$)/.test(p));
  assert.deepEqual(taller, [], `the open category declares ${taller.join(', ')}, and the row's height changes`);
  assert.equal(declared(open, 'min-inline-size'), '0');
  // Where a surface is narrower than a category (Emphasis at 320 to 342px in the app) it wraps and stays inside.
  assert.equal(declared(open, 'flex-wrap'), 'wrap', 'a category wider than its surface runs out of it');
  assert.ok(!/overflow/.test(raw), 'a toolbar scrolls');
  // The focus ring is the base layer's in both states and in forced colours: this sheet draws no outline over it.
  assert.ok(!/outline/.test(raw), 'the toolbar draws over the focus ring');
  // The chevron beside the drawing, in one box of the toggle's size.
  assert.equal(declared(ruleFor('.ekd-toolbar-category'), 'grid-auto-flow'), 'column');
  // The swap: a fade by the motion tokens, only once the row has been swapped, and none under reduced motion.
  const SWAP = '.ekd-toolbar-group[data-swap][data-open]';
  assert.equal(inside(CATEGORIES_BLOCK, SWAP, 'animation'), 'ekd-toolbar-swap var(--dur-fast) var(--ease-soft)');
  for (const selector of [SWAP, '.ekd-toolbar-category-slot[data-swap] > *', '.ekd-toolbar-single[data-swap] > *']) {
    assert.equal(inside(CATEGORIES_BLOCK, selector, 'animation'), 'ekd-toolbar-swap var(--dur-fast) var(--ease-soft)');
    assert.equal(inside(REDUCED, selector, 'animation'), 'none', `${selector} still moves under reduced motion`);
    assert.ok(placeOf(CATEGORIES_BLOCK, selector) < placeOf(REDUCED, selector), 'the reduced-motion rule comes first, and loses');
  }
  const keyframes = everything.find((b) => b.prelude === '@keyframes ekd-toolbar-swap');
  assert.equal(keyframes?.inner[0].body.replace(/\s+/g, ' ').trim(), 'opacity: 0;', 'the swap moves something, and not only fades');
  // On: the pressed toggle's own wash and bar, and its forced colours.
  assert.equal(declared(ruleFor('.ekd-toggle[data-on]'), 'background'), 'var(--accent-soft)');
  assert.equal(declared(ruleFor('.ekd-toggle[data-on]::after'), 'block-size'), '2px', 'a category that is on has no bar, and rests on its wash');
  assert.equal(inside(FORCED, '.ekd-toggle[data-on]:not(:disabled, [aria-disabled="true"])', 'border-width'), '2px');
  assert.equal(inside(FORCED, '.ekd-toggle[data-on]::after', 'background'), 'ButtonText');
});

/** A toolbar in categories whose window can be turned: the sheet of the other width, then the resize that tells of it. */
async function turnable(first, element = categorised()) {
  let restore = await atWidth(first);
  const view = await mount(element);
  const s = onScreen(view);
  const lay = async (width) => {
    restore();
    restore = await atWidth(width);
  };
  const resize = () => act(async () => { window.dispatchEvent(new window.Event('resize')); });
  return {
    view,
    s,
    lay,
    resize,
    turn: async (width) => {
      await lay(width);
      await resize();
    },
    focus: (el) => act(async () => el.focus()),
    done: async () => {
      await view.unmount();
      restore();
    },
  };
}

await it('Toolbar in categories, turned narrow: focus on a tool that goes moves to the category that holds it, and only focus that was in the row', async () => {
  const t = await turnable('wide');
  const outside = document.createElement('input');
  document.body.appendChild(outside);
  const { s } = t;
  try {
    await t.focus(s.byName('Italic'));
    await t.turn('narrow');
    assert.equal(s.focused(), 'Emphasis', 'focus was lost with the tool that went');
    assert.deepEqual(s.stops(), ['Emphasis']);
    // A browser may take focus from a control that lost its box before it tells of the resize.
    await t.turn('wide');
    await t.focus(s.byName('Alignment'));
    await t.lay('narrow');
    await act(async () => document.activeElement.blur());
    await t.resize();
    assert.equal(s.focused(), 'Paragraph', 'focus the browser had already taken was not given back');
    // A single action is in both rows, and keeps focus.
    await t.turn('wide');
    await t.focus(s.byName('Link'));
    await t.turn('narrow');
    assert.equal(s.focused(), 'Link');
    // Focus that had left the row is not fetched back: to the text, or to nowhere.
    await t.turn('wide');
    await t.focus(s.byName('Italic'));
    await t.focus(outside);
    await t.turn('narrow');
    // `ok` and not `equal`: a failing `equal` of two elements prints their difference, and does not finish.
    assert.ok(document.activeElement === outside, 'the turn took focus from outside the row');
    await t.turn('wide');
    await t.focus(s.byName('Italic'));
    await act(async () => document.activeElement.blur());
    await t.turn('narrow');
    assert.ok(document.activeElement === document.body, 'the turn fetched back focus the reader had put down');
  } finally {
    outside.remove();
    await t.done();
  }
});

await it('Toolbar in categories, turned wide: focus goes to the category\'s first tool, a tool that stays keeps it, and the category is closed', async () => {
  const t = await turnable('narrow');
  const { s } = t;
  try {
    await t.focus(s.byName('Emphasis'));
    await t.turn('wide');
    assert.equal(s.focused(), 'Bold', 'focus was lost with the category button');
    await t.turn('narrow');
    await s.enter(s.byName('Text'));
    await t.focus(s.byName('Back'));
    await t.turn('wide');
    assert.equal(s.focused(), 'Font and size', 'focus was lost with Back');
    await t.turn('narrow');
    assert.deepEqual(s.row(), TOP, 'a category stayed open over the turn');
    assert.equal(s.focused(), 'Text');
    await s.enter(s.byName('Emphasis'));
    await t.focus(s.byName('Italic'));
    // A resize that stays narrow, as a phone's keyboard makes, closes nothing.
    await t.resize();
    assert.deepEqual(s.row(), ['Back', 'Bold', 'Italic', 'Inline code'], 'a resize that stayed narrow closed the category');
    assert.equal(s.focused(), 'Italic');
    await t.turn('wide');
    assert.equal(s.focused(), 'Italic', 'focus moved off a tool that stayed');
    await t.turn('narrow');
    assert.deepEqual(s.row(), TOP);
    assert.equal(s.focused(), 'Emphasis');
    assert.deepEqual(s.stops(), ['Emphasis']);
  } finally {
    await t.done();
  }
});

await it('Toolbar in categories: a held Enter or Space presses once; a panel\'s controls and a toolbar given children keep the repeat', async () => {
  const panel = h('div', { 'data-toolbar-panel': '' }, h('button', { id: 'in-panel', type: 'button' }, 'In panel'));
  const t = await turnable('narrow', categorised({ textTools: panel }));
  const plain = await mount(h(Toolbar, { label: 'Plain' }, h('button', { id: 'plain', type: 'button' }, 'Plain')));
  const { s } = t;
  try {
    await t.focus(s.byName('Emphasis'));
    for (const held of ['Enter', ' ']) {
      assert.ok((await s.press({ key: held, repeat: true })).defaultPrevented, `a held ${JSON.stringify(held)} presses again`);
      assert.ok(!(await s.press({ key: held })).defaultPrevented, `a first ${JSON.stringify(held)} is refused`);
    }
    for (const id of ['in-panel', 'plain']) {
      const el = document.getElementById(id);
      let event;
      await act(async () => {
        event = key(el, { key: 'Enter', repeat: true });
      });
      assert.ok(!event.defaultPrevented, `the repeat was taken from ${id}`);
    }
  } finally {
    await plain.unmount();
    await t.done();
  }
});

await it('Toolbar in categories: opening a category closes what a single action had open', async () => {
  let presses = 0;
  function Linker() {
    const [open, setOpen] = React.useState(false);
    return h(React.Fragment, null,
      h('button', { type: 'button', 'aria-label': 'Link', 'aria-expanded': open, onClick: () => { presses += 1; setOpen(!open); } }, 'L'),
      open ? h('div', { 'data-toolbar-panel': '' }, h('button', { type: 'button', 'aria-expanded': 'true' }, 'Within')) : null);
  }
  const t = await turnable('narrow', categorised({
    categories: [
      { label: 'Emphasis', icon: h('svg'), tools: h(ToggleButton, { label: 'Bold', pressed: false }, h('svg')) },
      { tool: h(Linker) },
    ],
  }));
  const { s } = t;
  try {
    const link = s.byName('Link');
    await s.enter(link);
    assert.equal(link.getAttribute('aria-expanded'), 'true');
    await s.enter(s.byName('Emphasis'));
    assert.equal(link.getAttribute('aria-expanded'), 'false', 'a panel stayed open with its button out of sight');
    assert.equal(presses, 2, 'its button was not pressed once');
    assert.equal(s.focused(), 'Bold');
  } finally {
    await t.done();
  }
});

await it('Toolbar in categories: Escape in a wide window with a category still chosen is left to the application', async () => {
  const t = await turnable('narrow');
  const { s } = t;
  try {
    await s.enter(s.byName('Emphasis'));
    // The sheet alone, with no resize: what the toolbar draws decides, and not what it remembers.
    await t.lay('wide');
    await t.focus(s.byName('Bold'));
    assert.ok(!(await s.press({ key: 'Escape' })).defaultPrevented, 'Escape was taken in a wide window');
    assert.ok(s.bar.querySelector('.ekd-toolbar-group[data-open]'));
  } finally {
    await t.done();
  }
});

await it('Toolbar in categories: the swap is marked once there has been one, and not on the first drawing', async () => {
  const t = await turnable('narrow');
  const { s } = t;
  const marked = (selector) => [...s.bar.querySelectorAll(selector)].map((el) => el.hasAttribute('data-swap'));
  const BOXES = '.ekd-toolbar-category-slot, .ekd-toolbar-group, .ekd-toolbar-single';
  try {
    assert.ok(!marked(BOXES).includes(true), 'the row fades in as it is first drawn');
    await s.enter(s.byName('Emphasis'));
    assert.ok(!marked(BOXES).includes(false), 'opening a category marks no swap, and nothing fades');
    await s.enter(s.byName('Back'));
    assert.ok(!marked(BOXES).includes(false), 'Back marks no swap, and the categories do not fade in');
  } finally {
    await t.done();
  }
});

await it('Toolbar in categories: a tooltip showing anywhere in the row takes the first Escape, and the next one returns', async () => {
  const clock = fakeClock();
  const t = await turnable('narrow');
  const { s } = t;
  // Focus opens no tooltip here, so every one that shows is the pointer's.
  const matches = window.Element.prototype.matches;
  window.Element.prototype.matches = function patched(selector) {
    return selector === ':focus-visible' ? false : matches.call(this, selector);
  };
  const heard = [];
  const listen = (event) => event.key === 'Escape' && heard.push(event.defaultPrevented);
  document.addEventListener('keydown', listen);
  const hover = async (name) => {
    const tip = s.byName(name).closest('.ekd-tooltip');
    await pointerOn(tip, 'pointerover');
    await clock.tick(350);
    assert.ok(tip.hasAttribute('data-open'), `the case has no tooltip showing on ${name}, and proves nothing`);
    return tip;
  };
  const answered = async (tip, name) => {
    await s.press({ key: 'Escape' });
    assert.equal(s.row()[0], 'Back', `one Escape closed the category with a tooltip showing on ${name}`);
    assert.ok(!tip.hasAttribute('data-open'), `the first Escape did not hide the tooltip on ${name}`);
  };
  const returns = async () => {
    await s.press({ key: 'Escape' });
    assert.deepEqual(s.row(), TOP, 'the second Escape did not return');
    assert.equal(s.focused(), 'Emphasis');
  };
  try {
    // The pointer over a tool, or over Back, while focus is on another control.
    for (const name of ['Italic', 'Back']) {
      await s.enter(s.byName('Emphasis'));
      assert.equal(s.focused(), 'Bold');
      heard.length = 0;
      await answered(await hover(name), name);
      await returns();
      assert.deepEqual(heard, [true], 'the first Escape goes on as answered, and the one that returns goes no further');
    }

    // The other order: the key has been answered, and the tip already put away, before the row hears it. A capture
    // listener stands in for the tooltip's own coming first, with React having drawn the change in between.
    await s.enter(s.byName('Emphasis'));
    const tip = await hover('Inline code');
    const first = (event) => {
      event.preventDefault();
      tip.removeAttribute('data-open');
    };
    document.addEventListener('keydown', first, true);
    try {
      await answered(tip, 'Inline code');
    } finally {
      document.removeEventListener('keydown', first, true);
    }
    await returns();

    // At the top level the toolbar takes no Escape, and a category button's tooltip has it.
    const category = await hover('Text');
    assert.ok((await s.press({ key: 'Escape' })).defaultPrevented);
    assert.ok(!category.hasAttribute('data-open'), 'a category button\'s tooltip did not take Escape');
    assert.deepEqual(s.row(), TOP);

    // One left open on a button the row has since taken off the screen is not showing, and takes nothing.
    const gone = await hover('Paragraph');
    await s.enter(s.byName('Emphasis'));
    assert.ok(gone.hasAttribute('data-open'), 'the case has no tooltip left open off the screen, and proves nothing');
    assert.equal(s.bar.querySelectorAll('.ekd-tooltip[data-open]').length, 1, 'another tooltip is open too, and the case proves nothing');
    await returns();
  } finally {
    document.removeEventListener('keydown', listen);
    window.Element.prototype.matches = matches;
    await t.done();
    clock.restore();
  }
});

await it('Toolbar in categories, the seam: categories to 759px and every tool from 760px, while one given children wraps to 459px only', async () => {
  const marks = h(Toolbar, { label: 'Marks', floating: true }, h(ToggleButton, { label: 'Mark', pressed: false }, h('svg')));
  for (const [px, row, wraps] of [[459, TOP, true], [460, TOP, false], [759, TOP, false], [760, TOOLS, false]]) {
    const restore = await atWidth(px);
    const view = await mount(h('div', null, categorised(), marks));
    try {
      assert.deepEqual(onScreen(view).row(), row, `at ${px}px the row is not ${row === TOP ? 'the categories' : 'every tool'}`);
      const given = view.container.querySelectorAll('[role="toolbar"]')[1];
      assert.equal(window.getComputedStyle(given).justifyContent === 'center', wraps, `at ${px}px a toolbar given children ${wraps ? 'does not wrap' : 'wraps'} the phone's way`);
    } finally {
      await view.unmount();
      restore();
    }
  }
});

await it('Toolbar in categories, turned wide from a category with every tool disabled: focus goes to the row\'s first control on screen', async () => {
  // As an editor does in a code block, where no mark applies.
  const t = await turnable('narrow', categorised({ textTools: h(ToggleButton, { label: 'Font and size', pressed: false, disabled: true }, h('svg')) }));
  const { s } = t;
  try {
    await s.enter(s.byName('Text'));
    assert.equal(s.focused(), 'Back', 'the case has a tool to focus, and proves nothing');
    await t.turn('wide');
    assert.equal(s.focused(), 'Bold', 'focus was lost with Back where the category has no tool to take it');
    // The disabled tool keeps the tabIndex a button is born with, and takes no Tab.
    assert.deepEqual(s.stops().filter((name) => name !== 'Font and size'), ['Bold']);
    await t.turn('narrow');
    await t.focus(s.byName('Text'));
    await t.turn('wide');
    assert.equal(s.focused(), 'Bold', 'focus was lost with the button of a category that has no tool to take it');
  } finally {
    await t.done();
  }
});

await it('Toolbar in categories, turned narrow: a panel left open in a category that is not shown is closed, with focus kept in the row', async () => {
  const { flushSync } = await import('react-dom');
  let presses = 0;
  function Panelled() {
    const [open, setOpen] = React.useState(false);
    // Drawn at once, as an application may: the panel is gone before the press returns.
    return h(React.Fragment, null,
      h('button', { type: 'button', 'aria-label': 'Font and size', 'aria-expanded': open, onClick: () => { presses += 1; flushSync(() => setOpen(!open)); } }, 'Aa'),
      open ? h('div', { 'data-toolbar-panel': '' }, h('button', { type: 'button', id: 'serif' }, 'Serif')) : null);
  }
  const t = await turnable('wide', categorised({ textTools: h(Panelled) }));
  const { s } = t;
  const panel = () => t.view.container.querySelector('[data-toolbar-panel]');
  try {
    await s.enter(s.byName('Font and size'));
    await t.resize();
    assert.ok(panel(), 'a resize that stayed wide closed the panel');
    await t.turn('narrow');
    assert.ok(!panel(), 'a panel stayed open with its button out of sight');
    assert.equal(presses, 2, 'its button was not pressed once');
    assert.equal(s.focused(), 'Text');
    // Focus inside the panel when the window narrows.
    await t.turn('wide');
    await s.enter(s.byName('Font and size'));
    await t.focus(document.getElementById('serif'));
    await t.turn('narrow');
    assert.ok(!panel(), 'a panel holding focus stayed open out of sight');
    assert.equal(s.focused(), 'Text', 'focus was lost with the panel that was closed');
    // The open category's panel is on screen, and a resize that stays narrow (a phone's keyboard) leaves it.
    await s.enter(s.byName('Text'));
    await act(async () => document.activeElement.click());
    await t.resize();
    assert.ok(panel(), 'a resize closed the panel of the open category');
  } finally {
    await t.done();
  }
});

await it('Toolbar in categories: what is opened in a category not shown stays through narrow resizes, and is shut when the row turns narrow', async () => {
  let presses = 0;
  function Outline() {
    const [open, setOpen] = React.useState(false);
    return h('button', { type: 'button', 'aria-label': 'Outline', 'aria-expanded': open, onClick: () => { presses += 1; setOpen(!open); } }, 'O');
  }
  const element = () => categorised({ textTools: h(Outline) });
  const button = (t) => t.view.container.querySelector('[aria-label="Outline"]');
  const expanded = (t) => button(t).getAttribute('aria-expanded') === 'true';
  // As an application's shortcut does, with the category it is in not open.
  const open = (t) => act(async () => button(t).click());

  let t = await turnable('narrow', element());
  try {
    await open(t);
    await t.resize();
    assert.ok(expanded(t), 'a resize of the height alone shut it');
    await t.turn(700);
    assert.ok(expanded(t), 'a resize that stayed narrow shut it');
    assert.equal(presses, 1, 'it was pressed with no crossing');
    await t.turn('wide');
    await t.turn('narrow');
    assert.ok(!expanded(t), 'the crossing did not shut it');
    assert.equal(presses, 2);
  } finally {
    await t.done();
  }

  // Drawn wide, and narrowed before any other resize.
  t = await turnable('wide', element());
  try {
    await open(t);
    await t.turn('narrow');
    assert.ok(!expanded(t), 'the first crossing was missed');
    // The window widens while the toolbar is not drawn, as a floating one with no selection is not.
    t.s.bar.style.display = 'none';
    await t.turn('wide');
    t.s.bar.style.display = '';
    await open(t);
    await t.turn('narrow');
    assert.ok(!expanded(t), 'a crossing was missed after a width the toolbar did not see');
  } finally {
    await t.done();
  }
});

// --- The notice where alternative text is not known (D13) ---------------------
// Firefox 120 to 127 and Safari 17.0 to 17.3 drop `content: … / …`, so they get the notice on ::before, inside the one
// condition that is true there and false everywhere else. jsdom runs neither, so what is held is the rules.
const OLD_ENGINES = '@supports not (content: "" / "x")';

/** A built sheet, cut in two: what stands inside the old engines' block, and everything else. */
async function rulesWithin(file) {
  const { readFileSync } = await import('node:fs');
  const css = unscaleCss(readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(css.includes(OLD_ENGINES), `${file}: no block for the engines that drop alternative text`);
  const block = css.slice(css.indexOf(OLD_ENGINES));
  let depth = 0;
  let end = block.indexOf('{');
  for (; end < block.length; end++) {
    if (block[end] === '{') depth++;
    if (block[end] === '}' && --depth === 0) break;
  }
  return { css, old: block.slice(block.indexOf('{') + 1, end), rest: css.replace(block.slice(0, end + 1), '') };
}

await it('Firefox 120 to 127 and Safari 17.0 to 17.3 read the new-tab notice before the link, in English or Greek, and once', async () => {
  for (const file of ['editor.css', 'components.css']) {
    const { old } = await rulesWithin(file);
    const rules = [...old.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => [m[1].trim(), m[2].split(';').map((d) => d.trim()).filter(Boolean)]);
    assert.deepEqual(
      rules.map(([selector]) => selector),
      [
        '.ekd-editor :where(a)[target="_blank"]::before',
        '.ekd-editor :where(a)[target="_blank"]:lang(el)::before',
        '.ekd-editor :where(a)[target="_blank"]:has(.sr-only)::before',
      ],
      `${file}: the fallback is not the English notice, then the Greek, then the exemption, which must come last to win`,
    );
    const [notice, greek, own] = rules.map(([, declarations]) => declarations);
    assert.equal(notice[0], 'content: "(opens in a new tab) "', `${file}: the words, with their space after and none before: Firefox runs a leading space into the link`);
    // Drawn as .sr-only draws: out of flow so no line breaks differently, clipped so nothing is seen.
    for (const declaration of ['position: absolute', 'width: 1px', 'height: 1px', 'margin: -1px', 'overflow: hidden', 'clip: rect(0, 0, 0, 0)', 'white-space: pre']) {
      assert.ok(notice.includes(declaration), `${file}: the fallback notice has no ${declaration}, and is drawn, or moves the line, or loses its space`);
    }
    assert.deepEqual(greek, ['content: "(ανοίγει σε νέα καρτέλα) "'], `${file}: a Greek passage is told in English, or the Greek rule draws`);
    assert.deepEqual(own, ['content: none'], `${file}: a link with its own notice is told twice`);
  }
});

await it('Current engines are given nothing new: the fallback is the only ::before on a link, and the names stay on ::after', async () => {
  for (const file of ['editor.css', 'components.css']) {
    const { rest, css } = await rulesWithin(file);
    assert.ok(!/\[target="_blank"\][^{},]*::before/.test(rest), `${file}: a ::before on a new-tab link outside the fallback is read by every engine`);
    assert.equal(css.split(OLD_ENGINES).length, 2, `${file}: the fallback is written twice`);
    // The three alternative texts, unchanged since 0.53.0, are the whole of a current engine's notice.
    assert.deepEqual(
      [...rest.matchAll(/\[target="_blank"\][^{}]*::after\s*\{\s*content:\s*([^;}]+)/g)].map((m) => m[1].trim()),
      ['"\\2060" / " (opens in a new tab)"', '"\\2060" / " (ανοίγει σε νέα καρτέλα)"', '"\\2060" / ""'],
      `${file}: what a current engine reads after a link has changed`,
    );
  }
});

// --- The arrow in a footnote entry (D13) ---------------------------------------
// An entry's text sits in the `li`, with no paragraph, so the arrow's scope names the entry itself.
async function arrowedIn(markup) {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../dist/styles/reset-only.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  // The rule that makes the box: the one with `content: ""`, as the case above finds it.
  const selector = [...css.matchAll(/([^{}]+)::after\s*\{([^}]*)\}/g)].find((m) => /content:\s*"";/.test(m[2]))[1].trim();
  const host = document.createElement('div');
  host.innerHTML = markup;
  return Object.fromEntries([...host.querySelectorAll('a[id]')].map((a) => [a.id, a.matches(selector)]));
}
const entry = (inner) => `<section class="ekd-footnotes"><ol><li class="ekd-footnote">${inner}</li></ol></section>`;

await it('A link in a footnote entry of a document that is not edited draws the arrow', async () => {
  assert.deepEqual(
    await arrowedIn(`<div class="ekd-editor ProseMirror" contenteditable="false">${entry(
      'Source <a id="out" href="https://example.org/x" target="_blank">the register</a>, <a id="page" href="/guide">a page</a>, <a id="here" href="#plates">the plates</a> and <em><a id="marked" href="https://example.org/y">a marked one</a></em>.',
    )}</div>${entry('<a id="static" href="https://example.org/z">a static surface</a>')}`),
    { out: true, page: true, here: true, marked: true, static: true },
  );
});

await it("A footnote's marker draws no arrow", async () => {
  assert.deepEqual(
    await arrowedIn(`<p>Cut in 1790<sup><a id="marker" class="ekd-footnote-ref" href="#fn-1">1</a></sup>.</p>${entry(
      'See note<sup><a id="in-entry" class="ekd-footnote-ref" href="#fn-2">2</a></sup>.',
    )}`),
    { marker: false, 'in-entry': false },
  );
});

await it("A footnote entry's way back to its marker draws no arrow, by its class or by role=doc-backlink", async () => {
  assert.deepEqual(
    await arrowedIn(entry('Dated. <a id="role" role="doc-backlink" href="#fnref-1">Back</a> <a id="classed" class="back" href="#fnref-1">Back</a>')),
    { role: false, classed: false },
  );
});

await it('A link in a footnote entry inside an editable editor draws no arrow', async () => {
  assert.deepEqual(
    await arrowedIn(`<div class="ekd-editor ProseMirror" contenteditable="true">${entry('Source <a id="writing" href="https://example.org/x" target="_blank">the register</a>')}</div>`),
    { writing: false },
  );
});

// --- A quiet button as wide as the label shown (D13) ---------------------------
// jsdom lays nothing out, so what is held is the markup, the name and the declarations; the widths were measured in
// three engines.
async function hiddenLabelStyle(file, button) {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const win = new JSDOM(`<style>${css}</style>${button.outerHTML}`).window;
  const of = (selector) => {
    const style = win.getComputedStyle(win.document.querySelector(selector));
    return Object.fromEntries(['position', 'inline-size', 'block-size', 'overflow', 'visibility', 'display'].map((p) => [p, style.getPropertyValue(p)]));
  };
  return { hidden: of('.ekd-button-label[data-hidden]'), shown: of('.ekd-button-label:not([data-hidden])') };
}

await it('Button holds the longer label\'s width unless a quiet one says holdWidth={false}', async () => {
  for (const props of [
    { variant: 'quiet' },
    { variant: 'quiet', holdWidth: true },
    { variant: 'secondary' },
    // The types refuse it; a caller without them is given the default, not a box that changes size.
    { variant: 'primary', holdWidth: false },
    { holdWidth: false },
  ]) {
    for (const pending of [false, true]) {
      const view = await mount(h(Button, { ...props, pending, pendingLabel: 'Signing out…' }, 'Sign out'));
      const button = view.container.querySelector('button');
      assert.ok(!button.hasAttribute('data-hold-width'), `${JSON.stringify(props)} gives up the held width`);
      for (const file of ['button.css', 'components.css']) {
        const { hidden } = await hiddenLabelStyle(file, button);
        assert.notEqual(hidden.position, 'absolute', `${file}: ${JSON.stringify(props)}: the label not shown has left the cell, and the button moves`);
        assert.notEqual(hidden['inline-size'], '0px', `${file}: ${JSON.stringify(props)}: the label not shown takes no width`);
      }
      await view.unmount();
    }
  }
});

await it('With holdWidth={false} the label not shown takes no room, at rest and while waiting', async () => {
  for (const pending of [false, true]) {
    const view = await mount(h(Button, { variant: 'quiet', holdWidth: false, pending, pendingLabel: 'Signing out…' }, 'Sign out'));
    const button = view.container.querySelector('button');
    assert.equal(button.getAttribute('data-hold-width'), 'false');
    assert.ok(!button.hasAttribute('holdwidth'), 'the prop reached the DOM');
    for (const file of ['button.css', 'components.css']) {
      const { hidden, shown } = await hiddenLabelStyle(file, button);
      assert.equal(hidden.position, 'absolute', `${file}: the label not shown is in the cell, and sets its width`);
      assert.equal(hidden['inline-size'], '0px', `${file}: the label not shown, out of flow, can still widen the page`);
      assert.equal(hidden['block-size'], '0px', `${file}: at no width its words stack, and can lengthen the page`);
      assert.equal(hidden.overflow, 'hidden', `${file}: its words spill from a box of no size`);
      assert.equal(hidden.visibility, 'hidden', `${file}: the label not shown is read`);
      assert.notEqual(hidden.display, 'none', `${file}: the label is taken out of the page, which a screen reader may announce differently`);
      assert.notEqual(shown.position, 'absolute', `${file}: the label shown takes no room either`);
    }
    await view.unmount();
  }
});

await it('With holdWidth={false} the pressed button is named as before: the waiting label alone', async () => {
  const markup = async (extra, pending) => {
    const view = await mount(h(Button, { variant: 'quiet', pending, pendingLabel: 'Signing out…', ...extra }, 'Sign out'));
    const button = view.container.querySelector('button');
    const read = [...button.querySelectorAll('.ekd-button-label:not([aria-hidden])')].map((node) => node.textContent);
    button.removeAttribute('data-hold-width');
    const html = button.outerHTML;
    await view.unmount();
    return { read, html };
  };
  for (const [pending, name] of [[false, 'Sign out'], [true, 'Signing out…']]) {
    const fitted = await markup({ holdWidth: false }, pending);
    assert.deepEqual(fitted.read, [name]);
    assert.equal(fitted.html, (await markup({}, pending)).html, 'the option changes more than the attribute the width is drawn from');
  }
});

// --- A dialog body's children and their margins (D13) --------------------------
// The body is a grid with a gap, and a grid does not collapse a child's margin into it: the browser's own 1em round a
// paragraph stood on top of the padding and the gap.
await it("A dialog body's direct children keep no block margin, so its gap is their whole spacing", async () => {
  const { readFileSync } = await import('node:fs');
  for (const file of ['dialog.css', 'components.css']) {
    const css = readFileSync(new URL(`../dist/styles/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const win = new JSDOM(`<style>p, ul, figure { margin-block: 1em; }</style><style>${css}</style><div class="ekd-dialog-body">
      <p id="notice">Notice.</p><ul id="list"></ul><figure id="figure"></figure><div><p id="deeper">Nested.</p></div></div>`).window;
    const margin = (id) => win.getComputedStyle(win.document.getElementById(id)).getPropertyValue('margin-block');
    for (const id of ['notice', 'list', 'figure']) assert.match(margin(id), /^0(px)?$/, `${file}: ${id} keeps its own margin on top of the body's gap`);
    assert.equal(margin('deeper'), '1em', `${file}: the rule reaches past the body's direct children`);
  }
});

// --- What the last slices of the /4 adoption worked round (December 2026) -------------------------------------------
// Thirteen small things, each guarded where it can be: the markup and the keys by jsdom, the rules by their text.
async function builtSheet(name) {
  const { readFileSync } = await import('node:fs');
  return readFileSync(new URL(`../dist/styles/${name}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
}

await it('A Button that is unavailable stays a stop in a toolbar and does nothing; a disabled one is passed', async () => {
  let pressed = 0;
  const view = await mount(
    h(Toolbar, { label: 'Table' },
      h(Button, { id: 'add', variant: 'quiet', size: 'small', icon: SearchIcon, label: 'Add row' }),
      h(Button, { id: 'merge', variant: 'quiet', size: 'small', icon: SearchIcon, label: 'Merge cells', unavailable: true, onClick: () => pressed++ }),
      h(Button, { id: 'split', variant: 'quiet', size: 'small', icon: SearchIcon, label: 'Split cell', disabled: true }),
      h(Button, { id: 'last', variant: 'quiet', size: 'small', icon: SearchIcon, label: 'Delete row' }),
    ),
  );
  const $ = (id) => document.getElementById(id);
  assert.equal($('merge').getAttribute('aria-disabled'), 'true');
  assert.ok(!$('merge').hasAttribute('aria-busy'), 'an unavailable button says it is waiting');
  assert.ok(!$('merge').disabled, 'an unavailable button is disabled, and leaves the Tab order');
  assert.ok(!$('add').hasAttribute('aria-disabled'), 'a button that is available says it is not');
  $('add').focus();
  const press = async (init) => act(async () => key(document.activeElement, init));
  await press({ key: 'ArrowRight' });
  assert.equal(document.activeElement.id, 'merge', 'the arrow keys pass an unavailable button');
  await act(async () => $('merge').click());
  assert.equal(pressed, 0, 'an unavailable button was pressed');
  // The click is cancelled, so a form's implicit submission is too.
  let event;
  await act(async () => { event = new window.MouseEvent('click', { bubbles: true, cancelable: true }); $('merge').dispatchEvent(event); });
  assert.ok(event.defaultPrevented);
  await press({ key: 'ArrowRight' });
  assert.equal(document.activeElement.id, 'last', 'the arrow keys stopped on a disabled button');
  // It is available again, and presses.
  await view.rerender(h(Toolbar, { label: 'Table' }, h(Button, { id: 'merge', variant: 'quiet', icon: SearchIcon, label: 'Merge cells', unavailable: false, onClick: () => pressed++ })));
  assert.ok(!$('merge').hasAttribute('aria-disabled'));
  await act(async () => $('merge').click());
  assert.equal(pressed, 1);
  await view.unmount();
});

await it('An unavailable Button in a toolbar is drawn as a disabled toggle is, and as it was anywhere else', async () => {
  const win = new JSDOM(`<style>${await builtSheet('components.css')}</style>
    <div class="ekd-toolbar"><button id="in" class="ekd-button" data-variant="quiet" aria-disabled="true"></button>
      <button id="busy" class="ekd-button" data-variant="quiet" aria-disabled="true" aria-busy="true"></button>
      <button id="native" class="ekd-button" data-variant="quiet" disabled></button>
      <button id="on" class="ekd-button" data-variant="quiet"></button></div>
    <button id="out" class="ekd-button" data-variant="quiet" aria-disabled="true"></button>
    <button id="outbusy" class="ekd-button" data-variant="quiet" aria-disabled="true" aria-busy="true"></button>
    <button id="outsecondary" class="ekd-button" data-variant="secondary" aria-disabled="true"></button>`).window;
  const style = (id, p) => win.getComputedStyle(win.document.getElementById(id)).getPropertyValue(p);
  // The disabled toggle's own look, read from the same sheet: jsdom writes a transparent border as rgba(0, 0, 0, 0).
  const toggled = new JSDOM(`<style>${await builtSheet('components.css')}</style><button id="t" class="ekd-toggle" aria-disabled="true"></button>`).window;
  const faded = ['background', 'color', 'border-color'].map((p) => toggled.getComputedStyle(toggled.document.getElementById('t')).getPropertyValue(p));
  assert.equal(faded[1], 'var(--fg-3)');
  assert.deepEqual(['background', 'color', 'border-color'].map((p) => style('in', p)), faded, 'in a toolbar it is not drawn as a disabled toggle');
  // A quiet one outside a toolbar has the same look: no ground, no border, the words in --fg-3, and the cursor of a thing
  // that cannot be used. The gate's sunken ground stays for a button that is waiting and for the filled variants.
  assert.deepEqual(['background', 'color', 'border-color'].map((p) => style('out', p)), faded, 'a quiet unavailable button outside a toolbar takes the gate look');
  assert.equal(style('out', 'cursor'), 'not-allowed');
  assert.equal(style('outbusy', 'background'), 'var(--bg-surface-2)', 'a quiet button that is waiting lost the gate look');
  assert.equal(style('outsecondary', 'background'), 'var(--bg-surface-2)', 'a bordered unavailable button lost the gate look');
  const own = await builtSheet('button.css');
  assert.match(own, /\.ekd-button\[data-variant="quiet"\]\[aria-disabled="true"\]:not\(\[aria-busy="true"\]\) \{[^}]*background: transparent[^}]*cursor: not-allowed/);
  assert.match(own, /@media \(forced-colors: active\) \{[^@]*\.ekd-button\[data-variant="quiet"\]\[aria-disabled="true"\]:not\(\[aria-busy="true"\]\) \{ color: GrayText; \}/);
  assert.equal(style('busy', 'background'), 'var(--bg-surface-2)', 'a button that is waiting changed in a toolbar');
  assert.equal(style('native', 'background'), 'var(--bg-surface-2)', 'a disabled button changed in a toolbar');
  assert.notEqual(style('on', 'color'), 'var(--fg-3)', 'a button that is available is faded in a toolbar');
  // The sheet that ships with the toolbar carries it, and the forced-colours line, with no class of the button's own.
  const sheet = await builtSheet('toolbar.css');
  assert.match(sheet, /\.ekd-toolbar \[data-variant\]\[aria-disabled="true"\]:not\(\[aria-busy="true"\]\) \{[^}]*background: transparent/);
  assert.match(sheet, /@media \(forced-colors: active\) \{\s*\.ekd-toolbar \[data-variant\]\[aria-disabled="true"\]:not\(\[aria-busy="true"\]\) \{ color: GrayText; \}/);
});

await it('Toolbar: asking for `narrow` in a wide window, with no resize, hands focus to the category button and shuts what the form hides', async () => {
  const restore = await atWidth('wide');
  const view = await mount(categorised({ narrow: false }));
  try {
    const s = onScreen(view);
    // Wide: the tools are in the row, and focus is on one in the Emphasis group.
    assert.ok(s.row().includes('Bold'), 'the wide row does not show Bold');
    await act(async () => s.byName('Bold').focus());
    assert.equal(s.focused(), 'Bold');
    // The application asks for the narrow form. The window did not change, so no resize event comes: the toolbar
    // must read the change of form itself, or focus is left on a control that is no longer drawn.
    await view.rerender(categorised({ narrow: true }));
    assert.ok(!s.row().includes('Bold'), 'the narrow form did not hide the tools');
    assert.equal(s.focused(), 'Emphasis', 'focus stayed on a control that is not drawn, and was not handed to its category button');
    // And the other way: given the row back, focus goes to a tool that is drawn.
    await act(async () => s.byName('Emphasis').focus());
    await view.rerender(categorised({ narrow: false }));
    assert.ok(s.row().includes('Bold'), 'the wide row did not return');
    assert.notEqual(s.focused(), 'Emphasis', 'focus stayed on a category button the wide row does not draw');
  } finally {
    await view.unmount();
    restore();
  }
});

await it('A toolbar\'s tooltipPlacement reaches every tool: an icon-only Button, and a Tooltip with no placement of its own', async () => {
  const bar = (props, ...tools) => h(Toolbar, { label: 'Tools', ...props }, ...tools);
  const sides = (view) => [...view.container.querySelectorAll('.ekd-tooltip')].map((el) => el.getAttribute('data-placement'));
  const tools = [
    h(Button, { key: 'a', variant: 'quiet', icon: SearchIcon, label: 'Find' }),
    h(Tooltip, { key: 'b', content: 'Bold' }, h(ToggleButton, { label: 'Bold', pressed: false }, h('svg'))),
    h(Tooltip, { key: 'c', content: 'Italic', placement: 'bottom' }, h(ToggleButton, { label: 'Italic', pressed: false }, h('svg'))),
  ];
  let view = await mount(bar({ tooltipPlacement: 'top' }, ...tools));
  assert.deepEqual(sides(view), ['top', 'top', 'bottom'], 'a tooltip in the row opens where the row asks, and one that says its own keeps it');
  await view.unmount();
  view = await mount(bar({}, ...tools));
  assert.deepEqual(sides(view), ['bottom', 'bottom', 'bottom'], 'a row with no tooltipPlacement changed where its tooltips open');
  await view.unmount();
  view = await mount(h('div', null, bar({ tooltipPlacement: 'top' }), h(Button, { variant: 'quiet', icon: SearchIcon, label: 'Outside' })));
  assert.deepEqual(sides(view), ['bottom'], 'a tooltip beside the row took its side');
  await view.unmount();
});

await it('A chosen cell\'s wash and edge are not printed, and a head cell keeps its own ground', async () => {
  const { selectors, everything } = cssRules(await builtSheet('components.css'));
  const PRINT = '@media print';
  const own = '.ekd-editor :is(th, td):is([data-cell-selected], .selectedCell)';
  const print = everything.find((b) => b.inner && b.prelude === PRINT && b.inner.some((r) => selectors(r.prelude).includes(own)));
  assert.ok(print, 'a chosen cell is printed with its wash');
  const body = (selector) => print.inner.find((r) => selectors(r.prelude).includes(selector))?.body.replace(/\s+/g, ' ').trim();
  assert.equal(body(own), 'background: transparent; box-shadow: none;');
  assert.equal(body('.ekd-editor th:is([data-cell-selected], .selectedCell)'), 'background: var(--bg-surface-2);', 'a chosen head cell is printed with no ground');
  // After the rule it undoes, at its weight, so it wins on paper.
  const flat = [];
  const walk = (list, context) => list.forEach((b) => (b.inner ? walk(b.inner, b.prelude) : flat.push({ context, selectors: selectors(b.prelude) })));
  walk(everything, '');
  const at = (context) => flat.findIndex((r) => r.context === context && r.selectors.includes(own));
  assert.ok(at(PRINT) > at(''), 'the print rule is before the wash it takes away');
});

await it('Toolbar takes `narrow`: the attribute for a row of categories only, and the query\'s rules repeated under it one for one', async () => {
  const tools = (props) => h(Toolbar, { label: 'Table', floating: true, categories: [{ label: 'Rows', icon: h('svg'), tools: h(ToggleButton, { label: 'Row', pressed: false }, h('svg')) }, { tool: h(Button, { label: 'Size', icon: SearchIcon, variant: 'quiet' }) }], ...props });
  const bar = (view) => view.container.querySelector('[role="toolbar"]');
  let view = await mount(tools({ narrow: true }));
  assert.ok(bar(view).hasAttribute('data-narrow'));
  await view.rerender(tools({ narrow: false }));
  assert.ok(!bar(view).hasAttribute('data-narrow'));
  await view.rerender(tools({}));
  assert.ok(!bar(view).hasAttribute('data-narrow'), 'a row that did not ask is narrow');
  await view.unmount();
  view = await mount(h(Toolbar, { label: 'Plain', narrow: true }, h(ToggleButton, { label: 'Bold', pressed: false }, h('svg'))));
  assert.ok(!bar(view).hasAttribute('data-narrow'), 'a row with no categories has a narrow form');
  await view.unmount();

  // The rules: each rule of the query for the categories has its twin under the attribute, with the same body, and in the
  // same order, so what the window does at 759px the attribute does at any width.
  const sheet = await builtSheet('toolbar.css');
  const { everything, selectors } = cssRules(sheet);
  const query = everything.find((b) => b.inner && b.prelude === '@media (max-width: 759px)' && b.inner.some((r) => selectors(r.prelude).includes('.ekd-toolbar-group[data-open]')));
  assert.ok(query, 'the categories\' query is not in the toolbar\'s sheet');
  const norm = (text) => text.replace(/\s+/g, ' ').trim();
  const twin = (selector) => `.ekd-toolbar[data-narrow] ${selector}`;
  const top = everything.filter((b) => !b.inner);
  const motion = everything.find((b) => b.inner && b.prelude === '@media (prefers-reduced-motion: reduce)' && b.inner.some((r) => selectors(r.prelude).includes('.ekd-toolbar-group[data-swap][data-open]')));
  for (const [rules, where] of [[query.inner, top], [motion.inner, everything.filter((b) => b.inner && b.prelude === '@media (prefers-reduced-motion: reduce)').flatMap((b) => b.inner)]]) {
    for (const rule of rules) {
      const twins = selectors(rule.prelude).map(twin);
      const found = where.find((r) => twins.every((s) => selectors(r.prelude).includes(s)) && selectors(r.prelude).length === twins.length);
      assert.ok(found, `${rule.prelude} has no twin under [data-narrow]`);
      assert.equal(norm(found.body), norm(rule.body), `the twin of ${rule.prelude} is not the query's rule`);
    }
  }
  // A window that is not narrow, and no attribute: none of them apply.
  const wide = new JSDOM(`<style>${sheet}</style><div class="ekd-toolbar"><span class="ekd-toolbar-category-slot" id="slot"></span><span class="ekd-toolbar-entry-rule" id="rule"></span></div>
    <div class="ekd-toolbar" data-narrow><span class="ekd-toolbar-category-slot" id="slot2"></span><span class="ekd-toolbar-entry-rule" id="rule2"></span></div>`).window;
  const display = (id) => wide.getComputedStyle(wide.document.getElementById(id)).getPropertyValue('display');
  assert.equal(display('slot'), 'none', 'the wide row changed');
  assert.notEqual(display('rule'), 'none', 'the wide row changed');
  assert.deepEqual([display('slot2'), display('rule2')], ['contents', 'none'], 'the attribute does not give the narrow form');
});

await it('A key hint in the tooltip of an icon-only Button, after its name, and the name is still not read twice', async () => {
  const view = await mount(h(Button, { id: 'find', variant: 'quiet', icon: SearchIcon, label: 'Find', 'aria-keyshortcuts': 'Control+F', keyHint: h(Kbd, null, 'Ctrl+F') }));
  const tip = view.container.querySelector('[role="tooltip"]');
  assert.equal(tip.textContent, 'FindCtrl+F');
  assert.equal(tip.querySelector('kbd')?.getAttribute('aria-hidden'), 'true', 'a screen reader is read the key twice: it has aria-keyshortcuts');
  assert.equal(tip.firstChild.textContent, 'Find', 'the name is not first');
  assert.ok(!document.getElementById('find').hasAttribute('aria-describedby'), 'the tooltip is tied to a button whose name it repeats, and read twice');
  assert.equal(document.getElementById('find').getAttribute('aria-label'), 'Find');
  await view.unmount();
  // As it was: no hint, no change; and a hint written into the content is the application's own tie, as before.
  const plain = await mount(h(Button, { id: 'p', variant: 'quiet', icon: SearchIcon, label: 'Find' }));
  assert.equal(plain.container.querySelector('[role="tooltip"]').textContent, 'Find');
  await plain.unmount();
  const own = await mount(h(Tooltip, { content: 'Find', keyHint: h(Kbd, null, 'Ctrl+F') }, h(ToggleButton, { id: 'o', label: 'Find', pressed: false }, h('svg'))));
  assert.equal(own.container.querySelector('[role="tooltip"]').textContent, 'FindCtrl+F');
  assert.ok(!document.getElementById('o').hasAttribute('aria-describedby'));
  await own.unmount();
});

await it('A compact field with its label hidden shows a placeholder, and the label stays its name', async () => {
  const view = await mount(h(TextField, { id: 'f', compact: true, labelHidden: true, label: 'Find', placeholder: 'Find in the document', type: 'search' }));
  const input = document.getElementById('f');
  const label = view.container.querySelector('label');
  assert.equal(input.getAttribute('placeholder'), 'Find in the document');
  assert.equal(label.getAttribute('for'), 'f');
  assert.ok(label.classList.contains('sr-only'), 'the label is drawn');
  assert.equal(label.textContent, 'Find');
  assert.equal(input.labels[0], label, 'the label is not the input\'s name');
  assert.equal(view.container.querySelector('.ekd-field').getAttribute('data-size'), 'small');
  await view.rerender(h(TextField, { id: 'f', label: 'Find' }));
  assert.ok(!view.container.querySelector('label').classList.contains('sr-only'), 'a field that did not hide its label has it hidden');
  assert.ok(!view.container.querySelector('.ekd-field').hasAttribute('data-size'));
  assert.ok(!input.hasAttribute('placeholder'));
  await view.unmount();
  // A hidden label is seen by nobody, so an empty one would leave the field nameless without anyone noticing: the types
  // refuse a missing one and an element, and the empty string, which no type refuses, throws at render.
  const logged = console.error;
  console.error = () => {};
  try {
    for (const empty of ['', '   ', null, undefined]) {
      await assert.rejects(
        async () => (await mount(h(TextField, { id: 'n', compact: true, labelHidden: true, label: empty, placeholder: 'Find' }))).unmount(),
        /TextField: a field with labelHidden needs a label/,
        `a hidden label of ${JSON.stringify(empty)} was drawn`,
      );
    }
  } finally {
    console.error = logged;
  }
  // A visible label is as it was, empty or not: it is the application's to read.
  const plain = await mount(h(TextField, { id: 'v', label: 'Find' }));
  assert.equal(plain.container.querySelector('label').textContent, 'Find');
  await plain.unmount();
  // The look: 32px at the least, 44px by touch (the unscaled sheet), and a placeholder in --fg-2.
  const css = await builtSheet('form.css');
  const { everything, selectors, ruleFor, declared } = cssRules(css);
  assert.equal(declared(ruleFor('.ekd-field[data-size="small"] > input.ekd-field-input'), 'min-block-size'), 'var(--sp-7)');
  const touch = everything.find((b) => b.inner && b.prelude === '@media (pointer: coarse), (max-width: 759px)' && b.inner.some((r) => selectors(r.prelude).includes('.ekd-field[data-size="small"] > input.ekd-field-input')));
  assert.equal(declared(ruleFor('.ekd-field[data-size="small"] > input.ekd-field-input', touch.inner), 'min-block-size'), '44px');
  assert.equal(declared(ruleFor('.ekd-field-input::placeholder'), 'color'), 'var(--fg-2)', 'the placeholder is not an ink the contrast guard measures');
  assert.equal(declared(ruleFor('.ekd-field-input::placeholder'), 'opacity'), '1');
});

await it('A Checkbox that is a row is 44px tall by touch, and the form\'s checkbox is as it was', async () => {
  const view = await mount(h('div', null, h(Checkbox, { id: 'a', label: 'Ignore accents', row: true }), h(Checkbox, { id: 'b', label: 'Remember me' })));
  const row = (id) => document.getElementById(id).closest('label');
  assert.ok(row('a').hasAttribute('data-row'));
  assert.ok(!row('b').hasAttribute('data-row'), 'a checkbox that did not ask is a row');
  assert.ok(!document.getElementById('a').hasAttribute('row'), 'the prop reached the input');
  await view.unmount();
  const css = await builtSheet('form.css');
  const { everything, selectors, ruleFor, declared } = cssRules(css);
  const touch = everything.find((b) => b.inner && b.prelude === '@media (pointer: coarse), (max-width: 759px)' && b.inner.some((r) => selectors(r.prelude).includes('.ekd-choice[data-row]')));
  assert.ok(touch, 'the row has no touch rule');
  assert.equal(declared(ruleFor('.ekd-choice[data-row]', touch.inner), 'min-block-size'), '44px');
  assert.equal(declared(ruleFor('.ekd-choice[data-row]', touch.inner), 'align-items'), 'center');
  // Nothing outside that query sets the row's height: a pointer that is fine and a wide window keep the box's own.
  const outside = everything.filter((b) => !b.inner && selectors(b.prelude).some((s) => s.includes('[data-row]')));
  assert.deepEqual(outside.map((b) => b.prelude), [], 'the row is 44px tall for a fine pointer too');
});

await it('A ToggleButton given pressed={null} is no toggle: no aria-pressed, and the others as before', async () => {
  const view = await mount(h('div', null,
    h(ToggleButton, { id: 'more', label: 'More search options', pressed: null, 'aria-expanded': false }, h('svg')),
    h(ToggleButton, { id: 'on', label: 'On', pressed: true }, h('svg')),
    h(ToggleButton, { id: 'off', label: 'Off', pressed: false }, h('svg'))));
  assert.ok(!document.getElementById('more').hasAttribute('aria-pressed'), 'a button that is not a toggle says it is pressed or not');
  assert.equal(document.getElementById('more').getAttribute('aria-expanded'), 'false');
  assert.equal(document.getElementById('on').getAttribute('aria-pressed'), 'true');
  assert.equal(document.getElementById('off').getAttribute('aria-pressed'), 'false');
  assert.ok(document.getElementById('more').classList.contains('ekd-toggle'), 'it has not the toggle\'s skin');
  await view.unmount();
});

await it('A menu opened from a bar docked at the top hangs from its button, over the bars below that bar and not under them', async () => {
  const { placeMenu } = await import('../dist/src/components/menuPlacement.js');
  const menu = { size: { width: 200, height: 160 }, viewport: { width: 1280, height: 800 }, align: 'end' };
  const top = { top: 0, bottom: 52 };
  const row = { top: 52, bottom: 98 };
  const foot = { top: 768, bottom: 800 };
  const account = { x: 1200, y: 6, width: 40, height: 40 };
  // The account button is in the top bar: the list is 6px under it, though a sticky row is docked beneath the bar.
  assert.equal(placeMenu({ ...menu, trigger: account, home: top, bars: [top, row] }).y, 52, 'the list stands under the row that the top bar is over');
  assert.equal(placeMenu({ ...menu, trigger: account, home: top, bars: [top] }).y, 52);
  assert.equal(placeMenu({ ...menu, trigger: account, home: top, bars: [row, top] }).y, 52, 'the bars are taken in the order they were found');
  // The same bars, a button in the text: both bars limit the list, as before.
  assert.equal(placeMenu({ ...menu, trigger: { x: 600, y: 300, width: 40, height: 40 }, bars: [top, row] }).y, 346);
  assert.equal(placeMenu({ ...menu, trigger: { x: 600, y: 60, width: 40, height: 30 }, home: row, bars: [top, row] }).y, 96, 'a button in the row opens under the button, and the top bar above it still limits the list');
  // A bar at the foot is still kept clear of, from a button in the top bar and a button above it.
  const tall = placeMenu({ ...menu, size: { width: 200, height: 900 }, trigger: account, home: top, bars: [top, row, foot] });
  assert.ok(tall.y + (tall.maxHeight ?? 900) <= 764 + 0.01, 'a list from the top bar went under the status line');
  // A button that is not in a bar, with the same bars: unchanged from before.
  assert.equal(placeMenu({ ...menu, trigger: { x: 600, y: 120, width: 40, height: 40 }, bars: [top, row] }).y, 166);
  // A button in the text that has scrolled behind the docked top bar is drawn where the bar is, and is not in it: the
  // caller says which bar holds the button, and with none the docked bars and the sticky row are still kept clear of.
  {
    const behind = { x: 600, y: 10, width: 40, height: 30 };
    const placed = placeMenu({ ...menu, trigger: behind, bars: [top, row] });
    assert.ok(placed.y >= row.bottom, `a list from a button behind the top bar went under the bars, at ${placed.y}`);
    assert.ok(placeMenu({ ...menu, trigger: behind, home: top, bars: [top, row] }).y < row.bottom, 'the same button in the bar is not limited by it: the case does not tell the two apart');
    // `holdingBar` is containment in the document, not geometry: a button inside a bar has its rectangle, one drawn
    // over a bar without being inside it has none.
    const { holdingBar } = await import('../dist/src/components/pageBar.js');
    const bar = document.createElement('div');
    bar.setAttribute('data-page-bar', '');
    bar.getBoundingClientRect = () => ({ top: 0, bottom: 52, left: 0, right: 1280, width: 1280, height: 52 });
    const inside = document.createElement('button');
    const outside = document.createElement('button');
    bar.append(inside);
    document.body.append(bar, outside);
    assert.deepEqual(holdingBar(inside), { top: 0, bottom: 52 });
    assert.equal(holdingBar(outside), undefined, 'a button outside the bar was taken to be in it');
    bar.remove();
    outside.remove();
  }
  // The bars ABOVE the button's own bar still limit the list: a menu from a bar low in the window that opens upward
  // does not climb under a bar that stands over that one, as the text's list does not.
  {
    const above = { top: 0, bottom: 60 };
    const home = { top: 700, bottom: 760 };
    const low = { x: 600, y: 706, width: 40, height: 40 };
    const tallMenu = { ...menu, size: { width: 200, height: 700 } };
    const placed = placeMenu({ ...tallMenu, trigger: low, home, bars: [above, home] });
    assert.ok(placed.y >= above.bottom, `a list from a bar that opens upward went under the bar above it, at ${placed.y}`);
    // The bar the button is in is no limit to it, and the one above it is: the same list without the home bar is the same.
    assert.equal(placed.y, placeMenu({ ...tallMenu, trigger: low, bars: [above] }).y);
    assert.ok(placeMenu({ ...tallMenu, trigger: low, bars: [] }).y < above.bottom, 'the case does not reach the bar above: nothing limits the list without it');
  }
  // A window that has scrolled the text under the bar: the button is still in the bar.
  assert.equal(placeMenu({ ...menu, trigger: account, home: top, bars: [top, row], viewport: { y: 0, width: 1280, height: 800 } }).y, 52);
});

await it('optionListBand with overFoot reaches the window\'s foot, and the top bars still limit it', async () => {
  const { optionListBand } = await import('../dist/src/components/optionListHelpers.js');
  const top = { top: 0, bottom: 52 };
  const foot = { top: 768, bottom: 800 };
  assert.deepEqual(optionListBand([top, foot], { height: 800 }), { top: 52, bottom: 768 });
  assert.deepEqual(optionListBand([top, foot], { height: 800 }, { overFoot: true }), { top: 52, bottom: 800 });
  assert.deepEqual(optionListBand([top, foot], { height: 800 }, { overFoot: false }), { top: 52, bottom: 768 });
  assert.deepEqual(optionListBand([foot], { y: 100, height: 700 }, { overFoot: true }), { top: 100, bottom: 800 });
});

await it('data-caption-room keeps the empty caption\'s line under a table with no cursor, hidden, and drawn where the cursor is; printed it takes none; without it nothing changes', async () => {
  const sheet = await builtSheet('editor.css');
  const win = (editor, figure, empty) => new JSDOM(`<style>${sheet}</style><div class="ekd-editor"${editor}><figure class="ekd-table"${figure}><figcaption id="cap" class="ekd-table-caption"${empty ? ' data-caption-empty=""' : ''}>${empty ? '' : 'Table 1. Rates'}</figcaption></figure></div>`).window;
  const look = (editor, figure, empty) => {
    const window = win(editor, figure, empty);
    const style = window.getComputedStyle(window.document.getElementById('cap'));
    return `${style.getPropertyValue('display')} ${style.getPropertyValue('visibility')}`;
  };
  // The line is the caption's box (display block) which does not draw (visibility hidden): the line below stays put.
  assert.equal(look(' data-caption-room=""', '', true), 'block hidden', 'the empty caption does not keep its line under a table with no cursor');
  assert.equal(look(' data-caption-room=""', ' data-table-current=""', true), 'block visible', 'the empty caption is not drawn where its table has the cursor');
  // Without the option the caption takes no room until the cursor is in, and that moves the line below it, as it did.
  assert.equal(look('', '', true), 'none visible', 'the default changed: an empty caption keeps its room without the option');
  assert.equal(look('', ' data-table-current=""', true), 'block visible');
  // A caption that has text is drawn whatever the option says.
  assert.equal(look(' data-caption-room=""', '', false), 'block visible');
  // Printed, a caption that is empty takes no room, with the option or without it: the rules are in the print query.
  const { everything, selectors, declared } = cssRules(sheet);
  const print = everything.filter((b) => b.inner && /^@media print$/.test(b.prelude));
  const room = '.ekd-editor[data-caption-room] .ekd-table-caption[data-caption-empty]';
  const shown = '.ekd-editor[data-caption-room] :is(.ekd-table[data-table-current], [data-table-current] > .ekd-table, .ekd-table:focus-within) .ekd-table-caption[data-caption-empty]';
  const printed = (selector) => print.flatMap((b) => b.inner).filter((r) => selectors(r.prelude).includes(selector)).map((r) => declared(r, 'display'));
  assert.deepEqual(printed(room), ['none'], 'a printed empty caption keeps its room when the option is on');
  assert.deepEqual(printed(shown), ['none'], 'a printed empty caption is drawn where its table has the cursor, with the option on');
});

await it('SyncStatus draws the short words in the compact form, and a screen reader hears them and then the sentence', async () => {
  const sentence = 'Not connected. Editing is paused.';
  const status = (extra) => h(SyncStatus, { state: 'error', label: sentence, announceAfterMs: 100, onClick: () => {}, ...extra });
  const view = await mount(status({ short: 'Offline', compact: true }));
  const control = view.container.querySelector('.ekd-sync-control');
  assert.equal(view.container.querySelector('.ekd-sync-label').textContent, 'Offline');
  assert.equal(control.textContent, `Offline ${sentence}`, 'the name does not start with the words that are drawn');
  assert.ok(control.querySelector('.sr-only'), 'the sentence is drawn');
  assert.equal(view.container.querySelector('[role="status"]').textContent, '', 'it was announced at once');
  // The words that are drawn are said once: the same as the sentence adds nothing, and a sentence that begins with them
  // adds what follows, so the name is the sentence. A sentence that merely runs on into a longer word does not count.
  for (const [short, label, name] of [
    ['In sync', 'In sync', 'In sync'],
    ['Offline', 'Offline. Not connected. Editing is paused.', 'Offline. Not connected. Editing is paused.'],
    ['Sync', 'Synchronising', 'Sync Synchronising'],
  ]) {
    await view.rerender(status({ short, label, compact: true }));
    assert.equal(view.container.querySelector('.ekd-sync-control').textContent, name, `${short} beside ${label} is not said once`);
    assert.equal(view.container.querySelector('.ekd-sync-label').textContent, short);
  }
  await view.rerender(status({ short: 'Offline', compact: true }));
  // As it was: no `short`, or not compact, draws the sentence and nothing else.
  for (const extra of [{}, { short: 'Offline' }, { compact: true }, { short: 'Offline', compact: false }]) {
    await view.rerender(status(extra));
    assert.equal(view.container.querySelector('.ekd-sync-label').textContent, sentence);
    assert.ok(!view.container.querySelector('.ekd-sync-control .sr-only'));
    assert.equal(view.container.querySelector('.ekd-sync-control').textContent, sentence);
  }
  await view.unmount();
});

await it('TextArea passes maxLength to the textarea as TextField does to its input, and says nothing of it', async () => {
  const view = await mount(h('div', null,
    h(TextArea, { id: 'alt', label: 'Alt text', maxLength: 125 }),
    h(TextField, { id: 'line', label: 'Caption', maxLength: 125 })));
  assert.equal(document.getElementById('alt').getAttribute('maxlength'), '125');
  assert.equal(document.getElementById('line').getAttribute('maxlength'), '125');
  // No counter, no live region, no description: the limit is the browser's and the package writes no sentence for it.
  assert.equal(document.querySelectorAll('[aria-live]').length, 0, 'a maxLength added a live region');
  assert.ok(!document.getElementById('alt').hasAttribute('aria-describedby'), 'a maxLength added a description');
  await view.unmount();
  // With a counter, `maximum` still does not set maxlength.
  const counted = await mount(h(TextArea, { id: 'c', label: 'Message', maximum: 10, remainingLabel: (n) => `${n} left` }));
  assert.ok(!document.getElementById('c').hasAttribute('maxlength'));
  await counted.unmount();
});

// --- Slice D16: a mixed toggle, a read-only field, a toggle that opens a panel, and the three dots --------------------

await it('A ToggleButton given pressed="mixed" says so, keeps its name, and the other states are as they were', async () => {
  let pressed = 0;
  const view = await mount(h('div', null,
    h(ToggleButton, { id: 'mixed', label: 'First-line indent', pressed: 'mixed', onClick: () => pressed++ }, h('svg')),
    h(ToggleButton, { id: 'on', label: 'On', pressed: true }, h('svg')),
    h(ToggleButton, { id: 'off', label: 'Off', pressed: false }, h('svg')),
    h(ToggleButton, { id: 'none', label: 'None', pressed: null }, h('svg'))));
  const $ = (id) => document.getElementById(id);
  assert.equal($('mixed').getAttribute('aria-pressed'), 'mixed');
  assert.equal($('mixed').getAttribute('aria-label'), 'First-line indent', 'the name changed with the state');
  assert.equal($('mixed').getAttribute('type'), 'button');
  assert.ok(!$('mixed').hasAttribute('aria-checked'), 'a toggle button says aria-checked');
  assert.ok(!$('mixed').disabled && !$('mixed').hasAttribute('aria-disabled'), 'a mixed toggle is unavailable');
  assert.equal($('on').getAttribute('aria-pressed'), 'true');
  assert.equal($('off').getAttribute('aria-pressed'), 'false');
  assert.ok(!$('none').hasAttribute('aria-pressed'));
  // A press calls `onClick` and changes nothing by itself: what a press does to a mixed selection is the application's.
  await act(async () => $('mixed').click());
  assert.equal(pressed, 1);
  assert.equal($('mixed').getAttribute('aria-pressed'), 'mixed', 'a press changed the state by itself');
  // The state goes back and forth with the prop.
  await view.rerender(h(ToggleButton, { id: 'mixed', label: 'First-line indent', pressed: true }, h('svg')));
  assert.equal(document.getElementById('mixed').getAttribute('aria-pressed'), 'true');
  await view.rerender(h(ToggleButton, { id: 'mixed', label: 'First-line indent', pressed: 'mixed' }, h('svg')));
  assert.equal(document.getElementById('mixed').getAttribute('aria-pressed'), 'mixed');
  await view.unmount();
});

await it('A mixed toggle is drawn as neither on nor off, by a shape and not a hue, and its own in forced colours', async () => {
  const { css, ruleFor, declared, at, placeOf, everything, selectors } = cssRules(await builtSheet('components.css'));
  const raw = await builtSheet('components.css');
  const FORCED = '@media (forced-colors: active)';
  const MIXED = '.ekd-toggle[aria-pressed="mixed"]';
  const DASH = `${MIXED}::after`;
  const BAR = '.ekd-toggle[aria-pressed="true"]::after';
  // No wash: nothing sets the toggle's own ground for the mixed state, so it is the unpressed toggle's.
  assert.equal(ruleFor(MIXED), undefined, 'a rule draws the mixed toggle itself, outside forced colours');
  const dash = ruleFor(DASH);
  assert.equal(dash?.count, 1, 'the dash is drawn by more than one rule');
  for (const [property, value] of Object.entries({ content: '""', position: 'absolute', 'inset-inline': '0', 'margin-inline': 'auto', 'inset-block-end': '1px', 'inline-size': '10px', 'block-size': '2px', background: 'var(--fg-2)', 'pointer-events': 'none' })) {
    assert.equal(declared(dash, property), value, `the dash does not declare ${property}: ${value}`);
  }
  assert.match(raw, /\.ekd-toggle\[aria-pressed="mixed"\]::after \{[^}]*inline-size:\s*calc\(10px \* var\(--scale\)\);/, 'the dash\'s length does not take the interface scale');
  // The shape is not the pressed bar's: a short dash, centred, and not the bar's 6px inset from each end.
  assert.notEqual(declared(dash, 'inset-inline'), declared(ruleFor(BAR), 'inset-inline'));
  assert.ok(!declared(ruleFor(BAR), 'inline-size'), 'the pressed bar has a length of its own, and is a dash');
  assert.notEqual(declared(dash, 'background'), declared(ruleFor(BAR), 'background'), 'the dash is the pressed bar\'s ink');
  // In the order that holds: after the bar and before the unavailable rule, which takes it out.
  assert.ok(at(BAR) < at(DASH) && at(DASH) < at('.ekd-toggle:disabled::after'), 'the dash is out of order: bar, dash, unavailable');
  assert.equal(declared(ruleFor('.ekd-toggle:disabled::after'), 'display'), 'none', 'an unavailable mixed toggle still shows its dash');
  assert.equal(declared(ruleFor('.ekd-toggle[aria-disabled="true"]::after'), 'display'), 'none');
  // Forced colours: the dash takes the button's text colour and the boundary is 2px and dashed, which the pressed toggle's
  // (2px and solid, with a bar) and the plain toggle's (1px) are not; an unavailable one has neither.
  const forced = everything.find((b) => b.inner && b.prelude === FORCED && b.inner.some((r) => selectors(r.prelude).includes(DASH)));
  assert.ok(forced, 'the dash does not survive forced colours');
  assert.equal(declared(ruleFor(DASH, forced.inner), 'forced-color-adjust'), 'none');
  assert.equal(declared(ruleFor(DASH, forced.inner), 'background'), 'ButtonText');
  const guarded = `${MIXED}:not(:disabled, [aria-disabled="true"])`;
  assert.equal(declared(ruleFor(guarded, forced.inner), 'border-width'), '2px');
  assert.equal(declared(ruleFor(guarded, forced.inner), 'border-style'), 'dashed');
  assert.equal(declared(ruleFor(`${'.ekd-toggle[aria-pressed="true"]'}:not(:disabled, [aria-disabled="true"])`, forced.inner), 'border-style'), undefined, 'the pressed toggle\'s boundary is dashed too');
  assert.ok(placeOf(FORCED, DASH) > at(DASH), 'the forced-colours rule for the dash loses to the dash');
  // The ink is held by check:contrast against every ground a toolbar sits on.
  const { readFileSync } = await import('node:fs');
  const contrast = readFileSync(new URL('./check-contrast.mjs', import.meta.url), 'utf8');
  for (const ground of ['bg-canvas', 'bg-surface', 'bg-surface-2', 'bg-raised']) {
    assert.match(contrast, new RegExp(`\\['fg-2', '${ground}', 4\\.5\\]`), `--fg-2 on --${ground} is not a pair check:contrast holds`);
  }
  // jsdom: a mixed toggle takes none of the rules of a pressed one.
  const win = new JSDOM(`<style>${css}</style><button id="m" class="ekd-toggle" aria-pressed="mixed"></button><button id="p" class="ekd-toggle" aria-pressed="true"></button><button id="o" class="ekd-toggle" aria-pressed="false"></button>`).window;
  const bg = (id) => win.getComputedStyle(win.document.getElementById(id)).getPropertyValue('background');
  assert.equal(bg('p'), 'var(--accent-soft)');
  assert.equal(bg('m'), bg('o'), 'a mixed toggle has the pressed toggle\'s wash');
});

await it('A mixed tool does not turn its category on; a pressed one does', async () => {
  const view = await mount(h(Toolbar, { label: 'Format', categories: [
    { label: 'Mixed', icon: h('svg'), tools: h(ToggleButton, { label: 'Indent', pressed: 'mixed' }, h('svg')) },
    { label: 'Pressed', icon: h('svg'), tools: h(ToggleButton, { label: 'Bold', pressed: true }, h('svg')) },
  ] }));
  const category = (name) => document.querySelector(`[data-ekd-category="${name}"]`);
  assert.ok(category('Pressed').hasAttribute('data-on'), 'a pressed tool does not turn its category on');
  assert.ok(!category('Mixed').hasAttribute('data-on'), 'a mixed tool turns its category on');
  await view.unmount();
});

await it('A ToggleButton given aria-expanded is drawn open, the toolbar\'s category buttons and every other toggle are as they were', async () => {
  const { css, ruleFor, declared, at } = cssRules(await builtSheet('components.css'));
  const OPEN = '.ekd-toggle[aria-expanded="true"]:not(.ekd-toolbar-category, :disabled, [aria-disabled="true"])';
  assert.equal(declared(ruleFor(OPEN), 'background'), 'var(--accent-soft)', 'an open toggle has not the wash a button has when open');
  assert.equal(declared(ruleFor('.ekd-button[aria-expanded="true"]:not([data-variant="primary"], [data-variant="destructive-filled"], :disabled, [aria-disabled="true"])'), 'background'), 'var(--accent-soft)', 'the button\'s open wash is not the one the toggle is held to');
  assert.ok(at('.ekd-toggle:hover') < at(OPEN) && at('.ekd-toggle[aria-pressed="true"]') < at(OPEN), 'the open wash comes before the hover rule or the pressed one, and a pointer on an open toggle takes it away');
  assert.ok(at(OPEN) < at('.ekd-toggle:disabled'), 'the open wash holds over the unavailable rule');
  // No bar: the open look is the wash, and the bar is pressed's.
  assert.ok(!/aria-expanded[^{]*::after/.test(css), 'an open toggle draws a bar');
  const win = new JSDOM(`<style>${css}</style>
    <button id="open" class="ekd-toggle" aria-expanded="true"></button>
    <button id="shut" class="ekd-toggle" aria-expanded="false"></button>
    <button id="plain" class="ekd-toggle"></button>
    <button id="category" class="ekd-toggle ekd-toolbar-category" aria-expanded="true"></button>
    <button id="disabled" class="ekd-toggle" aria-expanded="true" disabled></button>
    <button id="unavailable" class="ekd-toggle" aria-expanded="true" aria-disabled="true"></button>
    <button id="pressed" class="ekd-toggle" aria-pressed="true" aria-expanded="true"></button>`).window;
  const bg = (id) => win.getComputedStyle(win.document.getElementById(id)).getPropertyValue('background');
  assert.equal(bg('open'), 'var(--accent-soft)');
  const plain = bg('plain');
  assert.notEqual(plain, 'var(--accent-soft)');
  for (const id of ['shut', 'category']) assert.equal(bg(id), plain, `${id} took the open wash`);
  for (const id of ['disabled', 'unavailable']) assert.equal(bg(id), 'transparent', `an unavailable toggle took the open wash: ${id}`);
  assert.equal(bg('pressed'), 'var(--accent-soft)');
  // Forced colours, where the wash is gone: a 2px boundary, and not for the category button or an unavailable one.
  const forced = css.match(/@media \(forced-colors: active\) \{[\s\S]*$/)[0];
  assert.match(forced, /\.ekd-toggle\[aria-expanded="true"\]:not\(\.ekd-toolbar-category, :disabled, \[aria-disabled="true"\]\) \{ border-width: 2px; \}/, 'an open toggle has no boundary of its own in forced colours');
});

await it('A ToggleButton given chevron draws the arrow after its face, hidden from a screen reader, and without it is as it was', async () => {
  const view = await mount(h('div', null,
    h(ToggleButton, { id: 'menu', label: 'Font and size', pressed: null, chevron: true, 'aria-haspopup': 'dialog', 'aria-expanded': false }, h('span', { id: 'face' }, 'A')),
    h(ToggleButton, { id: 'plain', label: 'Bold', pressed: false }, h('span', { id: 'bold' }, 'B')),
    h(ToggleButton, { id: 'off', label: 'Italic', pressed: false, chevron: false }, h('span', { id: 'italic' }, 'I'))));
  const $ = (id) => document.getElementById(id);
  const menu = $('menu');
  assert.deepEqual([...menu.children].map((c) => c.tagName.toLowerCase()), ['span', 'svg'], 'the arrow is not after the face');
  assert.equal(menu.children[0].id, 'face');
  assert.equal(menu.lastElementChild.getAttribute('aria-hidden'), 'true', 'the arrow is heard');
  assert.equal(menu.lastElementChild.getAttribute('width'), '12');
  assert.equal(menu.lastElementChild.querySelector('path').getAttribute('d'), 'M6 9l6 6l6 -6', 'the arrow is not the package\'s chevron');
  assert.ok(menu.hasAttribute('data-chevron'));
  assert.equal(menu.getAttribute('aria-label'), 'Font and size');
  assert.equal(menu.textContent, 'A', 'the arrow adds words');
  assert.ok(!menu.hasAttribute('aria-pressed'));
  assert.equal(menu.getAttribute('aria-haspopup'), 'dialog');
  assert.equal(menu.getAttribute('aria-expanded'), 'false');
  // Without `chevron` (left out or false): the children and nothing after them, and no marker.
  for (const id of ['plain', 'off']) {
    assert.equal($(id).children.length, 1, `${id} gained a child`);
    assert.ok(!$(id).hasAttribute('data-chevron'), `${id} gained the marker`);
    assert.deepEqual($(id).getAttributeNames().sort(), ['aria-label', 'aria-pressed', 'class', 'id', 'type'], `${id} gained or lost an attribute`);
  }
  // The box: the face and the arrow side by side in the toggle's, as the category button's.
  const { ruleFor, declared } = cssRules(await builtSheet('components.css'));
  const rule = ruleFor('.ekd-toggle[data-chevron]');
  const category = ruleFor('.ekd-toolbar-category');
  for (const property of ['grid-auto-flow', 'justify-content', 'gap']) {
    assert.equal(declared(rule, property), declared(category, property), `the chevron box and the category button differ in ${property}`);
  }
  assert.equal(declared(rule, 'grid-auto-flow'), 'column');
  assert.equal(declared(rule, 'gap'), '2px');
  // It sets nothing of the size or the padding: the toggle's own least size and padding hold, so that it grows to its face.
  for (const property of ['padding', 'padding-inline', 'min-inline-size', 'min-block-size', 'inline-size', 'width']) assert.equal(declared(rule, property), undefined, `the chevron box sets ${property}`);
  // The panel rule: a toggle with an arrow and `aria-haspopup="dialog"` stays in an arrow-key row like any other.
  await view.unmount();
  const row = await mount(h(Toolbar, { label: 'Row' },
    h(ToggleButton, { id: 'a', label: 'A', pressed: false }, h('svg')),
    h(ToggleButton, { id: 'b', label: 'B', pressed: null, chevron: true, 'aria-expanded': false }, h('svg')),
    h(ToggleButton, { id: 'c', label: 'C', pressed: false }, h('svg'))));
  document.getElementById('a').focus();
  await act(async () => key(document.activeElement, { key: 'ArrowRight' }));
  assert.equal(document.activeElement.id, 'b', 'the arrow keys pass a toggle that has an arrow');
  await act(async () => key(document.activeElement, { key: 'ArrowRight' }));
  assert.equal(document.activeElement.id, 'c');
  await row.unmount();
});

await it('ReadOnlyField is a label and a value drawn as a field\'s, with no control in it, named by its label', async () => {
  const view = await mount(h('div', null,
    h(ReadOnlyField, { id: 'lang', label: 'Document language', hint: 'Set where the document was made.' }, 'Greek'),
    h(ReadOnlyField, { label: 'Region' }, h('b', { id: 'rich' }, 'Attica'))));
  const field = document.getElementById('lang');
  assert.equal(field.getAttribute('role'), 'group');
  assert.equal(document.getElementById(field.getAttribute('aria-labelledby')).textContent, 'Document language', 'the group is not named by the label');
  assert.equal(document.getElementById(field.getAttribute('aria-describedby')).textContent, 'Set where the document was made.');
  assert.equal(field.querySelector('.ekd-field-value').textContent, 'Greek');
  assert.ok(field.classList.contains('ekd-field'), 'it does not stand as a field does');
  assert.ok(field.querySelector('.ekd-field-label') && !field.querySelector('label'), 'the label is a label of nothing');
  // Reading in order: the label, the hint, then the value.
  assert.deepEqual([...field.children].map((c) => c.textContent), ['Document language', 'Set where the document was made.', 'Greek']);
  // No control, no stop, nothing to press: not a text box, a combo box, a button, a list or a link; not focusable.
  for (const el of document.querySelectorAll('.ekd-field')) {
    assert.deepEqual([...el.querySelectorAll('input, select, textarea, button, a[href], [tabindex], [contenteditable], [role]')], [], 'a control or a stop is inside it');
    assert.ok(!el.hasAttribute('tabindex') && el.getAttribute('role') === 'group');
    assert.ok(!el.hasAttribute('aria-readonly') && !el.hasAttribute('aria-disabled'));
  }
  // No hint: nothing describes it, and no empty paragraph stands in the hint's place.
  const second = document.getElementById('rich').closest('.ekd-field');
  assert.ok(!second.hasAttribute('aria-describedby') && !second.querySelector('.ekd-field-hint'));
  assert.notEqual(second.id, field.id);
  assert.equal(document.getElementById(second.getAttribute('aria-labelledby')).textContent, 'Region');
  assert.equal(second.querySelector('.ekd-field-value').firstElementChild.id, 'rich', 'the value is not the children as given');
  // A class lands on the wrapper.
  await view.rerender(h(ReadOnlyField, { id: 'lang', label: 'Document language', className: 'placed' }, 'Greek'));
  assert.ok(document.getElementById('lang').classList.contains('placed') && document.getElementById('lang').classList.contains('ekd-field'));
  await view.unmount();
  // Server-safe: it holds no state and writes its ids on the server.
  const server = await import('react-dom/server');
  const html = server.renderToString(h(ReadOnlyField, { id: 'srv', label: 'Document language' }, 'Greek'));
  assert.match(html, /role="group"/);
  assert.match(html, /aria-labelledby="srv-label"/);
});

await it('FieldGroup is a group named by its label, and the control in it keeps its own name and is described by the hint and the message', async () => {
  const { FieldGroup } = await import('../dist/src/components/index.js');
  const field = (props) => h(FieldGroup, { id: 'links', label: 'Interviews', ...props }, (describedBy) => h('button', { id: 'change', 'aria-describedby': describedBy }, 'Change links'));
  const view = await mount(field({ hint: 'Up to 100.', error: 'Take one out.' }));
  const group = document.getElementById('links');
  const button = document.getElementById('change');
  const described = () => (button.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id).textContent);
  assert.equal(group.getAttribute('role'), 'group');
  assert.equal(document.getElementById(group.getAttribute('aria-labelledby')).textContent, 'Interviews');
  assert.equal(group.querySelector('.ekd-field-label').getAttribute('aria-hidden'), 'true', 'the label is read again inside the group it names');
  assert.equal(button.labels.length, 0, 'the label takes the place of the button\'s words');
  assert.deepEqual([...group.children].map((c) => c.textContent), ['Interviews', 'Up to 100.', 'Change links', 'Take one out.']);
  assert.deepEqual(described(), ['Up to 100.', 'Take one out.']);
  assert.ok(!group.hasAttribute('aria-describedby'), 'the hint and the message are read twice');
  // The control stays as they come and go, and nothing is named that is not there.
  button.focus();
  await view.rerender(field({ error: 'Take one out.' }));
  assert.deepEqual(described(), ['Take one out.']);
  await view.rerender(field({ className: 'placed' }));
  assert.ok(!button.hasAttribute('aria-describedby'));
  assert.ok(!group.querySelector('p'));
  same(document.activeElement, button);
  assert.equal(group.className, 'ekd-field placed');
  await view.unmount();
  const server = await import('react-dom/server');
  assert.match(server.renderToString(field({ error: 'No' })), /aria-describedby="links-error"/);
});

await it('The value of a ReadOnlyField is the read-only field\'s box at the list box\'s height, and nothing about it looks pressable', async () => {
  const { ruleFor, declared, everything, selectors, placeOf } = cssRules(await builtSheet('form.css'));
  const VALUE = '.ekd-field-value';
  const value = ruleFor(VALUE);
  const input = ruleFor('.ekd-field-input');
  const readonly = ruleFor('.ekd-field-input[readonly]:not(:disabled)');
  // The same type, padding, corners and ink as the field's box, and the read-only field's ground and boundary.
  for (const property of ['font-family', 'font-size', 'line-height', 'color', 'padding', 'border-radius']) {
    assert.equal(declared(value, property), declared(input, property), `the value and the field's box differ in ${property}`);
  }
  assert.equal(declared(value, 'background'), declared(readonly, 'background'), 'the value has a ground the read-only field has not');
  assert.equal(declared(value, 'background'), 'transparent');
  assert.equal(declared(value, 'border'), `1px ${declared(readonly, 'border-style')} ${declared(input, 'border').split(' ').at(-1)}`, 'the boundary is not the read-only field\'s: 1px, dashed, at control contrast');
  assert.equal(declared(readonly, 'border-style'), 'dashed');
  assert.equal(declared(value, 'min-block-size'), declared(ruleFor('.ekd-listbox', cssRules(await builtSheet('listbox.css')).top), 'min-block-size'), 'the value is not as tall as a list box');
  assert.equal(declared(value, 'min-block-size'), '40px');
  const coarse = everything.find((b) => b.inner && b.prelude === '@media (pointer: coarse), (max-width: 759px)' && b.inner.some((r) => selectors(r.prelude).includes(VALUE)));
  assert.equal(declared(ruleFor(VALUE, coarse?.inner), 'min-block-size'), '44px', 'the value is not 44px by touch');
  assert.match(await builtSheet('form.css'), /\.ekd-field-value \{[^}]*min-block-size:\s*calc\(40px \* var\(--scale\)\)/, 'the value\'s height does not take the interface scale');
  // Nothing that says "press": no cursor, no hover, no focus ring of its own, no transition, no chevron, no pointer events change.
  const naming = everything.flatMap((b) => (b.inner ?? [b]).map((r) => ({ prelude: r.prelude, body: r.body }))).filter((r) => selectors(r.prelude).some((s) => s.includes('ekd-field-value')));
  assert.ok(naming.length >= 2);
  for (const rule of naming) {
    assert.doesNotMatch(rule.prelude, /:hover|:focus|:active|::after|::before/, `a rule draws a state on the value: ${rule.prelude}`);
    assert.doesNotMatch(rule.body, /cursor|transition|animation|pointer-events|user-select/, `the value sets how it is pressed: ${rule.prelude}`);
  }
  // Long words wrap and are not cut: the list box's one line and ellipsis would hide the end of a value.
  assert.equal(declared(value, 'overflow-wrap'), 'anywhere');
  assert.ok(!/white-space|text-overflow|overflow:\s*hidden/.test(value.body), 'the value is cut short');
  // It is in the form sheet, and the component's own class is not drawn by the list box's rules.
  assert.ok(placeOf('@media (pointer: coarse), (max-width: 759px)', VALUE) > everything.findLastIndex((b) => !b.inner && selectors(b.prelude).includes(VALUE)), 'the touch height comes before the value, and loses to it');
});

await it('EllipsisIcon is three dots in a row, hidden from a screen reader, from the icons entry', async () => {
  const server = await import('react-dom/server');
  const { EllipsisIcon } = await import('../dist/src/components/icons.js');
  const html = server.renderToString(h(EllipsisIcon, { size: 20 }));
  assert.match(html, /aria-hidden="true"/);
  assert.equal((html.match(/<path /g) ?? []).length, 3, 'the dots are not three');
  assert.equal(new Set([...html.matchAll(/ d="M(\d+) 12/g)].map((m) => m[1])).size, 3, 'the dots are not three places along one line');
  assert.ok(!/<title/.test(html), 'a drawn dot has a name of its own');
});

// --- Five faults owed after 0.57.0 ----------------------------------------------------------------------------------

await it('In forced colours a toggle that takes the 2px boundary gives the padding back, so its box keeps its size', async () => {
  const buttons = [];
  for (const category of ['', ' ekd-toolbar-category']) {
    for (const pressed of ['', 'aria-pressed="true"', 'aria-pressed="false"', 'aria-pressed="mixed"']) {
      for (const on of ['', 'data-on']) {
        for (const open of ['', 'aria-expanded="true"', 'aria-expanded="false"']) {
          for (const off of ['', 'disabled', 'aria-disabled="true"']) {
            buttons.push(`<button class="ekd-toggle${category}" ${pressed} ${on} ${open} ${off}></button>`);
          }
        }
      }
    }
  }
  const win = new JSDOM(buttons.join('')).window;
  for (const file of ['components.css', 'toolbar.css']) {
    const { everything, selectors, ruleFor, declared } = cssRules(await builtSheet(file));
    const forced = everything.filter((b) => b.prelude === '@media (forced-colors: active)').flatMap((b) => b.inner)
      .filter((r) => selectors(r.prelude).every((s) => s.startsWith('.ekd-toggle') && !s.includes('::')));
    const heavy = forced.filter((r) => declared(r, 'border-width') === '2px');
    const given = forced.filter((r) => declared(r, 'padding') !== undefined);
    // The plain box is 1px of boundary and var(--sp-1) of padding; the heavy one is 2px and 1px less.
    assert.match(declared(ruleFor('.ekd-toggle'), 'border'), /^1px /);
    assert.equal(declared(ruleFor('.ekd-toggle'), 'padding'), 'var(--sp-1)');
    assert.ok(heavy.length > 0 && given.length > 0, `${file}: no heavier boundary, or nothing given back for it`);
    for (const rule of given) assert.equal(declared(rule, 'padding'), 'calc(var(--sp-1) - 1px)');
    for (const button of win.document.querySelectorAll('button')) {
      const hit = (rules) => rules.some((r) => selectors(r.prelude).some((s) => button.matches(s)));
      assert.equal(hit(given), hit(heavy), `${file}: the box changes size on ${button.outerHTML}`);
    }
  }
});

await it('ReadOnlyField says its label once, as the name of the group, with the value after it', async () => {
  const view = await mount(h(ReadOnlyField, { id: 'once', label: 'Document language', hint: 'Set by the owner.' }, 'Greek'));
  const field = document.getElementById('once');
  assert.equal(document.getElementById(field.getAttribute('aria-labelledby')).textContent, 'Document language');
  // What is read inside the group: its text outside whatever is hidden from the tree.
  const read = field.cloneNode(true);
  for (const hidden of read.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  assert.equal(read.textContent, 'Set by the owner.Greek', 'the label is read again inside the group it names');
  await view.unmount();
});

await it('SyncStatus in its short form names its button whole, with no join for a browser to put a space in', async () => {
  const status = (short, label, extra) => h(SyncStatus, { state: 'error', label, short, compact: true, onClick: () => {}, ...extra });
  const view = await mount(status('Not connected', 'Not connected. The document is read-only.'));
  const control = () => view.container.querySelector('.ekd-sync-control');
  for (const [short, label, name] of [
    ['Not connected', 'Not connected. The document is read-only.', 'Not connected. The document is read-only.'],
    ['Syncing', 'Syncing, and not yet sent.', 'Syncing, and not yet sent.'],
    ['Not sent', 'Syncing. Changes are not yet sent.', 'Not sent Syncing. Changes are not yet sent.'],
    ['Sync', 'Synchronising', 'Sync Synchronising'],
  ]) {
    await view.rerender(status(short, label));
    assert.equal(control().getAttribute('aria-label'), name, `${short} beside ${label}`);
  }
  // One piece needs no name of its own, and neither does the long form.
  for (const element of [status('In sync', 'In sync'), status('Offline', 'Not connected.', { compact: false })]) {
    await view.rerender(element);
    assert.ok(!control().hasAttribute('aria-label'));
  }
  // The application's own name stands, and text that is not a button is given none, as it may not be named.
  await view.rerender(status('Offline', 'Not connected.', { 'aria-label': 'Connection' }));
  assert.equal(control().getAttribute('aria-label'), 'Connection');
  await view.rerender(status('Offline', 'Not connected.', { onClick: undefined }));
  assert.ok(!control().hasAttribute('aria-label'));
  await view.unmount();
});

await it('SyncStatus empties its status region as soon as the label changes, and announces no more than before', async () => {
  const clock = fakeClock();
  const status = (label) => h(SyncStatus, { state: 'synced', label, announceAfterMs: 100 });
  const view = await mount(status('In sync'));
  const live = view.container.querySelector('[role="status"]');
  const said = [];
  const watcher = new window.MutationObserver(() => said.push(live.textContent));
  watcher.observe(live, { childList: true, characterData: true, subtree: true });

  await view.rerender(status('Not connected.'));
  await clock.tick(120);
  await view.rerender(status('In sync'));
  assert.equal(live.textContent, '', 'the region holds a sentence that is no longer true');
  await clock.tick(120);
  assert.equal(live.textContent, 'In sync');
  // A save that completes at once: the region empties, and "In sync" is not said again.
  await view.rerender(status('Syncing.'));
  await clock.tick(20);
  await view.rerender(status('In sync'));
  await clock.tick(200);
  assert.deepEqual(said, ['Not connected.', '', 'In sync', '']);
  watcher.disconnect();
  await view.unmount();
  clock.restore();
});

await it('A press leaves the focus on the SyncStatus button, which a press alone does not do in WebKit', async () => {
  let held = null;
  const view = await mount(h('div', null,
    h('button', { id: 'bare' }, 'Bare'),
    h(SyncStatus, { state: 'synced', label: 'In sync', onClick: () => { held = document.activeElement; } })));
  // jsdom, like WebKit, focuses no button on a press. A dialog opened by one takes `body` for its opener.
  document.activeElement.blur();
  await act(async () => document.getElementById('bare').click());
  same(document.activeElement, document.body, 'a press focuses a button here, and this case can tell nothing');
  const control = view.container.querySelector('button.ekd-sync-control');
  await act(async () => control.click());
  same(held, control, 'what the press opens finds the focus elsewhere');
  await view.unmount();
});

// --- A list placed again, in Listbox, MenuButton and OptionList ---------------

// jsdom lays nothing out, so this lays out what a browser would: a window 400px tall, a button or a text cursor at
// `at.y`, and a list of six rows of 44px that is as short as the height it is held to. At y 40 the list fits under
// it; at y 220 it fits on neither side and is held to the room above.
async function withPlacedLists(run) {
  const { Listbox } = await import('../dist/src/components/index.js');
  const ROW = 44;
  const rows = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'];
  const at = { y: 40 };
  const root = document.documentElement;
  Object.defineProperty(root, 'clientWidth', { value: 1280, configurable: true });
  Object.defineProperty(root, 'clientHeight', { value: 400, configurable: true });
  const rect = (top, height, width = 200) => ({ x: 0, y: top, top, left: 0, width, height, bottom: top + height, right: width });
  const held = (element) => Math.min(rows.length * ROW + 10, Number.parseFloat(element.style.maxBlockSize) || Infinity);
  const native = window.HTMLElement.prototype.getBoundingClientRect;
  window.HTMLElement.prototype.getBoundingClientRect = function patched() {
    const role = this.getAttribute('role');
    if (this.matches('button[aria-haspopup]')) return rect(at.y, 40);
    if (this.classList.contains('ekd-option-list')) return rect(0, held(this));
    if (role === 'listbox') return rect(0, held(this.parentElement) - 10);
    if (role === 'menu') return rect(0, Math.min(rows.length * ROW, held(this)));
    if (role === 'option' || role === 'menuitem') {
      return rect([...this.parentElement.children].indexOf(this) * ROW - this.parentElement.scrollTop, ROW);
    }
    return rect(0, 0, 0);
  };
  // jsdom keeps no scroll position.
  const scroll = new WeakMap();
  const scrollTop = Object.getOwnPropertyDescriptor(window.Element.prototype, 'scrollTop');
  Object.defineProperty(window.Element.prototype, 'scrollTop', {
    configurable: true,
    get() { return scroll.get(this) ?? 0; },
    set(value) { scroll.set(this, Math.max(0, value)); },
  });
  const press = async (view, name) => {
    const button = view.container.querySelector('button[aria-haspopup]');
    await act(async () => button.focus());
    await act(async () => { key(button, { key: name }); });
  };
  // Each opened with its last choice the highlighted one.
  const kinds = {
    Listbox: async () => {
      const view = await mount(h(Listbox, { label: 'In', value: 'One', onChange() {}, options: rows.map((row) => ({ value: row, label: row })) }));
      await press(view, 'End');
      return view;
    },
    MenuButton: async () => {
      const view = await mount(h(MenuButton, { label: 'In', items: rows.map((row) => ({ label: row, onSelect() {} })) }));
      await press(view, 'ArrowUp');
      return view;
    },
    OptionList: () => mount(h(OptionList, {
      id: 'placed', label: 'Blocks', open: true, options: rows.map((row) => ({ id: row, label: row })), activeId: 'Six',
      onActiveChange() {}, onSelect() {}, onDismiss() {},
      anchor: () => ({ x: 0, y: at.y, width: 1, height: 40 }), empty: 'No block matches.', status: '6 blocks',
    })),
  };
  const parts = (view) => {
    const list = view.container.querySelector('[role="listbox"], [role="menu"]');
    const frame = () => list.getBoundingClientRect();
    return {
      list,
      height: () => frame().height,
      lastShows: () => {
        const row = list.lastElementChild.getBoundingClientRect();
        return row.top >= frame().top && row.bottom <= frame().bottom;
      },
      placement: () => (list.closest('.ekd-option-list') ?? list).dataset.placement,
    };
  };
  try {
    for (const [name, openAtLast] of Object.entries(kinds)) {
      at.y = 40;
      await run({ name, openAtLast, at, parts, rowsHeight: rows.length * ROW });
    }
  } finally {
    window.HTMLElement.prototype.getBoundingClientRect = native;
    Object.defineProperty(window.Element.prototype, 'scrollTop', scrollTop);
    delete root.clientWidth;
    delete root.clientHeight;
  }
}

await it('A list that loses room as it is placed again keeps its highlighted choice whole in view', () =>
  withPlacedLists(async ({ name, openAtLast, at, parts, rowsHeight }) => {
    const view = await openAtLast();
    const { list, height, lastShows, placement } = parts(view);
    assert.equal(placement(), 'below', `${name}: the list did not open under`);
    assert.ok(lastShows(), `${name}: the last choice is not in view at the start`);
    // The page scrolls, and the list is left less room than its rows.
    at.y = 220;
    await act(async () => document.dispatchEvent(new window.Event('scroll')));
    assert.ok(height() < rowsHeight, `${name}: the list lost no room, and this case can tell nothing`);
    assert.ok(lastShows(), `${name}: the highlighted choice is cut off`);
    // A person who has scrolled the list away from it is left where they are.
    list.scrollTop = 0;
    await act(async () => document.dispatchEvent(new window.Event('scroll')));
    assert.equal(list.scrollTop, 0, `${name}: placing the list again pulled it back to the highlighted choice`);
    await view.unmount();
  }));

await it('A list is placed once more when it has begun to listen, so a scroll before that is not missed', () =>
  withPlacedLists(async ({ name, openAtLast, at, parts }) => {
    // The page scrolls after the list was first placed and before it listens: no event will tell it.
    const add = window.addEventListener;
    window.addEventListener = function patched(type, ...rest) {
      if (type === 'scroll') at.y = 220;
      return add.call(this, type, ...rest);
    };
    let view;
    try {
      view = await openAtLast();
    } finally {
      window.addEventListener = add;
    }
    const { lastShows, placement } = parts(view);
    assert.equal(at.y, 220, `${name}: the list never listened for a scroll`);
    assert.equal(placement(), 'above', `${name}: the list stands where the button was`);
    assert.ok(lastShows(), `${name}: the highlighted choice is cut off`);
    await view.unmount();
  }));

// --- DateField --------------------------------------------------------------
// What is typed, what is submitted, and the calendar's keys. jsdom has no
// showModal(), so the two stubs of the Dialog cases stand in; the top layer,
// the inert page and where the box stands are a browser's.
const WORDS = { pickerLabel: 'Choose the date', previousMonthLabel: 'Previous month', nextMonthLabel: 'Next month' };

async function withDateField(element, run) {
  const proto = window.HTMLDialogElement.prototype;
  proto.showModal = function showModal() {
    this.setAttribute('open', '');
    this.had = document.activeElement;
    this.querySelector('button')?.focus();
  };
  // Closing gives focus back to what had it, as the platform does. A click focuses nothing here, as in Safari, so what
  // had it is not the calendar's button unless the component focused the button itself.
  proto.close = function close() {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    // Wherever focus is by now: React takes the calendar's buttons out before the effect that closes it.
    document.activeElement?.blur();
    this.had?.focus();
    setTimeout(() => this.dispatchEvent(new window.Event('close')), 0);
  };
  const view = await mount(element);
  const $ = (selector) => view.container.querySelector(selector);
  const parts = {
    ...view,
    $,
    input: $('input.ekd-field-input'),
    button: $('button.ekd-date-trigger'),
    dialog: $('dialog'),
    sent: () => $('input[type="hidden"]')?.value,
    day: (iso) => $(`[data-date="${iso}"]`),
    on: () => document.activeElement?.getAttribute('data-date'),
    press: (keyName, init) => act(async () => { key(document.activeElement, { key: keyName, ...init }); }),
    click: (el) => act(async () => el.click()),
    type: async (text) => {
      const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      await act(async () => {
        parts.input.focus();
        set.call(parts.input, text);
        parts.input.dispatchEvent(new window.Event('input', { bubbles: true }));
      });
    },
    leave: () => act(async () => parts.input.blur()),
  };
  try {
    await run(parts);
  } finally {
    await view.unmount();
    delete proto.showModal;
    delete proto.close;
  }
}

await it('parseDate reads ISO, figures in the locale\'s order and months in words, and refuses a day that does not exist', async () => {
  const { parseDate, longDate, addMonths } = await import('../dist/src/components/dateText.js');
  for (const [text, iso] of [
    ['2027-01-03', '2027-01-03'], ['3/1/2027', '2027-01-03'], ['03.01.2027', '2027-01-03'], ['3 January 2027', '2027-01-03'],
    ['3 jan 2027', '2027-01-03'], ['January 3, 2027', '2027-01-03'], ['29 February 2028', '2028-02-29'], ['  ', ''],
    // Engines cut September differently, so both cuts are read whichever this one writes.
    ['3 Sep 2027', '2027-09-03'], ['3 Sept 2027', '2027-09-03'], ['3 sept. 2027', '2027-09-03'],
  ]) assert.equal(parseDate(text, 'en-GB'), iso, `"${text}"`);
  for (const text of ['31 February 2027', '29/2/2027', '3/1/27', '2027-13-01', 'soon', '3 Janus 2027']) {
    assert.equal(parseDate(text, 'en-GB'), null, `"${text}" was taken for a day`);
  }
  assert.equal(parseDate('1/3/2027', 'en-US'), '2027-01-03');
  // What the field writes, it reads back, in a language whose month changes form inside a date.
  assert.equal(parseDate(longDate('2027-03-09', 'el-GR'), 'el-GR'), '2027-03-09');
  assert.equal(longDate('2026-12-26', 'en-GB'), '26 December 2026');
  for (const locale of ['de-DE', 'es-ES', 'fr-FR', 'ja-JP', 'pt-BR', 'vi-VN', 'en-US']) {
    assert.equal(parseDate(longDate('2027-03-09', locale), locale), '2027-03-09', `${locale} cannot read "${longDate('2027-03-09', locale)}"`);
  }
  assert.equal(parseDate('2027/03/09', 'ja-JP'), '2027-03-09');
  assert.equal(addMonths('0001-01-01', -1), '0001-01-01', 'a month before the first day left the calendar');
  assert.equal(addMonths('9999-12-31', 1), '9999-12-31', 'a month after the last day left the calendar');
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28', 'a month on from the 31st left February');
  assert.equal(addMonths('2028-02-29', 12), '2029-02-28');
});

await it('DateField shows the date in words, submits it as ISO, and is named, described and marked as a field is', () =>
  withDateField(
    h('form', null, h(DateField, { id: 'signed', name: 'capturedAt', label: 'Date signed', hint: 'As on the form.', error: 'Too early.', defaultValue: '2026-12-26', ...WORDS })),
    async (field) => {
      assert.equal(field.$('label').htmlFor, 'signed');
      assert.equal(field.input.value, '26 December 2026');
      assert.equal(field.input.getAttribute('name'), null, 'the written date would be submitted');
      assert.equal(new window.FormData(field.$('form')).get('capturedAt'), '2026-12-26');
      assert.equal(field.input.getAttribute('aria-invalid'), 'true');
      assert.equal(field.input.getAttribute('aria-describedby'), 'signed-hint signed-error');
      assert.equal(field.button.type, 'button');
      assert.equal(field.button.getAttribute('aria-label'), 'Choose the date, 26 December 2026');
      assert.equal(field.button.getAttribute('aria-haspopup'), 'dialog');
      assert.equal(field.dialog.getAttribute('aria-label'), 'Choose the date');
      assert.equal(field.dialog.childElementCount, 0, 'a closed calendar is in the page');
    },
  ));

await it('DateField takes a typed date, keeps what names no day, and follows a reset of its form', async () => {
  const changes = [];
  await withDateField(
    h('form', null, h(DateField, { name: 'due', label: 'Due date', defaultValue: '2026-12-26', invalidMessage: 'Not a date.', min: '2026-01-01', onChange: (v) => changes.push(v), ...WORDS })),
    async (field) => {
      await field.type('3/1/2027');
      assert.equal(field.sent(), '2027-01-03');
      assert.equal(field.input.value, '3/1/2027', 'the text was rewritten while it was typed');
      assert.equal(field.input.validationMessage, '');
      await field.leave();
      assert.equal(field.input.value, '3 January 2027');

      await field.type('31 February 2027');
      await field.leave();
      assert.equal(field.input.value, '31 February 2027', 'what was typed is gone');
      assert.equal(field.sent(), '31 February 2027', 'the server is not told what is wrong');
      assert.equal(field.input.validationMessage, 'Not a date.');
      assert.equal(field.button.getAttribute('aria-label'), 'Choose the date');

      await field.type('2025-12-31');
      assert.equal(field.input.validationMessage, 'Not a date.', 'a day before min passed');

      await field.type('');
      assert.equal(field.sent(), '');
      assert.equal(field.input.validationMessage, '');
      assert.deepEqual(changes, ['2027-01-03', '', '2025-12-31', '']);

      await act(async () => field.$('form').reset());
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
      assert.equal(field.input.value, '26 December 2026');
      assert.equal(field.sent(), '2026-12-26');
    },
  );
});

await it('DateField\'s calendar opens on the chosen day, takes the date picker\'s keys, and gives the day chosen', async () => {
  const changes = [];
  await withDateField(
    h(DateField, { name: 'd', label: 'Date', defaultValue: '2026-12-16', onChange: (v) => changes.push(v), ...WORDS }),
    async (field) => {
      await field.click(field.button);
      assert.ok(field.dialog.open);
      assert.equal(field.button.getAttribute('aria-expanded'), 'true');
      assert.equal(field.on(), '2026-12-16');
      assert.deepEqual([...field.dialog.querySelectorAll('th')].map((th) => th.textContent), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
      assert.equal(field.dialog.querySelectorAll('tbody tr').length, 6);
      const grid = field.dialog.querySelector('[role="grid"]');
      const month = document.getElementById(grid.getAttribute('aria-labelledby'));
      assert.equal(month.textContent, 'December 2026');
      assert.equal(month.getAttribute('aria-live'), 'polite');
      assert.equal(field.day('2026-12-16').getAttribute('aria-label'), 'Wednesday, 16 December 2026');
      assert.equal(field.day('2026-12-16').closest('td').getAttribute('aria-selected'), 'true');
      assert.equal(field.dialog.querySelectorAll('[data-date][tabindex="0"]').length, 1, 'the grid is not one tab stop');

      for (const [keyName, iso, init] of [
        ['ArrowRight', '2026-12-17'], ['ArrowLeft', '2026-12-16'], ['ArrowDown', '2026-12-23'], ['ArrowUp', '2026-12-16'],
        ['Home', '2026-12-14'], ['End', '2026-12-20'], ['PageDown', '2027-01-20'], ['PageUp', '2026-12-20'],
        ['PageDown', '2027-12-20', { shiftKey: true }], ['PageUp', '2026-12-20', { shiftKey: true }],
      ]) {
        await field.press(keyName, init);
        assert.equal(field.on(), iso, keyName);
      }

      await field.click(field.day('2026-12-22'));
      assert.ok(!field.dialog.open, 'choosing a day left the calendar open');
      same(document.activeElement, field.button, 'focus did not return to the button');
      assert.equal(field.input.value, '22 December 2026');
      assert.equal(field.sent(), '2026-12-22');
      assert.equal(field.button.getAttribute('aria-label'), 'Choose the date, 22 December 2026');
      assert.deepEqual(changes, ['2026-12-22']);
    },
  );
});

await it('DateField keeps the calendar between min and max', () =>
  withDateField(h(DateField, { label: 'Date', defaultValue: '2026-12-16', min: '2026-12-15', max: '2026-12-18', ...WORDS }), async (field) => {
    await field.click(field.button);
    assert.equal(field.day('2026-12-14').getAttribute('aria-disabled'), 'true');
    assert.equal(field.day('2026-12-19').getAttribute('aria-disabled'), 'true');
    assert.equal(field.day('2026-12-15').getAttribute('aria-disabled'), null);
    for (const [keyName, iso] of [['PageDown', '2026-12-18'], ['PageUp', '2026-12-15'], ['ArrowLeft', '2026-12-15'], ['ArrowDown', '2026-12-18']]) {
      await field.press(keyName);
      assert.equal(field.on(), iso, keyName);
    }
    for (const nav of field.dialog.querySelectorAll('.ekd-date-nav')) assert.equal(nav.getAttribute('aria-disabled'), 'true');
    await field.click(field.day('2026-12-19'));
    assert.ok(field.dialog.open, 'a day out of range closed the calendar');
    assert.equal(field.input.value, '16 December 2026');
  }));

await it('DateField\'s Escape closes its calendar alone, inside a Dialog too, and a read-only or disabled field opens none', async () => {
  let asked = 0;
  await withDateField(
    h(Dialog, { open: true, onClose: () => asked++, title: 'Enrol' }, h('button', { type: 'button', className: 'first' }, 'First'), h(DateField, { id: 'd', label: 'Date', ...WORDS })),
    async (field) => {
      const outer = field.dialog;
      const inner = outer.querySelector('dialog');
      const first = outer.querySelector('button.first');
      first.focus();
      await field.click(field.button);
      const cancel = new window.Event('cancel', { cancelable: true });
      await act(async () => inner.dispatchEvent(cancel));
      await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
      assert.ok(cancel.defaultPrevented);
      assert.ok(!inner.open, 'Escape left the calendar open');
      assert.ok(outer.open, 'the dialog round the field closed with the calendar');
      assert.equal(asked, 0, 'the dialog round the field was asked to close');
      same(document.activeElement, field.button, 'focus did not return to the button');

      first.focus();
      await field.click(field.button);
      await field.click(inner.querySelector('[data-date][tabindex="0"]'));
      same(document.activeElement, field.button, 'choosing a day did not return focus to the button');
    },
  );
  await withDateField(h(DateField, { name: 'd', label: 'Date', readOnly: true, ...WORDS }), async (field) => {
    assert.equal(field.button, null, 'a read-only date can be picked');
    assert.ok(field.input.readOnly);
  });
  await withDateField(h(DateField, { name: 'd', label: 'Date', disabled: true, ...WORDS }), async (field) => {
    assert.ok(field.button.disabled && field.input.disabled);
    assert.ok(field.$('input[type="hidden"]').disabled, 'a disabled field is submitted');
  });
});

await it('DateField ignores a bound that names no day, stops at the first day, and sends blank text as empty', async () => {
  await withDateField(h(DateField, { name: 'd', label: 'Date', defaultValue: '2026-02-15', min: '2026-02-30', required: true, ...WORDS }), async (field) => {
    await field.click(field.button);
    assert.equal(field.on(), '2026-02-15', 'an impossible min moved the calendar');
    await field.click(field.dialog.querySelectorAll('.ekd-date-nav')[1]);
    assert.equal(field.dialog.querySelector('h2').textContent, 'March 2026');
    await field.click(field.day('2026-03-02'));
    await field.type('   ');
    assert.equal(field.input.value, '', 'blank text satisfies required');
    assert.equal(field.sent(), '');
  });
  await withDateField(h(DateField, { label: 'Date', defaultValue: '0001-01-01', ...WORDS }), async (field) => {
    await field.click(field.button);
    const [earlier] = field.dialog.querySelectorAll('.ekd-date-nav');
    assert.equal(earlier.getAttribute('aria-disabled'), 'true');
    await field.press('ArrowLeft');
    assert.equal(field.on(), '0001-01-01');
  });
  await withDateField(h(DateField, { label: 'Date', defaultValue: '9999-12-31', ...WORDS }), async (field) => {
    await field.click(field.button);
    assert.equal(field.dialog.querySelectorAll('[data-date="9999-12-31"]').length, 1, 'the last day is drawn more than once');
    assert.equal(field.dialog.querySelectorAll('.ekd-date-nav')[1].getAttribute('aria-disabled'), 'true');
  });
});

await it('DateField keeps its text where the reset of its form is cancelled', () =>
  withDateField(
    h('form', { onReset: (event) => event.preventDefault() }, h(DateField, { name: 'd', label: 'Date', defaultValue: '2026-12-26', ...WORDS })),
    async (field) => {
      await field.type('3/1/2027');
      await act(async () => field.$('form').reset());
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
      assert.equal(field.sent(), '2027-01-03');
    },
  ));

await it('DateField focuses its button as it is pressed, and moving from February to March moves focus to another button', () =>
  withDateField(h(DateField, { label: 'Date', defaultValue: '2027-02-10', ...WORDS }), async (field) => {
    let focused = 0;
    field.button.addEventListener('focus', () => focused++);
    await field.click(field.button);
    assert.equal(focused, 1, 'the button never had focus before the calendar opened');
    // Both months start on a Monday, so 10 March stands in the very cell 10 February did.
    const before = document.activeElement;
    await field.press('PageDown');
    assert.equal(field.on(), '2027-03-10');
    assert.ok(document.activeElement !== before, 'the focused button was rewritten in place, which is not announced');
  }));

await it('DateField reads a value that is not ISO as typed text: the day it names, or else the text itself', async () => {
  const changes = [];
  const props = { name: 'd', label: 'Date', invalidMessage: 'Not a date.', onChange: (v) => changes.push(v), ...WORDS };
  for (const given of ['3 January 2027', '3/1/2027']) {
    await withDateField(h(DateField, { ...props, defaultValue: given }), async (field) => {
      assert.equal(field.input.value, '3 January 2027', given);
      assert.equal(field.sent(), '2027-01-03', given);
      assert.equal(field.input.validationMessage, '', given);
    });
  }
  for (const controlled of [false, true]) {
    for (const given of ['31 February 2027', 'asdf']) {
      await withDateField(h(DateField, { ...props, [controlled ? 'value' : 'defaultValue']: given }), async (field) => {
        assert.equal(field.input.value, given, 'unreadable text is not shown');
        assert.equal(field.sent(), given);
        assert.equal(field.input.validationMessage, 'Not a date.');
        await field.leave();
        assert.equal(field.input.value, given);
      });
    }
  }
  assert.deepEqual(changes, [], 'onChange was called though nothing was changed');
  await withDateField(h(DateField, { ...props, defaultValue: 'asdf' }), async (field) => {
    await field.type('');
    assert.equal(field.input.value, '', 'the cleared text came back');
    assert.equal(field.sent(), '');
    assert.equal(field.input.validationMessage, '');
    assert.deepEqual(changes, ['']);
  });
});

await it('DateField takes up what was typed before React attached, and says nothing where nothing was', async () => {
  const server = await import('react-dom/server');
  const { hydrateRoot } = await import('react-dom/client');
  const write = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  for (const [given, typed, shown, sent, told] of [
    ['2026-12-16', null, '16 December 2026', '2026-12-16', []],
    ['2026-12-16', '3 January 2027', '3 January 2027', '2027-01-03', ['2027-01-03']],
    ['2026-12-16', '16/12/2026', '16/12/2026', '2026-12-16', []],
    ['2026-12-16', 'asdf', 'asdf', 'asdf', ['']],
    ['2026-12-16', '', '', '', ['']],
    ['31 February 2027', null, '31 February 2027', '31 February 2027', []],
    ['3 January 2027', null, '3 January 2027', '2027-01-03', []],
  ]) {
    const changes = [];
    const element = h('form', null, h(DateField, { name: 'd', label: 'Date', defaultValue: given, onChange: (v) => changes.push(v), ...WORDS }));
    const container = document.createElement('div');
    document.body.appendChild(container);
    const errors = [];
    const error = console.error;
    // This process has a `window`, so the server render uses the layout effect and React 18 says so. A server has none.
    console.error = (...args) => { if (!/useLayoutEffect does nothing on the server/.test(args[0])) errors.push(args.join(' ')); };
    container.innerHTML = server.renderToString(element);
    const input = container.querySelector('input.ekd-field-input');
    if (typed != null) write.call(input, typed);
    console.error = (...args) => errors.push(args.join(' '));
    let root;
    await act(async () => { root = hydrateRoot(container, element, { onRecoverableError: (e) => errors.push(e.message) }); });
    console.error = error;
    const what = `${given} with ${typed === null ? 'nothing' : `"${typed}"`} typed`;
    assert.deepEqual(errors, [], `hydrating ${what} reported a mismatch`);
    assert.equal(input.value, shown, what);
    assert.equal(new window.FormData(container.querySelector('form')).get('d'), sent, what);
    assert.deepEqual(changes, told, what);
    await act(async () => root.unmount());
    container.remove();
  }
});

await it('DateField\'s reset goes to the defaultValue it has when the reset runs, and drops what was typed', async () => {
  for (const typed of [null, '5/1/2027', '31 February 2027']) {
    let save;
    function Saved() {
      const [day, setDay] = React.useState('2026-12-16');
      save = setDay;
      return h('form', null, h(DateField, { name: 'd', label: 'Date', defaultValue: day, ...WORDS }));
    }
    await withDateField(h(Saved), async (field) => {
      const reset = async (next) => {
        await act(async () => {
          if (next) save(next);
          field.$('form').reset();
        });
        await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
      };
      if (typed) await field.type(typed);
      // The new default and the reset in one task, as a form action makes them.
      await reset('2027-01-03');
      assert.equal(field.input.value, '3 January 2027', `typed ${typed}`);
      assert.equal(field.sent(), '2027-01-03', `typed ${typed}`);
      await field.type('5/1/2027');
      await reset();
      assert.equal(field.sent(), '2027-01-03', 'a second reset left the typed day');
      // A reset that runs before the new default is rendered still ends on it.
      await act(async () => save('2027-03-09'));
      assert.equal(field.input.value, '9 March 2027', 'a reset field stopped following its default');
      assert.equal(field.sent(), '2027-03-09');
    });
  }
  // Once the person has typed, even the day already there, a new default leaves the field alone.
  let save;
  function Saved() {
    const [day, setDay] = React.useState('2026-12-16');
    save = setDay;
    return h(DateField, { name: 'd', label: 'Date', defaultValue: day, ...WORDS });
  }
  await withDateField(h(Saved), async (field) => {
    await field.type('16/12/2026');
    await field.leave();
    await act(async () => save('2027-01-03'));
    assert.equal(field.input.value, '16 December 2026', 'the field took a default over what was typed');
    assert.equal(field.sent(), '2026-12-16');
  });
});

await it('DateField shows its controlled value, over what was typed, when the value changes from outside', async () => {
  let set;
  const changes = [];
  function Held() {
    const [day, setDay] = React.useState('2026-12-16');
    set = setDay;
    return h(DateField, { name: 'd', label: 'Date', value: day, onChange: (v) => { changes.push(v); setDay(v); }, ...WORDS });
  }
  await withDateField(h(Held), async (field) => {
    assert.equal(field.input.value, '16 December 2026');
    await field.type('3/1/2027');
    assert.equal(field.input.value, '3/1/2027');
    assert.equal(field.sent(), '2027-01-03');
    await act(async () => set('2027-02-05'));
    assert.equal(field.input.value, '5 February 2027', 'the typed text stayed over the new value');
    assert.equal(field.sent(), '2027-02-05');
    await act(async () => set('31 February 2027'));
    assert.equal(field.input.value, '31 February 2027');
    assert.equal(field.sent(), '31 February 2027');
    assert.deepEqual(changes, ['2027-01-03']);
  });
  // A parent that keeps its value keeps the field's.
  await withDateField(h(DateField, { name: 'd', label: 'Date', value: '2026-12-16', onChange: () => {}, ...WORDS }), async (field) => {
    await field.type('3/1/2027');
    assert.equal(field.sent(), '2026-12-16', 'the field went its own way');
    await field.leave();
    assert.equal(field.input.value, '16 December 2026');
  });
});

await it('DateField moves no day with the machine\'s time zone', async () => {
  const zone = process.env.TZ;
  try {
    for (const tz of ['Pacific/Pago_Pago', 'Pacific/Kiritimati']) {
      process.env.TZ = tz;
      await withDateField(h(DateField, { name: 'd', label: 'Date', defaultValue: '2026-12-16', ...WORDS }), async (field) => {
        assert.equal(field.input.value, '16 December 2026', tz);
        await field.click(field.button);
        assert.equal(field.on(), '2026-12-16', tz);
        await field.press('ArrowRight');
        assert.equal(field.on(), '2026-12-17', tz);
        await field.click(field.day('2026-12-17'));
        assert.equal(field.sent(), '2026-12-17', tz);
        await field.type('3/1/2027');
        assert.equal(field.sent(), '2027-01-03', tz);
      });
    }
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});

await it('DateField passes required to its input, and belongs to the form its form attribute names', () =>
  withDateField(
    h('div', null, h('form', { id: 'elsewhere' }), h(DateField, { form: 'elsewhere', name: 'd', label: 'Date', required: true, defaultValue: '2026-12-16', ...WORDS })),
    async (field) => {
      assert.ok(field.input.required, 'required never reaches the input');
      assert.equal(new window.FormData(field.$('form')).get('d'), '2026-12-16');
      await field.type('3/1/2027');
      await act(async () => field.$('form').reset());
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
      assert.equal(field.input.value, '16 December 2026');
    },
  ));

// --- Loading ----------------------------------------------------------------

await it('Loading says what is being loaded in a status, and keeps its placeholder rows unread', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(h(Loading, { label: 'Loading the studies', rows: 4 })));
  const status = host.querySelector('[role="status"]');
  assert.equal(status.textContent, 'Loading the studies');
  assert.equal(status.querySelectorAll('.ekd-loading-row').length, 4);
  assert.equal(status.querySelector('.ekd-loading-rows').getAttribute('aria-hidden'), 'true');
  await act(async () => root.render(h(Loading, { label: 'Loading the people', rows: 0 })));
  assert.equal(host.querySelector('.ekd-loading-rows'), null);
  await act(async () => root.unmount());
  host.remove();
});

// --- NavTree ----------------------------------------------------------------
// The rows of a navigation that opens into itself. It is a list of links with
// disclosure buttons and not an ARIA tree, so what is checked is the list, the
// links and the buttons.
const NAV = [
  {
    id: 's1',
    label: 'Study interviews',
    href: '/studies/interviews',
    meta: 'Open · Investigator',
    actions: h('button', { type: 'button', id: 'new-page' }, 'New page in Study interviews'),
    children: [
      { id: 's1-team', label: 'Team', href: '/studies/interviews/team' },
      { id: 's1-tasks', label: 'Tasks', href: '/studies/interviews/tasks', current: true, children: [{ id: 's1-guide', label: 'Guide', href: '/g' }] },
    ],
  },
  { id: 's2', label: 'Diaries', href: '/studies/diaries', children: [] },
];
const pagesOf = (item) => `Pages of ${item.label}`;

await it('NavTree is a list of links, with a button that opens a row and the list it opens', async () => {
  const toggled = [];
  const tree = (open) => h(NavTree, { 'aria-label': 'Your studies', items: NAV, open: new Set(open), onToggle: (id, next) => toggled.push([id, next]), toggleLabel: pagesOf });
  const view = await mount(tree([]));
  const $ = (selector) => view.container.querySelector(selector);
  const link = (text) => [...view.container.querySelectorAll('a')].find((a) => a.textContent.startsWith(text));
  const list = view.container.firstElementChild;
  assert.equal(list.tagName, 'UL');
  assert.equal(list.getAttribute('role'), 'list', 'Safari drops the list of an unstyled ul');
  assert.equal(list.getAttribute('aria-label'), 'Your studies');
  assert.equal(view.container.querySelector('[role="tree"], [role="treeitem"]'), null, 'a tree role takes the links their own keys');

  assert.equal(link('Study interviews').getAttribute('href'), '/studies/interviews');
  assert.equal(link('Study interviews').textContent, 'Study interviews Open · Investigator', 'the second line is not part of the link');
  assert.equal(link('Study interviews').hasAttribute('draggable'), false, 'a link nobody drags was given an attribute');
  assert.equal(link('Tasks').getAttribute('aria-current'), 'page');
  assert.equal(view.container.querySelectorAll('[aria-current]').length, 1);

  const toggle = $('button[aria-label="Pages of Study interviews"]');
  assert.ok(toggle, 'a row with rows under it has no button to open it');
  assert.equal(toggle.type, 'button');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  const branch = document.getElementById(toggle.getAttribute('aria-controls'));
  assert.equal(branch?.tagName, 'UL', 'the button names no list');
  assert.ok(branch.hidden, 'the rows of a closed branch are reached');
  assert.equal($('button[aria-label="Pages of Diaries"]'), null, 'a row with nothing under it offers to open');
  assert.equal($('button[aria-label="Pages of Team"]'), null);

  await act(async () => toggle.click());
  assert.deepEqual(toggled, [['s1', true]]);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false', 'the component opened a row its owner holds shut');
  await view.rerender(tree(['s1']));
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.ok(!branch.hidden);
  await act(async () => toggle.click());
  assert.deepEqual(toggled.at(-1), ['s1', false]);

  // The actions stand beside the link and not in it, where a button is not allowed.
  const action = $('#new-page');
  assert.ok(action && !action.closest('a'), 'a row\'s actions are inside its link');
  assert.equal(action.closest('.ekd-navtree-row').querySelector('a').getAttribute('href'), '/studies/interviews');

  // Depth, for the indent.
  assert.equal(link('Team').closest('.ekd-navtree-row').getAttribute('data-depth'), '1');
  await view.unmount();
});

await it('NavTree gives the application the link, the row and the place of a drop', async () => {
  const rows = new Map();
  const Router = ({ href, children, ...rest }) => h('a', { ...rest, href: `/praktico${href}`, 'data-router': '' }, children);
  const tree = (drop) => h(NavTree, {
    'aria-label': 'Pages', items: NAV, open: new Set(['s1']), onToggle() {}, toggleLabel: pagesOf, drop,
    renderLink: (props, item) => h(Router, { ...props, 'data-item': item.id }),
    rowProps: (item) => ({ ref: (el) => el && rows.set(item.id, el), 'data-page': item.id }),
  });
  const view = await mount(tree(null));
  const link = view.container.querySelector('a[data-item="s1-team"]');
  assert.ok(link?.hasAttribute('data-router'), 'the application\'s link is not used');
  assert.equal(link.getAttribute('href'), '/praktico/studies/interviews/team');
  assert.ok(link.classList.contains('ekd-navtree-link'), 'the application\'s link lost its class');
  assert.equal(link.textContent, 'Team');
  assert.equal(link.getAttribute('draggable'), 'false', 'dragging a row by its words would drag the link');
  assert.equal(view.container.querySelector('a[aria-current="page"]')?.getAttribute('data-item'), 's1-tasks');
  assert.equal(rows.get('s1-team')?.getAttribute('data-page'), 's1-team', 'the row\'s element and attributes are not the application\'s');
  assert.ok(rows.get('s1-team').classList.contains('ekd-navtree-row'), 'the application\'s attributes replaced the row\'s class');
  assert.ok(rows.get('s1-team').contains(link));

  assert.equal(view.container.querySelector('[data-drop]'), null);
  for (const position of ['before', 'after', 'inside']) {
    await view.rerender(tree({ id: 's1-team', position }));
    const marked = view.container.querySelectorAll('[data-drop]');
    assert.equal(marked.length, 1, 'a drop is marked on one row');
    same(marked[0], rows.get('s1-team'));
    assert.equal(marked[0].getAttribute('data-drop'), position);
  }
  await view.unmount();
});

// --- CommandDialog ----------------------------------------------------------
// Names, roles, the keys, and where focus goes. jsdom has no showModal(), so
// two stubs stand in. They do what the platform does with focus: close() gives
// it back to what held it, and to nothing where nothing did, which is the case
// of a button pressed in Safari, since a press there focuses nothing.
const FIND = [
  { id: 'go', label: 'Go to', items: [{ id: 'work', label: 'My work' }, { id: 'interviews', label: 'Study interviews', detail: 'Study' }] },
  { id: 'none', label: 'Recent', items: [] },
  { id: 'do', label: 'Create', items: [{ id: 'task', label: 'New task' }] },
];

async function withCommand(run, { within = false, main = false, ...extra } = {}) {
  const proto = window.HTMLDialogElement.prototype;
  proto.showModal = function showModal() {
    this.had = document.activeElement;
    this.setAttribute('open', '');
    this.querySelector('input, button')?.focus();
  };
  proto.close = function close() {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    document.activeElement?.blur();
    if (this.had !== document.body) this.had?.focus();
    setTimeout(() => this.dispatchEvent(new window.Event('close')), 0);
  };
  const log = [];
  let show;
  function Page() {
    const [open, setOpen] = React.useState(false);
    const [query, setQuery] = React.useState('');
    const [groups, setGroups] = React.useState(null);
    const button = React.useRef(null);
    show = { open: setOpen, groups: setGroups };
    const words = query.toLowerCase();
    const matched = (groups ?? FIND).map((group) => ({ ...group, items: group.items.filter((item) => item.label.toLowerCase().includes(words)) }));
    const command = h(CommandDialog, {
      open,
      onClose: () => { log.push('close'); setOpen(false); },
      label: 'Quick find',
      inputLabel: 'Search studies and pages',
      closeLabel: 'Close',
      query,
      onQueryChange: setQuery,
      groups: matched,
      onSelect: (id) => log.push(id),
      empty: 'Nothing found',
      status: `${matched.reduce((n, group) => n + group.items.length, 0)} results`,
      returnFocusRef: button,
      ...extra,
    });
    const page = h(React.Fragment, null, h('input', { id: 'elsewhere' }), h('button', { id: 'opener', ref: button }, 'Search'), command);
    if (main) return h('main', { tabIndex: -1, id: 'main' }, page);
    return within ? h('dialog', { open: true, tabIndex: -1, id: 'outer' }, page) : page;
  }
  const view = await mount(h(Page));
  const $ = (selector) => view.container.querySelector(selector);
  const parts = {
    ...view,
    $,
    log,
    input: $('input[role="combobox"]'),
    dialog: $('.ekd-command'),
    opener: $('#opener'),
    options: () => [...view.container.querySelectorAll('[role="option"]')],
    active: () => view.container.querySelector('[role="option"][aria-selected="true"]')?.textContent,
    named: () => document.getElementById(parts.input.getAttribute('aria-activedescendant') ?? '')?.textContent ?? null,
    set: (open) => act(async () => show.open(open)),
    give: (groups) => act(async () => show.groups(groups)),
    press: (keyName, init) => act(async () => { key(parts.input, { key: keyName, ...init }); }),
    point: (el, type) => act(async () => { el.dispatchEvent(new window.MouseEvent(type, { bubbles: true, cancelable: true })); }),
    type: async (text) => {
      const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      await act(async () => {
        set.call(parts.input, text);
        parts.input.dispatchEvent(new window.Event('input', { bubbles: true }));
      });
    },
  };
  try {
    await run(parts);
  } finally {
    await view.unmount();
    delete proto.showModal;
    delete proto.close;
  }
}

await it('CommandDialog is a named dialog holding a combobox and a list in named groups', () =>
  withCommand(async (find) => {
    assert.ok(!find.dialog.hasAttribute('open'), 'it is open before it is asked for');
    await find.set(true);
    assert.ok(find.dialog.hasAttribute('open'), 'open did not call showModal()');
    assert.equal(find.dialog.tagName, 'DIALOG');
    assert.equal(find.dialog.getAttribute('aria-label'), 'Quick find');
    same(document.activeElement, find.input, 'focus is not in the field');
    assert.equal(find.input.getAttribute('aria-label'), 'Search studies and pages');
    assert.equal(find.input.type, 'text', 'a search field takes Escape for itself in Chromium, and the dialog stays');
    assert.equal(find.input.getAttribute('aria-expanded'), 'true');
    assert.equal(find.input.getAttribute('aria-autocomplete'), 'list');
    assert.equal(find.input.getAttribute('autocomplete'), 'off');
    const list = document.getElementById(find.input.getAttribute('aria-controls'));
    assert.equal(list?.getAttribute('role'), 'listbox');
    assert.equal(list.tabIndex, -1, 'the list is a Tab stop of its own');
    const groups = [...list.querySelectorAll('[role="group"]')];
    assert.deepEqual(groups.map((g) => document.getElementById(g.getAttribute('aria-labelledby')).textContent), ['Go to', 'Create'], 'the groups are not named, or an empty one is drawn');
    assert.deepEqual(find.options().map((o) => o.textContent), ['My work', 'Study interviewsStudy', 'New task']);
    assert.ok(find.$('.ekd-command button[aria-label="Close"]'), 'there is no way out on a phone');
    // Nothing the application did not ask for is filtered out: matching is its own.
    await find.give([{ id: 'go', label: 'Go to', items: [{ id: 'x', label: 'Diaries' }] }]);
    assert.deepEqual(find.options().map((o) => o.textContent), ['Diaries']);
  }));

await it('CommandDialog moves through every group with the arrows, names the row only while moving, and chooses it', () =>
  withCommand(async (find) => {
    await find.set(true);
    assert.equal(find.active(), 'My work', 'the first row is not the one Enter would choose');
    assert.equal(find.named(), null, 'a row is named before the reader moves, over what they type');
    await find.press('ArrowDown');
    assert.equal(find.active(), 'Study interviewsStudy');
    assert.equal(find.named(), 'Study interviewsStudy');
    await find.press('ArrowDown');
    assert.equal(find.named(), 'New task', 'the arrows stop at the end of a group');
    await find.press('ArrowDown');
    assert.equal(find.named(), 'New task', 'the arrows leave the list');
    await find.press('Shift', { shiftKey: true });
    assert.equal(find.named(), 'New task', 'a modifier ended the moving');
    await find.press('ArrowUp');
    await find.press('Enter');
    assert.deepEqual(find.log, ['interviews']);
    // The row stays the reader's when the application gives the rows again.
    await find.give([{ id: 'go', label: 'Go to', items: [{ id: 'fresh', label: 'Fresh' }, { id: 'interviews', label: 'Study interviews' }] }]);
    assert.equal(find.active(), 'Study interviews', 'rows that arrived took the reader off their row');
    await find.type('t');
    assert.equal(find.active(), 'Study interviews', 'typing does not start again from the first match');
    await find.type('fr');
    assert.equal(find.active(), 'Fresh');
    assert.equal(find.named(), null, 'the row is still named after the reader typed');
    // The pointer marks a row, and a press chooses it without taking focus from the field.
    await find.type('');
    const row = find.options()[1];
    await find.point(row, 'pointermove');
    await act(async () => row.dispatchEvent(new window.MouseEvent('pointermove', { bubbles: true, clientX: 5 })));
    assert.equal(find.active(), 'Study interviews');
    const down = new window.MouseEvent('mousedown', { bubbles: true, cancelable: true });
    row.dispatchEvent(down);
    assert.ok(down.defaultPrevented, 'a press on a row takes focus from the field');
    await find.point(row, 'click');
    assert.deepEqual(find.log, ['interviews', 'interviews']);
    const composing = await (async () => {
      let event;
      await act(async () => { event = key(find.input, { key: 'Enter', isComposing: true }); });
      return event;
    })();
    assert.ok(!composing.defaultPrevented && find.log.length === 2, 'Enter that ends a composition chose a row');
  }));

await it('CommandDialog says how many rows there are once the text has stood, and that there are none', () =>
  withCommand(async (find) => {
    const clock = fakeClock();
    try {
      await find.set(true);
      const status = find.$('.ekd-command [role="status"]');
      assert.equal(status.textContent, '', 'the region arrived already filled, and may not be spoken');
      await clock.tick(400);
      assert.equal(status.textContent, '', 'the count was said before the typing could have stopped');
      await clock.tick(100);
      assert.equal(status.textContent, '3 results. My work', 'the row Enter would choose is not said');
      await find.press('ArrowDown');
      await clock.tick(500);
      assert.equal(status.textContent, '3 results. My work', 'every arrow is announced twice');
      await find.press('Home');
      await clock.tick(500);
      assert.equal(status.textContent, '3 results. Study interviews', 'the field names no row and Enter would choose one unsaid');
      await find.type('zzz');
      assert.equal(status.textContent, '3 results. Study interviews', 'every letter is announced');
      await clock.tick(500);
      assert.equal(status.textContent, 'Nothing found');
      assert.equal(find.input.getAttribute('aria-expanded'), 'false');
      const list = document.getElementById(find.input.getAttribute('aria-controls'));
      assert.ok(list?.hidden, 'an empty listbox is offered');
      assert.equal(find.$('.ekd-option-list-empty').textContent, 'Nothing found');
      await find.press('Enter');
      assert.deepEqual(find.log, []);
    } finally {
      clock.restore();
    }
  }));

await it('CommandDialog asks to close on Escape, on its button and on a press outside, and on nothing else', () =>
  withCommand(async (find) => {
    await find.set(true);
    await find.point(find.input, 'pointerdown');
    await find.point(find.dialog, 'click');
    assert.deepEqual(find.log, [], 'a drag that began in the field and ended outside closed it');
    await find.point(find.input, 'pointerdown');
    await find.point(find.input, 'click');
    assert.deepEqual(find.log, []);
    const escape = new window.Event('cancel', { cancelable: true });
    await act(async () => find.dialog.dispatchEvent(escape));
    assert.ok(escape.defaultPrevented, 'the platform closed it before the application was asked');
    assert.deepEqual(find.log, ['close']);
    await find.set(true);
    await find.point(find.dialog, 'pointerdown');
    await find.point(find.dialog, 'click');
    assert.deepEqual(find.log, ['close', 'close'], 'a press outside does not close it');
    await find.set(true);
    await act(async () => find.$('.ekd-command button[aria-label="Close"]').click());
    assert.deepEqual(find.log, ['close', 'close', 'close']);
    assert.ok(!find.dialog.hasAttribute('open'));
  }));

for (const within of [false, true]) {
  await it(`CommandDialog gives focus back${within ? ' inside another dialog' : ''}: to what held it, and to the named control where a press focused nothing`, () =>
    withCommand(async (find) => {
      // A shortcut pressed in a field: the field is where the reader was.
      find.$('#elsewhere').focus();
      await find.set(true);
      await find.set(false);
      same(document.activeElement, find.$('#elsewhere'), 'focus did not go back to where the reader was');
      // A press on the control in Safari: the control never took focus. Outside a dialog the page's body holds it,
      // and inside one the outer dialog does.
      document.activeElement.blur();
      if (within) find.$('#outer').focus();
      await find.set(true);
      await find.set(false);
      same(document.activeElement, find.opener, 'focus was left nowhere after a press that focused nothing');
    }, { within }));
}

await it('NavTree keeps its own names, roles and marks on a row, whatever the application adds to it', async () => {
  // What a drag library hands out to spread on the thing dragged: on a row, it makes a button round a link.
  const view = await mount(h(NavTree, {
    'aria-label': 'Pages', items: NAV, open: new Set(['s1']), onToggle() {}, toggleLabel: pagesOf,
    rowProps: (item) => ({
      role: 'button', tabIndex: 0, hidden: true, 'aria-label': 'Drag', 'aria-labelledby': 'x', 'aria-roledescription': 'draggable',
      'data-depth': '9', 'data-current': '', 'data-drop': 'inside', 'data-page': item.id,
    }),
  }));
  const row = view.container.querySelector('[data-page="s1-team"]');
  for (const attribute of ['role', 'tabindex', 'hidden', 'aria-label', 'aria-labelledby', 'aria-roledescription', 'data-current', 'data-drop'])
    assert.ok(!row.hasAttribute(attribute), `the row took the application's ${attribute}`);
  assert.equal(row.getAttribute('data-depth'), '1');
  await view.unmount();
});

await it('NavTree keeps a row’s element when the rows are reordered, and keeps room for a button a row lacks', async () => {
  const flat = [{ id: 'a', label: 'Alpha', href: '/a' }, { id: 'b', label: 'Beta', href: '/b', children: [{ id: 'c', label: 'Gamma', href: '/c' }] }];
  const tree = (items) => h(NavTree, { 'aria-label': 'Pages', items, open: new Set(), onToggle() {}, toggleLabel: pagesOf });
  const view = await mount(tree(flat));
  const link = () => view.container.querySelector('a[href="/a"]');
  const before = link();
  assert.ok(before.closest('.ekd-navtree-row').querySelector('.ekd-navtree-space'), 'a row without a button does not line up with its siblings that have one');
  await view.rerender(tree([flat[1], flat[0]]));
  same(link(), before, 'a reordered row was drawn afresh, and a focus or a menu on it is lost');
  await view.unmount();
});

await it('NavTree gives focus to a row’s button when its branch closes with focus inside it', async () => {
  const items = [{ id: 'a', label: 'Alpha', href: '/a', children: [{ id: 'b', label: 'Beta', href: '/b', children: [{ id: 'c', label: 'Gamma', href: '/c' }] }] }];
  const tree = (open) => h('div', null, h('button', { id: 'away' }, 'Away'), h(NavTree, { 'aria-label': 'Pages', items, open: new Set(open), onToggle() {}, toggleLabel: pagesOf }));
  const view = await mount(tree(['a', 'b']));
  const $ = (selector) => view.container.querySelector(selector);
  $('a[href="/c"]').focus();
  await view.rerender(tree(['b']));
  same(document.activeElement, $('button[aria-label="Pages of Alpha"]'), 'focus was left in a closed branch');
  // Safari takes focus to the page on a press, before the branch closes: the press is held while focus is inside.
  const press = () => {
    const down = new window.MouseEvent('mousedown', { bubbles: true, cancelable: true });
    $('button[aria-label="Pages of Alpha"]').dispatchEvent(down);
    return down.defaultPrevented;
  };
  await view.rerender(tree(['a', 'b']));
  assert.ok(!press(), 'a press on a button takes no focus with it');
  $('a[href="/c"]').focus();
  assert.ok(press(), 'a press on the button of the branch focus is in loses focus in Safari');
  await view.rerender(tree(['a', 'b']));
  $('#away').focus();
  await view.rerender(tree([]));
  same(document.activeElement, $('#away'), 'focus outside the branch was taken');
  await view.unmount();
});

await it('CommandDialog takes the pointer only when it moves, and names no row it was hovered to', () =>
  withCommand(async (find) => {
    await find.set(true);
    await find.press('ArrowDown');
    await find.press('ArrowDown');
    const at = (row, clientX) => act(async () => row.dispatchEvent(new window.MouseEvent('pointermove', { bubbles: true, clientX, clientY: 10 })));
    const first = find.options()[0];
    // What WebKit sends a row that a scroll has brought under a pointer at rest.
    await at(first, 10);
    await at(first, 10);
    assert.equal(find.active(), 'New task', 'a pointer at rest took the reader’s row');
    await at(first, 11);
    assert.equal(find.active(), 'My work', 'a pointer that moved did not take its row');
    assert.equal(find.named(), null, 'a hover names its row to a screen reader, over what is typed');
    // A finger that begins to scroll moves over a row as well, and has not gone to it.
    const finger = Object.assign(new window.MouseEvent('pointermove', { bubbles: true, clientX: 30, clientY: 40 }), { pointerType: 'touch' });
    await act(async () => find.options()[1].dispatchEvent(finger));
    assert.equal(find.active(), 'My work', 'a finger that scrolls took the row it began on');
  }));

await it('CommandDialog chooses once for a held Enter, and keeps its keys from the field', () =>
  withCommand(async (find) => {
    await find.set(true);
    const press = async (init) => {
      let event;
      await act(async () => { event = key(find.input, init); });
      return event;
    };
    const held = await press({ key: 'Enter', repeat: true });
    assert.deepEqual(find.log, [], 'a repeat of the Enter that opened it chose a row');
    assert.ok(held.defaultPrevented);
    assert.ok((await press({ key: 'ArrowDown' })).defaultPrevented, 'the arrow also moved the caret');
    assert.ok((await press({ key: 'Enter' })).defaultPrevented, 'Enter also submits a form round the dialog');
    assert.deepEqual(find.log, ['interviews']);
  }));

await it('CommandDialog keeps focus in the field through a press anywhere else in it', () =>
  withCommand(async (find) => {
    await find.set(true);
    const pressed = (el) => {
      const down = new window.MouseEvent('mousedown', { bubbles: true, cancelable: true });
      el.dispatchEvent(down);
      return down.defaultPrevented;
    };
    for (const part of ['.ekd-command-glyph', '.ekd-command-footer', '.ekd-command-group', '.ekd-command-close'])
      assert.ok(pressed(find.$(part)), `a press on ${part} takes focus from the field`);
    assert.ok(!pressed(find.input), 'the field cannot be pressed to place the caret');
    await find.type('zzz');
    assert.ok(pressed(find.$('.ekd-option-list-empty')), 'a press on the empty line takes focus from the field');
    for (const part of ['#more', '#sort', '#note', '#named', '#focusable'])
      assert.ok(!pressed(find.$(part)), `${part} in the footer cannot be pressed`);
    assert.ok(pressed(find.$('#words')), 'a press on the footer’s words takes focus from the field');
  }, {
    main: true,
    footer: h('div', null,
      h('span', { id: 'words' }, 'Up and Down to move'),
      h('button', { type: 'button', id: 'more' }, 'More'),
      h('select', { id: 'sort' }, h('option', null, 'By name')),
      h('textarea', { id: 'note' }),
      h('label', { id: 'named', htmlFor: 'sort' }, 'Sort'),
      h('span', { id: 'focusable', tabIndex: 0 }, 'Keys')),
  }));

await it('CommandDialog keeps the marked row in sight when the rows or the words change', () =>
  withCommand(async (find) => {
    // jsdom lays nothing out: rows of 40px in a list of 100px stand in.
    const proto = window.HTMLElement.prototype;
    const real = Object.getOwnPropertyDescriptor(proto, 'getBoundingClientRect');
    const list = find.$('[role="listbox"]');
    Object.defineProperty(list, 'scrollTop', { configurable: true, writable: true, value: 0 });
    proto.getBoundingClientRect = function getBoundingClientRect() {
      if (this === list) return { top: 0, bottom: 100 };
      const top = find.options().indexOf(this) * 40 - list.scrollTop;
      return { top, bottom: top + 40 };
    };
    try {
      const seen = () => {
        const { top, bottom } = find.options().find((o) => o.getAttribute('aria-selected') === 'true').getBoundingClientRect();
        return top >= 0 && bottom <= 100;
      };
      await find.set(true);
      await find.press('ArrowDown');
      await find.press('ArrowDown');
      assert.ok(seen(), 'the row the arrows reached is out of sight');
      const above = Array.from({ length: 30 }, (_, i) => ({ id: `n${i}`, label: `Arrived ${i}` }));
      await find.give([{ id: 'new', label: 'Recent', items: above }, ...FIND]);
      assert.ok(seen(), 'rows that arrived above pushed the marked row out of sight');
      await find.give(null);
      list.scrollTop = 500;
      await find.type('y');
      assert.ok(seen(), 'typing left the marked row where the list was scrolled from');
    } finally {
      if (real) Object.defineProperty(proto, 'getBoundingClientRect', real);
      else delete proto.getBoundingClientRect;
    }
  }));

await it('CommandDialog opens afresh: on the first row, with nothing left to announce', () =>
  withCommand(async (find) => {
    const clock = fakeClock();
    try {
      await find.set(true);
      await find.press('ArrowDown');
      await clock.tick(500);
      await find.set(false);
      await find.set(true);
      assert.equal(find.active(), 'My work', 'the row of the last opening is still marked');
      assert.equal(find.named(), null);
      assert.equal(find.$('.ekd-command [role="status"]').textContent, '', 'the last opening’s words are there again, and may be spoken');
    } finally {
      clock.restore();
    }
  }));

await it('CommandDialog gives focus to the named control where what held it only contains the control', () =>
  // Safari focuses the nearest focusable ancestor of a pressed button: a `<main tabIndex={-1}>` round the page.
  withCommand(async (find) => {
    find.$('#main').focus();
    await find.set(true);
    await find.set(false);
    same(document.activeElement, find.opener, 'focus went to the container and not to the control in it');
  }, { main: true }));

await it('NavTree and CommandDialog hold in their stylesheets what jsdom cannot draw', async () => {
  const { readFileSync } = await import('node:fs');
  const sheet = (name) => cssRules(readFileSync(new URL(`../dist/styles/${name}.css`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''));
  const within = (read, query, selector) => read.media.filter((b) => b.prelude === query).map((b) => read.ruleFor(selector, b.inner)).find(Boolean);
  const tree = sheet('nav-tree');
  // Focus on the current row: inside the row's own 2px frame, with a gap, or the two read as one.
  assert.equal(tree.declared(tree.ruleFor('.ekd-navtree-row[data-current] .ekd-navtree-link:focus-visible'), 'outline-offset'), '-4px');
  // The current row's frame is an outline there, and would be drawn over the dashed line of a drop inside it.
  assert.equal(tree.declared(within(tree, '@media (forced-colors: active)', '.ekd-navtree-row[data-current][data-drop="inside"]'), 'outline'), '2px dashed Highlight');
  // By mouse a row's actions take no room, so no title is squeezed and no hidden line is left.
  const mouse = '@media (hover: hover) and (pointer: fine) and (min-width: 760px)';
  assert.equal(tree.declared(within(tree, mouse, '.ekd-navtree-actions'), 'position'), 'absolute');
  assert.equal(tree.declared(within(tree, mouse, '.ekd-navtree-actions'), 'opacity'), '0');
  assert.equal(tree.declared(tree.ruleFor('.ekd-navtree-actions'), 'opacity'), undefined, 'the actions are unseen where there is no hover to show them');
  // By touch a title keeps enough of a line that its words stay whole.
  const touch = '@media (hover: none), (pointer: coarse), (max-width: 759px)';
  assert.ok(tree.declared(within(tree, touch, '.ekd-navtree-link'), 'min-inline-size')?.startsWith('min(9em,'));
  const find = sheet('command-dialog');
  assert.ok(find.declared(within(find, '@media (min-width: 760px)', '.ekd-command'), 'max-block-size')?.includes('12vh'), 'quick find can run off the bottom of a short window');
  // In forced colours one row of several has the highlight, the one the reader is on, and a chosen one at rest has the system's own ink.
  const SEVERAL = '.ekd-command-list[aria-multiselectable="true"] .ekd-option';
  const FORCED_COLOURS = '@media (forced-colors: active)';
  assert.equal(find.declared(within(find, FORCED_COLOURS, `${SEVERAL}[data-active]`), 'background'), 'Highlight');
  assert.equal(find.declared(within(find, FORCED_COLOURS, `${SEVERAL}[data-active]`), 'forced-color-adjust'), 'none');
  assert.equal(find.declared(within(find, FORCED_COLOURS, `${SEVERAL}[aria-selected="true"]:not([data-active])`), 'forced-color-adjust'), 'auto');
  assert.equal(find.declared(within(find, FORCED_COLOURS, `${SEVERAL}[aria-selected="true"]:not([data-active])`), 'color'), 'CanvasText');
  assert.equal(find.declared(within(find, FORCED_COLOURS, `${SEVERAL}[data-active] :is(.ekd-option-icon, .ekd-option-detail, .ekd-option-meta, .ekd-command-tick)`), 'color'), 'HighlightText');
  const small = '@media (pointer: coarse) and (max-width: 759px), (max-width: 359px)';
  assert.equal(find.declared(within(find, small, '.ekd-command-footer'), 'display'), 'none');
});

await it('CommandDialog with several chosen ticks a row, stays open on it, and says what was done', () => {
  // The second names no row, as one that was not read yet: it ticks nothing.
  let ids = new Set(['task', 'elsewhere']);
  // Read as each row is drawn, so the application's answer is in the same drawing.
  const chosen = { get ids() { return ids; }, on: 'linked', off: 'not linked' };
  const log = [];
  let full = false;
  const onSelect = (id) => {
    log.push(id);
    if (!full) ids = new Set(ids.has(id) ? [...ids].filter((other) => other !== id) : [...ids, id]);
  };
  return withCommand(async (find) => {
    const clock = fakeClock();
    try {
      const said = () => find.$('.ekd-command [role="status"]').textContent;
      const reader = () => find.$('[role="option"][data-active]')?.textContent;
      const ticked = () => find.options().filter((o) => o.getAttribute('aria-selected') === 'true').map((o) => o.textContent);
      await find.set(true);
      assert.equal(find.$('[role="listbox"]').getAttribute('aria-multiselectable'), 'true');
      assert.deepEqual(ticked(), ['New task'], 'the row Enter would choose is read out as chosen');
      assert.equal(reader(), 'My work');
      assert.equal(find.$('.ekd-command-tick').getAttribute('aria-hidden'), 'true');
      same(find.$('.ekd-command-tick').closest('[role="option"]'), find.options()[2]);
      await clock.tick(600);
      assert.equal(said(), '3 results. My work, not linked');
      await find.press('ArrowDown');
      await find.press('Enter');
      assert.deepEqual(ticked(), ['Study interviewsStudy', 'New task']);
      assert.equal(reader(), 'Study interviewsStudy', 'choosing took the reader off their row');
      assert.equal(find.input.getAttribute('aria-activedescendant'), find.options()[1].id, 'the field no longer names the row the arrows are on');
      assert.ok(find.dialog.hasAttribute('open'));
      same(document.activeElement, find.input);
      assert.equal(said(), '');
      await clock.tick(600);
      assert.equal(said(), 'Study interviews, linked. 3 results');
      await find.press('Enter');
      await clock.tick(600);
      assert.equal(said(), 'Study interviews, not linked. 3 results');
      assert.deepEqual(ticked(), ['New task']);
      // By touch no pointer marks the row first: the reader is on the one they pressed.
      await find.point(find.options()[2], 'click');
      assert.equal(reader(), 'New task');
      await clock.tick(600);
      assert.equal(said(), 'New task, not linked. 3 results');
      // Refused, and answered as what stands.
      full = true;
      await find.press('Enter');
      await clock.tick(600);
      assert.equal(said(), 'New task, not linked. 3 results');
      // Typing begins again from the count, and a row that has gone is not said to be what was done.
      await find.type('my');
      await clock.tick(600);
      assert.equal(said(), '1 results. My work, not linked');
      await find.type('');
      await find.point(find.options()[2], 'click');
      await find.give([{ id: 'go', label: 'Go to', items: [{ id: 'work', label: 'My work' }] }]);
      await clock.tick(600);
      assert.equal(said(), '1 results. My work, not linked', 'the first row is said to be what was chosen');
      assert.deepEqual(log, ['interviews', 'interviews', 'task', 'task', 'task']);
      assert.deepEqual(find.log, [], 'choosing closed the dialog');
    } finally {
      clock.restore();
    }
  }, { chosen, onSelect });
});

await it('CommandDialog without `chosen` has no tick, no second mark and no list of several', () =>
  withCommand(async (find) => {
    await find.set(true);
    assert.ok(!find.$('[role="listbox"]').hasAttribute('aria-multiselectable'));
    assert.equal(find.$('.ekd-command-tick, .ekd-option[data-active]'), null);
    assert.equal(find.input.getAttribute('enterkeyhint'), 'go');
  }));

await it('CommandDialog reaches the last row under a resting pointer, and submits no form where there is no row', () =>
  withCommand(async (find) => {
    await find.set(true);
    const rows = find.options().length;
    for (let i = 1; i < rows; i++) {
      await find.press('ArrowDown');
      // The row a scroll has brought under the pointer, reported as a move to where it already was.
      await act(async () => find.options()[0].dispatchEvent(new window.MouseEvent('pointermove', { bubbles: true, clientX: 4, clientY: 4 })));
    }
    assert.equal(find.options().at(-1).getAttribute('aria-selected'), 'true', 'the arrows do not reach the end of the list');
    await find.type('zzz');
    assert.equal(find.options().length, 0);
    let event;
    await act(async () => { event = key(find.input, { key: 'Enter' }); });
    assert.ok(event.defaultPrevented, 'Enter with no rows submits a form round the dialog');
    await find.type('');
    await act(async () => { event = key(find.input, { key: 'Enter', shiftKey: true }); });
    assert.ok(event.defaultPrevented, 'Shift+Enter submits a form round the dialog');
    assert.deepEqual(find.log, []);
  }));

await it('CommandDialog says the count alone where the arrows have named a row before it was said', () =>
  withCommand(async (find) => {
    const clock = fakeClock();
    try {
      const said = () => find.$('.ekd-command [role="status"]').textContent;
      await find.set(true);
      await clock.tick(100);
      await find.press('ArrowDown');
      await clock.tick(500);
      assert.equal(said(), '3 results', 'the row the reader has left is announced');
      await find.press('ArrowDown');
      await clock.tick(500);
      assert.equal(said(), '3 results', 'an arrow after the count announces something again');
    } finally {
      clock.restore();
    }
  }));

// --- Pages on screen (0.60.0) -------------------------------------------------
await it('NavTree oneLine holds each row to one line and gives the whole name on hover', async () => {
  const seen = [];
  const tree = (extra) => h(NavTree, {
    'aria-label': 'Your studies', items: NAV, open: new Set(['s1']), onToggle() {}, toggleLabel: pagesOf, ...extra,
    renderLink: (props) => { seen.push(props.title); return h('a', props); },
  });
  const view = await mount(tree({}));
  const list = () => view.container.firstElementChild;
  assert.equal(list().hasAttribute('data-one-line'), false);
  assert.equal(view.container.querySelector('a[title]'), null, 'a title nobody asked for');
  seen.length = 0;
  await view.rerender(tree({ oneLine: true }));
  assert.ok(list().hasAttribute('data-one-line'), 'the list is not marked for the rule that holds a row to one line');
  assert.equal(view.container.querySelector('a[href="/studies/interviews"]').getAttribute('title'), 'Study interviews');
  assert.ok(seen.includes('Team'), 'the application\'s link is not given the name');
  await view.unmount();

  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../dist/styles/nav-tree.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = css.match(/\.ekd-navtree\[data-one-line\][^{]*\.ekd-navtree-label[^{]*\{([^}]*)\}/)?.[1] ?? '';
  assert.match(rule, /white-space:\s*nowrap/);
  assert.match(rule, /text-overflow:\s*ellipsis/);
  assert.match(css, /\[data-one-line\][^{]*:focus-visible[^{]*\{[^}]*white-space:\s*normal/, 'the keyboard cannot read a name that was cut');
});

await it('CommandDialog says what follows a row chosen with the arrows', () =>
  withCommand(async (find) => {
    const clock = fakeClock();
    try {
      const said = () => find.$('.ekd-command [role="status"]').textContent;
      await find.set(true);
      await find.press('ArrowDown');
      await clock.tick(600);
      await find.press('Enter');
      assert.deepEqual(find.log, ['interviews']);
      await find.give([{ id: 'do', label: 'Create', items: [{ id: 'task', label: 'New task' }] }]);
      await clock.tick(600);
      assert.equal(said(), '1 results. New task', 'the outcome of the chosen row is never said');
      // The same words as before the choice are said again: the region was emptied by it.
      await find.press('ArrowDown');
      await find.press('Enter');
      assert.equal(said(), '', 'the words from before the choice still stand, so the same words are not said again');
      await clock.tick(600);
      assert.equal(said(), '1 results. New task');
    } finally {
      clock.restore();
    }
  }));

await it('CommandDialog says the same words again after a row that left the list as it was', () =>
  withCommand(async (find) => {
    const clock = fakeClock();
    try {
      const said = () => find.$('.ekd-command [role="status"]').textContent;
      await find.set(true);
      await clock.tick(600);
      const before = said();
      assert.equal(before, '3 results. My work');
      // No arrow, and nothing about the list changes: a retry that failed again.
      await find.press('Enter');
      assert.equal(said(), '', 'the words from before the choice still stand');
      await clock.tick(600);
      assert.equal(said(), before, 'a chosen row that changed nothing is never answered');
    } finally {
      clock.restore();
    }
  }));

await it('CommandDialog says what follows a row chosen with the pointer after the arrows', () =>
  withCommand(async (find) => {
    const clock = fakeClock();
    try {
      const said = () => find.$('.ekd-command [role="status"]').textContent;
      await find.set(true);
      await find.press('ArrowDown');
      await clock.tick(600);
      await find.point(find.options()[1], 'click');
      assert.deepEqual(find.log, ['interviews']);
      await find.give([{ id: 'do', label: 'Create', items: [{ id: 'task', label: 'New task' }] }]);
      await clock.tick(600);
      assert.equal(said(), '1 results. New task', 'a pressed row leaves the arrows naming rows, and the outcome is never said');
    } finally {
      clock.restore();
    }
  }));

await it('OptionList passes a hidden detail and a second line on to the row', async () => {
  const view = await mount(h(OptionList, {
    id: 'go', label: 'Pages', open: true, activeId: null, onActiveChange() {}, onSelect() {}, onDismiss() {},
    anchor: { x: 0, y: 0, width: 1, height: 20 }, empty: 'None', status: '1 page',
    options: [{ id: 'a', label: 'Team', detail: 'in Interviews', detailHidden: true, meta: 'the guide says' }],
  }));
  const option = view.container.querySelector('[role="option"]');
  assert.ok(!option.querySelector('.ekd-option-detail'), 'a hidden detail is drawn');
  assert.equal(option.querySelector('.sr-only')?.textContent, 'in Interviews', 'a hidden detail is out of the name');
  assert.equal(option.querySelector('.ekd-option-meta')?.textContent, 'the guide says', 'the second line is dropped');
  await view.unmount();
});

await it('CommandDialog shows a notice where one is given, and nothing where none is', async () => {
  await withCommand(async (find) => {
    await find.set(true);
    assert.equal(find.$('.ekd-command-notice'), null);
  });
  await withCommand(async (find) => {
    await find.set(true);
    const notice = find.$('.ekd-command-notice');
    assert.equal(notice?.textContent, 'Loading tasks');
    assert.ok(!notice.closest('[role="listbox"]'), 'a notice among the options');
    assert.ok(!notice.closest('[role="status"]') && !notice.hasAttribute('role'), 'a second voice beside the status region');
  }, { notice: 'Loading tasks' });
});

await it('CommandDialog keeps a hidden detail in the row\'s name, and gives a row a second line', () =>
  withCommand(async (find) => {
    await find.set(true);
    await find.give([{ id: 'go', label: 'Tasks in Interviews', items: [
      { id: 'a', label: 'Team', detail: 'in Interviews', detailHidden: true },
      { id: 'b', label: 'Guide', meta: h(React.Fragment, null, 'the ', h('mark', null, 'guide'), ' says') },
    ] }]);
    const [first, second] = find.options();
    assert.equal(first.querySelector('.ekd-option-detail'), null, 'a hidden detail is drawn');
    assert.equal(first.querySelector('.sr-only')?.textContent, 'in Interviews', 'a hidden detail is out of the name');
    const meta = second.querySelector('.ekd-option-meta');
    assert.equal(meta?.textContent, 'the guide says');
    assert.ok(meta.querySelector('mark'));
  }));

await it('EditableTitle draws the application\'s placeholder while the title is empty, and names the heading by it', async () => {
  const view = await mount(h(EditableTitle, { label: 'Page title', value: '', placeholder: 'Untitled', onSave() {} }));
  const heading = view.container.querySelector('h1');
  const field = heading.querySelector('textarea');
  assert.equal(field.getAttribute('placeholder'), 'Untitled');
  assert.equal(heading.getAttribute('aria-label'), 'Untitled', 'an empty field is an empty heading');
  assert.equal(view.container.querySelector('.ekd-editable-title-box').getAttribute('data-value'), 'Untitled', 'the box is not the size of the placeholder');
  await view.rerender(h(EditableTitle, { label: 'Page title', value: 'Plan', placeholder: 'Untitled', onSave() {} }));
  assert.equal(heading.hasAttribute('aria-label'), false, 'the placeholder names a heading that has a title');
  await view.rerender(h(EditableTitle, { label: 'Page title', value: '', placeholder: 'Untitled', readOnly: true, onSave() {} }));
  assert.equal(view.container.querySelector('h1').textContent, 'Untitled');
  await view.unmount();
});

await it('Dialog returns focus to the named control where nothing held it on opening', async () => {
  const proto = window.HTMLDialogElement.prototype;
  proto.showModal = function showModal() {
    this.setAttribute('open', '');
    this.querySelector('button')?.focus();
  };
  proto.close = function close() {
    this.removeAttribute('open');
    setTimeout(() => this.dispatchEvent(new window.Event('close')), 0);
  };
  const button = React.createRef();
  const page = (open) => h('div', null,
    h('button', { id: 'named', ref: button }, 'Restore'),
    h(Dialog, { open, onClose() {}, title: 'Restore page', closeLabel: 'Close', returnFocusRef: button }, 'Text'));
  const view = await mount(page(false));
  document.activeElement?.blur();
  await view.rerender(page(true));
  await view.rerender(page(false));
  same(document.activeElement, button.current, 'focus was lost on closing');
  await view.unmount();
  delete proto.showModal;
  delete proto.close;
});

await it('TextArea and DateField keep a hidden label for a screen reader', async () => {
  const view = await mount(h('div', null,
    h(TextArea, { label: 'Description', labelHidden: true }),
    h(DateField, { label: 'Start', labelHidden: true, pickerLabel: 'Choose a date', previousMonthLabel: 'Previous month', nextMonthLabel: 'Next month' })));
  const labels = [...view.container.querySelectorAll('label')];
  assert.equal(labels.length, 2);
  for (const label of labels) {
    assert.ok(label.classList.contains('sr-only'), `the ${label.textContent} label is drawn`);
    assert.ok(document.getElementById(label.htmlFor));
  }
  assert.equal(view.container.querySelector('textarea').hasAttribute('labelhidden'), false);
  await view.unmount();
});

await it('the editor stylesheet sets a check list and a toggle', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../dist/styles/editor.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /\[data-type="taskList"\]/);
  assert.match(css, /\[data-checked="true"\]/);
  assert.match(css, /\[data-type="details"\]/);
  assert.match(css, /aria-expanded="true"/);
  assert.match(css, /li > div \{[^}]*margin-block-start:\s*0/, 'a check box stands a line above its text');
  assert.match(css, /a\[data-page-id\]::after \{\s*content:\s*none/, 'a page link draws an arrow beside its icon');
});

console.log(`check:components — ${cases} cases: the a11y helpers, and the components' names, roles and focus, against jsdom`);
