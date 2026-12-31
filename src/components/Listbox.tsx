'use client';

import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { describedBy, errorId, hintId, FieldShell, type FieldProps } from './Field.js';
import { CheckIcon, ChevronDownIcon } from './icons.js';
import { placeMenu } from './menuPlacement.js';
import { optionListKey, optionListOptionId } from './optionListHelpers.js';
import { keepRow, OptionRow, showRow } from './optionRow.js';
import { holdingBar, PAGE_BAR } from './pageBar.js';
import { QuietTriggerFace } from './QuietTrigger.js';
import { useBeforePaint } from './viewport.js';

/**
 * A button that shows the chosen value and opens a list of options.
 *
 *   <Listbox
 *     label="Language"
 *     value={language}
 *     onChange={setLanguage}
 *     options={[{ value: 'el', label: 'Greek' }, { value: 'en', label: 'English' }]}
 *   />
 *
 *   // In a toolbar: the value drawn as its glyph, the name in a tooltip.
 *   <Tooltip content="Line style">
 *     <Listbox label="Line style" labelHidden variant="quiet" valueAs="icon" … />
 *   </Tooltip>
 *
 * Which control. In a form, use `Select`. In a toolbar or a panel such as the
 * inspector, use `Listbox`: for instance for a value drawn as a glyph, a glyph
 * beside each option, or a box the height of the line it sits in. `Select` is
 * the platform's own, with the phone's picker, the form value and `required`.
 *
 * The quiet form is words among words, a `QuietTrigger`: its value wraps, and a
 * word with no break in it breaks. The field and compact forms hold one line.
 *
 * It is modelled on the Authoring Practices' select-only combobox:`role="combobox"` on
 * the button, `role="listbox"` on the list, and focus stays on the button
 * while `aria-activedescendant` names the highlighted option. Down, Up, Enter
 * and Space open it at the chosen option, Home and End at the first and last.
 * Open, Down, Up, Page Up, Page Down, Home and End move and do not wrap;
 * Enter, Space and Alt+Up choose; Escape closes and is kept from a dialog or a
 * panel around it; Tab closes without choosing and goes on. Typing moves to
 * the option that starts with what was typed, opening the list if it is
 * closed, and the same letter again goes round the matches. Nothing is chosen
 * by typing alone.
 *
 * `aria-selected` marks the chosen option, which has a tick; the highlighted
 * one has the option list's frame and wash. The highlight follows its option
 * when the options change; if that option goes, or can no longer be chosen,
 * the highlight moves to the chosen one, else the first that can be.
 *
 * Controlled. The application holds `value`; `onChange` is called when a
 * different option is chosen. It submits nothing with a form.
 *
 * The list is a manual popover in the top layer, so a dialog or a scrolling
 * panel does not clip it. It opens under the button where it fits and above
 * where it does not, clear of every `data-page-bar`, and is placed again when
 * anything scrolls or the window changes size. It is as wide as its longest
 * option, and never narrower than the button.
 *
 * Styles ship in `@ekdotico/domico/styles/listbox.css`, with `form.css` for the
 * field and its label.
 */

/** How long a pause ends the word being typed. */
const TYPEAHEAD_MS = 500;
/** The prototype's distance between the button and the list. */
const GAP_PX = 4;

export interface ListboxOption {
  value: string;
  /** The option in words: what is typed to reach it, and what a screen reader hears. */
  label: string;
  /** A glyph before the words, hidden from a screen reader. */
  icon?: ReactNode;
  disabled?: boolean;
}

export type ListboxProps = Omit<FieldProps, 'label'> &
  Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    // The form attributes are left out: a `Listbox` submits nothing with a form.
    'value' | 'onChange' | 'children' | 'type' | 'role' | 'name' | 'form' | 'formAction' | 'formEncType' | 'formMethod' | 'formNoValidate' | 'formTarget'
  > & {
    /** The name of the box and of its list. */
    label: string;
    /** Takes the label off the page. The name stays. */
    labelHidden?: boolean;
    options: readonly ListboxOption[];
    value: string;
    onChange: (value: string) => void;
    /** `field` is a form field; `compact` a small box; `quiet` the words alone, for a toolbar. */
    variant?: 'field' | 'compact' | 'quiet';
    /** `icon` draws the chosen option as its glyph alone, where it has one. */
    valueAs?: 'icon';
  };

/** The dress of the button, by variant. The quiet one is `QuietTrigger`'s. */
const DRESS = { field: 'ekd-field-input ekd-listbox', compact: 'ekd-listbox', quiet: 'ekd-quiet-trigger' } as const;

export const Listbox = forwardRef<HTMLButtonElement, ListboxProps>(function Listbox(
  {
    label,
    labelHidden,
    hint,
    error,
    options,
    value,
    onChange,
    variant = 'field',
    valueAs,
    id,
    className,
    disabled,
    onClick,
    onKeyDown,
    onKeyUp,
    onBlur,
    'aria-describedby': describedby,
    ...rest
  },
  ref,
) {
  const ownId = useId();
  const fieldId = id ?? ownId;
  const listId = `${fieldId}-list`;
  // By place and not by value: a value may hold a space, which an id may not.
  const optionId = (index: number) => optionListOptionId(listId, String(index));

  const buttonRef = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => buttonRef.current!, []);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // The highlighted option, by value and not by place: the options may change under an open list.
  const [highlighted, setHighlighted] = useState<string>();
  const typed = useRef('');
  const forget = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(forget.current), []);

  const chosen = options.findIndex((option) => option.value === value);
  const current = options[chosen];
  // The options the keys can reach, as the option list's key rules take them.
  const reachable = options.flatMap((option, index) => (option.disabled ? [] : [{ id: String(index), label: option.label }]));
  const first = Number(reachable[0]?.id ?? -1);
  const last = Number(reachable.at(-1)?.id ?? -1);
  const start = current && !current.disabled ? chosen : first;
  // An option that has gone, or can no longer be chosen, hands the highlight to the chosen one, else the first that
  // can be; where none can, there is none.
  const held = options.findIndex((option) => option.value === highlighted && !option.disabled);
  const active = held >= 0 ? held : start;
  const setActive = (index: number) => setHighlighted(options[index]?.value);

  const openAt = (index: number) => {
    setActive(index);
    setOpen(true);
  };
  const close = () => {
    clearTimeout(forget.current);
    typed.current = '';
    setOpen(false);
  };
  const choose = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    close();
    if (option.value !== value) onChange(option.value);
  };

  // The option that starts with what has been typed. One letter, or the same one again, goes on from the highlighted
  // option; a longer word may stay on it.
  const match = (letter: string, from: number) => {
    clearTimeout(forget.current);
    typed.current += letter.toLocaleLowerCase();
    forget.current = setTimeout(() => (typed.current = ''), TYPEAHEAD_MS);
    const word = typed.current;
    const repeated = [...word].every((c) => c === word[0]);
    const wanted = repeated ? word[0]! : word;
    const base = from < 0 ? 0 : from + (repeated ? 1 : 0);
    for (let step = 0; step < options.length; step++) {
      const index = (base + step) % options.length;
      const option = options[index]!;
      if (!option.disabled && option.label.toLocaleLowerCase().startsWith(wanted)) return index;
    }
    return -1;
  };

  const keys = (event: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.ctrlKey || event.metaKey) return;
    const { key, altKey } = event;
    // A space is a letter only inside a word already begun.
    if (key.length === 1 && !altKey && (key !== ' ' || typed.current !== '')) {
      event.preventDefault();
      const to = match(key, open ? active : chosen);
      if (!open) openAt(to < 0 ? start : to);
      else if (to >= 0) setActive(to);
      return;
    }
    if (!open) {
      if (altKey && key !== 'ArrowDown') return;
      const opens = key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ';
      if (!opens && key !== 'Home' && key !== 'End') return;
      event.preventDefault();
      openAt(key === 'Home' ? first : key === 'End' ? last : start);
      return;
    }
    if (key === 'Tab') return close();
    if (key === ' ' || (key === 'ArrowUp' && altKey)) {
      event.preventDefault();
      return choose(active);
    }
    // Focus stays on the box while the list is open, so a toolbar around it does not move on.
    if ((key === 'ArrowLeft' || key === 'ArrowRight') && !altKey) return event.preventDefault();
    if ((key === 'Home' || key === 'End') && !altKey) {
      event.preventDefault();
      return setActive(key === 'Home' ? first : last);
    }
    // With nothing highlighted, Enter would press the button and shut the list.
    if (key === 'Enter' && active < 0) return event.preventDefault();
    const result = optionListKey(event, { options: reachable, activeId: String(active) });
    if (!result) return;
    event.preventDefault();
    if ('activeId' in result) setActive(Number(result.activeId));
    else if ('select' in result) choose(Number(result.select));
    else {
      // The list's Escape and not the dialog's or the panel's: one press closes one thing.
      event.stopPropagation();
      close();
    }
  };

  // Where the list goes, written to the element so a scroll places it again without a render.
  const place = (event?: Event) => {
    const box = boxRef.current;
    const button = buttonRef.current;
    const list = listRef.current;
    // The list's own scrolling moves nothing.
    if (!box || !button || !list || (event?.target instanceof Node && box.contains(event.target))) return;
    const view = box.ownerDocument.defaultView;
    const root = box.ownerDocument.documentElement;
    const style = view?.getComputedStyle(box);
    const visual = view?.visualViewport;
    const trigger = button.getBoundingClientRect();
    const scrolled = list.scrollTop;
    // Found in the document and not by `active`: a listener's `place` is the one from the render that opened.
    const keep = keepRow(list, list.querySelector('[data-active]'));
    box.style.maxBlockSize = '';
    box.style.minInlineSize = `${trigger.width}px`;
    const size = box.getBoundingClientRect();
    const placed = placeMenu({
      trigger,
      size: { width: size.width, height: size.height },
      viewport: visual
        ? { x: visual.offsetLeft, y: visual.offsetTop, width: visual.width, height: visual.height }
        : { x: 0, y: 0, width: root.clientWidth, height: root.clientHeight },
      bars: [...box.ownerDocument.querySelectorAll(PAGE_BAR)]
        .map((bar) => bar.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0),
      home: holdingBar(button),
      align: 'start',
      rtl: style?.direction === 'rtl',
      scale: Number.parseFloat(style?.getPropertyValue('--scale') ?? '') || 1,
      gap: GAP_PX,
    });
    box.style.left = `${placed.x}px`;
    box.style.top = `${placed.y}px`;
    box.style.maxBlockSize = placed.maxHeight == null ? '' : `${placed.maxHeight}px`;
    box.dataset.placement = placed.placement;
    list.scrollTop = scrolled;
    keep();
  };

  // Before paint: into the top layer where there is one, and into place.
  useBeforePaint(() => {
    const box = boxRef.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!box) return;
    const popover = typeof box.showPopover === 'function';
    if (!open) {
      delete box.dataset.placement;
      if (popover && box.matches(':popover-open')) box.hidePopover?.();
      return;
    }
    if (popover && !box.matches(':popover-open')) box.showPopover?.();
    place();
    // The label, the hint and the message are what can move the box without a scroll or a resize.
  }, [open, options, labelHidden, hint, error]);

  useBeforePaint(() => {
    if (open && active >= 0 && listRef.current) showRow(listRef.current, optionId(active));
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const button = buttonRef.current;
    const onLabel = (target: EventTarget | null) =>
      target instanceof Node && [...(button?.labels ?? [])].some((l) => l.contains(target));
    const onPointerDown = (event: Event) => {
      const target = event.target as Node;
      if (boxRef.current?.contains(target) || button?.contains(target) || onLabel(target)) return;
      close();
    };
    // A press on the box's own label presses the box: without this, focus leaves first, which closes the list, and
    // the press then opens it again.
    const onMouseDown = (event: Event) => {
      if (onLabel(event.target)) event.preventDefault();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('resize', place);
    // Captured: a container's scroll does not bubble, and it moves the button as the page's does.
    window.addEventListener('scroll', place, { capture: true, passive: true });
    const visual = window.visualViewport;
    visual?.addEventListener('resize', place);
    visual?.addEventListener('scroll', place);
    // These are attached after paint: a scroll since the list was placed would be heard by nobody.
    place();
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, { capture: true });
      visual?.removeEventListener('resize', place);
      visual?.removeEventListener('scroll', place);
    };
    // `place` and `close` read refs and set state, so the ones from this render do not go stale.
  }, [open]);

  const shell = !labelHidden || hint != null || error != null;
  const shown =
    current == null ? null : valueAs === 'icon' && current.icon != null ? (
      <>
        <span className="ekd-listbox-glyph" aria-hidden="true">
          {current.icon}
        </span>
        <span className="sr-only">{current.label}</span>
      </>
    ) : (
      current.label
    );
  const own = shell ? undefined : className;
  const control = (
    <>
      {/* One element whatever the variant, so that focus and the ref outlast a change of it. */}
      <button
        {...rest}
        ref={buttonRef}
        id={fieldId}
        type="button"
        role="combobox"
        className={[DRESS[variant], own].filter(Boolean).join(' ')}
        data-variant={variant === 'field' ? undefined : variant}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-label={shell ? undefined : label}
        aria-invalid={error != null || undefined}
        aria-describedby={describedBy(hint != null && hintId(fieldId), error != null && errorId(fieldId), describedby)}
        onClick={(event) => {
          onClick?.(event);
          if (event.defaultPrevented) return;
          // Some engines give a pressed button no focus, and the keys are the box's.
          buttonRef.current?.focus();
          if (open) close();
          else openAt(start);
        }}
        onKeyDown={keys}
        onKeyUp={(event) => {
          onKeyUp?.(event);
          // An engine that presses a button on the release of Space would undo what the key's descent did.
          if (event.key === ' ') event.preventDefault();
        }}
        onBlur={(event) => {
          onBlur?.(event);
          close();
        }}
      >
        {variant === 'quiet' ? (
          <QuietTriggerFace>{shown}</QuietTriggerFace>
        ) : (
          <>
            <span className="ekd-listbox-value">{shown}</span>
            <ChevronDownIcon size={variant === 'field' ? 16 : 14} className="ekd-listbox-chevron" />
          </>
        )}
      </button>
      <div
        // The attribute as a string, which React 18 writes as given.
        {...{ popover: 'manual' }}
        ref={boxRef}
        className="ekd-option-list ekd-listbox-list"
        data-open={open || undefined}
        // A press does not move focus off the box.
        onPointerDown={(event) => event.preventDefault()}
        onMouseDown={(event) => event.preventDefault()}
      >
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={label}
          tabIndex={-1}
          className="ekd-option-list-options"
        >
          {options.map((option, index) => (
            <OptionRow
              key={option.value}
              id={optionId(index)}
              role="option"
              aria-selected={index === chosen}
              aria-disabled={option.disabled || undefined}
              data-active={(open && index === active) || undefined}
              icon={option.icon}
              label={option.label}
              onPointerMove={() => {
                if (!option.disabled && index !== active) setActive(index);
              }}
              onClick={() => choose(index)}
            >
              {index === chosen ? (
                <span className="ekd-listbox-tick" aria-hidden="true">
                  <CheckIcon size={14} />
                </span>
              ) : null}
            </OptionRow>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <FieldShell
      id={fieldId}
      label={label}
      labelHidden={labelHidden}
      hint={hint}
      error={error}
      className={className}
      bareClass={shell ? undefined : 'ekd-listbox-bare'}
    >
      {control}
    </FieldShell>
  );
});
