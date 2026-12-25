import { asc, eq, sql } from "drizzle-orm";
import { t } from "../db";
import type { Plan, PlanPerson, PlanSettings } from "../plan";
import type { Exemption } from "../rules";
import { active, ownPerson } from "./people";
import type { Ctx } from "./workspace";

type PersonRow = typeof t.people.$inferSelect;
type StayRow = typeof t.stays.$inferSelect;
type ExemptionRow = typeof t.exemptions.$inferSelect;

function group<T extends { personId: string }>(rows: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const row of rows) out.set(row.personId, [...(out.get(row.personId) ?? []), row]);
  return out;
}

function toPerson(p: PersonRow, stays: StayRow[] = [], exemptions: ExemptionRow[] = []): PlanPerson {
  return {
    id: p.id, name: p.displayName, roleId: p.roleId, entryBasis: p.entryBasis, visaDays: p.visaDays,
    stays: stays.map((s) => ({ id: s.id, country: s.country, from: s.from, to: s.to, estimated: s.estimated })),
    exemptions: exemptions.map((e): Exemption => ({ id: e.id, type: e.type, country: e.country ?? undefined, from: e.from, to: e.to })),
  };
}

/** Everything the board needs, in a few queries. Archived people are left out. */
export async function loadPlan(ctx: Ctx, settings: PlanSettings): Promise<Plan> {
  const { db, workspaceId } = ctx;
  const mine = active(workspaceId);
  const [roles, people, stays, exemptions] = await Promise.all([
    db.select({ id: t.roles.id, name: t.roles.name }).from(t.roles).where(eq(t.roles.workspaceId, workspaceId)).orderBy(asc(sql`lower(${t.roles.name})`)),
    db.select().from(t.people).where(mine).orderBy(asc(sql`lower(${t.people.displayName})`)),
    db.select({ row: t.stays }).from(t.stays).innerJoin(t.people, eq(t.people.id, t.stays.personId)).where(mine),
    db.select({ row: t.exemptions }).from(t.exemptions).innerJoin(t.people, eq(t.people.id, t.exemptions.personId)).where(mine),
  ]);
  const staysOf = group(stays.map((s) => s.row));
  const exemptionsOf = group(exemptions.map((e) => e.row));
  return {
    today: settings.today, margin: settings.margin, config: settings.config, roles,
    people: people.map((p) => toPerson(p, staysOf.get(p.id), exemptionsOf.get(p.id))),
  };
}

/** One person, archived or not, with the full rows behind the plan data. */
export async function loadPerson(ctx: Ctx, id: string) {
  const row = await ownPerson(ctx, id);
  const [stays, exemptions, role] = await Promise.all([
    ctx.db.select().from(t.stays).where(eq(t.stays.personId, id)).orderBy(asc(t.stays.from), asc(t.stays.id)),
    ctx.db.select().from(t.exemptions).where(eq(t.exemptions.personId, id)).orderBy(asc(t.exemptions.from)),
    row.roleId ? ctx.db.query.roles.findFirst({ where: eq(t.roles.id, row.roleId) }) : undefined,
  ]);
  return { row, role: role?.name ?? null, stays, exemptions, person: toPerson(row, stays, exemptions) };
}
