import { createContext } from 'react';

/**
 * The side a tooltip opens on where its own `placement` is not given: set by a `Toolbar` that is given
 * `tooltipPlacement`, so the tooltip of every tool in the row, and the one an icon-only `Button` draws for itself, opens
 * where the row asks. Internal, and in a file of its own so that `Tooltip` and `Toolbar` share it.
 */
export const TooltipPlacementContext = createContext<'top' | 'bottom' | undefined>(undefined);
