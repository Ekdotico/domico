/**
 * The attribute an application writes once on each bar it keeps over its content: a top bar, a sticky row, a status
 * line. `Tooltip` and `OptionList` read every element that carries it and keep clear of it, so no call names a bar.
 * Internal, and in a file of its own so that a client component and a helper can share it.
 */
export const PAGE_BAR = '[data-page-bar]';

/**
 * The rectangle of the bar that holds `button`, or `undefined` for a button that is in no bar. A bar holds a button
 * by containing it in the document, not by where the two happen to be drawn: a button in the text that has scrolled
 * behind a docked bar is not in that bar.
 */
export function holdingBar(button: Element): { top: number; bottom: number } | undefined {
  const bar = button.closest(PAGE_BAR);
  if (!bar) return undefined;
  const { top, bottom, width, height } = bar.getBoundingClientRect();
  return width > 0 && height > 0 ? { top, bottom } : undefined;
}
