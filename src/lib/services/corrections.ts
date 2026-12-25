import { and, asc, count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { t } from "../db";
import { InputError, NotFoundError } from "../errors";
import { newId } from "../id";
import {
  evaluateOne, findAssignment, ownDatesFit, personInput, placeKey, plannedJobs, segmentsOf, stayKey, withCorrection,
  type Correction, type Plan, type PlanJob, type PlanPerson, type PlanSettings, type PlanStay,
} from "../plan";
import { addDays } from "../rules";
import { country, isoDate } from "../schemas";
import { stayError } from "../stay-check";
import { recordActual, samePlace, setOwnDates, unassign } from "./jobs";
import { active, ownPerson } from "./people";
import { loadPerson, loadPlan } from "./plan";
import { addStay, deleteStay, updateStay } from "./stays";
import type { Ctx } from "./workspace";

const MAX_OPEN = 60;
/** Older trips no longer affect a count, so there is nothing to ask the traveller about them. */
const SHOW_DAYS = 365;

const stayDates = z.object({ country, from: isoDate(), to: isoDate().nullable() });
const ownDates = z.object({ arrive: isoDate().nullable(), depart: isoDate().nullable() });
const proposed = z.object({ seen: z.string().default(""), dates: stayDates.optional(), own: ownDates.optional() });
type Proposed = z.infer<typeof proposed>;

export type SuggestInput =
  | { kind: "add"; dates: z.infer<typeof stayDates> }
  | { kind: "confirm" | "remove"; stayId: string }
  | { kind: "change"; stayId: string; dates: z.infer<typeof stayDates> }
  | { kind: "confirm" | "remove"; assignmentId: string }
  | { kind: "change"; assignmentId: string; own: z.infer<typeof ownDates> };

type Row = typeof t.corrections.$inferSelect;
export type SentStatus = "open" | "accepted" | "declined";
/** What the traveller last said about one stay or job, as long as the dates are still the ones they saw. */
export type Sent = { id: string; kind: Row["kind"]; status: SentStatus; text: Proposed };

/** Everything the traveller's page shows. No notes, no other names, no counts of others. */
export async function travellerView(ctx: Ctx, today: string, personId: string) {
  const [{ person, jobs }, rows] = await Promise.all([
    loadPerson(ctx, personId),
    ctx.db.select().from(t.corrections).where(eq(t.corrections.personId, personId)).orderBy(desc(t.corrections.createdAt), desc(t.corrections.id)),
  ]);
  const sources = new Map((await ctx.db.select({ id: t.stays.id, source: t.stays.source }).from(t.stays).where(eq(t.stays.personId, personId))).map((s) => [s.id, s.source]));
  const sent = (match: (r: Row) => boolean, seen: string): Sent | null => {
    const row = rows.find(match);
    if (!row) return null;
    const text = proposed.parse(JSON.parse(row.proposed));
    return text.seen === seen ? { id: row.id, kind: row.kind, status: row.status, text } : null;
  };
  const since = addDays(today, -SHOW_DAYS);
  return {
    name: person.name,
    stays: person.stays.filter((s) => (s.to ?? today) >= since).reverse().map(({ id, country, from, to }) => ({
      id, country, from, to, confirmed: sources.get(id) === "traveller_confirmed", sent: sent((r) => r.stayId === id, stayKey({ country, from, to })),
    })),
    jobs: plannedJobs(jobs, personId).map(({ job, assignment }) => ({
      id: assignment.id, name: job.name, confirmed: job.status === "confirmed", arrive: assignment.arrive, depart: assignment.depart,
      parts: segmentsOf(job.legs, assignment), sent: sent((r) => r.assignmentId === assignment.id, placeKey(job, assignment)),
    })),
    added: rows.filter((r) => r.kind === "add").slice(0, 10).map((r) => ({ id: r.id, status: r.status, dates: proposed.parse(JSON.parse(r.proposed)).dates! })),
  };
}

/** Keeps what a traveller says for the planner to decide on. The plan does not change here. */
export async function suggest(ctx: Ctx, today: string, personId: string, input: SuggestInput): Promise<void> {
  const { person, jobs } = await loadPerson(ctx, personId);
  const row: { stayId?: string; assignmentId?: string; proposed: Proposed } = { proposed: { seen: "" } };
  if ("dates" in input) {
    const problem = stayError(input.dates.from, input.dates.to, today);
    if (problem) throw new InputError(problem.message, problem.field);
    row.proposed.dates = input.dates;
  }
  if ("stayId" in input) {
    const stay = person.stays.find((s) => s.id === input.stayId);
    if (!stay) throw new NotFoundError();
    if ("dates" in input && stayKey(input.dates) === stayKey(stay)) throw new InputError("These are the dates already recorded. Change something, or say they are right.");
    row.stayId = stay.id;
    row.proposed.seen = stayKey(stay);
  } else if ("assignmentId" in input) {
    const found = findAssignment(jobs, input.assignmentId);
    if (!found || found.assignment.done) throw new NotFoundError();
    if ("own" in input) {
      const { arrive, depart } = input.own;
      if (arrive && depart && depart < arrive) throw new InputError("The last day is before the first day.", "depart");
      if (!ownDatesFit(found.job.legs, input.own)) throw new InputError("These dates leave no day of this job. Say you are not on it instead.", "arrive");
      if (placeKey(found.job, input.own) === placeKey(found.job, found.assignment)) throw new InputError("These are the dates already planned. Change something, or say they are right.");
      row.proposed.own = input.own;
    }
    row.assignmentId = found.assignment.id;
    row.proposed.seen = placeKey(found.job, found.assignment);
  }
  const mine = and(eq(t.corrections.personId, personId), eq(t.corrections.status, "open"));
  const [open] = await ctx.db.select({ n: count() }).from(t.corrections).where(mine);
  if (open!.n >= MAX_OPEN) throw new InputError("The planner has many suggestions from you to look at already. Try again once they have decided.");
  const same = row.stayId ? eq(t.corrections.stayId, row.stayId) : row.assignmentId ? eq(t.corrections.assignmentId, row.assignmentId) : null;
  const insert = ctx.db.insert(t.corrections).values({
    id: newId(), personId, kind: input.kind, stayId: row.stayId, assignmentId: row.assignmentId, proposed: JSON.stringify(row.proposed),
  });
  // The newest one counts. An earlier one about the same dates goes.
  if (same) await ctx.db.batch([ctx.db.delete(t.corrections).where(and(mine, same)), insert]);
  else await insert;
}

/** The traveller takes back something the planner has not decided on yet. */
export async function withdraw(ctx: Ctx, personId: string, id: string): Promise<void> {
  await ctx.db.delete(t.corrections).where(and(eq(t.corrections.id, id), eq(t.corrections.personId, personId), eq(t.corrections.status, "open")));
}

const openRows = ({ db, workspaceId }: Ctx) =>
  db.select({ row: t.corrections }).from(t.corrections).innerJoin(t.people, eq(t.people.id, t.corrections.personId)).where(and(eq(t.corrections.status, "open"), active(workspaceId)));

export async function countOpen({ db, workspaceId }: Ctx): Promise<number> {
  const [row] = await db.select({ n: count() }).from(t.corrections).innerJoin(t.people, eq(t.people.id, t.corrections.personId))
    .where(and(eq(t.corrections.status, "open"), active(workspaceId)));
  return row!.n;
}

/** The thing a stored correction is about, in the live plan. Null when it is no longer there. */
async function resolve(ctx: Ctx, person: Pick<PlanPerson, "id" | "stays">, jobs: PlanJob[], row: Row): Promise<{ correction: Correction; moved: boolean } | null> {
  const { seen, dates, own } = proposed.parse(JSON.parse(row.proposed));
  if (row.kind === "add") return dates ? { correction: { kind: "add", dates }, moved: false } : null;
  if (row.stayId) {
    const stay: PlanStay | undefined = person.stays.find((s) => s.id === row.stayId);
    if (!stay) return null;
    const moved = stayKey(stay) !== seen;
    if (row.kind === "change") return dates ? { correction: { kind: "change", stay, dates }, moved } : null;
    return { correction: { kind: row.kind, stay }, moved };
  }
  const place = await ctx.db.query.assignments.findFirst({ where: eq(t.assignments.id, row.assignmentId!) });
  if (!place) return null;
  // Another copy may have become the live plan since, so look for the same job there.
  const same = new Set(await samePlace(ctx, place.jobId, person.id));
  const found = plannedJobs(jobs, person.id).find((j) => same.has(j.assignment.id));
  if (!found) return null;
  const moved = placeKey(found.job, found.assignment) !== seen;
  if (row.kind === "change") return own && ownDatesFit(found.job.legs, own) ? { correction: { kind: "change", ...found, own }, moved } : null;
  return { correction: { kind: row.kind, ...found }, moved };
}

export type OpenItem = { id: string; sentAt: string; correction: Correction | null; moved: boolean; after: ReturnType<typeof evaluateOne> | null };

/** Everything waiting for the planner, by person, with what accepting would do to the count. */
export async function openCorrections(ctx: Ctx, settings: PlanSettings): Promise<{ plan: Plan; people: { person: PlanPerson; items: OpenItem[] }[] }> {
  const [plan, rows] = await Promise.all([loadPlan(ctx, settings), openRows(ctx).orderBy(asc(t.corrections.createdAt), asc(t.corrections.id))]);
  const people = [];
  for (const person of plan.people) {
    const items: OpenItem[] = [];
    for (const { row } of rows.filter((r) => r.row.personId === person.id)) {
      const found = await resolve(ctx, person, plan.jobs, row);
      const next = found && withCorrection(plan, person, found.correction);
      items.push({ id: row.id, sentAt: row.createdAt, correction: found?.correction ?? null, moved: found?.moved ?? false, after: next && evaluateOne(personInput(next.person, next.jobs), plan) });
    }
    if (items.length) people.push({ person, items });
  }
  return { plan, people };
}

async function ownCorrection(ctx: Ctx, id: string): Promise<Row> {
  const row = await ctx.db.query.corrections.findFirst({ where: eq(t.corrections.id, id) });
  if (!row) throw new NotFoundError();
  await ownPerson(ctx, row.personId);
  return row;
}

/** Takes the correction off the list. False when someone already decided it. */
async function decide(ctx: Ctx, id: string, status: "accepted" | "declined"): Promise<boolean> {
  const done = await ctx.db.update(t.corrections).set({ status, decidedAt: new Date().toISOString() })
    .where(and(eq(t.corrections.id, id), eq(t.corrections.status, "open"))).returning({ id: t.corrections.id });
  return done.length > 0;
}

export async function decline(ctx: Ctx, id: string): Promise<void> {
  await ownCorrection(ctx, id);
  await decide(ctx, id, "declined");
}

/** Whether accepting records actual dates, because the job is over. */
export const isOver = (c: Correction, today: string) => {
  if (!("job" in c)) return false;
  const parts = segmentsOf(c.job.legs, c.kind === "change" ? c.own : c.assignment);
  return parts[parts.length - 1]!.to <= today;
};

async function apply(ctx: Ctx, today: string, personId: string, c: Correction): Promise<void> {
  const source = "traveller_confirmed" as const;
  if (c.kind === "add") return void (await addStay(ctx, today, personId, { ...c.dates, source, note: "" }));
  if ("stay" in c) {
    if (c.kind === "remove") return deleteStay(ctx, personId, c.stay.id);
    const { country, from, to } = c.kind === "change" ? c.dates : c.stay;
    return updateStay(ctx, today, personId, c.stay.id, { country, from, to, source, note: c.stay.note });
  }
  if (c.kind === "remove") return unassign(ctx, c.assignment.id);
  // Once a job is over, agreed dates are what happened.
  if (isOver(c, today)) return recordActual(ctx, today, c.assignment.id, segmentsOf(c.job.legs, c.kind === "change" ? c.own : c.assignment), source);
  if (c.kind === "change") return setOwnDates(ctx, c.assignment.id, c.own.arrive, c.own.depart);
}

/** The planner agrees, and only now the plan changes. */
export async function accept(ctx: Ctx, today: string, id: string): Promise<void> {
  const row = await ownCorrection(ctx, id);
  const { person, jobs } = await loadPerson(ctx, row.personId);
  const found = await resolve(ctx, person, jobs, row);
  if (!found) throw new InputError("The trip or job this is about is no longer in the plan. Decline it.");
  if (found.moved && found.correction.kind === "confirm") throw new InputError("The dates changed after the traveller confirmed them. Decline this and ask again.");
  if (!(await decide(ctx, id, "accepted"))) return;
  try {
    await apply(ctx, today, row.personId, found.correction);
  } catch (error) {
    await ctx.db.update(t.corrections).set({ status: "open", decidedAt: null }).where(eq(t.corrections.id, id));
    throw error;
  }
}
