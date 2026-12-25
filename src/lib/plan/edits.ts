import { shiftJob } from "./jobs";
import type { Plan, PlanAssignment, PlanJob } from "./types";

/** The changes the board can make. Each one has an opposite, so each one can be undone. */
export type Edit =
  | { kind: "move"; jobId: string; days: number }
  | { kind: "swap"; assignmentId: string; personId: string }
  | { kind: "dates"; assignmentId: string; arrive: string | null; depart: string | null };

export function findAssignment(jobs: PlanJob[], id: string): { job: PlanJob; assignment: PlanAssignment } | undefined {
  for (const job of jobs) {
    const assignment = job.assignments.find((a) => a.id === id);
    if (assignment) return { job, assignment };
  }
  return undefined;
}

export function applyEdit<P extends Pick<Plan, "jobs">>(plan: P, edit: Edit): P {
  if (edit.kind === "move") return { ...plan, jobs: plan.jobs.map((j) => (j.id === edit.jobId ? shiftJob(j, edit.days) : j)) };
  const next = (a: PlanAssignment): PlanAssignment =>
    a.id !== edit.assignmentId ? a : edit.kind === "swap" ? { ...a, personId: edit.personId } : { ...a, arrive: edit.arrive, depart: edit.depart };
  return { ...plan, jobs: plan.jobs.map((j) => ({ ...j, assignments: j.assignments.map(next) })) };
}

export function oppositeOf(plan: Pick<Plan, "jobs">, edit: Edit): Edit | null {
  if (edit.kind === "move") return { ...edit, days: -edit.days };
  const a = findAssignment(plan.jobs, edit.assignmentId)?.assignment;
  if (!a) return null;
  return edit.kind === "swap" ? { ...edit, personId: a.personId } : { ...edit, arrive: a.arrive, depart: a.depart };
}
