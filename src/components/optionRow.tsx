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
  children,
  ...row
}: Omit<HTMLAttributes<HTMLDivElement>, 'className'> & {
  icon?: ReactNode;
  label: ReactNode;
  detail?: string;
  detailInName?: boolean;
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
        <span className="ekd-option-detail" aria-hidden={detailInName ? undefined : true}>
          {detail}
        </span>
      )}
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
  if (!row || !list.contains(row)) return;
  const frame = list.getBoundingClientRect();
  const at = row.getBoundingClientRect();
  if (at.top < frame.top) list.scrollTop -= frame.top - at.top;
  else if (at.bottom > frame.bottom) list.scrollTop += at.bottom - frame.bottom;
}
