---
'@ekdotico/domico': minor
---

`Dialog` and `CommandDialog` give focus to `returnFocusRef` where what held it on opening has gone from the page since or cannot take it, as well as where nothing held it. A list that is drawn again while the dialog is open takes the button of its row with it, and one that is hidden, disabled or inert by then, or in a dialog that closed first, takes none: focus was left on the page's body. The ref is read as the dialog closes, so an object whose `current` finds the row as it is drawn now does. What held focus and can still take it has it back, as before.
