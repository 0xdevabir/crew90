/** A calendar date as whole days since 1970-01-01. No times, no time zones. */
export type Day = number;

const MS = 86_400_000;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Returns null for anything that is not a real date written YYYY-MM-DD. */
export function tryParseDay(iso: string): Day | null {
  const m = ISO.exec(iso);
  if (!m) return null;
  const day = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / MS;
  return formatDay(day) === iso ? day : null;
}

export function parseDay(iso: string): Day {
  const day = tryParseDay(iso);
  if (day === null) throw new RangeError(`Not a date: ${iso}`);
  return day;
}

export function formatDay(day: Day): string {
  return new Date(day * MS).toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  return formatDay(parseDay(iso) + n);
}

export function eachDay(from: Day, to: Day): Day[] {
  const out: Day[] = [];
  for (let d = from; d <= to; d++) out.push(d);
  return out;
}

export function dayParts(day: Day): { year: number; month: number; date: number; weekday: number } {
  const d = new Date(day * MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), date: d.getUTCDate(), weekday: d.getUTCDay() };
}

/** "1 Apr 2027" */
export function longDate(day: Day): string {
  const p = dayParts(day);
  return `${p.date} ${MONTHS[p.month]} ${p.year}`;
}

/** "1 Apr" */
export function shortDate(day: Day): string {
  const p = dayParts(day);
  return `${p.date} ${MONTHS[p.month]}`;
}

/** "1-5 Apr 2027", "28 Apr to 3 May 2027" */
export function rangeText(from: Day, to: Day): string {
  if (from === to) return longDate(from);
  const a = dayParts(from);
  const b = dayParts(to);
  if (a.year !== b.year) return `${longDate(from)} to ${longDate(to)}`;
  if (a.month !== b.month) return `${shortDate(from)} to ${longDate(to)}`;
  return `${a.date}-${b.date} ${MONTHS[b.month]} ${b.year}`;
}
