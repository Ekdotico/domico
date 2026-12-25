---
'@ekdotico/domico': patch
---

Five small fixes.

- In forced colours a `ToggleButton` no longer grows when it takes its 2px boundary (open, pressed, mixed, or a category that is on), so an open menu no longer pushes the tools after it.
- `ReadOnlyField`: a screen reader hears the label once, as the group's name, and then the value.
- `SyncStatus` in the short form: the button's name has no space before the full stop.
- `SyncStatus`: the status region is emptied as soon as the label changes, so it never holds a sentence that is no longer true. Nothing is announced more often.
- `SyncStatus`: a press focuses the button in WebKit too, so closing what it opened returns the focus there.
