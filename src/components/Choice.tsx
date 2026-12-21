import {
  forwardRef,
  useId,
  type ComponentPropsWithoutRef,
  type FieldsetHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { describedBy, errorId, hintId, type FieldProps } from './Field.js';
import { Tooltip } from './Tooltip.js';

/**
 * RadioGroup and Checkbox — the two native choices, each with its label.
 *
 *   <RadioGroup
 *     id="kind"
 *     name="kind"
 *     legend="Kind of feedback"
 *     options={[
 *       { value: 'problem', label: 'Problem' },
 *       { value: 'idea', label: 'Idea' },
 *       { value: 'other', label: 'Other' },
 *     ]}
 *     required
 *   />
 *
 *   <Checkbox name="rename" label="Editors can rename the document" defaultChecked />
 *
 * Both are the platform's own inputs, drawn from tokens. The arrow keys, the
 * single Tab stop of a radio group, Space, form submission and the browser's
 * own `required` check are the platform's, and nothing here restates them.
 * Server-safe: neither holds state.
 *
 * Styles ship in `@ekdotico/domico/styles/form.css`. A segmented group with a
 * drawing-only choice also needs `@ekdotico/domico/styles/tooltip.css`.
 */

export interface RadioOption {
  /** What the form submits. */
  value: string;
  label: ReactNode;
  disabled?: boolean;
  /** `look="segmented"` only: a drawing before the word, hidden from a screen reader. */
  icon?: ReactNode;
  /**
   * `look="segmented"` only: the drawing alone. The word stays for a screen
   * reader and a tooltip shows it, by hover, focus or a finger held on it.
   * Ignored without `icon`.
   */
  iconOnly?: boolean;
}

/**
 * A `<fieldset>` named by its `<legend>`, which is how a screen reader comes
 * to say the question before each answer.
 *
 * None is selected unless `defaultValue` or `value` says so. A preselected
 * answer is one the reader did not give, and a form cannot tell it from one
 * they did.
 *
 * The hint and the message are named by the fieldset. `aria-invalid` is not a
 * state a group of native radios takes, so a fault is carried by the message,
 * by `required` on the inputs, and by `data-invalid` for the stylesheet.
 *
 * The first radio carries the group's `id` and the rest derive theirs from it,
 * so a `FormFault` link to the group lands on a control that can take focus.
 *
 * `look="segmented"` draws the same radios as one bar with a thumb on the
 * chosen one. Nothing about the group changes: it is a look and not another
 * control, so the arrow keys, the one Tab stop and the form value are the
 * platform's. The thumb changes place by a fade; it does not slide. Unsized it
 * is a form's bar (36px, 40 by touch); `size="medium"` and `size="small"` are
 * for a panel and for a bar over a block. `fill` takes the whole line.
 * `legendHidden` keeps the question for a screen reader only.
 */
export function RadioGroup({
  legend,
  hint,
  error,
  name,
  options,
  defaultValue,
  value,
  onChange,
  required,
  disabled,
  id,
  className,
  look,
  size,
  fill,
  legendHidden,
  'aria-describedby': describedby,
  ...fieldset
}: Omit<FieldProps, 'label'> &
  Omit<FieldsetHTMLAttributes<HTMLFieldSetElement>, 'onChange' | 'defaultValue' | 'children' | 'name'> & {
  /** The question. It names the group. */
  legend: ReactNode;
  /** The name the chosen value is submitted under. */
  name: string;
  options: readonly RadioOption[];
  /** The option selected at first, where there is a reason for one. */
  defaultValue?: string;
  /** The selected option, for a group the application controls. */
  value?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  /** Disables every option. */
  disabled?: boolean;
  id?: string;
  className?: string;
  /** `segmented` draws the choices as one bar. Two to five short ones. */
  look?: 'list' | 'segmented';
  /** The bar's size, where it is smaller than a form's. */
  size?: 'medium' | 'small';
  /** The bar takes the whole line, its segments sharing it. */
  fill?: boolean;
  /** Keeps the legend for a screen reader and takes it off the page. */
  legendHidden?: boolean;
}) {
  const ownId = useId();
  const groupId = id ?? ownId;
  const radio = (option: RadioOption, index: number, inputClass: string) => (
    <input
      type="radio"
      id={index === 0 ? groupId : `${groupId}-${index}`}
      className={inputClass}
      name={name}
      value={option.value}
      required={required}
      disabled={disabled || option.disabled}
      {...(value !== undefined
        ? { checked: value === option.value }
        : { defaultChecked: defaultValue === option.value })}
      onChange={onChange ? () => onChange(option.value) : undefined}
    />
  );
  const segment = (option: RadioOption, index: number) => {
    const iconOnly = option.iconOnly === true && option.icon != null;
    const label = (
      <label key={option.value} className="ekd-segment" data-glyph-only={iconOnly || undefined}>
        {radio(option, index, 'ekd-segment-input')}
        <span className="ekd-segment-face">
          {/* One box between the face's two paddings, which take what room it leaves. */}
          <span className="ekd-segment-content">
            {option.icon != null ? (
              <span className="ekd-segment-icon" aria-hidden="true">
                {option.icon}
              </span>
            ) : null}
            <span className={iconOnly ? 'sr-only' : 'ekd-segment-word'}>{option.label}</span>
          </span>
        </span>
      </label>
    );
    return iconOnly ? (
      <Tooltip key={option.value} content={option.label}>
        {label}
      </Tooltip>
    ) : (
      label
    );
  };
  return (
    <fieldset
      {...fieldset}
      className={['ekd-choice-group', className].filter(Boolean).join(' ')}
      data-invalid={error != null || undefined}
      aria-describedby={describedBy(
        hint != null && hintId(groupId),
        error != null && errorId(groupId),
        describedby,
      )}
    >
      <legend className={legendHidden ? 'ekd-choice-legend sr-only' : 'ekd-choice-legend'}>{legend}</legend>
      {hint != null ? (
        <p id={hintId(groupId)} className="ekd-field-hint">
          {hint}
        </p>
      ) : null}
      {look === 'segmented' ? (
        <div className={fill ? 'ekd-segmented ekd-segmented--fill' : 'ekd-segmented'} data-size={size}>
          {options.map(segment)}
        </div>
      ) : (
        options.map((option, index) => (
          <label key={option.value} className="ekd-choice">
            {radio(option, index, 'ekd-choice-input')}
            <span className="ekd-choice-label">{option.label}</span>
          </label>
        ))
      )}
      {error != null ? (
        <p id={errorId(groupId)} className="ekd-field-error">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/**
 * One checkbox, wrapped in its label, so the words are part of the target.
 *
 * A native `<input type="checkbox">`; its attributes pass through. The hint
 * and the message sit under the label and are named by `aria-describedby`;
 * `error` marks the box `aria-invalid`, which a checkbox does take. `ref`
 * reaches the input.
 *
 * `labelHidden` keeps the label for a screen reader and takes it off the page,
 * as `Select`'s does, for a box in a row of a table whose header already says
 * what it is about:
 *
 *   <TableHeaderCell scope="row">Editors</TableHeaderCell>
 *   <TableCell>
 *     <Checkbox name="rename-editors" label="Editors can rename" labelHidden />
 *   </TableCell>
 *
 * The label is still required, since it is the box's name, and it is still the
 * `<label>` the box sits in. The hidden words are positioned against that
 * label, so they stay inside the control and cannot lie outside an `overflow`
 * container that holds it (a table's scroll wrapper), where the reset's
 * `.sr-only` alone, with no positioned ancestor, was found to widen the page.
 * The label shrinks to the box with the 24px target of WCAG 2.5.8, so the
 * empty line beside the box does not toggle it. A `hint` and an `error` are
 * still drawn under the box; a box that has either is rarely one that wants
 * its label hidden.
 */
export const Checkbox = forwardRef<
  HTMLInputElement,
  FieldProps &
    Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'placeholder' | 'aria-invalid' | 'children'> & {
      /** Keeps the label for a screen reader and takes it off the page. */
      labelHidden?: boolean;
      /**
       * The checkbox is a row of a list of options: 44px tall where the pointer is coarse or the window is under 760px
       * wide, as an option row of a menu or a list is, with the box centred in it. The whole row is the label, so the
       * whole row toggles. A form's checkbox is as tall as its words, and is left as it was.
       */
      row?: boolean;
    }
>(function Checkbox(
  { label, hint, error, id, className, labelHidden, row, 'aria-describedby': describedby, ...input },
  ref,
) {
  const ownId = useId();
  const fieldId = id ?? ownId;
  return (
    <div className={['ekd-choice-field', className].filter(Boolean).join(' ')}>
      <label className={labelHidden ? 'ekd-choice ekd-choice--bare' : 'ekd-choice'} data-row={row ? '' : undefined}>
        <input
          {...input}
          ref={ref}
          type="checkbox"
          id={fieldId}
          className="ekd-choice-input"
          aria-invalid={error != null || undefined}
          aria-describedby={describedBy(
            hint != null && hintId(fieldId),
            error != null && errorId(fieldId),
            describedby,
          )}
        />
        <span className={labelHidden ? 'ekd-choice-label sr-only' : 'ekd-choice-label'}>{label}</span>
      </label>
      {hint != null ? (
        <p id={hintId(fieldId)} className="ekd-field-hint">
          {hint}
        </p>
      ) : null}
      {error != null ? (
        <p id={errorId(fieldId)} className="ekd-field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
});

/**
 * A switch: one setting that is on or off and takes effect as it is changed.
 *
 *   <Switch label="Focus on the line" checked={focus} onChange={(event) => setFocus(event.target.checked)} />
 *
 * A native `<input type="checkbox" role="switch">` in its label, so the words
 * are part of the target, Space toggles it, the form value is the platform's,
 * and a screen reader says "switch, on" or "off" from the checked state with no
 * `aria-checked` to keep in step. Its attributes pass through, as `Checkbox`'s
 * do, and `ref` reaches the input.
 *
 * Use a switch for a setting that applies at once and is read back as a state
 * of the page, such as a reading setting. Use `Checkbox` for an answer that is
 * sent with a form, or one of several chosen and then confirmed. The label is
 * visible and required, and it names the setting and not the action: "Focus on
 * the line", and not "Turn on focus on the line", since the state is what the
 * switch says. There is no `labelHidden`, no `error` (a switch is always a valid
 * answer) and no `role`: a switch whose name is not seen is not found.
 *
 * It is drawn as a track and a thumb, sized in `em` as the checkbox is, with
 * the track's boundary at control contrast whether on or off and the thumb
 * stepping across the track in `--dur-fast`, and not at all for a reader who
 * asks for reduced motion. The target is the whole label, 44px high by touch or
 * under 760px wide, as `Checkbox`'s `row` is. In forced colours the track takes
 * the system's own colours: the boundary and thumb in the text colour, and the
 * track in the highlight when on, so on and off differ by more than a hue.
 */
export const Switch = forwardRef<
  HTMLInputElement,
  Omit<ComponentPropsWithoutRef<typeof Checkbox>, 'labelHidden' | 'row' | 'error' | 'role' | 'type'>
>(function Switch(props, ref) {
  return <Checkbox {...props} ref={ref} role="switch" row />;
});
