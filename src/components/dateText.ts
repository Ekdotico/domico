/**
 * Calendar days as ISO `YYYY-MM-DD` strings, for `DateField`. Internal and pure, so it is tested with no DOM.
 *
 * A day here is never a moment: every `Date` is built and read in UTC, so no time zone can move a day.
 */

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

function utc(year: number, month: number, day: number): Date {
  const date = new Date(0);
  // Not `Date.UTC`, which reads a year under 100 as one of the 1900s.
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

export const isoOf = (date: Date) => `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

/** The day, where the three numbers name one: 31 February does not. */
function day(year: number, month: number, date: number): string | null {
  if (year < 1 || month < 1 || month > 12 || date < 1) return null;
  const made = utc(year, month, date);
  return made.getUTCMonth() === month - 1 ? isoOf(made) : null;
}

/** The `Date` at midnight UTC of an ISO day, or `null` where the string is not one. */
export function fromIso(iso: string): Date | null {
  const found = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return found && day(+found[1]!, +found[2]!, +found[3]!) ? utc(+found[1]!, +found[2]!, +found[3]!) : null;
}

export function addDays(iso: string, days: number): string {
  const date = fromIso(iso)!;
  date.setUTCDate(date.getUTCDate() + days);
  return isoOf(date);
}

/** The same day of another month, or that month's last day where it is shorter. */
export function addMonths(iso: string, months: number): string {
  const date = fromIso(iso)!;
  const wanted = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  date.setUTCDate(Math.min(wanted, utc(date.getUTCFullYear(), date.getUTCMonth() + 2, 0).getUTCDate()));
  return isoOf(date);
}

export function formatDate(iso: string, locale: string, options: Intl.DateTimeFormatOptions): string {
  const date = fromIso(iso);
  return date ? new Intl.DateTimeFormat(locale, { calendar: 'gregory', ...options, timeZone: 'UTC' }).format(date) : '';
}

/** How a chosen day is written: "21 November 2026" in `en-GB`. */
export const longDate = (iso: string, locale: string) => formatDate(iso, locale, { day: 'numeric', month: 'long', year: 'numeric' });

/** The number of the month a word names, in the locale: the long and the short name, as written in a date and alone. */
function monthNamed(word: string, locale: string): number {
  const wanted = word.toLocaleLowerCase(locale);
  for (let month = 1; month <= 12; month++) {
    const iso = `2026-${pad(month)}-15`;
    for (const style of ['long', 'short'] as const) {
      const alone = formatDate(iso, locale, { month: style });
      const inDate = new Intl.DateTimeFormat(locale, { calendar: 'gregory', day: 'numeric', month: style, year: 'numeric', timeZone: 'UTC' })
        .formatToParts(fromIso(iso)!)
        .find((part) => part.type === 'month')!.value;
      for (const name of [alone, inDate]) {
        if (name.toLocaleLowerCase(locale).replace(/\.$/, '') === wanted) return month;
      }
    }
  }
  return 0;
}

/**
 * What was typed, as an ISO day: `''` for nothing, `null` for text that names no day.
 *
 * Read: `2026-11-21`, the day and the month in figures in the locale's order with a four-figure year (`21/11/2026`
 * in `en-GB`, `11/21/2026` in `en-US`), and the month in words (`21 November 2026`, `21 Nov 2026`,
 * `November 21, 2026`). A two-figure year is refused, since it names no century.
 */
export function parseDate(text: string, locale: string): string | null {
  const typed = text.trim().replace(/\s+/g, ' ');
  if (typed === '') return '';
  let found = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(typed);
  if (found) return day(+found[1]!, +found[2]!, +found[3]!);
  found = /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/.exec(typed);
  if (found) {
    const order = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(new Date(0));
    const monthFirst = order.findIndex((p) => p.type === 'month') < order.findIndex((p) => p.type === 'day');
    return day(+found[3]!, +found[monthFirst ? 1 : 2]!, +found[monthFirst ? 2 : 1]!);
  }
  found = /^(\d{1,2}) (\p{L}+)\.? (\d{4})$/u.exec(typed);
  if (found) return day(+found[3]!, monthNamed(found[2]!, locale), +found[1]!);
  found = /^(\p{L}+)\.? (\d{1,2}),? (\d{4})$/u.exec(typed);
  return found ? day(+found[3]!, monthNamed(found[1]!, locale), +found[2]!) : null;
}
