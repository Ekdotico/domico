---
'@ekdotico/domico': patch
---

`EditableTitle`: Escape in a changed title puts the title back and does nothing else. It used to close a `Dialog` round the title as well. With nothing typed, Escape reaches the dialog as before.
