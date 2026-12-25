import { eq } from "drizzle-orm";
import { t, type Db } from "../db";
import type { RuleConfig } from "../rules";
import { readRuleConfig } from "../schemas";

/** Every service takes this. Records are only ever loaded through `workspaceId`. */
export type Ctx = { db: Db; workspaceId: string };

export type Settings = { name: string; timeZone: string; margin: number; config: RuleConfig };

export async function getWorkspace({ db, workspaceId }: Ctx): Promise<Settings & { isDemo: boolean }> {
  const row = await db.query.workspaces.findFirst({ where: eq(t.workspaces.id, workspaceId) });
  if (!row) throw new Error("The session points at a workspace that is gone.");
  return { name: row.name, timeZone: row.timeZone, margin: row.margin, config: readRuleConfig(row.ruleConfig), isDemo: row.isDemo };
}

export type SettingsInput = Pick<Settings, "name" | "timeZone" | "margin"> & Pick<RuleConfig, "cyprusJoins" | "permitOtherCountryDays">;

export async function saveSettings(ctx: Ctx, input: SettingsInput): Promise<void> {
  const { config } = await getWorkspace(ctx);
  const ruleConfig = JSON.stringify({ ...config, cyprusJoins: input.cyprusJoins, permitOtherCountryDays: input.permitOtherCountryDays });
  await ctx.db.update(t.workspaces)
    .set({ name: input.name, timeZone: input.timeZone, margin: input.margin, ruleConfig })
    .where(eq(t.workspaces.id, ctx.workspaceId));
}
