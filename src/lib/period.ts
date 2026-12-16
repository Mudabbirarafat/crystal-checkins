/**
 * Month handling.
 *
 * A monthly review is identified by the month it covers, not by the moment it
 * was written: a manager filling in November's review on 3 December is
 * reviewing November. The database therefore stores `period_month` as the
 * first day of the month under review (`2026-11-01`) and has a unique
 * constraint on (employee_id, period_month), so a month cannot be reviewed
 * twice by accident.
 *
 * Everything here works on `YYYY-MM-01` strings rather than Date objects.
 * Dates carry a time and a zone; a month does not, and `new Date("2026-11-01")`
 * is midnight UTC, which is October in Delhi. Strings sidestep that entirely.
 */

const PERIOD_RE = /^(\d{4})-(\d{2})-01$/;

export function isPeriodMonth(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = PERIOD_RE.exec(value);
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

/** `2026-11-01` from a year and a 1-based month. */
export function periodMonth(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

/** Split a period back into its parts. Throws on a malformed period. */
export function parsePeriod(period: string): { year: number; month: number } {
  const match = PERIOD_RE.exec(period);
  if (!match) throw new Error(`Not a period month: ${period}`);
  return { year: Number(match[1]), month: Number(match[2]) };
}

/** Move `count` months back (negative) or forward (positive). */
export function shiftPeriod(period: string, count: number): string {
  const { year, month } = parsePeriod(period);
  const zeroBased = year * 12 + (month - 1) + count;
  return periodMonth(Math.floor(zeroBased / 12), (zeroBased % 12) + 1);
}

/**
 * The month a review written "now" would normally cover: the previous one.
 *
 * You cannot assess November until November is over, so the default period a
 * manager sees on the first of December is November. The form lets them pick
 * another month; this is only the default.
 */
export function currentReviewPeriod(now: Date = new Date()): string {
  return shiftPeriod(periodMonth(now.getFullYear(), now.getMonth() + 1), -1);
}

/** The last `count` periods ending at `period`, oldest first. */
export function recentPeriods(period: string, count: number): string[] {
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) out.push(shiftPeriod(period, -i));
  return out;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** `November 2026` */
export function formatPeriod(period: string): string {
  const { year, month } = parsePeriod(period);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

/** `Nov 2026` */
export function formatPeriodShort(period: string): string {
  const { year, month } = parsePeriod(period);
  return `${MONTH_NAMES[month - 1].slice(0, 3)} ${year}`;
}

/** Newest first. Use as a comparator on period strings. */
export function byPeriodDesc(a: string, b: string): number {
  return a < b ? 1 : a > b ? -1 : 0;
}
