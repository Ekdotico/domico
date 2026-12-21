'use client';

import * as ReactDOM from 'react-dom';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ComponentType, ReactElement, ReactNode } from 'react';
import type { IconProps } from './icons.js';
import { Tooltip } from './Tooltip.js';

/**
 * A button, in four variants, which can report an operation in flight.
 *
 *   <Button variant="primary" type="submit" pendingLabel="Signing in…">Sign in</Button>
 *   <Button onClick={close}>Cancel</Button>
 *   <Button variant="destructive" onClick={remove}>Delete account</Button>
 *
 * A native `<button>`; its attributes pass through. `type` defaults to
 * `button`, not to the platform's `submit`, so a button dropped into a form
 * does not submit it by accident.
 *
 * - `primary` is the accent, and there is one per view.
 * - `secondary`, the default, is a hairline at control contrast.
 * - `quiet` has no boundary at rest, for an action beside the main ones.
 * - `destructive` takes the danger hairline. Its label names what is removed:
 *   "Delete account", not "Delete".
 *
 * `edge="start"` or `edge="end"` (quiet only) sets the button's text on the edge
 * of the column when it leads or ends a row, by a negative margin of the
 * padding and the border: the box, the press area and the focus ring are
 * unchanged and reach that far outside the column, so the container must not
 * clip them. Not for an icon-only button.
 *
 * With a `pendingLabel` a button is as wide as the longer of its two labels, so
 * nothing moves when the operation starts. `holdWidth={false}` (quiet only)
 * gives that up: the button is as wide as the label shown, so its hover wash
 * ends with the word, and it grows when the pending label shows. For a quiet
 * button that ends its row, where what moves is what stands before it.
 *
 * The pending state is the one `GateSubmitButton` has always had, moved here
 * so that button is this one with the gate's class and defaults.
 *
 * `aria-disabled` and a click guard rather than `disabled`, from praktico's
 * gate. The button holds focus at the moment it is pressed, and disabling a
 * focused element drops focus to <body> in every engine: the reader lost their
 * place, and met the refusal message from the top of the document (WCAG 2.4.3).
 * The click guard also catches implicit submission: Enter in a field dispatches
 * a click on the form's submit button, and the guard cancels it.
 *
 * With a `pendingLabel` the label names the operation in progress, and the
 * button is `aria-live="polite"`, because a label changing on the focused
 * control is not reliably announced on its own. Without one the label stays
 * and the button is `aria-busy` alone.
 *
 * `pending` is read from `useFormStatus` where the installed React has it (19
 * and later), for a `type="submit"` button only: a Cancel button inside the
 * same form is not waiting on anything. Pass `pending` to override it — for a
 * form the button is not inside, for an operation that is not a form action,
 * or under React 18, where the hook does not exist.
 *
 * `disabled` still passes through, for an action that is unavailable rather
 * than in flight. Prefer saying why beside the button to disabling it. Where
 * the button must stay a stop for the keyboard, as in a `Toolbar`, whose arrow
 * keys skip a `disabled` control, give `unavailable` instead: the same
 * `aria-disabled` and click guard as a pending button, with no `aria-busy`.
 * Inside a `Toolbar` it is drawn as a disabled `ToggleButton` is, faded ink on
 * no ground; elsewhere as `disabled` is.
 *
 * Navigation is `ButtonLink`, below; an action is `Button`.
 *
 * Styles ship in `@ekdotico/domico/styles/button.css`.
 */

type FormStatus = { pending: boolean };

// Read once, at module scope, so every render calls the same hook — or none.
// `import * as` rather than a named import: under React 18 the name is absent,
// and a named import of a missing binding is an error in a strict ES module.
const useFormStatus: () => FormStatus =
  (ReactDOM as unknown as { useFormStatus?: () => FormStatus }).useFormStatus ??
  (() => ({ pending: false }));

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'destructive' | 'destructive-filled';

/**
 * `small` is the 32px button (44px where the pointer is coarse or the window is under 760px wide): 13px type, 12px
 * inline padding and a 14px icon, for a row of controls that stands beside text, such as a code block's header.
 * `medium`, the default, is the 40px button with a 16px icon.
 */
export type ButtonSize = 'medium' | 'small';

/**
 * The edge of a row a quiet button leads or ends: its text then stands on the
 * edge of the column, and its box, press area and focus ring reach past it.
 */
export type ButtonEdge = 'start' | 'end';

/** `edge` is for the quiet variant alone: no other variant has an edge to give up. */
type ButtonShape =
  | { variant: 'quiet'; edge?: ButtonEdge }
  | { variant?: Exclude<ButtonVariant, 'quiet'>; edge?: never };

/** `holdWidth` is for the quiet variant alone: another draws its box at rest, and the box would be seen to change. */
type ButtonWidth =
  | {
      variant: 'quiet';
      /** `false`: as wide as the label shown, not as the longer of the label and the `pendingLabel`. Default `true`. */
      holdWidth?: boolean;
    }
  | { variant?: Exclude<ButtonVariant, 'quiet'>; holdWidth?: never };

type PendingButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-disabled' | 'aria-busy'> & {
  /** The label while the operation is in flight: the operation, named. */
  pendingLabel?: ReactNode;
  /** Overrides the form status. */
  pending?: boolean;
};

/** What `Button` adds to the behaviour: the icon drawn before each label, and the width kept while pending. */
type HeldWidth = {
  /** The icon, drawn before the label and before the pending label, so the pair stays whole. */
  lead?: ReactNode;
  /** Both labels share one cell, so the button is as wide as the longer and does not move when it changes. */
  holdWidth?: boolean;
  /** Not available now, and still a focus stop: `aria-disabled` and a click guard, with none of a pending button's `aria-busy`. */
  unavailable?: boolean;
};

/**
 * The behaviour without the skin. Internal: `Button` and `GateSubmitButton`
 * are this with a class each, so the pending state is written once.
 */
export function PendingButton({
  type = 'button',
  pendingLabel,
  pending: pendingOverride,
  onClick,
  children,
  lead,
  holdWidth,
  unavailable,
  ...button
}: PendingButtonProps & HeldWidth) {
  const status = useFormStatus();
  const pending = pendingOverride ?? (type === 'submit' && status.pending);
  // Both labels are drawn, one cell on top of the other. The one not shown is `visibility: hidden` and `aria-hidden`,
  // each of which takes it out of the accessibility tree whatever the stylesheet is or is not loaded, so the name is
  // read once and the live region says the change once.
  const body =
    holdWidth && pendingLabel != null ? (
      <span className="ekd-button-labels">
        <span className="ekd-button-label" data-hidden={pending ? '' : undefined} aria-hidden={pending ? true : undefined}>
          {lead}
          {children}
        </span>
        <span className="ekd-button-label" data-pending-label="" data-hidden={pending ? undefined : ''} aria-hidden={pending ? undefined : true}>
          {lead}
          {pendingLabel}
        </span>
      </span>
    ) : pending && pendingLabel != null ? (
      pendingLabel
    ) : (
      <>
        {lead}
        {children}
      </>
    );
  return (
    <button
      // Before the spread, so an `aria-live` the application sets is kept.
      aria-live={pendingLabel != null ? 'polite' : undefined}
      {...button}
      type={type}
      aria-disabled={pending || unavailable || undefined}
      aria-busy={pending || undefined}
      onClick={(event) => {
        if (pending || unavailable) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
    >
      {body}
    </button>
  );
}

/** A domico icon component, as `icons` exports them: `SearchIcon`, not `<SearchIcon />`. */
export type ButtonIcon = ComponentType<IconProps>;

/**
 * The icon drawn before a label: 16px on the medium button and 14px on the small one, decorative (the label names
 * the control), with the button's own gap between them. These are the prototype's drawn boxes, and not the size it
 * asks for: its icon component draws an 18 or a 16 at seven eighths of it (15.75px and 14px), so a button that
 * drew an 18px glyph would be 2.25px wider than the prototype's, where 16px is a quarter of a pixel under it.
 */
function iconFor(Icon: ButtonIcon | undefined, size: ButtonSize): ReactNode {
  return Icon ? <Icon size={size === 'small' ? 14 : 16} /> : null;
}

/**
 * The two shapes a button with an icon takes.
 *
 * With children, the icon sits before them and the children name the control.
 * With an icon and no children the button is icon-only, and then `label` is
 * required: it is the accessible name (`aria-label`) and the text of a
 * `Tooltip` on hover and on keyboard focus, so the two are identical
 * (Expression Guidelines §5.1 rule 13). TypeScript refuses the nameless form.
 * `label` is `never` beside children: the children are the name.
 *
 * An icon-only button is a square the size of the target (40px, 44px where the pointer is coarse) with a 16×16 glyph
 * (WCAG 2.5.8). It takes the same variants as a labelled one. Write the label
 * as the term a labelled button would carry, naming its object where the
 * target is ambiguous: "Delete document", not "Delete". A touch has no hover,
 * so where width allows, prefer a visible word. The tooltip needs
 * `@ekdotico/domico/styles/tooltip.css` as well as `button.css`.
 *
 * The union is the whole guard, and a type is not a runtime check. Its known
 * gap: children that are only `undefined` or `null` at run time, such as
 * `{maybeText}`, type as the first shape, so a labelless icon-only button can
 * still be built that way. Write the icon-only form with no children at all.
 */
export type ButtonContent =
  | {
      children: ReactNode;
      /** An icon drawn before the label, at 16px. It is lost while a `pendingLabel` shows. */
      icon?: ButtonIcon;
      label?: never;
    }
  | {
      children?: undefined;
      /** With no children, the button is icon-only. */
      icon: ButtonIcon;
      /** The accessible name and the tooltip text. Required when there are no children. */
      label: string;
    };

/** Wraps an icon-only control in the tooltip that repeats its name, with the key hint the application gives. */
function named(iconOnly: boolean, label: string | undefined, control: ReactElement, keyHint?: ReactNode): ReactElement {
  return iconOnly && label ? (
    <Tooltip content={label} keyHint={keyHint}>
      {control}
    </Tooltip>
  ) : (
    control
  );
}

export function Button({
  variant = 'secondary',
  size = 'medium',
  edge,
  holdWidth,
  keyHint,
  unavailable,
  className,
  icon,
  label,
  children,
  ...button
}: Omit<PendingButtonProps, 'children'> &
  ButtonShape &
  ButtonWidth &
  ButtonContent & {
    size?: ButtonSize;
    /**
     * A key hint (`<Kbd shortcut="f" />`) after the name in the tooltip of an icon-only button, which draws that
     * tooltip itself. Pair it with `aria-keyshortcuts` on the button: the hint is a picture and a screen reader
     * hears the shortcut from the attribute. Nothing on a button with words, which the application wraps in a
     * `Tooltip` of its own.
     */
    keyHint?: ReactNode;
    /**
     * The action is not available now, and the button stays a focus stop: `aria-disabled="true"` and a press that
     * does nothing, where `disabled` takes the button out of the Tab order and out of a toolbar's arrow keys, and
     * drops focus to the page if the button held it. Drawn as `disabled` is, and in a `Toolbar` as a disabled
     * `ToggleButton` is: faded ink on no ground. Say why beside the button where the reason is not plain.
     */
    unavailable?: boolean;
  }) {
  const iconOnly = icon != null && children == null;
  return named(
    iconOnly,
    label,
    <PendingButton
      {...button}
      aria-label={iconOnly ? label : button['aria-label']}
      className={['ekd-button', className].filter(Boolean).join(' ')}
      data-variant={variant}
      data-size={size === 'small' ? 'small' : undefined}
      data-edge={variant === 'quiet' ? edge : undefined}
      data-hold-width={variant === 'quiet' && holdWidth === false ? 'false' : undefined}
      data-icon-only={iconOnly ? '' : undefined}
      // A quiet button whose icon and pending label stand in one held cell has the same padding on both sides.
      data-leading-icon={icon != null && !iconOnly && !(variant === 'quiet' && button.pendingLabel != null) ? '' : undefined}
      lead={iconFor(icon, size)}
      holdWidth
      unavailable={unavailable}
    >
      {children}
    </PendingButton>,
    keyHint,
  );
}

/**
 * A link that looks like a button: for navigation, not for an action.
 *
 *   <ButtonLink variant="primary" href="/apply">Apply</ButtonLink>
 *   <ButtonLink href="https://example.org/form" target="_blank" rel="noreferrer">Open the form</ButtonLink>
 *
 * A native `<a>`; its attributes pass through, and `href` is required. It takes
 * the same four variants and the same `.ekd-button` skin as `Button`, so the
 * two sit side by side at one height. If the control changes state on the page
 * (saves, deletes, opens a dialog), use `Button`: a link that does that is
 * announced as a link and does not respond to Space.
 *
 * There is no pending or disabled state: a link that is not available is not
 * rendered, or is text with the reason beside it.
 *
 * The stylesheet keeps the colour, background, border and no-underline of the
 * skin in every state (`:link`, `:visited`, `:hover`, `:active`,
 * `:focus-visible`) against an application's own link rules, up to a
 * specificity of (0,2,1) and without `!important`. Do not put `.ekd-button` on
 * an `<a>` yourself; use this.
 *
 * Height is the same as `Button`'s, about 40px. WCAG 2.5.8 asks for 24px; an
 * application that wants 44px adds `padding-block` to its own class.
 *
 * Styles ship in `@ekdotico/domico/styles/button.css`.
 */
export function ButtonLink({
  variant = 'secondary',
  size = 'medium',
  edge,
  className,
  icon,
  label,
  children,
  ...link
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children'> & {
  href: string;
  size?: ButtonSize;
} & ButtonShape &
  ButtonContent) {
  const iconOnly = icon != null && children == null;
  return named(
    iconOnly,
    label,
    <a
      {...link}
      aria-label={iconOnly ? label : link['aria-label']}
      className={['ekd-button', className].filter(Boolean).join(' ')}
      data-variant={variant}
      data-size={size === 'small' ? 'small' : undefined}
      data-edge={variant === 'quiet' ? edge : undefined}
      data-icon-only={iconOnly ? '' : undefined}
      data-leading-icon={icon != null && !iconOnly ? '' : undefined}
    >
      {iconFor(icon, size)}
      {children}
    </a>,
  );
}
