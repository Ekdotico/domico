---
'@ekdotico/domico': minor
---

The editor draws a run's font and size, and `EditableTitle` takes a language.

- `<span data-text-font data-font="sans">` and `"mono"` set a run in
  `--font-sans` or `--font-mono`. The serif is the text's own and is no value.
  A mono run is 0.9em, drawn as inline code draws its text (the joined signs
  off, the zero slashed), and never hyphenated.
- `<span data-text-size data-size="small">`, `"large"` and `"larger"` set a run
  at 0.85em, 1.2em and 1.45em of the text round it, so the reader's text size
  and a heading's own size still scale it. The largest has a leading of 1.25.
  These are the prototype's values, not steps of the scale.
- Any other value, or a value without its marker, draws nothing. `data-size`
  as other components use it is not reached.
- `EditableTitle` takes `lang`, a BCP 47 tag. It lands on the field, and on
  the heading when `readOnly`, so a screen reader says a Greek title as Greek
  and the spelling check uses its dictionary. `""` is written as `lang=""`
  (unknown); left out, nothing is written, as before.

Nothing an existing page shows changes: no run carries these attributes today,
and `lang` is off unless it is passed.
