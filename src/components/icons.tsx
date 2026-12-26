import type { SVGProps } from 'react';

/**
 * The Ekdotico icon set.
 *
 * domico's own set, built on Tabler and vendored: the path data lives here
 * rather than a package being installed. An icon set ships thousands of glyphs
 * to serve a few dozen, and vendoring avoids that weight, an extra
 * supply-chain surface, and a version to track — for a set that changes
 * perhaps twice a year.
 *
 * Most icons are Tabler outline icons, copied verbatim from `@tabler/icons`.
 * The rest are drawn to Tabler's construction — the 24-unit grid, the 1.5
 * stroke, round caps and joins — so the set reads as one: seven are Phosphor
 * regular icons redrawn as strokes with Phosphor's design kept, and the quote
 * is drawn after MingCute's with its heads filled, and four are Lucide's
 * geometry unchanged, at this package's stroke, where Tabler has no glyph:
 * whole word, replace all, merge cells and split cell. `scripts/icon-sources.json`
 * records where every icon comes from, and `check:icons` holds each Tabler one
 * to its original.
 *
 * The cost of vendoring is that conformance is a convention rather than
 * something the package manager enforces. This module is how that cost is
 * paid: the geometry lives in exactly one place, at one stroke weight, on one
 * viewBox, so an icon cannot drift in a single consumer without the drift
 * being visible here.
 *
 * **Adding an icon:** take a Tabler outline icon when one fits. Copy the inner
 * markup from `node_modules/@tabler/icons/icons/outline/<name>.svg` unchanged,
 * less the invisible bounding path, and add a component below and its line in
 * `icon-sources.json`. Do not adjust coordinates to taste — a set that has
 * been individually tuned stops reading as a set. An icon drawn here instead
 * is the exception, keeps to the construction above, and names what it was
 * drawn from.
 *
 * The Ekdotico logo mark is the only icon in the system outside this set.
 */

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  /**
   * Rendered size in pixels, applied to both axes. Omit it and the glyph is
   * 16×16, whatever the font size around it: a control that sets its own text
   * size (13px in a toolbar, 15px in an editor) does not shrink its icon. Pass
   * `size` to scale one deliberately.
   */
  size?: number;
  /**
   * Accessible name. Omit for a decorative icon sitting beside a text label —
   * the icon is then hidden from assistive technology, which is correct when
   * the adjacent text already carries the meaning.
   */
  title?: string;
}

/**
 * Shared chrome for every icon.
 *
 * Stroke is 1.5 rather than Tabler's own 2: the house style is hairlines, and
 * a 2px stroke reads heavy against the type. At 16px it draws at
 * one pixel. It is set here rather than per-icon so it cannot vary between
 * them.
 */
function Icon({ size, title, children, ...rest }: IconProps & { children: React.ReactNode }) {
  // The interface scale (--scale): the reset draws the icon at its size times
  // the factor, at no specificity, so a caller's own width, height or rule
  // still wins. Without the reset the attributes alone size it, at the factor
  // of 1. A caller that sets width or height itself keeps the old behaviour.
  const scaled = rest.width == null && rest.height == null;
  const style = scaled
    ? ({ '--ekd-icon-size': `${size ?? 16}px`, ...rest.style } as React.CSSProperties)
    : rest.style;
  return (
    <svg
      data-ekd-icon={scaled ? '' : undefined}
      xmlns="http://www.w3.org/2000/svg"
      width={size ?? 16}
      height={size ?? 16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      {...rest}
      style={style}
    >
      {children}
    </svg>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0" />
      <path d="M3 12h1m8 -9v1m8 8h1m-9 8v1m-6.4 -15.4l.7 .7m12.1 -.7l-.7 .7m0 11.4l.7 .7m-12.1 -.7l-.7 .7" />
    </Icon>
  );
}

export function MonitorIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="4.5" width="18" height="13.5" rx="1.5" />
      <path d="M9 21h6" />
    </Icon>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10.135 2.635A9.008 9.008 0 0 0 21.365 13.865A9 9 0 1 1 10.135 2.635Z" />
    </Icon>
  );
}

/**
 * The appearance menu's trigger. Each of the four dots is a circle of 0.375
 * units drawn by the stroke alone: at 1.5 the stroke closes it into a solid
 * dot of 1.125, so the dots keep the set's weight rather than carrying a fill.
 */
export function PaletteIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M21 12A8.825 8.825 0 0 1 20.782 13.957A2.25 2.25 0 0 1 18.582 15.75L14.25 15.75A2.25 2.25 0 0 0 12 18A2.25 2.25 0 0 1 8.981 20.119C5.443 18.866 3 15.87 3 12A9 9 0 0 1 11.906 3C16.892 2.95 21 6.961 21 12Z" />
      <circle cx="12" cy="7.125" r=".375" />
      <circle cx="7.875" cy="9.375" r=".375" />
      <circle cx="7.875" cy="14.625" r=".375" />
      <circle cx="16.125" cy="9.375" r=".375" />
    </Icon>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="10.5" cy="10.5" r="7.5" />
      <path d="M15.803 15.803L21 21" />
    </Icon>
  );
}

export function MessageSquareIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 9h8" />
      <path d="M8 13h6" />
      <path d="M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12" />
    </Icon>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 6l16 0" />
      <path d="M4 12l16 0" />
      <path d="M4 18l16 0" />
    </Icon>
  );
}

export function XIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M18 6l-12 12" />
      <path d="M6 6l12 12" />
    </Icon>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M15 6l-6 6l6 6" />
    </Icon>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 9l6 6l6 -6" />
    </Icon>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 6l6 6l-6 6" />
    </Icon>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12" />
      <path d="M16 3v4" />
      <path d="M8 3v4" />
      <path d="M4 11h16" />
      <path d="M11 15h1" />
      <path d="M12 15v3" />
    </Icon>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2" />
      <path d="M7 11l5 5l5 -5" />
      <path d="M12 4l0 12" />
    </Icon>
  );
}

export function TableIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14" />
      <path d="M3 10h18" />
      <path d="M10 3v18" />
    </Icon>
  );
}

export function MaximizeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 8v-2a2 2 0 0 1 2 -2h2" />
      <path d="M4 16v2a2 2 0 0 0 2 2h2" />
      <path d="M16 4h2a2 2 0 0 1 2 2v2" />
      <path d="M16 20h2a2 2 0 0 0 2 -2v-2" />
    </Icon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 5l0 14" />
      <path d="M5 12l14 0" />
    </Icon>
  );
}

export function MinusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 12l14 0" />
    </Icon>
  );
}

export function PencilIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4" />
      <path d="M13.5 6.5l4 4" />
    </Icon>
  );
}

export function ArrowUpRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M17 7l-10 10" />
      <path d="M8 7l9 0l0 9" />
    </Icon>
  );
}

export function CircleQuestionMarkIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 13.5v-.75c1.657 0 3-1.176 3-2.625s-1.343-2.625-3-2.625S9 8.676 9 10.125v.375" />
      <circle cx="12" cy="16.875" r=".375" />
    </Icon>
  );
}

// --- The nine marks of the editor ------------------------------------------
// One for each mark a writer applies to a selection, in the order the
// selection toolbar shows them. Each is the only content of a `ToggleButton`,
// which names it: an icon here carries no `title` of its own.

export function BoldIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7 5h6a3.5 3.5 0 0 1 0 7h-6l0 -7" />
      <path d="M13 12h1a3.5 3.5 0 0 1 0 7h-7v-7" />
    </Icon>
  );
}

export function ItalicIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M11 5l6 0" />
      <path d="M7 19l6 0" />
      <path d="M14 5l-4 14" />
    </Icon>
  );
}

export function UnderlineIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7 5v5a5 5 0 0 0 10 0v-5" />
      <path d="M5 19h14" />
    </Icon>
  );
}

export function StrikethroughIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 12l14 0" />
      <path d="M16 6.5a4 2 0 0 0 -4 -1.5h-1a3.5 3.5 0 0 0 0 7h2a3.5 3.5 0 0 1 0 7h-1.5a4 2 0 0 1 -4 -1.5" />
    </Icon>
  );
}

export function CodeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7 8l-4 4l4 4" />
      <path d="M17 8l4 4l-4 4" />
      <path d="M14 4l-4 16" />
    </Icon>
  );
}

export function SuperscriptIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 7l8 10m-8 0l8 -10" />
      <path d="M21 11h-4l3.5 -4a1.73 1.73 0 0 0 -3.5 -2" />
    </Icon>
  );
}

export function SubscriptIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 7l8 10m-8 0l8 -10" />
      <path d="M21 20h-4l3.5 -4a1.73 1.73 0 0 0 -3.5 -2" />
    </Icon>
  );
}

export function LinkIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 15l6 -6" />
      <path d="M11 6l.463 -.536a5 5 0 0 1 7.071 7.072l-.534 .464" />
      <path d="M13 18l-.397 .534a5.068 5.068 0 0 1 -7.127 0a4.972 4.972 0 0 1 0 -7.071l.524 -.463" />
    </Icon>
  );
}

export function HighlighterIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13.286 3.96L8.786 8.46L16.5 16.174L21 11.674" />
      <path d="M9.429 9.103L6.857 11.674L13.286 18.103L15.857 15.531" />
      <path d="M8.143 12.96L3 18.103L8.786 20.031L12 16.817" />
    </Icon>
  );
}

// --- The callout's six types -----------------------------------------------
// `Callout` draws one of these when it is asked for an icon: a note, a tip and
// a warning are the three the editor offers, and the other three types take
// one too, so the option does not work for half of them.

export function StickyNoteIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13 20l7 -7" />
      <path d="M13 20v-6a1 1 0 0 1 1 -1h6v-7a2 2 0 0 0 -2 -2h-12a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7" />
    </Icon>
  );
}

export function LightbulbIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8.538 17.019A2.077 2.077 0 0 0 7.734 15.375A6.923 6.923 0 1 1 16.266 15.375A2.077 2.077 0 0 0 15.462 17.019L15.462 17.538A0.692 0.692 0 0 1 14.769 18.231L9.231 18.231A0.692 0.692 0 0 1 8.538 17.538Z" />
      <path d="M8.538 21L15.462 21" />
      <path d="M12.692 5.769C14.431 6.063 15.86 7.495 16.154 9.231" />
    </Icon>
  );
}

export function TriangleAlertIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 9v4" />
      <path d="M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0" />
      <path d="M12 16h.01" />
    </Icon>
  );
}

export function InfoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0" />
      <path d="M12 9h.01" />
      <path d="M11 12h1v4h1" />
    </Icon>
  );
}

export function OctagonAlertIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 9.101v5.798c0 .53 .211 1.039 .586 1.415l4.1 4.1c.375 .375 .884 .586 1.415 .586h5.799c.53 0 1.039 -.211 1.414 -.586l4.1 -4.1c.375 -.375 .586 -.884 .586 -1.415v-5.798c0 -.53 -.211 -1.039 -.586 -1.415l-4.1 -4.1c-.375 -.375 -.884 -.586 -1.414 -.586l-5.799 0c-.53 0 -1.039 .211 -1.415 .586l-4.1 4.1c-.375 .375 -.586 .884 -.586 1.415" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </Icon>
  );
}

/**
 * Drawn after MingCute's `quote-left-line` with the heads filled. The two
 * circles carry `fill="currentColor"` against the wrapper's `fill="none"`; the
 * stroke still runs round them, so the heads grow with the weight like the rest
 * of the set.
 */
export function QuoteIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="7.5" cy="14.5" r="2.5" fill="currentColor" />
      <path d="M5 14.5C4.833 13 5 10 9 7" />
      <circle cx="16.5" cy="14.5" r="2.5" fill="currentColor" />
      <path d="M14 14.5C13.833 13 14 10 18 7" />
    </Icon>
  );
}

// --- The four states of the sync status ------------------------------------

export function CircleDashedIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8.56 3.69a9 9 0 0 0 -2.92 1.95" />
      <path d="M3.69 8.56a9 9 0 0 0 -.69 3.44" />
      <path d="M3.69 15.44a9 9 0 0 0 1.95 2.92" />
      <path d="M8.56 20.31a9 9 0 0 0 3.44 .69" />
      <path d="M15.44 20.31a9 9 0 0 0 2.92 -1.95" />
      <path d="M20.31 15.44a9 9 0 0 0 .69 -3.44" />
      <path d="M20.31 8.56a9 9 0 0 0 -1.95 -2.92" />
      <path d="M15.44 3.69a9 9 0 0 0 -3.44 -.69" />
    </Icon>
  );
}

export function CircleCheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" />
      <path d="M9 12l2 2l4 -4" />
    </Icon>
  );
}

export function RefreshCwIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4" />
      <path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4" />
    </Icon>
  );
}

export function CircleAlertIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </Icon>
  );
}

// --- The editor's blocks, and the app's own chrome --------------------------
// Twelve more Tabler outline icons, copied verbatim: the block menu's
// paragraph, three headings and two lists, the image block, and the document
// and account controls that sit beside a label or as an icon-only `Button`.

export function PilcrowIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13 4v16" />
      <path d="M17 4v16" />
      <path d="M19 4h-9.5a4.5 4.5 0 0 0 0 9h3.5" />
    </Icon>
  );
}

export function Heading1Icon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M19 18v-8l-2 2" />
      <path d="M4 6v12" />
      <path d="M12 6v12" />
      <path d="M11 18h2" />
      <path d="M3 18h2" />
      <path d="M4 12h8" />
      <path d="M3 6h2" />
      <path d="M11 6h2" />
    </Icon>
  );
}

export function Heading2Icon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M17 12a2 2 0 1 1 4 0c0 .591 -.417 1.318 -.816 1.858l-3.184 4.143l4 0" />
      <path d="M4 6v12" />
      <path d="M12 6v12" />
      <path d="M11 18h2" />
      <path d="M3 18h2" />
      <path d="M4 12h8" />
      <path d="M3 6h2" />
      <path d="M11 6h2" />
    </Icon>
  );
}

export function Heading3Icon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M19 14a2 2 0 1 0 -2 -2" />
      <path d="M17 16a2 2 0 1 0 2 -2" />
      <path d="M4 6v12" />
      <path d="M12 6v12" />
      <path d="M11 18h2" />
      <path d="M3 18h2" />
      <path d="M4 12h8" />
      <path d="M3 6h2" />
      <path d="M11 6h2" />
    </Icon>
  );
}

export function ListIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 6l11 0" />
      <path d="M9 12l11 0" />
      <path d="M9 18l11 0" />
      <path d="M5 6l0 .01" />
      <path d="M5 12l0 .01" />
      <path d="M5 18l0 .01" />
    </Icon>
  );
}

export function ListNumbersIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M11 6h9" />
      <path d="M11 12h9" />
      <path d="M12 18h8" />
      <path d="M4 16a2 2 0 1 1 4 0c0 .591 -.5 1 -1 1.5l-3 2.5h4" />
      <path d="M6 10v-6l-2 2" />
    </Icon>
  );
}

export function PhotoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M15 8h.01" />
      <path d="M3 6a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v12a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-12" />
      <path d="M3 16l5 -5c.928 -.893 2.072 -.893 3 0l5 5" />
      <path d="M14 14l1 -1c.928 -.893 2.072 -.893 3 0l3 3" />
    </Icon>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7 9.667a2.667 2.667 0 0 1 2.667 -2.667h8.666a2.667 2.667 0 0 1 2.667 2.667v8.666a2.667 2.667 0 0 1 -2.667 2.667h-8.666a2.667 2.667 0 0 1 -2.667 -2.667l0 -8.666" />
      <path d="M4.012 16.737a2.005 2.005 0 0 1 -1.012 -1.737v-10c0 -1.1 .9 -2 2 -2h10c.75 0 1.158 .385 1.5 1" />
    </Icon>
  );
}

export function UsersIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0" />
      <path d="M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      <path d="M21 21v-2a4 4 0 0 0 -3 -3.85" />
    </Icon>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 7l16 0" />
      <path d="M10 11l0 6" />
      <path d="M14 11l0 6" />
      <path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12" />
      <path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3" />
    </Icon>
  );
}

export function BellIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6" />
      <path d="M9 17v1a3 3 0 0 0 6 0v-1" />
    </Icon>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065" />
      <path d="M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0" />
    </Icon>
  );
}

// --- The table toolbar -----------------------------------------------------
// Thirteen glyphs for the table toolbar and its menu, one for each action a
// writer takes on a table: rows and columns, cells, and borders. Each is drawn
// without a name: an icon-only control names it, and beside a text label it is
// hidden. Five glyphs in the set are a rounded square with rules inside it:
// `TableIcon`, `BorderAllIcon`, `PanelTopIcon` and the two `TableCells…Icon`.
// They differ by a rule or two, so give each a tooltip.

export function RowInsertTopIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 18v-4a1 1 0 0 1 1 -1h14a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-14a1 1 0 0 1 -1 -1" />
      <path d="M12 9v-4" />
      <path d="M10 7l4 0" />
    </Icon>
  );
}

export function RowInsertBottomIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M20 6v4a1 1 0 0 1 -1 1h-14a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h14a1 1 0 0 1 1 1" />
      <path d="M12 15l0 4" />
      <path d="M14 17l-4 0" />
    </Icon>
  );
}

export function ColumnInsertLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-14a1 1 0 0 1 1 -1" />
      <path d="M5 12l4 0" />
      <path d="M7 10l0 4" />
    </Icon>
  );
}

export function ColumnInsertRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-14a1 1 0 0 1 1 -1" />
      <path d="M15 12l4 0" />
      <path d="M17 10l0 4" />
    </Icon>
  );
}

export function RowRemoveIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M20 6v4a1 1 0 0 1 -1 1h-14a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h14a1 1 0 0 1 1 1" />
      <path d="M10 16l4 4" />
      <path d="M10 20l4 -4" />
    </Icon>
  );
}

export function ColumnRemoveIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-14a1 1 0 0 1 1 -1" />
      <path d="M16 10l4 4" />
      <path d="M16 14l4 -4" />
    </Icon>
  );
}

/**
 * Drawn after Lucide's `table-cells-merge` (lucide-react 1.70.0), its geometry
 * unchanged: a table with the cell rule left out of the middle row. Tabler has
 * no glyph that shows the cell.
 */
export function TableCellsMergeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 21v-6" />
      <path d="M12 9V3" />
      <path d="M3 15h18" />
      <path d="M3 9h18" />
      <rect width="18" height="18" x="3" y="3" rx="2" />
    </Icon>
  );
}

/**
 * Drawn after Lucide's `table-cells-split` (lucide-react 1.70.0), its geometry
 * unchanged: the same table with a cell rule set in the middle row only.
 */
export function TableCellsSplitIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 15V9" />
      <path d="M3 15h18" />
      <path d="M3 9h18" />
      <rect width="18" height="18" x="3" y="3" rx="2" />
    </Icon>
  );
}

export function PanelTopIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12" />
      <path d="M4 9l16 0" />
    </Icon>
  );
}

export function BorderAllIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12" />
      <path d="M4 12l16 0" />
      <path d="M12 4l0 16" />
    </Icon>
  );
}

export function BorderOuterIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12" />
      <path d="M12 8l0 .01" />
      <path d="M8 12l0 .01" />
      <path d="M12 12l0 .01" />
      <path d="M16 12l0 .01" />
      <path d="M12 16l0 .01" />
    </Icon>
  );
}

export function BorderNoneIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 4l0 .01" />
      <path d="M8 4l0 .01" />
      <path d="M12 4l0 .01" />
      <path d="M16 4l0 .01" />
      <path d="M20 4l0 .01" />
      <path d="M4 8l0 .01" />
      <path d="M12 8l0 .01" />
      <path d="M20 8l0 .01" />
      <path d="M4 12l0 .01" />
      <path d="M8 12l0 .01" />
      <path d="M12 12l0 .01" />
      <path d="M16 12l0 .01" />
      <path d="M20 12l0 .01" />
      <path d="M4 16l0 .01" />
      <path d="M12 16l0 .01" />
      <path d="M20 16l0 .01" />
      <path d="M4 20l0 .01" />
      <path d="M8 20l0 .01" />
      <path d="M12 20l0 .01" />
      <path d="M16 20l0 .01" />
      <path d="M20 20l0 .01" />
    </Icon>
  );
}

export function RotateCcwIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M19.95 11a8 8 0 1 0 -.5 4m.5 5v-5h-5" />
    </Icon>
  );
}

// --- Text layout and the editor's other controls ---------------------------
// The four alignments and the indent controls, the "none" sign, the two block
// rows that had no glyph (a footnote and a page break), the contents list, the
// confirmation tick, and the two states of a side panel.

export function AlignLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 6l16 0" />
      <path d="M4 12l10 0" />
      <path d="M4 18l14 0" />
    </Icon>
  );
}

export function AlignCenterIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 6l16 0" />
      <path d="M8 12l8 0" />
      <path d="M6 18l12 0" />
    </Icon>
  );
}

export function AlignRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 6l16 0" />
      <path d="M10 12l10 0" />
      <path d="M6 18l14 0" />
    </Icon>
  );
}

export function AlignJustifyIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 6l16 0" />
      <path d="M4 12l16 0" />
      <path d="M4 18l12 0" />
    </Icon>
  );
}

export function IndentDecreaseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M20 6l-7 0" />
      <path d="M20 12l-9 0" />
      <path d="M20 18l-7 0" />
      <path d="M8 8l-4 4l4 4" />
    </Icon>
  );
}

export function IndentIncreaseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M20 6l-11 0" />
      <path d="M20 12l-7 0" />
      <path d="M20 18l-11 0" />
      <path d="M4 8l4 4l-4 4" />
    </Icon>
  );
}

export function TextWrapIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 6l16 0" />
      <path d="M4 18l5 0" />
      <path d="M4 12h13a3 3 0 0 1 0 6h-4l2 -2m0 4l-2 -2" />
    </Icon>
  );
}

export function BanIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" />
      <path d="M5.7 5.7l12.6 12.6" />
    </Icon>
  );
}

export function PageBreakIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14 3v4a1 1 0 0 0 1 1h4" />
      <path d="M19 18v1a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-1" />
      <path d="M3 14h3m4.5 0h3m4.5 0h3" />
      <path d="M5 10v-5a2 2 0 0 1 2 -2h7l5 5v2" />
    </Icon>
  );
}

export function ListTreeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 6h11" />
      <path d="M12 12h8" />
      <path d="M15 18h5" />
      <path d="M5 6v.01" />
      <path d="M8 12v.01" />
      <path d="M11 18v.01" />
    </Icon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 12l5 5l10 -10" />
    </Icon>
  );
}

export function PanelRightCloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12" />
      <path d="M15 4v16" />
      <path d="M9 10l2 2l-2 2" />
    </Icon>
  );
}

export function PanelRightOpenIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12" />
      <path d="M15 4v16" />
      <path d="M10 10l-2 2l2 2" />
    </Icon>
  );
}

// --- Find and replace ------------------------------------------------------

export function CaseSensitiveIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14 15.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0" />
      <path d="M3 19v-10.5a3.5 3.5 0 0 1 7 0v10.5" />
      <path d="M3 13h7" />
      <path d="M21 12v7" />
    </Icon>
  );
}

export function RegexIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6.5 15a2.5 2.5 0 1 1 0 5a2.5 2.5 0 0 1 0 -5" />
      <path d="M17 7.875l3 -1.687" />
      <path d="M17 7.875v3.375" />
      <path d="M17 7.875l-3 -1.687" />
      <path d="M17 7.875l3 1.688" />
      <path d="M17 4.5v3.375" />
      <path d="M17 7.875l-3 1.688" />
    </Icon>
  );
}

export function ReplaceIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 4a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4" />
      <path d="M15 16a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4" />
      <path d="M21 11v-3a2 2 0 0 0 -2 -2h-6l3 3m0 -6l-3 3" />
      <path d="M3 13v3a2 2 0 0 0 2 2h6l-3 -3m0 6l3 -3" />
    </Icon>
  );
}

/**
 * Drawn after Lucide's `replace-all` (lucide-react 1.70.0), its geometry
 * unchanged. Tabler has a glyph for replace but none for replacing every match.
 */
export function ReplaceAllIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14 14a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1" />
      <path d="M14 4a1 1 0 0 1 1-1" />
      <path d="M15 10a1 1 0 0 1-1-1" />
      <path d="M19 14a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1" />
      <path d="M21 4a1 1 0 0 0-1-1" />
      <path d="M21 9a1 1 0 0 1-1 1" />
      <path d="m3 7 3 3 3-3" />
      <path d="M6 10V5a2 2 0 0 1 2-2h2" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
    </Icon>
  );
}

/**
 * Drawn after Lucide's `whole-word` (lucide-react 1.70.0), its geometry
 * unchanged: two letters, and a bracket under them that holds the word whole.
 * Tabler has no glyph for matching whole words.
 */
export function WholeWordIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="7" cy="12" r="3" />
      <path d="M10 9v6" />
      <circle cx="17" cy="12" r="3" />
      <path d="M14 7v8" />
      <path d="M22 17v1c0 .5-.5 1-1 1H3c-.5 0-1-.5-1-1v-1" />
    </Icon>
  );
}

export function ChevronUpIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 15l6 -6l6 6" />
    </Icon>
  );
}

export function SlidersHorizontalIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" />
      <path d="M4 6l8 0" />
      <path d="M16 6l4 0" />
      <path d="M6 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" />
      <path d="M4 12l2 0" />
      <path d="M10 12l10 0" />
      <path d="M15 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" />
      <path d="M4 18l11 0" />
      <path d="M19 18l1 0" />
    </Icon>
  );
}

/** Three dots in a row: "More". For a button that opens the rest of what a bar holds. */
export function EllipsisIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
      <path d="M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
      <path d="M18 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
    </Icon>
  );
}

/** Two arrows up and down beside three lines: the space between lines. For a reading setting such as line spacing. */
export function LineSpacingIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 8l3 -3l3 3" />
      <path d="M3 16l3 3l3 -3" />
      <path d="M6 5l0 14" />
      <path d="M13 6l7 0" />
      <path d="M13 12l7 0" />
      <path d="M13 18l7 0" />
    </Icon>
  );
}

/** A capital A, for the size of the text. A button that sets a size says which in its name, as every icon does. */
export function LetterAIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7 20v-12a4 4 0 0 1 4 -4h2a4 4 0 0 1 4 4v12" />
      <path d="M7 13l10 0" />
    </Icon>
  );
}

/** Two lines of text, the first with a note's mark at its end, and under them the note, shorter lines. */
export function FootnotesIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 5.5h10" />
      <path d="M4 9.5h16" />
      <path d="M18.5 4.5h.01" />
      <path d="M4 15h5" />
      <path d="M4 19h13" />
    </Icon>
  );
}

// --- The top bar ------------------------------------------------------------

export function FilesIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M15 3v4a1 1 0 0 0 1 1h4" />
      <path d="M18 17h-7a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2h4l5 5v7a2 2 0 0 1 -2 2" />
      <path d="M16 17v2a2 2 0 0 1 -2 2h-7a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2h2" />
    </Icon>
  );
}

export function LogOutIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14 8v-2a2 2 0 0 0 -2 -2h-7a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2 -2v-2" />
      <path d="M9 12h12l-3 -3" />
      <path d="M18 15l3 -3" />
    </Icon>
  );
}

// --- The toolbar's categories -----------------------------------------------
// A pen, for the category that holds the marks of emphasis: not one of the marks' own glyphs, which would read as that
// mark, pressed when the category holds one that is on.

export function BallpenIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14 6l7 7l-4 4" />
      <path d="M5.828 18.172a2.828 2.828 0 0 0 4 0l10.586 -10.586a2 2 0 0 0 0 -2.829l-1.171 -1.171a2 2 0 0 0 -2.829 0l-10.586 10.586a2.828 2.828 0 0 0 0 4" />
      <path d="M4 20l1.768 -1.768" />
    </Icon>
  );
}

export function GripIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
      <path d="M8 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
      <path d="M8 19a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
      <path d="M14 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
      <path d="M14 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
      <path d="M14 19a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
    </Icon>
  );
}

export function FilterIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 4h16v2.172a2 2 0 0 1 -.586 1.414l-4.414 4.414v7l-6 2v-8.5l-4.48 -4.928a2 2 0 0 1 -.52 -1.345v-2.227" />
    </Icon>
  );
}

export function SortIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 9l4 -4l4 4m-4 -4v14" />
      <path d="M21 15l-4 4l-4 -4m4 4v-14" />
    </Icon>
  );
}

export function BoardIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 4l6 0" />
      <path d="M14 4l6 0" />
      <path d="M4 10a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -8" />
      <path d="M14 10a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -2" />
    </Icon>
  );
}

export function PageIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14 3v4a1 1 0 0 0 1 1h4" />
      <path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2" />
    </Icon>
  );
}

export function StarIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873l-6.158 -3.245" />
    </Icon>
  );
}
