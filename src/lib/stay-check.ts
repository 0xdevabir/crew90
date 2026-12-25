import { EARLIEST_DAY, longDate, parseDay, stayProblem, type StayProblem } from "./rules";

const MAX_LENGTH = 1100;

/** Everything a typed-in stay must pass. An open stay needs `today`, because it must have started. */
export function stayError(from: string, to: string | null, today: string): StayProblem | null {
  const problem = stayProblem(from, to);
  if (problem) return problem;
  if (parseDay(from) < EARLIEST_DAY) return { field: "from", message: `Crew90 counts from ${longDate(EARLIEST_DAY)}. Leave out earlier days.` };
  if (to === null) return from > today ? { field: "to", message: "Enter an exit date for a stay that has not started." } : null;
  if (parseDay(to) - parseDay(from) > MAX_LENGTH) return { field: "to", message: "This stay is over three years long. Check the year." };
  return null;
}

type Dates = { id: string; from: string; to: string | null };

/**
 * Stays that share days with another stay, and which one. A single travel day at the edge is normal
 * and is not reported. Shared days are only ever counted once.
 */
export function overlaps(stays: Dates[], today: string): Map<string, string> {
  const end = (s: Dates) => s.to ?? (s.from > today ? s.from : today);
  const sorted = [...stays].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : end(a) < end(b) ? -1 : 1));
  const out = new Map<string, string>();
  let last: Dates | null = null;
  for (const s of sorted) {
    if (last && s.from <= end(last)) {
      const travelDay = s.from === end(last) && (last.from < s.from || end(s) > s.from);
      if (!travelDay) {
        out.set(s.id, last.id);
        if (!out.has(last.id)) out.set(last.id, s.id);
      }
    }
    if (!last || end(s) > end(last)) last = s;
  }
  return out;
}
