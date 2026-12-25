import { evaluatePerson, parseDay, type Include, type PersonInput, type PersonResult } from "../rules";
import { assignmentStays, jobsOf } from "./jobs";
import type { Plan, PlanJob, PlanPerson, PlanSettings } from "./types";

/** Recorded stays always count as actual. Jobs add the days still planned. */
export function personInput(person: PlanPerson, jobs: PlanJob[]): PersonInput {
  return {
    entryBasis: person.entryBasis,
    visaDays: person.visaDays,
    stays: [
      ...person.stays.map(({ id, country, from, to, estimated }) => ({ id, country, from, to, estimated, status: "actual" as const })),
      ...jobsOf(jobs, person.id).flatMap(({ job, assignment }) => assignmentStays(job, assignment)),
    ],
    exemptions: person.exemptions,
  };
}

/** What each stay is called: the job's name, or the note on a recorded stay. */
export function stayTitles(person: PlanPerson, jobs: PlanJob[]): Record<string, string> {
  return Object.fromEntries([
    ...person.stays.filter((s) => s.note).map((s) => [s.id, s.note]),
    ...jobsOf(jobs, person.id).flatMap(({ job, assignment }) => assignmentStays(job, assignment).map((s) => [s.id, job.name])),
  ]);
}

export function evaluateOne(input: PersonInput, settings: PlanSettings, include: Include = "all"): PersonResult {
  return evaluatePerson(input, { asOf: parseDay(settings.today), include, config: settings.config, margin: settings.margin });
}

export function evaluatePlan(plan: Plan, include: Include = "all"): Map<string, PersonResult> {
  return new Map(plan.people.map((p) => [p.id, evaluateOne(personInput(p, plan.jobs), plan, include)]));
}

/** The plan with one more person on a job, for "what if" answers. Nothing is saved. */
export function withPerson(jobs: PlanJob[], jobId: string, personId: string): PlanJob[] {
  return jobs.map((j) => (j.id === jobId
    ? { ...j, assignments: [...j.assignments, { id: `try-${personId}`, personId, arrive: null, depart: null, done: false }] }
    : j));
}

export type OpenNeed = { roleId: string; role: string; quantity: number; have: number; missing: number };

/** Every role the job asks for, with how many people it has. */
export function needsOf(plan: Pick<Plan, "roles" | "people">, job: PlanJob): OpenNeed[] {
  const role = new Map(plan.people.map((p) => [p.id, p.roleId]));
  return job.needs.map(({ roleId, quantity }) => {
    const have = job.assignments.filter((a) => role.get(a.personId) === roleId).length;
    return { roleId, role: plan.roles.find((r) => r.id === roleId)?.name ?? "", quantity, have, missing: Math.max(0, quantity - have) };
  });
}

export const openNeeds = (plan: Pick<Plan, "roles" | "people">, job: PlanJob) => needsOf(plan, job).filter((n) => n.missing > 0);
