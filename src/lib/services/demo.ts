import { and, eq, inArray, isNull, like, lt } from "drizzle-orm";
import { createAccount } from "../auth/accounts";
import { t, type Db } from "../db";
import { DEMO_COPY, DEMO_NAME, demoPlan } from "../demo/plan";
import { newId, newToken } from "../id";
import { addDays } from "../rules";
import { todayIn } from "../today";
import { suggest } from "./corrections";
import { copyScenario } from "./scenarios";
import type { Ctx } from "./workspace";

export const DEMO_DAYS = 7;
const DEMO_EMAIL = "@demo.invalid";
const TIME_ZONE = "Europe/London";

/** Demo workspaces are thrown away after a week. Only accounts made for a demo are ever touched. */
export async function deleteOldDemos(db: Db, now = new Date()): Promise<number> {
  const limit = new Date(now.getTime() - DEMO_DAYS * 24 * 3_600_000).toISOString();
  const old = db.select({ id: t.workspaces.ownerId }).from(t.workspaces).where(and(eq(t.workspaces.isDemo, true), lt(t.workspaces.createdAt, limit)));
  return (await db.delete(t.users).where(and(inArray(t.users.id, old), like(t.users.email, `%${DEMO_EMAIL}`))).returning({ id: t.users.id })).length;
}

/** A private copy of the demo for one visitor, owned by an account nobody can log in to. */
export async function createDemo(db: Db, now = new Date()): Promise<{ userId: string; workspaceId: string; scenarioId: string }> {
  await deleteOldDemos(db, now);
  const made = await createAccount(db, { email: `demo-${newId()}${DEMO_EMAIL}`, password: newToken(), workspaceName: DEMO_NAME, timeZone: TIME_ZONE, isDemo: true });
  const plan = demoPlan(todayIn(TIME_ZONE, now));
  const ids = new Map<string, string>();
  const real = (key: string) => ids.get(key) ?? ids.set(key, newId()).get(key)!;
  const sources = ["ees_check", "ticket", "passport_stamp"] as const;
  await db.batch([
    db.insert(t.roles).values(plan.roles.map((r) => ({ id: real(r.id), workspaceId: made.workspaceId, name: r.name }))),
    db.insert(t.people).values(plan.people.map((p) => ({ id: real(p.id), workspaceId: made.workspaceId, displayName: p.name, roleId: real(p.roleId!), entryBasis: p.entryBasis }))),
    db.insert(t.stays).values(plan.people.flatMap((p) => p.stays.map((s, i) => ({
      id: newId(), personId: real(p.id), country: s.country, from: s.from, to: s.to, note: s.note, source: sources[i % sources.length]!,
    })))),
    db.insert(t.exemptions).values(plan.people.flatMap((p) => p.exemptions.map((e) => ({
      id: newId(), personId: real(p.id), type: e.type, country: e.country ?? null, from: e.from, to: e.to, acknowledgedAt: now.toISOString(),
    })))),
    db.insert(t.jobs).values(plan.jobs.map((j) => ({ id: real(j.id), scenarioId: made.scenarioId, name: j.name, status: j.status, note: j.note }))),
    db.insert(t.jobLegs).values(plan.jobs.flatMap((j) => j.legs.map((l, position) => ({ id: newId(), jobId: real(j.id), position, ...l })))),
    db.insert(t.jobNeeds).values(plan.jobs.flatMap((j) => j.needs.map((n) => ({ id: newId(), jobId: real(j.id), roleId: real(n.roleId), quantity: n.quantity })))),
    db.insert(t.assignments).values(plan.jobs.flatMap((j) => j.assignments.map((a) => ({ id: newId(), jobId: real(j.id), personId: real(a.personId), arrive: a.arrive, depart: a.depart })))),
  ]);
  // One copy to compare, where the person who goes over is replaced.
  const ctx = { db, workspaceId: made.workspaceId };
  const copy = await copyScenario(ctx, made.scenarioId, DEMO_COPY.name);
  await db.update(t.assignments).set({ personId: real(DEMO_COPY.to) }).where(and(
    eq(t.assignments.personId, real(DEMO_COPY.from)),
    inArray(t.assignments.jobId, db.select({ id: t.jobs.id }).from(t.jobs).where(and(eq(t.jobs.scenarioId, copy), eq(t.jobs.originId, real(DEMO_COPY.job))))),
  ));
  await sendCorrections(ctx, todayIn(TIME_ZONE, now), real);
  return made;
}

/** Three answers from travellers, so the review page has something on it. */
async function sendCorrections(ctx: Ctx, today: string, real: (key: string) => string): Promise<void> {
  const open = await ctx.db.query.stays.findFirst({ where: and(eq(t.stays.personId, real("lina")), isNull(t.stays.to)) });
  const place = await ctx.db.query.assignments.findFirst({ where: and(eq(t.assignments.personId, real("dario")), eq(t.assignments.jobId, real("arena"))) });
  await suggest(ctx, today, real("lina"), { kind: "change", stayId: open!.id, dates: { country: open!.country, from: open!.from, to: addDays(today, -4) } });
  await suggest(ctx, today, real("kit"), { kind: "add", dates: { country: "BE", from: addDays(today, -26), to: addDays(today, -22) } });
  await suggest(ctx, today, real("dario"), { kind: "confirm", assignmentId: place!.id });
}
