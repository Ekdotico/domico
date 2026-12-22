---
'@ekdotico/domico': patch
---

Two fixes. A chosen table cell's wash and edge are no longer printed, since a
selection is not part of the text, and a header cell keeps its own ground. And a
menu opened from a button in a `data-page-bar` hangs from that button: the bar
it stands in and the bars below that bar are no limit to it, where before it
stood under them. The bars above its own and at the foot
still limit it.
