import {
  useId,
  type HTMLAttributes,
  type ReactNode,
  type TableHTMLAttributes,
  type TdHTMLAttributes,
  type ThHTMLAttributes,
} from 'react';
import { TableScrollBox } from './TableScrollBox.js';

export interface TableProps extends TableHTMLAttributes<HTMLTableElement> {
  /**
   * A caption row above the table, drawn as `.tbl-caption`. When present it is
   * also the accessible name of the scrollable wrapper, so the tab stop is
   * announced by what the table is about.
   */
  caption?: ReactNode;
  /**
   * Accessible name for the scrollable wrapper, where no caption supplies one.
   * Overrides the caption when both are given.
   */
  label?: string;
  /**
   * For a table that can be wider than its column on any screen: the wrapper
   * scrolls across at every width, as a named region, and the left and right
   * arrows move it while it holds focus. The header does not stick to the top
   * of the window, and margin notes stay under their cells.
   */
  scroll?: boolean;
  /**
   * For a list that is read on a phone: at 920px and below, on a screen, each
   * body row is drawn as a block and each column's name stands beside its
   * value. Say the name on the cell (`TableCell column`). The same elements at
   * every width, so it stays a table to a screen reader. Without `scroll`
   * there is nothing to scroll at any width: the box takes no tab stop, and
   * `label` or `caption` names the table itself.
   */
  stack?: boolean;
}

export function Table({
  children,
  className,
  caption,
  label,
  scroll,
  stack,
  'aria-label': ariaLabel,
  ...rest
}: TableProps) {
  const captionId = useId();
  const Wrapper = scroll ? TableScrollBox : 'div';
  const boxClass = ['tbl-wrap', scroll && 'tbl-scroll', stack && 'tbl-stack'].filter(Boolean).join(' ');
  const captionRow = caption != null && (
    <div className="tbl-caption" id={captionId}>
      {caption}
    </div>
  );

  if (stack && !scroll) {
    const name = label ?? ariaLabel;
    return (
      <div className={boxClass}>
        {captionRow}
        {/* The role is the element's own, said outright: drawn as blocks, a
            table with no header cell is taken for layout by WebKit. */}
        <table
          role="table"
          className={className}
          aria-label={name}
          aria-labelledby={name == null && caption != null ? captionId : undefined}
          {...rest}
        >
          {children}
        </table>
      </div>
    );
  }

  // The wrapper's name, in order of preference: an explicit label, the
  // caption, an aria-label the caller put on the table, and only then the
  // generic word. It was always the generic word, so a page of eighty tables
  // announced eighty identical tab stops and the name distinguished nothing.
  //
  // An aria-label passed for the table is moved to the wrapper, not copied. On
  // both, a screen reader reads it twice in a row — "Risks, group; Risks,
  // table" — and the wrapper is the element that is reached by Tab, so it is
  // the one that needs it. The table inside a named group is already in
  // context. One that differs from the wrapper's name stays on the table.
  const named = label ?? (caption == null ? ariaLabel : undefined);
  const labelling = named != null
    ? { 'aria-label': named }
    : caption != null
      ? { 'aria-labelledby': captionId }
      : { 'aria-label': 'Table' };

  return (
    // `tabIndex={0}` because `.tbl-wrap` scrolls below 920px — the rule ships
    // in the package's own table stylesheet, beside the sticky header it has
    // to switch off. A container with `overflow-x: auto` and no tab stop can
    // be scrolled by a mouse wheel, a trackpad and a touch drag, and by
    // nothing a keyboard offers: the columns past the right edge hold content
    // — requirement text, risk severities — that a keyboard-only reader has
    // no gesture to reach (WCAG 2.1.1). Focus is the scroll handle, and arrow
    // keys move it once the element can hold focus. The tab stop is
    // unconditional rather than measured, because the measurement is a
    // client-side one and this component renders on the server; a redundant
    // stop on a table that happens to fit is a smaller cost than unreachable
    // content on one that does not. The ring comes from the package's own
    // `:focus-visible` in the reset, so nothing is added here.
    //
    // A tab stop is a user interface component, and one owes a role and a
    // name (WCAG 4.1.2). Without them a screen reader lands on the wrapper
    // and says nothing before the table itself is read. `group` rather than
    // `region`: a landmark per table would put eighty entries in the
    // documentation site's landmark list, which is worse than none. A table
    // that asks for `scroll` is the exception: a box that scrolls is a region
    // worth finding, and it is asked for one table at a time.
    <Wrapper
      className={boxClass}
      tabIndex={0}
      role={scroll ? 'region' : 'group'}
      {...labelling}
    >
      {captionRow}
      <table
        role={stack ? 'table' : undefined}
        className={className}
        aria-label={ariaLabel === named ? undefined : ariaLabel}
        {...rest}
      >
        {children}
      </table>
    </Wrapper>
  );
}

export function TableHead(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead {...props} />;
}

export function TableBody(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody {...props} />;
}

export function TableRow(props: HTMLAttributes<HTMLTableRowElement>) {
  return <tr {...props} />;
}

/**
 * A header cell, in `TableHead` or in `TableBody`. In `TableBody` it is the
 * header of its row, and the stylesheet draws it as one: the body cell's
 * padding and rules, at header weight, so a row's name reads as the name of the
 * row and not as one more value in it.
 *
 * `scope` and the other `<th>` attributes pass through, and nothing is
 * defaulted, because the cell cannot know where it stands: it is the same
 * element in a column head and in a row. Say `scope="col"` or `scope="row"`.
 * A browser works the scope out for a table with one header row or one header
 * column, which is why leaving it off is not wrong there; where a table has
 * both, or a row header past the first column, the browser guesses, and a
 * screen reader reads the guess aloud (WCAG 1.3.1, technique H63). `colgroup`
 * and `rowgroup` are for a header that spans several.
 */
export function TableHeaderCell(props: ThHTMLAttributes<HTMLTableCellElement>) {
  return <th {...props} />;
}

export interface TableCellProps extends TdHTMLAttributes<HTMLTableCellElement> {
  /**
   * The margin notes of this cell's row: one `MarginNote`, or several. Give it
   * to the last cell of the row.
   */
  note?: ReactNode;
  /**
   * The name of this cell's column, drawn beside its value where a `Table` with
   * `stack` is blocks. Hidden from a screen reader, which has the column header.
   * Leave it off a cell that says what it is, such as one holding a button.
   */
  column?: string;
}

/**
 * A data cell. `colSpan`, `rowSpan` and `headers` pass through to the `<td>`.
 *
 * `note` is how a row carries a margin note. The notes are rendered inside
 * the cell, after its content:
 *
 *   <td>
 *     <div class="tbl-noted">
 *       <div class="tbl-noted-text">…the cell's content…</div>
 *       <div class="tbl-notes">…the notes…</div>
 *     </div>
 *   </td>
 *
 * Inside the cell, and not in a cell or a row of their own, for three reasons.
 * The table keeps its columns: no column without a header, no row that is not
 * a record. A screen reader reading the row reaches the note as the end of the
 * cell it is read with, in every browser, with no reference between ids to
 * break. And the note is in the flow of the row, so the row is as tall as its
 * notes and two rows' notes cannot meet, however many a table has.
 *
 * With no gutter the notes sit under the cell's content. Where the application
 * has said there is one (`--ekd-margin-gutter: on`, see `MarginNote`) the
 * notes of a row's LAST cell stand in the gutter beside the row: the
 * stylesheet measures from the end edge of the table, which only the last cell
 * touches. In any other cell they stay under the content at every width.
 *
 * Without `note` the cell renders what it always rendered. So does a `note`
 * that holds nothing: `null`, a boolean, an empty string, an empty array or
 * one of empty values, and `0`, which is what `count && <MarginNote />` leaves
 * behind when there are none.
 */
function holdsNothing(note: ReactNode): boolean {
  if (note == null || typeof note === 'boolean' || note === '' || note === 0) return true;
  return Array.isArray(note) && note.every(holdsNothing);
}

export function TableCell({ note, column, children, ...rest }: TableCellProps) {
  const content = holdsNothing(note) ? (
    children
  ) : (
    <div className="tbl-noted">
      <div className="tbl-noted-text">{children}</div>
      <div className="tbl-notes">{note}</div>
    </div>
  );
  // The name is a sibling of the content, never a wrapper round it: what an
  // application selects as the cell's own child stays one. With no name the cell
  // hands React its content alone, since a list of two, even two empty values,
  // is a child to React and it refuses one beside `dangerouslySetInnerHTML`.
  return (
    <td {...rest}>
      {column ? (
        <>
          <span className="tbl-column" aria-hidden="true">
            {column}
          </span>
          {content}
        </>
      ) : (
        content
      )}
    </td>
  );
}
