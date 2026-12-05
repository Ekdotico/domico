/**
 * The attribute an application writes once on each bar it keeps over its content: a top bar, a sticky row, a status
 * line. `Tooltip` and `OptionList` read every element that carries it and keep clear of it, so no call names a bar.
 * Internal, and in a file of its own so that a client component and a helper can share it.
 */
export const PAGE_BAR = '[data-page-bar]';
