'use client';

import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from 'react';
import { addDays, addMonths, FIRST_DAY, formatDate, fromIso, isoOf, LAST_DAY, longDate, parseDate } from './dateText.js';
import { describedBy, errorId, hintId, FieldShell, type FieldProps } from './Field.js';
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from './icons.js';
import { placeMenu } from './menuPlacement.js';
import { useBeforePaint } from './viewport.js';

/**
 * A field for one calendar date: typed, or picked from a month grid.
 *
 *   <DateField
 *     id="consent-date"
 *     name="capturedAt"
 *     label="Date signed"
 *     defaultValue="2026-12-26"
 *     max="2026-12-26"
 *     pickerLabel="Choose the date signed"
 *     previousMonthLabel="Previous month"
 *     nextMonthLabel="Next month"
 *     invalidMessage="Enter a date on or before today, such as 26 December 2026."
 *     error={fault.capturedAt}
 *   />
 *
 * It takes and gives what `<input type="date">` does, an ISO `YYYY-MM-DD` string
 * or `''`: `defaultValue`, or `value` with `onChange`; `min`, `max`, `name`,
 * `required`, `disabled`, `readOnly`, inside a plain `<form>`. What differs is
 * that it looks the same in every browser and writes the date in words,
 * "26 December 2026", in the `locale` it is given (`en-GB` unless told).
 *
 * **What is submitted.** A hidden input carries `name`, with the ISO day. Text
 * that names no day is submitted as it was typed, so a server that validates
 * says what is wrong with it and nothing is silently dropped. Where
 * `invalidMessage` is given, such text, and a day outside `min` to `max`, also
 * make the field invalid to the browser, which holds a form without
 * `noValidate` back as the native control does. A `value` or `defaultValue`
 * that is not ISO is read as typed text is: what names a day becomes that day,
 * and what names none is shown and sent as it stands.
 *
 * **Before the script.** What is typed into a server-rendered field before React
 * attaches is taken up when it does. Until then, and with no script at all, the
 * typed text is not sent: the form carries the value the server rendered.
 *
 * **Typing.** See `parseDate`: ISO, figures in the locale's order with a
 * four-figure year, or the month in words. The text is rewritten in the long
 * form when the field is left.
 *
 * **The calendar** follows the Authoring Practices' date picker dialog. The
 * button beside the field opens it and is named `pickerLabel`, with the chosen
 * date after it, which is what a screen reader hears when a date is picked and
 * focus returns there. In the grid, the arrows move by a day and a week, Home
 * and End go to the Monday and the Sunday, Page Up and Page Down move by a
 * month, and with Shift by a year; Enter and Space choose; Escape closes. The
 * week starts on Monday.
 *
 * It is a native `<dialog>` opened with `showModal()`, so it stands in the top
 * layer, over a `Dialog` the field is in, with the page inert behind it. From
 * 760px it opens under the field, or over it where there is no room; narrower,
 * in the middle of the window over a scrim. A press outside closes it.
 *
 * Every word is the application's but the names of months and days, which are
 * the platform's for the locale.
 *
 * Styles ship in `@ekdotico/domico/styles/date-field.css`, with `form.css` for
 * the field and its label.
 */

/** The distance between the field and the calendar. */
const GAP_PX = 4;
/** Below this width the calendar stands in the middle of the window: the package's narrow breakpoint. */
const NARROW_PX = 760;
/** A Monday, from which the names of the week are read. */
const MONDAY = '2026-01-05';

export type DateFieldProps = FieldProps &
  Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max' | 'placeholder' | 'aria-invalid' | 'children'
  > & {
    /** The chosen day, `YYYY-MM-DD`, or `''`. Give it with `onChange` to control the field. */
    value?: string;
    /** The day the field starts with, follows while untouched, and returns to when its form is reset. */
    defaultValue?: string;
    /** Called with the day, or `''` while the text names none. */
    onChange?: (value: string) => void;
    /** The first and the last day that can be chosen, `YYYY-MM-DD`. */
    min?: string;
    max?: string;
    /** The name of the button that opens the calendar, and of the calendar. */
    pickerLabel: string;
    previousMonthLabel: string;
    nextMonthLabel: string;
    /** What the browser says of text that names no day, or a day outside `min` to `max`. */
    invalidMessage?: string;
    /** The language and order the date is written and read in. */
    locale?: string;
    /** Keeps the label for a screen reader and takes it off the page, where what is round the field already says it. */
    labelHidden?: boolean;
  };

export const DateField = forwardRef<HTMLInputElement, DateFieldProps>(function DateField(
  {
    label,
    labelHidden,
    hint,
    error,
    id,
    className,
    name,
    form,
    value,
    defaultValue = '',
    onChange,
    min,
    max,
    pickerLabel,
    previousMonthLabel,
    nextMonthLabel,
    invalidMessage,
    locale = 'en-GB',
    disabled,
    readOnly,
    onBlur,
    'aria-describedby': describedby,
    ...input
  },
  ref,
) {
  const ownId = useId();
  const fieldId = id ?? ownId;
  const monthId = `${fieldId}-month`;

  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => inputRef.current!, []);
  const rowRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // What the person made of the field. `null` while it is untouched, when it follows `defaultValue`, as a native one does.
  const [own, setOwn] = useState<string | null>(null);
  // The string the field was last given or set to: an ISO day, `''`, or a server's text that is neither.
  const given = value ?? own ?? defaultValue;
  const parsed = parseDate(given, locale);
  const chosen = parsed ?? '';
  // What the person has typed and not left yet, or left and that names no day. `null`: the chosen day, written out.
  const [draft, setDraft] = useState<string | null>(null);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (draft != null && (parseDate(draft, locale) ?? '') !== (value == null ? value : (parseDate(value, locale) ?? value))) setDraft(null);
  }
  const read = draft == null ? parsed : parseDate(draft, locale);
  // A bound that names no day is no bound, as in the native control.
  const first = min && fromIso(min) ? min : FIRST_DAY;
  const last = max && fromIso(max) ? max : LAST_DAY;
  const outside = (iso: string) => iso < first || iso > last;
  const inRange = (iso: string) => (iso < first ? first : iso > last ? last : iso);
  const unread = read == null ? (draft ?? given) : null;
  const unfit = read == null || (read !== '' && outside(read));

  const set = (next: string) => {
    setOwn(next);
    // Against the unreadable text itself where there is one, so that clearing the field drops it.
    if (next !== (parsed ?? given)) onChange?.(next);
  };
  const take = (text: string) => {
    setDraft(text.trim() === '' ? null : text);
    set(parseDate(text, locale) ?? '');
  };

  // Text typed before React attached is in the field and in no state. An untouched field's value is its default.
  useBeforePaint(() => {
    const node = inputRef.current!;
    if (node.value !== node.defaultValue) take(node.value);
  }, []);

  useEffect(() => {
    inputRef.current?.setCustomValidity(unfit && invalidMessage ? invalidMessage : '');
  }, [unfit, invalidMessage]);

  // A reset of the form puts a native field back, and so this one.
  useEffect(() => {
    const owner = inputRef.current?.form;
    if (!owner) return;
    let later: ReturnType<typeof setTimeout>;
    // A task later, so that a handler further on has had its chance to cancel the reset.
    const reset = (event: Event) => {
      later = setTimeout(() => {
        if (event.defaultPrevented) return;
        setDraft(null);
        // Untouched again, so whichever `defaultValue` there is by now or comes next: a form action brings one.
        setOwn(null);
      });
    };
    owner.addEventListener('reset', reset);
    return () => {
      clearTimeout(later);
      owner.removeEventListener('reset', reset);
    };
  }, [form]);

  const [open, setOpen] = useState(false);
  // The day the grid's one tab stop is on. Its month is the month shown.
  const [cursor, setCursor] = useState(MONDAY);
  const follow = useRef(false);

  const openCalendar = () => {
    const now = new Date();
    const today = isoOf(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
    setCursor(inRange(read && fromIso(read) ? read : today));
    follow.current = true;
    setOpen(true);
  };
  const close = () => setOpen(false);
  // A field that stops taking a date while its calendar is open closes it.
  if (open && (disabled || readOnly)) close();
  const choose = (iso: string) => {
    if (disabled || readOnly || outside(iso)) return;
    setDraft(null);
    set(iso);
    close();
  };

  // Beside the field where the window is wide; the stylesheet's middle of the window where it is not.
  const place = (event?: Event) => {
    const dialog = dialogRef.current;
    const row = rowRef.current;
    // The calendar's own scrolling moves nothing.
    if (!dialog || !row || (event?.target instanceof Node && dialog.contains(event.target))) return;
    const view = dialog.ownerDocument.defaultView;
    const root = dialog.ownerDocument.documentElement;
    const scrolled = dialog.scrollTop;
    delete dialog.dataset.placement;
    dialog.style.left = dialog.style.top = dialog.style.maxBlockSize = '';
    if (!view || view.innerWidth < NARROW_PX) return;
    const size = dialog.getBoundingClientRect();
    const style = view.getComputedStyle(dialog);
    const visual = view.visualViewport;
    const placed = placeMenu({
      trigger: row.getBoundingClientRect(),
      size: { width: size.width, height: size.height },
      viewport: visual
        ? { x: visual.offsetLeft, y: visual.offsetTop, width: visual.width, height: visual.height }
        : { x: 0, y: 0, width: root.clientWidth, height: root.clientHeight },
      // A modal dialog stands over every bar of the page.
      bars: [],
      align: 'start',
      rtl: style.direction === 'rtl',
      scale: Number.parseFloat(style.getPropertyValue('--scale') ?? '') || 1,
      gap: GAP_PX,
    });
    dialog.style.left = `${placed.x}px`;
    dialog.style.top = `${placed.y}px`;
    dialog.style.maxBlockSize = placed.maxHeight == null ? '' : `${placed.maxHeight}px`;
    dialog.dataset.placement = placed.placement;
    dialog.scrollTop = scrolled;
  };

  useBeforePaint(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;
    const doc = dialog.ownerDocument;
    if (!dialog.open) dialog.showModal();
    place();
    const view = doc.defaultView;
    view?.addEventListener('resize', place);
    view?.addEventListener('scroll', place, { capture: true, passive: true });
    const visual = view?.visualViewport;
    visual?.addEventListener('resize', place);
    visual?.addEventListener('scroll', place);
    return () => {
      view?.removeEventListener('resize', place);
      view?.removeEventListener('scroll', place, { capture: true });
      visual?.removeEventListener('resize', place);
      visual?.removeEventListener('scroll', place);
      if (dialog.open) dialog.close();
      // Not every engine gives focus back, and one that gives a pressed button no focus would give it to the body.
      const active = doc.activeElement;
      if (!active || active === doc.body || dialog.contains(active)) triggerRef.current?.focus();
    };
  }, [open]);

  useBeforePaint(() => {
    if (!open || !follow.current) return;
    follow.current = false;
    dialogRef.current?.querySelector<HTMLButtonElement>(`[data-date="${cursor}"]`)?.focus();
  }, [open, cursor]);

  const keys = (event: KeyboardEvent<HTMLTableElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const rtl = event.currentTarget.ownerDocument.defaultView?.getComputedStyle(event.currentTarget).direction === 'rtl';
    const fromMonday = (fromIso(cursor)!.getUTCDay() + 6) % 7;
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(cursor, rtl ? 1 : -1),
      ArrowRight: () => addDays(cursor, rtl ? -1 : 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      Home: () => addDays(cursor, -fromMonday),
      End: () => addDays(cursor, 6 - fromMonday),
      PageUp: () => addMonths(cursor, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(cursor, event.shiftKey ? 12 : 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const to = inRange(move());
    if (to === cursor) return;
    follow.current = true;
    setCursor(to);
  };

  const firstOfMonth = `${cursor.slice(0, 8)}01`;
  const lead = (fromIso(firstOfMonth)!.getUTCDay() + 6) % 7;
  const noEarlier = cursor.slice(0, 7) <= first.slice(0, 7);
  const noLater = cursor.slice(0, 7) >= last.slice(0, 7);
  const step = (months: number) => setCursor(inRange(addMonths(cursor, months)));
  const now = new Date();
  const today = isoOf(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));

  return (
    <FieldShell id={fieldId} label={label} labelHidden={labelHidden} hint={hint} error={error} className={className}>
      <div ref={rowRef} className="ekd-field-row">
        <input
          autoComplete="off"
          spellCheck={false}
          {...input}
          ref={inputRef}
          type="text"
          id={fieldId}
          form={form}
          className="ekd-field-input"
          value={draft ?? unread ?? longDate(chosen, locale)}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={error != null || undefined}
          aria-describedby={describedBy(hint != null && hintId(fieldId), error != null && errorId(fieldId), describedby)}
          onChange={(event) => take(event.target.value)}
          onBlur={(event) => {
            if (draft != null && parseDate(draft, locale) != null) setDraft(null);
            onBlur?.(event);
          }}
        />
        {readOnly ? null : (
          <button
            ref={triggerRef}
            type="button"
            className="ekd-field-toggle ekd-date-trigger"
            aria-label={read && fromIso(read) ? `${pickerLabel}, ${longDate(read, locale)}` : pickerLabel}
            aria-haspopup="dialog"
            aria-expanded={open}
            disabled={disabled}
            onClick={(event) => {
              // Safari gives a pressed button no focus, and the platform gives focus back to what had it: a
              // `Dialog` round the field, and not this button.
              event.currentTarget.focus();
              openCalendar();
            }}
          >
            <CalendarIcon />
          </button>
        )}
      </div>
      {name != null ? (
        <input type="hidden" name={name} form={form} disabled={disabled} value={unread ?? chosen} />
      ) : null}
      <dialog
        ref={dialogRef}
        className="ekd-date-dialog"
        aria-label={pickerLabel}
        // Its events stop here: a `Dialog` round the field must not take its Escape or its closing for its own.
        onCancel={(event) => {
          event.preventDefault();
          event.stopPropagation();
          close();
        }}
        onClose={(event) => {
          event.stopPropagation();
          // Closed by the platform. A close this component made, of a dialog it has since shown again, leaves it open.
          if (!event.currentTarget.open) close();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') event.stopPropagation();
        }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const box = event.currentTarget.getBoundingClientRect();
          const { clientX: x, clientY: y } = event;
          // The backdrop's presses land on the dialog too, from outside its box.
          if (x < box.left || x > box.right || y < box.top || y > box.bottom) close();
        }}
      >
        {open ? (
          <>
            <div className="ekd-date-header">
              <button
                type="button"
                className="ekd-date-nav"
                aria-label={previousMonthLabel}
                aria-disabled={noEarlier || undefined}
                onClick={(event) => {
                  // Not every engine focuses a pressed button, and the next key should be the button's.
                  event.currentTarget.focus();
                  if (!noEarlier) step(-1);
                }}
              >
                <ChevronLeftIcon />
              </button>
              <h2 id={monthId} className="ekd-date-month" aria-live="polite">
                {formatDate(cursor, locale, { month: 'long', year: 'numeric' })}
              </h2>
              <button
                type="button"
                className="ekd-date-nav"
                aria-label={nextMonthLabel}
                aria-disabled={noLater || undefined}
                onClick={(event) => {
                  event.currentTarget.focus();
                  if (!noLater) step(1);
                }}
              >
                <ChevronRightIcon />
              </button>
            </div>
            <table role="grid" className="ekd-date-grid" aria-labelledby={monthId} onKeyDown={keys}>
              <thead>
                <tr>
                  {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                    <th key={n} scope="col" abbr={formatDate(addDays(MONDAY, n), locale, { weekday: 'long' })}>
                      {formatDate(addDays(MONDAY, n), locale, { weekday: 'short' })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {/* Six weeks whatever the month, so the box does not change height under the pointer; the days of
                    the months either side fill it, faint, and are out of the keys' way. */}
                {[0, 1, 2, 3, 4, 5].map((week) => (
                  <tr key={week}>
                    {[0, 1, 2, 3, 4, 5, 6].map((n) => {
                      const offset = week * 7 + n - lead;
                      const iso = addDays(firstOfMonth, offset);
                      // Past the last day of 9999 there is no day, and the cell is empty.
                      if (addDays(iso, -offset) !== firstOfMonth) return <td key={n} />;
                      // Keyed by the day, so that another month is another button, and focus moving to it is heard.
                      const beside = iso.slice(0, 7) !== cursor.slice(0, 7);
                      return (
                        <td key={iso} aria-selected={iso === read}>
                          <button
                            type="button"
                            className="ekd-date-day"
                            data-date={iso}
                            data-beside={beside || undefined}
                            tabIndex={iso === cursor ? 0 : -1}
                            aria-label={formatDate(iso, locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                            aria-current={iso === today ? 'date' : undefined}
                            aria-disabled={outside(iso) || undefined}
                            onClick={() => choose(iso)}
                          >
                            {Number(iso.slice(8))}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}
      </dialog>
    </FieldShell>
  );
});
