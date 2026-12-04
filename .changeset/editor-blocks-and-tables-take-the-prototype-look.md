---
'@ekdotico/domico': minor
---

feat(editor): the blocks and tables of a document take the prototype's look

The editor's rules, in `styles/editor.css`, now set a document's tables,
captions, images, callouts and footnotes as the prototype of the document
interface does, in Domico's colours. The new values apply to every site that
draws a document with `.ekd-editor`.

**What changes for a reader of an existing document.**

- **A table is set in the text, not in the interface.** Its cells are the
  text's serif at 0.92 of its size (they were the sans at 13px), in lining and
  tabular figures, padded 0.45em 0.7em 0.5em (they were 8px 12px) and at least
  3em wide (they were 96px). The cells have a rule under each row and none
  between columns (they were edged on every side), the head and the foot of the
  table are closed by the double rule (there was none), and the borders are
  separate, not collapsed. A head cell is the small label: the sans at 11px,
  semibold and tracked, in `--fg-3`, in the case the writer typed (it was
  semibold at the table's size). Its ground is `--bg-surface-2`, as it was. The
  label follows the reader's text size, as the cells do.
- **A cell keeps a word whole.** A column narrower than the table makes the
  table scroll in its wrapper, and does not break words in the middle (cells
  were `overflow-wrap: anywhere`; they are `break-word`). The wrapper draws a
  thin scroll bar (`scrollbar-width: thin`).
- **A table's caption is below it in the serif's italic** at 17px and a leading
  of 1.4 (it was the sans at 13px), 12px from the table (it was 8px). An
  image's caption is the same face, 8px under the picture.
- **A table stands 0.8em from the blocks round it** (it was one paragraph gap,
  0.7em), and the paragraphs in a cell and in a callout stand 0.7em apart (they
  were `--sp-1` and `--sp-4`).
- **A picture is square and has no border** (it had a 1px `--rule-soft` border
  and the radius of a card). The frames of the two states that have no picture
  keep their edge and are square.
- **A callout keeps its frame and wash**, with the gap between its paragraphs
  changed as above. It is not drawn with a line at one edge, as the prototype
  draws it.
- **A footnote marker is a small raised figure**: the sans at 0.7em, semibold,
  raised by half an em, in the accent, with a wash under the pointer and no
  underline (it was underlined and medium at the text's size), and its focus
  ring is as round as its box, `--radius-md` (it was `--radius-xs`). The list of
  notes has a dagger on a short rule above it (two hairlines in `--rule-strong`,
  40% of the width) in place of a full rule, 2.4em of space above it (it was
  `--sp-7`), entries at 17px (they were 15px) and old-style numbers, 1.6em in
  (it was `--sp-7`). The wash on a note a reader has jumped to is clipped to the
  text and reaches nothing past the entry (it spread 4px beyond it).
- **A heading under a heading is 0.5em below it, with a level or without.** A
  heading with no `data-level` stood 1.3em or 1.6em under the heading above it.

**New.**

- `.ekd-table`, the class of a table block, a `figure` holding the table in its
  wrapper and its caption after it. Two attributes on it: `data-frame`
  (`top`, `bottom`, `none`; absent is both) says where the double rule stands,
  and `data-line-style` (`dashed`, `dotted`, `double`; absent is solid) draws
  the head and foot as one line of that style and gives the cells' borders the
  same style. `data-borders` on a cell (`t`, `r`, `b`, `l` in that order, or the
  empty string) is the sides that carry a border in `--rule-control`; a table
  whose every cell has none has no rule at all. `data-height` on a row is the
  editor's to write; nothing here reads it. An unknown value of `data-frame` or
  `data-line-style` is ignored, as if the attribute were absent.
- A head cell is set in `.ekd-label` without a class, on its paragraph. A column
  with a width given puts its table in a fixed layout.
- The `--ekd-table-*` properties, which each table block writes for its own
  lines so that a table in a cell does not take the lines of the table round it.
  They are the package's own: an application does not set them.
- The contrast of `--accent` on `--accent-soft` (the footnote marker under the
  pointer) and of `--fg-1` on `--warn-soft` (a warning callout) is held at
  4.5:1 by `check:contrast`, and that of `--rule-control` on `--accent-soft`
  (a writer's cell border on a selected cell) at 3:1.

**Under forced colours** a gradient is not drawn and a transparent border is
forced to the text colour, so the head and foot of a table are borders (a
double border, or the line of the style, and none on a side the frame leaves
bare) and every cell is edged on all four sides, whether or not it has a border
of its own. A table whose every cell has no border has no rule at its head and
foot there either.

**For an application that takes this release.** The editor must write
`figure.ekd-table` round the table and its caption, with the attributes above
where they are not the default (the default is stored as no attribute), and
the table's caption after the table in the document order. A head cell is a
`th` holding a `p`. The footnote marker needs `:has()` for the `sup` that holds
it. The application's own rules for a table, a caption, a picture's border and
the cells' paragraph gaps are covered by these and are deleted.
