---
'@ekdotico/domico': minor
---

feat(toolbar): categories on a phone

Slice D12 of the document interface's adoption. `Toolbar` takes its controls as
named categories. From 460px up the row is every tool, as before. Under 460px it
is one button per category; a press puts Back and that category's tools in the
row.

**New.**

- `Toolbar` props `categories`, `backLabel`, `onDescription` and
  `tooltipPlacement`.
- The type `ToolbarEntry`, exported with the components.
- `BallpenIcon`.

**What a consumer will notice without passing anything.** Nothing: a toolbar
given children keeps its rows of five under 460px.

**To use it.** Pass `categories` in place of children, with a single action such
as Link as `{ tool }`. Import `styles/tooltip.css` beside `styles/toolbar.css`.
Over a selection, place the toolbar again when its width changes, and give the
placed box `inline-size: max-content` and `max-inline-size: 100%`. An interface
not in English passes `backLabel` and `onDescription`.

**Above 460px** the full row wraps where it does not fit. The default grouping's
is 606.5px at 44px targets, so it is two rows up to a 638px window with 16px of
page padding. Where the categories stop is under review.
