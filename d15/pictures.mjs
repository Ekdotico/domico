// Pictures and measurements for Domico slice D15. Run: node pictures.mjs [outDir]
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/Users/stapo/Desktop/Work/Ekdotico/ekdotico/package.json');
const { chromium } = require('@playwright/test');

const DOMICO = '/Users/stapo/Desktop/Work/Ekdotico/domico-v4-text-face';
const CH = '/Users/stapo/Desktop/Work/Ekdotico/ui-exploration/.next/dev/static/chunks/';
const fonts = [
  '[next]_internal_font_google_crimson_pro_41f5c98c_module_css_1igg3k2-ikub5._.single.css',
  '[next]_internal_font_google_commissioner_1ec35919_module_css_1igg3k2-ikub5._.single.css',
  '[next]_internal_font_google_fira_code_74932b09_module_css_1igg3k2-ikub5._.single.css',
  '[next]_internal_font_google_gentium_book_plus_fc692972_module_css_1igg3k2-ikub5._.single.css',
].map((f) => `<link rel="stylesheet" href="file://${CH}${encodeURIComponent(f).replace(/%5B/g, '[').replace(/%5D/g, ']')}">`).join('\n');

const out = process.argv[2] ?? '/private/tmp/claude-501/s/953887392551/scratchpad/pics';
mkdirSync(out, { recursive: true });

const f = (v) => `<span data-text-font data-font="${v}">`;
const s = (v) => `<span data-text-size data-size="${v}">`;
const e = '</span>';

const values = `<p id="values">The serif is the text round it. ${f('sans')}A sans run${e} and ${f('mono')}a mono run, 0x1f 10 != 0${e} stand in it, and so do ${s('small')}a small run${e}, ${s('large')}a large run${e} and ${s('larger')}a larger run${e}, each beside the text it is set in, which wraps over more than one line so that the leading shows.</p>`;

const cases = `
<h2 id="h2">A heading with ${s('larger')}a larger run${e}, ${s('small')}a small one${e} and ${f('mono')}a mono one${e}</h2>
<h3 id="h3">A third-level heading with ${f('sans')}sans${e} and ${s('large')}large${e}</h3>
<figure class="ekd-table"><div class="ekd-table-wrap"><table><thead><tr><th><p>Head ${s('large')}large${e}</p></th><th><p>Head ${f('mono')}mono${e}</p></th></tr></thead>
<tbody><tr><td><p>Cell ${s('larger')}larger${e} and ${s('small')}small${e}</p></td><td><p>Cell ${f('sans')}sans${e} and ${f('mono')}mono${e}</p></td></tr></tbody></table></div>
<figcaption class="ekd-table-caption">Caption with ${s('larger')}a larger run${e}, ${f('sans')}sans${e} and ${f('mono')}mono${e}</figcaption></figure>
<p id="foot">A claim${s('larger')} in a larger run${e}<sup><a class="ekd-footnote-ref" href="#fn-1" id="fnref-1">1</a></sup> and ${f('sans')}a sans one${e}<sup><a class="ekd-footnote-ref" href="#fn-2" id="fnref-2">2</a></sup>.</p>
<p id="link">A link, <a href="#">${s('large')}large${e} and ${f('sans')}sans${e} and ${f('mono')}mono${e}</a>, and one wholly in a run: ${s('larger')}<a href="#">a larger link</a>${e}.</p>
<p id="code">Inline code <code id="code-plain">const a = 0</code>, mono over code ${f('mono')}<code id="code-in-mono">const a = 0</code>${e}, code over mono <code id="mono-in-code">${f('mono')}const a = 0${e}</code>, mono alone ${f('mono')}<span id="mono-alone">const a = 0</span>${e}, and sans over code ${f('sans')}<code id="code-in-sans">const a = 0</code>${e}.</p>
<p id="tone">A highlight <mark data-tone="green"><span data-text-tone data-tone="red">${s('larger')}toned on a wash${e}</span></mark> and <mark>${f('mono')}${s('large')}mono and large on yellow${e}${e}</mark>, and <span data-text-tone data-tone="blue">${f('sans')}a blue sans run${e}</span>.</p>
<p id="single" data-spacing="single">Single spacing, one line of 1.2 with ${s('larger')}a larger run${e} and ${s('larger')}another larger run${e} that wrap over a few lines of the paragraph so that the lines close up.</p>
<p id="double" data-spacing="double">Double spacing, 2.4 with ${s('larger')}a larger run${e} and ${s('small')}a small run${e}, which wraps too.</p>
<p id="nested">Nested: ${s('larger')}larger ${s('small')}then small inside it${e}${e}, and ${f('mono')}mono ${s('large')}then large inside${e}${e}.</p>
<p id="empty-lang" lang="el">Ελληνικό κείμενο με ${f('sans')}sans${e}, ${f('mono')}mono${e} και ${s('larger')}μεγαλύτερο${e}.</p>
<section class="ekd-footnotes"><ol><li class="ekd-footnote" id="fn-1">A note with ${s('larger')}a larger run${e}.</li><li class="ekd-footnote" id="fn-2">A note with ${f('mono')}mono${e} and ${s('small')}small${e}.</li></ol></section>`;

const page = (theme, mode, body, { sheet = true } = {}) => `<!doctype html><html lang="en" data-theme="${theme}" data-mode="${mode}"><head><meta charset="utf-8">
${fonts}
<link rel="stylesheet" href="file://${DOMICO}/tokens/generated/tokens.css">
<link rel="stylesheet" href="file://${DOMICO}/dist/styles/base.css">
<style>:root{--font-crimson-pro:'Crimson Pro';--font-commissioner:'Commissioner';--font-fira-code:'Fira Code'}body{margin:0;padding:16px;background:var(--bg-page,var(--bg-surface))} .ekd-sheet{max-inline-size:100%}</style>
</head><body>${sheet ? `<div class="ekd-sheet" id="sheet">` : ''}<div class="ekd-editor" id="ed">${body}</div>${sheet ? '</div>' : ''}</body></html>`;

const browser = await chromium.launch();
const log = {};
const themes = ['parchment', 'library', 'sepia', 'mono'];
const modes = ['light', 'dark'];

async function shot(name, html, { width = 1000, media, forced } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2, forcedColors: forced ?? 'none' });
  const p = await ctx.newPage();
  const file = `${out}/${name}.html`;
  writeFileSync(file, html);
  await p.goto(`file://${file}`);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(400);
  if (media) await p.emulateMedia({ media });
  await p.locator('#sheet').screenshot({ path: `${out}/${name}.png` });
  return { p, ctx };
}

// 1. The five values, every theme, light and dark.
for (const t of themes) for (const m of modes) {
  const { ctx } = await shot(`values-${t}-${m}`, page(t, m, values), { width: 900 });
  await ctx.close();
}

// 2. The cases, parchment light and dark, then the rest of the themes.
for (const t of themes) for (const m of modes) {
  const { p, ctx } = await shot(`cases-${t}-${m}`, page(t, m, values + cases), { width: 900 });
  if (t === 'parchment' && m === 'light') {
    log.computed = await p.evaluate(() => {
      const ids = ['values', 'h2', 'h3', 'foot', 'link', 'code', 'tone', 'single', 'double', 'nested', 'code-plain', 'code-in-mono', 'mono-in-code', 'mono-alone', 'code-in-sans'];
      const out = {};
      const spans = [...document.querySelectorAll('[data-text-font], [data-text-size]')];
      out.spans = spans.map((el) => {
        const cs = getComputedStyle(el);
        const parent = getComputedStyle(el.parentElement);
        return { inside: el.parentElement.tagName.toLowerCase() + (el.parentElement.id ? '#' + el.parentElement.id : ''), attr: el.dataset.font ?? el.dataset.size, text: el.textContent.slice(0, 18), family: cs.fontFamily.split(',')[0], px: cs.fontSize, parentPx: parent.fontSize, lh: cs.lineHeight, ratio: +(parseFloat(cs.fontSize) / parseFloat(parent.fontSize)).toFixed(3) };
      });
      out.code = ['code-plain', 'code-in-mono', 'mono-in-code', 'mono-alone', 'code-in-sans'].map((id) => {
        const el = document.getElementById(id);
        const cs = getComputedStyle(el);
        return { id, family: cs.fontFamily.split(',')[0], px: cs.fontSize, features: cs.fontFeatureSettings, hyphens: cs.hyphens };
      });
      return out;
    });
  }
  await ctx.close();
}

// 3. Line collisions: baselines of consecutive lines against the size of the largest run on them. 320px and the writing size.
async function pitch(width, id, theme = 'parchment', mode = 'light') {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const p = await ctx.newPage();
  const file = `${out}/pitch-${width}.html`;
  const body = `<p id="lines">Lead ${s('larger')}larger words that wrap over lines${e} and ${s('larger')}more larger words${e} and ${s('large')}large${e} plain text that carries on for a bit and a ${s('larger')}last larger run here${e} to close.</p>
  <p id="lines-single" data-spacing="single">Lead ${s('larger')}larger words that wrap over lines${e} and ${s('larger')}more larger words${e} plain text that carries on for a bit and a ${s('larger')}last larger run here${e} to close.</p>
  <p id="lines-plain">Lead plain words that wrap over lines and more words and plain text that carries on for a bit and a last run here to close.</p>`;
  writeFileSync(file, page(theme, mode, body, { sheet: false }));
  await p.goto(`file://${file}`);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  const result = await p.evaluate(() => {
    const res = {};
    for (const id of ['lines', 'lines-single', 'lines-plain']) {
      const par = document.getElementById(id);
      // Baselines per line: put a zero-size inline-block at each text-node line fragment start is heavy, so use rects
      // of every character: group by rounded line bottom of the inline box (line-box) via Range per character.
      const rows = new Map();
      const walker = document.createTreeWalker(par, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const fs = parseFloat(getComputedStyle(n.parentElement).fontSize);
        for (let i = 0; i < n.length; i++) {
          if (!n.data[i].trim()) continue;
          const r = document.createRange();
          r.setStart(n, i); r.setEnd(n, i + 1);
          const b = r.getBoundingClientRect();
          // The content-area box of a glyph is ascent+descent; the baseline is near bottom - descent. Use the box
          // centre as the line key, then take min top and max bottom of the boxes per line.
          const key = Math.round((b.top + b.bottom) / 2 / 6);
          const row = rows.get(key) ?? { top: Infinity, bottom: -Infinity, fs: 0, mids: [] };
          row.top = Math.min(row.top, b.top); row.bottom = Math.max(row.bottom, b.bottom); row.fs = Math.max(row.fs, fs);
          row.mids.push((b.top + b.bottom) / 2);
          rows.set(key, row);
        }
      }
      const list = [...rows.values()].sort((a, b) => a.top - b.top);
      const lh = getComputedStyle(par).lineHeight;
      res[id] = { lineHeight: lh, lines: list.map((r) => ({ top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), maxFs: r.fs })), height: +par.getBoundingClientRect().height.toFixed(1) };
      res[id].gaps = list.slice(1).map((r, i) => +(r.top - list[i].bottom).toFixed(1));
    }
    return res;
  });
  await p.locator('#ed').screenshot({ path: `${out}/pitch-${width}-${theme}-${mode}.png` });
  await ctx.close();
  return result;
}
log.pitch = { 320: await pitch(320, 'lines'), 900: await pitch(900, 'lines'), '320-dark': await pitch(320, 'lines', 'parchment', 'dark') };

// 4. Print and forced colours, and an editable root.
{
  const { ctx } = await shot('cases-print', page('parchment', 'light', values + cases), { width: 900, media: 'print' });
  await ctx.close();
  const f2 = await shot('cases-forced', page('parchment', 'light', values + cases), { width: 900, forced: 'active' });
  await f2.ctx.close();
  const ed = await shot('cases-editable', page('parchment', 'light', (values + cases).replace(/<p /g, '<p ')).replace('class="ekd-editor" id="ed"', 'class="ekd-editor ProseMirror" contenteditable="true" id="ed"'), { width: 900 }).catch(() => null);
}
// The editable one is made through a second path so the replace above is visible.
{
  const html = page('parchment', 'light', values + cases).replace('class="ekd-editor" id="ed"', 'class="ekd-editor ProseMirror" contenteditable="true" id="ed"');
  const { ctx, p } = await shot('cases-editable-root', html, { width: 900 });
  log.editableRoot = await p.evaluate(() => getComputedStyle(document.querySelector('[data-font="mono"]')).fontFamily.split(',')[0]);
  await ctx.close();
}

// 5. 320px picture of the cases.
{
  const { ctx } = await shot('cases-320', page('parchment', 'light', values + cases, { sheet: true }), { width: 320 });
  await ctx.close();
}

writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 2));
await browser.close();
console.log('done');
