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

/** The first and the last day this module reads. */
export const FIRST_DAY = '0001-01-01';
export const LAST_DAY = '9999-12-31';

/** A moved date as ISO, stopped at the first or the last day. */
const stopped = (date: Date) =>
  date.getUTCFullYear() < 1 ? FIRST_DAY : date.getUTCFullYear() > 9999 ? LAST_DAY : isoOf(date);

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
  return stopped(date);
}

/** The same day of another month, or that month's last day where it is shorter. */
export function addMonths(iso: string, months: number): string {
  const date = fromIso(iso)!;
  const wanted = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  date.setUTCDate(Math.min(wanted, utc(date.getUTCFullYear(), date.getUTCMonth() + 2, 0).getUTCDate()));
  return stopped(date);
}

export function formatDate(iso: string, locale: string, options: Intl.DateTimeFormatOptions): string {
  const date = fromIso(iso);
  return date ? new Intl.DateTimeFormat(locale, { calendar: 'gregory', ...options, timeZone: 'UTC' }).format(date) : '';
}

/** How a chosen day is written: "21 November 2026" in `en-GB`. */
export const longDate = (iso: string, locale: string) => formatDate(iso, locale, { day: 'numeric', month: 'long', year: 'numeric' });

/** The number of the month a word names, in the locale: the long and the short name, as written in a date and alone. */
function monthNamed(word: string, locale: string): number {
  // September is cut to "Sep" by some engines and to "Sept" by others, and people write both.
  const plain = (name: string) => name.toLocaleLowerCase(locale).replace(/\.$/, '').replace(/^sept$/, 'sep');
  const wanted = plain(word);
  for (let month = 1; month <= 12; month++) {
    const iso = `2026-${pad(month)}-15`;
    for (const style of ['long', 'short'] as const) {
      const alone = formatDate(iso, locale, { month: style });
      const inDate = new Intl.DateTimeFormat(locale, { calendar: 'gregory', day: 'numeric', month: style, year: 'numeric', timeZone: 'UTC' })
        .formatToParts(fromIso(iso)!)
        .find((part) => part.type === 'month')!.value;
      for (const name of [alone, inDate]) {
        if (plain(name) === wanted) return month;
      }
    }
  }
  return 0;
}

/**
 * A date in the shape the locale writes one, with the month long or short: "9. März 2027", "9 de marzo de 2027".
 * ponytail: figures 0 to 9 only; a locale that writes other digits is read through ISO.
 */
function asWritten(typed: string, locale: string): string | null {
  for (const month of ['long', 'short'] as const) {
    const format = new Intl.DateTimeFormat(locale, { calendar: 'gregory', day: 'numeric', month, year: 'numeric', timeZone: 'UTC' });
    const order: string[] = [];
    const pattern = format.formatToParts(utc(2026, 11, 15)).map((part) => {
      if (part.type === 'literal') return part.value.replace(/\s+/g, ' ').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      order.push(part.type);
      return part.type === 'year' ? '(\\d{4})' : part.type === 'month' ? '(.+?)' : '(\\d{1,2})';
    });
    const found = new RegExp(`^${pattern.join('')}$`, 'iu').exec(typed);
    if (!found) continue;
    const read = (type: string) => found[order.indexOf(type) + 1]!;
    const named = read('month').replace(/\.$/, '');
    return day(+read('year'), /^\d/.test(named) ? +named : monthNamed(named, locale), +read('day'));
  }
  return null;
}

/**
 * What was typed, as an ISO day: `''` for nothing, `null` for text that names no day.
 *
 * Read: year first (`2026-11-21`, `2026/11/21`), the day and the month in figures in the locale's order with a
 * four-figure year (`21/11/2026` in `en-GB`, `11/21/2026` in `en-US`), the month in words (`21 November 2026`,
 * `21 Nov 2026`, `November 21, 2026`), and a date as the locale writes it. A two-figure year is refused, since it
 * names no century.
 */
export function parseDate(text: string, locale: string): string | null {
  const typed = text.trim().replace(/\s+/g, ' ');
  if (typed === '') return '';
  let found = /^(\d{4})[-/. ]{1,2}(\d{1,2})[-/. ]{1,2}(\d{1,2})\.?$/.exec(typed);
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
  return found ? day(+found[3]!, monthNamed(found[1]!, locale), +found[2]!) : asWritten(typed, locale);
}
