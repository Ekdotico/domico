'use client';

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Button, type ButtonIcon, type ButtonSize, type ButtonVariant } from './Button.js';
import { CheckIcon, ChevronDownIcon } from './icons.js';
import { placeMenu } from './menuPlacement.js';
import { keepRow } from './optionRow.js';
import { holdingBar, PAGE_BAR } from './pageBar.js';
import { useBeforePaint } from './viewport.js';

/**
 * A button that opens a list of actions, and where it helps, of choices.
 *
 *   <MenuButton
 *     label="Table"
 *     items={[
 *       { label: 'Add row above', onSelect: addRowAbove },
 *       { label: 'Add row below', onSelect: addRowBelow },
 *       { label: 'Delete row', onSelect: deleteRow, separatorBefore: true },
 *       { label: 'Split cell', onSelect: splitCell, disabled: !canSplit },
 *     ]}
 *   />
 *
 *   <MenuButton
 *     label="Sort by"
 *     align="end"
 *     items={[
 *       { label: 'Title', icon: TextIcon, choice: 'radio', checked: sort === 'title', onSelect: () => setSort('title') },
 *       { label: 'Edited', icon: ClockIcon, choice: 'radio', checked: sort === 'edited', onSelect: () => setSort('edited') },
 *     ]}
 *   />
 *
 * The WAI-ARIA menu button pattern, and the one place in the package that
 * claims `role="menu"`. The role is a promise about the keyboard, and this
 * keeps it:
 *
 * - On the button, Enter, Space and Down open the list with focus on the first
 *   action (on the chosen one where the list holds a choice), and Up opens it
 *   with focus on the last.
 * - In the list, Down and Up move and wrap at the ends, and Home and End go to
 *   the first and the last. Enter or Space runs the action.
 * - Escape closes the list and returns focus to the button. So does running an
 *   action, before the action runs, so a dialog the action opens returns focus
 *   to the button when it closes.
 * - Tab closes the list and moves on. A press outside closes it.
 *
 * It does not find an action by its first letter. Nine actions are few enough
 * to walk; add it if a menu grows past a screen.
 *
 * **Actions first.** A menu closes on every activation. An item that is a
 * choice, `choice: 'radio'` or `'checkbox'` with `checked`, is a
 * `menuitemradio` or a `menuitemcheckbox` with `aria-checked`, and is drawn
 * with the frame and wash of a chosen row and a check at its end, so it is not
 * told by colour alone; the menu still closes when it is chosen. A value chosen
 * from a list of many is a `Select`, and a setting a reader compares against
 * the page is a disclosure, as the appearance control is.
 *
 * `disabled` on an action keeps it in the list, and able to take focus, with
 * `aria-disabled`: the list is then the same list every time, and a screen
 * reader hears that the action exists and is unavailable. An action that never
 * applies in this place is left out of `items`.
 *
 * The button is `Button`, `secondary` unless `variant` says otherwise, with a
 * chevron after its label; its other attributes pass through. Where the label
 * is an icon alone, give the button its name with `aria-label`. While the list
 * is open the button takes the wash.
 *
 * Closed, the list is not laid out. Open, it hangs from the button's start
 * edge, or its end edge with `align="end"`, under it where it fits and above
 * it where it does not, and where it fits on neither it takes the side with
 * more room and scrolls. It stays inside the window and clear of every
 * element the page marks `data-page-bar` (a top bar, a status line), by the
 * rules the option list keeps (`placeOptionList`). It is placed when it opens
 * and again when the window is resized; it moves with the button when the page
 * scrolls, and is not placed again.
 *
 * Styles ship in `@ekdotico/domico/styles/menu.css`, and the button's in
 * `styles/button.css`.
 */
export interface MenuButtonItem {
  /** The action, as a verb and what it acts on: "Delete row". */
  label: ReactNode;
  /** Runs after the list has closed and focus is back on the button. */
  onSelect: () => void;
  /** Shown, and able to take focus, but not run. */
  disabled?: boolean;
  /** Draws a hairline above this action, where a new group starts. */
  separatorBefore?: boolean;
  /** An icon component, drawn at 14px before the label (the prototype's box). A picture of the action, hidden from a screen reader. */
  icon?: ButtonIcon;
  /** The item is a choice, not an action: one of several (`radio`) or a setting that is on or off (`checkbox`). */
  choice?: 'radio' | 'checkbox';
  /** For a choice: whether it is the chosen one, or is on. */
  checked?: boolean;
}

/**
 * The button's words, or an icon alone. With words, `label` is what the actions act on and an `icon` stands before
 * it. With `iconOnly` the `icon` is the button, `label` is a string and names it (`aria-label`) and is its tooltip,
 * and the chevron is not drawn.
 */
type MenuTrigger =
  | { iconOnly: true; icon: ButtonIcon; label: string }
  | { iconOnly?: false; icon?: ButtonIcon; label: ReactNode };

export function MenuButton({
  label,
  icon,
  iconOnly,
  items,
  variant = 'secondary',
  size,
  align = 'start',
  className,
  id,
  onClick,
  onKeyDown,
  ...button
}: Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'type' | 'children' | 'aria-haspopup' | 'aria-expanded' | 'aria-controls' | 'aria-disabled' | 'aria-busy'
> &
  MenuTrigger & {
    items: readonly MenuButtonItem[];
    variant?: ButtonVariant;
    size?: ButtonSize;
    /** The edge of the button the list hangs from. The list's start edge by default. */
    align?: 'start' | 'end';
  }) {
  // The prototype's icon-only menu trigger is the small square with an icon it asks for at 18 and draws at 15.75, so
  // the 16px glyph, where a small button's own icon is 14 (its labelled form asks for 16 and draws 14). Kept here, and
  // not in `Button`, so no other small icon-only button changes.
  const triggerIcon = useMemo<ButtonIcon | undefined>(() => {
    if (!icon || !iconOnly || size !== 'small') return icon;
    const Icon = icon;
    return (props) => <Icon {...props} size={16} />;
  }, [icon, iconOnly, size]);
  const ownId = useId();
  const buttonId = id ?? ownId;
  const listId = `${buttonId}-menu`;
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Which action takes focus when the list opens.
  const enterAt = useRef<'first' | 'last'>('first');
  const [open, setOpen] = useState(false);

  // The button that opens the list: the one that says it does. An icon-only button has a tooltip's wrapper round it,
  // so it is not the wrapper's child.
  const trigger = () => wrapperRef.current?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
  const actions = () => [...(listRef.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') ?? [])];
  // What the button has besides its words: the ids, the variant and size, what it discloses, and what a press and
  // Down and Up do. Written once for the two forms of it.
  const trigger_ = {
    ...button,
    id: buttonId,
    // The shape of Button's props wants one variant at a time with an edge or none; a menu button never has an edge.
    variant: variant as 'quiet',
    size,
    'aria-haspopup': 'menu' as const,
    'aria-expanded': open,
    'aria-controls': listId,
    onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
      onClick?.(event);
      if (event.defaultPrevented) return;
      if (open) close(false);
      else show('first');
    },
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
      onKeyDown?.(event);
      if (event.defaultPrevented) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        show(event.key === 'ArrowUp' ? 'last' : 'first');
      }
    },
  };

  const show = (at: 'first' | 'last') => {
    enterAt.current = at;
    setOpen(true);
  };
  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) trigger()?.focus();
  };

  // Where the list goes: the side with room, kept in the window, clear of the bars. Written to the element and not
  // through React, so a resize or a scroll places it again without a render.
  const place = (event?: Event) => {
    const list = listRef.current;
    const wrapper = wrapperRef.current;
    const from = trigger();
    // The list's own scrolling moves nothing.
    if (!list || !wrapper || !from || (event?.target instanceof Node && list.contains(event.target))) return;
    const view = list.ownerDocument.defaultView;
    const root = list.ownerDocument.documentElement;
    const scale = Number.parseFloat(view?.getComputedStyle(list).getPropertyValue('--scale') ?? '') || 1;
    const rtl = view?.getComputedStyle(list).direction === 'rtl';
    const visual = view?.visualViewport;
    const viewport = visual
      ? { x: visual.offsetLeft, y: visual.offsetTop, width: visual.width, height: visual.height }
      : { x: 0, y: 0, width: root.clientWidth, height: root.clientHeight };
    // Measured as the stylesheet draws it, without the place or the height the last placement gave it.
    const scrolled = list.scrollTop;
    const keep = keepRow(list, list.ownerDocument.activeElement);
    list.style.left = '';
    list.style.right = '';
    list.style.top = '';
    list.style.maxBlockSize = '';
    const size = list.getBoundingClientRect();
    const bars = [...list.ownerDocument.querySelectorAll(PAGE_BAR)]
      .map((bar) => bar.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
    const placed = placeMenu({
      trigger: from.getBoundingClientRect(),
      size: { width: size.width, height: size.height },
      viewport,
      bars,
      home: holdingBar(from),
      align,
      rtl,
      scale,
    });
    // The list is absolute inside the wrapper, so it moves with the button; the offsets are the wrapper's.
    const origin = wrapper.getBoundingClientRect();
    // `right` is the stylesheet's start edge in a right-to-left line (`inset-inline-start`), and a box with `left`,
    // `right` and a width is over-constrained, in which case that line ignores `left`: so `right` is taken away first,
    // and the list stands where it was put in either direction.
    list.style.right = 'auto';
    list.style.left = `${placed.x - origin.left}px`;
    list.style.top = `${placed.y - origin.top}px`;
    list.style.maxBlockSize = placed.maxHeight == null ? '' : `${placed.maxHeight}px`;
    list.dataset.placement = placed.placement;
    list.scrollTop = scrolled;
    keep();
  };

  // The closed list is inert, and not while it is open: for as long as an engine that holds the drawing of its exit
  // still draws it (the stylesheet's `display` transition), a screen reader's cursor cannot reach it and Tab does not
  // land in it. Set through the DOM, as `NavDrawer` sets it, and not as a prop: React 18 and 19 read `inert`
  // differently. Before the layout effect below, which moves focus into the list.
  useBeforePaint(() => {
    listRef.current?.toggleAttribute('inert', !open);
  }, [open]);

  // Before paint: the list is placed, then focus moves into it, so it is
  // never seen in the wrong place or with focus still on the button.
  useBeforePaint(() => {
    if (!open || !listRef.current) return;
    place();
    const list = actions();
    const chosen = list.find((action) => action.getAttribute('aria-checked') === 'true');
    (chosen ?? (enterAt.current === 'last' ? list[list.length - 1] : list[0]))?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: Event) => {
      if (event.target instanceof Node && wrapperRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', place);
    // Captured: a container's scroll does not bubble, and it moves the button as the page's does.
    window.addEventListener('scroll', place, { capture: true, passive: true });
    // These are attached after paint: a scroll since the list was placed would be heard by nobody.
    place();
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, { capture: true });
    };
    // `place` reads the latest props through the render it was made in, and the effect runs again when `open` does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, align]);

  const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const list = actions();
    const at = list.indexOf(event.target as HTMLButtonElement);
    let next: HTMLButtonElement | undefined;
    switch (event.key) {
      case 'ArrowDown':
        next = list[(at + 1) % list.length];
        break;
      case 'ArrowUp':
        next = list[(at - 1 + list.length) % list.length];
        break;
      case 'Home':
        next = list[0];
        break;
      case 'End':
        next = list[list.length - 1];
        break;
      case 'Escape':
        // The list's, and not an enclosing dialog's: one press closes one thing.
        event.preventDefault();
        event.stopPropagation();
        close(true);
        return;
      case 'Tab':
        // Not prevented. Focus moves on from here, and the list goes.
        setOpen(false);
        return;
      default:
        return;
    }
    event.preventDefault();
    // Kept from a toolbar the menu sits in, which has its own use for Home and End.
    event.stopPropagation();
    next?.focus();
  };

  return (
    <span
      ref={wrapperRef}
      className={['ekd-menu', className].filter(Boolean).join(' ')}
      data-open={open || undefined}
      onBlur={(event) => {
        // Focus that went to something outside the button and the list. Where
        // it went nowhere there is no related target, and that is not taken
        // for leaving: an engine that does not focus a button on a press
        // reports exactly that between the press and the click on an action,
        // and closing then would take the action away from under the pointer.
        const to = event.relatedTarget;
        if (to instanceof Node && !wrapperRef.current?.contains(to)) setOpen(false);
      }}
    >
      {/* An icon alone is `Button`'s own icon-only form: named by `label`, which its tooltip repeats on hover and on
          keyboard focus (and which closes when the list opens), and drawn with no chevron. With words the button is
          the words after the icon, if there is one, and the chevron. */}
      {iconOnly ? (
        <Button {...trigger_} icon={triggerIcon as ButtonIcon} label={label as string} />
      ) : (
        <Button {...trigger_} icon={icon}>
          {label}
          <ChevronDownIcon />
        </Button>
      )}
      <div
        ref={listRef}
        id={listId}
        role="menu"
        aria-labelledby={buttonId}
        className="ekd-menu-list"
        data-align={align}
        onKeyDown={onListKeyDown}
      >
        {items.map((item, index) => {
          const Icon = item.icon;
          const role = item.choice === 'radio' ? 'menuitemradio' : item.choice === 'checkbox' ? 'menuitemcheckbox' : 'menuitem';
          return [
            item.separatorBefore && index > 0 ? (
              <div key={`separator-${index}`} role="separator" className="ekd-menu-separator" />
            ) : null,
            <button
              key={index}
              type="button"
              role={role}
              tabIndex={-1}
              className="ekd-menu-item"
              aria-checked={item.choice ? Boolean(item.checked) : undefined}
              aria-disabled={item.disabled || undefined}
              onClick={() => {
                if (item.disabled) return;
                close(true);
                item.onSelect();
              }}
            >
              {Icon || item.choice ? (
                <>
                  {Icon ? (
                    <span className="ekd-menu-icon">
                      <Icon size={14} />
                    </span>
                  ) : null}
                  <span className="ekd-menu-label">{item.label}</span>
                  {/* Drawn for every choice and hidden where it is not chosen, so the list is as wide whichever is. */}
                  {item.choice ? <CheckIcon size={16} className="ekd-menu-check" /> : null}
                </>
              ) : (
                item.label
              )}
            </button>,
          ];
        })}
      </div>
    </span>
  );
}
