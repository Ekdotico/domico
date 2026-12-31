import { useId, type ReactNode } from 'react';
import { describedBy, errorId, hintId, type FieldProps } from './Field.js';

export type FieldGroupProps = FieldProps & {
  /**
   * The control, drawn by the application. It is given the ids of the hint and the message, for its
   * `aria-describedby`: put them on what takes focus, where they are heard.
   */
  children: (describedBy: string | undefined) => ReactNode;
  /** The wrapper's id. The label, the hint and the message derive theirs from it. It is not the control's. */
  id?: string;
  className?: string;
};

/**
 * The label, the hint and the message of a field, round a control the package does not draw: a list of what is
 * linked and the button that changes it.
 *
 *   <FieldGroup label="Interviews" error={fault}>
 *     {(describedBy) => (
 *       <>
 *         <ul>…</ul>
 *         <Button id="interviews" aria-describedby={describedBy}>Change links</Button>
 *       </>
 *     )}
 *   </FieldGroup>
 *
 * It is a group named by the label, and the control keeps a name of its own: a `<label>` would put the field's name
 * in place of the button's words. Where the package has the control, use that one: `TextField`, `Select`, `Listbox`,
 * `DateField`, `Checkbox` and `RadioGroup` have the three already.
 *
 * As in every field, the message is not announced by itself: `FormFault` at the head of the form is, and its
 * `fieldId` is the id of the control.
 *
 * Server-safe: it holds no state.
 *
 * Styles ship in `@ekdotico/domico/styles/form.css`.
 */
export function FieldGroup({ label, hint, error, children, id, className }: FieldGroupProps) {
  const own = useId();
  const groupId = id ?? own;
  const labelId = `${groupId}-label`;
  return (
    <div id={groupId} className={['ekd-field', className].filter(Boolean).join(' ')} role="group" aria-labelledby={labelId}>
      {/* Out of the tree here and still the group's name, as in `ReadOnlyField`: it is said once. */}
      <span id={labelId} className="ekd-field-label" aria-hidden="true">
        {label}
      </span>
      {hint != null ? (
        <p id={hintId(groupId)} className="ekd-field-hint">
          {hint}
        </p>
      ) : null}
      {children(describedBy(hint != null && hintId(groupId), error != null && errorId(groupId)))}
      {error != null ? (
        <p id={errorId(groupId)} className="ekd-field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
