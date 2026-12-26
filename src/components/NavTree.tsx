'use client';

import { useId, type ComponentProps, type HTMLAttributes, type ReactNode, type Ref } from 'react';
import { ChevronRightIcon } from './icons.js';

export interface NavTreeItem {
  /** The application's name for the row. Part of an element id, so it holds no white space, and it is unique in the tree. */
  id: string;
  /** What the row leads to, in words. */
  label: string;
  href: string;
  /** A quieter second line, part of the link: "Open · Investigator". */
  meta?: ReactNode;
  /** What stands at the end of the line, part of the link: a count. */
  trailing?: ReactNode;
  /** The page the reader is on. */
  current?: boolean;
  /** Buttons for this row, after the link and not in it. Give a `MenuButton` here `align="end"`, so a sidebar does not clip its list. */
  actions?: ReactNode;
  /** The rows under this one. Give the row a button by giving it at least one. */
  children?: readonly NavTreeItem[];
}

/** Where a dragged row would land. */
export interface NavTreeDrop {
  id: string;
  position: 'before' | 'after' | 'inside';
}

/** What a row's link is given. */
export type NavTreeLinkProps = Omit<ComponentProps<'a'>, 'href'> & { href: string };

/** What the application adds to a row's own element: a ref for its drag code, and attributes. */
export type NavTreeRowProps = HTMLAttributes<HTMLDivElement> & {
  ref?: Ref<HTMLDivElement>;
  [data: `data-${string}`]: string | boolean | undefined;
};

export interface NavTreeProps {
  items: readonly NavTreeItem[];
  /** The ids of the rows that are open. The application holds this, and remembers it where it wants it remembered. */
  open: ReadonlySet<string>;
  /** A row's button was pressed. */
  onToggle: (id: string, open: boolean) => void;
  /** The name of a row's button: "Pages of Study interviews". It says what opens, and not whether it is open. */
  toggleLabel: (item: NavTreeItem) => string;
  /** The link of a row, for a router's own: `(props) => <Link {...props} />`. An `<a>` unless given. */
  renderLink?: (props: NavTreeLinkProps, item: NavTreeItem) => ReactNode;
  /** Added to the row's element, for drag and drop. A row that is given these has a link that cannot be dragged. */
  rowProps?: (item: NavTreeItem) => NavTreeRowProps;
  drop?: NavTreeDrop | null;
  /** The name of the list, where no heading names it. */
  'aria-label'?: string;
  'aria-labelledby'?: string;
  className?: string;
}

/**
 * The rows of a navigation that opens into itself: studies and their sections,
 * pages and the pages under them.
 *
 *   <nav aria-label="Praktico">
 *     <h2 id="yours">Your studies</h2>
 *     <NavTree aria-labelledby="yours" items={studies} open={open} onToggle={remember}
 *       toggleLabel={(study) => `Pages of ${study.label}`}
 *       renderLink={(props) => <Link {...props} />} />
 *   </nav>
 *
 * A list of links, each row with rows under it having a button that opens and
 * closes them: the disclosure pattern, and not an ARIA `tree`. A tree takes one
 * Tab stop and the arrow keys for itself, and its rows cannot hold the links and
 * buttons these rows hold, so Tab moves through every link and button here as it
 * does anywhere.
 *
 * It draws no landmark: the application puts it in its own `<nav>`. It decides
 * nothing: which rows are open is `open`, which row is current is each item's
 * `current`, and a route is never read.
 *
 * Drag and drop is the application's, through `rowProps` and `drop`, and a
 * pointer drag is never the only way: give the row an action that moves it.
 *
 * Styles ship in `@ekdotico/domico/styles/nav-tree.css`.
 */
export function NavTree({ items, open, onToggle, toggleLabel, renderLink, rowProps, drop, className, ...name }: NavTreeProps) {
  const base = useId();

  const list = (rows: readonly NavTreeItem[], depth: number) => {
    const branches = rows.some((row) => row.children?.length);
    return rows.map((item) => {
      const branch = item.children?.length ? item.children : null;
      const expanded = branch != null && open.has(item.id);
      const listId = `${base}-${item.id}`;
      const extra = rowProps?.(item);
      const link: NavTreeLinkProps = {
        href: item.href,
        className: 'ekd-navtree-link',
        'aria-current': item.current ? 'page' : undefined,
        ...(rowProps ? { draggable: false } : {}),
        children: (
          <>
            <span className="ekd-navtree-label">{item.label}</span>
            {item.trailing != null && <> <span className="ekd-navtree-trailing">{item.trailing}</span></>}
            {item.meta != null && <> <span className="ekd-navtree-meta">{item.meta}</span></>}
          </>
        ),
      };
      return (
        <li key={item.id}>
          <div
            {...extra}
            className={['ekd-navtree-row', extra?.className].filter(Boolean).join(' ')}
            data-depth={depth}
            data-current={item.current ? '' : undefined}
            data-drop={drop?.id === item.id ? drop.position : undefined}
          >
            {branch ? (
              <button
                type="button"
                className="ekd-navtree-toggle"
                aria-label={toggleLabel(item)}
                aria-expanded={expanded}
                aria-controls={listId}
                onClick={() => onToggle(item.id, !expanded)}
              >
                <ChevronRightIcon />
              </button>
            ) : branches || depth > 0 ? (
              <span className="ekd-navtree-space" aria-hidden="true" />
            ) : null}
            {renderLink ? renderLink(link, item) : <a {...link} />}
            {item.actions != null && <div className="ekd-navtree-actions">{item.actions}</div>}
          </div>
          {branch && (
            // There while closed, so the button's `aria-controls` always names it.
            <ul id={listId} role="list" hidden={!expanded}>
              {list(branch, depth + 1)}
            </ul>
          )}
        </li>
      );
    });
  };

  return (
    // `role="list"` because WebKit drops the list of a `ul` with no markers.
    <ul {...name} role="list" className={['ekd-navtree', className].filter(Boolean).join(' ')}>
      {list(items, 0)}
    </ul>
  );
}
