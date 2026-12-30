---
"@ekdotico/domico": patch
---

- `FormFault` takes focus as it is drawn, and no longer from a field the reader has gone on to, or gone on typing in, while the answer was on its way. The alert is still announced.
- A `Dialog` or `CommandDialog` that the platform closed and its owner keeps open is shown again under a dialog opened after it, not over it. Repeated Escape put a drawer on top of the question it had asked, in Chrome, Firefox and Safari. Focus goes back to where it was.
- `DateField` in a place narrower than about 217px puts its calendar button under the field, so a long date is read whole. The width is set for English months: a longer one, as in Greek, can still be cut in a place 217 to 232px wide.
- In a `Table` with `stack`, a column's name shares the baseline of the words in a button, a link drawn as one, or a quiet or compact list box. It stood 2 to 11px above them. Beside text it no longer moves by up to a pixel where a system's semibold stands taller than its regular.
