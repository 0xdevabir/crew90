import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { t } from "../db";
import type { StaySource } from "../db/schema";
import { InputError, NotFoundError } from "../errors";
import { newId } from "../id";
import { legsError, ownDatesFit, shiftJob, type Edit, type PlanJob, type PlanLeg } from "../plan";
import type { CountryCode } from "../rules";
import { stayError } from "../stay-check";
import { ownPerson, roleByName } from "./people";
import type { Ctx } from "./workspace";

const MAX_JOBS = 200;
const MAX_CREW = 100;

/** A scenario of this workspace: the one asked for, or the live plan. */
export async function ownScenario({ db, workspaceId }: Ctx, id?: string) {
  const row = await db.query.scenarios.findFirst({ where: and(eq(t.scenarios.workspaceId, workspaceId), id ? eq(t.scenarios.id, id) : eq(t.scenarios.isLive, true)) });
  if (!row) throw new NotFoundError();
  return row;
}

/** Jobs of one scenario by start date. With `personId`, only that person's jobs and only their place on them. */
export async function loadJobs({ db }: Ctx, scenarioId: string, personId?: string): Promise<PlanJob[]> {
  const here = eq(t.jobs.scenarioId, scenarioId);
  const [jobs, legs, needs, assignments] = await Promise.all([
    db.select().from(t.jobs).where(here),
    db.select({ row: t.jobLegs }).from(t.jobLegs).innerJoin(t.jobs, eq(t.jobs.id, t.jobLegs.jobId)).where(here).orderBy(asc(t.jobLegs.position)),
    db.select({ row: t.jobNeeds }).from(t.jobNeeds).innerJoin(t.jobs, eq(t.jobs.id, t.jobNeeds.jobId)).where(here).orderBy(asc(t.jobNeeds.createdAt), asc(t.jobNeeds.id)),
    db.select({ row: t.assignments }).from(t.assignments).innerJoin(t.jobs, eq(t.jobs.id, t.assignments.jobId))
      .where(and(here, personId ? eq(t.assignments.personId, personId) : undefined)).orderBy(asc(t.assignments.createdAt), asc(t.assignments.id)),
  ]);
  const by = new Map(jobs.map((j): [string, PlanJob] => [j.id, { id: j.id, name: j.name, status: j.status, note: j.note, legs: [], needs: [], assignments: [] }]));
  for (const { row } of legs) by.get(row.jobId)!.legs.push({ country: row.country, from: row.from, to: row.to, gapBefore: row.gapBefore });
  for (const { row } of needs) by.get(row.jobId)!.needs.push({ roleId: row.roleId, quantity: row.quantity });
  for (const { row } of assignments) by.get(row.jobId)!.assignments.push({ id: row.id, personId: row.personId, arrive: row.arrive, depart: row.depart, done: row.doneAt !== null });
  return [...by.values()]
    .filter((j) => j.legs.length && (!personId || j.assignments.length))
    .sort((a, b) => (a.legs[0]!.from < b.legs[0]!.from ? -1 : a.legs[0]!.from > b.legs[0]!.from ? 1 : a.name.localeCompare(b.name)));
}

export async function ownJob(ctx: Ctx, id: string) {
  const [found] = await ctx.db.select({ row: t.jobs, isLive: t.scenarios.isLive }).from(t.jobs).innerJoin(t.scenarios, eq(t.scenarios.id, t.jobs.scenarioId))
    .where(and(eq(t.jobs.id, id), eq(t.scenarios.workspaceId, ctx.workspaceId)));
  if (!found) throw new NotFoundError();
  return { ...found.row, isLive: found.isLive };
}

async function ownAssignment(ctx: Ctx, id: string) {
  const row = await ctx.db.query.assignments.findFirst({ where: eq(t.assignments.id, id) });
  if (!row) throw new NotFoundError();
  const job = await ownJob(ctx, row.jobId);
  const plan = (await loadJobs(ctx, job.scenarioId)).find((j) => j.id === job.id)!;
  return { row, job: plan, isLive: job.isLive };
}

export type JobInput = {
  name: string;
  status: PlanJob["status"];
  note: string;
  legs: { country: CountryCode; from: string; to: string; gapBefore: PlanLeg["gapBefore"] }[];
  needs: { role: string; quantity: number }[];
};

async function needRows(ctx: Ctx, jobId: string, needs: JobInput["needs"]) {
  const rows = [];
  const seen = new Set<string>();
  for (const { role, quantity } of needs) {
    const roleId = (await roleByName(ctx, role))!;
    if (seen.has(roleId)) throw new InputError(`${role} is listed twice. Use one line for each role.`, "needs");
    seen.add(roleId);
    rows.push({ id: newId(), jobId, roleId, quantity });
  }
  return rows;
}

function checkLegs(legs: JobInput["legs"]) {
  const problem = legsError(legs);
  if (problem) throw new InputError(problem, "legs");
}

export async function addJob(ctx: Ctx, scenarioId: string | null, input: JobInput): Promise<string> {
  const scenario = await ownScenario(ctx, scenarioId ?? undefined);
  checkLegs(input.legs);
  const [row] = await ctx.db.select({ n: count() }).from(t.jobs).where(eq(t.jobs.scenarioId, scenario.id));
  if (row!.n >= MAX_JOBS) throw new InputError(`A plan holds up to ${MAX_JOBS} jobs. Delete old ones first.`);
  const id = newId();
  const needs = await needRows(ctx, id, input.needs);
  await ctx.db.batch([
    ctx.db.insert(t.jobs).values({ id, scenarioId: scenario.id, name: input.name, status: input.status, note: input.note }),
    ctx.db.insert(t.jobLegs).values(input.legs.map((l, position) => ({ id: newId(), jobId: id, position, ...l }))),
    ...(needs.length ? [ctx.db.insert(t.jobNeeds).values(needs)] : []),
  ]);
  return id;
}

/** Saves a job. Own dates that no longer touch it go back to "whole job"; returns whose were changed. */
export async function updateJob(ctx: Ctx, id: string, input: JobInput): Promise<{ reset: string[] }> {
  await ownJob(ctx, id);
  checkLegs(input.legs);
  const needs = await needRows(ctx, id, input.needs);
  const crew = await ctx.db.select({ id: t.assignments.id, arrive: t.assignments.arrive, depart: t.assignments.depart, doneAt: t.assignments.doneAt, name: t.people.displayName })
    .from(t.assignments).innerJoin(t.people, eq(t.people.id, t.assignments.personId)).where(eq(t.assignments.jobId, id));
  const lost = crew.filter((a) => !a.doneAt && !ownDatesFit(input.legs, a));
  await ctx.db.batch([
    ctx.db.update(t.jobs).set({ name: input.name, status: input.status, note: input.note }).where(eq(t.jobs.id, id)),
    ctx.db.delete(t.jobLegs).where(eq(t.jobLegs.jobId, id)),
    ctx.db.insert(t.jobLegs).values(input.legs.map((l, position) => ({ id: newId(), jobId: id, position, ...l }))),
    ctx.db.delete(t.jobNeeds).where(eq(t.jobNeeds.jobId, id)),
    ...(needs.length ? [ctx.db.insert(t.jobNeeds).values(needs)] : []),
    ...(lost.length ? [ctx.db.update(t.assignments).set({ arrive: null, depart: null }).where(inArray(t.assignments.id, lost.map((a) => a.id)))] : []),
  ]);
  return { reset: lost.map((a) => a.name) };
}

export async function deleteJob(ctx: Ctx, id: string) {
  const job = await ownJob(ctx, id);
  await ctx.db.delete(t.jobs).where(eq(t.jobs.id, id));
  return job;
}

/** Moves a whole job, and everyone's own dates with it, by some days. */
export async function moveJob(ctx: Ctx, id: string, days: number): Promise<void> {
  const row = await ownJob(ctx, id);
  const job = (await loadJobs(ctx, row.scenarioId)).find((j) => j.id === id)!;
  if (job.assignments.some((a) => a.done)) throw new InputError("Actual dates are already recorded for this job, so it cannot be moved.");
  const moved = shiftJob(job, days);
  checkLegs(moved.legs);
  const [first, ...rest] = [
    ctx.db.delete(t.jobLegs).where(eq(t.jobLegs.jobId, id)),
    ctx.db.insert(t.jobLegs).values(moved.legs.map((l, position) => ({ id: newId(), jobId: id, position, ...l }))),
    ...moved.assignments.filter((a) => a.arrive || a.depart)
      .map((a) => ctx.db.update(t.assignments).set({ arrive: a.arrive, depart: a.depart }).where(eq(t.assignments.id, a.id))),
  ];
  await ctx.db.batch([first!, ...rest]);
}

/** Adding someone who goes over is saved. The board marks it at once. */
export async function assign(ctx: Ctx, jobId: string, personId: string): Promise<string> {
  await ownJob(ctx, jobId);
  const person = await ownPerson(ctx, personId);
  if (person.archivedAt) throw new InputError("This person is archived. Bring them back to the crew first.");
  const [row] = await ctx.db.select({ n: count() }).from(t.assignments).where(eq(t.assignments.jobId, jobId));
  if (row!.n >= MAX_CREW) throw new InputError(`A job holds up to ${MAX_CREW} people.`);
  const id = newId();
  const done = await ctx.db.insert(t.assignments).values({ id, jobId, personId }).onConflictDoNothing().returning();
  if (!done.length) throw new InputError(`${person.displayName} is already on this job.`);
  return id;
}

export async function unassign(ctx: Ctx, id: string): Promise<void> {
  const { row } = await ownAssignment(ctx, id);
  if (row.doneAt) throw new InputError("Actual dates are recorded. Use “Go back to the planned dates” first.");
  await ctx.db.delete(t.assignments).where(eq(t.assignments.id, id));
}

/** Someone else takes this place on the job, with the same dates. */
export async function swap(ctx: Ctx, id: string, personId: string): Promise<void> {
  const { row, job } = await ownAssignment(ctx, id);
  const person = await ownPerson(ctx, personId);
  if (row.doneAt) throw new InputError("Actual dates are recorded, so this place cannot change hands.");
  if (person.archivedAt) throw new InputError("This person is archived. Bring them back to the crew first.");
  if (job.assignments.some((a) => a.personId === personId)) throw new InputError(`${person.displayName} is already on this job.`);
  await ctx.db.update(t.assignments).set({ personId }).where(eq(t.assignments.id, id));
}

/** One change made on the board or from a suggested fix. */
export function applyToPlan(ctx: Ctx, edit: Edit): Promise<void> {
  if (edit.kind === "move") return moveJob(ctx, edit.jobId, edit.days);
  return edit.kind === "swap" ? swap(ctx, edit.assignmentId, edit.personId) : setOwnDates(ctx, edit.assignmentId, edit.arrive, edit.depart);
}

export async function setOwnDates(ctx: Ctx, id: string, arrive: string | null, depart: string | null): Promise<void> {
  const { job } = await ownAssignment(ctx, id);
  if (arrive && depart && depart < arrive) throw new InputError("The departure is before the arrival.", "depart");
  if (!ownDatesFit(job.legs, { arrive, depart })) throw new InputError("These dates leave no day of this job. Remove the person instead.", arrive ? "arrive" : "depart");
  await ctx.db.update(t.assignments).set({ arrive, depart }).where(eq(t.assignments.id, id));
}

export type ActualStay = { country: CountryCode; from: string; to: string };

/** This person's place on the same job in every plan of the workspace, copies included. */
export async function samePlace({ db, workspaceId }: Ctx, jobId: string, personId: string): Promise<string[]> {
  const root = sql`(select coalesce(${t.jobs.originId}, ${t.jobs.id}) from ${t.jobs} where ${t.jobs.id} = ${jobId})`;
  const rows = await db.select({ id: t.assignments.id }).from(t.assignments)
    .innerJoin(t.jobs, eq(t.jobs.id, t.assignments.jobId)).innerJoin(t.scenarios, eq(t.scenarios.id, t.jobs.scenarioId))
    .where(and(eq(t.scenarios.workspaceId, workspaceId), eq(t.assignments.personId, personId), sql`coalesce(${t.jobs.originId}, ${t.jobs.id}) = ${root}`));
  return rows.map((r) => r.id);
}

/**
 * Replaces the planned days with what really happened. The stays belong to the person and count in
 * every plan, so copies stop counting the planned days too. Only done in the live plan. No stays means
 * the person did not travel.
 */
export async function recordActual(ctx: Ctx, today: string, id: string, stays: ActualStay[], source: StaySource): Promise<void> {
  const { row, job, isLive } = await ownAssignment(ctx, id);
  if (!isLive) throw new InputError("Record actual dates in the live plan, not in a copy.");
  if (row.doneAt) throw new InputError("Actual dates are already recorded.");
  for (const [i, s] of stays.entries()) {
    const problem = stayError(s.from, s.to, today);
    if (problem) throw new InputError(stays.length > 1 ? `Stay ${i + 1}: ${problem.message}` : problem.message, "stays");
    if (s.to > today) throw new InputError("These dates are not over yet. Record them once the person has left.", "stays");
  }
  const same = await samePlace(ctx, row.jobId, row.personId);
  await ctx.db.batch([
    ctx.db.update(t.assignments).set({ doneAt: new Date().toISOString() }).where(inArray(t.assignments.id, same)),
    ...(stays.length ? [ctx.db.insert(t.stays).values(stays.map((s) => ({
      id: newId(), personId: row.personId, ...s, source, estimated: source === "estimate", note: job.name.slice(0, 200), fromAssignmentId: id,
    })))] : []),
  ]);
}

/** Undoes `recordActual`: removes the stays it made and counts the planned dates again. */
export async function reopen(ctx: Ctx, id: string): Promise<void> {
  const { row, isLive } = await ownAssignment(ctx, id);
  if (!isLive) throw new InputError("Change actual dates in the live plan, not in a copy.");
  if (!row.doneAt) return;
  const same = await samePlace(ctx, row.jobId, row.personId);
  await ctx.db.batch([
    ctx.db.delete(t.stays).where(inArray(t.stays.fromAssignmentId, same)),
    ctx.db.update(t.assignments).set({ doneAt: null }).where(inArray(t.assignments.id, same)),
  ]);
}
