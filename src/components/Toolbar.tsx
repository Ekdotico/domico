'use client';

import {
  forwardRef,
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { Tooltip } from './Tooltip.js';
import { TooltipPlacementContext } from './tooltipPlacement.js';
import { ChevronDownIcon, ChevronLeftIcon } from './icons.js';
import { useBeforePaint } from './viewport.js';

/**
 * Toolbar, ToolbarSeparator and ToggleButton: a row of controls with one Tab
 * stop, and the control that row is mostly made of.
 *
 *   <Toolbar label="Formatting" floating>
 *     <Tooltip content={<>Bold<Kbd shortcut="b" /></>}>
 *       <ToggleButton label="Bold" pressed={marks.bold} aria-keyshortcuts={shortcutAria('b')} onClick={toggleBold}>
 *         <BoldIcon />
 *       </ToggleButton>
 *     </Tooltip>
 *     <Tooltip content={<>Italic<Kbd shortcut="i" /></>}>
 *       <ToggleButton label="Italic" pressed={marks.italic} aria-keyshortcuts={shortcutAria('i')} onClick={toggleItalic}>
 *         <ItalicIcon />
 *       </ToggleButton>
 *     </Tooltip>
 *     <ToolbarSeparator />
 *     <MenuButton label="Table" items={tableActions} />
 *   </Toolbar>
 *
 * `role="toolbar"`, named by `label`. The WAI-ARIA toolbar pattern: the row is
 * one stop in the Tab order, and the arrow keys move between its controls, so
 * a keyboard reader passes nine buttons with one press and not nine. Left and
 * Right move and wrap at the ends, Home and End go to the first and the last,
 * and the row remembers which control had focus, so Tab returns to it. In a
 * right-to-left line the two arrows are exchanged.
 *
 * The controls are whatever is inside: `ToggleButton`, `Button`, the button of
 * a `MenuButton`, a link, a `Select`. They are found in the document and not
 * registered, so a control wrapped in a `Tooltip` is found too. What is inside
 * an element marked `data-toolbar-panel` is not: that is a panel the row opens
 * (the README has the pattern), and its controls keep Tab and the arrow keys.
 * Two limits follow from the keys:
 *
 * - A `Select` keeps Up and Down, which change its value, and gives the row
 *   Left and Right. Home and End stay the select's.
 * - A text field needs every one of those keys for its own caret, and a row
 *   that left them alone could not be left by keyboard once focus was in the
 *   field. Put a text field beside a toolbar, not in one.
 *
 * `floating` gives the row a surface of its own: the raised ground, a hairline
 * and a shadow, for a toolbar shown over a selection. **The application
 * places it**, and owns when it is shown, because the package cannot see the
 * editor's pointer state. Over a text selection it opens once the selection is
 * complete. While a pointer button is held down to drag a selection the toolbar
 * stays hidden, and it opens when the button is released, wherever that
 * happens. A selection made by keyboard shows it at once. A toolbar that
 * appeared and moved during the drag would cover the text being selected and
 * pull the eye away. The application also owes two things the package
 * cannot supply. A way to reach the toolbar from the text by keyboard, since
 * the toolbar is not in the text's Tab order while the caret is in a document:
 * every mark also has its own shortcut, and a key that moves focus to the
 * toolbar covers the rest. And Escape, to return focus to the text. Without
 * `floating` the row has no surface and sits in a block's header.
 *
 * A control that is not available now stays in the row when it says
 * `aria-disabled` (a `Button` given `unavailable`, a `ToggleButton` given the
 * attribute): the arrow keys reach it, so a screen reader finds that the action
 * exists, and it is drawn faded. `disabled` takes a control out of the row, which
 * is for one that is meant to be passed.
 *
 * `tooltipPlacement` is the side every tooltip in the row opens on, where it
 * fits: the category buttons, Back, an icon-only `Button`, and a `Tooltip` the
 * application puts round a tool without a `placement` of its own.
 *
 * Before the page is interactive every control is a Tab stop; the single stop
 * is set when the component mounts.
 *
 * Categories. Give the controls as `categories` instead of children and a
 * window under 760px shows them a category at a time:
 *
 *   <Toolbar label="Formatting" floating categories={[
 *     { label: 'Emphasis', icon: <BallpenIcon />, tools: <>{bold}{italic}</> },
 *     { label: 'Paragraph', icon: <PilcrowIcon />, tools: alignment },
 *     { tool: link },
 *   ]} />
 *
 * `narrow` asks for the under-760px form at any width, for an application
 * that has measured the room itself: the bar then stands in a place that
 * holds the row of categories and not the row of every tool.
 *
 * From 760px up the row is every tool in order, with a hairline between one
 * entry and the next, and a named group round each category's tools. Under
 * 760px it is one button per category, and each `tool` entry as itself. A
 * press on a category puts Back and that category's tools in the row. Back and
 * Escape return, with focus on the category that was open; a tooltip showing in
 * the row takes the first Escape. Focus follows the row only where it was
 * already in the row, or where no pointer made the click: over a selection a
 * touch must leave focus in the text, so a floating toolbar cancels `mousedown`
 * on its own buttons, as the application does on its tools.A category whose tools hold a pressed `ToggleButton` (or that is
 * given `on`) carries the pressed toggle's wash and bar, and says so to a
 * screen reader. Going back presses any button in the category that says
 * `aria-expanded="true"`, opening a category presses any single action that
 * does, and narrowing the window presses those in the categories it does not
 * show, so no panel or menu stays open out of sight. A held Enter or Space
 * presses a button once. A window that crosses 760px keeps focus in the row if
 * it was there: on the category that holds the tool that went, or on that
 * category's first tool, or on the row's first control where none of those can
 * take it.
 *
 * The buttons the component draws are named by tooltips, so import
 * `styles/tooltip.css` beside this component's sheet.
 *
 * Styles ship in `@ekdotico/domico/styles/toolbar.css`.
 */

const CONTROL = 'button, select, a[href]';

// What the row opens, and whose controls are its own: a menu, and a panel the application marks.
const OPENED = '[role="menu"], [data-toolbar-panel]';

/** Whether the stylesheets give an element a box. */
const drawn = (el: Element) => el.getClientRects().length > 0;

/**
 * The controls of a toolbar, in document order. Not the items of a menu that is open inside it, and not what is
 * inside a panel the toolbar holds (`data-toolbar-panel`): a panel's controls take Tab and the arrow keys for
 * themselves, and the row's one Tab stop stays on the row. With `onScreen`, only those with a box: a toolbar in
 * categories holds both its states, and the stylesheet shows one.
 */
function controls(root: HTMLElement, onScreen = false): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(CONTROL)].filter(
    (el) => !el.closest(OPENED) && !el.matches(':disabled') && (!onScreen || el.getClientRects().length > 0),
  );
}

/**
 * One entry of a toolbar given `categories`: a named category of controls, or one action that stays in the row as
 * itself.
 */
export type ToolbarEntry =
  | {
      /** The category's name, which names its button and its group. No two categories share one. */
      label: string;
      /** The drawing on the category's button in a narrow window. An icon, with no title of its own. */
      icon: ReactNode;
      /** The category's controls, as they would be written as children. */
      tools: ReactNode;
      /** Says something in the category is on, for a state that no pressed `ToggleButton` among the tools says. */
      on?: boolean;
      tool?: never;
    }
  | {
      /** One control that opens nothing and is in the row at every width. */
      tool: ReactNode;
      label?: never;
    };

const rule = (className?: string) => (
  <span
    className={['ekd-toolbar-separator', className].filter(Boolean).join(' ')}
    role="separator"
    aria-orientation="vertical"
  />
);

/** A category: its button for the narrow row, and the group of its tools with Back before them. */
function Category({
  entry,
  open,
  away,
  swapped,
  floating,
  backLabel,
  onDescription,
  placement,
  onOpen,
  onBack,
}: {
  entry: Extract<ToolbarEntry, { label: string }>;
  open: boolean;
  /** Some category is open, so no category button is in the row. */
  away: boolean;
  swapped: boolean;
  floating: boolean;
  backLabel: string;
  onDescription: string;
  placement?: 'top' | 'bottom';
  onOpen: (event: MouseEvent) => void;
  onBack: (event: MouseEvent) => void;
}) {
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  const [pressed, setPressed] = useState(false);
  // Read from the page and watched there: a tool may be the application's own component, holding its own state.
  useBeforePaint(() => {
    const tools = group.current;
    if (!tools) return;
    const find = () =>
      [...tools.querySelectorAll('[aria-pressed="true"]')].some(
        (el) => !el.closest(OPENED) && !el.matches(':disabled, [aria-disabled="true"]'),
      );
    const read = () => setPressed(find());
    const first = find();
    setPressed(first);
    // The first reading is no change. A style may already have been computed without it, and the toggle's
    // transition would fade the wash in as the row is drawn.
    const button = tools.previousElementSibling?.querySelector<HTMLElement>('[data-ekd-category]');
    if (first && button) {
      button.style.transition = 'none';
      button.setAttribute('data-on', '');
      void getComputedStyle(button).backgroundColor;
      button.style.transition = '';
    }
    const watcher = new MutationObserver(read);
    watcher.observe(tools, { subtree: true, childList: true, attributeFilter: ['aria-pressed', 'aria-disabled', 'disabled'] });
    return () => watcher.disconnect();
  }, []);
  const on = pressed || entry.on === true;
  // Over a selection the press must not take the selection from the text.
  const keepSelection = floating ? (event: MouseEvent) => event.preventDefault() : undefined;
  const swap = swapped ? '' : undefined;

  return (
    <>
      <span className="ekd-toolbar-category-slot" data-away={away ? '' : undefined} data-swap={swap}>
        <Tooltip content={entry.label} placement={placement}>
          <button
            type="button"
            className="ekd-toggle ekd-toolbar-category"
            aria-label={entry.label}
            aria-expanded={open}
            aria-controls={id}
            aria-describedby={on ? `${id}on` : undefined}
            data-on={on ? '' : undefined}
            data-ekd-category={entry.label}
            onMouseDown={keepSelection}
            onClick={onOpen}
          >
            {entry.icon}
            <ChevronDownIcon size={12} />
          </button>
        </Tooltip>
        {on ? (
          <span id={`${id}on`} hidden>
            {onDescription}
          </span>
        ) : null}
      </span>
      <div
        ref={group}
        id={id}
        role="group"
        aria-label={entry.label}
        className="ekd-toolbar-group"
        data-open={open ? '' : undefined}
        data-swap={swap}
      >
        <span className="ekd-toolbar-back-slot">
          <Tooltip content={backLabel} placement={placement}>
            <button type="button" className="ekd-toggle" aria-label={backLabel} data-ekd-back="" onMouseDown={keepSelection} onClick={onBack}>
              <ChevronLeftIcon />
            </button>
          </Tooltip>
        </span>
        {entry.tools}
      </div>
    </>
  );
}

export function Toolbar({
  label,
  floating = false,
  categories,
  backLabel = 'Back',
  onDescription = 'A tool in it is on',
  tooltipPlacement,
  narrow,
  className,
  children,
  onKeyDown,
  onFocus,
  onBlur,
  ...toolbar
}: Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'aria-label'> & {
  /** What the row is for. It names the toolbar. */
  label: string;
  /** Draws the row as a raised surface, for a toolbar placed over a selection. Show it once the selection is complete, not during a drag. */
  floating?: boolean;
  /** The controls by category, in place of children: from 760px up one row, under it a category at a time. */
  categories?: readonly ToolbarEntry[];
  /** The name of the button that returns to the categories. */
  backLabel?: string;
  /** What a screen reader hears of a category that holds something that is on. */
  onDescription?: string;
  /**
   * The side the tooltips in the row open on, where it fits: the category buttons and Back, and every tool, whether
   * it is an icon-only `Button` or a control the application wraps in a `Tooltip` of its own without a `placement`.
   * A `Tooltip` that is given its own `placement` keeps it.
   */
  tooltipPlacement?: 'top' | 'bottom';
  /**
   * With `categories`, asks for the narrow form (a category at a time) where the window is not narrow, and for
   * nothing where it is: under 760px the row is narrow whatever this says. For an application that has measured the
   * room itself, a bar that does not fit beside the control it stands next to, and would otherwise stand over the
   * text. `undefined` and `false` leave the form to the window's width, as before. Without `categories` it does
   * nothing.
   */
  narrow?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The control Tab returns to. An element and not an index: the controls can
  // change between renders, and the one that had focus is still the one.
  const current = useRef<HTMLElement | null>(null);

  const inCategories = categories !== undefined;
  // The category whose tools the narrow row shows, by name. A name that has gone is no category.
  const [chosen, setChosen] = useState<string | null>(null);
  const open = categories?.some((entry) => entry.label === chosen) ? chosen : null;
  // True once the row has been swapped: the fade is for a change, and not for the row's first frame.
  const swapped = useRef(false);
  // Where focus goes once the swapped row is on the page.
  const follow = useRef<{ category: string } | 'tool' | null>(null);
  // Where focus is in the row, kept when the stylesheet hides that control and the browser lets focus go.
  const held = useRef<HTMLElement | null>(null);

  const rove = (to?: HTMLElement) => {
    const root = ref.current;
    if (!root) return;
    const list = controls(root, inCategories);
    if (to) current.current = to;
    if (!current.current || !list.includes(current.current)) current.current = list[0] ?? null;
    for (const el of list) el.tabIndex = el === current.current ? 0 : -1;
  };

  // After every render, with no dependencies: the controls are the
  // application's children, and one may have arrived, gone, or been disabled.
  useEffect(() => rove());

  // How the row was when last seen, kept across the effect's runs: `narrow` changing is a change of form like a
  // window's, and the run it causes must still know what the row was before.
  const wasWide = useRef<boolean | null | undefined>(undefined);
  const narrowBefore = useRef(narrow);

  // A window that crosses the categories' width changes which controls are on screen with no render, as a phone
  // turned on its side does, and so does `narrow`. No width is named here: the stylesheet decides, and this reads what
  // it drew.
  useEffect(() => {
    if (!inCategories) return;
    // Only the narrow row draws a category button or Back. A toolbar that is not drawn at all says nothing of the width.
    const readWide = () => {
      const root = ref.current;
      if (!root || !drawn(root)) return null;
      return ![...root.querySelectorAll('[data-ekd-category], [data-ekd-back]')].some(drawn);
    };
    // How the row was when last seen.
    let last = wasWide.current === undefined ? readWide() : wasWide.current;
    wasWide.current = last;
    const turned = () => {
      const root = ref.current;
      const wide = readWide();
      // Unknown counts as wide: pressing once too often is better than a panel left open out of sight.
      const narrowed = wide === false && last !== false;
      last = wide;
      wasWide.current = wide;
      if (!root || wide === null) return;
      // Narrowed again, the row shows the categories, and the one that held focus has a button to give it to.
      if (wide) setChosen(null);
      const now = document.activeElement;
      // Focus that was in the row, whether the browser still has it there or has just let it go.
      const was = root.contains(now) ? (now as HTMLElement) : now === document.body ? held.current : null;
      rove();
      if (was?.isConnected && !drawn(was)) {
        const group = was.closest<HTMLElement>('.ekd-toolbar-group') ?? was.closest('.ekd-toolbar-category-slot')?.nextElementSibling;
        const next = wide
          ? // A category with every tool disabled has nothing to take it, so the row's first control does.
            ((group && controls(group as HTMLElement, true)[0]) ?? controls(root, true)[0])
          : group?.previousElementSibling?.querySelector<HTMLElement>('[data-ekd-category]');
        if (next) {
          rove(next);
          next.focus();
        }
      }
      // A panel or menu opened in the wide row is now out of sight, and would take the next Escape. Last, so that
      // focus has left it before it goes.
      // Only as the row turns narrow: a phone resizes often, and what is opened while narrow stays.
      if (narrowed) shut('.ekd-toolbar-group:not([data-open])');
    };
    window.addEventListener('resize', turned);
    // The form was asked for or given back: the window did not change, so nothing else would read it.
    if (narrowBefore.current !== narrow) {
      narrowBefore.current = narrow;
      turned();
    }
    return () => window.removeEventListener('resize', turned);
  }, [inCategories, narrow]);

  useBeforePaint(() => {
    const want = follow.current;
    const root = ref.current;
    follow.current = null;
    if (!want || !root) return;
    const list = controls(root, true);
    const next =
      want === 'tool'
        ? (list.find((el) => !el.hasAttribute('data-ekd-back')) ?? list[0])
        : list.find((el) => el.dataset.ekdCategory === want.category);
    if (!next) return;
    rove(next);
    next.focus();
  }, [open]);

  // Focus follows the row where it was in the row, or where no pointer made the click (a key, a screen reader).
  const follows = (event?: MouseEvent) => !event || event.detail === 0 || !!ref.current?.contains(document.activeElement);
  // Presses what says it is expanded in `where`, which is about to leave the screen: a panel or a menu would stay
  // open with its button out of sight.
  const shut = (where: string) =>
    ref.current?.querySelectorAll<HTMLElement>(`${where} [aria-expanded="true"]`).forEach((el) => {
      if (!el.closest(OPENED)) el.click();
    });
  const show = (category: string, event: MouseEvent) => {
    shut('.ekd-toolbar-single');
    swapped.current = true;
    follow.current = follows(event) ? 'tool' : null;
    setChosen(category);
  };
  const back = (event?: MouseEvent) => {
    if (open === null) return;
    follow.current = follows(event) ? { category: open } : null;
    shut('.ekd-toolbar-group[data-open]');
    setChosen(null);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    const root = ref.current;
    const target = event.target as HTMLElement;
    if (event.defaultPrevented || !root || event.altKey || event.ctrlKey || event.metaKey) return;
    // An open menu inside the row, and a panel the row holds, have the arrow keys while focus is in them.
    if (target.closest(OPENED)) return;
    // A held key presses once. A category hands focus straight to a toggle, which would go on turning. Only with
    // categories: a toolbar given children is as it was.
    if (inCategories && event.repeat && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      return;
    }
    if (event.key === 'Escape' && open !== null) {
      // Not in a wide window, where there is no Back and every tool is in the row.
      if (!root.querySelector('.ekd-toolbar-group[data-open] [data-ekd-back]')?.getClientRects().length) return;
      event.preventDefault();
      // A tooltip showing anywhere in the row takes this press (WCAG 1.4.13), and the next one returns. Not stopped,
      // since the tooltip hears it on the document. One left open on a button that is off screen is not showing.
      if ([...root.querySelectorAll('.ekd-tooltip[data-open]')].some(drawn)) return;
      event.stopPropagation();
      back();
      return;
    }
    const select = target.tagName === 'SELECT';
    const list = controls(root, inCategories);
    const at = list.indexOf(target);
    if (at < 0) return;
    const rtl = getComputedStyle(root).direction === 'rtl';
    let next: HTMLElement | undefined;
    if (event.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) next = list[(at + 1) % list.length];
    else if (event.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) next = list[(at - 1 + list.length) % list.length];
    else if (event.key === 'Home' && !select) next = list[0];
    else if (event.key === 'End' && !select) next = list[list.length - 1];
    if (!next) return;
    // Also keeps Left and Right from changing a select's value on the way out.
    event.preventDefault();
    rove(next);
    next.focus();
  };

  return (
    <TooltipPlacementContext.Provider value={tooltipPlacement}>
    <div
      {...toolbar}
      ref={ref}
      role="toolbar"
      aria-label={label}
      className={['ekd-toolbar', className].filter(Boolean).join(' ')}
      data-floating={floating ? '' : undefined}
      data-categories={inCategories ? '' : undefined}
      data-narrow={inCategories && narrow ? '' : undefined}
      onKeyDown={handleKeyDown}
      onFocus={(event) => {
        onFocus?.(event);
        held.current = event.target as HTMLElement;
        // Focus that arrived by a press makes that control the row's stop.
        const root = ref.current;
        if (root && controls(root, inCategories).includes(event.target as HTMLElement)) rove(event.target as HTMLElement);
      }}
      onBlur={(event) => {
        onBlur?.(event);
        // The reader put focus down or took it elsewhere. A control with no box has had it taken, and is kept.
        if (
          inCategories &&
          !ref.current?.contains(event.relatedTarget) &&
          (event.target as HTMLElement).getClientRects().length
        ) {
          held.current = null;
        }
      }}
    >
      {categories
        ? categories.map((entry, index) => (
            <Fragment key={entry.label ?? index}>
              {index > 0 ? rule('ekd-toolbar-entry-rule') : null}
              {entry.label === undefined ? (
                <span
                  className="ekd-toolbar-single"
                  data-away={open !== null ? '' : undefined}
                  data-swap={swapped.current ? '' : undefined}
                >
                  {entry.tool}
                </span>
              ) : (
                <Category
                  entry={entry}
                  open={open === entry.label}
                  away={open !== null}
                  swapped={swapped.current}
                  floating={floating}
                  backLabel={backLabel}
                  onDescription={onDescription}
                  placement={tooltipPlacement}
                  onOpen={(event) => show(entry.label, event)}
                  onBack={back}
                />
              )}
            </Fragment>
          ))
        : children}
    </div>
    </TooltipPlacementContext.Provider>
  );
}

/** A hairline between two groups of controls in a toolbar. */
export function ToolbarSeparator() {
  return rule();
}

/**
 * A button that is on or off: bold, italic, a header row.
 *
 *   <ToggleButton label="Bold" pressed={marks.bold} onClick={toggleBold}>
 *     <BoldIcon />
 *   </ToggleButton>
 *
 * A native `<button type="button">` with `aria-pressed`, which is what tells a
 * screen reader it is a toggle and which way it is set. `label` is its name,
 * and it is the same name in both states: the state is `aria-pressed`'s to
 * say, and a name that changed with it would say it twice or, read alone, the
 * wrong way round. Leave `label` out where the button's own text names it.
 *
 * The application holds `pressed`; a press calls `onClick` and changes
 * nothing by itself, because what is pressed in an editor follows the
 * selection and not the button. Every attribute of the button passes through,
 * so a toolbar that must not take the selection from the text can cancel
 * `onMouseDown`. `ref` reaches the button.
 *
 * Pressed is drawn as a wash and a 2px bar under the glyph together, so it does
 * not rest on hue. An icon alone has no visible name: wrap the button in a `Tooltip`, as
 * above, which also has room for the shortcut.
 *
 * `pressed="mixed"` is for a button over a selection that is part one way and
 * part the other: the first-line indent over paragraphs of which some have
 * it. It writes `aria-pressed="mixed"`, which a screen reader says as
 * "partially pressed", and it is drawn as neither on nor off: no wash, and a
 * short dash under the glyph in `--fg-2`, where a pressed toggle has a wash
 * and the long bar. The dash is a shape and not a hue, so it holds without
 * colour; in forced colours the dash takes the button's text colour and the
 * boundary is 2px and dashed, where a pressed toggle's is 2px and solid. A
 * press on it calls `onClick` as ever, and what a press does to a mixed
 * selection (set it all, clear it all) is the application's to decide. A
 * mixed tool does not turn its category on: only `pressed={true}` does.
 *
 * `pressed={null}` leaves `aria-pressed` off: the button wears the toggle's
 * skin and is not a toggle. For a button that opens something and says so
 * with `aria-expanded` (more options, a panel), which a screen reader would
 * otherwise call a toggle button that is pressed or not. It is drawn as an
 * unpressed toggle, with no wash and no bar. The prop stays required, so that
 * leaving it out is still a mistake the types catch and `null` is a decision
 * written down.
 *
 * `aria-expanded="true"` draws the button open: the pressed toggle's wash and
 * no bar, as a `Button` is drawn while its list is open, and a 2px boundary in
 * forced colours, where the wash is gone. The wash is not the only mark: the
 * panel is beside it, and `aria-expanded` says it to a screen reader. The
 * category buttons of a `Toolbar` (which say `aria-expanded` of the group they
 * open, and are not shown while it is open) are not drawn so.
 *
 * `chevron` is for a button that opens a panel and shows what it holds, a face
 * and the small arrow after it:
 *
 *   <ToggleButton pressed={null} chevron label="Font and size" aria-haspopup="dialog" aria-expanded={open}
 *     aria-controls={open ? panelId : undefined} onClick={toggle}>
 *     <FontFace />
 *   </ToggleButton>
 *
 * The children are the face; the arrow is the package's (`ChevronDownIcon` at
 * 12px, hidden from a screen reader, which hears the button's name and
 * `aria-expanded`), drawn after it with a 2px gap, in the same box as a
 * toolbar's category button. It is no state and does not turn. The button
 * grows to hold the two, and keeps the size of a toggle at its least. Without
 * `chevron` the button is as it was.
 *
 * Styles ship in `@ekdotico/domico/styles/toolbar.css`.
 */
export const ToggleButton = forwardRef<
  HTMLButtonElement,
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'aria-pressed' | 'aria-label'> & {
    /**
     * Whether it is on; `'mixed'` where the selection is part on and part off; or `null` for a button that is not a
     * toggle: no `aria-pressed`.
     */
    pressed: boolean | null | 'mixed';
    /** The button's name, the same in both states. For a button whose only content is an icon. */
    label?: string;
    /** The small arrow after the children, for a button that opens a panel. */
    chevron?: boolean;
  }
>(function ToggleButton({ pressed, label, chevron, className, children, ...button }, ref) {
  return (
    <button
      {...button}
      ref={ref}
      type="button"
      className={['ekd-toggle', className].filter(Boolean).join(' ')}
      aria-pressed={pressed ?? undefined}
      aria-label={label}
      data-chevron={chevron ? '' : undefined}
    >
      {children}
      {chevron ? <ChevronDownIcon size={12} /> : null}
    </button>
  );
});
