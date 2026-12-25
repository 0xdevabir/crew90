import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { t, type Db } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { hashToken } from "@/lib/id";
import { DEFAULT_CONFIG } from "@/lib/rules";
import { accept, countOpen, decline, openCorrections, suggest, travellerView, withdraw } from "@/lib/services/corrections";
import { createDemo } from "@/lib/services/demo";
import { addJob, assign, swap } from "@/lib/services/jobs";
import { cancelLink, createLink, currentLink, LINK_DAYS, openLink } from "@/lib/services/links";
import { addPerson, setArchived } from "@/lib/services/people";
import { loadPerson, loadPlan } from "@/lib/services/plan";
import { copyScenario, makeLive } from "@/lib/services/scenarios";
import { addStay, updateStay } from "@/lib/services/stays";
import { testDb, testWorkspace } from "./db";

let db: Db;
beforeAll(async () => { db = await testDb(); });
const today = "2027-08-01";
const settings = { today, margin: 5, config: DEFAULT_CONFIG };
const DAY = 24 * 3_600_000;

async function start() {
  const ctx = await testWorkspace(db);
  const add = (displayName: string) => addPerson(ctx, { displayName, role: "Rigger", entryBasis: "visa_free", visaDays: null });
  const [mira, ade] = [await add("Mira"), await add("Ade Secret")];
  const stay = (personId: string, from: string, to: string | null, note = "Private note about Ade Secret") =>
    addStay(ctx, today, personId, { country: "FR", from, to, source: "estimate", note });
  const [mine, theirs] = [await stay(mira, "2027-05-01", "2027-05-10"), await stay(ade, "2027-06-01", "2027-06-10")];
  const jobId = await addJob(ctx, null, { name: "Autumn tour", status: "planned", note: "Ade Secret is late", needs: [], legs: [{ country: "DE", from: "2027-09-01", to: "2027-09-10", gapBefore: "stays" }] });
  const [place, otherPlace] = [await assign(ctx, jobId, mira), await assign(ctx, jobId, ade)];
  const view = () => travellerView(ctx, today, mira);
  const review = async () => (await openCorrections(ctx, settings)).people.flatMap((p) => p.items);
  const stays = async (id = mira) => (await loadPerson(ctx, id)).stays.map(({ country, from, to, source, note }) => `${country} ${from} ${to} ${source} ${note}`);
  return { ctx, mira, ade, mine, theirs, jobId, place, otherPlace, view, review, stays };
}
const FR = { country: "FR" as const, from: "2027-05-02", to: "2027-05-08" };

describe("personal links", () => {
  it("opens for its own person and is stored only as a hash", async () => {
    const { ctx, mira } = await start();
    const token = await createLink(ctx, mira);
    expect(await openLink(db, token)).toMatchObject({ personId: mira, ctx: { workspaceId: ctx.workspaceId } });
    const [row] = await db.select().from(t.personalLinks).where(eq(t.personalLinks.personId, mira));
    expect(row!.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(row)).not.toContain(token);
  });
  it("fails the same way when wrong, expired, replaced, cancelled or archived", async () => {
    const { ctx, mira, ade } = await start();
    const now = Date.now();
    const first = await createLink(ctx, mira, now);
    expect((await openLink(db, first, now + LINK_DAYS * DAY - 1)).personId).toBe(mira);
    const second = await createLink(ctx, mira, now);
    const cancelled = await createLink(ctx, ade, now);
    await cancelLink(ctx, ade);
    expect(await currentLink(ctx, ade)).toBeNull();
    const fails = async (token: string, at = now) => openLink(db, token, at).then(() => "opened", (e: Error) => `${e.constructor.name} ${e.message}`);
    const wrong = await fails("not-a-link");
    expect(wrong).toContain(NotFoundError.name);
    expect(await Promise.all([fails(first), fails(second, now + LINK_DAYS * DAY), fails(cancelled), fails("")])).toEqual([wrong, wrong, wrong, wrong]);
    await setArchived(ctx, mira, true);
    expect(await fails(second)).toBe(wrong);
  });
  it("another workspace cannot make, see or cancel a link", async () => {
    const { ctx, mira } = await start();
    const other = await testWorkspace(db);
    const token = await createLink(ctx, mira);
    for (const work of [createLink(other, mira), currentLink(other, mira), cancelLink(other, mira)]) await expect(work).rejects.toThrow(NotFoundError);
    expect((await openLink(db, token)).personId).toBe(mira);
  });
});

describe("what a traveller sees", () => {
  it("shows only their own trips and jobs, without notes or other names", async () => {
    const { view, theirs, otherPlace, ade } = await start();
    const seen = await view();
    expect(seen.stays.map((s) => s.from)).toEqual(["2027-05-01"]);
    expect(seen.jobs.map((j) => j.name)).toEqual(["Autumn tour"]);
    const text = JSON.stringify(seen);
    for (const secret of ["Secret", "note", "late", theirs, otherPlace, ade]) expect(text).not.toContain(secret);
  });
  it("cannot send anything about someone else's stay or job", async () => {
    const { ctx, mira, theirs, otherPlace } = await start();
    const own = { arrive: "2027-09-02", depart: "2027-09-09" };
    for (const input of [
      { kind: "confirm", stayId: theirs }, { kind: "remove", stayId: theirs }, { kind: "change", stayId: theirs, dates: FR },
      { kind: "confirm", assignmentId: otherPlace }, { kind: "change", assignmentId: otherPlace, own },
    ] as const) await expect(suggest(ctx, today, mira, input)).rejects.toThrow(NotFoundError);
    expect(await countOpen(ctx)).toBe(0);
  });
});

describe("corrections", () => {
  it("change nothing until the planner accepts", async () => {
    const { ctx, mira, mine, place, review, stays, view } = await start();
    const before = await loadPlan(ctx, settings);
    await suggest(ctx, today, mira, { kind: "change", stayId: mine, dates: FR });
    await suggest(ctx, today, mira, { kind: "add", dates: { country: "ES", from: "2027-07-01", to: "2027-07-05" } });
    await suggest(ctx, today, mira, { kind: "change", assignmentId: place, own: { arrive: "2027-08-31", depart: "2027-09-10" } });
    expect(await loadPlan(ctx, settings)).toEqual(before);
    expect((await view()).stays[0]!.sent).toMatchObject({ kind: "change", status: "open" });

    const items = await review();
    expect(items).toHaveLength(3);
    // The days each answer would give: 7 + 10 job, 10 + 5 + 10, 10 + 11.
    expect(items.map((i) => i.after!.presence.schengen.days.size)).toEqual([17, 25, 21]);
    for (const { id } of items) await accept(ctx, today, id);
    expect(await stays()).toEqual(["FR 2027-05-02 2027-05-08 traveller_confirmed Private note about Ade Secret", "ES 2027-07-01 2027-07-05 traveller_confirmed "]);
    expect((await loadPerson(ctx, mira)).jobs[0]!.assignments[0]).toMatchObject({ arrive: "2027-08-31", depart: "2027-09-10" });
    expect(await countOpen(ctx)).toBe(0);
    expect((await view()).added).toMatchObject([{ status: "accepted" }]);
  });
  it("declining changes nothing and the traveller sees it", async () => {
    const { ctx, mira, mine, review, stays, view } = await start();
    const before = await stays();
    await suggest(ctx, today, mira, { kind: "remove", stayId: mine });
    const [item] = await review();
    await decline(ctx, item!.id);
    expect(await stays()).toEqual(before);
    expect((await view()).stays[0]!.sent).toMatchObject({ kind: "remove", status: "declined" });
    await accept(ctx, today, item!.id);
    expect(await stays()).toEqual(before);
  });
  it("accepting twice adds a trip once", async () => {
    const { ctx, mira, review, stays } = await start();
    await suggest(ctx, today, mira, { kind: "add", dates: { country: "ES", from: "2027-07-01", to: "2027-07-05" } });
    const [item] = await review();
    await Promise.all([accept(ctx, today, item!.id), accept(ctx, today, item!.id)]);
    expect((await stays()).filter((s) => s.startsWith("ES"))).toHaveLength(1);
  });
  it("the newest answer about the same dates replaces the earlier one, and can be taken back", async () => {
    const { ctx, mira, ade, mine, review } = await start();
    await suggest(ctx, today, mira, { kind: "confirm", stayId: mine });
    await suggest(ctx, today, mira, { kind: "change", stayId: mine, dates: FR });
    const items = await review();
    expect(items.map((i) => i.correction!.kind)).toEqual(["change"]);
    await withdraw(ctx, ade, items[0]!.id);
    expect(await countOpen(ctx)).toBe(1);
    await withdraw(ctx, mira, items[0]!.id);
    expect(await countOpen(ctx)).toBe(0);
  });
  it("a confirmation does not cover dates changed afterwards", async () => {
    const { ctx, mira, mine, review, stays, view } = await start();
    await suggest(ctx, today, mira, { kind: "confirm", stayId: mine });
    await updateStay(ctx, today, mira, mine, { ...FR, source: "ticket", note: "" });
    const [item] = await review();
    expect(item!.moved).toBe(true);
    await expect(accept(ctx, today, item!.id)).rejects.toThrow("changed after");
    expect(await stays()).toEqual(["FR 2027-05-02 2027-05-08 ticket "]);
    expect((await view()).stays[0]!.sent).toBeNull();
  });
  it("confirming a job that is over records its dates", async () => {
    const { ctx, mira, place, stays, view } = await start();
    const later = "2027-09-20";
    await suggest(ctx, later, mira, { kind: "confirm", assignmentId: place });
    const [item] = (await openCorrections(ctx, { ...settings, today: later })).people[0]!.items;
    await accept(ctx, later, item!.id);
    expect((await stays())[1]).toBe("DE 2027-09-01 2027-09-10 traveller_confirmed Autumn tour");
    expect((await view()).jobs).toEqual([]);
  });
  it("does not touch a place that went to someone else", async () => {
    const { ctx, mira, ade, place, otherPlace, review } = await start();
    await suggest(ctx, today, mira, { kind: "remove", assignmentId: place });
    await db.delete(t.assignments).where(eq(t.assignments.id, otherPlace));
    await swap(ctx, place, ade);
    const [item] = await review();
    expect(item).toMatchObject({ correction: null, after: null });
    await expect(accept(ctx, today, item!.id)).rejects.toThrow("no longer in the plan");
    expect((await loadPerson(ctx, ade)).jobs).toHaveLength(1);
  });
  it("finds the same job after a copy became the live plan", async () => {
    const { ctx, mira, place } = await start();
    await suggest(ctx, today, mira, { kind: "remove", assignmentId: place });
    await makeLive(ctx, today, await copyScenario(ctx, ctx.scenarioId, "Next"));
    const [item] = (await openCorrections(ctx, settings)).people[0]!.items;
    await accept(ctx, today, item!.id);
    expect((await loadPerson(ctx, mira)).jobs).toEqual([]);
  });
  it("refuses impossible dates and dates that are already there", async () => {
    const { ctx, mira, mine, place } = await start();
    const send = (input: Parameters<typeof suggest>[3]) => suggest(ctx, today, mira, input);
    await expect(send({ kind: "add", dates: { country: "ES", from: "2027-07-05", to: "2027-07-01" } })).rejects.toThrow();
    await expect(send({ kind: "add", dates: { country: "ES", from: "2027-09-05", to: null } })).rejects.toThrow("not started");
    await expect(send({ kind: "change", stayId: mine, dates: { ...FR, from: "2027-05-01", to: "2027-05-10" } })).rejects.toThrow("already recorded");
    await expect(send({ kind: "change", assignmentId: place, own: { arrive: "2027-10-01", depart: "2027-10-05" } })).rejects.toThrow("no day of this job");
    expect(await countOpen(ctx)).toBe(0);
  });
  it("another workspace cannot see or decide them", async () => {
    const { ctx, mira, mine, review } = await start();
    await suggest(ctx, today, mira, { kind: "remove", stayId: mine });
    const [item] = await review();
    const other = await testWorkspace(db);
    expect((await openCorrections(other, settings)).people).toEqual([]);
    for (const work of [accept(other, today, item!.id), decline(other, item!.id)]) await expect(work).rejects.toThrow(NotFoundError);
    expect(await countOpen(ctx)).toBe(1);
  });
});

it("the demo has three answers to review, and accepting Lina's clears her", async () => {
  const ctx = { db, ...(await createDemo(db, new Date("2026-12-25T12:00:00Z"))) };
  const { people } = await openCorrections(ctx, { ...settings, today: "2026-12-25" });
  expect(people.map((p) => [p.person.name, p.items[0]!.correction!.kind, p.items[0]!.after!.label])).toEqual([
    ["Dario Penn", "confirm", "clear"], ["Kit Marlow", "add", "clear"], ["Lina Forss", "change", "clear"],
  ]);
});
