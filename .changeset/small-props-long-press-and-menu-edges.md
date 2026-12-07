---
'@ekdotico/domico': minor
---

feat(controls): a 20px avatar, an ink logo, a ruled and numbered text area, a waiting save and a mark of the application's own, and a long press that shows an icon button's tooltip

Slice D8 of the document interface's adoption. Every new prop is optional, and
there is no new token.

**New.**

- `Avatar` takes `size="xs"`: 20px, 11px letters, no ring. `AvatarStack` does
  not.
- `Logo` takes `variant="ink"` (the epsilon in the text colour, without the
  tile, at 20px) and `compact` (the mark alone under 520px).
- `TextArea` takes `ruled`, `numbered` and `mono`. Line numbers are hidden from
  a screen reader and are never selected or copied. `mono` turns contextual
  alternates off, so what is typed is what is drawn.
- `SyncStatus` takes `mark`, and the state `waiting`. Give `waiting` words of
  its own: a screen reader is told only when the label changes.
  `CircleDashedIcon` is new.
- A long press on a button with a tooltip and no words on it shows the tooltip,
  and lifting the finger does not then press the button. The next press on it,
  while the name is up, presses it however long it is held.

**What a consumer will notice without passing anything.**

- `SyncState` has a fourth member. A `Record<SyncState, …>` or an exhaustive
  switch of an application's own no longer type-checks until it names
  `waiting`.
- `AvatarSize` has a fourth member, `xs`, and `AvatarStack`'s `size` is now the
  narrower `Exclude<AvatarSize, 'xs'>`. A value typed `AvatarSize` no longer
  type-checks where the stack takes it, and a `Record<AvatarSize, …>` must name
  `xs`.
- A `SyncStatus` with `onClick` is at least 44px both ways on a coarse pointer
  or under 760px wide.
- A finger held 500ms on an icon button inside a `Tooltip` (every icon-only
  `Button` and `ButtonLink` has one) no longer presses it when lifted, and
  nothing on it can be selected on a coarse pointer. An icon-only link gives up
  the phone's own link menu on touch. A button with words on it is as before.
- An open `MenuButton` list is placed again on a scroll, as well as on a
  resize.
- A controlled `AppearanceMenu` asks to close when another control inside
  `anchorRef` turns `aria-expanded` to true.
- A controlled `AppearanceMenu` with no `anchorRef` is no taller than the
  window, and scrolls.

**Fixed.**

- Escape on the appearance panel falls back to `anchorRef` where the control it
  was opened from no longer takes focus, and an application that ignores a
  request to close is asked again.
- A tooltip whose trigger has `aria-labelledby` stays tied to it by
  `aria-describedby`.
- `check:discipline` reads a quoted `:has(` or `)` as text, ends a hex escape
  on CSS white space only, and honours the `i` flag of a class attribute
  selector. A consumer whose stylesheet relied on one of those misreadings may
  now be refused.
