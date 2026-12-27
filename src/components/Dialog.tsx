'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { ElementRef } from '../a11y/useModalSurface.js';
import { XIcon } from './icons.js';
import { useModalDialog } from './useModalDialog.js';

/**
 * A modal dialog over the current page.
 *
 *   const [open, setOpen] = useState(false);
 *
 *   <Button onClick={() => setOpen(true)}>Send feedback</Button>
 *   <Dialog open={open} onClose={() => setOpen(false)} title="Send feedback" closeLabel="Close">
 *     <form action={send}>…</form>
 *   </Dialog>
 *
 * The native `<dialog>`, opened with `showModal()`, and that is where the
 * modal promise is kept: the platform puts the dialog in the top layer, makes
 * everything outside it inert, keeps Tab inside, closes on Escape, and returns
 * focus to the element that held it. `useModalSurface` exists for a surface
 * that is not a `<dialog>` — the navigation drawer — and is not used here,
 * because two focus traps on one surface is one too many. No `aria-modal`
 * either: `showModal()` already says it.
 *
 * The application owns `open`, and the dialog on screen follows it. Escape,
 * the close button, and a `<form method="dialog">` inside all call `onClose`;
 * the dialog closes when `open` becomes false. `onClose` is expected to do
 * that. Where it does not — a dialog that asks before discarding unsent work —
 * the dialog stays, and one the platform has already closed is shown again,
 * because an engine may close on a second Escape whatever a page says, and a
 * dialog that is closed while its owner says open could never be opened.
 *
 * It is named by its heading, through `aria-labelledby`. The heading is an
 * `h2` unless `headingLevel` says otherwise. `aria-describedby` passes through,
 * for a confirmation whose one sentence should be read with the name.
 *
 * On opening, focus goes where the platform puts it: the first control inside.
 * Pass `initialFocusRef` to choose — the first field of a form, or the least
 * destructive button of a confirmation. On closing, focus returns to whatever
 * held it when the dialog opened. The platform does that for `close()`; the
 * component does it again for the cases the platform does not cover, an
 * unmount while open among them, and never moves focus the application has
 * already placed somewhere else.
 *
 * `closeLabel` renders a close button in the header, named by it. Leave it out
 * for a confirmation whose own buttons are the only ways forward; the dialog
 * then owes a button of its own that calls `onClose`, because Escape is not a
 * way out on a phone.
 *
 * The children stay mounted while the dialog is closed, so a message half
 * written survives an accidental Escape. Give the form a `key` to clear it
 * after it is sent.
 *
 * Nothing here closes on a press outside. A press that misses the dialog by a
 * few pixels would discard what was typed into it.
 *
 * Styles ship in `@ekdotico/domico/styles/dialog.css`.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  closeLabel,
  headingLevel = 2,
  initialFocusRef,
  returnFocusRef,
  footer,
  origin,
  kind = 'dialog',
  size,
  id,
  className,
  'aria-describedby': describedby,
}: {
  /** Whether the dialog is open. The application holds this. */
  open: boolean;
  /** Called when the reader asks to close: Escape, the close button, a `method="dialog"` form. Set `open` to false in it. */
  onClose: () => void;
  /** The heading. It names the dialog. */
  title: ReactNode;
  children: ReactNode;
  /** The close button's accessible name, such as "Close". Without it there is no close button. */
  closeLabel?: string;
  headingLevel?: 2 | 3 | 4;
  /** Where focus lands on opening. Defaults to the first control inside. */
  initialFocusRef?: ElementRef<HTMLElement>;
  /**
   * Where focus goes on closing where nothing held it on opening: Safari focuses no button that is pressed, so a
   * dialog opened by one has nothing to give focus back to unless it is named here.
   */
  returnFocusRef?: ElementRef<HTMLElement>;
  /**
   * The actions, under a hairline at the foot of the dialog, at its end edge, in the order they are written: the
   * way out first and the way forward last, as `<Button>Cancel</Button><Button variant="primary">Save</Button>`.
   * They wrap where the dialog is narrow. A button here that submits a form in the body names it with `form`.
   */
  footer?: ReactNode;
  /**
   * The point the dialog comes from, in viewport pixels: the centre of the row or the button the reader pressed. It
   * fades in 6px below its place, leaning toward that point by a fiftieth of the distance from the middle of the
   * window across to it (uncapped, as the prototype's is: 14px for a point at the end of a 1440px window), and from
   * above where the point is over the middle. Read when the dialog opens; the point moves nothing else. Where
   * reduced motion is asked for, it appears.
   */
  origin?: { x: number; y: number };
  /**
   * `drawer`: a dialog docked at the inline end of the window, full height and 320px wide at most, which slides in
   * from that edge. The same element, with the same focus, Escape and name; for a panel of settings or
   * a menu that a reader reads beside the page and not over the middle of it.
   */
  kind?: 'dialog' | 'drawer';
  /**
   * More room than the kind gives by itself (440px for a dialog, 320px for a drawer).
   *
   * `wide`: 560px at most, and no more than the window: a drawer that holds a record beside its list.
   *
   * `full`: the window, all of it below 760px, for something read at length, such as a document. The heading
   * row and the footer stay and the body scrolls; the body is a column, so one child can take the height that
   * is left.
   */
  size?: 'wide' | 'full';
  id?: string;
  className?: string;
  /** The id of an element inside that describes the dialog. */
  'aria-describedby'?: string;
}) {
  const titleId = useId();
  const Heading = `h${headingLevel}` as 'h2';

  // Read when the dialog opens: the point moves nothing else.
  const originRef = useRef(origin);
  useEffect(() => {
    originRef.current = origin;
  });

  const modal = useModalDialog(open, onClose, {
    initialFocusRef,
    returnFocusRef,
    // Where it comes from, written for the entry's keyframes: a fiftieth of the way from the middle of the window
    // to the point, along the line, and above or below by the side of the middle the point is on. A custom
    // property the stylesheet sets for itself; without a point the stylesheet's own values, a rise from below,
    // stand. Before showModal(), so the first frame has them.
    beforeShow: (dialog) => {
      const from = originRef.current;
      const view = dialog.ownerDocument.defaultView;
      if (from && view) {
        dialog.style.setProperty('--ekd-origin-x', `${(from.x - view.innerWidth / 2) * 0.02}px`);
        dialog.style.setProperty('--ekd-origin-sign', String(Math.sign(from.y - view.innerHeight / 2) || 1));
      } else {
        dialog.style.removeProperty('--ekd-origin-x');
        dialog.style.removeProperty('--ekd-origin-sign');
      }
    },
  });

  return (
    <dialog
      {...modal}
      id={id}
      className={['ekd-dialog', className].filter(Boolean).join(' ')}
      data-kind={kind === 'drawer' ? 'drawer' : undefined}
      data-size={size}
      aria-labelledby={titleId}
      aria-describedby={describedby}
    >
      <div className="ekd-dialog-header">
        <Heading id={titleId} className="ekd-dialog-title">
          {title}
        </Heading>
        {closeLabel != null ? (
          <button type="button" className="ekd-dialog-close" aria-label={closeLabel} onClick={onClose}>
            <XIcon size={18} />
          </button>
        ) : null}
      </div>
      <hr className="ekd-double-rule ekd-dialog-rule" aria-hidden="true" />
      <div className="ekd-dialog-body">{children}</div>
      {footer != null ? <div className="ekd-dialog-footer">{footer}</div> : null}
    </dialog>
  );
}
