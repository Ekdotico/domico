// Pictures and measurements for Domico slice D16. Run: node pictures.mjs [outDir]
// The page is the package's own components, rendered on the server and styled by the built sheets, loaded from file://.
import { writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/Users/stapo/Desktop/Work/Ekdotico/ekdotico/package.json');
const { chromium } = require('@playwright/test');

const DOMICO = '/Users/stapo/Desktop/Work/Ekdotico/domico-v4-gaps-d16';
const React = (await import(`${DOMICO}/node_modules/react/index.js`)).default;
const server = (await import(`${DOMICO}/node_modules/react-dom/server.node.js`)).default;
const c = await import(`${DOMICO}/dist/src/components/index.js`);
const i = await import(`${DOMICO}/dist/src/components/icons.js`);
const h = React.createElement;

const CH = '/Users/stapo/Desktop/Work/Ekdotico/ui-exploration/.next/dev/static/chunks/';
const fonts = readdirSync(CH)
  .filter((f) => /font_google/.test(f) && f.endsWith('.css'))
  .map((f) => `<link rel="stylesheet" href="file://${CH}${encodeURIComponent(f).replace(/%5B/g, '[').replace(/%5D/g, ']')}">`)
  .join('\n');

const out = process.argv[2] ?? '/private/tmp/claude-501/s/045545444250/scratchpad/pictures/out';
mkdirSync(out, { recursive: true });

const noop = () => {};
const options = [{ value: 'el', label: 'Greek' }, { value: 'en', label: 'English' }];
const t = (props, ...children) => h(c.ToggleButton, props, ...children);
const row = (label, ...children) =>
  h('div', { className: 'row' }, h('div', { className: 'cap' }, label), h(c.Toolbar, { label }, ...children));

const mixed = h('div', null,
  h('p', { className: 'note' }, 'First-line indent over paragraphs that differ: off, on, mixed, and mixed but unavailable.'),
  row('Indent: off, on, mixed, mixed unavailable',
    t({ label: 'Off', pressed: false }, h(i.IndentIncreaseIcon)),
    t({ label: 'On', pressed: true }, h(i.IndentIncreaseIcon)),
    t({ label: 'Mixed', pressed: 'mixed' }, h(i.IndentIncreaseIcon)),
    t({ label: 'Mixed unavailable', pressed: 'mixed', 'aria-disabled': 'true' }, h(i.IndentIncreaseIcon)),
    t({ label: 'Bold', pressed: true }, h(i.BoldIcon)),
    t({ label: 'Italic', pressed: false }, h(i.ItalicIcon))));

const readonly = h('div', { style: { display: 'grid', gap: 16, inlineSize: 300 } },
  h(c.Listbox, { label: 'Spelling', value: 'en', options, onChange: noop }),
  h(c.TextField, { id: 'tf', label: 'Title', defaultValue: 'A text field' }),
  h(c.TextField, { id: 'ro', label: 'Address (TextField readOnly)', defaultValue: 'ada@example.com', readOnly: true }),
  h(c.ReadOnlyField, { label: 'Document language' }, 'Greek'),
  h(c.ReadOnlyField, { label: 'With a hint', hint: 'Set where the document was made.' }, 'A longer value that wraps over more than one line in a narrow panel'),
  h(c.Listbox, { label: 'Document language', value: 'el', options, onChange: noop }));

const opens = h('div', null,
  row('Opens a panel: shut, open, unavailable, pressed and open, plain pressed',
    t({ label: 'Shut', pressed: null, chevron: true, 'aria-haspopup': 'dialog', 'aria-expanded': false }, h('span', { className: 'face' }, h(i.LetterAIcon, { size: 18 }))),
    t({ label: 'Open', pressed: null, chevron: true, 'aria-haspopup': 'dialog', 'aria-expanded': true }, h('span', { className: 'face' }, h(i.LetterAIcon, { size: 18 }))),
    t({ label: 'Open unavailable', pressed: null, chevron: true, 'aria-expanded': true, 'aria-disabled': 'true' }, h('span', { className: 'face' }, h(i.LetterAIcon, { size: 18 }))),
    t({ label: 'Pressed and open', pressed: true, chevron: true, 'aria-expanded': true }, h('span', { className: 'face' }, h(i.LetterAIcon, { size: 18 }))),
    t({ label: 'Plain pressed', pressed: true }, h(i.BoldIcon)),
    t({ label: 'Plain', pressed: false }, h(i.ItalicIcon))),
  row('As before: no chevron prop, aria-expanded false and true on a toggle that was already like this',
    t({ label: 'Find options', pressed: null, 'aria-expanded': false }, h(i.SlidersHorizontalIcon)),
    t({ label: 'Find options open', pressed: null, 'aria-expanded': true }, h(i.SlidersHorizontalIcon))));

const more = h('div', null,
  row('More: the dots on a toggle, a button and at three sizes',
    t({ label: 'More', pressed: null, 'aria-haspopup': 'menu', 'aria-expanded': false }, h(i.EllipsisIcon)),
    t({ label: 'More, open', pressed: null, 'aria-haspopup': 'menu', 'aria-expanded': true }, h(i.EllipsisIcon)),
    h(c.Button, { variant: 'quiet', size: 'small', icon: i.EllipsisIcon, label: 'More' }),
    h('span', { className: 'dots' }, h(i.EllipsisIcon, { size: 16 }), h(i.EllipsisIcon, { size: 20 }), h(i.EllipsisIcon, { size: 24 }))));

const render = (el) => server.renderToStaticMarkup(el);
const page = (theme, mode, body) => `<!doctype html><html lang="en" data-theme="${theme}" data-mode="${mode}"><head><meta charset="utf-8">
${fonts}
<link rel="stylesheet" href="file://${DOMICO}/tokens/generated/tokens.css">
<link rel="stylesheet" href="file://${DOMICO}/dist/styles/base.css">
<style>:root{--font-crimson-pro:'Crimson Pro';--font-commissioner:'Commissioner';--font-fira-code:'Fira Code'}
body{margin:0;padding:20px;background:var(--bg-surface);color:var(--fg-1);font-family:var(--font-sans)}
.row{margin-block:14px}.cap{font:13px var(--font-sans);color:var(--fg-2);margin-bottom:6px}.note{font:14px var(--font-sans);color:var(--fg-2);margin:0 0 8px}
.face{display:grid;place-items:center;min-inline-size:18px;block-size:18px}.dots{display:inline-flex;gap:10px;margin-inline-start:12px}
#sheet{inline-size:max-content;max-inline-size:720px}</style></head><body><div id="sheet">${body}</div></body></html>`;

const browser = await chromium.launch();
const log = {};
async function shot(name, body, { theme = 'parchment', mode = 'light', forced = 'none', width = 800 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 700 }, deviceScaleFactor: 2, forcedColors: forced });
  const p = await ctx.newPage();
  const file = `${out}/${name}.html`;
  writeFileSync(file, page(theme, mode, render(body)));
  await p.goto(`file://${file}`);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  await p.locator('#sheet').screenshot({ path: `${out}/${name}.png` });
  return { p, ctx };
}

const pieces = { mixed, readonly, opens, more };
for (const [name, body] of Object.entries(pieces)) {
  for (const mode of ['light', 'dark']) {
    const { p, ctx } = await shot(`${name}-${mode}`, body, { mode });
    if (mode === 'light') {
      log[name] = await p.evaluate(() => [...document.querySelectorAll('button.ekd-toggle, .ekd-field')].map((el) => {
        const box = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        const a = getComputedStyle(el, '::after');
        return {
          name: el.getAttribute('aria-label') ?? el.querySelector('.ekd-field-label')?.textContent,
          role: el.getAttribute('role'),
          pressed: el.getAttribute('aria-pressed'),
          expanded: el.getAttribute('aria-expanded'),
          width: Math.round(box.width * 10) / 10,
          height: Math.round(box.height * 10) / 10,
          background: s.backgroundColor,
          afterWidth: a.content === 'none' ? null : a.width,
          afterBackground: a.content === 'none' ? null : a.backgroundColor,
        };
      }));
    }
    await ctx.close();
  }
}
// Forced colours, and a narrow window, for the toggles and the field.
for (const name of ['mixed', 'opens', 'readonly']) {
  const { ctx } = await shot(`${name}-forced-colours`, pieces[name], { forced: 'active' });
  await ctx.close();
}
const { ctx: narrow } = await shot('readonly-320', readonly, { width: 320 });
await narrow.close();
// A mixed toggle against the pressed one in greyscale: the dash and the bar are shapes.
{
  const ctx = await browser.newContext({ viewport: { width: 800, height: 400 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  writeFileSync(`${out}/mixed-grey.html`, page('parchment', 'light', render(mixed)).replace('</style>', '#sheet{filter:grayscale(1)}</style>'));
  await p.goto(`file://${out}/mixed-grey.html`);
  await p.evaluate(() => document.fonts.ready);
  await p.locator('#sheet').screenshot({ path: `${out}/mixed-greyscale.png` });
  await ctx.close();
}
writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 2));
await browser.close();
console.log('done', out);
