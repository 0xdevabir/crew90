import {
  blockOf, breaches, doubleBookings, earliestShift, formatDay, LIMIT, parseDay, planner, type BlockDay, type Day, type PersonResult, type Planner, type Presence,
} from "../rules";
import { applyEdit, type Edit } from "./edits";
import { evaluateOne, personInput } from "./evaluate";
import { assignmentStays, jobsOf, jobStart, segmentsOf } from "./jobs";
import type { Plan, PlanAssignment, PlanJob, PlanPerson } from "./types";

export type Replacement = { person: PlanPerson; result: PersonResult; edit: Edit };
export type LastExit = { day: Day; edit: Edit };
export type CrewMove = { start: Day; days: number; edit: Edit };
export type Fixes = {
  /** Same role, free on those dates, and no new breach on any date. Most spare days first. */
  replacements: Replacement[];
  /** The last day this person can leave the job without going over. Null when even the first day is too much. */
  lastExit: LastExit | null;
  /** The first start, not before the current one, that this person could do alone. */
  personStart: Day | null;
  /** The same for everyone on the job. Null when nobody finds a date. */
  crewMove: CrewMove | null;
};

const without = (jobs: PlanJob[], assignmentId: string) => jobs.map((j) => ({ ...j, assignments: j.assignments.filter((a) => a.id !== assignmentId) }));

/** Every breach date, marked with its area: "s" for Schengen, "c" for Cyprus. */
export const breachKeys = ({ schengen, cyprus }: Presence) => [...breaches(schengen).map((d) => `s${d}`), ...breaches(cyprus).map((d) => `c${d}`)];

/** Breach dates in `after` that are not in `before`. */
export function newBreaches(before: PersonResult, after: PersonResult): string[] {
  const old = new Set(breachKeys(before.presence));
  return breachKeys(after.presence).filter((d) => !old.has(d));
}

const evaluateIn = (plan: Plan, jobs: PlanJob[], person: PlanPerson) => evaluateOne(personInput(person, jobs), plan);

/** On another job, or on a recorded stay, during this one. A shared travel day is fine. */
function isBusy(plan: Plan, person: PlanPerson, job: PlanJob, assignment: PlanAssignment): boolean {
  const mine = assignmentStays(job, assignment).map((s) => ({ id: `new ${s.id}`, from: parseDay(s.from), to: parseDay(s.to!) }));
  const others = [
    ...person.stays.map((s) => ({ id: s.id, from: parseDay(s.from), to: s.to === null ? Math.max(parseDay(s.from), parseDay(plan.today)) : parseDay(s.to) })),
    ...jobsOf(plan.jobs, person.id).filter((x) => x.job.id !== job.id)
      .flatMap((x) => assignmentStays(x.job, x.assignment).map((s) => ({ id: s.id, from: parseDay(s.from), to: parseDay(s.to!) }))),
  ];
  return doubleBookings([...mine, ...others]).some((d) => d.a.startsWith("new ") !== d.b.startsWith("new "));
}

function replacements(plan: Plan, job: PlanJob, assignment: PlanAssignment): Replacement[] {
  const roleId = plan.people.find((p) => p.id === assignment.personId)?.roleId ?? null;
  const on = new Set(job.assignments.map((a) => a.personId));
  return plan.people.filter((p) => p.roleId === roleId && !on.has(p.id) && !isBusy(plan, p, job, assignment)).flatMap((person) => {
    const edit: Edit = { kind: "swap", assignmentId: assignment.id, personId: person.id };
    const result = evaluateIn(plan, applyEdit(plan, edit).jobs, person);
    return result.label === "over" || newBreaches(evaluateIn(plan, plan.jobs, person), result).length ? [] : [{ person, result, edit }];
  }).sort((a, b) => (b.result.spareDays ?? LIMIT) - (a.result.spareDays ?? LIMIT) || a.person.name.localeCompare(b.person.name));
}

/** Everyone still planned on the job, as if they were not on it yet, with their days counted from the job's start. */
function crewOf(plan: Plan, job: PlanJob): { person: PlanPerson; assignment: PlanAssignment; planner: Planner; block: BlockDay[] }[] {
  const start = parseDay(jobStart(job));
  return job.assignments.filter((a) => !a.done).flatMap((assignment) => {
    const person = plan.people.find((p) => p.id === assignment.personId);
    if (!person) return [];
    const input = personInput(person, without(plan.jobs, assignment.id));
    return [{
      person, assignment, block: blockOf(segmentsOf(job.legs, assignment), start),
      planner: planner(input, { asOf: parseDay(plan.today), include: "all", config: plan.config }),
    }];
  });
}

const firstStart = (plan: Plan, job: PlanJob) => Math.max(parseDay(jobStart(job)), parseDay(plan.today));

/** The first later start that everyone on the job can do. Nobody is moved onto a day they already spend elsewhere. */
export function crewMove(plan: Plan, job: PlanJob): CrewMove | null {
  if (job.assignments.some((a) => a.done)) return null;
  const crew = crewOf(plan, job);
  const start = earliestShift(crew, firstStart(plan, job), { avoidAllStays: true });
  const days = start === null ? 0 : start - parseDay(jobStart(job));
  if (start === null || !days) return null;
  const edit: Edit = { kind: "move", jobId: job.id, days };
  const moved = applyEdit(plan, edit).jobs;
  const clean = crew.every(({ person, assignment }) => !newBreaches(evaluateIn(plan, without(plan.jobs, assignment.id), person), evaluateIn(plan, moved, person)).length);
  return clean ? { start, days, edit } : null;
}

function lastExit(plan: Plan, job: PlanJob, assignment: PlanAssignment, me: ReturnType<typeof crewOf>[number]): LastExit | null {
  const start = parseDay(jobStart(job));
  const n = me.planner.leadingDays(me.block, start);
  if (n === 0 || n === me.block.length) return null;
  const day = start + me.block[n - 1]!.offset;
  const edit: Edit = { kind: "dates", assignmentId: assignment.id, arrive: assignment.arrive, depart: formatDay(day) };
  const after = evaluateIn(plan, applyEdit(plan, edit).jobs, me.person);
  return newBreaches(evaluateIn(plan, without(plan.jobs, assignment.id), me.person), after).length ? null : { day, edit };
}

/** What can be done about one person on one job. Every suggestion has been run through the engine again. */
export function fixesFor(plan: Plan, job: PlanJob, assignment: PlanAssignment): Fixes {
  const me = crewOf(plan, job).find((c) => c.assignment.id === assignment.id);
  if (!me) return { replacements: [], lastExit: null, personStart: null, crewMove: null };
  return {
    replacements: replacements(plan, job, assignment),
    lastExit: lastExit(plan, job, assignment, me),
    personStart: earliestShift([me], firstStart(plan, job), { avoidAllStays: true }),
    crewMove: crewMove(plan, job),
  };
}

/** Whether taking this person off the job leaves fewer days over the limit, so whether the fixes are worth showing. */
export function jobAddsBreach(plan: Plan, job: PlanJob, assignment: PlanAssignment): boolean {
  const person = plan.people.find((p) => p.id === assignment.personId);
  if (!person || assignment.done) return false;
  return newBreaches(evaluateIn(plan, without(plan.jobs, assignment.id), person), evaluateIn(plan, plan.jobs, person)).length > 0;
}
