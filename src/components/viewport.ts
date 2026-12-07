/**
 * What the components that place a box share about the viewport. Internal.
 *
 * The menu's list was kept inside the viewport here, by moving it sideways; it is now placed by
 * `placeMenu` (`menuPlacement.ts`), which also chooses the side, so what is left is the layout effect and the
 * margin.
 */

import { useEffect, useLayoutEffect } from 'react';

// The layout effect, so a box is placed before it is painted and the page is
// never one frame too wide. On the server there is no layout and React 18
// warns about the hook there, so the plain effect stands in, and does nothing.
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** The least distance kept between a box and the viewport's edge, in CSS pixels. `--sp-4`. */
export const EDGE_MARGIN_PX = 16;
