---
'@ekdotico/domico': minor
---

`Dialog` takes `size`, on a dialog or a drawer. `wide` is 560px at most, for a record read beside its list. `full` fills the window (the whole of it below 760px), with a fixed heading row and footer and a body that scrolls, for something read at length, such as a document opened inside an application. A body that scrolls and holds nothing Tab reaches takes a tab stop named by the title, so that a keyboard can scroll it; in a window too short for the heading, the footer and 96px of body, a full dialog scrolls whole. Without `size`, a `Dialog` looks and behaves as before.
