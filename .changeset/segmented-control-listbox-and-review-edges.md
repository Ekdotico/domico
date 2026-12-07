---
'@ekdotico/domico': minor
---

feat(controls): a segmented look for `RadioGroup`, a `Listbox`, and the edges the reviews of the last two slices left

Slice D9 of the document interface's adoption. Every new prop is optional, and
there is no new token.

**New.**

- `RadioGroup` takes `look="segmented"`, with `size` (`medium`, `small`),
  `fill` and `legendHidden`; an option takes `icon` and `iconOnly`. It is the
  same native radios drawn as one bar, always one row: short of room it gives up
  padding, then glyphs, then breaks a word. Its layout uses CSS subgrid.
- `Listbox`: a button showing the chosen value and a list of the package's own,
  with the Authoring Practices' keys, as a `field`, `compact` or `quiet` box,
  and with the value drawn as a glyph. New entry `styles/listbox.css` (a field
  listbox also takes `styles/form.css`).
- `TextField` takes `mono`.
- On `Logo variant="ink"`, a `size` that is passed is the wordmark's font size.
- `placeMenu` takes `gap`.

**What a consumer will notice without passing anything.**

- `Avatar size="xs"` has no border: the picture fills all 20px, two wide letters
  grow the disc later, and forced colours draw its edge as an outline.
- A numbered `TextArea` sizes itself where the browser has `field-sizing`, so a
  classic scrollbar adds height under the last line instead of covering it. The
  component now writes `--ekd-area-rows` on it, as on a ruled one.
- In a `popover`, as in a dialog, the line numbers take the hint's ink.
- The appearance panel stands at the end of the line: in a right-to-left page it
  was drawn partly off the window and made the page scroll sideways.
- The appearance panel no longer takes a later focus for part of a press that
  ended with no click, and a toggle that lists the panel among several
  `aria-controls` ids no longer closes it.
- The tooltip's long press reads more of what is drawn: a word hidden by
  `opacity: 0`, a closed or clipped-away box or a font size of 0 no longer
  counts, and a Han, kana or Hangul character, or a letter with a spacing vowel
  sign, now does.
- The rule that stops the browser's own long press selecting a wordless button
  now applies wherever any pointer is coarse, a touch laptop included.
- The `PasswordField` and `OneTimeCodeField` prop types omit `mono`.
- Code is drawn as typed: `=>` and `!=` are two characters each wherever the
  package sets the code font, and in any `code`, `kbd`, `samp` or `pre`.
