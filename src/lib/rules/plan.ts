import type { RuleConfig } from "./config";
import { DEFAULT_CONFIG, LIMIT, WINDOW } from "./config";
import { toRanges, used } from "./count";
import type { CountryCode } from "./countries";
import { areaOn } from "./countries";
import type { Day } from "./dates";
import { parseDay } from "./dates";
import type { AreaDays, Presence, PresenceOptions } from "./presence";
import { buildPresence, DaySet, exemptOn, parseExemptions } from "./presence";
import type { CountArea, PersonInput, Stay } from "./types";

/**
 * Can these days be added? True when every one of them stays within the limit and no later day that
 * was fine becomes a breach. Days that are already breaches do not block, unless they are in the new days.
 */
function fits(area: AreaDays, days: Day[]): boolean {
  if (!days.length) return true;
  const added = new DaySet(days.filter((d) => !area.days.has(d)));
  const wanted = new Set(days);
  const endings = added.toArray().flatMap((day) => { const after = area.releasedAfter?.(day) ?? null; return after === null ? [] : [{ day, after }]; });
  const total = (d: Day) => used(area, d) + added.between(d - WINDOW + 1, d)
    - endings.filter((e) => d > e.after && e.day > d - WINDOW && e.day <= d).length;
  for (const d of days) if (total(d) > LIMIT) return false;
  const first = added.first();
  if (first === null) return true;
  const end = Math.min(added.last()! + WINDOW - 1, area.days.last() ?? -Infinity);
  for (let d = first; d <= end; d++) {
    if (area.days.has(d) && !wanted.has(d) && total(d) > LIMIT && used(area, d) <= LIMIT) return false;
  }
  return true;
}

/** The most leading days that fit. Adding a day never lowers a count, so halving the range is safe. */
function leading(count: number, ok: (n: number) => boolean): number {
  let lo = 0;
  let hi = count;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ok(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function keep(area: AreaDays, wanted: (day: Day) => boolean): AreaDays {
  return {
    days: new DaySet(area.days.toArray().filter(wanted)),
    releases: area.releases.map((r) => ({ after: r.after, days: new DaySet(r.days.toArray().filter(wanted)) })),
    releasedAfter: area.releasedAfter,
  };
}
const before = (area: AreaDays, day: Day) => keep(area, (d) => d < day);

export type MaxStay = { days: number; lastDay: Day | null };
export type MaxStayOptions = { protectLater?: boolean; area?: CountArea };
/**
 * A search always steps over days that already count. `avoidAllStays` also steps over days spent
 * anywhere else: the UK, Cyprus, or a country whose permit leaves the days out. The planner uses it,
 * because nobody can do a job while they are somewhere else.
 */
export type SearchOptions = { avoidAllStays?: boolean };

/**
 * How long someone entering on `entry` can stay. Never the same as "limit minus days used": old days
 * drop out of the window during the stay (PRD example E07).
 */
export function maxStay(presence: Presence, entry: Day, options: MaxStayOptions = {}): MaxStay {
  const { protectLater = true, area = "schengen" } = options;
  const target = protectLater ? presence[area] : before(presence[area], entry);
  const block = Array.from({ length: LIMIT }, (_, i) => entry + i);
  const days = leading(LIMIT, (n) => fits(target, block.slice(0, n)));
  return { days, lastDay: days ? entry + days - 1 : null };
}

/** One unbroken run of counted days. `lastDay` is null when even the first day is over the limit. */
export type LeaveBy = { area: CountArea; from: Day; to: Day; lastDay: Day | null };

/**
 * For every run of counted days that is not over yet: the last day that keeps within the limit, with
 * the trips before it counted and the later trips protected.
 */
export function leaveBy(presence: Presence, asOf: Day): LeaveBy[] {
  return (["schengen", "cyprus"] as const).flatMap((area) =>
    toRanges(presence[area].days.toArray()).filter((run) => run.to >= asOf).map(({ from, to }) => {
      const others = { ...presence, [area]: keep(presence[area], (d) => d < from || d > to) };
      return { area, from, to, lastDay: maxStay(others, from, { area }).lastDay };
    })).sort((a, b) => a.from - b.from);
}

function searchEnd(from: Day, presences: Presence[]): Day {
  const lastStay = Math.max(...presences.map((p) => p.present.last() ?? -Infinity));
  return Math.max(from, lastStay) + WINDOW + 1;
}

/** The first date on or after `from` when someone can enter for `length` days in a row. */
export function earliestEntry(presence: Presence, from: Day, length: number, options: MaxStayOptions & SearchOptions = {}): Day | null {
  if (!Number.isInteger(length) || length < 1 || length > LIMIT) {
    throw new RangeError(`Length must be a whole number from 1 to ${LIMIT}`);
  }
  const { protectLater = true, area = "schengen", avoidAllStays = false } = options;
  const busy = avoidAllStays ? presence.present : presence[area].days;
  const end = searchEnd(from, [presence]);
  for (let e = from; e <= end; e++) {
    if (busy.between(e, e + length - 1)) continue;
    const block = Array.from({ length }, (_, i) => e + i);
    if (fits(protectLater ? presence[area] : before(presence[area], e), block)) return e;
  }
  return null;
}

/** One day of a job, counted from the job's first day, with every country the person is in that day. */
export type BlockDay = { offset: number; countries: CountryCode[] };

/** Turns a job's stays into offsets from `start`. */
export function blockOf(stays: Pick<Stay, "country" | "from" | "to">[], start: Day): BlockDay[] {
  const days = new Map<number, Set<CountryCode>>();
  for (const s of stays) {
    const from = parseDay(s.from);
    const to = s.to === null ? from : parseDay(s.to);
    for (let d = from; d <= to; d++) {
      const set = days.get(d - start) ?? new Set();
      set.add(s.country);
      days.set(d - start, set);
    }
  }
  return [...days].sort((a, b) => a[0] - b[0]).map(([offset, countries]) => ({ offset, countries: [...countries] }));
}

export type Planner = {
  presence: Presence;
  /** Whether the first `count` days of the block fit when the block starts on `start`. */
  fitsBlock(block: BlockDay[], start: Day, count?: number): boolean;
  /** How many leading days of the block fit. */
  leadingDays(block: BlockDay[], start: Day): number;
  /** Whether the block shares a counted date with a stay, or any date when `anyStay` is set. */
  touches(block: BlockDay[], start: Day, anyStay?: boolean): boolean;
};

/** Answers "what if this job were added?" for one person, using that person's own exemptions. */
export function planner(input: PersonInput, options: PresenceOptions): Planner {
  const config: RuleConfig = options.config ?? DEFAULT_CONFIG;
  const presence = buildPresence(input, options);
  const exemptions = parseExemptions(input.exemptions);
  const cyprusJoins = config.cyprusJoins === null ? null : parseDay(config.cyprusJoins);

  const split = (block: BlockDay[], start: Day) => {
    const out: Record<CountArea, Day[]> = { schengen: [], cyprus: [] };
    if (input.entryBasis === "eu_citizen") return out;
    for (const { offset, countries } of block) {
      const day = start + offset;
      for (const area of ["schengen", "cyprus"] as const) {
        const here = countries.filter((c) => areaOn(c, day, cyprusJoins) === area);
        if (here.length && !exemptOn(day, here, exemptions, config)) out[area].push(day);
      }
    }
    return out;
  };
  const fitsBlock = (block: BlockDay[], start: Day, count = block.length) => {
    const days = split(block.slice(0, count), start);
    return fits(presence.schengen, days.schengen) && fits(presence.cyprus, days.cyprus);
  };
  return {
    presence,
    fitsBlock,
    leadingDays: (block, start) => leading(block.length, (n) => fitsBlock(block, start, n)),
    touches: (block, start, anyStay = false) => {
      if (anyStay) return block.some(({ offset }) => presence.present.has(start + offset));
      const days = split(block, start);
      return days.schengen.some((d) => presence.schengen.days.has(d)) || days.cyprus.some((d) => presence.cyprus.days.has(d));
    },
  };
}

/**
 * The first date on or after `from` when a job can start for everyone given. The block keeps its shape,
 * so days outside Schengen stay outside. Later trips already planned are protected.
 */
export function earliestShift(
  people: { planner: Planner; block: BlockDay[] }[],
  from: Day,
  { avoidAllStays = false }: SearchOptions = {},
): Day | null {
  if (!people.length) return null;
  const end = searchEnd(from, people.map((p) => p.planner.presence));
  for (let start = from; start <= end; start++) {
    if (people.every(({ planner: p, block }) => !p.touches(block, start, avoidAllStays) && p.fitsBlock(block, start))) return start;
  }
  return null;
}

export type Booking = { id: string; from: Day; to: Day };
export type DoubleBooking = { a: string; b: string; from: Day; to: Day };

/** Two jobs on one date. One shared travel day, where one job ends and the next begins, is fine. */
export function doubleBookings(bookings: Booking[]): DoubleBooking[] {
  const list = [...bookings].sort((a, b) => a.from - b.from || a.to - b.to);
  const out: DoubleBooking[] = [];
  list.forEach((a, i) => {
    for (const b of list.slice(i + 1)) {
      if (b.from > a.to) break;
      const travelDay = a.to === b.from && (a.from < b.from || a.to < b.to);
      if (!travelDay) out.push({ a: a.id, b: b.id, from: b.from, to: Math.min(a.to, b.to) });
    }
  });
  return out;
}
