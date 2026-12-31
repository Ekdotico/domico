/**
 * A native `<dialog>` that follows an `open` the application holds. Internal:
 * `Dialog` and `CommandDialog` are the same promise in two shapes, so it is
 * kept once.
 */

import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { tabbableWithin, type ElementRef } from '../a11y/useModalSurface.js';

/**
 * The dialogs whose owner says open, in the order they were opened. A dialog can
 * only be shown on top of all the others, so one that is shown again has those
 * opened after it put back over it.
 */
const opened: { raise: (active: Element | null) => void }[] = [];

/**
 * Shows the dialog on top, with focus on `wanted`, or on the platform's choice.
 * WebKit goes by the styles of before it was shown until something reads its
 * layout: it can leave focus on the dialog itself, or on the page, and refuse
 * `focus()` on a control in it. So layout is read, and then focus is put right.
 */
function show(dialog: HTMLDialogElement, wanted: HTMLElement | null | undefined) {
  if (!dialog.open) dialog.showModal();
  const first = tabbableWithin(dialog)[0];
  const active = dialog.ownerDocument.activeElement;
  const placed = active !== dialog && dialog.contains(active);
  (wanted ?? (placed ? null : first))?.focus();
}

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
    /**
     * Where focus goes on closing where nothing held it on opening, a press on a button focusing nothing in Safari, or
     * where what held it is no longer in the page or cannot take it. Read as the dialog closes.
     */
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

  // What outlives a showing: the dialog's place among the others, and the element the reader left to open it. Before
  // the effect that shows it, so that is read before showModal() moves focus.
  const opening = useRef<{ opener: HTMLElement | null; raise: (active: Element | null) => void } | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    const doc = dialog.ownerDocument;
    const mine = {
      opener: doc.activeElement instanceof HTMLElement ? doc.activeElement : null,
      raise: (active: Element | null) => {
        // One the platform closed as well is shown again by its own effect. One whose tree was taken out of the page and
        // never unmounted is still listed, and cannot be shown.
        if (!dialog.open || !dialog.isConnected) return;
        ownCloses.current++;
        dialog.close();
        // Where focus was in it, or where it goes on opening.
        const inside = active instanceof HTMLElement && active !== dialog && dialog.contains(active);
        show(dialog, inside ? active : latest.current.initialFocusRef?.current);
      },
    };
    opening.current = mine;
    opened.push(mine);
    return () => {
      opened.splice(opened.indexOf(mine), 1);
    };
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    const doc = dialog.ownerDocument;
    const mine = opening.current!;
    const { opener } = mine;
    // The page's body is where focus stands when nothing holds it.
    const held = opener !== null && opener !== doc.body;
    // Read before this one takes focus, for a dialog opened after this one that held it.
    const active = doc.activeElement;
    latest.current.beforeShow?.(dialog);
    // Not inert while it is open. Set through the DOM and not as a prop: React 18 and 19 read `inert` differently.
    dialog.toggleAttribute('inert', false);
    show(dialog, latest.current.initialFocusRef?.current);
    for (const { raise } of opened.slice(opened.indexOf(mine) + 1)) raise(active);

    return () => {
      if (dialog.open) {
        ownCloses.current++;
        dialog.close();
      }
      const given = latest.current.returnFocusRef?.current ?? null;
      // What only contains the named control held nothing either: Safari focuses the nearest focusable ancestor of a
      // pressed button, a `<main tabIndex={-1}>` round the whole page, or a dialog this one was opened from. Nor can
      // what has gone from the page since take focus: a list drawn again has its row's button anew.
      const named = held && opener.isConnected && !(given && opener !== given && opener.contains(given)) ? null : given;
      const back = named ?? opener;
      const stranded = !doc.activeElement || doc.activeElement === doc.body || dialog.contains(doc.activeElement);
      // `opener` among them: the platform's close() has just put focus on the dialog that held it, which is nowhere.
      if (stranded || (named !== null && doc.activeElement === opener)) {
        if (back?.isConnected) back.focus();
        // It is in the page and took no focus: hidden, disabled or inert by now, or in a dialog that closed first. Asked
        // of focus itself, since no rule of ours would name every reason.
        if (stranded && given && given !== back && doc.activeElement !== back) given.focus();
      }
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
