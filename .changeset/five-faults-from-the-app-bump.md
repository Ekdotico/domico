---
'@ekdotico/domico': patch
---

fix: five faults the α app found on taking 0.52.0

- **Editor lines no longer begin with a space in Chromium.** `.ekd-editor.ProseMirror`
  is `white-space: pre-wrap`, over the `break-spaces` Tiptap injects. Spaces typed
  at the end of a full line now hang there and do not wrap.
- **A tooltip comes back after Escape** when the pointer returns, including within
  the 120ms before it would have closed, and after Escape pressed in that wait.
- **A quiet button with a pending label keeps its word on its edge:** at the start
  of the held width, or at its end with `edge="end"`.
- **An empty `role="status"` or `role="alert"` region in a dialog's body takes no
  gap.** It takes its row once it has words.
- **A link in a document that is not edited has its arrow again,** and keeps the
  new-tab notice for a screen reader. The notice is now the alternative text of
  the link's `::after`, so its computed `content` reads
  `"" / " (opens in a new tab)"` in an editor, editable or not. Safari before 17.4
  and Firefox before 128 draw the arrow and are given no notice.
