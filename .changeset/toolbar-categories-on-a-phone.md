---
'@ekdotico/domico': minor
---

feat(toolbar): categories on a phone

Slice D12 of the document interface's adoption. `Toolbar` takes its controls as
named categories. From 760px up the row is every tool, as before. Under 760px it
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

**The width is the window's,** by the owner's answer of 10 December 2026. Under
760px the categories show even where every tool would fit, and a toolbar given
children still wraps in its rows of five under 460px only.
