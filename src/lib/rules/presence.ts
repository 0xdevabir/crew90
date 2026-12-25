import type { RuleConfig } from "./config";
import { DEFAULT_CONFIG } from "./config";
import type { CountryCode } from "./countries";
import { areaOn } from "./countries";
import type { Day } from "./dates";
import { parseDay } from "./dates";
import type { Exemption, Include, PersonInput, Stay } from "./types";

/** A set of days held as 0/1 values with running totals, so counting any range is one subtraction. */
export class DaySet {
  private readonly base: Day;
  private readonly flags: Uint8Array;
  private readonly totals: Int32Array;
  readonly size: number;

  constructor(days: Iterable<Day>) {
    let min = Infinity;
    let max = -Infinity;
    const list: Day[] = [];
    for (const d of days) {
      list.push(d);
      if (d < min) min = d;
      if (d > max) max = d;
    }
    this.base = list.length ? min : 0;
    this.flags = new Uint8Array(list.length ? max - min + 1 : 0);
    for (const d of list) this.flags[d - this.base] = 1;
    this.totals = new Int32Array(this.flags.length + 1);
    for (let i = 0; i < this.flags.length; i++) this.totals[i + 1] = this.totals[i]! + this.flags[i]!;
    this.size = this.totals[this.flags.length]!;
  }

  has(day: Day): boolean {
    return this.flags[day - this.base] === 1;
  }

  /** Days in the set from `from` to `to`, both included. */
  between(from: Day, to: Day): number {
    const at = (d: Day) => this.totals[Math.min(Math.max(d - this.base, 0), this.flags.length)]!;
    return to < from ? 0 : at(to + 1) - at(from);
  }

  first(): Day | null {
    return this.size ? this.base : null;
  }

  last(): Day | null {
    return this.size ? this.base + this.flags.length - 1 : null;
  }

  toArray(): Day[] {
    const out: Day[] = [];
    this.flags.forEach((f, i) => f && out.push(this.base + i));
    return out;
  }
}

/** The days that count in one area. */
export type AreaDays = {
  days: DaySet;
  /**
   * U3 "exclude" only: days that stop counting once a permit has ended. Each group is subtracted
   * for dates after `after`.
   */
  releases: { after: Day; days: DaySet }[];
  /** The date after which a day added here would stop counting, or null when it never does early. */
  releasedAfter?: (day: Day) => Day | null;
};

export type ExemptionUse = "excluded" | "flag";

export type Presence = {
  schengen: AreaDays;
  cyprus: AreaDays;
  /** Schengen days left out because of an exemption. */
  excluded: Day[];
  /** Every day covered by a stay, counted or not, including the UK and Ireland. */
  present: DaySet;
  /** Stays with their real day range after an open stay has been closed at `asOf`. */
  resolved: { stay: Stay; from: Day; to: Day }[];
  hasOpenStay: boolean;
  hasEstimate: boolean;
  /** Exemptions that touch a stay, so the result leans on them. */
  usedExemptions: Set<string>;
  /** U4: a what-if Cyprus date is set and changes which count some days belong to. */
  usesCyprusWhatIf: boolean;
  /** U3 "exclude" is set and removes days from some later count. */
  usesPermitRelease: boolean;
};

export type PresenceOptions = { asOf: Day; include?: Include; config?: RuleConfig };

type ParsedExemption = Exemption & { start: Day; end: Day };

export function parseExemptions(exemptions: Exemption[]): ParsedExemption[] {
  return exemptions.map((e) => ({ ...e, start: parseDay(e.from), end: e.to === null ? Infinity : parseDay(e.to) }));
}

/**
 * Step 2 for one day: the exemptions that take this day out, or null when it counts.
 * A permit only covers its issuing country, so a day that also includes another country counts.
 */
export function exemptOn(
  day: Day,
  countries: Iterable<CountryCode>,
  exemptions: ParsedExemption[],
  config: RuleConfig,
): string[] | null {
  const valid = exemptions.filter((e) => day >= e.start && day <= e.end);
  if (!valid.length) return null;
  const whole = valid.find(
    (e) => e.type === "eu_citizen" || (e.type === "family_of_eu_citizen" && config.familyDaysExcluded),
  );
  if (whole) return [whole.id];
  const by: string[] = [];
  for (const country of countries) {
    if (country === "XS") return null;
    const cover = valid.find((e) => e.country === country && coversCountry(e, config));
    if (!cover) return null;
    by.push(cover.id);
  }
  return by.length ? by : null;
}

function coversCountry(e: Exemption, config: RuleConfig): boolean {
  if (e.type === "residence_permit" || e.type === "long_stay_visa") return true;
  return e.type === "bilateral_agreement" && !config.bilateralDaysCount;
}

/** U3 "exclude": a counted day spent during a permit stops counting when the last permit valid that day ends. */
function releasedAfter(day: Day, exemptions: ParsedExemption[], config: RuleConfig): Day | null {
  if (config.permitOtherCountryDays !== "exclude") return null;
  const ends = exemptions
    .filter((e) => (e.type === "residence_permit" || e.type === "long_stay_visa") && day >= e.start && day <= e.end)
    .map((e) => e.end);
  return ends.length ? Math.max(...ends) : null;
}

export function buildPresence(input: PersonInput, options: PresenceOptions): Presence {
  const config = options.config ?? DEFAULT_CONFIG;
  const cyprusJoins = config.cyprusJoins === null ? null : parseDay(config.cyprusJoins);
  const exemptions = parseExemptions(input.exemptions);
  const everyDayExempt = input.entryBasis === "eu_citizen";

  const stays = options.include === "confirmed" ? input.stays.filter((s) => s.status !== "planned") : input.stays;
  const resolved = stays
    .map((stay) => {
      const from = parseDay(stay.from);
      const to = stay.to === null ? Math.max(from, options.asOf) : parseDay(stay.to);
      if (to < from) throw new RangeError(`Stay ${stay.id} ends before it starts`);
      return { stay, from, to };
    })
    .sort((a, b) => a.from - b.from || a.to - b.to || (a.stay.id < b.stay.id ? -1 : 1));

  // Step 1: which counted countries was the person in on each date?
  const schengen = new Map<Day, Set<CountryCode>>();
  const cyprus = new Set<Day>();
  const present = new Set<Day>();
  const usedExemptions = new Set<string>();
  let usesCyprusWhatIf = false;
  for (const { stay, from, to } of resolved) {
    for (let d = from; d <= to; d++) {
      present.add(d);
      const area = areaOn(stay.country, d, cyprusJoins);
      if (area === "schengen") {
        if (stay.country === "CY") usesCyprusWhatIf = true;
        const list = schengen.get(d);
        if (list) list.add(stay.country);
        else schengen.set(d, new Set([stay.country]));
      } else if (area === "cyprus") {
        cyprus.add(d);
      }
    }
    if (areaOn(stay.country, to, cyprusJoins) === "none") continue;
    for (const e of exemptions) {
      const sameCountry = !e.country || e.country === stay.country || stay.country === "XS";
      if ((e.type === "bilateral_agreement" || e.type === "other_flag") && sameCountry && e.start <= to && e.end >= from) {
        usedExemptions.add(e.id);
      }
    }
  }

  // Step 2: take out exempt days.
  const counted: Day[] = [];
  const excluded: Day[] = [];
  const releaseDays = new Map<Day, Day[]>();
  for (const [day, countries] of schengen) {
    const by = everyDayExempt ? [] : exemptOn(day, countries, exemptions, config);
    if (by) {
      excluded.push(day);
      by.forEach((id) => usedExemptions.add(id));
      continue;
    }
    counted.push(day);
    const after = releasedAfter(day, exemptions, config);
    if (after !== null) releaseDays.set(after, [...(releaseDays.get(after) ?? []), day]);
  }
  const cyprusCounted = everyDayExempt ? [] : [...cyprus].filter((d) => !exemptOn(d, ["CY"], exemptions, config));

  return {
    schengen: {
      days: new DaySet(counted),
      releases: [...releaseDays].map(([after, days]) => ({ after, days: new DaySet(days) })),
      ...(config.permitOtherCountryDays === "exclude" && { releasedAfter: (day: Day) => releasedAfter(day, exemptions, config) }),
    },
    cyprus: { days: new DaySet(cyprusCounted), releases: [] },
    excluded: excluded.sort((a, b) => a - b),
    present: new DaySet(present),
    resolved,
    hasOpenStay: stays.some((s) => s.to === null),
    hasEstimate: stays.some((s) => s.estimated),
    usedExemptions,
    usesCyprusWhatIf,
    usesPermitRelease: releaseDays.size > 0,
  };
}
