import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { countAttempt, createSession, endSession, logIn, MAX_ATTEMPTS, readSession, SESSION_MS } from "@/lib/auth/accounts";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { t, type Db } from "@/lib/db";
import { DEFAULT_CONFIG } from "@/lib/rules";
import { readRuleConfig } from "@/lib/schemas";
import { getWorkspace, saveSettings } from "@/lib/services/workspace";
import { testDb, testWorkspace } from "./db";

let db: Db;
beforeAll(async () => { db = await testDb(); });

describe("database", () => {
  it("enforces foreign keys and deletes what belongs to a deleted account", async () => {
    const w = await testWorkspace(db);
    await expect(db.insert(t.roles).values({ id: "x", workspaceId: "nobody", name: "Rigger" })).rejects.toThrow();
    await createSession(db, w.userId);
    await db.delete(t.users).where(eq(t.users.id, w.userId));
    expect(await db.query.workspaces.findFirst({ where: eq(t.workspaces.id, w.workspaceId) })).toBeUndefined();
    expect(await db.query.scenarios.findFirst({ where: eq(t.scenarios.workspaceId, w.workspaceId) })).toBeUndefined();
    expect(await db.query.sessions.findFirst({ where: eq(t.sessions.userId, w.userId) })).toBeUndefined();
  });
  it("allows one live plan per workspace", async () => {
    const w = await testWorkspace(db);
    await expect(db.insert(t.scenarios).values({ id: "second", workspaceId: w.workspaceId, name: "B", isLive: true })).rejects.toThrow();
    await db.insert(t.scenarios).values({ id: "second", workspaceId: w.workspaceId, name: "B" });
  });
  it("undoes the whole batch when one part fails", async () => {
    const w = await testWorkspace(db);
    await expect(db.batch([
      db.insert(t.roles).values({ id: "r1", workspaceId: w.workspaceId, name: "Rigger" }),
      db.insert(t.roles).values({ id: "r2", workspaceId: w.workspaceId, name: "Rigger" }),
    ])).rejects.toThrow();
    expect(await db.query.roles.findMany({ where: eq(t.roles.workspaceId, w.workspaceId) })).toEqual([]);
  });
  it("has no column for passport, nationality or birth date", async () => {
    const tables = await db.all<{ sql: string }>(sql`select sql from sqlite_master where sql is not null`);
    expect(tables.length).toBeGreaterThan(14);
    expect(tables.map((x) => x.sql).join("\n")).not.toMatch(/passport|national|birth|\bdob\b/i);
  });
});

describe("accounts", () => {
  it("stores a salted hash and checks it", async () => {
    const [a, b] = await Promise.all([hashPassword("correct horse"), hashPassword("correct horse")]);
    expect(a).not.toBe(b);
    expect(a).not.toContain("correct");
    expect(await verifyPassword("correct horse", a)).toBe(true);
    expect(await verifyPassword("wrong horse", a)).toBe(false);
    expect(await verifyPassword("anything", undefined)).toBe(false);
  });
  it("keeps only a hash of the session token, and ends sessions", async () => {
    const w = await testWorkspace(db);
    const now = Date.now();
    const token = await createSession(db, w.userId, now);
    const stored = await db.query.sessions.findFirst({ where: eq(t.sessions.userId, w.userId) });
    expect(stored!.tokenHash).not.toContain(token);
    expect((await readSession(db, token, now))!.workspace.id).toBe(w.workspaceId);
    expect(await readSession(db, token, now + SESSION_MS + 1)).toBeNull();
    expect(await readSession(db, stored!.tokenHash, now)).toBeNull();
    await endSession(db, token);
    expect(await readSession(db, token, now)).toBeNull();
    expect(await readSession(db, undefined)).toBeNull();
  });
  it("stops guessing after too many tries, then allows it again later", async () => {
    const w = await testWorkspace(db);
    const user = (await db.query.users.findFirst({ where: eq(t.users.id, w.userId) }))!;
    const now = Date.now();
    for (let i = 0; i < MAX_ATTEMPTS; i++) await expect(logIn(db, user.email, "not it", now)).rejects.toThrow("not right");
    await expect(logIn(db, user.email.toUpperCase(), "a long enough password", now)).rejects.toThrow("Too many attempts");
    await expect(logIn(db, user.email, "a long enough password", now + 16 * 60_000)).resolves.toBeTypeOf("string");
  }, 20_000);
  it("counts attempts per key", async () => {
    await countAttempt(db, "a", 1);
    await countAttempt(db, "b", 1);
    await expect(countAttempt(db, "a", 1)).rejects.toThrow("Too many");
  });
});

describe("settings", () => {
  it("are saved for one workspace only", async () => {
    const [a, b] = [await testWorkspace(db), await testWorkspace(db)];
    const before = await getWorkspace(b);
    await saveSettings(a, { name: "New", timeZone: "Asia/Tokyo", margin: 12, cyprusJoins: "2027-07-01", permitOtherCountryDays: "exclude" });
    expect(await getWorkspace(a)).toMatchObject({ name: "New", timeZone: "Asia/Tokyo", margin: 12, config: { ...DEFAULT_CONFIG, cyprusJoins: "2027-07-01", permitOtherCountryDays: "exclude" } });
    expect(await getWorkspace(b)).toEqual(before);
  });
  it("fall back to the careful defaults when they cannot be read", () => {
    expect(readRuleConfig("not json")).toEqual(DEFAULT_CONFIG);
    expect(readRuleConfig('{"cyprusJoins":"2027-02-30"}')).toEqual(DEFAULT_CONFIG);
  });
});
