---
'@ekdotico/domico': minor
---

feat(editor): the states of a table and an image

The editor's rules gain the states of a table and an image that the prototype
draws and that the editor, not the package, knows about. Domico starts reading
three new attributes (`data-table-current`, `data-row-resize`,
`data-caption-empty`), and one class it answers (`row-resize-cursor`); nothing
changes for a document that is only read, where none of them is written.

**What changes for a reader of an existing document.**

- **An image is centred.** The frame stands on the middle of the column and
  its caption's text is centred under it (the frame started at the start edge,
  the caption's text at the start). The width a document stores is the same
  share of the column, so a picture at 50% moves from the start edge to the
  middle and its size does not change.
- **`attachImageResize` changes the width by twice the pointer's travel**, so
  that the end edge of a centred frame stays under the pointer (it was the
  travel itself). The keys are the same. An application that moves the handle
  with the helper has nothing to do. One that calls `imageWidthForDrag` itself
  gets the function as it was, which takes the change of the width: it must
  pass twice the travel. One that centres or places the frame by a rule of its
  own will see the edge run from the pointer at twice its speed.
- **Crop marks stand round an image** that is selected, has focus in it or is
  uploading: eight lines, 1px, 12px long, in `--fg-3`, 12px out for focus, 6px
  for a selection and 2px for an upload. They appear at once and do not fade
  or close (the prototype's fade and 2s closing become an instant change). The
  accent outline of a selection and the ring of the handle stay and both show.
  They are not printed, and not drawn in forced colours, where the outline and
  the ring remain.

**What the editor can now write.**

- `data-table-current` on a table's figure, while the cursor or a selection is
  in the table or its caption: the table has a faint grid (the control rule at
  35%, 1px, on logical sides, drawn from the cells' pseudo-elements, none on a
  selected cell, dotted in the system's ink in forced colours, not printed).
- `data-row-resize` on a `tr`, while the pointer is over the border under it
  or it is dragged: a 2px accent line along the foot of its cells, and the
  resize cursor over them (`Highlight` in forced colours, not printed). The
  editor's root also answers the prototype's `row-resize-cursor`. A drag edge
  is not a way to change a row's height that WCAG 2.5.7 accepts: the editor
  owes a field for it that the keyboard reaches.
- `data-caption-empty` on a table's caption while it has no text: it is not
  drawn until its table has the cursor, or focus is in something of the
  figure's own. A caption that has text is never hidden.

**Two guards for the applications that take the package.**

- `check:discipline` refuses an application's stylesheet that sets an
  `--ekd-table-*` property, or declares on a selector that names a class the
  installed package draws (outside a `:not()`). An application that overrides
  an `.ekd-` class today will find it at its next bump.
- `check:styles` refuses `font-variant-caps` with any value but `normal`, and
  the `font-variant` shorthand carrying one, as it refuses `text-transform`.
  The package's own `.smallcaps` role is named as the one exception.
