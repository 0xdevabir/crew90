import { existsSync } from "node:fs";
import { prepareDb } from "../src/lib/db/prepare";
import { databaseUrl } from "../src/lib/env";

if (existsSync(".env")) process.loadEnvFile(".env");
const db = await prepareDb(databaseUrl());
db.$client.close();
