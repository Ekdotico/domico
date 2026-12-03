#!/usr/bin/env node
/**
 * Assert every vendored icon still matches its source.
 *
 * Vendoring buys a small bundle and one fewer dependency, and the price is
 * that conformance becomes a convention rather than something the package
 * manager enforces. `icons.tsx` states the rule — "Do not adjust coordinates
 * to taste" — but a comment cannot fail a build.
 *
 * This is what makes the rule enforceable. It found the case it was written
 * for on its first run: `ModeSwitcher` carried its own hand-drawn sun, monitor
 * and moon, at different radii and rectangles from the ones sitting in
 * `icons.tsx`, so the same three concepts shipped as two different sets.
 *
 * `scripts/icon-sources.json` names each icon's source. A Tabler icon is
 * compared with `@tabler/icons`; an icon drawn for this set has no upstream to
 * compare with, so it must name what it was drawn from, and the list and the
 * module must agree, so no icon is added without its source. Every icon, drawn
 * or vendored, must be shape elements and nothing else inside `<Icon {...props}>`.
 *
 * Comparison is on geometry only. Stroke, size and viewBox live on the shared
 * `Icon` wrapper by design — the house weight is 1.5 against Tabler's 2 — so
 * presentation attributes are deliberately not compared.
 */

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ICONS = join(ROOT, 'src/components/icons.tsx');
const TABLER = join(ROOT, 'node_modules/@tabler/icons/icons/outline');
const SOURCES = JSON.parse(readFileSync(join(ROOT, 'scripts/icon-sources.json'), 'utf8'));

if (!existsSync(TABLER)) {
  console.error(
    '@tabler/icons is not installed, so vendored icons cannot be verified.\n' +
      'Run `pnpm install`. It is a devDependency and is never published.',
  );
  process.exit(2);
}

/**
 * Reduce markup to a comparable shape: an ordered list of shapes, each with
 * its geometry attributes sorted. Attribute order and formatting differ
 * between the JSX and the SVG source without any difference in what is drawn.
 */
const PRESENTATION = new Set([
  'stroke', 'fill', 'stroke-width', 'strokewidth', 'stroke-linecap', 'strokelinecap',
  'stroke-linejoin', 'strokelinejoin', 'class', 'classname', 'xmlns', 'width',
  'height', 'viewbox', 'aria-hidden', 'role',
]);

/** Tabler opens every file with an invisible path that spans the grid. */
const BOUNDS = 'path(d=M0 0h24v24H0z)';

function shapes(markup) {
  const out = [];
  const tag = /<(circle|path|rect|line|polyline|polygon|ellipse)\b([^>]*?)\/?>/g;
  let m;
  while ((m = tag.exec(markup)) !== null) {
    const attrs = {};
    const attr = /([\w-]+)\s*=\s*"([^"]*)"/g;
    let a;
    while ((a = attr.exec(m[2])) !== null) {
      const key = a[1].toLowerCase();
      if (PRESENTATION.has(key)) continue;
      // Collapse whitespace inside path data so formatting is not a difference.
      attrs[key] = a[2].replace(/\s+/g, ' ').trim();
    }
    out.push(
      `${m[1]}(${Object.keys(attrs).sort().map((k) => `${k}=${attrs[k]}`).join(',')})`,
    );
  }
  return out.filter((s) => s !== BOUNDS);
}

/**
 * What an icon component may contain. Geometry is compared with Tabler only for
 * a vendored icon, and a drawn one is compared with nothing, so the structure is
 * the one thing held for all of them: `<Icon {...props}>` around shape elements,
 * each carrying geometry attributes and nothing else. A `<g transform>` that
 * mirrors a glyph, a `strokeWidth` that thickens one, an `<svg>` of its own or a
 * `<text>` would otherwise pass, because the comparison above reads only `d`.
 * `fill="currentColor"` is the one presentation attribute, and only on the icon
 * that draws a filled shape.
 */
const SHAPES = new Set(['path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse']);
const GEOMETRY = new Set(['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2', 'points']);
const FILLED = new Set(['QuoteIcon']);
const WRAPPED = /^export function \w+Icon\(props: IconProps\) \{\s*return \(\s*<Icon \{\.\.\.props\}>([\s\S]*)<\/Icon>\s*\);\s*\}$/;

function structureProblem(name, text) {
  const wrapped = WRAPPED.exec(text);
  if (!wrapped) return 'is not `export function NameIcon(props: IconProps)` returning `<Icon {...props}>…</Icon>`. The wrapper sets the stroke, size and accessible name, so an icon draws nothing outside it.';
  const inner = wrapped[1];
  const tag = /<(\/?)([\w-]+)([^>]*?)(\/?)>/g;
  let m;
  while ((m = tag.exec(inner)) !== null) {
    const [, closing, element, attrs, selfClosing] = m;
    if (!SHAPES.has(element) || closing || !selfClosing) {
      return `contains <${closing}${element}>. Only self-closing ${[...SHAPES].join(', ')} elements may sit inside \`Icon\`.`;
    }
    const refused = [];
    const left = attrs.replace(/([\w-]+)="([^"]*)"/g, (whole, key, value) => {
      if (GEOMETRY.has(key)) return '';
      if (key === 'fill' && value === 'currentColor' && FILLED.has(name)) return '';
      refused.push(whole);
      return '';
    });
    if (refused.length > 0) return `has an attribute that is not geometry on <${element}>: ${refused.join(' ')}`;
    if (left.trim() !== '') return `has an attribute on <${element}> that is not written as name="value": ${left.trim()}`;
  }
  if (inner.replace(tag, '').trim() !== '') return 'has text or an expression between its shapes.';
  return null;
}

const source = readFileSync(ICONS, 'utf8');
const failures = [];
const seen = new Set();
let compared = 0;
let drawn = 0;

// Each `export function NameIcon(...) { ... }` up to the next export.
const component = /export function (\w+Icon)\s*\([\s\S]*?\n}/g;
let match;
while ((match = component.exec(source)) !== null) {
  const name = match[1];
  const entry = SOURCES[name];
  seen.add(name);
  const ours = shapes(match[0]);

  const structure = structureProblem(name, match[0]);
  if (structure) {
    failures.push(`${name} ${structure}`);
    continue;
  }
  if (!entry) {
    failures.push(`${name}: no entry in scripts/icon-sources.json. Name its Tabler icon, or what it was drawn from.`);
    continue;
  }
  if (ours.length === 0) {
    failures.push(`${name}: no geometry found. The parser expected circle/path/rect/line/polyline/polygon/ellipse.`);
    continue;
  }
  if (entry.drawn) {
    drawn++;
    continue;
  }

  const file = join(TABLER, `${entry.tabler}.svg`);
  if (!existsSync(file)) {
    failures.push(`${name}: no Tabler outline icon named "${entry.tabler}". Correct icon-sources.json or vendor the right glyph.`);
    continue;
  }
  const theirs = shapes(readFileSync(file, 'utf8'));
  compared++;
  if (JSON.stringify(ours) !== JSON.stringify(theirs)) {
    failures.push(
      `${name} has drifted from @tabler/icons/icons/outline/${entry.tabler}.svg\n` +
        `      vendored: ${ours.join(' ')}\n` +
        `      upstream: ${theirs.join(' ')}`,
    );
  }
}

const orphans = Object.keys(SOURCES).filter((n) => !seen.has(n));
if (orphans.length > 0) {
  failures.push(`icon-sources.json names icons that icons.tsx does not export: ${orphans.join(', ')}.`);
}

// A stray inline SVG outside icons.tsx is how the drift got in last time: the
// geometry has to live in one module or the set stops being a set.
const strays = [];
for (const rel of [
  'src/theme/ModeSwitcher.tsx',
  'src/theme/ThemeSwitcher.tsx',
  'src/theme/AppearanceMenu.tsx',
]) {
  const path = join(ROOT, rel);
  if (!existsSync(path)) continue;
  const text = readFileSync(path, 'utf8');
  if (/<(circle|rect|polyline|polygon|ellipse)\b/.test(text) || /<path\b/.test(text)) {
    strays.push(rel);
  }
}

if (strays.length > 0) {
  failures.push(
    `inline SVG geometry outside icons.tsx: ${strays.join(', ')}.\n` +
      '      Import from src/components/icons.tsx instead — an icon defined twice drifts.',
  );
}

// The logo mark is one filled path, the epsilon, held in Logo.tsx and repeated
// in every SVG under assets/logo. A file that carried an older or hand-adjusted
// path would ship a different mark under the same name, which is the drift this
// script exists to prevent, so each file's glyph is compared with the
// component's. (The PNGs are rendered from these SVGs, so they follow.)
const logo = readFileSync(join(ROOT, 'src/components/Logo.tsx'), 'utf8');
const epsilon = logo.match(/^ {2}'(M[^']+Z)';$/m)?.[1];
const logoFiles = [
  'assets/logo/logo-mark.svg',
  'assets/logo/logo-mark-branded.svg',
  ...readdirSync(join(ROOT, 'assets/logo/SVG'), { recursive: true })
    .filter((f) => String(f).endsWith('.svg'))
    .map((f) => `assets/logo/SVG/${f}`),
];

if (!epsilon) {
  failures.push(
    'Logo.tsx: expected one EPSILON path. If the mark was restructured, update this check with it.',
  );
} else {
  const drifted = logoFiles.filter(
    (f) => !readFileSync(join(ROOT, f), 'utf8').includes(`d="${epsilon}"`),
  );
  if (drifted.length > 0) {
    failures.push(
      `logo files whose glyph is not Logo.tsx's EPSILON: ${drifted.join(', ')}.\n` +
        '      Every file of the mark has to carry the same mark.',
    );
  }
}

if (failures.length > 0) {
  console.error('check:icons — vendored icons do not match their sources:\n');
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(
  `check:icons — ${compared} vendored icons match @tabler/icons verbatim, ` +
    `${drawn} drawn for the set name their source, ` +
    'and every file of the logo mark carries the same epsilon',
);
