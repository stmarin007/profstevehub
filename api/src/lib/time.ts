/**
 * Course time helpers.
 *
 * Dates entered by the instructor through <input type="datetime-local"> are stored as
 * plain wall-clock strings with NO timezone (e.g. "2026-10-09T22:00"). The Azure
 * Functions host runs in UTC, so those strings must be interpreted in the course
 * timezone (America/Chicago — handles CST/CDT automatically), NOT as UTC.
 *
 * Strings that already carry a timezone ("...Z" or "...-05:00") are parsed as-is,
 * so existing ISO timestamps (submittedAt, createdAt, etc.) keep working unchanged.
 */

export const COURSE_TIMEZONE = 'America/Chicago';

const NAIVE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/;

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: COURSE_TIMEZONE,
  hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});

/** Offset of the course timezone from UTC at a given instant, in minutes (e.g. -300 for CDT). */
function tzOffsetMinutes(utcMs: number): number {
  const parts: Record<string, number> = {};
  for (const p of fmt.formatToParts(new Date(utcMs))) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  const wallAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second);
  return Math.round((wallAsUtc - utcMs) / 60000);
}

/**
 * Parse a course date/time string to epoch milliseconds.
 * Returns NaN for empty/invalid input.
 */
export function parseCourseTime(value: unknown): number {
  if (value === null || value === undefined) return NaN;
  const s = String(value).trim();
  if (!s) return NaN;

  const m = NAIVE_RE.exec(s);
  if (!m) return Date.parse(s); // has timezone info (Z / offset) or other parseable format

  const [, y, mo, d, h = '0', mi = '0', sec = '0'] = m;
  const wallAsUtc = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(sec));
  // Two passes so times near DST transitions resolve correctly
  let utc = wallAsUtc - tzOffsetMinutes(wallAsUtc) * 60000;
  utc = wallAsUtc - tzOffsetMinutes(utc) * 60000;
  return utc;
}

/** True when `a` is strictly after `b` (both course-time strings). False if either is invalid. */
export function isAfter(a: unknown, b: unknown): boolean {
  const ta = parseCourseTime(a), tb = parseCourseTime(b);
  return !isNaN(ta) && !isNaN(tb) && ta > tb;
}
