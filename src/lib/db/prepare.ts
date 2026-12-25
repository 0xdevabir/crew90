import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { openDb, type Db } from ".";

/** Creates the folder and brings the tables up to date. Safe to run again. */
export async function prepareDb(url: string): Promise<Db> {
  if (url.startsWith("file:")) mkdirSync(dirname(resolve(url.slice("file:".length))), { recursive: true });
  const db = openDb(url);
  if (url.startsWith("file:")) await db.run(sql`PRAGMA journal_mode = WAL`);
  await migrate(db, { migrationsFolder: resolve(import.meta.dirname, "../../../drizzle") });
  return db;
}
