import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import type { CountryCode, EntryBasis, ExemptionType } from "../rules";

const id = () => text("id").primaryKey();
const createdAt = () => text("created_at").notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`);

export const users = sqliteTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
  createdAt: createdAt(),
}, (t) => [index("sessions_user").on(t.userId)]);

export const loginAttempts = sqliteTable("login_attempts", {
  keyHash: text("key_hash").primaryKey(),
  count: integer("count").notNull(),
  windowStart: integer("window_start").notNull(),
  createdAt: createdAt(),
});

export const workspaces = sqliteTable("workspaces", {
  id: id(),
  ownerId: text("owner_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  timeZone: text("time_zone").notNull(),
  margin: integer("margin").notNull(),
  /** Checked with Zod every time it is read. */
  ruleConfig: text("rule_config").notNull(),
  isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

export const roles = sqliteTable("roles", {
  id: id(),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("roles_name").on(t.workspaceId, t.name)]);

export const people = sqliteTable("people", {
  id: id(),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  roleId: text("role_id").references(() => roles.id, { onDelete: "set null" }),
  entryBasis: text("entry_basis").$type<EntryBasis>().notNull(),
  visaDays: integer("visa_days"),
  archivedAt: text("archived_at"),
  createdAt: createdAt(),
}, (t) => [index("people_workspace").on(t.workspaceId)]);

export const exemptions = sqliteTable("exemptions", {
  id: id(),
  personId: text("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  type: text("type").$type<ExemptionType>().notNull(),
  country: text("country").$type<CountryCode>(),
  from: text("from").notNull(),
  to: text("to"),
  acknowledgedAt: text("acknowledged_at").notNull(),
  createdAt: createdAt(),
}, (t) => [index("exemptions_person").on(t.personId)]);

export const STAY_SOURCES = ["passport_stamp", "ees_check", "ticket", "traveller_confirmed", "estimate"] as const;
export type StaySource = (typeof STAY_SOURCES)[number];

export const stays = sqliteTable("stays", {
  id: id(),
  personId: text("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  country: text("country").$type<CountryCode>().notNull(),
  from: text("from").notNull(),
  /** null means no exit recorded yet */
  to: text("to"),
  source: text("source").$type<StaySource>().notNull(),
  estimated: integer("estimated", { mode: "boolean" }).notNull().default(false),
  note: text("note").notNull().default(""),
  fromAssignmentId: text("from_assignment_id").references((): AnySQLiteColumn => assignments.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("stays_person").on(t.personId)]);

export const scenarios = sqliteTable("scenarios", {
  id: id(),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  isLive: integer("is_live", { mode: "boolean" }).notNull().default(false),
  copiedFromId: text("copied_from_id").references((): AnySQLiteColumn => scenarios.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("scenarios_workspace").on(t.workspaceId), uniqueIndex("scenarios_one_live").on(t.workspaceId).where(sql`is_live = 1`)]);

export const jobs = sqliteTable("jobs", {
  id: id(),
  scenarioId: text("scenario_id").notNull().references(() => scenarios.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  status: text("status").$type<"planned" | "confirmed">().notNull(),
  note: text("note").notNull().default(""),
  /** In a copy: the job it was first copied from. Lets actual dates recorded once count in every plan. */
  originId: text("origin_id"),
  createdAt: createdAt(),
}, (t) => [index("jobs_scenario").on(t.scenarioId)]);

export const jobLegs = sqliteTable("job_legs", {
  id: id(),
  jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  country: text("country").$type<CountryCode>().notNull(),
  from: text("from").notNull(),
  to: text("to").notNull(),
  /** What the crew does in empty days between the leg before and this one. */
  gapBefore: text("gap_before").$type<"stays" | "leaves">().notNull().default("stays"),
  createdAt: createdAt(),
}, (t) => [index("job_legs_job").on(t.jobId)]);

export const jobNeeds = sqliteTable("job_needs", {
  id: id(),
  jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  roleId: text("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("job_needs_role").on(t.jobId, t.roleId)]);

export const assignments = sqliteTable("assignments", {
  id: id(),
  jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  personId: text("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  /** null means the whole job */
  arrive: text("arrive"),
  depart: text("depart"),
  /** Set when actual dates were recorded; the planned days are then ignored. */
  doneAt: text("done_at"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("assignments_person").on(t.jobId, t.personId), index("assignments_by_person").on(t.personId)]);

export const personalLinks = sqliteTable("personal_links", {
  id: id(),
  personId: text("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: integer("expires_at").notNull(),
  revokedAt: text("revoked_at"),
  lastOpenedAt: text("last_opened_at"),
  createdAt: createdAt(),
}, (t) => [index("personal_links_person").on(t.personId)]);

export const corrections = sqliteTable("corrections", {
  id: id(),
  personId: text("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  stayId: text("stay_id").references(() => stays.id, { onDelete: "cascade" }),
  assignmentId: text("assignment_id").references(() => assignments.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"confirm" | "change" | "add" | "remove">().notNull(),
  /** Checked with Zod every time it is read. */
  proposed: text("proposed").notNull().default("{}"),
  status: text("status").$type<"open" | "accepted" | "declined">().notNull().default("open"),
  decidedAt: text("decided_at"),
  createdAt: createdAt(),
}, (t) => [index("corrections_person").on(t.personId)]);
