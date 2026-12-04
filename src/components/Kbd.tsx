'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import { shortcutLabel } from '../a11y/shortcut.js';

/**
 * A key hint: a shortcut drawn as a small ruled key, beside a control's name.
 *
 *   <Kbd shortcut="b" />                  ⌘B on an Apple platform, Ctrl+B elsewhere
 *   <Kbd shortcut="s" shift />            ⌘⇧S, Ctrl+Shift+S
 *   <Kbd shortcut="m" alt />              ⌘⌥M, Ctrl+Alt+M
 *   <Kbd>Esc</Kbd>                        a key with a name of its own
 *
 * The platform is read in the browser. On the server and during hydration no
 * key is drawn, so the markup agrees and nothing changes under the reader; the
 * chip arrives with the first browser render. A chip with children is drawn at
 * once, since it reads no platform.
 *
 * The chip is a picture of the keys, and a picture is `aria-hidden`: a screen
 * reader hears the shortcut from `aria-keyshortcuts` on the control it belongs
 * to, which `shortcutAria` from `@ekdotico/domico/a11y` writes for both
 * platforms and without a mismatch. Set that on the control, and set the chip
 * in the tooltip or the menu beside it.
 *
 * A touch screen with no hover has no keys to show, and the chip is not drawn
 * there. Inside a tooltip it takes the tooltip's own ink.
 *
 * Styles ship in `@ekdotico/domico/styles/kbd.css`.
 */

const subscribe = () => () => {};

export function Kbd({
  shortcut,
  shift,
  alt,
  children,
  className,
}: {
  /** The key of a ⌘ or Ctrl chord: "b". The modifier is the platform's. */
  shortcut?: string;
  /** The chord holds Shift as well. */
  shift?: boolean;
  /** The chord holds Alt (Option) as well. */
  alt?: boolean;
  /** A key with a name of its own, instead of a chord: "Esc", "Enter". */
  children?: ReactNode;
  className?: string;
}) {
  // The label as a string, so the snapshot is stable and compares by value. Null on the server and in hydration.
  const label = useSyncExternalStore(
    subscribe,
    () => (shortcut ? shortcutLabel(shortcut, { shift, alt }).label : null),
    () => null,
  );
  const text = shortcut ? label : children;
  if (text == null) return null;
  return (
    <kbd className={['ekd-kbd', className].filter(Boolean).join(' ')} aria-hidden="true">
      {text}
    </kbd>
  );
}
