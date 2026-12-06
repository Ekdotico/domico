---
'@ekdotico/domico': minor
---

feat(controls): the button's small size, danger variants and pending width; the menu's rows, choices and placement; an appearance panel an application can open; the dialog's footer, origin and drawer

Slice D7 of the document interface's adoption: the second set of shared
controls, in Domico's colours. Nothing breaks, and nothing here is a new token.

**New.**

- `Button` and `ButtonLink` take `size="small"` (32px, 13px text, 12px inline
  padding, a 14px icon; 44px on a coarse pointer or under 760px wide) and the
  variant `destructive-filled` (`--danger` with `--danger-ink`, `--danger-hover`
  under the pointer). `ButtonSize` is exported.
- `Button` with a `pendingLabel` keeps its width while the operation is in
  flight: both labels stand in one cell, the one not shown is `visibility:
  hidden` and so out of the accessibility tree, and the pending label is italic.
  The button still keeps focus (`aria-disabled`) and refuses a second press.
- `MenuButton` takes `align` (`start`, the default, or `end`), `size`, and per
  item an `icon`, and `choice` (`radio` or `checkbox`) with `checked`, drawn
  with the frame and wash of a chosen row and a check. The list opens under the
  button where it fits and above it where it does not, is held inside the window
  and clear of every `data-page-bar` element, and the chosen item takes focus.
  `iconOnly` with an `icon` and a string `label` makes the trigger an icon
  alone: named by the label, shown in a tooltip that goes when the list opens,
  and no chevron; with words the trigger keeps its chevron and takes an `icon`
  before them. A choice closes the menu, as the prototype's does.
- `AppearanceMenu` takes `open`, `onOpenChange`, `anchorRef` and `id`: the
  application opens the panel from a control of its own (an item in its account
  menu), and the component draws only the panel, placed under the anchor.
  Without `open` it is the button and panel it has always been.
- `Dialog` takes `footer` (the actions under a hairline, at the end edge),
  `origin` (the point it fades in from) and `kind="drawer"` (docked at the
  inline end, full height, 320px at most, slides in).
- `OptionList` takes `holdHeight`, off by default.
- `useShortcutAria` in `@ekdotico/domico/a11y` writes `aria-keyshortcuts` for
  the platform the page is on once it is in the browser, and for both on the
  server.
- Two private custom properties, `--ekd-origin-x` and `--ekd-origin-sign`, which
  the dialog writes for its entry. An application never sets them.

**What a person using an existing site will see.**

- A quiet button has 12px of inline padding, where it had 16px, so it is 8px
  narrower, and an icon before a label sits 2px nearer the edge in every
  variant. A quiet button with `edge` keeps its text on the edge of the column.
- Pressed, every button draws an inset shadow (`--shadow-inset`), and a
  `destructive` button takes the filled danger look while pressed. The outline's
  wash on hover is as it was.
- The trigger of an open menu or panel (a button with `aria-expanded="true"`)
  has the accent wash.
- `MenuButton`'s list: rows are 40px (44px on touch), 15px, with a hairline
  between them, where they were 32px and 13px with none; the list has a 10px
  radius and a minimum width of 216px; an icon-only trigger needs `aria-label`,
  as before. The menu's rows are square and the chosen one is framed.
- **Every dialog changes.** A `Dialog` is 440px wide, where it was 480px, with
  no padding of its own: its heading row and body are 24px in from the edge,
  as they were, the padding having moved from the dialog to its parts. The
  title is in the sans at 17px, where it was in the serif at 24px, and under it
  stands a double rule in `--double`. The body is a grid with a 16px gap, at
  15px, so what is in it is spaced by the grid (a wrapper that put a margin
  between a paragraph and a form now adds to the gap). The close button
  overhangs its row, so the title stands where it does without one. The
  colours, the radius and the shadow are as they were. A form in a dialog has a
  392px column, where it had 432px.
- A `Button` with a `pendingLabel` has both labels in its markup, one cell on
  top of the other, and the one not shown is `visibility: hidden`. Its accessible
  name is the label shown, so `getByRole('button', { name })` and a screen reader
  read one label. Its `textContent` and a matcher that reads it
  (`toHaveText`, `getByText`) read **both**: "Sign inSigning in…". An
  application's test that reads the button's text must read its accessible name,
  or check the visible label. A button with no `pendingLabel` is as it was.
- Every site that has an icon on a button sees it at 16px as before, and the
  small button's at 14px.
- Tooltips: a trigger half out of its container keeps its tip; a container and
  the window that scroll in one frame are both read; a trigger in the top layer
  is not taken as clipped by a scroller outside it.

`keepInViewport`, an internal helper, is gone: the menu is placed by
`placeMenu`, which also chooses the side.
