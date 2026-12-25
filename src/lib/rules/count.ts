import { LIMIT, WINDOW } from "./config";
import { COUNTRIES, type CountryCode } from "./countries";
import type { Day } from "./dates";
import type { AreaDays, Presence } from "./presence";
import type { CountArea } from "./types";

export type DayRange = { from: Day; to: Day };

export function windowStart(day: Day): Day {
  return day - WINDOW + 1;
}

/** Step 3. Days used in the window that ends on `day`, both ends included. */
export function used(area: AreaDays, day: Day): number {
  const start = windowStart(day);
  let n = area.days.between(start, day);
  for (const r of area.releases) if (day > r.after) n -= r.days.between(start, day);
  return n;
}

/** Step 4. Only days of stay can be breaches. */
export function breaches(area: AreaDays): Day[] {
  return area.days.toArray().filter((d) => used(area, d) > LIMIT);
}

export function toRanges(days: Day[]): DayRange[] {
  const out: DayRange[] = [];
  for (const d of days) {
    const last = out[out.length - 1];
    if (last && d === last.to + 1) last.to = d;
    else out.push({ from: d, to: d });
  }
  return out;
}

export type WindowTrip = {
  stayId: string;
  /** The part of the stay that lies inside the window. */
  from: Day;
  to: Day;
  /** Days this stay adds. A day shared by two stays belongs to the one that started first. */
  days: number;
  /** Days inside the window that were already counted by an earlier stay. */
  shared: number;
  /** Days inside the window that an exemption leaves out. */
  excluded: number;
};

export type WindowDetail = {
  area: CountArea;
  day: Day;
  windowStart: Day;
  used: number;
  /** Whether the person is in the area on this day. A date without a stay is never a breach. */
  inArea: boolean;
  breach: boolean;
  trips: WindowTrip[];
};

/** Everything needed to show how a count was made. The trips' `days` always add up to `used`. */
export function windowDetail(presence: Presence, area: CountArea, day: Day): WindowDetail {
  const target = presence[area];
  const start = windowStart(day);
  const excluded = new Set(presence.excluded);
  const taken = new Set<Day>();
  const released = (d: Day) => target.releases.some((r) => day > r.after && r.days.has(d));
  const trips: WindowTrip[] = [];
  for (const { stay, from, to } of presence.resolved) {
    const a = Math.max(from, start);
    const b = Math.min(to, day);
    if (a > b) continue;
    const trip: WindowTrip = { stayId: stay.id, from: a, to: b, days: 0, shared: 0, excluded: 0 };
    let relevant = false;
    for (let d = a; d <= b; d++) {
      if (!belongs(stay.country, area)) break;
      if (target.days.has(d) && !released(d)) {
        relevant = true;
        if (taken.has(d)) trip.shared++;
        else {
          taken.add(d);
          trip.days++;
        }
      } else if (area === "schengen" && (excluded.has(d) || target.days.has(d))) {
        relevant = true;
        trip.excluded++;
      }
    }
    if (relevant) trips.push(trip);
  }
  const count = used(target, day);
  const inArea = target.days.has(day);
  return { area, day, windowStart: start, used: count, inArea, breach: inArea && count > LIMIT, trips };
}

/** Cyprus can sit in either count, depending on the what-if date; the day sets decide which. */
function belongs(country: CountryCode, area: CountArea): boolean {
  const home = COUNTRIES[country].area;
  return home === "cyprus" || (home === "schengen" && area === "schengen");
}
