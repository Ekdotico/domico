#!/usr/bin/env node
/**
 * WCAG contrast, across every palette.
 *
 * The colour system's accessibility was asserted in prose and checked by hand,
 * which is how `--accent-ink` on Parchment dark shipped at 3.22:1 — white ink
 * on a light lavender accent, below the 4.5:1 a button label needs. Three of
 * the four dark palettes already used dark ink there; the fourth was simply
 * missed, and nothing could notice.
 *
 * Each pair below is a foreground token and the surface it is actually drawn
 * on. Resolution follows the same cascade as the stylesheet, so what is
 * measured is what a reader sees rather than what a single source file
 * declares.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { oklchToHex, contrast } from '../tokens/lib/color.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const THEMES = ['parchment', 'library', 'sepia', 'mono'];
const MODES = ['light', 'dark'];

/** Foreground token, the surface it sits on, and the threshold it must meet. */
const PAIRS = [
  ['fg-1', 'bg-canvas', 4.5],
  ['fg-2', 'bg-canvas', 4.5],
  ['fg-3', 'bg-canvas', 4.5],
  ['fg-4', 'bg-canvas', 4.5],
  ['fg-1', 'bg-surface', 4.5],
  ['fg-3', 'bg-surface', 4.5],
  // Surfaces the consumers actually draw text on, found by the September 2026
  // accessibility review and previously unlisted: a typed value in an inset
  // field, the in-flight submit button, an error message inside a card, and a
  // hovered primary action. All four pass today; listed so they stay checked.
  ['fg-1', 'bg-inset', 4.5],
  // --fg-3 as text on --bg-surface-2: the table header row, the table caption,
  // and the non-critical and unpublished badges, all in the shared components.
  // Unlisted, sepia light shipped it at 4.32:1. Its --fg-3 now sits at the
  // lightness that first clears 4.6:1 there, a hue- and chroma-preserving move
  // of 1.6 points, and the other seven palettes already cleared 4.7:1.
  //
  // Also the mark of a checked checkbox or radio that is disabled, since
  // 0.25.0. A graphical object, which owes 3:1, held here at the stricter
  // figure the pair already carried.
  ['fg-3', 'bg-surface-2', 4.5],
  ['fg-1', 'accent-soft', 4.5],
  ['danger', 'bg-surface', 4.5],
  ['accent-ink', 'accent-hover', 4.5],
  // The filled danger control: its label on the fill, and on the fill it takes
  // on hover and while pressed (18% toward black in a light mode, toward white
  // in a dark one). The hover is also a boundary against the surface it sits
  // on, at 3:1, on all three grounds a control is drawn on.
  ['danger-ink', 'danger', 4.5],
  ['danger-ink', 'danger-hover', 4.5],
  ['danger-hover', 'bg-surface', 3],
  ['danger-hover', 'bg-canvas', 3],
  ['danger-hover', 'bg-raised', 3],
  // The double rule. A graphical object on the sheet, the canvas, a dialog and
  // the header row of a table, so 3:1 on each of the four grounds it is drawn
  // on.
  ['double', 'bg-surface', 3],
  ['double', 'bg-surface-2', 3],
  ['double', 'bg-canvas', 3],
  ['double', 'bg-raised', 3],
  // --rule-control is the boundary of a control — a text field, a quiet
  // button — and WCAG 2.2 SC 1.4.11 asks 3:1 of a visible boundary, against
  // every surface a control sits on. The three hairlines are unlisted on
  // purpose: a divider claims no threshold, and measured they sit at 1.6:1 to
  // 1.9:1, which is why a control drawn with one was invisible as a control.
  ['rule-control', 'bg-canvas', 3],
  ['rule-control', 'bg-surface', 3],
  ['rule-control', 'bg-surface-2', 3],
  ['rule-control', 'bg-inset', 3],
  ['rule-control', 'bg-raised', 3],
  // The form controls, the dialog and the tooltip, added at 0.25.0. A dialog
  // and a tooltip sit on --bg-raised, which no pair here had measured, and
  // three inks the rest of the system uses as text do not hold there: --fg-3
  // is 4.40:1 in sepia dark, --accent 4.42:1 and --danger 4.27:1 in parchment
  // dark. So the controls draw text on it in --fg-1 and --fg-2 alone, and use
  // --accent and --danger there as boundaries and marks, which owe 3:1. The
  // pairs are listed so that choice stays measured rather than remembered.
  ['fg-1', 'bg-raised', 4.5],
  ['fg-2', 'bg-raised', 4.5],
  ['accent', 'bg-raised', 3],
  ['danger', 'bg-raised', 3],
  // The hint under a label, on a card. On the canvas it is already listed.
  ['fg-2', 'bg-surface', 4.5],
  // The field message and the form fault: --fg-1 on the danger wash.
  ['fg-1', 'danger-soft', 4.5],
  // A hovered secondary button and the dialog's close button.
  ['fg-1', 'bg-surface-2', 4.5],
  // The read-only field, added at 0.26.0. It has no ground of its own, so
  // its value and its boundary are drawn on whichever surface the form sits
  // on. The value is --fg-1 and the boundary --rule-control, and each is
  // listed above against --bg-canvas, --bg-surface, --bg-surface-2 and
  // --bg-raised. What that leaves is the boundary of a read-only field that
  // has focus or is invalid, on the two surfaces where --accent and --danger
  // had not been measured as boundaries. Graphical objects, so 3:1.
  ['accent', 'bg-surface', 3],
  ['accent', 'bg-surface-2', 3],
  // The sheet a document is set on is --bg-surface, and a link in its text is
  // --accent: text, so 4.5:1 there, which the boundary pair above does not
  // hold. Added with the sheet. A link inside a highlight takes the ink of the
  // text, and one on the code block's ground is not drawn.
  ['accent', 'bg-surface', 4.5],
  // The inline code of a document, --fg-1 on --bg-elevated, which is
  // --bg-surface-2: held above, as --fg-1 on --bg-surface-2.
  ['danger', 'bg-surface-2', 3],
  // The blocks of a document. A footnote marker is --accent text, and under
  // the pointer it stands on the accent wash: 4.5:1 there (4.57:1 in parchment
  // dark, the least). The text of a warning callout is --fg-1 on its wash, as
  // a tip's is on --ok-soft above. The dagger of the notes is --fg-3 on the
  // sheet, listed above on --bg-surface.
  ['accent', 'accent-soft', 4.5],
  ['fg-1', 'warn-soft', 4.5],
  // A border a writer draws on a cell (`data-borders`) against the wash of a
  // selected cell: 3.11:1 in library light, the least.
  ['rule-control', 'accent-soft', 3],
  // The states of a table and an image. The crop marks of an image are --fg-3
  // on the sheet (--bg-surface) or the desk (--bg-canvas), 1px lines that say
  // which state a block is in beside the accent outline and the ring: listed
  // above at 4.5:1 on both. A row's drag edge is --accent, 2px, over the sheet,
  // a head cell's ground (--bg-surface-2) or a selected cell's wash
  // (--accent-soft): listed above on all three, at 3:1 and better. Nothing new
  // is owed. The faint grid of the current table is decoration, a guide that
  // is 1.5:1 by design (the control rule at 35%): the caret, a selection's
  // frame and the cells' own text and padding tell the cells apart, and it
  // is not drawn at all in a table that is only read.
  // The editor, added at 0.27.0.
  //
  // A writer's highlight is a wash behind body text, and the reader's own
  // selection is another. --accent is not listed on --hl-mark and is not used
  // there: it measures 3.79:1 in parchment dark, so a link inside a highlight
  // takes the ink of the text and keeps its underline.
  ['fg-1', 'hl-mark', 4.5],
  // A highlight inside a quotation, which is set in --fg-2.
  ['fg-2', 'hl-mark', 4.5],
  ['fg-1', 'hl-quote', 4.5],
  // A code block sits on --bg-inset. The six syntax tokens are aliases of inks
  // that were measured on the canvas and never on this ground, where --fg-3
  // already falls to 4.36:1 in sepia light, which is why a comment is --fg-2.
  // Listed by the alias, so the pair is still held on the day one of them is
  // given a value of its own. `resolve` below follows the alias.
  ['syntax-keyword', 'bg-inset', 4.5],
  ['syntax-string', 'bg-inset', 4.5],
  ['syntax-number', 'bg-inset', 4.5],
  ['syntax-title', 'bg-inset', 4.5],
  ['syntax-attr', 'bg-inset', 4.5],
  ['syntax-comment', 'bg-inset', 4.5],
  // The chevron of a select, and the language name in a code block's header.
  ['fg-2', 'bg-inset', 4.5],
  // An added line in a diff, beside the removed line's --fg-1 on --danger-soft.
  ['fg-1', 'ok-soft', 4.5],
  // The icon and the title of a callout, each on its own wash. The titles have
  // been drawn this way since the callout shipped and were never listed. All
  // five hold as text, so they are held at the text threshold.
  ['info', 'info-soft', 4.5],
  ['ok', 'ok-soft', 4.5],
  ['warn', 'warn-soft', 4.5],
  ['danger', 'danger-soft', 4.5],
  ['burgundy', 'burgundy-soft', 4.5],
  // The line numbers of a numbered text area: on its own ground while it is
  // edited, and on whatever the form stands on once it is read-only. Not on
  // --bg-raised: burgundy is 4.27:1 there in parchment dark, so in a dialog or a
  // popover the numbers are --fg-2, which is held above.
  ['burgundy', 'bg-elevated', 4.5],
  ['burgundy', 'bg-inset', 4.5],
  ['burgundy', 'bg-surface', 4.5],
  ['burgundy', 'bg-surface-2', 4.5],
  ['burgundy', 'bg-canvas', 4.5],
  // The mark of the synced state, where the indicator sits on a card or is
  // hovered as a button. A graphical object beside its words, so 3:1.
  ['ok', 'bg-surface', 3],
  ['ok', 'bg-surface-2', 3],
  // The option list, added at 0.28.0. It never has focus, so its active
  // option is the only mark of where the keyboard is, and it is drawn as the
  // pressed toggle is: the accent wash inside a boundary in --accent, on
  // --bg-raised. Four of its pairs were already held above: the label, --fg-1
  // on --accent-soft and on --bg-raised; the detail at rest, --fg-2 on
  // --bg-raised; and the boundary against the surface outside it, --accent on
  // --bg-raised at 3:1. These are the two that were not: the detail on the
  // active row, as text, and the boundary against the wash inside it, as the
  // mark of a state (SC 1.4.11). The wash against the surface is not listed
  // and claims nothing: it measures 1.00:1 to 1.33:1, which is why the
  // boundary is there.
  ['fg-2', 'accent-soft', 4.5],
  ['accent', 'accent-soft', 3],
  // The tooltip and the pressed toggle's bar (the prototype's
  // values, slice D5). Both pairs were already held above under other names,
  // since a contrast ratio is the same either way round; they are listed
  // again under the names the stylesheet draws them by, so that a change to
  // either token is read against the control it moves.
  //
  // The tooltip is the surface's own colour, --bg-surface, as text on an ink
  // ground, --fg-1: text, so 4.5:1, in all eight palettes (12.33:1 in sepia
  // dark, the least).
  ['bg-surface', 'fg-1', 4.5],
  // The key hint (slice D6): a shortcut's letters in --fg-2 and its line in
  // --rule-control, on the surface it stands on. The letters say the shortcut,
  // so 4.5:1; the line is held at 3:1 as well, on the surfaces the chip stands on,
  // though a chip is decoration beside a name and is hidden from a screen reader,
  // so it owes none. The pairs on the canvas, the sheet, the raised surface and the
  // accent wash are listed above. The sunken step, which the chip meets in a
  // table's header row, was the one that was not: --fg-2 on it is listed here,
  // and its line above. Inside a tooltip the chip takes the tooltip's own ink
  // for its letters, which is the pair listed above under the tooltip, 12.33:1
  // at the least, and draws its line at 45% of that ink, as the prototype does:
  // decoration, held to no ratio.
  ['fg-2', 'bg-surface-2', 4.5],
  // The letters an option's label shares with what was typed are semibold in the
  // row's own ink, so they take no pair of their own: --fg-1 on the surface, the
  // wash and the raised surface is listed above.
  // The bar under a pressed toggle is --accent, drawn on the wash that the
  // pressed ground takes and against the surface the toolbar floats on, so
  // 3:1 on the wash and on each of the three grounds a toolbar sits on. It
  // is a mark of a state, SC 1.4.11. The least is 4.42:1, on --bg-raised in
  // parchment dark.
  ['accent', 'accent-soft', 3],
  ['accent', 'bg-raised', 3],
  ['accent', 'bg-surface', 3],
  ['accent', 'bg-surface-2', 3],
  // The modules of a QR code on its plate. Both are theme-invariant, from
  // tokens/source/scan.json, so the eight measurements are one. Held at 7:1
  // and not at the 3:1 of a graphical object: the reader is a camera, in
  // whatever light the person is sitting in.
  ['scan-ink', 'scan-plate', 7],
  ['accent', 'bg-canvas', 4.5],
  ['accent-ink', 'accent', 4.5],
  ['gilt', 'bg-canvas', 4.5],
  // Gilt text on the gilt wash — the preview banner and the LIS field labels.
  // Absent from this list, a consumer forked a darker gilt of its own to pass,
  // and that fork then failed on every dark palette. A surface a consumer
  // actually draws on belongs here.
  ['gilt', 'gilt-soft', 4.5],
  // The label of a margin note. A note in a table cell is on the canvas at
  // rest and, while its row is hovered, on a wash of --bg-surface-2 at 60%;
  // the full step is the worse of the two and is the one measured. A note on
  // a card is on --bg-surface. The note's text is --fg-3, listed above on all
  // three.
  ['gilt', 'bg-surface', 4.5],
  ['gilt', 'bg-surface-2', 4.5],
  ['warn', 'bg-canvas', 4.5],
  ['danger', 'bg-canvas', 4.5],
  ['ok', 'bg-canvas', 4.5],
  ['info', 'bg-canvas', 4.5],
  ['fg-xref', 'bg-canvas', 4.5],
  // Diagram edges, on the surface Mermaid is handed as its `background`. A
  // graphical object rather than text, so WCAG 2.2 SC 1.4.11 applies at 3:1
  // rather than 4.5:1. Listed because --diagram-edge is per-theme: four
  // separate hues, each of which has to stay visible on its own canvas, is
  // exactly the shape of thing that passes on the theme it was picked against
  // and fails on one of the other three.
  ['diagram-edge', 'bg-surface', 3],
  // --fg-4 on --bg-surface-2 at the NON-TEXT threshold, and the threshold is the
  // whole point of the entry. Measured, it is 4.20:1 to 4.36:1 across the four
  // light palettes: short of 4.5:1, and not a violation, because its only use is
  // the appearance control's mode pill where the content is icons and SC 1.4.11
  // applies at 3:1.
  //
  // Listed rather than omitted so the constraint is executable. The pair used to
  // be simply absent, and an absence cannot distinguish "checked and permitted"
  // from "never considered" — so the day someone reaches for --fg-4 as a muted
  // body text colour on that surface, nothing here would have objected. At 3:1
  // this entry keeps the token honest for the use it has, and the catalogue
  // records that it is icon-only. Raising this to 4.5 is the correct change if
  // the token ever carries prose; darkening the light sources by about 3%
  // lightness is what that would take.
  ['fg-4', 'bg-surface-2', 3],
  // The avatar, added at 0.31.0, listed below in AVATAR_PAIRS because it is
  // ten slots and the same two pairs for each. Its other two are listed
  // above: the count of the people who are not drawn is --fg-1 on
  // --bg-surface-2, and the ring that marks the reader is --fg-1 on
  // --bg-surface.
  // --fg-5 is decorative only — hairlines and separators — at 1.41:1 to 2.01:1.
  // No text threshold applies and none is claimed; 1.4.11 does not cover purely
  // decorative graphics either, so this is deliberately not in the list. Stated
  // here because the catalogue says it is decorative, and a reader checking
  // whether that claim is enforced should find the answer rather than silence.
];

/**
 * The avatar's two pairs for each of the ten collaborator slots.
 *
 * The initials are `--collab-N-ink` on `--collab-N`, as text, at 4.5:1. The
 * picture's edge is `--collab-N` against the ring, which is `--bg-surface`,
 * and against the canvas a stack may also sit on, as a graphical object at
 * 3:1 (WCAG 2.2 SC 1.4.11). `check:collaborators` measures the same colours as
 * a caret and a label; these are listed here as well so that this guard, which
 * is the one that names what the shared components draw, holds the avatar's own
 * pairs, and `check:components` reads this list back to confirm that each slot
 * the stylesheet maps is a slot measured.
 */
const AVATAR_SLOTS = 10;
const AVATAR_PAIRS = Array.from({ length: AVATAR_SLOTS }, (_, i) => i + 1).flatMap((n) => [
  [`collab-${n}-ink`, `collab-${n}`, 4.5],
  [`collab-${n}`, 'bg-surface', 3],
  [`collab-${n}`, 'bg-canvas', 3],
]);
PAIRS.push(...AVATAR_PAIRS);

// `--pairs` prints the list and stops, for the guards that need to know what is
// measured and would otherwise copy it.
if (process.argv.includes('--pairs')) {
  console.log(JSON.stringify(PAIRS));
  process.exit(0);
}

const read = (theme, mode) => {
  try {
    return JSON.parse(readFileSync(join(ROOT, `tokens/source/color.${theme}.${mode}.json`), 'utf8'));
  } catch {
    return {};
  }
};

/** The two colours of a machine-readable code, which no palette overrides. */
const scan = JSON.parse(readFileSync(join(ROOT, 'tokens/source/scan.json'), 'utf8'));

/** Parchment light is the complete base; the rest override it, dark last. */
function layer(theme, mode) {
  return {
    ...scan,
    ...read('parchment', 'light'),
    ...read(theme, 'light'),
    ...(mode === 'dark' ? { ...read('parchment', 'dark'), ...read(theme, 'dark') } : {}),
  };
}

const toHex = (value) => (value?.startsWith('oklch') ? oklchToHex(value) : value);

/**
 * A token's value in one palette, following an alias to the token it names.
 *
 * `--syntax-keyword` is `var(--burgundy)`. Read raw, that string is not a
 * colour, its contrast is not a number, and `NaN < 4.5` is false: an alias
 * would pass every pair it was listed in without being measured.
 */
function resolve(tokens, name, seen = new Set()) {
  const value = tokens[name]?.$value;
  const alias = /^var\(--([\w-]+)\)$/.exec(value ?? '');
  if (!alias) return value;
  if (seen.has(name)) throw new Error(`check:contrast — --${name} is an alias of itself`);
  return resolve(tokens, alias[1], seen.add(name));
}

const failures = [];
let checked = 0;

for (const theme of THEMES) {
  for (const mode of MODES) {
    const tokens = layer(theme, mode);
    for (const [fg, bg, threshold] of PAIRS) {
      const fgValue = resolve(tokens, fg);
      const bgValue = resolve(tokens, bg);
      // A token absent from every layer is not a contrast failure; the
      // generated-artefact check is what covers missing tokens.
      if (!fgValue || !bgValue) continue;

      const ratio = contrast(toHex(fgValue), toHex(bgValue));
      checked++;
      // Not `ratio < threshold` alone: a value that is not a colour measures
      // NaN, and NaN is below nothing.
      if (!(ratio >= threshold)) {
        failures.push(
          `${theme}/${mode}: --${fg} on --${bg} is ${ratio.toFixed(2)}:1, below ${threshold}:1 ` +
            `(${toHex(fgValue)} on ${toHex(bgValue)})`,
        );
      }
    }
  }
}

if (failures.length > 0) {
  console.error('check:contrast — pairs below their WCAG threshold:\n');
  for (const f of failures) console.error(`  - ${f}`);
  console.error(
    '\nRaise the foreground, or darken the surface. Do not lower the threshold:\n' +
      'the reading measure and the colour system are both inclusive-design\n' +
      'constraints rather than preferences.',
  );
  process.exit(1);
}

console.log(`check:contrast — ${checked} foreground/surface pairs meet WCAG AA across 8 palettes`);
