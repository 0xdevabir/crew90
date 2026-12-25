import { and, eq, gt, lt } from "drizzle-orm";
import { t, type Db } from "../db";
import { InputError } from "../errors";
import { hashToken, newId, newToken } from "../id";
import { DEFAULT_CONFIG, DEFAULT_MARGIN } from "../rules";
import { hashPassword, verifyPassword } from "./password";

export const SESSION_MS = 30 * 24 * 3_600_000;
const ATTEMPT_WINDOW_MS = 15 * 60_000;
export const MAX_ATTEMPTS = 10;

/** Counts one use of `key`. Throws when there were too many in the last quarter of an hour. */
export async function countAttempt(db: Db, key: string, max: number, now = Date.now()): Promise<void> {
  const keyHash = hashToken(key);
  const row = await db.query.loginAttempts.findFirst({ where: eq(t.loginAttempts.keyHash, keyHash) });
  const fresh = !row || now - row.windowStart > ATTEMPT_WINDOW_MS;
  if (!fresh && row.count >= max) {
    const minutes = Math.ceil((row.windowStart + ATTEMPT_WINDOW_MS - now) / 60_000);
    throw new InputError(`Too many attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`);
  }
  const next = { count: fresh ? 1 : row.count + 1, windowStart: fresh ? now : row.windowStart };
  await db.batch([
    db.insert(t.loginAttempts).values({ keyHash, ...next }).onConflictDoUpdate({ target: t.loginAttempts.keyHash, set: next }),
    db.delete(t.loginAttempts).where(lt(t.loginAttempts.windowStart, now - ATTEMPT_WINDOW_MS)),
  ]);
}

export async function clearAttempts(db: Db, key: string): Promise<void> {
  await db.delete(t.loginAttempts).where(eq(t.loginAttempts.keyHash, hashToken(key)));
}

export type NewAccount = { email: string; password: string; workspaceName: string; timeZone: string; isDemo?: boolean };

/** One user, one workspace and its live plan, created together. */
export async function createAccount(db: Db, input: NewAccount): Promise<{ userId: string; workspaceId: string; scenarioId: string }> {
  const email = input.email.toLowerCase();
  const taken = await db.query.users.findFirst({ where: eq(t.users.email, email) });
  if (taken) throw new InputError("An account with this email already exists. Log in instead.", "email");
  const [userId, workspaceId, scenarioId] = [newId(), newId(), newId()];
  await db.batch([
    db.insert(t.users).values({ id: userId, email, passwordHash: await hashPassword(input.password) }),
    db.insert(t.workspaces).values({
      id: workspaceId, ownerId: userId, name: input.workspaceName, timeZone: input.timeZone,
      margin: DEFAULT_MARGIN, ruleConfig: JSON.stringify(DEFAULT_CONFIG), isDemo: input.isDemo ?? false,
    }),
    db.insert(t.scenarios).values({ id: scenarioId, workspaceId, name: "Live plan", isLive: true }),
  ]);
  return { userId, workspaceId, scenarioId };
}

export async function logIn(db: Db, email: string, password: string, now = Date.now()): Promise<string> {
  const key = `login:${email.toLowerCase()}`;
  await countAttempt(db, key, MAX_ATTEMPTS, now);
  const user = await db.query.users.findFirst({ where: eq(t.users.email, email.toLowerCase()) });
  if (!(await verifyPassword(password, user?.passwordHash)) || !user) {
    throw new InputError("The email or the password is not right.");
  }
  await clearAttempts(db, key);
  return createSession(db, user.id, now);
}

/** Returns the token for the cookie. Only its hash is kept. */
export async function createSession(db: Db, userId: string, now = Date.now()): Promise<string> {
  const token = newToken();
  await db.batch([
    db.insert(t.sessions).values({ tokenHash: hashToken(token), userId, expiresAt: now + SESSION_MS }),
    db.delete(t.sessions).where(lt(t.sessions.expiresAt, now)),
  ]);
  return token;
}

export async function readSession(db: Db, token: string | undefined, now = Date.now()) {
  if (!token) return null;
  const [row] = await db
    .select({ user: { id: t.users.id, email: t.users.email }, workspace: t.workspaces })
    .from(t.sessions)
    .innerJoin(t.users, eq(t.users.id, t.sessions.userId))
    .innerJoin(t.workspaces, eq(t.workspaces.ownerId, t.users.id))
    .where(and(eq(t.sessions.tokenHash, hashToken(token)), gt(t.sessions.expiresAt, now)));
  return row ?? null;
}

export async function endSession(db: Db, token: string): Promise<void> {
  await db.delete(t.sessions).where(eq(t.sessions.tokenHash, hashToken(token)));
}
