import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { FieldShell, describedBy, errorId, hintId, type FieldProps } from './Field.js';

/**
 * A single-line field with a visible label, an optional hint, and a message.
 *
 *   <TextField
 *     id="email"
 *     name="email"
 *     type="email"
 *     label="Email address"
 *     autoComplete="username"
 *     required
 *     error={fault.email}
 *   />
 *
 * A native `<input>`, and every attribute it takes passes through: `name`,
 * `type`, `autoComplete`, `required`, `disabled`, `defaultValue`, `value` with
 * `onChange`. `ref` reaches the input, for a form library or for moving focus.
 * Server-safe: it holds no state, so a server component renders it inside a
 * form with a server action.
 *
 * `readOnly` is the native attribute and has a presentation of its own: a
 * value to read and copy, such as the address an invitation was sent to. The
 * field keeps its ink and its place in the Tab order, and its text can be
 * selected; it loses the inset ground, which means "type here", and its
 * boundary is dashed. Say in the hint why the value cannot be changed. It is
 * not `disabled`, which takes the field out of the Tab order and out of the
 * submitted form. `PasswordField`, `OneTimeCodeField` and `TextArea` draw the
 * state the same way.
 *
 * `error` marks the field `aria-invalid` and is named by `aria-describedby`,
 * with the hint, so both are read when the field takes focus. Pass `id` where a
 * `FormFault` links to the field; without one the field makes its own.
 *
 * `className` lands on the wrapper, which is what an application places.
 *
 * `mono` sets the mono face, for an identifier or a line of code, with its
 * contextual alternates off, as a mono `TextArea` does.
 *
 * `compact` and `labelHidden` make the small field of a document's bar, the
 * find field beside its buttons:
 *
 *   <TextField compact labelHidden label="Find" placeholder="Find in the document" type="search" />
 *
 * `labelHidden` keeps the label for a screen reader, and it is still required,
 * since it is the field's name. Only a field with its label hidden may give a
 * `placeholder`, which is drawn in `--fg-2` and is gone at the first keystroke:
 * a label that stood above the field says what it is for for good, and a
 * placeholder does not. `compact` is a small field, 32px tall at its least and
 * 44px by touch.
 *
 * Styles ship in `@ekdotico/domico/styles/form.css`.
 */
export type TextFieldProps = FieldProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'placeholder' | 'aria-invalid' | 'children'> & {
    /** The mono face, for codes and identifiers. */
    mono?: boolean;
    /**
     * The small field, for a bar or a toolbar of a document and not for a form: the type one step down and half the
     * padding, 32px tall at its least (44px where the pointer is coarse or the window is under 760px wide). Beside
     * a row of small buttons.
     */
    compact?: boolean;
  } & (
    | {
        /** Draws the label above the field. The default. */
        labelHidden?: false;
        /** A field with its label drawn has no placeholder: the label says what the field is for. */
        placeholder?: never;
      }
    | {
        /**
         * Keeps the label for a screen reader and takes it off the page, for a field whose purpose the bar or the row
         * round it makes plain. The label is still required: it is the field's name. It is words, so that nothing and
         * an element with no text are refused; the empty string, which no type refuses, throws a `TypeError` at render.
         */
        labelHidden: true;
        label: string;
        /**
         * What the empty field shows, which is gone at the first keystroke, in `--fg-2` (4.5:1 on the field's ground
         * in every palette). It does not name the field, and it is only allowed where the label is hidden: say what
         * the field is for in `label`, and what to type in the placeholder, which may be the same words.
         */
        placeholder?: string;
      }
  );

// `forwardRef` rather than a `ref` prop: the peer range starts at React 18,
// where a function component is not handed its ref.
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, id, className, mono, compact, labelHidden, 'aria-describedby': describedby, ...input },
  ref,
) {
  const ownId = useId();
  const fieldId = id ?? ownId;
  // The label of a hidden label is seen by nobody, so an empty one would go unnoticed and leave the field nameless.
  if (labelHidden && (label == null || (typeof label === 'string' && label.trim() === ''))) {
    throw new TypeError('TextField: a field with labelHidden needs a label, since the label is its name');
  }
  return (
    <FieldShell
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      className={className}
      labelHidden={labelHidden}
      size={compact ? 'small' : undefined}
    >
      <input
        type="text"
        {...input}
        ref={ref}
        id={fieldId}
        className="ekd-field-input"
        data-mono={mono || undefined}
        aria-invalid={error != null || undefined}
        aria-describedby={describedBy(
          hint != null && hintId(fieldId),
          error != null && errorId(fieldId),
          describedby,
        )}
      />
    </FieldShell>
  );
});

/**
 * The field for a one-time code: the second step of a sign-in, a confirmation.
 *
 *   <OneTimeCodeField id="code" name="code" label="Six-digit code" error={fault.code} />
 *
 * One input, not a box per digit. A row of boxes is six fields to a screen
 * reader and breaks paste, the phone's own code suggestion, and a password
 * manager, each of which hands over the whole code at once.
 *
 * `autoComplete="one-time-code"` lets a phone offer the code it has just
 * received, and `inputMode="numeric"` asks for the keypad.
 *
 * No `maxLength`. A code is often shown, and so copied, in groups — "123 456",
 * "123-456" — and a length limit cuts the last digit off a paste without a
 * word. The `pattern` is `digits` digits with at most one space or hyphen
 * between each two, so the browser's own check accepts a grouped code too.
 * **The server strips the separators**, and decides whether the code is right;
 * the value arrives as it was typed. Put `noValidate` on the form if the
 * browser's own bubble is not wanted.
 */
export const OneTimeCodeField = forwardRef<
  HTMLInputElement,
  Omit<TextFieldProps, 'type' | 'inputMode' | 'pattern' | 'maxLength' | 'autoComplete' | 'mono' | 'compact' | 'labelHidden' | 'placeholder'> & {
    /** How many digits the code has. */
    digits?: number;
  }
>(function OneTimeCodeField({ digits = 6, ...field }, ref) {
  const count = Number.isInteger(digits) && digits > 0 ? digits : 6;
  return (
    <TextField
      {...field}
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern={count > 1 ? `[0-9](?:[ \\-]?[0-9]){${count - 1}}` : '[0-9]'}
      spellCheck={false}
      data-code=""
    />
  );
});
