/**
 * A native `<dialog>` that follows an `open` the application holds. Internal:
 * `Dialog` and `CommandDialog` are the same promise in two shapes, so it is
 * kept once.
 */

import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import type { ElementRef } from '../a11y/useModalSurface.js';

export function useModalDialog(
  open: boolean,
  onClose: () => void,
  {
    initialFocusRef,
    returnFocusRef,
    beforeShow,
  }: {
    /** Where focus lands on opening. The platform's choice unless given. */
    initialFocusRef?: ElementRef<HTMLElement>;
    /** Where focus goes on closing where nothing held it on opening: a press on a button focuses nothing in Safari. */
    returnFocusRef?: ElementRef<HTMLElement>;
    /** Run before `showModal()`, for what the first frame must already have. */
    beforeShow?: (dialog: HTMLDialogElement) => void;
  } = {},
) {
  const ref = useRef<HTMLDialogElement>(null);

  // Read when the dialog opens, not listed as a dependency: a ref written
  // inline is a new object every render, and re-running the effect for it
  // would close the dialog and open it again.
  const latest = useRef({ initialFocusRef, returnFocusRef, beforeShow });
  useEffect(() => {
    latest.current = { initialFocusRef, returnFocusRef, beforeShow };
  });

  // close() fires its `close` event from a queued task, so the event arrives
  // after the code that called it has moved on — after React has run the
  // effect again under StrictMode, with `open` true once more. Counting the
  // closes this hook made is how the handler tells its own from the
  // platform's. A count and not a flag: two can be queued at once.
  const ownCloses = useRef(0);
  // Bumped when the platform closed a dialog whose owner still says open, to
  // run the effect again and show it.
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    const doc = dialog.ownerDocument;
    // Captured before showModal() moves focus, so it is the element the reader left.
    const opener = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
    // The page's body is where focus stands when nothing holds it.
    const held = opener !== null && opener !== doc.body;
    latest.current.beforeShow?.(dialog);
    // Not inert while it is open. Set through the DOM and not as a prop: React 18 and 19 read `inert` differently.
    dialog.toggleAttribute('inert', false);
    if (!dialog.open) dialog.showModal();
    latest.current.initialFocusRef?.current?.focus();

    return () => {
      if (dialog.open) {
        ownCloses.current++;
        dialog.close();
      }
      const given = latest.current.returnFocusRef?.current ?? null;
      // What only contains the named control held nothing either: Safari focuses the nearest focusable ancestor of a
      // pressed button, a `<main tabIndex={-1}>` round the whole page, or a dialog this one was opened from.
      const named = held && !(given && opener !== given && opener.contains(given)) ? null : given;
      const back = named ?? opener;
      const active = doc.activeElement;
      // `opener` among them: the platform's close() has just put focus on the dialog that held it, which is nowhere.
      const stranded = !active || active === doc.body || dialog.contains(active) || (named !== null && active === opener);
      if (stranded && back?.isConnected) back.focus();
      // Closed, it is inert, which matters for as long as an engine that holds the drawing of an exit still draws
      // it: Tab cannot reach it and a screen reader does not find it. Focus is already on the opener.
      dialog.toggleAttribute('inert', true);
    };
  }, [open, shown]);

  return {
    ref,
    onCancel: (event: SyntheticEvent<HTMLDialogElement>) => {
      // `cancel` bubbles in some engines, from a file picker or a dialog
      // nested inside. Only this dialog's own is its Escape.
      if (event.target !== event.currentTarget) return;
      // The application decides, so the platform's own close waits.
      event.preventDefault();
      onClose();
    },
    onClose: (event: SyntheticEvent<HTMLDialogElement>) => {
      if (event.target !== event.currentTarget) return;
      if (ownCloses.current > 0) {
        ownCloses.current--;
        return;
      }
      if (!open) return;
      // The platform closed it. Ask, and then follow `open` whatever the
      // answer: if it is still true after this, the effect shows the dialog.
      onClose();
      setShown((count) => count + 1);
    },
  };
}
