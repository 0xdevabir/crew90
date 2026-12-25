import type { RuleConfig } from "./config";
import { DEFAULT_CONFIG, DEFAULT_MARGIN, FIRST_RESULT_DAY, LIMIT } from "./config";
import type { DayRange } from "./count";
import { breaches, toRanges, used } from "./count";
import type { Day } from "./dates";
import { longDate, tryParseDay } from "./dates";
import type { AreaDays, Presence } from "./presence";
import { buildPresence } from "./presence";
import type { CountArea, Include, PersonInput } from "./types";

export type Label = "over" | "check" | "tight" | "clear";
export const LABELS: Label[] = ["over", "check", "tight", "clear"];

export type CheckCode =
  | "past_breach" | "open_stay" | "estimate" | "entry_unknown" | "other_rule" | "visa_short" | "visa_unknown"
  | "family" | "bilateral" | "other_flag" | "cyprus_what_if" | "permit_release";
export type Check = { code: CheckCode; short: string; text: string };

const CHECKS: Record<CheckCode, Omit<Check, "code">> = {
  past_breach: {
    short: "past dates are over",
    text: `Dates entered show more than ${LIMIT} days before today.`,
  },
  open_stay: {
    short: "no exit date yet",
    text: "A stay has no exit date. Results after today are incomplete until an expected exit is entered.",
  },
  estimate: { short: "a date is estimated", text: "At least one stay uses estimated dates. Compare them with a stamp or ticket." },
  entry_unknown: { short: "entry basis not known", text: "How this person enters is marked “not sure”, so the 90-day rule may not be the right one." },
  other_rule: { short: "another rule applies", text: "Another entry rule applies to this person. Crew90 only counts the 90/180 rule." },
  visa_short: { short: "follow the visa sticker", text: `The visa allows fewer than ${LIMIT} days. Follow the visa sticker, not this count.` },
  visa_unknown: { short: "visa days not entered", text: "Enter the number of days printed on the visa sticker. It may be fewer than this count assumes." },
  family: {
    short: "days with an EU relative left out",
    text: "Days with an EU, EEA or Swiss relative are left out. How border systems treat these days is not confirmed.",
  },
  bilateral: {
    short: "bilateral agreement noted",
    text: "A bilateral agreement is noted. The days still count here, because how later stays are treated is not confirmed.",
  },
  other_flag: { short: "a note needs checking", text: "A special case is noted for these dates. The days still count here." },
  cyprus_what_if: {
    short: "uses a what-if Cyprus date",
    text: "This count uses the Cyprus joining date set as a what-if. No date has been decided.",
  },
  permit_release: {
    short: "permit setting not confirmed",
    text: "Days spent in other countries during a permit stop counting after it ends. That treatment is not confirmed.",
  },
};

export type EvaluateOptions = { asOf: Day; include?: Include; config?: RuleConfig; margin?: number };

export type AreaResult = {
  breachRanges: DayRange[];
  /** First breach on or after `asOf`. */
  firstBreach: Day | null;
  /** Highest count on any day of stay from `asOf` on, or null with no such days. */
  peak: { day: Day; used: number } | null;
};

export type PersonResult = {
  label: Label;
  headline: string;
  checks: Check[];
  firstBreach: { day: Day; area: CountArea } | null;
  /** Limit minus the highest count from `asOf` on. Not the same question as "how long can they stay?". */
  spareDays: number | null;
  incomplete: boolean;
  /** Breach days from `asOf` on, both areas together. */
  breachDays: number;
  areas: Record<CountArea, AreaResult>;
  presence: Presence;
};

function evaluateArea(area: AreaDays, asOf: Day): AreaResult {
  const all = breaches(area).filter((d) => d >= FIRST_RESULT_DAY);
  let peak: AreaResult["peak"] = null;
  for (const day of area.days.toArray()) {
    if (day < asOf) continue;
    const n = used(area, day);
    if (!peak || n > peak.used) peak = { day, used: n };
  }
  return { breachRanges: toRanges(all), firstBreach: all.find((d) => d >= asOf) ?? null, peak };
}

export function evaluatePerson(input: PersonInput, options: EvaluateOptions): PersonResult {
  const { asOf, config = DEFAULT_CONFIG, margin = DEFAULT_MARGIN, include = "all" } = options;
  const presence = buildPresence(input, { asOf, include, config });
  const areas = { schengen: evaluateArea(presence.schengen, asOf), cyprus: evaluateArea(presence.cyprus, asOf) };

  const codes: CheckCode[] = [];
  const ranges = [...areas.schengen.breachRanges, ...areas.cyprus.breachRanges];
  if (ranges.some((r) => r.from < asOf)) codes.push("past_breach");
  if (presence.hasOpenStay) codes.push("open_stay");
  if (presence.hasEstimate) codes.push("estimate");
  if (input.entryBasis === "unknown") codes.push("entry_unknown");
  if (input.entryBasis === "other_rule") codes.push("other_rule");
  if (input.entryBasis === "short_stay_visa") {
    if (input.visaDays == null) codes.push("visa_unknown");
    else if (input.visaDays < LIMIT) codes.push("visa_short");
  }
  const usedTypes = new Set(input.exemptions.filter((e) => presence.usedExemptions.has(e.id)).map((e) => e.type));
  if (usedTypes.has("family_of_eu_citizen")) codes.push("family");
  if (usedTypes.has("bilateral_agreement")) codes.push("bilateral");
  if (usedTypes.has("other_flag")) codes.push("other_flag");
  if (presence.usesCyprusWhatIf) codes.push("cyprus_what_if");
  if (presence.usesPermitRelease) codes.push("permit_release");
  const checks = codes.map((code) => ({ code, ...CHECKS[code] }));

  const firsts = (["schengen", "cyprus"] as const)
    .flatMap((area) => (areas[area].firstBreach === null ? [] : [{ day: areas[area].firstBreach!, area }]))
    .sort((a, b) => a.day - b.day);
  const firstBreach = firsts[0] ?? null;
  const peaks = [areas.schengen.peak, areas.cyprus.peak].filter((p) => p !== null).map((p) => p.used);
  const spareDays = peaks.length ? LIMIT - Math.max(...peaks) : null;
  const breachDays = ranges.reduce((n, r) => n + Math.max(0, r.to - Math.max(r.from, asOf) + 1), 0);

  const label: Label = firstBreach ? "over" : checks.length ? "check" : spareDays !== null && spareDays <= margin ? "tight" : "clear";
  return {
    label,
    headline: headline(label, firstBreach, checks, spareDays),
    checks,
    firstBreach,
    spareDays,
    incomplete: presence.hasOpenStay,
    breachDays,
    areas,
    presence,
  };
}

function headline(label: Label, first: PersonResult["firstBreach"], checks: Check[], spare: number | null): string {
  if (label === "over") return `Over ${LIMIT} days${first!.area === "cyprus" ? " in Cyprus" : ""} from ${longDate(first!.day)}`;
  if (label === "check") return `Needs checking: ${checks.map((c) => c.short).join("; ")}`;
  if (label === "tight") return spareText(spare!);
  return `Within ${LIMIT} days on the dates entered`;
}

export function spareText(spare: number): string {
  return `${spare} spare ${spare === 1 ? "day" : "days"}`;
}

export type DayRow = { day: Day; used: number; inArea: boolean; breach: boolean; excluded: boolean };

/** One row per date, for day-by-day lists. */
export function dayRows(presence: Presence, area: CountArea, from: Day, to: Day): DayRow[] {
  const left = new Set(area === "schengen" ? presence.excluded : []);
  const rows: DayRow[] = [];
  for (let day = Math.max(from, FIRST_RESULT_DAY); day <= to; day++) {
    const n = used(presence[area], day);
    const inArea = presence[area].days.has(day);
    rows.push({ day, used: n, inArea, breach: inArea && n > LIMIT, excluded: left.has(day) });
  }
  return rows;
}

export type StayProblem = { field: "from" | "to"; message: string };

/** Checks shared by every form and import that accepts a stay. */
export function stayProblem(from: string, to: string | null): StayProblem | null {
  const a = tryParseDay(from);
  if (a === null) return { field: "from", message: "Enter a real entry date." };
  if (to === null) return null;
  const b = tryParseDay(to);
  if (b === null) return { field: "to", message: "Enter a real exit date." };
  if (b < a) return { field: "to", message: "The exit date is before the entry date." };
  return null;
}
