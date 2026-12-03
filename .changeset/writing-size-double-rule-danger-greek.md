---
'@ekdotico/domico': minor
---

feat(tokens): the writing size, the double rule, the filled danger control, and a Greek companion for the serif

Nothing in the package's stylesheets uses these yet: they are the values the
editor look takes in the releases after this one.

- **Writing sizes.** `--fs-writing` is the text of a document a person writes or
  reads, 19px growing to 21px with the window, and `--fs-writing-h1`,
  `--fs-writing-h2` and `--fs-writing-h3` are its headings (30px to 38px, 24px to
  30px, 20px to 24px, each end a step of the scale). All four are in `rem` with
  the interface scale applied, so a reader's browser text size still applies.
  The 17px of every other long-form text, `--fs-md`, is unchanged. This amends,
  for the writing surface only, the owner's decision of 13 November 2026.
- **`--double`**, the ink of a double rule, in all eight palettes (it is
  `--fg-3`), measured at 3:1 on the sheet, the desk and a dialog.
- **`--danger-hover` and `--danger-ink`**, the fill of a filled danger control
  on hover and the ink on it, in all eight palettes, measured at 4.5:1.
- **Gentium Book Plus for Greek.** `--font-serif` now names Crimson Pro and then
  it, by family name, ahead of the variable, and
  `@ekdotico/domico/fonts` gains `greekSerif` in `fontVariables`, `fontFamilies`,
  `fontConfig` and `fontFaceUrls`, and the family in `fontLicences`. An
  application loads it as the README shows. It stands after Crimson Pro and not
  before it, because `next/font` declares every subset of a family, Latin
  included, and the variable of Crimson Pro carries a face that would take the
  Greek first; so the stack names the families and not their variables. An
  application that has not loaded it keeps the serif it had. Rule 4 is amended
  for a writer's text; the sans route for headings and interface stands.
- `scaleToken` now gives the factor to a `clamp()` limit that is a length, as
  well as to its middle term.
