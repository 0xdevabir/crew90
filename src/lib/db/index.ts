import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { databaseUrl } from "../env";
import * as schema from "./schema";

export function openDb(url: string) {
  // Write several rows with db.batch(), which is all or nothing. The driver opens a second
  // connection for db.transaction(), and the two would wait for each other.
  return drizzle(createClient({ url, timeout: 5000 }), { schema });
}
export type Db = ReturnType<typeof openDb>;

const store = globalThis as typeof globalThis & { crew90Db?: Db };
export const getDb = (): Db => (store.crew90Db ??= openDb(databaseUrl()));

export * as t from "./schema";
