---
'@ekdotico/domico': minor
---

For a sidebar of pages and the screens round them.

- `NavTree` takes `oneLine`: each row is one line, cut with an ellipsis, with the whole name in the link's `title` and on the row that has keyboard focus.
- `CommandDialog` takes `notice`, a line between the field and the rows, for a list that is still loading or could not be loaded.
- An option takes `detailHidden`, which keeps its `detail` in the row's name and takes it off the page, and `meta`, a second line under the label.
- `EditableTitle` takes `placeholder`, the application's words for a title nobody has given.
- `Dialog` takes `returnFocusRef`, so a dialog opened by a button in Safari gives focus back to it.
- `TextArea` and `DateField` take `labelHidden`.
- `styles/editor.css` styles a check list, a toggle, and the icon of a link to a page.
