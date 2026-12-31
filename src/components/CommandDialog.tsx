'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { ElementRef } from '../a11y/useModalSurface.js';
import { CheckIcon, SearchIcon, XIcon } from './icons.js';
import { optionListKey, optionListNavigating, optionListOptionId, type OptionListItem } from './optionListHelpers.js';
import { OptionRow, rowSeen, showRow } from './optionRow.js';
import { useModalDialog } from './useModalDialog.js';
import { useBeforePaint } from './viewport.js';

export interface CommandGroup {
  /** Part of an element id, so it holds no white space, and it is unique in the list. */
  id: string;
  /** What the rows under it are: "Go to". It names the group. */
  label: string;
  /** A group with no rows is not drawn. A row's `id` is unique across every group. */
  items: readonly OptionListItem[];
}

export interface CommandDialogProps {
  /** Whether the dialog is open. The application holds this. */
  open: boolean;
  /** Called on Escape, the close button and a press outside. Set `open` to false in it. */
  onClose: () => void;
  /** The dialog's name and the list's: "Quick find". */
  label: string;
  /** The field's name: "Search studies and pages". */
  inputLabel: string;
  placeholder?: string;
  /** The close button's name. It is the way out on a phone, which has no Escape. */
  closeLabel: string;
  /** What has been typed. The application holds it, and matches it. */
  query: string;
  onQueryChange: (query: string) => void;
  /** The rows that match, already matched and ordered. Nothing is filtered here. */
  groups: readonly CommandGroup[];
  /** A row was chosen. The application acts, and closes the dialog; with `chosen`, it puts the row in or takes it out. */
  onSelect: (id: string) => void;
  /**
   * Several rows can be chosen. A chosen one has a tick, and choosing a row calls `onSelect` and leaves the dialog open.
   * Keep a row in its place while it is put in or taken out: the next press would fall on another.
   */
  chosen?: {
    /**
     * The rows that are chosen, by `id`. The application holds them. One that is not listed is passed over. Change them
     * as `onSelect` is called, and back where the change could not be saved: what the row is by then is what is announced.
     */
    ids: ReadonlySet<string>;
    /** What a chosen row is, said after its label: "linked". */
    on: string;
    /** What another is: "not linked". */
    off: string;
  };
  /** Shown, and announced, where there are no rows. */
  empty: string;
  /**
   * The count of rows in words: "3 results". It is announced once it has stood,
   * followed by the row Enter would choose: "3 results. My work". With `chosen`,
   * how many are chosen as well: "3 rows, 13 of 100 linked". Typing changes the one
   * and choosing the other, and a change that is not in the words is not heard.
   */
  status: string;
  /**
   * The control that opens the dialog. Focus goes back to whatever held it on
   * opening, and to this where nothing did, since Safari does not focus a button
   * that is pressed, or where what did is no longer in the page or cannot take
   * it.
   */
  returnFocusRef?: ElementRef<HTMLElement>;
  /**
   * A line between the field and the rows about the list itself: that some of it is still loading, or could not be
   * loaded. It is seen with other rows listed, where a row at the end of them would not be. It is not a live region:
   * say the same in `status`, which is.
   */
  notice?: string;
  /** A line under the list saying which keys do what. It is not drawn on a narrow screen. */
  footer?: ReactNode;
  className?: string;
}

/** How long the count waits for the typing to stop, in milliseconds, as `OptionList`'s does. */
const ANNOUNCE_AFTER_MS = 500;

/**
 * A field that finds things and begins them, over the current page.
 *
 *   const trigger = useRef<HTMLButtonElement>(null);
 *
 *   <button ref={trigger} onClick={() => setOpen(true)}>Search</button>
 *   <CommandDialog open={open} onClose={() => setOpen(false)} returnFocusRef={trigger}
 *     label="Quick find" inputLabel="Search studies and pages" closeLabel="Close"
 *     query={query} onQueryChange={setQuery} groups={match(all, query)}
 *     onSelect={go} empty="Nothing found" status="3 results" />
 *
 * A native modal `<dialog>` holding a combobox and a list box of named groups.
 * Focus stays in the field. Down and Up move through the rows of every group,
 * stopping at the ends, Page Up and Page Down by eight, Enter chooses, and Home
 * and End stay the field's. The first row is the one Enter would choose until
 * the reader moves; only while they are moving does the field name a row to a
 * screen reader, as `OptionList` does, so that typing is not read over. Until
 * then the announced count carries the row Enter would choose, and a count still
 * waiting when they start is said without it.
 *
 * It matches nothing and ranks nothing: the application gives the rows that
 * match, so what is searched, and where the typed words go, stay its own.
 *
 * With `chosen` it is a picker of several: the rows chosen have a tick, Enter or
 * a press puts a row in or takes it out, and the dialog stays. The row the
 * reader is on is the one with the frame, chosen or not. What was done is
 * announced with the count: "Pilot interview, linked. 3 rows, 13 of 100 linked".
 * Where no more can be chosen the application changes nothing, and says why in
 * `notice` and in `status`.
 *
 *   <CommandDialog … chosen={{ ids: linked, on: 'linked', off: 'not linked' }}
 *     onSelect={putInOrTakeOut} status="3 rows, 13 of 100 linked" />
 *
 * Rows that are read later go after those already given. A reader who has not
 * moved is on the first row, whichever that is, and what is put before it takes
 * its place under Enter. A reader who has scrolled away from their row is left
 * where they are as rows arrive.
 *
 * Unlike `Dialog`, a press outside closes it: nothing typed here is work lost,
 * and the application has every choice as it is made.
 *
 * The keyboard shortcut that opens it is the application's.
 *
 * Styles ship in `@ekdotico/domico/styles/command-dialog.css`.
 */
export function CommandDialog({
  open,
  onClose,
  label,
  inputLabel,
  placeholder,
  closeLabel,
  query,
  onQueryChange,
  groups,
  onSelect,
  chosen,
  empty,
  status,
  returnFocusRef,
  notice,
  footer,
  className,
}: CommandDialogProps) {
  const base = useId();
  const listId = `${base}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const modal = useModalDialog(open, onClose, { initialFocusRef: inputRef, returnFocusRef });

  // The row the reader moved to, kept while it is among the rows given, and the
  // first row otherwise.
  const options = groups.flatMap((group) => group.items);
  const [cursor, setCursor] = useState<{ id: string | null; navigating: boolean; toggled?: boolean }>({ id: null, navigating: false });
  const activeId = options.some((option) => option.id === cursor.id) ? cursor.id : (options[0]?.id ?? null);

  useEffect(() => {
    if (!open) setCursor({ id: null, navigating: false });
  }, [open]);

  const look = (id: string | null) => {
    const list = listRef.current;
    return list && id != null ? rowSeen(list, list.ownerDocument.getElementById(optionListOptionId(listId, id))) : 'whole';
  };
  const show = () => {
    if (open && activeId != null && listRef.current) showRow(listRef.current, optionListOptionId(listId, activeId));
  };
  // The reader moved, or typed. A row pressed where the edge cuts it comes in by the part that was cut, and is still
  // under the finger.
  useBeforePaint(() => {
    show();
  }, [open, cursor.id, query]);
  // The rows changed, which can move theirs out of sight. It is followed as far as it showed before, and not at all
  // where they had scrolled away from it: a list that is read in parts grows under them.
  // What showed is read here, where the page still has the rows of before. A scroll is told of a frame late, which can be
  // after the rows have come.
  const order = options.map((option) => option.id).join(' ');
  const drawn = useRef({ order, activeId });
  const seen = open && order !== drawn.current.order ? look(drawn.current.activeId) : 'none';
  useBeforePaint(() => {
    if (seen === 'whole' || (seen === 'part' && look(activeId) === 'none')) show();
  }, [order]);
  useBeforePaint(() => {
    drawn.current = { order, activeId };
  });

  // One region, filled after the dialog is up and after the typing has stopped.
  // What Enter would choose goes with the count. While the arrows name the rows themselves nothing new is said, but a
  // count still waiting goes alone: the row it was about to name is one the reader has left.
  const active = options.find((option) => option.id === activeId);
  const named = active && (chosen ? `${active.label}, ${chosen.ids.has(active.id) ? chosen.on : chosen.off}` : active.label);
  // What was just put in or taken out is said first, and what stands now after it.
  const toggled = cursor.toggled && cursor.id === activeId;
  const text = !active ? empty : toggled ? `${named}. ${status}` : cursor.navigating ? null : `${status}. ${named}`;
  const [said, setSaid] = useState('');
  // Counts the choices, so that what follows one is waited for and said afresh.
  const [choices, setChoices] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!open) setSaid('');
    else if (text === null && timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = !open
      ? undefined
      : setTimeout(() => {
          timer.current = undefined;
          setSaid(text ?? status);
        }, ANNOUNCE_AFTER_MS);
  }, [open, text, status, choices]);
  useEffect(() => () => clearTimeout(timer.current), []);

  // A chosen row may leave the dialog open and change the list, as a row that loads again does. The arrows are then no
  // longer naming rows, so the outcome is announced, and the region is emptied first so the same words are said again.
  const choose = (id: string) => {
    // Of several, the reader is on the row they pressed, which no pointer has marked by touch, and the field goes on
    // naming the row the arrows are on: the reader has not left it.
    setCursor((was) => (chosen ? { id, navigating: was.navigating, toggled: true } : { id: was.id, navigating: false }));
    setSaid('');
    setChoices((n) => n + 1);
    onSelect(id);
  };

  // A press that began on the backdrop: a selection dragged out of the field ends there too.
  const pressedOutside = useRef(false);
  // Where the pointer last was. WebKit reports a move to the row a scroll has brought under a pointer at rest, and
  // that row is not the reader's: only a pointer seen somewhere else has moved.
  const pointer = useRef<string | null>(null);

  return (
    <dialog
      {...modal}
      className={['ekd-command', className].filter(Boolean).join(' ')}
      aria-label={label}
      // A press anywhere but the field would take focus out of it. What the application put in the footer to take
      // focus may have it.
      onMouseDown={(event) => {
        const target = event.target as Element;
        const control = target.closest('button, a, input, select, textarea, label, [tabindex]');
        if (target !== inputRef.current && !control?.closest('.ekd-command-footer')) event.preventDefault();
      }}
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (pressedOutside.current && event.target === event.currentTarget) onClose();
        pressedOutside.current = false;
      }}
    >
      <div className="ekd-command-bar">
        <SearchIcon className="ekd-command-glyph" size={18} />
        <input
          ref={inputRef}
          className="ekd-command-input"
          type="text"
          role="combobox"
          aria-label={inputLabel}
          aria-expanded={options.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={cursor.navigating && activeId != null ? optionListOptionId(listId, activeId) : undefined}
          placeholder={placeholder}
          value={query}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint={chosen ? 'enter' : 'go'}
          onChange={(event) => {
            setCursor({ id: null, navigating: false });
            onQueryChange(event.target.value);
          }}
          onKeyDown={(event) => {
            // Never a form round the dialog's to submit, with a row to choose or none; a composition's Enter is its own.
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault();
            const result = optionListKey(event, { options, activeId });
            const navigating = optionListNavigating(event, result, cursor.navigating);
            // Escape is the dialog's own, which the platform brings as `cancel`.
            if (!result || 'dismiss' in result) {
              if (navigating !== cursor.navigating) setCursor({ id: activeId, navigating });
              return;
            }
            event.preventDefault();
            if ('activeId' in result) setCursor({ id: result.activeId, navigating });
            // A key held down chooses nothing: not the first row as the dialog opens under it, nor a row twice.
            else if (!event.repeat) choose(result.select);
          }}
        />
        <button type="button" className="ekd-command-close" aria-label={closeLabel} onClick={onClose}>
          <XIcon size={18} />
        </button>
      </div>
      {notice != null && <p className="ekd-command-notice">{notice}</p>}
      <div
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label={label}
        aria-multiselectable={chosen ? true : undefined}
        hidden={options.length === 0}
        // Not a Tab stop: a box that scrolls is one of its own accord in Chromium and Firefox.
        tabIndex={-1}
        className="ekd-option-list-options ekd-command-list"
      >
        {groups.map((group) =>
          group.items.length === 0 ? null : (
            <div key={group.id} role="group" aria-labelledby={`${base}-group-${group.id}`}>
              <div id={`${base}-group-${group.id}`} role="presentation" className="ekd-command-group">
                {group.label}
              </div>
              {group.items.map((option) => (
                <OptionRow
                  key={option.id}
                  id={optionListOptionId(listId, option.id)}
                  role="option"
                  aria-selected={chosen ? chosen.ids.has(option.id) : option.id === activeId}
                  data-active={(chosen && option.id === activeId) || undefined}
                  icon={option.icon}
                  label={option.label}
                  detail={option.detail}
                  detailHidden={option.detailHidden}
                  meta={option.meta}
                  onPointerMove={({ clientX, clientY, pointerType }) => {
                    // A finger that trembles in a press, or begins to scroll, has not moved to the row.
                    if (pointerType === 'touch') return;
                    const at = `${clientX},${clientY}`;
                    const moved = pointer.current !== null && pointer.current !== at;
                    pointer.current = at;
                    if (moved && option.id !== activeId) setCursor({ id: option.id, navigating: false });
                  }}
                  onClick={() => choose(option.id)}
                >
                  {chosen?.ids.has(option.id) ? (
                    <span className="ekd-command-tick" aria-hidden="true">
                      <CheckIcon size={14} />
                    </span>
                  ) : null}
                </OptionRow>
              ))}
            </div>
          ),
        )}
      </div>
      {options.length === 0 && <p className="ekd-option-list-empty">{empty}</p>}
      {footer != null && <div className="ekd-command-footer">{footer}</div>}
      <span className="ekd-option-list-announce" role="status">
        {said}
      </span>
    </dialog>
  );
}
