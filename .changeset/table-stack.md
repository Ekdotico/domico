---
'@ekdotico/domico': minor
---

`Table` takes `stack`, for a list that is read on a phone. At 920px and below,
on a screen, each body row is a block and each column's name, given as
`TableCell column`, stands beside its value. The elements stay the table's own,
so it is still a table to a screen reader. Without `scroll` its box takes no tab
stop and `label` or `caption` names the table. `StickyTableHead` leaves a
stacked table alone.

Fixed: a printed table casts no shadow, with `stack` or without. A table without
`stack` is otherwise unchanged.
