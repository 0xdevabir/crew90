import {
  addDays, buildPresence, doubleBookings, EARLIEST_DATE, formatDay, parseDay, tryParseDay, type CountryCode, type RuleConfig, type Stay,
} from "../rules";
import type { PlanAssignment, PlanJob, PlanLeg } from "./types";

export type Segment = { country: CountryCode; from: string; to: string };
type OwnDates = Pick<PlanAssignment, "arrive" | "depart">;

export const jobStart = (job: Pick<PlanJob, "legs">) => job.legs[0]!.from;
export const jobEnd = (job: Pick<PlanJob, "legs">) => job.legs[job.legs.length - 1]!.to;

/** Empty days between a leg and the one before it. */
export function gapDays(before: Pick<PlanLeg, "to">, leg: Pick<PlanLeg, "from">): number {
  return Math.max(0, parseDay(leg.from) - parseDay(before.to) - 1);
}

/**
 * Where someone is during a job. In a gap marked "stays" they are still in the country before, up to
 * and including the travel day to the next leg.
 */
export function wholeJob(legs: PlanLeg[]): Segment[] {
  return legs.map(({ country, from, to }, i) => {
    const next = legs[i + 1];
    return { country, from, to: next && next.gapBefore === "stays" && gapDays({ to }, next) ? next.from : to };
  });
}

function clip(legs: PlanLeg[], { arrive, depart }: OwnDates): Segment[] {
  const cut = wholeJob(legs)
    .map((s) => ({ ...s, from: arrive && arrive > s.from ? arrive : s.from, to: depart && depart < s.to ? depart : s.to }))
    .filter((s) => s.from <= s.to);
  if (cut.length) {
    if (arrive) cut[0]!.from = arrive;
    if (depart) cut[cut.length - 1]!.to = depart;
  }
  return cut;
}

/** Own dates must leave the person with at least one day of the job. */
export const ownDatesFit = (legs: PlanLeg[], own: OwnDates) => clip(legs, own).length > 0;

/** One person's part of a job. Arriving before the first leg, or leaving after the last, makes that leg longer. */
export function segmentsOf(legs: PlanLeg[], own: OwnDates): Segment[] {
  const mine = clip(legs, own);
  // Should not happen, because own dates are checked when saved. Counting the whole job is the careful answer.
  return mine.length ? mine : wholeJob(legs);
}

/** The engine's view of an assignment. Nothing once actual dates are recorded. */
export function assignmentStays(job: PlanJob, assignment: PlanAssignment): Stay[] {
  if (assignment.done) return [];
  return segmentsOf(job.legs, assignment).map((s, i) => ({ id: `${assignment.id}:${i}`, ...s, status: job.status }));
}

export function jobsOf(jobs: PlanJob[], personId: string): { job: PlanJob; assignment: PlanAssignment }[] {
  return jobs.flatMap((job) => job.assignments.filter((a) => a.personId === personId).map((assignment) => ({ job, assignment })));
}

export type Clash = { a: PlanJob; b: PlanJob; from: string; to: string };

/** Two different jobs on one date for one person. Never changes the count. */
export function clashesOf(jobs: PlanJob[], personId: string): Clash[] {
  const owner = new Map<string, PlanJob>();
  const bookings = jobsOf(jobs, personId).flatMap(({ job, assignment }) =>
    assignmentStays(job, assignment).map((s) => {
      owner.set(s.id, job);
      return { id: s.id, from: parseDay(s.from), to: parseDay(s.to!) };
    }));
  const seen = new Set<string>();
  const out: Clash[] = [];
  for (const d of doubleBookings(bookings)) {
    const [a, b] = [owner.get(d.a)!, owner.get(d.b)!];
    const key = [a.id, b.id].sort().join();
    if (a.id === b.id || seen.has(key)) continue;
    seen.add(key);
    out.push({ a, b, from: formatDay(d.from), to: formatDay(d.to) });
  }
  return out;
}

const shifted = (date: string | null, days: number) => date && addDays(date, days);

/** The same job, some days earlier or later, with everyone's own dates moved along. */
export function shiftJob<J extends Pick<PlanJob, "legs" | "assignments">>(job: J, days: number): J {
  return {
    ...job,
    legs: job.legs.map((l) => ({ ...l, from: addDays(l.from, days), to: addDays(l.to, days) })),
    assignments: job.assignments.map((a) => (a.done ? a : { ...a, arrive: shifted(a.arrive, days), depart: shifted(a.depart, days) })),
  };
}

/** Counted days for someone who does the whole job and has no exemption. */
export function jobDays(legs: PlanLeg[], config: RuleConfig): { schengen: number; cyprus: number; total: number } {
  const stays = wholeJob(legs).map((s, i) => ({ id: String(i), ...s, status: "planned" as const }));
  const { schengen, cyprus } = buildPresence({ entryBasis: "visa_free", stays, exemptions: [] }, { asOf: parseDay(legs[0]!.from), config });
  return { schengen: schengen.days.size, cyprus: cyprus.days.size, total: parseDay(jobEnd({ legs })) - parseDay(jobStart({ legs })) + 1 };
}

const MAX_LEGS = 40;
const MAX_LENGTH = 1100;

/** What is wrong with a job's legs, in words that name the leg. */
export function legsError(legs: { country: string; from: string; to: string }[]): string | null {
  if (!legs.length) return "Add at least one leg.";
  if (legs.length > MAX_LEGS) return `Use at most ${MAX_LEGS} legs.`;
  for (const [i, leg] of legs.entries()) {
    const name = legs.length === 1 ? "The leg" : `Leg ${i + 1}`;
    if (!leg.country) return `${name} needs a country.`;
    const [from, to] = [tryParseDay(leg.from), tryParseDay(leg.to)];
    if (from === null || to === null) return `${name} needs a real first and last day.`;
    if (from < parseDay(EARLIEST_DATE)) return `${name} starts before the earliest date Crew90 counts.`;
    if (to < from) return `${name} ends before it starts.`;
    if (i && from < parseDay(legs[i - 1]!.to)) return `Leg ${i + 1} starts before leg ${i} ends. Only the travel day can be shared.`;
  }
  if (parseDay(legs[legs.length - 1]!.to) - parseDay(legs[0]!.from) > MAX_LENGTH) return "The job is over three years long. Check the years.";
  return null;
}

/** People whose part of the job is over but whose real dates have not been recorded. */
export function waitingForActuals(job: PlanJob, today: string): PlanAssignment[] {
  return job.assignments.filter((a) => !a.done && segmentsOf(job.legs, a).every((s) => s.to < today));
}
