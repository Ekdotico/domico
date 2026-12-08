---
'@ekdotico/domico': minor
---

feat(editor): a writer's text colour and four more highlight colours, as tokens

Slice D10 of the document interface's adoption. Ten new colour tokens, declared
in all eight palettes, one value for the light ones and one for the dark.

**New.**

- `--fg-mark-red`, `-orange`, `-green`, `-blue`, `-purple` and `-grey`: a
  colour a writer gives to their own text.
- `--hl-mark-green`, `-blue`, `-pink` and `-orange`: the writer's highlight in
  four more colours. The yellow stays `--hl-mark`.
- `styles/editor.css` draws them from the names the editor stores:
  `<span data-text-tone data-tone="red">` and `<mark data-tone="green">`. Forced
  colours draw the system's text colour and `Mark`.
- `check:contrast` holds every tone and wash at 4.5:1 where text stands on it,
  and holds the colours apart from each other, from the sheet and from the
  selection.

**The system gives these colours no meaning.** Do not use one for a state or a
category.

**What a consumer will notice without passing anything.** Nothing, unless a
document already holds one of the names above: it is now drawn in its colour.
