import { useId, type ReactNode } from 'react';
import { describedBy, hintId, type FieldProps } from './Field.js';

/**
 * A setting that a person is shown and may not change: a label above a value, drawn as the label and the value of
 * `TextField` and `Listbox` are, so that it stands among them in a panel and reads as one of them.
 *
 *   <ReadOnlyField label="Document language" hint="Set by the owner of the document.">Greek</ReadOnlyField>
 *
 * The value is the children, so it is words or whatever words are made of (a name with a flag beside it). The box
 * is the read-only field's: no inset ground, which means "type here", and a dashed boundary at control contrast,
 * the same as a `TextField` given `readOnly`. It has no chevron and no pointer cursor, and nothing in it takes
 * focus or a press.
 *
 * What it is to a screen reader: a group named by the label, holding the value as text. The label is said once, as
 * the group's name, with the value after it: the label that is drawn is hidden from the tree, so it is not read a
 * second time. A screen reader that lists groups finds it by the label. It is no control: no `textbox`, no
 * `combobox`, no `button`, and it is not in the Tab order, because there is nothing to do with it. A `hint`, which
 * should say why the value cannot be changed, describes the group.
 *
 * Which of the three to use for a value that cannot be changed:
 * - this one, for a setting that is the same as the box beside it but fixed (the document's language where the
 *   person may not set it);
 * - `TextField` with `readOnly`, where the value is to be selected and copied, such as an address: it is a text
 *   box, a stop in the Tab order, and said to be read only;
 * - `KeyValue`, for a list of facts about something that is not a setting.
 *
 * Server-safe: it holds no state. `className` lands on the wrapper, which is what an application places.
 *
 * Styles ship in `@ekdotico/domico/styles/form.css`.
 */
export type ReadOnlyFieldProps = Omit<FieldProps, 'error'> & {
  /** The value, as it would stand in the box. */
  children: ReactNode;
  /** The wrapper's id. The label and the hint derive theirs from it. */
  id?: string;
  className?: string;
};

export function ReadOnlyField({ label, hint, children, id, className }: ReadOnlyFieldProps) {
  const own = useId();
  const fieldId = id ?? own;
  const labelId = `${fieldId}-label`;
  return (
    <div
      id={fieldId}
      className={['ekd-field', className].filter(Boolean).join(' ')}
      role="group"
      aria-labelledby={labelId}
      aria-describedby={describedBy(hint != null && hintId(fieldId))}
    >
      {/* Out of the tree here and still the group's name, which a reference reads whether or not it is hidden: in
          the tree as well, the label was said twice before the value. */}
      <span id={labelId} className="ekd-field-label" aria-hidden="true">
        {label}
      </span>
      {hint != null ? (
        <p id={hintId(fieldId)} className="ekd-field-hint">
          {hint}
        </p>
      ) : null}
      <div className="ekd-field-value">{children}</div>
    </div>
  );
}
