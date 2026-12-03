---
'@ekdotico/domico': minor
---

feat(tokens): the writing sizes, the double rule, the filled danger control, and a Greek companion for the serif

Nothing in the package's stylesheets uses these yet: they are the values the
editor takes in the releases after this one.

**What breaks.** `fontConfig` from `@ekdotico/domico/fonts` gains a `greekSerif`
entry, and it is the first entry with a boolean option (`preload: false`). A
consumer that asserts every `fontConfig` entry at its `next/font` call, as
praktico's `src/app/layout.test.ts` does, fails at the pin bump: it must add the
`Gentium_Book_Plus({ … })` call to its layout, or skip that entry, and it must
render a boolean as written, `preload: false`, and not as a quoted string.
Rendering is unchanged for an application that has not loaded the companion.

- **Writing sizes.** `--fs-writing` is the text of a document a person writes or
  reads, 19px growing to 21px with the window. `--fs-writing-title` is the
  document's title (36px to 52px), and `--fs-writing-h1`, `--fs-writing-h2` and
  `--fs-writing-h3` are the headings in it (28px to 38px, 24px to 30px, and 1.1
  times the text). All are in `rem` with the interface scale applied, so a
  reader's browser text size still applies. The headings are the prototype's
  values and not steps of the scale, on the owner's answer of 3 December 2026.
  The 17px of every other long-form text, `--fs-md`, is unchanged. This amends,
  for the writing surface only, the owner's decision of 13 November 2026. The
  prototype's growth of its whole interface above a 1440px window is not carried.
- **`--double`**, the ink of a double rule (a 2px rule over a hairline 4px
  below it), written out in all eight palettes as the text colour at 72% over
  `--bg-surface` made opaque, and measured at 3:1 on four grounds.
- **`--danger-hover` and `--danger-ink`**, the fill of a filled danger control
  on hover, and of an outlined one while pressed, and the ink on it, declared in
  all eight palettes and measured at 4.5:1 for the ink.
- **Gentium Book Plus for Greek.** `--font-serif` now names Crimson Pro and then
  it, by family name, ahead of the variable, and
  `@ekdotico/domico/fonts` gains `greekSerif` in `fontVariables`, `fontFamilies`,
  `fontConfig` and `fontFaceUrls`, and the family in `fontLicences`. An
  application loads it as the README shows. It stands after Crimson Pro and not
  before it, because `next/font` declares every subset of a family, Latin
  included, and the variable of Crimson Pro carries a face that would take the
  Greek first; so the stack names the families and not their variables. An
  application that has not loaded it has the serif it had. Rule 4 is amended
  for a writer's text; the sans route for headings and interface stands. The
  package does not limit the companion to a writer's text: an application does,
  by where it loads it.
- `scaleToken` now gives the factor to a `clamp()` limit that is a length, as
  well as to its middle term, and the token build fails on a `clamp()` it does
  not recognise instead of passing it through without the factor.
