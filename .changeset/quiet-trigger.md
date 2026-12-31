---
'@ekdotico/domico': minor
---

`QuietTrigger`: the button of a quiet `Listbox` as a piece of its own, for a value among words that no list holds, such as a date that opens a field. Beside a quiet `Listbox` it is the same control: the type of whatever holds it, 24px high at the least and 44px by touch, a chevron, and a line on hover and while open. Styles: `@ekdotico/domico/styles/quiet-trigger.css`, which `listbox.css` includes.

A quiet `Listbox` is drawn with it and looks and behaves as before. Its button now carries the class `ekd-quiet-trigger` in place of `ekd-listbox`, and its words `ekd-quiet-trigger-words` in place of `ekd-listbox-value`, for a selector of your own that names them. `data-variant="quiet"` stays. A class of your own on a quiet `Listbox` now outweighs the size, the padding and the colours of the box, where one class was too little before.
