---
'@ekdotico/domico': patch
---

`Listbox`, `MenuButton` and `OptionList`: a list that is placed again with less room keeps its highlighted or focused
choice whole in view, where it could be left cut off. A list scrolled away from that choice by hand stays where it was
scrolled to. Each list is also placed once more when it begins to listen for scrolls, so a scroll just after it opened
is not missed.
