'use client';

import { useSyncExternalStore } from 'react';
import { shortcutAria, shortcutLabel, type ShortcutModifiers } from './shortcut.js';

const subscribe = () => () => {};

/**
 * The value of `aria-keyshortcuts` for a chord, for the platform the page is on once it is in the browser.
 *
 *   const keys = useShortcutAria('b');
 *   <ToggleButton label="Bold" aria-keyshortcuts={keys} … />
 *
 * On the server and during hydration it is `shortcutAria`'s value, the chord for both platforms ("Meta+B Control+B"),
 * so the markup agrees and nothing mismatches. Then the first browser render writes the platform's own: "Meta+B" on
 * an Apple platform and "Control+B" elsewhere. A screen reader on Windows no longer hears the chord that does nothing
 * (Meta there is the Windows key) first, and the one that works second. It does not change what is on the screen,
 * which is `Kbd`'s, and the server markup is as `shortcutAria` writes it.
 *
 * A hook, so for a component that renders in the browser; a server component writes `shortcutAria` and keeps the pair.
 */
export function useShortcutAria(key: string, { shift = false, alt = false }: ShortcutModifiers = {}): string {
  return useSyncExternalStore(
    subscribe,
    () => shortcutLabel(key, { shift, alt }).aria,
    () => shortcutAria(key, { shift, alt }),
  );
}
