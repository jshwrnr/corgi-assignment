/** A calendar date as an ISO string `YYYY-MM-DD`. No time, no time zone. */
export type CalendarDate = string;

const DAY_MS = 86_400_000;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

function toUtcMs(d: CalendarDate): number {
  const m = ISO.exec(d);
  if (!m) throw new Error(`Invalid calendar date: ${d}`);
  const [y, mo, da] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, da);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== da) {
    throw new Error(`Invalid calendar date: ${d}`);
  }
  return ms;
}

function fromUtcMs(ms: number): CalendarDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function parseCalendarDate(s: string): CalendarDate {
  toUtcMs(s);
  return s;
}

/** Days from `start` to `end`, end exclusive. Negative if end is before start. */
export function daysBetween(start: CalendarDate, end: CalendarDate): number {
  return Math.round((toUtcMs(end) - toUtcMs(start)) / DAY_MS);
}

export function addDays(d: CalendarDate, n: number): CalendarDate {
  return fromUtcMs(toUtcMs(d) + n * DAY_MS);
}

/** Adds whole years; Feb 29 rolls back to Feb 28 in non-leap years. */
export function addYears(d: CalendarDate, n: number): CalendarDate {
  const ms = toUtcMs(d);
  const src = new Date(ms);
  const y = src.getUTCFullYear() + n;
  const mo = src.getUTCMonth();
  const lastDay = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  return fromUtcMs(Date.UTC(y, mo, Math.min(src.getUTCDate(), lastDay)));
}

/** Days in the year that starts on `start` (365 or 366). */
export function yearDaysFrom(start: CalendarDate): number {
  return daysBetween(start, addYears(start, 1));
}

/** `start ≤ d < end`. */
export function isWithin(d: CalendarDate, start: CalendarDate, end: CalendarDate): boolean {
  return compareDates(d, start) >= 0 && compareDates(d, end) < 0;
}

export function compareDates(a: CalendarDate, b: CalendarDate): -1 | 0 | 1 {
  const diff = toUtcMs(a) - toUtcMs(b);
  return diff < 0 ? -1 : diff > 0 ? 1 : 0;
}

export function maxDate(a: CalendarDate, b: CalendarDate): CalendarDate {
  return compareDates(a, b) >= 0 ? a : b;
}

const display = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** `"Nov 1, 2026"` */
export function formatDate(d: CalendarDate): string {
  return display.format(new Date(toUtcMs(d)));
}
