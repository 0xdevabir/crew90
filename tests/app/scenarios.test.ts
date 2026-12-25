import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { comparePlans, type Plan } from "@/lib/plan";
import { DEFAULT_CONFIG } from "@/lib/rules";
import { createDemo } from "@/lib/services/demo";
import { addJob, assign, deleteJob, moveJob, recordActual, reopen, setOwnDates, swap, unassign, updateJob } from "@/lib/services/jobs";
import { addPerson } from "@/lib/services/people";
import { loadPlan } from "@/lib/services/plan";
import { copyScenario, deleteCopy, loadPlans, makeLive } from "@/lib/services/scenarios";
import { testDb, testWorkspace } from "./db";

let db: Db;
beforeAll(async () => { db = await testDb(); });
const settings = { today: "2027-08-01", margin: 5, config: DEFAULT_CONFIG };

async function start() {
  const ctx = await testWorkspace(db);
  const [mira, ade] = await Promise.all(["Mira", "Ade"].map((displayName) => addPerson(ctx, { displayName, role: "Rigger", entryBasis: "visa_free", visaDays: null })));
  const input = { name: "Tour", status: "planned" as const, note: "Two legs", needs: [{ role: "Rigger", quantity: 2 }], legs: [
    { country: "FR" as const, from: "2027-06-01", to: "2027-06-10", gapBefore: "stays" as const }, { country: "DE" as const, from: "2027-06-15", to: "2027-06-20", gapBefore: "leaves" as const },
  ] };
  const jobId = await addJob(ctx, null, input);
  const place = await assign(ctx, jobId, mira!);
  await setOwnDates(ctx, place, "2027-05-30", null);
  const live = () => loadPlan(ctx, settings);
  const copy = (id: string) => loadPlan(ctx, settings, id);
  return { ctx, mira: mira!, ade: ade!, input, jobId, place, live, copy };
}
/** A plan without its ids, to compare content. */
const content = (plan: Plan) => plan.jobs.map((j) => ({ ...j, id: 0, assignments: j.assignments.map((a) => ({ ...a, id: 0 })) }));

describe("copies", () => {
  it("holds the same jobs with its own ids", async () => {
    const { ctx, live, copy } = await start();
    const id = await copyScenario(ctx, ctx.scenarioId, "What if");
    const [a, b] = [await live(), await copy(id)];
    expect(b.scenario).toEqual({ id, name: "What if", isLive: false });
    expect(content(b)).toEqual(content(a));
    expect(b.jobs[0]!.id).not.toBe(a.jobs[0]!.id);
    expect(b.jobs[0]!.assignments[0]!.id).not.toBe(a.jobs[0]!.assignments[0]!.id);
  });
  it("no edit to a copy changes the live plan", async () => {
    const { ctx, live, copy, ade, input } = await start();
    const before = await live();
    const id = await copyScenario(ctx, ctx.scenarioId, "What if");
    const job = async () => (await copy(id)).jobs.find((j) => j.name !== "Extra")!;
    const place = (await job()).assignments[0]!.id;
    const edits = [
      async () => moveJob(ctx, (await job()).id, 7),
      async () => swap(ctx, place, ade),
      async () => setOwnDates(ctx, place, null, "2027-06-12"),
      async () => updateJob(ctx, (await job()).id, { ...input, name: "Renamed", status: "confirmed", needs: [], legs: input.legs.slice(0, 1) }),
      async () => unassign(ctx, place),
      async () => addJob(ctx, id, { ...input, name: "Extra" }),
      async () => { await deleteJob(ctx, (await job()).id); },
      async () => deleteCopy(ctx, id),
    ];
    for (const edit of edits) {
      const old = JSON.stringify(await copy(id));
      await edit();
      expect(await live()).toEqual(before);
      if (edit !== edits.at(-1)) expect(JSON.stringify(await copy(id))).not.toBe(old);
    }
    await expect(copy(id)).rejects.toThrow(NotFoundError);
  });
  it("actual dates recorded in the live plan replace planned days in copies too", async () => {
    const { ctx, mira, place, live, copy } = await start();
    const first = await copyScenario(ctx, ctx.scenarioId, "One");
    const second = await copyScenario(ctx, first, "Copy of a copy");
    await expect(recordActual(ctx, settings.today, (await copy(first)).jobs[0]!.assignments[0]!.id, [], "ticket")).rejects.toThrow("live plan");
    await recordActual(ctx, settings.today, place, [{ country: "FR", from: "2027-06-01", to: "2027-06-03" }], "ticket");
    const days = (p: Plan) => comparePlans([p]).lines.find((l) => l.person.id === mira)!.results[0]!.presence.schengen.days.size;
    expect([await live(), await copy(first), await copy(second)].map(days)).toEqual([3, 3, 3]);
    await expect(reopen(ctx, (await copy(first)).jobs[0]!.assignments[0]!.id)).rejects.toThrow("live plan");

    // Still works after the copy became the live plan and the old plan was deleted.
    await makeLive(ctx, settings.today, second);
    await deleteCopy(ctx, ctx.scenarioId);
    await reopen(ctx, (await live()).jobs[0]!.assignments[0]!.id);
    expect([await live(), await copy(first)].map(days)).toEqual([18, 18]);
  });
  it("making a copy live keeps the old plan", async () => {
    const { ctx, live, copy } = await start();
    const id = await copyScenario(ctx, ctx.scenarioId, "What if");
    await moveJob(ctx, (await copy(id)).jobs[0]!.id, 7);
    const [was, next] = [content(await live()), content(await copy(id))];
    await makeLive(ctx, "2027-08-01", id);
    const now = await live();
    expect(now.scenario).toEqual({ id, name: "Live plan", isLive: true });
    expect(content(now)).toEqual(next);
    const old = await copy(ctx.scenarioId);
    expect(old.scenario).toEqual({ id: ctx.scenarioId, name: "Live plan until 1 Aug 2027", isLive: false });
    expect(content(old)).toEqual(was);
    await expect(deleteCopy(ctx, id)).rejects.toThrow("live plan");
  });
  it("another workspace cannot copy, open, delete or use a plan", async () => {
    const { ctx } = await start();
    const id = await copyScenario(ctx, ctx.scenarioId, "Mine");
    const other = await testWorkspace(db);
    for (const work of [copyScenario(other, id, "x"), loadPlan(other, settings, id), deleteCopy(other, id), makeLive(other, "2027-08-01", id)]) await expect(work).rejects.toThrow(NotFoundError);
    expect(await loadPlans(ctx, settings)).toHaveLength(2);
  });
  it("stops at eight copies", async () => {
    const { ctx } = await start();
    for (let i = 0; i < 8; i++) await copyScenario(ctx, ctx.scenarioId, `Copy ${i}`);
    await expect(copyScenario(ctx, ctx.scenarioId, "One more")).rejects.toThrow("8 copies");
  });
});

it("the demo copy shows the swap in the comparison", async () => {
  const now = new Date("2026-12-25T12:00:00Z");
  const ctx = { db, ...(await createDemo(db, now)) };
  const plans = await loadPlans(ctx, { today: "2026-12-25", margin: 5, config: DEFAULT_CONFIG });
  const { totals, lines } = comparePlans(plans);
  expect(plans.map((p) => p.scenario.name)).toEqual(["Live plan", "Ade covers the arena tour"]);
  expect(totals.map((t) => t.over)).toEqual([1, 0]);
  expect(totals[0]!.breachDays).toBeGreaterThan(0);
  expect(totals[1]!.breachDays).toBe(0);
  expect(lines.filter((l) => l.differs).map((l) => l.person.name)).toEqual(["Ade Cole", "Mira Sand"]);
});
