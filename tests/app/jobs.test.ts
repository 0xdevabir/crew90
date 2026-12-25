import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { t, type Db } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { clashesOf, evaluatePlan, legsError, ownDatesFit, segmentsOf, wholeJob, type PlanLeg } from "@/lib/plan";
import { DEFAULT_CONFIG, longDate, parseDay, used } from "@/lib/rules";
import { addJob, assign, deleteJob, moveJob, recordActual, reopen, setOwnDates, unassign, updateJob, type JobInput } from "@/lib/services/jobs";
import { addPerson } from "@/lib/services/people";
import { loadPlan } from "@/lib/services/plan";
import { addStay } from "@/lib/services/stays";
import type { Ctx } from "@/lib/services/workspace";
import { testDb, testWorkspace } from "./db";

let db: Db;
beforeAll(async () => { db = await testDb(); });

const settings = { today: "2027-08-01", margin: 5, config: DEFAULT_CONFIG };
const leg = (country: PlanLeg["country"], from: string, to: string, gapBefore: PlanLeg["gapBefore"] = "stays"): PlanLeg => ({ country, from, to, gapBefore });
const e10 = [leg("FR", "2027-09-01", "2027-09-05"), leg("GB", "2027-09-05", "2027-09-08"), leg("DE", "2027-09-08", "2027-09-12")];
const job = (legs: PlanLeg[], more: Partial<JobInput> = {}): JobInput => ({ name: "Autumn tour", status: "planned", note: "", needs: [], ...more, legs });
const person = (ctx: Ctx, displayName = "Mira") => addPerson(ctx, { displayName, role: "Rigger", entryBasis: "visa_free", visaDays: null });

async function result(ctx: Ctx, id: string, today = settings.today) {
  return evaluatePlan(await loadPlan(ctx, { ...settings, today })).get(id)!;
}
const schengen = async (ctx: Ctx, id: string) => (await result(ctx, id)).presence.schengen.days.size;

describe("jobs to days", () => {
  it("E10 as a job gives 10 Schengen days", async () => {
    const ctx = await testWorkspace(db);
    const id = await person(ctx);
    await assign(ctx, await addJob(ctx, null, job(e10)), id);
    const { presence } = await result(ctx, id);
    expect(presence.schengen.days.size).toBe(10);
    expect(["2027-09-05", "2027-09-07", "2027-09-08", "2027-09-12"].map((d) => used(presence.schengen, parseDay(d)))).toEqual([5, 5, 6, 10]);
  });
  it("a gap marked stays counts and one marked leaves does not", async () => {
    const ctx = await testWorkspace(db);
    const id = await person(ctx);
    const legs = (gap: PlanLeg["gapBefore"]) => [leg("FR", "2027-09-01", "2027-09-05"), leg("DE", "2027-09-10", "2027-09-12", gap)];
    const jobId = await addJob(ctx, null, job(legs("stays")));
    await assign(ctx, jobId, id);
    expect(await schengen(ctx, id)).toBe(12);
    await updateJob(ctx, jobId, job(legs("leaves")));
    expect(await schengen(ctx, id)).toBe(8);
  });
  it("uses own arrival and departure dates", () => {
    const legs = [leg("FR", "2027-09-01", "2027-09-05"), leg("DE", "2027-09-10", "2027-09-12", "leaves")];
    const at = (arrive: string | null, depart: string | null) => segmentsOf(legs, { arrive, depart }).map((s) => `${s.country} ${s.from.slice(8)}-${s.to.slice(8)}`);
    expect(at(null, null)).toEqual(["FR 01-05", "DE 10-12"]);
    expect(at("2027-08-30", "2027-09-15")).toEqual(["FR 30-05", "DE 10-15"]);
    expect(at("2027-09-03", "2027-09-04")).toEqual(["FR 03-04"]);
    // Arriving in the days off means arriving early for the next leg; leaving in them means leaving late.
    expect(at("2027-09-08", null)).toEqual(["DE 08-12"]);
    expect(at(null, "2027-09-07")).toEqual(["FR 01-07"]);
    expect(ownDatesFit(legs, { arrive: "2027-09-13", depart: null })).toBe(false);
    expect(wholeJob([leg("FR", "2027-09-01", "2027-09-05"), leg("GB", "2027-09-08", "2027-09-09")])[0]!.to).toBe("2027-09-08");
  });
  it("names the leg that is wrong", () => {
    expect(legsError([])).toContain("at least one");
    expect(legsError([leg("FR", "2027-02-29", "2027-03-01")])).toContain("real first and last day");
    expect(legsError([leg("FR", "2027-03-02", "2027-03-01")])).toContain("ends before it starts");
    expect(legsError([leg("FR", "2027-03-01", "2027-03-05"), leg("DE", "2027-03-04", "2027-03-08")])).toContain("Leg 2 starts before leg 1 ends");
    expect(legsError([leg("FR", "2024-12-30", "2025-01-05")])).toContain("earliest date");
    expect(legsError(e10)).toBeNull();
  });
});

describe("assignments", () => {
  it("saves someone who goes over and marks the first date", async () => {
    const ctx = await testWorkspace(db);
    const id = await person(ctx);
    await addStay(ctx, settings.today, id, { country: "ES", from: "2027-04-20", to: "2027-07-14", source: "ticket", note: "" });
    await assign(ctx, await addJob(ctx, null, job(e10)), id);
    const r = await result(ctx, id);
    expect([r.label, r.headline]).toEqual(["over", `Over 90 days from ${longDate(parseDay("2027-09-05"))}`]);
  });
  it("warns about two jobs on one date, but not about a shared travel day", async () => {
    const ctx = await testWorkspace(db);
    const id = await person(ctx);
    const a = await addJob(ctx, null, job(e10));
    const b = await addJob(ctx, null, job([leg("IT", "2027-09-12", "2027-09-20")], { name: "Milan" }));
    for (const j of [a, b]) await assign(ctx, j, id);
    expect(clashesOf((await loadPlan(ctx, settings)).jobs, id)).toEqual([]);
    const before = await schengen(ctx, id);
    await updateJob(ctx, b, job([leg("IT", "2027-09-11", "2027-09-20")], { name: "Milan" }));
    expect(clashesOf((await loadPlan(ctx, settings)).jobs, id)).toMatchObject([{ a: { id: a }, b: { id: b }, from: "2027-09-11", to: "2027-09-12" }]);
    expect(await schengen(ctx, id)).toBe(before);
    await expect(assign(ctx, a, id)).rejects.toThrow("already on this job");
  });
  it("puts own dates back to the whole job when they no longer fit, and says so", async () => {
    const ctx = await testWorkspace(db);
    const id = await person(ctx);
    const jobId = await addJob(ctx, null, job(e10));
    const a = await assign(ctx, jobId, id);
    await expect(setOwnDates(ctx, a, "2027-10-01", null)).rejects.toThrow("no day of this job");
    await expect(setOwnDates(ctx, a, "2027-09-04", "2027-09-02")).rejects.toThrow("before the arrival");
    await setOwnDates(ctx, a, "2027-09-09", null);
    expect(await schengen(ctx, id)).toBe(4);
    expect(await updateJob(ctx, jobId, job([leg("FR", "2027-09-01", "2027-09-05")]))).toEqual({ reset: ["Mira"] });
    expect(await schengen(ctx, id)).toBe(5);
  });
  it("moves a job and everyone's own dates with it", async () => {
    const ctx = await testWorkspace(db);
    const id = await person(ctx);
    const jobId = await addJob(ctx, null, job(e10));
    await setOwnDates(ctx, await assign(ctx, jobId, id), "2027-09-02", null);
    await moveJob(ctx, jobId, 30);
    const [moved] = (await loadPlan(ctx, settings)).jobs;
    expect([moved!.legs[0]!.from, moved!.legs[2]!.to, moved!.assignments[0]!.arrive]).toEqual(["2027-10-01", "2027-10-12", "2027-10-02"]);
  });
});

describe("actual dates", () => {
  it("replace the planned ones, even when the trip was shorter, and can be undone", async () => {
    const ctx = await testWorkspace(db);
    const id = await person(ctx);
    const jobId = await addJob(ctx, null, job(e10));
    const a = await assign(ctx, jobId, id);
    await expect(recordActual(ctx, "2027-09-06", a, [{ country: "FR", from: "2027-09-01", to: "2027-09-12" }], "ticket")).rejects.toThrow("not over yet");
    await recordActual(ctx, "2027-09-20", a, [{ country: "FR", from: "2027-09-02", to: "2027-09-04" }], "passport_stamp");
    expect(await schengen(ctx, id)).toBe(3);
    await expect(unassign(ctx, a)).rejects.toThrow("Actual dates are recorded");
    await expect(moveJob(ctx, jobId, 1)).rejects.toThrow("cannot be moved");
    await reopen(ctx, a);
    expect(await schengen(ctx, id)).toBe(10);
    expect(await db.select().from(t.stays).where(eq(t.stays.personId, id))).toEqual([]);
  });
  it("keeps recorded stays when the job is deleted", async () => {
    const ctx = await testWorkspace(db);
    const id = await person(ctx);
    const jobId = await addJob(ctx, null, job(e10));
    await recordActual(ctx, "2027-09-20", await assign(ctx, jobId, id), [{ country: "FR", from: "2027-09-02", to: "2027-09-04" }], "passport_stamp");
    await deleteJob(ctx, jobId);
    expect(await schengen(ctx, id)).toBe(3);
  });
});

describe("role needs", () => {
  it("reuses roles by name and refuses the same role twice", async () => {
    const ctx = await testWorkspace(db);
    await person(ctx);
    await addJob(ctx, null, job(e10, { needs: [{ role: "rigger", quantity: 2 }, { role: "Sound", quantity: 1 }] }));
    const plan = await loadPlan(ctx, settings);
    expect(plan.jobs[0]!.needs.map((n) => [plan.roles.find((r) => r.id === n.roleId)!.name, n.quantity]).sort()).toEqual([["Rigger", 2], ["Sound", 1]]);
    await expect(addJob(ctx, null, job(e10, { needs: [{ role: "Sound", quantity: 1 }, { role: "sound", quantity: 1 }] }))).rejects.toThrow("listed twice");
  });
});

describe("another workspace", () => {
  it("cannot read or change jobs, or put its people on them", async () => {
    const [a, b] = [await testWorkspace(db), await testWorkspace(db)];
    const [mira, other] = [await person(a), await person(b, "Other")];
    const jobId = await addJob(a, null, job(e10));
    const mine = await addJob(b, null, job(e10));
    const as = await assign(a, jobId, mira);
    const before = (await loadPlan(a, settings)).jobs;
    for (const attempt of [
      updateJob(b, jobId, job(e10)), deleteJob(b, jobId), moveJob(b, jobId, 1), assign(b, jobId, other), assign(b, mine, mira), unassign(b, as),
      setOwnDates(b, as, "2027-09-02", null), recordActual(b, "2027-10-01", as, [], "ticket"), reopen(b, as), addJob(b, a.scenarioId, job(e10)), loadPlan(b, settings, a.scenarioId),
    ]) await expect(attempt).rejects.toBeInstanceOf(NotFoundError);
    expect((await loadPlan(a, settings)).jobs).toEqual(before);
    expect((await loadPlan(b, settings)).jobs[0]!.assignments).toEqual([]);
  });
});
