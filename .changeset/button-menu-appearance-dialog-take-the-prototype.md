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
  The dialog's double rule is drawn in every stylesheet that loads the dialog:
  `styles/dialog.css` carries it, with its forced-colours block, where a site that
  loads the split sheets (Praktico loads `dialog.css` alone) would otherwise have
  drawn the browser's own grey `<hr>`.
- Dialogs, menus and drawers **enter and leave**. A dialog fades in over 220ms
  from 6px below (or from a few pixels toward the point it was opened from) and
  leaves in 140ms, falling 3px, the drawer sliding out as it slid in and not
  fading; the menu's list rises 6px as it fades in over 220ms and leaves in 140ms.
  Every exit runs on `--ease-crisp`. The exits are
  held by the engine and nothing waits on a timer or an event: the dialog is
  closed at once, focus is on the opener, and the closed dialog is `inert` and
  takes no press. Firefox and WebKit close a dialog at once until they ship
  `overlay`; a dialog mounted only while open has no exit; reduced motion plays
  and holds nothing. The drawer is a block, as the prototype's is: a long body
  scrolls it, footer included, and the footer follows the body in the dialog
  and the drawer alike.
- A `Button` with a `pendingLabel` has both labels in its markup, one cell on
  top of the other, and the one not shown is `visibility: hidden` and
  `aria-hidden`. The accessible name of a labelled button with no `aria-label` is
  the label shown, so `getByRole('button', { name })` and a screen reader read one
  label (an icon-only button is named by `label`, and an `aria-label` wins over
  both). Its `textContent`, and so `toHaveText`, reads **both**:
  "Sign inSigning in…"; `getByText` finds each label's span alone, the hidden one
  included. An application's test that reads the button's text must read its
  accessible name, or check the visible label. **Such a button
  is as wide at rest as its longer label**: "Removing collaborator…" widens the
  button that says "Remove", in every button that has a `pendingLabel` (the α app
  writes 38, Praktico 5 and alpha 1). A button with no `pendingLabel` is as it was.
- A tooltip whose text is only its trigger's accessible name (an icon-only
  button's label, a toggle's) is no longer tied to it by `aria-describedby`:
  the name was read twice. A tooltip with more than the name stays tied.
- The icon-only small `MenuButton` trigger draws a 16px icon, as the prototype's
  does. Any other small icon-only button's is 14px.
- A menu opened in a right-to-left page stands where it is placed (`right` is
  taken from the stylesheet before `left` is written).
- The application's own toggle that opened the appearance panel closes it: its
  anchor, and the control the panel opened from where that is a button, count as
  inside the panel for a press and for focus. Focus landing anywhere else closes
  the panel, and one press outside asks to close it once.
- A tooltip does not open while its trigger says `aria-expanded="true"`, so it
  no longer comes up over the menu or panel its trigger has open.
- In a narrow window at a larger `--scale`, the menu's list and the appearance
  panel are no wider than the window: their least widths are bounded by it.
- Every site that has an icon on a button sees it at 16px as before, and the
  small button's at 14px.
- Tooltips: a trigger half out of its container keeps its tip; a container and
  the window that scroll in one frame are both read; a trigger in the top layer
  is not taken as clipped by a scroller outside it.

`keepInViewport`, an internal helper, is gone: the menu is placed by
`placeMenu`, which also chooses the side.
