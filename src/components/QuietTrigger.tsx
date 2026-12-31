'use client';

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { ChevronDownIcon } from './icons.js';

/**
 * A value among words that opens the control it is changed with.
 *
 *   <QuietTrigger aria-label="12 January 2027, due date of task 4" onClick={edit}>
 *     12 January 2027
 *   </QuietTrigger>
 *
 * It is the button of a quiet `Listbox`, for a value that no list holds: a date
 * that opens a field, a set that opens a dialog. The two stand on one line as
 * one control: the words in the type of whatever holds them, a chevron after
 * them, and a line under both on hover and while it is open.
 *
 * A native `<button>`, 24px high at the least and 44px by touch or in a window
 * under 760px wide. Its words begin where text beside it begins, so it needs no
 * `edge`. They wrap, and a word with no break in it breaks.
 *
 * It opens nothing itself. Where what it opens stands beside it, give it
 * `aria-expanded`, which turns the chevron and keeps the line; where that is a
 * dialog, `aria-haspopup="dialog"`. A choice from a list is `Listbox` with
 * `variant="quiet"`, and an action that shows no value is `Button`.
 *
 * With `aria-disabled` it is greyed and shows no chevron, as with `disabled`, but
 * the chevron's space is kept, so nothing beside it moves, and it keeps its place
 * in the Tab order. The press still arrives, and is yours to pass over.
 *
 * Styles ship in `@ekdotico/domico/styles/quiet-trigger.css`, and in
 * `listbox.css`, whose quiet box is this.
 */
export type QuietTriggerProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** The value in words. Where there is none, say so: "No due date". */
  children?: ReactNode;
};

/** What the button holds. Internal: a quiet `Listbox` draws it in its own button, which stays one element whatever its `variant`. */
export const QuietTriggerFace = ({ children }: { children?: ReactNode }) => (
  <>
    <span className="ekd-quiet-trigger-words">{children}</span>
    <ChevronDownIcon size={14} className="ekd-quiet-trigger-chevron" />
  </>
);

export const QuietTrigger = forwardRef<HTMLButtonElement, QuietTriggerProps>(function QuietTrigger(
  { children, className, type = 'button', ...rest },
  ref,
) {
  return (
    <button {...rest} ref={ref} type={type} className={['ekd-quiet-trigger', className].filter(Boolean).join(' ')}>
      <QuietTriggerFace>{children}</QuietTriggerFace>
    </button>
  );
});
