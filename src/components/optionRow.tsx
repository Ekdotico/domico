/**
 * One row of a list of options, and the scrolling that keeps a row in sight.
 * Internal: `OptionList` and `Listbox` draw the same rows, so a row is written
 * once. What a row means (which attribute marks it, what a press does) is the
 * caller's.
 */

import type { HTMLAttributes, ReactNode } from 'react';

export function OptionRow({
  icon,
  label,
  detail,
  detailInName = true,
  detailHidden,
  meta,
  children,
  ...row
}: Omit<HTMLAttributes<HTMLDivElement>, 'className'> & {
  icon?: ReactNode;
  label: ReactNode;
  detail?: string;
  detailInName?: boolean;
  detailHidden?: boolean;
  meta?: ReactNode;
}) {
  return (
    <div {...row} className="ekd-option">
      {icon != null && (
        <span className="ekd-option-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="ekd-option-label">{label}</span>
      {detail != null && (
        <span className={detailHidden ? 'sr-only' : 'ekd-option-detail'} aria-hidden={detailInName ? undefined : true}>
          {detail}
        </span>
      )}
      {meta != null && <span className="ekd-option-meta">{meta}</span>}
      {children}
    </div>
  );
}

/**
 * The row into view, by the list's own scroll position and not
 * `scrollIntoView`, which would scroll the page under the reader as well.
 */
export function showRow(list: HTMLElement, id: string) {
  const row = list.ownerDocument.getElementById(id);
  if (row && list.contains(row)) bringIn(list, row);
}

function bringIn(list: HTMLElement, row: Element) {
  const frame = list.getBoundingClientRect();
  const at = row.getBoundingClientRect();
  if (at.top < frame.top) list.scrollTop -= frame.top - at.top;
  else if (at.bottom > frame.bottom) list.scrollTop += at.bottom - frame.bottom;
}

/**
 * Called before a list is placed again, and what it returns after. A placement
 * may leave the list less room and keeps its scroll position, so the highlighted
 * or focused row could be left cut off: a row that showed, wholly or in part, is
 * brought wholly into view. One a person has scrolled the list away from is left
 * where they put it.
 */
export function keepRow(list: HTMLElement, row: Element | null) {
  return row && rowSeen(list, row) !== 'none' ? () => bringIn(list, row) : () => {};
}

/** How much of a row the list shows. To a pixel: a scroll position rounds, and the next row's edge can round into the frame. */
export function rowSeen(list: HTMLElement, row: Element | null): 'whole' | 'part' | 'none' {
  if (!row || !list.contains(row)) return 'none';
  const frame = list.getBoundingClientRect();
  const at = row.getBoundingClientRect();
  if (at.top >= frame.top - 1 && at.bottom <= frame.bottom + 1) return 'whole';
  return at.bottom > frame.top + 1 && at.top < frame.bottom - 1 ? 'part' : 'none';
}
