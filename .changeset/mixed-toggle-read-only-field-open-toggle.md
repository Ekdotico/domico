---
'@ekdotico/domico': minor
---

A mixed toggle, a read-only field, and a toggle that opens a panel (D16).

- `ToggleButton` takes `pressed="mixed"`, for a button over a selection that is
  part on and part off. It writes `aria-pressed="mixed"` and is drawn as
  neither on nor off: no wash, and a short dash under the glyph in `--fg-2`
  where a pressed toggle has the wash and the long bar. In forced colours the
  dash takes the button's text colour and the boundary is 2px and dashed. A
  mixed tool does not turn its toolbar category on.
- `ReadOnlyField` is new: a label above a value, drawn as the label and the
  value of `TextField` and `Listbox` are (the read-only field's dashed
  boundary, the list box's height, no chevron, no cursor, nothing to focus). A
  group named by its label, with an optional `hint`; no control role.
- `ToggleButton` with `aria-expanded="true"` is drawn open: the pressed
  toggle's wash and no bar, as a `Button` is, and a 2px boundary in forced
  colours. A toolbar's category buttons are left as they were.
- `ToggleButton` takes `chevron`, which draws the small arrow after its
  children, 12px and hidden from a screen reader, in the box a toolbar's
  category button has, so an application's own padding and gap rule for a
  toggle that opens a panel can go.

`EllipsisIcon` (three dots in a row) has been in `@ekdotico/domico/icons` since
0.55.0, and is the glyph for "More"; nothing is added for it here.

Nothing an existing page shows changes, with one exception: a `ToggleButton`
that already says `aria-expanded="true"` now takes the wash while it is open.
No new word is read or heard.
