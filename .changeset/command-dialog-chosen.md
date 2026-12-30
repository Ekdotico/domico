---
'@ekdotico/domico': minor
---

`CommandDialog` takes `chosen`, for choosing several rows: `{ ids, on, off }`. A chosen row has a tick and is `aria-selected` in a list that is `aria-multiselectable`, the row the reader is on keeps the frame, Enter or a press calls `onSelect` and leaves the dialog open, and each change is announced with `status` after it. Without `chosen` its rows are as before.

The name of a group in a `CommandDialog` stands on the edge of its rows' words. It was a pixel before it.
