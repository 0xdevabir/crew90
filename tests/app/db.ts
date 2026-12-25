import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll } from "vitest";
import { createAccount } from "@/lib/auth/accounts";
import type { Db } from "@/lib/db";
import { prepareDb } from "@/lib/db/prepare";
import type { Ctx } from "@/lib/services/workspace";

/** A real database file that is removed after the test file. */
export async function testDb(): Promise<Db> {
  const folder = mkdtempSync(join(tmpdir(), "crew90-"));
  const db = await prepareDb(`file:${join(folder, "test.db")}`);
  afterAll(() => {
    db.$client.close();
    rmSync(folder, { recursive: true, force: true });
  });
  return db;
}

let n = 0;
export async function testWorkspace(db: Db): Promise<Ctx & { userId: string; scenarioId: string }> {
  const made = await createAccount(db, { email: `planner${++n}@example.com`, password: "a long enough password", workspaceName: `Company ${n}`, timeZone: "Europe/London" });
  return { db, ...made };
}
