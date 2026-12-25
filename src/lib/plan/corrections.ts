import type { CountryCode } from "../rules";
import { jobsOf, segmentsOf } from "./jobs";
import type { Plan, PlanAssignment, PlanJob, PlanPerson, PlanStay } from "./types";

type StayDates = { country: CountryCode; from: string; to: string | null };
type OwnDates = { arrive: string | null; depart: string | null };

/** What a traveller sent, together with the thing it is about. */
export type Correction =
  | { kind: "add"; dates: StayDates }
  | { kind: "confirm" | "remove"; stay: PlanStay }
  | { kind: "change"; stay: PlanStay; dates: StayDates }
  | { kind: "confirm" | "remove"; job: PlanJob; assignment: PlanAssignment }
  | { kind: "change"; job: PlanJob; assignment: PlanAssignment; own: OwnDates };

/** The dates as the traveller saw them, so a later edit by the planner is noticed. */
export const stayKey = (s: StayDates) => `${s.country} ${s.from} ${s.to ?? "open"}`;
export const placeKey = (job: Pick<PlanJob, "legs">, own: OwnDates) => segmentsOf(job.legs, own).map(stayKey).join(", ");

/** One person's part of the plan as it would be after accepting. Nothing is saved. */
export function withCorrection(plan: Pick<Plan, "jobs">, person: PlanPerson, c: Correction): { person: PlanPerson; jobs: PlanJob[] } {
  if (c.kind === "add") return { person: { ...person, stays: [...person.stays, { id: "suggested", ...c.dates, estimated: false, note: "" }] }, jobs: plan.jobs };
  if ("stay" in c) {
    const stays = c.kind === "remove"
      ? person.stays.filter((s) => s.id !== c.stay.id)
      : person.stays.map((s) => (s.id === c.stay.id ? { ...s, ...(c.kind === "change" ? c.dates : {}), estimated: false } : s));
    return { person: { ...person, stays }, jobs: plan.jobs };
  }
  const place = (a: PlanAssignment): PlanAssignment[] =>
    a.id !== c.assignment.id ? [a] : c.kind === "remove" ? [] : [c.kind === "change" ? { ...a, ...c.own } : a];
  return { person, jobs: plan.jobs.map((j) => ({ ...j, assignments: j.assignments.flatMap(place) })) };
}

/** Jobs whose dates are still planned. Recorded ones show as stays. */
export const plannedJobs = (jobs: PlanJob[], personId: string) => jobsOf(jobs, personId).filter((j) => !j.assignment.done);
