---
'@ekdotico/domico': minor
---

Ten options the editor's app slices worked round. Each is new and off by
default, so nothing an existing page shows changes.

- `Button` takes `unavailable`: `aria-disabled` and no press, and the button
  stays a stop in the tab order. A quiet one is drawn as an unavailable toggle
  is, anywhere: no ground, no border, the words in `--fg-3`, a not-allowed
  cursor. In a `Toolbar` every variant is.
- `Button` takes `keyHint`: the key after the name in the tooltip of an icon-only
  button. The tooltip is still not tied to the button.
- `Toolbar`'s `tooltipPlacement` reaches every tool's tooltip that gives no
  `placement` of its own, and not only the category buttons and Back.
- `Toolbar` takes `narrow`: the form of a row of categories under 760px, at any
  width, for a toolbar in a small panel.
- `ToggleButton` takes `pressed={null}`: the toggle's look and size with no
  `aria-pressed`, for an action that has no state. `pressed` stays required.
- `TextField` takes `compact`, a 32px field (44px on a coarse pointer), and
  `labelHidden` with a `placeholder`. The label stays required as the name, and
  is a string there: an empty one throws at render. A placeholder is a type
  error beside a visible label.
- `Checkbox` takes `row`: the row is 44px high on a coarse pointer or under
  760px wide.
- `OptionList` takes `overFoot`, for a list that may pass over the bars docked
  at the foot of the window while it is open.
- `SyncStatus` takes `short` and `compact`: the mark and two words in a status
  line with little room, and the whole sentence read after them.
- The editor's root takes `data-caption-room`: an empty caption under a table
  keeps its line while the table has not the cursor.
- `EllipsisIcon`, three dots in a row, for a "More" button.
