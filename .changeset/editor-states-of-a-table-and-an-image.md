---
'@ekdotico/domico': minor
---

feat(editor): the states of a table and an image

The editor's rules gain the states of a table and an image that the prototype
draws and that the editor, not the package, knows about. Domico starts reading
three new attributes (`data-table-current`, `data-row-resize`,
`data-caption-empty`) and one more on the root (`data-row-resizing`). None of
the four is written in a document that is only read, so the table's states
change nothing there. The image's place does change, below.

**What changes for a reader of an existing document.**

- **An image is centred.** The frame stands on the middle of the column and
  its caption's text is centred under it (the frame started at the start edge,
  the caption's text at the start). The width a document stores is the same
  share of the column, so a picture at 50% moves from the start edge to the
  middle and its size does not change. Only the Ekdotico application renders
  `.ekd-image`; no other site of the suite does.
- **`attachImageResize` changes the width by twice the pointer's travel**, so
  that the end edge of a centred frame stays under the pointer (it was the
  travel itself). The keys are the same. An application that moves the handle
  with the helper has nothing to change in its code, and its own tests that
  drag the handle do: the Ekdotico application's `tests/e2e/images.spec.ts`
  drags a 100% image to 30% of the column and now lands on the floor of 10;
  drag to 65% of the column, where the end edge of a centred 30% frame is. One
  that calls `imageWidthForDrag` itself gets the function as it was, which
  takes the change of the width: it must pass twice the travel. One that
  centres or places the frame by a rule of its own will see the edge run from
  the pointer at twice its speed.
- **Crop marks stand round an image** that is selected, has focus in it or is
  uploading: eight lines, 1px, 12px long, in `--fg-3`, 12px out for focus, 6px
  for a selection and 2px for an upload; a selection wins over the others.
  They fade in and out and nothing moves: the prototype's closing of the marks
  on an upload goes (`v4-motion`, option a: a fade, and no movement). The
  accent outline of a selection and the ring of the handle stay and both show.
  They are not printed, and in Chromium's forced colours, where no gradient is
  drawn, the outline and the ring remain.
- **A selected cell has an outline under forced colours** (2px, `Highlight`),
  because the grid below leaves it the one cell with no dotted line there.

**What the editor can now write.**

- `data-table-current` on a table's figure, or on the element that holds it (a
  decoration on a React node view lands there), while the cursor or a
  selection is in the table or its caption: the table has a faint grid (the
  control rule at 35%, 1px, on logical sides, drawn from the cells'
  pseudo-elements, none on a selected cell, dotted in the system's ink in
  forced colours, not printed).
- `data-row-resize` on a `tr`, while the pointer is over the border under it
  or it is dragged: a 2px accent line along the foot of its cells, and the
  resize cursor over them (`Highlight` in forced colours, not printed), with
  `data-row-resizing` on the root for the drag. A drag edge alone does not meet
  WCAG 2.5.7: the editor owes a field for a row's height that the keyboard
  reaches.
- `data-caption-empty` on a table's caption while it has no text: it is not
  drawn until its table has the cursor, or focus is in something of the
  figure's own, and then it is not printed. A caption that has text is never
  hidden.

**Two guards for the applications that take the package.**

- `check:discipline` refuses an application's stylesheet that sets an
  `--ekd-table-*` property, or declares on a selector that names a class the
  installed package draws (outside a `:not()`). It reads class names in
  stylesheets only: a class of the application's own on the package's element
  (the Ekdotico application's `.table { margin }` on `figure.ekd-table`, in
  `editor.module.css`) is the same override and no guard sees it.
- `check:styles` refuses a capitals value (`small-caps`, `all-small-caps`,
  `petite-caps`, `all-petite-caps`, `unicase`, `titling-caps`) in
  `font-variant-caps`, in the `font-variant` shorthand and in the `font`
  shorthand, in any letter case, as it refuses `text-transform`. The package's
  own `.smallcaps` role is named as the one exception.

Four sites fail one of them at their next bump, and each is a red CI there:
alpha `app/globals.css:611` (`.waitlist .ekd-fault`), docs `app/globals.css:187`
and `claude-design/colors_and_type.css:459`, deree
`app/user-research/research.css:143`, and praktico
`src/styles/typography.module.css:92` (its own copy of `.smallcaps`). The
Ekdotico application runs neither guard.
