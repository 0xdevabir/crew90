import { and, count, eq, inArray } from "drizzle-orm";
import { readImport, sameName, type DateOrder, type ExistingPerson, type ImportResult } from "../csv/read-import";
import { t } from "../db";
import type { StaySource } from "../db/schema";
import { InputError, NotFoundError } from "../errors";
import { newId } from "../id";
import type { CountryCode } from "../rules";
import { stayError } from "../stay-check";
import { MAX_PEOPLE, ownPerson } from "./people";
import type { Ctx } from "./workspace";

const MAX_STAYS = 5000;

export type StayInput = { country: CountryCode; from: string; to: string | null; source: StaySource; note: string };

function check(input: StayInput, today: string) {
  const problem = stayError(input.from, input.to, today);
  if (problem) throw new InputError(problem.message, problem.field);
}
const values = (input: StayInput) => ({ ...input, estimated: input.source === "estimate" });

export async function addStay(ctx: Ctx, today: string, personId: string, input: StayInput): Promise<string> {
  await ownPerson(ctx, personId);
  check(input, today);
  const [row] = await ctx.db.select({ n: count() }).from(t.stays).where(eq(t.stays.personId, personId));
  if (row!.n >= MAX_STAYS) throw new InputError(`One person can have up to ${MAX_STAYS} stays.`);
  const id = newId();
  await ctx.db.insert(t.stays).values({ id, personId, ...values(input) });
  return id;
}

export async function updateStay(ctx: Ctx, today: string, personId: string, id: string, input: StayInput): Promise<void> {
  await ownPerson(ctx, personId);
  check(input, today);
  const done = await ctx.db.update(t.stays).set(values(input)).where(and(eq(t.stays.id, id), eq(t.stays.personId, personId))).returning();
  if (!done.length) throw new NotFoundError();
}

export async function deleteStay(ctx: Ctx, personId: string, id: string): Promise<void> {
  await ownPerson(ctx, personId);
  const done = await ctx.db.delete(t.stays).where(and(eq(t.stays.id, id), eq(t.stays.personId, personId))).returning();
  if (!done.length) throw new NotFoundError();
}

async function everyone({ db, workspaceId }: Ctx): Promise<ExistingPerson[]> {
  const people = await db.select({ id: t.people.id, name: t.people.displayName }).from(t.people).where(eq(t.people.workspaceId, workspaceId));
  const stays = await db.select({ id: t.stays.id, personId: t.stays.personId, country: t.stays.country, from: t.stays.from, to: t.stays.to })
    .from(t.stays).where(inArray(t.stays.personId, db.select({ id: t.people.id }).from(t.people).where(eq(t.people.workspaceId, workspaceId))));
  const by = new Map(people.map((p) => [p.id, { ...p, stays: [] as ExistingPerson["stays"] }]));
  for (const { personId, ...s } of stays) by.get(personId)!.stays.push(s);
  return [...by.values()];
}

export async function previewImport(ctx: Ctx, today: string, text: string, order: DateOrder | null): Promise<ImportResult> {
  return readImport(text, { order, today, people: await everyone(ctx) });
}

export type ImportSummary = { stays: number; people: number; newPeople: number };

/** Reads the file again and saves the valid rows, all or nothing. */
export async function saveImport(ctx: Ctx, today: string, text: string, order: DateOrder | null, source: StaySource): Promise<ImportSummary> {
  const people = await everyone(ctx);
  const result = readImport(text, { order, today, people });
  if (result.error) throw new InputError(result.error);
  if (result.needsOrder) throw new InputError("Choose how the dates are written first.", "order");
  const valid = result.rows.flatMap((r) => (r.stay ? [r.stay] : []));
  if (!valid.length) throw new InputError("There is nothing new to save in this file.");

  const fresh = new Map<string, { id: string; name: string }>();
  for (const s of valid) if (!s.personId && !fresh.has(sameName(s.name))) fresh.set(sameName(s.name), { id: newId(), name: s.name });
  if (people.length + fresh.size > MAX_PEOPLE) throw new InputError(`This would make more than ${MAX_PEOPLE} people, the most a workspace holds.`);
  const rows = valid.map((s) => ({
    id: newId(), personId: s.personId ?? fresh.get(sameName(s.name))!.id, ...values({ country: s.country, from: s.from, to: s.to, source, note: s.note }),
  }));

  const inserts = [];
  for (let i = 0; i < rows.length; i += 500) inserts.push(ctx.db.insert(t.stays).values(rows.slice(i, i + 500)));
  // A name in a file says nothing about how the person enters, so new people start as "not sure".
  const newRows = [...fresh.values()].map((p) => ({ id: p.id, workspaceId: ctx.workspaceId, displayName: p.name, entryBasis: "unknown" as const }));
  const [first, ...rest] = newRows.length ? [ctx.db.insert(t.people).values(newRows), ...inserts] : inserts;
  await ctx.db.batch([first!, ...rest]);
  return { stays: rows.length, people: new Set(rows.map((r) => r.personId)).size, newPeople: fresh.size };
}
