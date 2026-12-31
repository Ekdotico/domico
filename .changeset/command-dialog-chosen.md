---
'@ekdotico/domico': minor
---

`CommandDialog` takes `chosen`, for choosing several rows: `{ ids, on, off }`. A chosen row has a tick and is `aria-selected` in a list that is `aria-multiselectable`, the row the reader is on keeps the frame, Enter or a press calls `onSelect` and leaves the dialog open, and each change is announced with `status` after it. Without `chosen` its rows are as before.

Rows that arrive in a `CommandDialog` no longer take a reader who has scrolled away from their row back to it, where the next press fell on another row than the one they saw. A row that was in view is still followed. A finger that scrolls the list no longer marks the row it starts on.

The name of a group in a `CommandDialog` stands on the edge of its rows' words. It was a pixel before it.
