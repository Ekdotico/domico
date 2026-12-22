'use client';

import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useContext,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { describedBy } from './Field.js';
import { TooltipPlacementContext } from './tooltipPlacement.js';
import { useBeforePaint } from './viewport.js';
import { PAGE_BAR } from './pageBar.js';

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
 *   <Tooltip content={<>Bold<Kbd shortcut="b" /></>}>
 *     <ToggleButton label="Bold" aria-keyshortcuts={shortcutAria('b')} … />
 *   </Tooltip>
 *
 * WCAG 2.2 SC 1.4.13 asks three things of content that appears on hover or
 * focus, and each is a decision here:
 *
 * - Dismissible. Escape hides it without moving the pointer or focus, and it
 *   stays hidden until the pointer or focus arrives again. The key is taken
 *   only while the tooltip is showing, and is then kept from an enclosing
 *   dialog or toolbar, so the first Escape hides the tooltip and the second
 *   reaches what is behind it. A press on the trigger, a blur, and the trigger
 *   opening something (`aria-expanded` becoming true) hide it as well, and it
 *   does not open while the trigger says `aria-expanded="true"`.
 * - Hoverable. The pointer can move onto the tip: the tip is inside the
 *   element the pointer is tracked on, the gap to the trigger is bridged, and
 *   the tooltip closes 120ms after the pointer leaves, so crossing the gap
 *   does not close it.
 * - Persistent. It stays until the pointer leaves, focus leaves, or Escape.
 *   Nothing times it out, and a scroll does not end what keyboard focus
 *   holds: the tip is placed again beside its trigger. A scroll ends what the
 *   pointer alone holds, because the trigger has moved from under it, and what
 *   focus holds once its trigger has left the window or the container that
 *   scrolled.
 *
 * When it opens. A mouse opens it after 350ms, so it does not flash up under a
 * pointer crossing a toolbar. Keyboard focus opens it at once, and only where
 * the browser would draw a focus ring: a control pressed with a mouse keeps
 * focus afterwards, and a tooltip that opened on that focus would sit over the
 * page until the reader pressed somewhere else. A touch never opens it by
 * hover; a text trigger takes a press instead (below).
 *
 * A finger held on a button with no words on it, for 500ms, shows its tooltip:
 * such a button has no other way to say its name to someone who touches.
 * Lifting the finger then does not press the button, the context menu and a
 * text selection do not open over it, and the next touch elsewhere closes the
 * tooltip. While the name is up, the next press on the button presses it,
 * however long it is held. A finger that moves more than 10px is scrolling,
 * and nothing happens.
 *
 * Which controls. A button, a `role="button"`, a link drawn as one
 * (`ButtonLink`) or a segment of a segmented `RadioGroup` whose name is not written on it: no word is drawn there. A
 * drawing, an image, a single letter and a count are not words, and two
 * letters in a row are one. Words are passed over only where they are hidden
 * by `display: none`, `visibility: hidden`, `aria-hidden`, the `.sr-only`
 * class or an absolute box one pixel wide. Hidden any other way (`opacity: 0`,
 * `font-size: 0`, a width of nothing, a `clip-path` alone) they still count,
 * and such a control gets no long press. Such a link gives up the phone's own
 * link menu (open in a new tab, copy the link) on touch. A control with words
 * keeps the platform's long press, as does a plain link and a field. A mouse,
 * a pen and the keyboard are as they were.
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
 * the viewport, or touch a bar the page keeps over its content. A bar is any
 * element that carries `data-page-bar` (a top bar, a sticky row, a status
 * line), which the application writes once where the bar is drawn; each is
 * measured at every opening, and the tip keeps 8px away from it. Where it fits
 * on neither side it takes the side with more room and is held inside the
 * window by the margin. A tip taller than the window is not handled: a
 * tooltip is a short line. It is moved sideways to stay inside the viewport,
 * and is never wider than the viewport less a margin, so it adds no horizontal
 * scroll at 320 CSS pixels (SC 1.4.10). The side it took is `data-placement`
 * on the wrapper.
 *
 * The content is tied to the trigger by `aria-describedby`, so it is read with
 * the control whether or not it is showing, and it is `role="tooltip"`, except
 * where it is only the trigger's own name (an icon-only button's label, a
 * toggle's), which would be read twice: that one is a visual label and is not
 * tied. A tooltip with more than the name stays tied. It is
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

// The long press. How long the finger rests before the tooltip shows; how far it may stray, in CSS pixels, before it is
// taken for a scroll; and how long after it lifts a click is still the lift's own. Not every engine sends a click after
// a long press, and a later one (a screen reader's activation sends a click alone) must not be taken for it.
const PRESS_MS = 500;
const PRESS_SLOP = 10;
const LIFT_MS = 400;
// What can take a long press: a button, and a segment of a segmented `RadioGroup`, whose name is not written on it
// either when it is a drawing alone. The stylesheet names the same four.
const PRESSABLE = 'button, [role="button"], .ekd-button, .ekd-segment';
// What is drawn in a control and is not its words.
const PICTURE = 'svg, img, [role="img"], [aria-hidden="true"], .sr-only';
// A word: two letters in a row, a letter and the vowel sign that rides on it, or one character of a script whose words
// are written with one.
const WORD = /\p{L}[\p{L}\p{Mc}]|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/** The ways a stylesheet keeps a box and what is in it on the page and out of sight. */
const outOfSight = (style: CSSStyleDeclaration) =>
  // The screen-reader-only box of a stylesheet that is not this package's.
  (style.position === 'absolute' && style.width === '1px') ||
  parseFloat(style.opacity) === 0 ||
  (parseFloat(style.width) === 0 && /hidden|clip/.test(`${style.overflow} ${style.overflowX}`)) ||
  // Every side in by half or more, which leaves nothing. A side left out of that may leave words to be read.
  /^inset\((50|100)%( (50|100)%){0,3}\)$/.test(style.clipPath);

/**
 * Whether a control's name is not written on it, which is what a long press is for: no word is drawn there. Read from
 * the page and not from the props, since an application wraps controls of its own and a stylesheet can hide a button's
 * words in a narrow window. Words a stylesheet draws itself, in `::before` or `::after`, are not seen.
 */
function wordless(control: Element): boolean {
  const view = control.ownerDocument.defaultView;
  // A row not yet shown hides every word in it: only what the control itself hides counts.
  const unseen = view?.getComputedStyle(control).visibility === 'hidden';
  let drawn = '';
  const read = (node: Node) => {
    // Letters at no size are not drawn, and an element inside may give its own a size again.
    if (node.nodeType === 3 && node.parentElement && parseFloat(view?.getComputedStyle(node.parentElement).fontSize ?? '') !== 0) {
      drawn += node.nodeValue;
    }
    if (node.nodeType !== 1) return;
    const element = node as Element;
    if (element !== control) {
      if (element.matches(PICTURE)) return;
      const style = view?.getComputedStyle(element);
      if (style && (style.display === 'none' || (!unseen && style.visibility === 'hidden') || outOfSight(style))) return;
    }
    element.childNodes.forEach(read);
  };
  read(control);
  return !WORD.test(drawn);
}

/** Whether a control is still there to be pressed: `click()` reaches one a page has since hidden or taken out. */
const stillThere = (control: HTMLElement) =>
  control.isConnected &&
  !control.matches(':disabled') &&
  // Both names of the one option: browsers took the second later.
  control.checkVisibility?.({ checkVisibilityCSS: true, visibilityProperty: true }) !== false;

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
 * `placement` where it fits, else on the other side. Where it fits on neither it takes the side with more room, below
 * on a tie, and is held inside the window by the margin; a tip taller than the window is held at the top margin.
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
  const at = (side: Side) => (side === 'bottom' ? trigger.bottom + gap : trigger.top - gap - tip.height);
  const fits = (side: Side) => {
    const top = at(side);
    const bottom = top + tip.height;
    if (top < margin || bottom > view.height - margin) return false;
    return !bars.some(
      (bar) => bar.bottom > top - margin && bar.top < bottom + margin && bar.right > x - margin && bar.left < x + tip.width + margin,
    );
  };
  const order: Side[] = placement === 'bottom' ? ['bottom', 'top'] : ['top', 'bottom'];
  const fitting = order.find(fits);
  if (fitting) return { x, y: at(fitting), placement: fitting };
  // Neither side has room: the one with more, below on a tie, and held inside the window so none of it is out of reach.
  const roomBelow = view.height - margin - (trigger.bottom + gap);
  const roomAbove = trigger.top - gap - margin;
  const side: Side = roomBelow >= roomAbove ? 'bottom' : 'top';
  const y = Math.max(margin, Math.min(at(side), view.height - margin - tip.height));
  return { x, y, placement: side };
}

/**
 * The nearest ancestor that is drawn in the top layer, an open popover or a modal dialog, or null. An engine that
 * does not know one of the two pseudo-classes throws on the selector, and has no top layer to speak of.
 */
function topLayerOf(element: Element): Element | null {
  try {
    return element.closest(':popover-open, dialog:modal');
  } catch {
    return null;
  }
}

export function Tooltip({
  content,
  keyHint,
  children,
  placement: given,
  id,
  className,
}: {
  /** The explanation. Text, and a `Kbd` beside it for a shortcut, with no control inside. */
  content: ReactNode;
  /**
   * A key hint (`<Kbd shortcut="f" />`) drawn after `content`, which stays the text it was. A tooltip whose text is
   * only the trigger's own name is not tied to it, as a name read twice is noise; with the hint written into
   * `content` it is no longer only the name, and is tied and read again. Given here, the text is still the name and
   * the tooltip is not tied: the hint is hidden from a screen reader, which hears the shortcut from
   * `aria-keyshortcuts` on the control.
   */
  keyHint?: ReactNode;
  /** One focusable element to describe, or the text of a trigger the package renders. */
  children: ReactNode;
  /**
   * Which side of the trigger the tooltip opens on, where it fits. Below unless given, or unless the tooltip stands in
   * a `Toolbar` that is given `tooltipPlacement`.
   */
  placement?: Side;
  id?: string;
  className?: string;
}) {
  const inherited = useContext(TooltipPlacementContext);
  const placement = given ?? inherited ?? 'bottom';
  const ownId = useId();
  const tipId = id ?? ownId;
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const contentRef = useRef<HTMLSpanElement>(null);
  const latest = useRef({ placement });
  latest.current = { placement };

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

  // The finger now on a button, if one is, and whether the click it will leave behind is to be swallowed. Kept apart
  // from the mouse's timers: putting the tooltip away does not lift the finger. `again` is a press made while a long
  // press holds the name up, which is to act; `slow` that the browser may have taken it for a long press of its own.
  const finger = useRef<{ x: number; y: number; control: HTMLElement; again: boolean; slow: boolean } | null>(null);
  const swallow = useRef(false);
  const pressTimers = useRef<{
    long?: ReturnType<typeof setTimeout>;
    lift?: ReturnType<typeof setTimeout>;
    press?: ReturnType<typeof setTimeout>;
  }>({});
  const forgetPress = () => {
    clearTimeout(pressTimers.current.long);
    clearTimeout(pressTimers.current.lift);
    clearTimeout(pressTimers.current.press);
    finger.current = null;
    swallow.current = false;
  };
  useEffect(() => forgetPress, []);

  // Whether the control under this tooltip has no words on it: the stylesheet keeps a selection and the phone's
  // callout off such a one alone. Read after each render, and again at a touch, for words a page stops drawing with
  // no render.
  const [bare, setBare] = useState(false);
  useBeforePaint(() => {
    // A `Listbox` with its label hidden stands in an element of its own, which takes no room.
    const control = Array.from(wrapperRef.current?.children ?? [])
      .flatMap((child) => (child.matches('.ekd-listbox-bare') ? Array.from(child.children) : child))
      .find((child) => child.matches(PRESSABLE));
    setBare(control != null && wordless(control));
  });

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

  // The press was long: the tooltip shows, pinned, so a touch elsewhere is what closes it.
  const longPress = () => {
    clearTimeout(pressTimers.current.long);
    swallow.current = true;
    clearTimers();
    hold({ pinned: true });
  };
  // The finger has gone, lifted or taken by the browser for a scroll.
  const lift = () => {
    clearTimeout(pressTimers.current.long);
    finger.current = null;
    if (swallow.current) pressTimers.current.lift = setTimeout(() => (swallow.current = false), LIFT_MS);
  };

  // Where the tip goes, written to the box in viewport pixels. The bars are measured now, since a bar that is on
  // screen is the one the tip must clear.
  const place = () => {
    const box = contentRef.current;
    const wrapper = wrapperRef.current;
    if (!box || !wrapper) return;
    const view = box.ownerDocument.defaultView;
    const root = box.ownerDocument.documentElement;
    const scale = Number.parseFloat(view?.getComputedStyle(box).getPropertyValue('--scale') ?? '') || 1;
    // Where a box at 0,0 lands is the containing block's own offset: the viewport's in the top layer, a transformed
    // ancestor's where the Popover API is missing. Written back so the measure is the box's own.
    box.style.left = '0px';
    box.style.top = '0px';
    const origin = box.getBoundingClientRect();
    const anchor = wrapper.getBoundingClientRect();
    const bars: Box[] = [];
    for (const bar of box.ownerDocument.querySelectorAll(PAGE_BAR)) {
      const r = bar.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) bars.push(r);
    }
    const placed = placeTooltip({
      trigger: anchor,
      tip: { width: origin.width, height: origin.height },
      bars,
      view: { width: root.clientWidth, height: view?.innerHeight ?? root.clientHeight },
      placement: latest.current.placement,
      gap: GAP * scale,
      margin: MARGIN * scale,
    });
    box.style.left = `${placed.x - origin.left}px`;
    box.style.top = `${placed.y - origin.top}px`;
    setSide(placed.placement);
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
    // Any scroll, of the page or of a container the trigger is in: scroll events do not bubble, so they are caught
    // on the way down. What the pointer alone holds ends, as the trigger has moved from under it. What focus holds
    // (with the pointer or without it) or a press holds stays, and is placed again beside its trigger in the next
    // frame; it ends only once the trigger has left the window, or the container that scrolled, where it can no
    // longer be pointed at (SC 1.4.13, persistent).
    let frame = 0;
    // Everything that scrolled since the last frame, not only the last: a container and the window can scroll
    // together, and the trigger may be clipped by the one whose event came first.
    const scrolled = new Set<EventTarget | null>();
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && contentRef.current?.contains(event.target)) return;
      if (held.current.hover && !held.current.focus && !held.current.pinned) {
        close();
        return;
      }
      scrolled.add(event.target);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const wrapper = wrapperRef.current;
        const targets = [...scrolled];
        scrolled.clear();
        if (!wrapper) return;
        const r = wrapper.getBoundingClientRect();
        const root = wrapper.ownerDocument.documentElement;
        const view = wrapper.ownerDocument.defaultView;
        let gone = r.bottom < 0 || r.top > (view?.innerHeight ?? root.clientHeight) || r.right < 0 || r.left > root.clientWidth;
        // A trigger in a popover or a modal dialog is drawn in the top layer, which no scroller clips: a scroller
        // that holds the popover in the page, and not the trigger inside it, is not one that hides it.
        const layer = topLayerOf(wrapper);
        // A container the trigger is in has scrolled it out of its own box: it is clipped there and cannot be pointed at.
        for (const target of targets) {
          if (gone) break;
          if (!(target instanceof Element) || target === root || !target.contains(wrapper)) continue;
          if (layer && target !== layer && target.contains(layer)) continue;
          const s = target.getBoundingClientRect();
          gone = r.bottom <= s.top || r.top >= s.bottom || r.right <= s.left || r.left >= s.right;
        }
        if (gone) close();
        else place();
      });
    };
    // The trigger opens something (a panel, a menu): the tip would stand over it. Only a control that discloses
    // something says `aria-expanded`, so a plain toggle keeps its tip when it is pressed.
    const watcher =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver((records) => {
            for (const record of records) {
              const target = record.target as Element;
              if (!contentRef.current?.contains(target) && target.getAttribute('aria-expanded') === 'true') {
                close();
                return;
              }
            }
          });
    if (wrapperRef.current) watcher?.observe(wrapperRef.current, { attributes: true, attributeFilter: ['aria-expanded'], subtree: true });
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      watcher?.disconnect();
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll, { capture: true });
    };
    // `hold`, `close` and `place` read refs and set state, so the ones from this render do not go stale.
  }, [open]);

  // Into the top layer and into place, before paint, each time it is shown.
  useBeforePaint(() => {
    const box = contentRef.current as (HTMLSpanElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!box) return;
    const popover = typeof box.showPopover === 'function';
    if (!open) {
      if (popover && box.matches(':popover-open')) box.hidePopover?.();
      return;
    }
    // Not over what its trigger has open: a control that says `aria-expanded="true"` has a list or a panel where the tip
    // would stand, however the pointer or focus came back to it. Read here, once the render is committed, so that a menu
    // that closes and gives focus back in one act still shows the name.
    if (wrapperRef.current?.querySelector('[aria-expanded="true"]')) {
      close();
      return;
    }
    if (popover && !box.matches(':popover-open')) box.showPopover?.();
    place();
  }, [open, content, placement]);

  // A tooltip whose text is the trigger's own accessible name, the way an icon-only button's is, adds nothing a reader
  // does not have: tied by `aria-describedby` it is read twice, "Account, menu button, … Account". It stays a visual
  // label, shown on hover and on focus, and is not tied. A tooltip with more than the name stays tied: an
  // explanation, or a key hint written in its text, which is spoken through `aria-keyshortcuts` and not through here.
  // The name is the one the application gave the trigger, `aria-label` or a component's `label` (the toggle's). With
  // `aria-labelledby` the name is that element's text and neither of the two, so the tooltip stays tied.
  const props = isValidElement(children)
    ? (children.props as { 'aria-label'?: unknown; 'aria-labelledby'?: unknown; label?: unknown })
    : undefined;
  const named = props?.['aria-labelledby'] ? undefined : (props?.['aria-label'] ?? props?.label);
  const repeatsName = typeof content === 'string' && typeof named === 'string' && named === content;
  const trigger = isValidElement(children) ? (
    cloneElement(children as ReactElement<{ 'aria-describedby'?: string }>, {
      'aria-describedby': repeatsName
        ? (children as ReactElement<{ 'aria-describedby'?: string }>).props['aria-describedby']
        : describedBy((children as ReactElement<{ 'aria-describedby'?: string }>).props['aria-describedby'], tipId),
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
        // The press decides from here, so an opening wait still running is
        // dropped: it would bring back a tip that a second press put away.
        clearTimeout(timers.current.open);
        timers.current.open = undefined;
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
      data-wordless={bare || undefined}
      onPointerEnter={(event) => {
        // A touch has no hover; its press is the text trigger's own.
        if (event.pointerType === 'touch') return;
        clearTimeout(timers.current.close);
        timers.current.close = undefined;
        // Back from the gap, or onto the tip: it was open and was about to close, and stays. One that Escape put away
        // is not open, though the pointer still counts as holding it (it came back inside the closing wait, or Escape
        // ended that wait), so this is an arrival like any other.
        if ((held.current.hover && !dismissed) || timers.current.open) return;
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
        forgetPress();
        // A press on the tip is the reader reaching it.
        const target = event.target as Element;
        if (contentRef.current?.contains(target)) return;
        const pressable = target.closest<HTMLElement>(PRESSABLE);
        if (event.pointerType === 'touch' && pressable && wrapperRef.current?.contains(pressable)) {
          const unworded = wordless(pressable);
          setBare(unworded);
          if (unworded) {
            // `pinned` is read before the press puts the tip away, below.
            const down = { x: event.clientX, y: event.clientY, control: pressable, again: held.current.pinned, slow: false };
            finger.current = down;
            pressTimers.current.long = setTimeout(() => (down.again ? (down.slow = true) : longPress()), PRESS_MS);
          }
        }
        // A press on the control puts the tip away, as the hover is over. The package's own trigger keeps its press
        // for pinning.
        if (!target.closest('.ekd-tooltip-trigger')) close();
      }}
      onPointerMove={(event) => {
        const from = finger.current;
        if (!from || Math.hypot(event.clientX - from.x, event.clientY - from.y) <= PRESS_SLOP) return;
        clearTimeout(pressTimers.current.long);
        finger.current = null;
      }}
      onPointerUp={() => {
        const down = finger.current;
        lift();
        // Past its own delay a browser sends no click for a held finger. The next press acts however long it is, so
        // the component presses, once the browser has had the time its click takes and sent none.
        if (down?.again && down.slow) {
          pressTimers.current.press = setTimeout(() => stillThere(down.control) && down.control.click(), LIFT_MS);
        }
      }}
      onPointerCancel={lift}
      onContextMenu={(event) => {
        // Only a finger's on a control with no words: a right click and the context-menu key set no finger. A system
        // whose own long press is shorter than this one asks for its menu first, and that is the long press.
        const down = finger.current;
        if (!down) return;
        event.preventDefault();
        if (down.again) down.slow = true;
        else longPress();
      }}
      onKeyDownCapture={() => (swallow.current = false)}
      onClickCapture={(event) => {
        // A click arrived, so the component owes none.
        clearTimeout(pressTimers.current.press);
        if (!swallow.current) return;
        swallow.current = false;
        event.preventDefault();
        event.stopPropagation();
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
        {keyHint}
      </span>
    </span>
  );
}
