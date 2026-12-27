'use client';

import { forwardRef, useEffect, useId, useState, type CSSProperties, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { FieldShell, describedBy, errorId, hintId, type FieldProps } from './Field.js';

/**
 * A multi-line field, with an optional count against a maximum.
 *
 *   <TextArea
 *     id="message"
 *     name="message"
 *     label="Message"
 *     rows={6}
 *     maximum={4000}
 *     remainingLabel={(n) =>
 *       n >= 0 ? `${n} characters remaining` : `${-n} characters over the limit`}
 *   />
 *
 * A native `<textarea>`; its attributes pass through. With `maximum`, the
 * number remaining is shown under the field, in the words `remainingLabel`
 * returns: the package counts and the application phrases, plural and all.
 *
 * The count is two elements. The one on screen changes with every keystroke
 * and is hidden from a screen reader, which would otherwise read a number per
 * character typed. The other is a polite live region that follows a second
 * after typing stops, and is what the field is described by, so the count is
 * also read when the field takes focus.
 *
 * `maximum` does not set `maxlength`. That attribute truncates a paste without
 * a word, at the moment a reader is least likely to notice what was lost. Past
 * the maximum the field is marked invalid and the count goes negative; the
 * application's `error` says what to do, and its server refuses the excess.
 *
 * **A counted field needs a client parent.** `remainingLabel` is a function,
 * and a Server Component cannot pass a function to a client one: render a
 * `TextArea` with `maximum` from a file that is itself `'use client'`. Without
 * `maximum` it takes nothing but serialisable props and renders from either.
 *
 * `ref` reaches the textarea.
 *
 * `ruled` draws a writing line under every line of text, and the area grows
 * with what is written, `rows` being its least height. `numbered` hangs a
 * column of line numbers beside it, for a list read line by line such as
 * recovery codes: the numbers are decoration, hidden from a screen reader and
 * drawn by the stylesheet so that a selection never copies them. A numbered
 * area does not wrap a long line, it scrolls sideways, and it is as tall as its
 * lines, so each number stays beside its line. `mono` sets the mono face.
 * Read-only, a ruled or numbered area is a written page: no box and no writing
 * lines, a dashed rule under the words.
 *
 * The count is the length of the value as the browser holds it, in UTF-16 units.
 * A server that trims, counts a line break as two characters, or counts code
 * points can differ, and is the authority when it does. Pass `count`, a
 * function from the value to its number, to measure as the server does:
 * `count={(text) => [...text.trim()].length}`. The remaining number, the
 * invalid state and the announcement all follow it.
 *
 * `maxLength` is the browser's own, as `TextField`'s and `EditableTitle`'s are,
 * and it passes through to the textarea unchanged. It stops typing and a paste at
 * the limit **without a word**: nothing here says that it did, and the package
 * writes no sentence for it. Where a reader needs to know the limit, say it in
 * the `hint`, or use `maximum` with a `remainingLabel`, which counts aloud and
 * lets the excess be seen and fixed. `maxLength` counts UTF-16 units, as the
 * default count does; with a `count` that measures otherwise the two can
 * disagree, and then `maximum` is the one the reader is told. The counter
 * describes the native limit only where `maxLength` and `maximum` are the same
 * number in the same unit; leave `maxLength` out where a person must see what
 * runs over, since the browser stops the text at the limit and nothing is left
 * to run over.
 */
type CountProps =
  | {
      /** The most characters the field takes. */
      maximum: number;
      /** The count, in words. Called with the number remaining, negative when over. */
      remainingLabel: (remaining: number) => ReactNode;
      /**
       * How the value is measured against `maximum`. Leave it out for the length of the string, which is the units of
       * the browser. Pass a function where the server counts otherwise: code points, or after trimming white space.
       * It is called with the value as the browser holds it, on every change, so keep it cheap and pure.
       */
      count?: (value: string) => number;
    }
  | { maximum?: undefined; remainingLabel?: undefined; count?: undefined };

type LineProps = {
  /** A writing line under every line of text. The area grows with what is written, and `rows` is its least height. */
  ruled?: boolean;
  /** A number beside every line, drawn by the stylesheet: not read, not selected, not copied. Lines do not wrap. */
  numbered?: boolean;
  /** The mono face, for codes and identifiers. */
  mono?: boolean;
};

/** How long typing has to stop before the count is announced. */
const ANNOUNCE_AFTER_MS = 1000;

const lineCount = (text: string) => text.split('\n').length;

export const TextArea = forwardRef<
  HTMLTextAreaElement,
  FieldProps & {
    /** Keeps the label for a screen reader and takes it off the page, where what is round the field already says it. */
    labelHidden?: boolean;
  } &
    CountProps &
    LineProps &
    Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'placeholder' | 'aria-invalid' | 'children'>
>(function TextArea(
  {
    label,
    labelHidden,
    hint,
    error,
    id,
    className,
    maximum,
    remainingLabel,
    count,
    ruled,
    numbered,
    mono,
    onChange,
    'aria-describedby': describedby,
    ...textarea
  },
  ref,
) {
  const ownId = useId();
  const fieldId = id ?? ownId;
  const countId = `${fieldId}-count`;

  const { value, defaultValue } = textarea;
  const measure = count ?? ((text: string) => text.length);
  const [ownLength, setOwnLength] = useState(typeof defaultValue === 'string' ? measure(defaultValue) : 0);
  const length = typeof value === 'string' ? measure(value) : ownLength;

  const [announced, setAnnounced] = useState(length);
  useEffect(() => {
    const timer = setTimeout(() => setAnnounced(length), ANNOUNCE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [length]);

  const counted = maximum !== undefined;
  const over = counted && length > maximum;

  // A numbered area is as tall as its lines and never scrolls them up and down, so a number stays beside its line.
  const [ownLines, setOwnLines] = useState(typeof defaultValue === 'string' ? lineCount(defaultValue) : 1);
  const rows = numbered
    ? Math.max(textarea.rows ?? 2, typeof value === 'string' ? lineCount(value) : ownLines)
    : textarea.rows;

  const area = (
    <textarea
      {...textarea}
      ref={ref}
      id={fieldId}
      className="ekd-field-input"
      rows={rows}
      // Not wrapped where numbered: a line that wrapped would take two lines of the page for one number.
      wrap={numbered ? 'off' : textarea.wrap}
      data-ruled={ruled || undefined}
      data-mono={mono || undefined}
      // The least height of an area that sizes itself: a ruled one, and a numbered one.
      style={ruled || numbered ? ({ '--ekd-area-rows': rows ?? 2, ...textarea.style } as CSSProperties) : textarea.style}
      aria-invalid={error != null || over || undefined}
      aria-describedby={describedBy(
        hint != null && hintId(fieldId),
        counted && countId,
        error != null && errorId(fieldId),
        describedby,
      )}
      onChange={(event) => {
        setOwnLength(measure(event.target.value));
        if (numbered) setOwnLines(lineCount(event.target.value));
        onChange?.(event);
      }}
    />
  );

  return (
    <FieldShell id={fieldId} label={label} labelHidden={labelHidden} hint={hint} error={error} className={className}>
      {numbered ? (
        <div className="ekd-field-numbered">
          {/* Empty: the stylesheet's counter writes each number, so there is no text to select or copy. */}
          <div className="ekd-field-numbers" aria-hidden="true">
            {Array.from({ length: rows as number }, (_, index) => (
              <span key={index} />
            ))}
          </div>
          {area}
        </div>
      ) : (
        area
      )}
      {counted ? (
        <>
          <p className="ekd-field-count" data-over={over || undefined} aria-hidden="true">
            {remainingLabel(maximum - length)}
          </p>
          <p id={countId} className="sr-only" aria-live="polite">
            {remainingLabel(maximum - announced)}
          </p>
        </>
      ) : null}
    </FieldShell>
  );
});
