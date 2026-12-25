import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { t, type Db } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { newId } from "@/lib/id";
import { evaluateOne, evaluatePlan, personInput } from "@/lib/plan";
import { DEFAULT_CONFIG, parseDay, used, type CountryCode } from "@/lib/rules";
import { addExemption, addPerson, deleteExemption, deleteRole, listRoles, renameRole, setArchived, updatePerson } from "@/lib/services/people";
import { loadPerson, loadPlan } from "@/lib/services/plan";
import type { Ctx } from "@/lib/services/workspace";
import { testDb, testWorkspace } from "./db";

let db: Db;
beforeAll(async () => { db = await testDb(); });

const rigger = { displayName: "Mira", role: "Rigger", entryBasis: "visa_free", visaDays: null } as const;
const settings = { today: "2027-01-01", margin: 5, config: DEFAULT_CONFIG };

async function withStays(ctx: Ctx, stays: [CountryCode, string, string][]) {
  const id = await addPerson(ctx, rigger);
  await db.insert(t.stays).values(stays.map(([country, from, to]) => ({ id: newId(), personId: id, country, from, to, source: "ticket" as const })));
  return id;
}
async function counts(ctx: Ctx, id: string, days: string[]) {
  const { person, jobs } = await loadPerson(ctx, id);
  const { presence } = evaluateOne(personInput(person, jobs), settings);
  return days.map((d) => used(presence.schengen, parseDay(d)));
}

describe("exemptions through saved records", () => {
  it("E13: a German permit leaves out Germany only", async () => {
    const ctx = await testWorkspace(db);
    const id = await withStays(ctx, [["DE", "2027-01-01", "2027-04-30"], ["FR", "2027-04-30", "2027-05-09"], ["DE", "2027-05-09", "2027-06-30"]]);
    expect(await counts(ctx, id, ["2027-05-09"])).not.toEqual([10]);
    await addExemption(ctx, id, { type: "residence_permit", country: "DE", from: "2026-09-01", to: "2027-08-31" });
    expect(await counts(ctx, id, ["2027-04-29", "2027-05-09", "2027-06-30"])).toEqual([0, 10, 10]);
  });
  it("E14: days count from the day after an Austrian permit ends", async () => {
    const ctx = await testWorkspace(db);
    const id = await withStays(ctx, [["AT", "2027-02-01", "2027-08-15"]]);
    const ex = await addExemption(ctx, id, { type: "residence_permit", country: "AT", from: "2026-08-01", to: "2027-07-31" });
    expect(await counts(ctx, id, ["2027-07-31", "2027-08-01", "2027-08-15"])).toEqual([0, 1, 15]);
    expect(evaluatePlan(await loadPlan(ctx, settings)).get(id)!.label).toBe("clear");
    await deleteExemption(ctx, id, ex);
    expect(evaluatePlan(await loadPlan(ctx, settings)).get(id)!.label).toBe("over");
  });
  it("needs a country for a permit and an end date for all but EU citizens", async () => {
    const ctx = await testWorkspace(db);
    const id = await addPerson(ctx, rigger);
    await expect(addExemption(ctx, id, { type: "residence_permit", country: null, from: "2026-01-01", to: "2027-01-01" })).rejects.toThrow("issuing country");
    await expect(addExemption(ctx, id, { type: "family_of_eu_citizen", country: null, from: "2026-01-01", to: null })).rejects.toThrow("last valid day");
    await expect(addExemption(ctx, id, { type: "eu_citizen", country: null, from: "2026-01-02", to: "2026-01-01" })).rejects.toThrow("before the first day");
    await addExemption(ctx, id, { type: "eu_citizen", country: "DE", from: "2026-01-01", to: null });
    expect((await loadPerson(ctx, id)).exemptions[0]!.country).toBeNull();
  });
});

describe("crew", () => {
  it("never shows an unsure or other-rule person as clear", async () => {
    const ctx = await testWorkspace(db);
    const ids = await Promise.all((["unknown", "other_rule", "short_stay_visa"] as const).map((entryBasis) => addPerson(ctx, { ...rigger, displayName: entryBasis, entryBasis })));
    const results = evaluatePlan(await loadPlan(ctx, settings));
    expect(ids.map((id) => results.get(id)!.label)).toEqual(["check", "check", "check"]);
    await updatePerson(ctx, ids[2]!, { ...rigger, entryBasis: "short_stay_visa", visaDays: 30 });
    expect(evaluatePlan(await loadPlan(ctx, settings)).get(ids[2]!)!.headline).toContain("follow the visa sticker");
  });
  it("reuses a role whatever the capitals, and keeps people when a role goes", async () => {
    const ctx = await testWorkspace(db);
    const id = await addPerson(ctx, rigger);
    await addPerson(ctx, { ...rigger, role: "RIGGER" });
    await addPerson(ctx, { ...rigger, role: "Sound" });
    const roles = await listRoles(ctx);
    expect(roles.map((r) => [r.name, r.people])).toEqual([["Rigger", 2], ["Sound", 1]]);
    await expect(renameRole(ctx, roles[0]!.id, "sound")).rejects.toThrow("already a role");
    await deleteRole(ctx, roles[0]!.id);
    expect((await loadPerson(ctx, id)).role).toBeNull();
  });
  it("takes archived people off the plan and can bring them back", async () => {
    const ctx = await testWorkspace(db);
    const id = await addPerson(ctx, rigger);
    await setArchived(ctx, id, true);
    expect((await loadPlan(ctx, settings)).people).toEqual([]);
    await setArchived(ctx, id, false);
    expect((await loadPlan(ctx, settings)).people).toHaveLength(1);
  });
  it("changing the margin changes labels only", async () => {
    const ctx = await testWorkspace(db);
    const id = await withStays(ctx, [["FR", "2027-01-01", "2027-03-15"]]);
    const plan = await loadPlan(ctx, settings);
    const [a, b] = [5, 20].map((margin) => evaluatePlan({ ...plan, margin }).get(id)!);
    expect([a!.label, b!.label]).toEqual(["clear", "tight"]);
    const strip = (r: typeof a) => ({ ...r, label: 0, headline: 0 });
    expect(strip(a!)).toEqual(strip(b!));
  });
});

describe("another workspace", () => {
  it("gets not found for every read and write", async () => {
    const [a, b] = [await testWorkspace(db), await testWorkspace(db)];
    const id = await addPerson(a, rigger);
    const ex = await addExemption(a, id, { type: "residence_permit", country: "DE", from: "2026-01-01", to: "2027-01-01" });
    const mine = await addPerson(b, rigger);
    const roleId = (await listRoles(a))[0]!.id;
    const before = await db.query.people.findFirst({ where: eq(t.people.id, id) });
    const tries = [
      loadPerson(b, id), updatePerson(b, id, { ...rigger, displayName: "Taken" }), setArchived(b, id, true), deleteExemption(b, id, ex), deleteExemption(b, mine, ex),
      addExemption(b, id, { type: "eu_citizen", country: null, from: "2026-01-01", to: null }), renameRole(b, roleId, "X"), deleteRole(b, roleId),
    ];
    for (const attempt of tries) await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
    expect(await db.query.people.findFirst({ where: eq(t.people.id, id) })).toEqual(before);
    expect((await loadPerson(a, id)).exemptions).toHaveLength(1);
    expect((await loadPlan(b, settings)).people.map((p) => p.id)).toEqual([mine]);
  });
});
