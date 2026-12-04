'use client';

import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { describedBy } from './Field.js';
import { useBeforePaint } from './viewport.js';

/**
 * A short explanation of one control or one mark, shown on hover and on focus.
 *
 *   <Tooltip content="This document was created without provenance recording and cannot be sealed.">
 *     Not recorded
 *   </Tooltip>
 *
 *   <Tooltip content="Opens the list of past versions">
 *     <Button variant="quiet">History</Button>
 *   </Tooltip>
 *
 *   <Tooltip content={<>Bold <Kbd keys={['mod', 'B']} /></>} avoid={['[data-topbar]']}>
 *     <ToggleButton label="Bold" aria-keyshortcuts={shortcutKeys(['mod', 'B'])} … />
 *   </Tooltip>
 *
 * WCAG 2.2 SC 1.4.13 asks three things of content that appears on hover or
 * focus, and each is a decision here:
 *
 * - Dismissible. Escape hides it without moving the pointer or focus, and it
 *   stays hidden until the pointer or focus arrives again. The key is taken
 *   only while the tooltip is showing, and is then kept from an enclosing
 *   dialog, so the first Escape hides the tooltip and the second closes the
 *   dialog. A press on the trigger, a scroll and a blur hide it as well.
 * - Hoverable. The pointer can move onto the tip: the tip is inside the
 *   element the pointer is tracked on, the gap to the trigger is bridged, and
 *   the tooltip closes 120ms after the pointer leaves, so crossing the gap
 *   does not close it.
 * - Persistent. It stays until the pointer leaves, focus leaves, or Escape.
 *   Nothing times it out.
 *
 * When it opens. A mouse opens it after 350ms, so it does not flash up under a
 * pointer crossing a toolbar. Keyboard focus opens it at once, and only where
 * the browser would draw a focus ring: a control pressed with a mouse keeps
 * focus afterwards, and a tooltip that opened on that focus would sit over the
 * page until the reader pressed somewhere else. A touch never opens it by
 * hover; a text trigger takes a press instead (below).
 *
 * Where it is drawn. In the top layer, as a manual popover, in viewport
 * coordinates the component writes: so no ancestor's `overflow` clips it, no
 * stacking context stands over it, and a transformed ancestor does not move it.
 * A browser without the Popover API draws it `position: fixed` in the page,
 * which is clear of an `overflow` clip but not of a stacking context, and the
 * component then sets the offset of whatever contains the fixed box.
 *
 * Which side. It is centred on the trigger and opens on `placement`'s side,
 * and on the other side where it does not fit there: where the box would leave
 * the viewport, or touch a bar named in `avoid`. `avoid` is a list of CSS
 * selectors for the bars the page keeps over its content (a top bar, a sticky
 * row, a status line); each match is measured at every opening, and the tip
 * keeps 8px away from it. Where it fits on neither side it opens below. It is
 * moved sideways to stay inside the viewport, and is never wider than the
 * viewport less a margin, so it adds no horizontal scroll at 320 CSS pixels
 * (SC 1.4.10). The side it took is `data-placement` on the wrapper.
 *
 * The content is tied to the trigger by `aria-describedby`, so it is read with
 * the control whether or not it is showing, and it is `role="tooltip"`. It is
 * text, and a key hint (`Kbd`) may stand in it: a link or a button inside it
 * could not be reached by the keyboard, and `ekdotico-check a11y` reports one.
 * A key hint is hidden from a screen reader, which hears the shortcut from
 * `aria-keyshortcuts` on the control instead.
 *
 * The trigger has to take focus, or the tooltip does not exist for a keyboard.
 * Pass one element that does — a `Button`, a link — and it is described in
 * place. Pass text and the package renders the trigger: a button, because a
 * mark such as "Not recorded" is not otherwise a Tab stop. A press on that
 * button pins the tooltip open and a second press puts it away, which is what
 * a touch has in place of a hover; a press anywhere else hides it too. An
 * element of the application's own keeps its own press and is not given this.
 *
 * Pointer events, for the delay and for the kind of pointer: the hover of a
 * touch is not a hover. A pinned tooltip is held by the press, not by the
 * pointer's end.
 *
 * Closed, the content is not laid out, so it widens nothing.
 *
 * Styles ship in `@ekdotico/domico/styles/tooltip.css`.
 */

/** How long a mouse rests on the trigger before the tooltip opens, in milliseconds. */
export const TOOLTIP_OPEN_MS = 350;
/** How long after the pointer leaves the trigger and the tip the tooltip closes. */
export const TOOLTIP_CLOSE_MS = 120;

// Lengths, in CSS pixels at an interface scale of 1: the gap between the trigger and the tip, and the least distance
// the tip keeps from the viewport's edge and from a bar. The stylesheet's bridge is the gap, and a guard holds the two.
const GAP = 6;
const MARGIN = 8;

type Side = 'top' | 'bottom';

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Which side the tip opens on, and where. Pure: the rectangles are the caller's, so it is tested with no layout.
 * `trigger` and `tip` are rectangles in viewport coordinates, `bars` the rectangles to keep clear of, `view` the
 * viewport's width and height. The tip is centred on the trigger and moved sideways to stay inside, and opens on
 * `placement` where it fits, else on the other side, else below.
 */
export function placeTooltip({
  trigger,
  tip,
  bars,
  view,
  placement,
  gap = GAP,
  margin = MARGIN,
}: {
  trigger: Box;
  tip: { width: number; height: number };
  bars: readonly Box[];
  view: { width: number; height: number };
  placement: Side;
  gap?: number;
  margin?: number;
}): { x: number; y: number; placement: Side } {
  const centre = (trigger.left + trigger.right) / 2 - tip.width / 2;
  const x = Math.max(margin, Math.min(centre, view.width - tip.width - margin));
  const fits = (side: Side) => {
    const top = side === 'bottom' ? trigger.bottom + gap : trigger.top - gap - tip.height;
    const bottom = top + tip.height;
    if (top < margin || bottom > view.height - margin) return false;
    return !bars.some(
      (bar) => bar.bottom > top - margin && bar.top < bottom + margin && bar.right > x - margin && bar.left < x + tip.width + margin,
    );
  };
  const order: Side[] = placement === 'bottom' ? ['bottom', 'top'] : ['top', 'bottom'];
  const side = order.find(fits) ?? 'bottom';
  const y = side === 'bottom' ? trigger.bottom + gap : trigger.top - gap - tip.height;
  return { x, y, placement: side };
}

export function Tooltip({
  content,
  children,
  placement = 'bottom',
  avoid,
  id,
  className,
}: {
  /** The explanation. Text, and a `Kbd` beside it for a shortcut, with no control inside. */
  content: ReactNode;
  /** One focusable element to describe, or the text of a trigger the package renders. */
  children: ReactNode;
  /** Which side of the trigger the tooltip opens on, where it fits. */
  placement?: Side;
  /**
   * CSS selectors for the bars the page keeps over its content: a top bar, a sticky row, a status line. The tip
   * stays clear of every element they match, and opens on the other side where it would touch one.
   */
  avoid?: readonly string[];
  id?: string;
  className?: string;
}) {
  const ownId = useId();
  const tipId = id ?? ownId;
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const contentRef = useRef<HTMLSpanElement>(null);

  // Three ways it is held open, and one way it is put away.
  const held = useRef({ hover: false, focus: false, pinned: false });
  const [active, setActive] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [side, setSide] = useState<Side>(placement);
  const open = active && !dismissed;
  // The two timers of a mouse: the wait before it opens and the wait before it closes. The component's own, cleared
  // on every path that settles the question, and on unmount.
  const timers = useRef<{ open?: ReturnType<typeof setTimeout>; close?: ReturnType<typeof setTimeout> }>({});
  const clearTimers = () => {
    clearTimeout(timers.current.open);
    clearTimeout(timers.current.close);
    timers.current = {};
  };
  useEffect(() => clearTimers, []);

  const hold = (patch: Partial<typeof held.current>) => {
    Object.assign(held.current, patch);
    setActive(held.current.hover || held.current.focus || held.current.pinned);
    // Arriving again, by any route, is what brings a dismissed tooltip back.
    if (patch.hover || patch.focus || patch.pinned) setDismissed(false);
  };
  // Put away at once, by whatever route: nothing holds it open, and nothing is waiting to open it.
  const close = () => {
    clearTimers();
    held.current = { hover: false, focus: false, pinned: false };
    setActive(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      clearTimers();
      held.current.pinned = false;
      setDismissed(true);
    };
    // A press elsewhere releases a pinned tooltip. A touch leaves no hover to
    // end and, in some engines, moves no focus, so nothing else would.
    const onPointerDown = (event: Event) => {
      if (event.target instanceof Node && wrapperRef.current?.contains(event.target)) return;
      hold({ pinned: false });
    };
    // Any scroll, of the page or of a container the trigger is in: it moved the trigger from under the tip, and
    // scroll events do not bubble, so they are caught on the way down.
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && contentRef.current?.contains(event.target)) return;
      close();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll, { capture: true });
    };
    // `hold` and `close` read refs and set state, so the ones from this render do not go stale.
  }, [open]);

  // Into the top layer and into place, before paint, each time it is shown. The sticky bars are measured now, since a
  // bar that is on screen when the tooltip opens is the one it must clear.
  useBeforePaint(() => {
    const box = contentRef.current as (HTMLSpanElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!box) return;
    const popover = typeof box.showPopover === 'function';
    if (!open) {
      if (popover && box.matches(':popover-open')) box.hidePopover?.();
      return;
    }
    if (popover && !box.matches(':popover-open')) box.showPopover?.();
    const view = box.ownerDocument.defaultView;
    const root = box.ownerDocument.documentElement;
    const scale = Number.parseFloat(view?.getComputedStyle(box).getPropertyValue('--scale') ?? '') || 1;
    // Where a box at 0,0 lands is the containing block's own offset: the viewport's in the top layer, a transformed
    // ancestor's where the Popover API is missing. Written back so the measure is the box's own.
    box.style.left = '0px';
    box.style.top = '0px';
    const origin = box.getBoundingClientRect();
    const anchor = wrapperRef.current!.getBoundingClientRect();
    const bars: Box[] = [];
    for (const selector of avoid ?? []) {
      for (const bar of box.ownerDocument.querySelectorAll(selector)) {
        const r = bar.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) bars.push(r);
      }
    }
    const placed = placeTooltip({
      trigger: anchor,
      tip: { width: origin.width, height: origin.height },
      bars,
      view: { width: root.clientWidth, height: view?.innerHeight ?? root.clientHeight },
      placement,
      gap: GAP * scale,
      margin: MARGIN * scale,
    });
    box.style.left = `${placed.x - origin.left}px`;
    box.style.top = `${placed.y - origin.top}px`;
    setSide(placed.placement);
  }, [open, content, placement, avoid?.join('\n')]);

  const trigger = isValidElement(children) ? (
    cloneElement(children as ReactElement<{ 'aria-describedby'?: string }>, {
      'aria-describedby': describedBy(
        (children as ReactElement<{ 'aria-describedby'?: string }>).props['aria-describedby'],
        tipId,
      ),
    })
  ) : (
    <button
      type="button"
      className="ekd-tooltip-trigger"
      aria-describedby={tipId}
      onClick={() => {
        // The first press pins it open and the second puts it away, as Escape
        // does. Decided on the pin and not on whether it is showing: a hover
        // can open it just before the press, so by the time the press
        // arrives the tooltip may already be up, and a press that closed
        // whatever was showing would close it on the tap that opened it.
        if (held.current.pinned) {
          held.current.pinned = false;
          setDismissed(true);
        } else {
          hold({ pinned: true });
        }
      }}
    >
      {children}
    </button>
  );

  return (
    <span
      ref={wrapperRef}
      className={['ekd-tooltip', className].filter(Boolean).join(' ')}
      data-open={open || undefined}
      data-placement={open ? side : placement}
      onPointerEnter={(event) => {
        // A touch has no hover; its press is the text trigger's own.
        if (event.pointerType === 'touch') return;
        // Back from the gap, or onto the tip: it was open and was about to close, and stays.
        if (timers.current.close) {
          clearTimeout(timers.current.close);
          timers.current.close = undefined;
          return;
        }
        if (held.current.hover || timers.current.open) return;
        timers.current.open = setTimeout(() => {
          timers.current.open = undefined;
          hold({ hover: true });
        }, TOOLTIP_OPEN_MS);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'touch') return;
        // Gone before it opened: it never does.
        clearTimeout(timers.current.open);
        timers.current.open = undefined;
        if (!held.current.hover) return;
        clearTimeout(timers.current.close);
        timers.current.close = setTimeout(() => {
          timers.current.close = undefined;
          hold({ hover: false });
        }, TOOLTIP_CLOSE_MS);
      }}
      onPointerDown={(event) => {
        // A press on the control puts the tip away, as the hover is over. The package's own trigger keeps its press
        // for pinning, and a press on the tip is the reader reaching it.
        const target = event.target as Element;
        if (target.closest('.ekd-tooltip-trigger') || contentRef.current?.contains(target)) return;
        close();
      }}
      onFocus={(event) => {
        if (event.target.matches(':focus-visible')) hold({ focus: true });
      }}
      onBlur={() => close()}
    >
      {trigger}
      <span
        ref={contentRef}
        id={tipId}
        role="tooltip"
        // Written as a string, which React 18 passes on as given; it is not in its types until 19.
        {...{ popover: 'manual' }}
        className="ekd-tooltip-content"
      >
        {content}
      </span>
    </span>
  );
}
