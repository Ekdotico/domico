/**
 * Where a menu's list goes for its button. Internal, and pure, so it is tested with no layout.
 *
 * The rules are the option list's (`placeOptionList`), because a menu and a list at the text cursor have the
 * same problem: under the button where it fits, on the other side where it does not, held inside the window, and
 * clear of every bar the page marks `data-page-bar` (`optionListBand`). A menu adds one choice, the edge it hangs
 * from: `start` aligns the list's start edge with the button's, `end` its end edge, and the list is moved in
 * from either by as much as keeps it a margin from the window's edge. Where the list fits on neither side it
 * takes the one with more room and is held to it, and scrolls.
 *
 * One more difference from the text's list: a button that stands in a bar (the caller passes the rectangle of the
 * `data-page-bar` that contains it as `home`) opens its list from the button, over the bars below that bar and not under them. The list is drawn
 * inside the bar that holds its button, and that bar stands over the ones below it. A bar docked at the foot is still
 * kept clear of, since the list is no more over it than the text is. A bar must stand over the bars below it for
 * this to be true, as a top bar does over a sticky row.
 *
 * The lengths are CSS pixels at an interface scale of 1: the caller multiplies by `--scale`.
 */

import { EDGE_MARGIN_PX } from './viewport.js';
import { optionListBand, placeOptionList, type OptionListAnchor, type OptionListPlacement } from './optionListHelpers.js';

/** The distance between the button and the list, `6px`: the prototype's, and the stylesheet's. */
export const MENU_GAP_PX = 6;
/** The distance kept from a bar the page docks at the top or the foot, `4px`, as the option list keeps. */
export const MENU_BAR_GAP_PX = 4;

export function placeMenu({
  trigger,
  size,
  viewport,
  bars,
  home,
  align,
  rtl = false,
  scale = 1,
  gap = MENU_GAP_PX,
}: {
  /** The button's rectangle, in viewport coordinates. */
  trigger: OptionListAnchor;
  /** The list's natural size: its width, and the height of all its items. */
  size: { width: number; height: number };
  /** What a person can see, in the coordinates the trigger is in. */
  viewport: { x?: number; y?: number; width: number; height: number };
  /** Every `data-page-bar` rectangle. */
  bars: readonly { top: number; bottom: number }[];
  /** The rectangle of the bar that holds the button (`holdingBar`), if one does. Without it every bar limits the list. */
  home?: { top: number; bottom: number } | undefined;
  /** The edge of the button the list hangs from. */
  align: 'start' | 'end';
  /** The line runs right to left. */
  rtl?: boolean;
  scale?: number;
  /** The distance between the button and the list, at a scale of 1: the menu's unless given. */
  gap?: number;
}): OptionListPlacement {
  // A menu opened from a bar is drawn in that bar's stacking context, over the bars below it, and over its own bar.
  // So its own bar and the bars below it are no limit to it, and the list hangs from its button. The bars above its
  // bar, and the bars docked at the foot, still are one: the menu is no more over a status line than the text is.
  // Which bar is the button's own is the caller's to say (`holdingBar`), not found here by where the two are drawn:
  // a button in the text that has scrolled behind a docked bar is under that bar, not in it.
  const view = (viewport.y ?? 0) + viewport.height;
  const kept = home ? bars.filter((bar) => bar.bottom <= home.top + 1 || bar.bottom >= view - 1) : bars;
  const band = kept.length > 0 ? optionListBand(kept, viewport) : null;
  return placeOptionList({
    anchor: trigger,
    size,
    viewport: band ? { ...viewport, y: band.top, height: band.bottom - band.top } : viewport,
    // The option list's own rule hangs a list from the start edge, or the end edge where the line runs right to
    // left; hanging it from the other edge is asking for the other direction.
    rtl: (align === 'end') !== rtl,
    gap: gap * scale,
    gutter: EDGE_MARGIN_PX * scale,
    ...(band ? { gutterBlock: MENU_BAR_GAP_PX * scale } : {}),
  });
}
