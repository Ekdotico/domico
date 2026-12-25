'use client';

import { useEffect, useRef, useState, type HTMLAttributes, type MouseEventHandler, type ReactNode } from 'react';
import { CircleAlertIcon, CircleCheckIcon, CircleDashedIcon, RefreshCwIcon } from './icons.js';

/**
 * Whether the document on screen is the document on the server.
 *
 *   <SyncStatus state="synced" label="Saved" onClick={verify} />
 *   <SyncStatus state="syncing" label="Saving…" onClick={verify} />
 *   <SyncStatus state="syncing" label="Reconnecting. Your changes are kept and are sent when the connection returns." onClick={verify} />
 *   <SyncStatus state="error" label="Not connected. Editing is paused." onClick={verify} />
 *
 * Four states, `synced`, `syncing`, `waiting` and `error`, and each is a mark
 * and words together. `waiting` is for changes that are held and not on their
 * way: a dashed ring at rest, and the words in italic. An application that
 * wants its own glyph for a state gives `mark`; it stands where the package's
 * did, takes the state's colour and the pulse, and is hidden from a screen
 * reader, so it is a picture and never the only carrier of anything. `label` is the words and the application writes them:
 * the package has no default, because what a state means to a writer — that
 * unsent changes are lost if the tab is closed, that the editor is read-only —
 * is the application's to say. A connection being restored is `syncing` with
 * words that say so. The mark's shape says the state a second time, and the
 * colour a third; no state is carried by colour alone.
 *
 * With `onClick` it is a button, named by its label, for an application that
 * lets a person press the indicator to check the working version against the
 * server. Without one it is text. Its other attributes pass through to that
 * element, so a `Tooltip` can describe it.
 *
 * **It is announced when it settles, not when it changes.** A document that
 * is being typed in goes from synced to syncing and back with every pause, and
 * a live region that followed it would speak over the writer at each one. So
 * the words on screen follow the state at once, and a separate polite status
 * region follows `announceAfterMs` after the label last changed, and only if
 * the label is then different from the last one a screen reader was given. A
 * save that completes inside that interval is never spoken. A connection that
 * stays lost is, and so is its return. Nothing is announced when the page
 * loads: the state a document opens in is not news. Once the label changes, the region is emptied until the new
 * one has settled, so it never holds a sentence that has stopped being true.
 *
 * `announceAfterMs` is 1500 unless the application says otherwise. Raise it
 * if a slow connection makes an ordinary save outlast it.
 *
 * A short form. A line with no room for the sentence gives `short`, two words
 * or so, and `compact`: the mark and the short words are drawn, and a screen
 * reader hears them followed by the whole `label`. The announcement is still
 * `label`'s. The application writes the short words and chooses when to
 * use them; the package neither words a state nor measures the line.
 *
 *   <SyncStatus state="error" label="Not connected. Editing is paused." short="Offline" compact={short} onClick={explain} />
 *
 * Syncing pulses the mark, by opacity; nothing moves. A reader who asks for
 * reduced motion gets the mark at rest.
 *
 * Styles ship in `@ekdotico/domico/styles/sync-status.css`.
 */
export type SyncState = 'synced' | 'syncing' | 'waiting' | 'error';

const MARK = { synced: CircleCheckIcon, syncing: RefreshCwIcon, waiting: CircleDashedIcon, error: CircleAlertIcon } as const;

export function SyncStatus({
  state,
  label,
  short,
  compact = false,
  mark,
  onClick,
  announceAfterMs = 1500,
  className,
  ...control
}: Omit<HTMLAttributes<HTMLElement>, 'children' | 'role' | 'aria-live' | 'onClick'> & {
  state: SyncState;
  /** The state in words. Shown beside the mark, and announced once it has settled. */
  label: string;
  /**
   * The state in two words or so, drawn in place of `label` while `compact` is set, for a line with no room for the
   * sentence. The application writes the words, as it writes `label`. A screen reader still hears the whole of
   * `label` after them, and the announcement is `label`'s, so nothing is lost to the short form. Put the sentence
   * where a person who presses the indicator can read it. With no `compact` it is not drawn.
   */
  short?: string;
  /**
   * Draw `short` and not `label`. The application decides when: it knows the room it has, and the package, which does
   * not size the line, does not. Without `short` it does nothing.
   */
  compact?: boolean;
  /** The application's own mark for the state, in place of the package's. Decoration: hidden from a screen reader. */
  mark?: ReactNode;
  /** Makes the indicator a button. */
  onClick?: MouseEventHandler<HTMLButtonElement>;
  /** How long the label must stand before a screen reader is told, in milliseconds. */
  announceAfterMs?: number;
}) {
  // What a screen reader was last given. The label the page opened with
  // counts: it is read in its place and is not announced.
  const said = useRef(label);
  const [announced, setAnnounced] = useState('');

  useEffect(() => {
    // A sentence that is no longer the state's leaves the region at once, or it can still be read there. Emptying
    // says nothing, and nothing is put back before the new label has settled, so no more is announced than before.
    setAnnounced((was) => (was === label ? was : ''));
    if (label === said.current) return;
    const timer = setTimeout(() => {
      said.current = label;
      setAnnounced(label);
    }, announceAfterMs);
    return () => clearTimeout(timer);
  }, [label, announceAfterMs]);

  const Mark = MARK[state];
  // What a screen reader hears after the short words: the sentence, less the words it begins with, if it does (and
  // does not run on into a longer word), so that "In sync" beside "In sync" is said once and "Offline" beside
  // "Offline. Not connected." is not said twice. Nothing is added where the two are the same.
  const rest = short != null ? label.slice(short.length) : '';
  const spoken = short != null && label.startsWith(short) && !/^[\p{L}\p{N}]/u.test(rest) ? rest : ` ${label}`;
  const content = (
    <>
      <span className="ekd-sync-mark" aria-hidden="true">
        {mark ?? <Mark />}
      </span>
      {compact && short != null ? (
        <>
          <span className="ekd-sync-label">{short}</span>
          {/* The sentence for a screen reader, after the words that are drawn, so the name still holds them (WCAG 2.5.3).
              Where the sentence begins with them, or is them, only what follows is added, so they are said once. */}
          {spoken ? <span className="sr-only">{spoken}</span> : null}
        </>
      ) : (
        <span className="ekd-sync-label">{label}</span>
      )}
    </>
  );

  return (
    <span className={['ekd-sync', className].filter(Boolean).join(' ')} data-state={state}>
      {onClick ? (
        <button
          // In the short form the name is given whole. Left to the two pieces inside, a browser puts a space between
          // them, before a full stop that opens the second. Only a button has a name to give.
          aria-label={compact && short != null && spoken ? `${short}${spoken}` : undefined}
          {...(control as HTMLAttributes<HTMLButtonElement>)}
          type="button"
          className="ekd-sync-control"
          onClick={(event) => {
            // WebKit focuses no button on a press, so what the press opens would have nowhere to give the focus
            // back to when it closes.
            event.currentTarget.focus({ preventScroll: true });
            onClick(event);
          }}
        >
          {content}
        </button>
      ) : (
        <span {...control} className="ekd-sync-control">
          {content}
        </span>
      )}
      <span className="ekd-sync-announce" role="status">
        {announced}
      </span>
    </span>
  );
}
