---
'@ekdotico/domico': minor
---

Three additions from the inspector slice, each new and off by default.

- `Switch`: one setting that is on or off and applies as it is changed. A native
  `<input type="checkbox" role="switch">` in its label, drawn as a track and a
  thumb, with the track's boundary at control contrast, the thumb's step
  stopped under reduced motion, system colours under forced colours, and a
  target 44px high by touch. The label is visible and required.
- `TextArea` takes the browser's own `maxLength`, as `TextField` does. It
  writes no sentence for it, so say the limit in the `hint` or use `maximum`.
- `LineSpacingIcon`, `FootnotesIcon` and `LetterAIcon`.
