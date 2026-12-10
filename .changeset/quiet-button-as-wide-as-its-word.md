---
'@ekdotico/domico': minor
---

`Button` takes `holdWidth={false}`, for the quiet variant: the button is as wide
as the label shown and not as the longer of its label and its `pendingLabel`, so
the hover wash ends with the word. It grows when the pending label shows, and
what stands before it moves. The default is unchanged, and the two labels are
read as before.
