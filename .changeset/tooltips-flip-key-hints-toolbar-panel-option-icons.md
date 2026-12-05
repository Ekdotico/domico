---
'@ekdotico/domico': minor
---

feat(controls): tooltips that flip, key hints, a panel in a toolbar, option rows with an icon

The second slice of the shared controls of the document interface's prototype.
It adds a component and props, and it changes how the tooltip, the toolbar and
the option list look and behave on every site that uses one.

**What a person using an existing site will see.**

- **Tooltips** (`Tooltip`): a mouse opens one after 350ms of resting on the
  trigger, where it came up at once, and it closes 120ms after the pointer has
  left. Keyboard focus still opens it at once. A touch no longer opens one by
  hover; a tooltip on text is still pressed open and pressed shut. A press on
  the control, a blur and Escape close it at once, and so does the trigger
  opening a panel or a menu (its `aria-expanded` becoming true); a plain toggle
  keeps its tooltip when pressed. A scroll closes a tooltip the pointer alone
  holds, and does not close one that keyboard focus holds (with the pointer on
  it or not): that is placed again beside its trigger, and closes only once the
  trigger has left the window or the container that scrolled. It is
  centred under its trigger, where it began at the trigger's start edge, and 6px
  from it. It opens on the other side where it does not fit, and where it fits on
  neither takes the side with more room and stays inside the window. It is drawn
  in the top layer, so a scrolling dialog or a card no longer clips it. The box
  is the prototype's: a 10px radius, 6px, 10px and 7px of padding, a line of
  1.28, no border, 22rem at its widest, and a 220ms fade in, where it was a 6px
  radius, 8px above and below and 12px each side, a line of 1.5, a 1px border
  in its own colour, 20rem at its widest and a 140ms fade. A browser with no top
  layer draws it as it does with one, fixed in the page.
- **Toolbars** (`Toolbar`, `ToggleButton`): the toggles stand 1px apart, where
  they were 4px, and are 44px on a coarse pointer or in a window under 760px
  wide, where they were 32px. Under 460px a toolbar over a selection wraps in
  rows of five at the most, with a short last row centred under them (a plain
  toolbar wraps where it must). A toolbar over a selection has
  3px of padding and a 10px radius, where it had 4px and 6px, and it rises 4px as
  it fades in over 220ms (not for a reader who asks for reduced motion). The
  hairline between two groups is 4px from each toggle.
- **Option lists** (`OptionList`): the box has a 10px radius, where it had 6px,
  and it comes in as the prototype's does, dropping 4px from above when it opens
  below the cursor and rising 4px from below when it opens above, over 220ms
  (not for a reader who asks for reduced motion). The detail still stands at the
  end of the row.
- The tooltip's wrapper is a flex box, as the prototype's anchor is, so a toggle
  or an icon-only button in a tooltip is as high as it is and has no line under
  it.

**What is new.** Each is a new word in the package.

- `Kbd` (`@ekdotico/domico/components`, with `@ekdotico/domico/styles/kbd.css`),
  a key hint: `<Kbd shortcut="s" shift />`, `<Kbd>Esc</Kbd>`. The platform is read
  in the browser, so a server draws no key; it is hidden from a screen reader
  and from a touch screen with no hover. It is 20px high at least, so enlarged
  text does not spill out of it, and inside a tooltip its line is 45% of the
  tooltip's ink.
- `shortcutLabel` and `isShortcut` take `{ shift, alt }`: ⌘⇧S and Ctrl+Shift+S.
  `shortcutAria` writes `aria-keyshortcuts` for both platforms and reads none.
  `isShortcut` refuses AltGr, which types a character (ą, µ, €) and is never a
  chord, and a Ctrl+Alt chord matches by the key's letter and not by the
  physical key.
- `Tooltip` and `OptionList` read every element that carries `data-page-bar`,
  a bar the page keeps over its content (a top bar, a sticky row, a status
  line), which the application writes once on each bar, and stay clear of it.
  The tooltip writes the side it took as `data-placement`.
- `Toolbar` leaves the controls inside `data-toolbar-panel` to themselves. The
  README documents the disclosure panel a toolbar can open.
- `OptionList` takes `prefer` (`'above'` or `'below'`) and `query` (the letters
  typed, which it sets semibold in the row's own ink), and stays between the
  bars the page marks, 4px from each. An `OptionListItem` takes `icon`, an 18px
  icon or a character in the serif, in a leading cell.
  `placeOptionList` takes `prefer` and `gutterBlock`, and `optionListBand` finds
  the room between two bars.

**What is not carried**, by the owner's answers: the stripe on the chosen row,
the scroll cue at the ends of the list, and the rows gliding together as the
list is filtered. The tooltip's ink ground, Domico's frame and wash on the
chosen row, and Domico's shadow stay.

**Guards.** The D5 case reads every rule that names any class of a control's
family, so a later rule, a heavier selector or a redefined token is caught;
`check:styles` reads a space before the colon of `font-variant-caps`,
`font-variant`, `font` and `text-transform`; `check:discipline` reads
`:not(:not(.ekd-button))` as naming the class.
