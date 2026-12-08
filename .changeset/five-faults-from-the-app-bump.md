---
'@ekdotico/domico': patch
---

fix: five faults the α app found on taking 0.52.0

- **Editor lines no longer begin with a space in Chromium.** `.ekd-editor.ProseMirror`
  is `white-space: pre-wrap`, over the `break-spaces` Tiptap injects. Spaces typed
  at the end of a full line now hang there and do not wrap, and in Firefox and
  WebKit the text sets in slightly fewer lines.
- **A tooltip comes back after Escape** when the pointer returns, including within
  the 120ms before it would have closed, and after Escape pressed in that wait.
  Two presses on a text trigger no longer bring its tip back when the opening
  wait runs out.
- **A quiet button with a pending label keeps its word on its edge:** at the start
  of the held width, or at its end with `edge="end"`.
- **An empty `role="status"` or `role="alert"` region that is a direct child of a
  dialog's body takes no gap.** It is out of flow and clipped while empty, and
  takes its row once it has words.
- **A link in a document that is not edited has its arrow again,** and keeps the
  new-tab notice for a screen reader. The notice is now the alternative text of
  the link's `::after`: in an editor, editable or not, its computed `content` is a
  word joiner (U+2060), then `/ " (opens in a new tab)"`. In Firefox 120 to 127
  and Safari 17.0 to 17.3, which the suite supports (NFR-IC-05), no notice is
  read: a document that is not edited draws the arrow, and one that is edited
  draws none.
