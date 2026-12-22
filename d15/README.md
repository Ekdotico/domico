# D15 pictures: a run's font and size

Made with Chromium (Playwright) from `feat/v4-text-face-size`, using the built `dist/styles/base.css` and the
prototype's own Crimson Pro, Commissioner, Fira Code and Gentium Book Plus files. `pictures.mjs` makes them, and
`log.json` holds the computed faces, sizes and leading of every run in `cases-parchment-light`.

- `values-<theme>-<light|dark>.png`: one paragraph with the five values, in each of the four themes.
- `cases-<theme>-<light|dark>.png`: the five values in a heading, a table head and cell, a caption, a footnote marker
  and note, a link, inline code (both nestings), a highlight and a tone, single and double spacing, nested runs, Greek.
- `cases-print.png`, `cases-forced.png` (forced colours), `cases-editable-root.png` (a `contenteditable` root),
  `cases-320.png` (a 320px window).
- `pitch-320-parchment-<light|dark>.png`, `pitch-900-parchment-light.png`: runs of the largest size over several lines,
  at the paragraph's own leading and at single spacing.

Not made: a side-by-side with the running /4 prototype (its server is the owner's); the values were compared with
`prose.module.css` lines 164 to 169.
