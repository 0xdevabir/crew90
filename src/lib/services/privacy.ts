import { and, asc, count, eq, inArray, isNotNull, lt, max } from "drizzle-orm";
import { clearAttempts } from "../auth/accounts";
import { t } from "../db";
import { InputError } from "../errors";
import { madeText, outputNotices, segmentsOf } from "../plan";
import { addDays } from "../rules";
import { loadJobs } from "./jobs";
import { ownPerson } from "./people";
import type { Ctx } from "./workspace";

/** Stays that ended more than a year ago cannot reach any count from today on. */
const OLD_DAYS = 365;
const oldBefore = (today: string) => addDays(today, -OLD_DAYS);

const peopleOf = ({ db, workspaceId }: Ctx) => db.select({ id: t.people.id }).from(t.people).where(eq(t.people.workspaceId, workspaceId));
const oldOnes = (ctx: Ctx, today: string) => and(inArray(t.stays.personId, peopleOf(ctx)), isNotNull(t.stays.to), lt(t.stays.to, oldBefore(today)));

export type OldStays = { personId: string; name: string; stays: number; last: string };

/** People, archived ones too, with stays that ended over 12 months ago. */
export async function oldStays(ctx: Ctx, today: string): Promise<OldStays[]> {
  const rows = await ctx.db.select({ personId: t.people.id, name: t.people.displayName, stays: count(), last: max(t.stays.to) })
    .from(t.stays).innerJoin(t.people, eq(t.people.id, t.stays.personId)).where(oldOnes(ctx, today)).groupBy(t.people.id).orderBy(asc(t.people.displayName));
  return rows.map((r) => ({ ...r, last: r.last! }));
}

export async function deleteOldStays(ctx: Ctx, today: string): Promise<number> {
  return (await ctx.db.delete(t.stays).where(oldOnes(ctx, today)).returning({ id: t.stays.id })).length;
}

/** The person and everything about them: stays, exemptions, places on jobs in every plan, links and corrections. */
export async function deletePerson(ctx: Ctx, id: string): Promise<string> {
  const row = await ownPerson(ctx, id);
  await ctx.db.delete(t.people).where(and(eq(t.people.id, id), eq(t.people.workspaceId, ctx.workspaceId)));
  return row.displayName;
}

/** The account goes too, because it has exactly one workspace. Every other table follows from these two rows. */
export async function deleteWorkspace(ctx: Ctx, typedName: string): Promise<void> {
  const [row] = await ctx.db.select({ name: t.workspaces.name, ownerId: t.workspaces.ownerId, email: t.users.email })
    .from(t.workspaces).innerJoin(t.users, eq(t.users.id, t.workspaces.ownerId)).where(eq(t.workspaces.id, ctx.workspaceId));
  if (!row || typedName.trim() !== row.name) throw new InputError("The name does not match.", "name");
  await ctx.db.delete(t.users).where(eq(t.users.id, row.ownerId));
  await clearAttempts(ctx.db, `login:${row.email}`);
}

type Person = typeof t.people.$inferSelect;

async function personData(ctx: Ctx, person: Person) {
  const [stays, exemptions, corrections, links, role] = await Promise.all([
    ctx.db.select().from(t.stays).where(eq(t.stays.personId, person.id)).orderBy(asc(t.stays.from)),
    ctx.db.select().from(t.exemptions).where(eq(t.exemptions.personId, person.id)).orderBy(asc(t.exemptions.from)),
    ctx.db.select().from(t.corrections).where(eq(t.corrections.personId, person.id)).orderBy(asc(t.corrections.createdAt)),
    ctx.db.select().from(t.personalLinks).where(eq(t.personalLinks.personId, person.id)).orderBy(asc(t.personalLinks.createdAt)),
    person.roleId ? ctx.db.query.roles.findFirst({ where: eq(t.roles.id, person.roleId) }) : undefined,
  ]);
  return {
    name: person.displayName, role: role?.name ?? null, entryBasis: person.entryBasis, visaDays: person.visaDays, archivedAt: person.archivedAt, addedAt: person.createdAt,
    stays: stays.map(({ country, from, to, source, note, createdAt }) => ({ country, from, to, source, note, addedAt: createdAt })),
    exemptions: exemptions.map(({ type, country, from, to, acknowledgedAt }) => ({ type, country, from, to, acknowledgedAt })),
    corrections: corrections.map(({ kind, proposed, status, createdAt, decidedAt }) => ({ kind, proposed: JSON.parse(proposed) as unknown, status, sentAt: createdAt, decidedAt })),
    personalLinks: links.map(({ createdAt, expiresAt, revokedAt, lastOpenedAt }) => ({ madeAt: createdAt, expiresAt: new Date(expiresAt).toISOString(), revokedAt, lastOpenedAt })),
  };
}

const scenariosOf = ({ db, workspaceId }: Ctx) => db.select().from(t.scenarios).where(eq(t.scenarios.workspaceId, workspaceId)).orderBy(asc(t.scenarios.createdAt));
const head = (today: string) => ({ about: madeText(today), notices: outputNotices(true) });

/** Everything kept about one person, and nothing about anybody else. */
export async function exportPerson(ctx: Ctx, today: string, id: string) {
  const person = await ownPerson(ctx, id);
  const jobs = [];
  for (const s of await scenariosOf(ctx)) {
    for (const job of await loadJobs(ctx, s.id, id)) {
      jobs.push(...job.assignments.map((a) => ({ plan: s.name, job: job.name, status: job.status, days: segmentsOf(job.legs, a), actualDatesRecorded: a.done })));
    }
  }
  return { ...head(today), person: await personData(ctx, person), jobs };
}

export async function exportWorkspace(ctx: Ctx, today: string) {
  const [workspace] = await ctx.db.select({ row: t.workspaces, email: t.users.email }).from(t.workspaces)
    .innerJoin(t.users, eq(t.users.id, t.workspaces.ownerId)).where(eq(t.workspaces.id, ctx.workspaceId));
  const [people, roles, scenarios] = await Promise.all([
    ctx.db.select().from(t.people).where(eq(t.people.workspaceId, ctx.workspaceId)).orderBy(asc(t.people.displayName)),
    ctx.db.select().from(t.roles).where(eq(t.roles.workspaceId, ctx.workspaceId)).orderBy(asc(t.roles.name)),
    scenariosOf(ctx),
  ]);
  const nameOf = new Map(people.map((p) => [p.id, p.displayName]));
  const roleOf = new Map(roles.map((r) => [r.id, r.name]));
  const { name, timeZone, margin, ruleConfig, createdAt } = workspace!.row;
  return {
    ...head(today),
    account: { email: workspace!.email },
    workspace: { name, timeZone, margin, rules: JSON.parse(ruleConfig) as unknown, createdAt },
    roles: roles.map((r) => r.name),
    people: await Promise.all(people.map((p) => personData(ctx, p))),
    plans: await Promise.all(scenarios.map(async (s) => ({
      name: s.name, live: s.isLive, createdAt: s.createdAt,
      jobs: (await loadJobs(ctx, s.id)).map((j) => ({
        name: j.name, status: j.status, note: j.note, legs: j.legs,
        needs: j.needs.map((n) => ({ role: roleOf.get(n.roleId), quantity: n.quantity })),
        crew: j.assignments.map((a) => ({ name: nameOf.get(a.personId), arrive: a.arrive, depart: a.depart, actualDatesRecorded: a.done })),
      })),
    }))),
  };
}
