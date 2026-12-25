import { and, asc, count, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { t } from "../db";
import { InputError, NotFoundError } from "../errors";
import { newId } from "../id";
import { EXEMPTION_TEXT } from "../labels";
import type { CountryCode, EntryBasis, ExemptionType } from "../rules";
import type { Ctx } from "./workspace";

export const MAX_PEOPLE = 200;
const MAX_EXEMPTIONS = 20;

/** The one way to reach a person: through the workspace of whoever is asking. */
export async function ownPerson({ db, workspaceId }: Ctx, id: string) {
  const row = await db.query.people.findFirst({ where: and(eq(t.people.id, id), eq(t.people.workspaceId, workspaceId)) });
  if (!row) throw new NotFoundError();
  return row;
}

export async function listRoles({ db, workspaceId }: Ctx) {
  return db.select({ id: t.roles.id, name: t.roles.name, people: count(t.people.id) })
    .from(t.roles).leftJoin(t.people, eq(t.people.roleId, t.roles.id))
    .where(eq(t.roles.workspaceId, workspaceId)).groupBy(t.roles.id).orderBy(asc(sql`lower(${t.roles.name})`));
}

/** Finds a role by name, ignoring capitals, or makes it. */
export async function roleByName({ db, workspaceId }: Ctx, name: string | null): Promise<string | null> {
  if (!name) return null;
  const same = and(eq(t.roles.workspaceId, workspaceId), eq(sql`lower(${t.roles.name})`, name.toLowerCase()));
  const find = () => db.query.roles.findFirst({ where: same });
  const found = await find();
  if (found) return found.id;
  // Two requests can get here together; the second one uses the first one's role.
  await db.insert(t.roles).values({ id: newId(), workspaceId, name }).onConflictDoNothing();
  return (await find())!.id;
}

export async function renameRole({ db, workspaceId }: Ctx, id: string, name: string): Promise<void> {
  const taken = await db.query.roles.findFirst({ where: and(eq(t.roles.workspaceId, workspaceId), eq(sql`lower(${t.roles.name})`, name.toLowerCase())) });
  if (taken && taken.id !== id) throw new InputError(`There is already a role called ${taken.name}.`, "name");
  const done = await db.update(t.roles).set({ name }).where(and(eq(t.roles.id, id), eq(t.roles.workspaceId, workspaceId))).returning();
  if (!done.length) throw new NotFoundError();
}

export async function deleteRole({ db, workspaceId }: Ctx, id: string): Promise<void> {
  const done = await db.delete(t.roles).where(and(eq(t.roles.id, id), eq(t.roles.workspaceId, workspaceId))).returning();
  if (!done.length) throw new NotFoundError();
}

export type PersonDetails = { displayName: string; role: string | null; entryBasis: EntryBasis; visaDays: number | null };

const values = (input: PersonDetails, roleId: string | null) => ({
  displayName: input.displayName, roleId, entryBasis: input.entryBasis,
  visaDays: input.entryBasis === "short_stay_visa" ? input.visaDays : null,
});

export async function addPerson(ctx: Ctx, input: PersonDetails): Promise<string> {
  const [row] = await ctx.db.select({ n: count() }).from(t.people).where(eq(t.people.workspaceId, ctx.workspaceId));
  if (row!.n >= MAX_PEOPLE) throw new InputError(`A workspace holds up to ${MAX_PEOPLE} people, archived ones included.`);
  const id = newId();
  await ctx.db.insert(t.people).values({ id, workspaceId: ctx.workspaceId, ...values(input, await roleByName(ctx, input.role)) });
  return id;
}

export async function updatePerson(ctx: Ctx, id: string, input: PersonDetails): Promise<void> {
  await ownPerson(ctx, id);
  await ctx.db.update(t.people).set(values(input, await roleByName(ctx, input.role))).where(eq(t.people.id, id));
}

export async function setArchived(ctx: Ctx, id: string, archived: boolean): Promise<void> {
  await ownPerson(ctx, id);
  await ctx.db.update(t.people).set({ archivedAt: archived ? new Date().toISOString() : null }).where(eq(t.people.id, id));
}

export async function listArchived({ db, workspaceId }: Ctx) {
  return db.select({ id: t.people.id, name: t.people.displayName }).from(t.people)
    .where(and(eq(t.people.workspaceId, workspaceId), isNotNull(t.people.archivedAt))).orderBy(asc(sql`lower(${t.people.displayName})`));
}

export const active = (workspaceId: string) => and(eq(t.people.workspaceId, workspaceId), isNull(t.people.archivedAt));

export type ExemptionInput = { type: ExemptionType; country: CountryCode | null; from: string; to: string | null };

export async function addExemption(ctx: Ctx, personId: string, input: ExemptionInput): Promise<string> {
  await ownPerson(ctx, personId);
  const needsCountry = EXEMPTION_TEXT[input.type].needsCountry;
  if (needsCountry && !input.country) throw new InputError("Choose the issuing country.", "country");
  if (input.type !== "eu_citizen" && !input.to) throw new InputError("Enter the last valid day.", "to");
  if (input.to && input.to < input.from) throw new InputError("The last day is before the first day.", "to");
  const [row] = await ctx.db.select({ n: count() }).from(t.exemptions).where(eq(t.exemptions.personId, personId));
  if (row!.n >= MAX_EXEMPTIONS) throw new InputError(`A person can have up to ${MAX_EXEMPTIONS} exemptions.`);
  const id = newId();
  await ctx.db.insert(t.exemptions).values({ id, personId, ...input, country: needsCountry ? input.country : null, acknowledgedAt: new Date().toISOString() });
  return id;
}

export async function deleteExemption(ctx: Ctx, personId: string, id: string): Promise<void> {
  await ownPerson(ctx, personId);
  const done = await ctx.db.delete(t.exemptions).where(and(eq(t.exemptions.id, id), eq(t.exemptions.personId, personId))).returning();
  if (!done.length) throw new NotFoundError();
}
