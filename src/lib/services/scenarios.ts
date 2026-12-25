import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { t } from "../db";
import { InputError } from "../errors";
import { newId } from "../id";
import type { Plan, PlanSettings } from "../plan";
import { longDate, parseDay } from "../rules";
import { ownScenario } from "./jobs";
import { loadPlan } from "./plan";
import type { Ctx } from "./workspace";

const MAX_COPIES = 8;
export const LIVE_NAME = "Live plan";

/** Every plan of the workspace, the live one first. */
export async function loadPlans(ctx: Ctx, settings: PlanSettings): Promise<Plan[]> {
  const rows = await ctx.db.select({ id: t.scenarios.id }).from(t.scenarios).where(eq(t.scenarios.workspaceId, ctx.workspaceId))
    .orderBy(desc(t.scenarios.isLive), asc(t.scenarios.createdAt), asc(t.scenarios.id));
  return Promise.all(rows.map((r) => loadPlan(ctx, settings, r.id)));
}

function chunks<T>(rows: T[], size = 1000): T[][] {
  return Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size));
}

/** Copies jobs, legs, needs and crew. Past stays belong to the people, so every plan shares them. */
export async function copyScenario(ctx: Ctx, fromId: string, name: string): Promise<string> {
  const from = await ownScenario(ctx, fromId);
  const { db } = ctx;
  const [row] = await db.select({ n: count() }).from(t.scenarios).where(eq(t.scenarios.workspaceId, ctx.workspaceId));
  if (row!.n > MAX_COPIES) throw new InputError(`You can keep ${MAX_COPIES} copies. Delete one first.`);
  const ofJobs = inArray(t.jobs.scenarioId, [from.id]);
  const [jobs, legs, needs, assignments] = await Promise.all([
    db.select().from(t.jobs).where(ofJobs),
    db.select({ row: t.jobLegs }).from(t.jobLegs).innerJoin(t.jobs, eq(t.jobs.id, t.jobLegs.jobId)).where(ofJobs),
    db.select({ row: t.jobNeeds }).from(t.jobNeeds).innerJoin(t.jobs, eq(t.jobs.id, t.jobNeeds.jobId)).where(ofJobs),
    db.select({ row: t.assignments }).from(t.assignments).innerJoin(t.jobs, eq(t.jobs.id, t.assignments.jobId)).where(ofJobs),
  ]);
  const id = newId();
  const jobIds = new Map(jobs.map((j) => [j.id, newId()]));
  const moved = <R extends { id: string; jobId: string }>(rows: { row: R }[]) => rows.filter(({ row }) => jobIds.has(row.jobId)).map(({ row }) => ({ ...row, id: newId(), jobId: jobIds.get(row.jobId)! }));
  await db.batch([
    db.insert(t.scenarios).values({ id, workspaceId: ctx.workspaceId, name, copiedFromId: from.id }),
    ...chunks(jobs).map((some) => db.insert(t.jobs).values(some.map((j) => ({ ...j, id: jobIds.get(j.id)!, scenarioId: id, originId: j.originId ?? j.id })))),
    ...chunks(moved(legs)).map((some) => db.insert(t.jobLegs).values(some)),
    ...chunks(moved(needs)).map((some) => db.insert(t.jobNeeds).values(some)),
    ...chunks(moved(assignments)).map((some) => db.insert(t.assignments).values(some)),
  ]);
  return id;
}

async function ownCopy(ctx: Ctx, id: string) {
  const row = await ownScenario(ctx, id);
  if (row.isLive) throw new InputError("This is the live plan.");
  return row;
}

export async function deleteCopy(ctx: Ctx, id: string): Promise<void> {
  await ownCopy(ctx, id);
  await ctx.db.delete(t.scenarios).where(eq(t.scenarios.id, id));
}

/** Swaps the live plan for a copy. The old live plan stays, as a copy named after today. */
export async function makeLive(ctx: Ctx, today: string, id: string): Promise<void> {
  await ownCopy(ctx, id);
  const { db, workspaceId } = ctx;
  const old = await ownScenario(ctx);
  // Recorded stays point at the place on the job they came from. Move that pointer to the new live plan, so
  // "Go back to the planned dates" keeps working after the old plan is deleted.
  const root = (j: { id: string; originId: string | null }) => j.originId ?? j.id;
  const places = (scenarioId: string) => db.select({ id: t.assignments.id, personId: t.assignments.personId, job: { id: t.jobs.id, originId: t.jobs.originId } })
    .from(t.assignments).innerJoin(t.jobs, eq(t.jobs.id, t.assignments.jobId)).where(eq(t.jobs.scenarioId, scenarioId));
  const [before, after] = await Promise.all([places(old.id), places(id)]);
  const next = new Map(after.map((a) => [`${root(a.job)} ${a.personId}`, a.id]));
  const linked = new Set((await db.selectDistinct({ id: t.stays.fromAssignmentId }).from(t.stays).innerJoin(t.people, eq(t.people.id, t.stays.personId))
    .where(eq(t.people.workspaceId, workspaceId))).map((r) => r.id));
  const pointers = before.flatMap((a) => {
    const to = next.get(`${root(a.job)} ${a.personId}`);
    return to && linked.has(a.id) ? [db.update(t.stays).set({ fromAssignmentId: to }).where(eq(t.stays.fromAssignmentId, a.id))] : [];
  });
  await db.batch([
    db.update(t.scenarios).set({ isLive: false, name: `${LIVE_NAME} until ${longDate(parseDay(today))}` }).where(eq(t.scenarios.id, old.id)),
    db.update(t.scenarios).set({ isLive: true, name: LIVE_NAME }).where(and(eq(t.scenarios.id, id), eq(t.scenarios.workspaceId, workspaceId))),
    ...pointers,
  ]);
}
