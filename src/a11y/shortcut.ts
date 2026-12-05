/**
 * A keyboard chord that means the same thing on every platform: ⌘ and the key
 * on Apple platforms, Ctrl and the key everywhere else.
 *
 *   useEffect(() => {
 *     const onKeyDown = (event: KeyboardEvent) => {
 *       if (isShortcut(event, 'k')) { event.preventDefault(); openSearch(); }
 *     };
 *     document.addEventListener('keydown', onKeyDown);
 *     return () => document.removeEventListener('keydown', onKeyDown);
 *   }, []);
 *
 *   const { label, aria } = shortcutLabel('k'); // "⌘K" / "Meta+K"
 *   <button aria-keyshortcuts={aria}>Search <kbd>{label}</kbd></button>
 *
 * Moved from deree's research search, where it was written against the
 * failures below; the documentation site binds the same chord to its own
 * search and had worked each of them out separately.
 *
 * Each platform answers to its own chord alone. Accepting both everywhere
 * would take Ctrl+K from macOS text fields, where it deletes to the end of the
 * line — a shortcut that steals an editing key is a keyboard trap in small.
 *
 * Browser-only: the platform is read from `navigator`, which a server render
 * does not have. Call both from an effect or an event handler. A label
 * computed during render would say "Ctrl+K" on the server and "⌘K" on a Mac,
 * and the hydration mismatch would be the least of it.
 */

export interface ShortcutLabel {
  /** As the reader sees it: "⌘K" or "Ctrl+K"; "⌘⇧S" or "Ctrl+Shift+S" with Shift. */
  label: string;
  /** As `aria-keyshortcuts` spells it: "Meta+K" or "Control+K". */
  aria: string;
}

/**
 * The modifiers a chord holds besides ⌘ or Ctrl. A chord is `mod`, then Alt
 * where it is there, then Shift where it is there, then the key: ⌘⌥M and
 * Ctrl+Alt+M, ⌘⇧S and Ctrl+Shift+S, ⌘⌥⇧K and Ctrl+Alt+Shift+K.
 */
export interface ShortcutModifiers {
  shift?: boolean;
  alt?: boolean;
}

function isApple(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform);
}

/**
 * Whether `event` is the platform's chord for `key`, a single character.
 *
 * The letter is matched where the layout types Latin letters, so AZERTY and
 * Dvorak answer to the key marked with it. Where it does not, the physical key
 * is the fallback: with a Greek layout active `key` for the K position is κ,
 * and this audience types Greek. Shift and Alt disqualify unless the chord
 * names them, and then the chord needs exactly them, so it does not swallow a
 * neighbouring shortcut an application or the browser owns: ⌘S is not ⌘⇧S.
 */
export function isShortcut(event: KeyboardEvent, key: string, { shift = false, alt = false }: ShortcutModifiers = {}): boolean {
  if (event.altKey !== alt || event.shiftKey !== shift) return false;
  // AltGr arrives as Ctrl and Alt together on Windows and in some Linux browsers, and types a character (ą, µ, €):
  // it is never a chord, and a shortcut that took it would eat what the writer typed.
  if (event.getModifierState?.('AltGraph')) return false;
  const want = key.toLowerCase();
  const got = event.key.toLowerCase();
  const letter = /^[a-z]$/.test(want);
  const matches =
    got === want ||
    // The physical key stands in for the letter where the layout types another script (a Greek layout types κ at the
    // K position). Not for a chord that names Alt off an Apple platform: a Ctrl+Alt key that is not the letter is
    // an AltGr character on most layouts, and some browsers do not report the AltGraph state for it.
    (letter && !/^[a-z]$/.test(got) && event.code === `Key${want.toUpperCase()}` && !(alt && !isApple()));
  if (!matches) return false;
  return isApple() ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
}

/**
 * The platform's chord for `key`, for the screen and for `aria-keyshortcuts`:
 * "⌘B" and "Meta+B" on an Apple platform, "Ctrl+B" and "Control+B" elsewhere,
 * and with `{ shift: true }` "⌘⇧B" and "Meta+Shift+B", "Ctrl+Shift+B" and
 * "Control+Shift+B". Browser-only, since it reads the platform.
 */
export function shortcutLabel(key: string, { shift = false, alt = false }: ShortcutModifiers = {}): ShortcutLabel {
  const shown = key.toUpperCase();
  const names = [alt && 'Alt', shift && 'Shift'].filter(Boolean).join('+');
  const marks = `${alt ? '⌥' : ''}${shift ? '⇧' : ''}`;
  return isApple()
    ? { label: `⌘${marks}${shown}`, aria: `Meta+${names ? `${names}+` : ''}${shown}` }
    : { label: `Ctrl+${names ? `${names}+` : ''}${shown}`, aria: `Control+${names ? `${names}+` : ''}${shown}` };
}

/**
 * The value of `aria-keyshortcuts` for a chord, for both platforms at once:
 * "Meta+B Control+B", which the attribute allows as a list of alternatives.
 * It reads no platform, so a server render and a hydration agree on it, which
 * `shortcutLabel(...).aria` cannot promise. Put it on the control the shortcut
 * belongs to, so a screen reader says the shortcut.
 */
export function shortcutAria(key: string, { shift = false, alt = false }: ShortcutModifiers = {}): string {
  const rest = `${alt ? 'Alt+' : ''}${shift ? 'Shift+' : ''}${key.toUpperCase()}`;
  return `Meta+${rest} Control+${rest}`;
}
