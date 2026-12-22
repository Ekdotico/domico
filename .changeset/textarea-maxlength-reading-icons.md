---
'@ekdotico/domico': minor
---

Two additions from the inspector slice, each new and off by default.

- `TextArea` takes the browser's own `maxLength`, as `TextField` does. It
  writes no sentence for it, so say the limit in the `hint` or use `maximum`.
  The counter describes the native limit only where `maxLength` and `maximum`
  are the same number in the same unit, and `maxLength` is left out where a
  person must see what runs over.
- `LineSpacingIcon`, `FootnotesIcon` and `LetterAIcon`.
