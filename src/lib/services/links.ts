import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { t, type Db } from "../db";
import { InputError, NotFoundError } from "../errors";
import { hashToken, newId, newToken } from "../id";
import { ownPerson } from "./people";
import type { Ctx } from "./workspace";

export const LINK_DAYS = 30;
const DAY_MS = 24 * 3_600_000;

const working = (personId: string, now: number) =>
  and(eq(t.personalLinks.personId, personId), isNull(t.personalLinks.revokedAt), gt(t.personalLinks.expiresAt, now));

/** A new link for one person. The one before it stops working. Only the hash is kept, so the link is shown once. */
export async function createLink(ctx: Ctx, personId: string, now = Date.now()): Promise<string> {
  const person = await ownPerson(ctx, personId);
  if (person.archivedAt) throw new InputError("This person is archived. Bring them back to the crew first.");
  const token = newToken();
  await ctx.db.batch([
    ctx.db.delete(t.personalLinks).where(eq(t.personalLinks.personId, personId)),
    ctx.db.insert(t.personalLinks).values({ id: newId(), personId, tokenHash: hashToken(token), expiresAt: now + LINK_DAYS * DAY_MS }),
  ]);
  return token;
}

/** The person's working link, if there is one. */
export async function currentLink(ctx: Ctx, personId: string, now = Date.now()) {
  await ownPerson(ctx, personId);
  const row = await ctx.db.query.personalLinks.findFirst({ where: working(personId, now), orderBy: desc(t.personalLinks.createdAt) });
  return row ? { expiresAt: row.expiresAt, lastOpenedAt: row.lastOpenedAt } : null;
}

export async function cancelLink(ctx: Ctx, personId: string): Promise<void> {
  await ownPerson(ctx, personId);
  await ctx.db.update(t.personalLinks).set({ revokedAt: new Date().toISOString() }).where(eq(t.personalLinks.personId, personId));
}

/**
 * Who a link belongs to. Wrong, expired, cancelled and archived all fail in the same way, so the page
 * cannot say which it was.
 */
export async function openLink(db: Db, token: string, now = Date.now()) {
  const [row] = await db.select({ link: t.personalLinks, person: t.people, workspace: t.workspaces }).from(t.personalLinks)
    .innerJoin(t.people, eq(t.people.id, t.personalLinks.personId)).innerJoin(t.workspaces, eq(t.workspaces.id, t.people.workspaceId))
    .where(and(eq(t.personalLinks.tokenHash, hashToken(token)), isNull(t.personalLinks.revokedAt), gt(t.personalLinks.expiresAt, now), isNull(t.people.archivedAt)));
  if (!row) throw new NotFoundError();
  const ctx: Ctx = { db, workspaceId: row.workspace.id };
  return { ctx, linkId: row.link.id, personId: row.person.id, expiresAt: row.link.expiresAt, company: row.workspace.name, timeZone: row.workspace.timeZone };
}

export async function noteOpened(db: Db, linkId: string): Promise<void> {
  await db.update(t.personalLinks).set({ lastOpenedAt: new Date().toISOString() }).where(eq(t.personalLinks.id, linkId));
}
