import { longDate, parseDay } from "./rules";

/** Today's calendar date in a time zone. The only place, with the database, that reads the clock. */
export function todayIn(timeZone?: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return value.length > 0;
  } catch {
    return false;
  }
}

/** The calendar date of a moment in a time zone, written out. */
export const dateIn = (timeZone: string, ms: number) => longDate(parseDay(todayIn(timeZone, new Date(ms))));
