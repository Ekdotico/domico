---
'@ekdotico/domico': minor
---

feat(editor): the sheet and the prose of a document take the prototype's look

The editor's rules, in `styles/editor.css`, now set a document as the prototype
of the document interface does, in Domico's colours. The new values apply to
every site that draws a document with `.ekd-editor`.

**What changes for a consumer.**

- The text is `--fs-writing` (19px to 21px) and not `--fs-md`, at a leading of
  1.55 and not `--lh-prose`, and the headings are `--fs-writing-h1` to `-h3`
  and not `--fs-2xl` to `--fs-lg`. Level 3 is italic. Space between blocks is in
  `em`, 0.7em, and a heading has 1.6em or 1.3em above and 0.5em below.
- **Greek in a document is no longer set in the sans.** The surface used to set
  `lang="el"` in `--font-sans`. It does not now: Greek is drawn in the serif's
  stack, which names Gentium Book Plus after Crimson Pro. An application that
  draws a document and has not loaded Gentium Book Plus (README, "Consuming the
  package") has Greek drawn in Crimson Pro's fallback face (Times New Roman
  where it is installed, otherwise the system's serif), and must load it with
  this release.
- Bold is `--fw-semi` and not `--fw-bold`. A code block is square with no border
  and the mono at 0.8em of the text around it, and it does not wrap. A quote
  stands in by 1em.
- Text is hyphenated, in old-style figures, and set with `text-wrap: pretty`.
  Kerning stays off. A paragraph with a very long run with no space in it takes
  longer to lay out than before (the README gives the figures).
- Smaller changes a reader may see: a list is indented 1.6em and not `--sp-6`;
  the space inside a list item is 0.7em and not `--sp-1`; inline code has
  em padding and a radius of `--radius-md`; underline and strikethrough are
  1px; a tab in a code block is 4 wide; a heading stops below a sticky bar, by
  `--topbar-h` and 32px (`scroll-margin`); the gap between two blocks is 0.7em
  and no longer `--sp-4`.

**New.**

- `.ekd-sheet`: the ground a document is set on, 64 characters wide, with a
  1px border, no radius and no shadow. `.ekd-document-title`: the title of a
  document, at `--fs-writing-title`. `.ekd-label`: the small label (the sans at
  `--fs-2xs`, semibold, tracked). `.ekd-double-rule`: a 2px rule over a hairline
  4px below it, in `--double`.
- Three optional properties, each unset by default: `--ekd-text-scale` and
  `--ekd-leading-scale`, the reader's setting for the size and the leading of
  the text, and `--ekd-sheet-margin`, the room at the sheet's end edge for notes.
- The five layout attributes of a block, `data-align`, `data-spacing`,
  `data-after`, `data-indent` and `data-first-line`, on a paragraph or a heading.
- A link with `target="_blank"` is followed by a generated notice, "(opens in a
  new tab)", for a screen reader: in Greek, "(ανοίγει σε νέα καρτέλα)", in a
  passage marked `lang="el"`, and none on a link that holds its own `.sr-only`
  notice.
- Greek in the title of a document, under `.ekd-document-title`, is set in the
  serif's companion as in the text: the span `PageHeading` and `EditableTitle`
  write round a Greek run, and the field of an `EditableTitle` while it is
  edited, take the title's face and size and not the sans. A `PageHeading`
  elsewhere is as it was.
