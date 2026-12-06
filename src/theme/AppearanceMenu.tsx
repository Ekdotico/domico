'use client';

/**
 * The two appearance controls behind one button.
 *
 * A disclosure and a non-modal popover, not a menu and not a dialog, and the
 * reader's task is what decides that. Choosing a theme means comparing each
 * candidate against the page: the surface has to stay open while the page
 * behind it changes colour, and it must not close on activation the way a
 * `menu` is required to. A dialog would be worse still — `aria-modal` and a
 * focus trap would seal off the very page the reader is judging.
 *
 * So: `aria-expanded` on the trigger, `aria-controls` pointing at the panel,
 * Escape to close with focus returned, click outside to close, and Tab to
 * leave. No focus trap, no `aria-modal`, no `role="menu"`. The shape is the one
 * already proven by `MobileNav` in the documentation site; the difference is
 * that this one is deliberately non-modal.
 *
 * `ThemeSwitcher` and `ModeSwitcher` are composed rather than reimplemented.
 * They already keep the radio group contract — one tab stop, roving focus,
 * arrows that move and select — and a second control that looked the same and
 * behaved differently is the drift this package exists to end.
 *
 *   import { AppearanceMenu } from '@ekdotico/domico/theme';
 *   import '@ekdotico/domico/styles/appearance.css';
 *
 *   <AppearanceMenu />
 *
 * Server rendering needs nothing extra here. The panel is closed on the first
 * render, on the server and on the client alike, so there is nothing to
 * mismatch; and the checked option inside it comes from `AppearanceProvider`
 * by way of `useTheme` and `useMode`, which is what makes the roving tab stop
 * land on the reader's own theme rather than on Parchment. Wrap the tree in
 * `AppearanceProvider` with `appearanceState(await cookies())` and the panel is
 * correct before any JavaScript runs.
 */

import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type RefObject } from 'react';
import { PaletteIcon } from '../components/icons.js';
import { placeMenu } from '../components/menuPlacement.js';
import { PAGE_BAR } from '../components/pageBar.js';
import { useBeforePaint } from '../components/viewport.js';
import { ModeSwitcher } from './ModeSwitcher.js';
import { ThemeSwitcher } from './ThemeSwitcher.js';

export interface AppearanceMenuProps {
  /**
   * The label on the header row inside the panel, beside the mode pill.
   * Defaults to "Theme", which is what docs and deree already write above the
   * same pair of controls.
   */
  label?: string;
  /** Accessible name for the trigger. Defaults to "Appearance". */
  triggerLabel?: string;
  /** Placement class for the wrapper, so an application can position it. */
  className?: string;
  /**
   * Whether the panel is open, where the application opens it from a control of
   * its own: an item in its account menu, say. Given, `AppearanceMenu` draws no
   * trigger, only the panel, and the application holds the state and sets
   * `aria-expanded` and `aria-controls` (the panel's `id`) on the control it
   * opens it from. Left out, the component draws its own button and holds the
   * state itself, as it always has.
   */
  open?: boolean;
  /**
   * Called when the reader closes the panel: Escape, a press outside it, Tab
   * out of it. Set `open` to false in it. Focus goes back to the control
   * that had it when the panel opened, which is the control the reader used,
   * and to `anchorRef` where that control is gone.
   */
  onOpenChange?: (open: boolean) => void;
  /**
   * The element the panel hangs from when `open` is given: the control it was
   * opened from, or the one beside it. The panel is placed under it, its end
   * edge on the element's end edge, inside the window and clear of every
   * `data-page-bar` element, and is placed again on a resize and a scroll.
   * Without one it stands at the top of the window, at its end.
   */
  anchorRef?: RefObject<HTMLElement | null>;
  /** The id of the panel, for the control that opens it to name in `aria-controls`. */
  id?: string;
}

export function AppearanceMenu({
  label = 'Theme',
  triggerLabel = 'Appearance',
  className,
  open: controlledOpen,
  onOpenChange,
  anchorRef,
  id,
}: AppearanceMenuProps = {}) {
  const controlled = controlledOpen !== undefined;
  const [ownOpen, setOwnOpen] = useState(false);
  const open = controlled ? controlledOpen : ownOpen;
  // Read by the listeners and effects, which outlive a render. Written in a layout effect, when the render is
  // committed, and not in the render: a render React throws away would otherwise leave a callback nobody committed.
  const latest = useRef({ controlled, onOpenChange });
  useBeforePaint(() => {
    latest.current = { controlled, onOpenChange };
  });
  // The same request made twice in one task is made once: Escape closes the panel and puts focus back, and the
  // focus leaving the panel asks to close it again. An application that ignores a request is asked again by the next.
  const asked = useRef<boolean | null>(null);
  const setOpen = useCallback((next: boolean) => {
    if (asked.current === next) return;
    asked.current = next;
    queueMicrotask(() => {
      asked.current = null;
    });
    if (!latest.current.controlled) setOwnOpen(next);
    latest.current.onOpenChange?.(next);
  }, []);
  const ownPanelId = useId();
  const panelId = id ?? ownPanelId;
  const labelId = useId();
  const wrapper = useRef<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  // The control the reader had when the panel opened: where an application that opens it from a control of its own
  // gets focus back. Written as the panel opens, before focus moves into it.
  const opener = useRef<HTMLElement | null>(null);

  // Where a press or focus is not leaving the panel: in it, in the anchor the application gave, or in the control the
  // reader opened it from. The application's own toggle is the last two: a press on it is the reader's way to close
  // what it opened, by its own click, and must not close the panel first and then be read as a press that opens it.
  const inside = useCallback(
    (node: Node) =>
      Boolean(wrapper.current?.contains(node) || anchorRef?.current?.contains(node) || opener.current?.contains(node)),
    [anchorRef],
  );

  /** Close, and put focus back where the reader left it. */
  const closeAndReturnFocus = useCallback(() => {
    setOpen(false);
    if (trigger.current) {
      trigger.current.focus();
      return;
    }
    const back = opener.current?.isConnected ? opener.current : anchorRef?.current;
    back?.focus();
  }, [setOpen, anchorRef]);

  // Remembered while the panel opens: focus is still where the reader left it, since the effect below moves it.
  useBeforePaint(() => {
    if (!open || !controlled) return;
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && !wrapper.current?.contains(active) ? active : null;
  }, [open, controlled]);

  // An application's own control opens the panel, so the panel finds its own place under the element it names,
  // and keeps it through a resize and a scroll. The size is the layout's (`offsetWidth`), which the panel's lift
  // does not change while it opens.
  const place = useCallback(() => {
    const box = panel.current;
    const anchor = anchorRef?.current;
    if (!box || !anchor) return;
    const view = box.ownerDocument.defaultView;
    const root = box.ownerDocument.documentElement;
    const scale = Number.parseFloat(view?.getComputedStyle(box).getPropertyValue('--scale') ?? '') || 1;
    const visual = view?.visualViewport;
    const viewport = visual
      ? { x: visual.offsetLeft, y: visual.offsetTop, width: visual.width, height: visual.height }
      : { x: 0, y: 0, width: root.clientWidth, height: root.clientHeight };
    const bars = [...box.ownerDocument.querySelectorAll(PAGE_BAR)]
      .map((bar) => bar.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
    const placed = placeMenu({
      trigger: anchor.getBoundingClientRect(),
      size: { width: box.offsetWidth, height: box.offsetHeight },
      viewport,
      bars,
      align: 'end',
      rtl: view?.getComputedStyle(box).direction === 'rtl',
      scale,
    });
    // The stylesheet's fallback is the end edge of the window; the place written here replaces it.
    box.style.right = 'auto';
    box.style.left = `${placed.x}px`;
    box.style.top = `${placed.y}px`;
    box.style.maxBlockSize = placed.maxHeight == null ? '' : `${placed.maxHeight}px`;
  }, [anchorRef]);

  useBeforePaint(() => {
    if (open && controlled) place();
  }, [open, controlled, place]);

  useEffect(() => {
    if (!open || !controlled) return;
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, { capture: true });
    };
  }, [open, controlled, place]);

  // Focus the CHECKED theme, not the first one. The group is a single tab stop
  // parked on the selected option, so opening onto the first button would both
  // misreport which theme is active and make the next arrow press move from the
  // wrong place. AppearanceProvider documents the same failure at the level of
  // the server render.
  useEffect(() => {
    if (!open) return;
    const checked = panel.current?.querySelector<HTMLElement>(
      '.theme-switcher [role="radio"][aria-checked="true"]',
    );
    (checked ?? panel.current?.querySelector<HTMLElement>('.theme-switcher [role="radio"]'))?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeAndReturnFocus();
    };
    // pointerdown rather than click: a reader who presses outside the panel has
    // already decided to dismiss it, and waiting for the release lets the panel
    // sit under the pointer through a drag.
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && inside(target)) return;
      // No focus return here. Focus belongs wherever the reader just pressed.
      setOpen(false);
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, closeAndReturnFocus, inside]);

  // Tab out closes. A non-modal popover that stays open after focus has left
  // it sits over whatever the reader tabs to next (WCAG 2.4.11), and a
  // keyboard reader has no pointer to dismiss it with. `relatedTarget` is null
  // when focus goes to the body — a click on the panel's own label, a window
  // blur — and neither of those is the reader leaving, so null is ignored.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || inside(next)) return;
    setOpen(false);
  };

  return (
    <div
      className={className ? `appearance-menu ${className}` : 'appearance-menu'}
      data-open={open ? 'true' : 'false'}
      data-anchored={controlled ? '' : undefined}
      ref={wrapper}
      onBlur={onBlur}
    >
      {controlled ? null : (
        <button
          ref={trigger}
          type="button"
          className="appearance-trigger"
          aria-label={triggerLabel}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        >
          <PaletteIcon size={18} />
        </button>
      )}

      {/* Mounted whether or not it is open, and never unmounted on a
          transition event. reset.css sets `transition: none !important` under
          prefers-reduced-motion, so transitionend never fires for those
          readers and anything waiting on it waits for ever. The open state is
          an attribute; CSS does the rest, and `visibility` is what takes the
          closed panel out of the tab order and the accessibility tree. */}
      <div
        ref={panel}
        id={panelId}
        className="appearance-panel"
        // With no trigger beside it, the panel names itself; the application's control names what opens it.
        role={controlled ? 'group' : undefined}
        aria-label={controlled ? triggerLabel : undefined}
      >
        {/* The visible label names the theme group it sits above. Without the
            reference the group announced "Colour theme" from its own
            aria-label while the reader saw "Theme" — two names for one
            control, and a speech-input reader saying the one on screen
            would not reach it (WCAG 2.5.3). */}
        <div className="theme-header">
          <span className="theme-header-label" id={labelId}>
            {label}
          </span>
          <ModeSwitcher />
        </div>
        <ThemeSwitcher labelledBy={labelId} />
      </div>
    </div>
  );
}
