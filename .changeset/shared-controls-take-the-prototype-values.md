---
'@ekdotico/domico': patch
---

fix(controls): buttons, toggles, tooltips and option lists take the prototype's values

The button, the pressed toggle, the tooltip and the option list now have the
values of the document interface's prototype, in Domico's colours. Every site
that uses one takes them. Nothing is added: no prop, class or token.

**What a person using an existing site will see.**

- **Buttons** (`Button`, `ButtonLink`, and the trigger of `MenuButton`, in every
  variant): the text is 15px at weight 500, where it was 13px at 600, and is no
  longer tracked. A button is 40px high, where it was 37.5px, and 44px high on a
  coarse pointer (a phone or a tablet) or in a window under 760px wide. The space
  between an icon and its word is 6px, where it was 8px. Labelled buttons are
  therefore wider for the same words, because the type is larger. The icon-only
  button is a 40px square (44px in the same cases), where it was 20px with a 24px
  target, so a row of them is wider and taller, and it keeps its square in a
  squeezed row. A button beside a text field is now within half a pixel of the
  field's height, where it was three pixels short. The quiet button's `edge`
  margin is unchanged, because it follows the inline padding, which is unchanged.
- **Pressed toggles** (`ToggleButton`): a pressed toggle shows a 2px bar under
  its glyph in the accent colour, with the accent wash behind it, and no longer
  a 1px accent border. In forced colours the bar is the button's text colour and
  the boundary is the heavier of the two. A toggle that is pressed and
  unavailable shows neither, in colour or in forced colours. The toggle's size is
  unchanged.
- **Tooltips** (`Tooltip`): the tooltip is now ink: the text colour as its ground
  and the page's own colour for its text, in every palette, light and dark. It
  was the raised surface with a hairline. The shadow, the size, the place and
  the timing are unchanged.
- **Option lists** (`OptionList`): the text of the list is 15px, where it was
  13px. A row is 40px high at its least, where it was 32px, and 44px on a coarse
  pointer or in a window under 760px wide. A straight hairline stands between one
  row and the next, with none above the first and none under the chosen row. The
  chosen row keeps its wash and its full accent frame, and has no stripe at an
  edge. The list caps its height at `maxVisible` rows of 40px (eight unless
  given), so where a row is 44px it shows about 7.3 of eight and the last row is
  cut.

**What changes for a site that sets these controls beside its own.** A row that
was laid out to the old heights (a toolbar of buttons, a header's actions, a
dialog's action row) is taller where it holds a button, an icon-only button or
an option; nothing in the package fixes a height to the old figures. A site that
wrote its own rule over `.ekd-button`, `.ekd-toggle`, `.ekd-tooltip-content` or
`.ekd-option` to reach these values should drop it.

**Guards.** `check:components` holds the sizes, the gap, the weight, the
tracking, the touch sizes, the bar, the hairlines and the absence of a stripe by
the browser's own order of rules (the last rule, every rule that sets the
property, the place of each media block), by the cascade in jsdom and by the
rule's text; `check:contrast` names the tooltip's pair and the bar's pairs, in
all eight palettes.
