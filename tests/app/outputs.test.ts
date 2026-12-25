import { getTableName, isTable } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { countAttempt, createSession } from "@/lib/auth/accounts";
import { parseCsv } from "@/lib/csv/parse";
import { writeCsv } from "@/lib/csv/write";
import { t, type Db } from "@/lib/db";
import { InputError, NotFoundError } from "@/lib/errors";
import { fold, writeIcs } from "@/lib/ics";
import { crewTable, leaveEvents, outputNotices } from "@/lib/plan";
import { DEFAULT_CONFIG } from "@/lib/rules";
import { suggest } from "@/lib/services/corrections";
import { createDemo } from "@/lib/services/demo";
import { addJob, assign } from "@/lib/services/jobs";
import { createLink } from "@/lib/services/links";
import { addExemption, addPerson, setArchived } from "@/lib/services/people";
import { loadPlan } from "@/lib/services/plan";
import { deleteOldStays, deletePerson, deleteWorkspace, exportPerson, exportWorkspace, oldStays } from "@/lib/services/privacy";
import { copyScenario } from "@/lib/services/scenarios";
import { addStay } from "@/lib/services/stays";
import { testDb, testWorkspace } from "./db";

let db: Db;
beforeAll(async () => { db = await testDb(); });
const today = "2027-08-01";
const settings = { today, margin: 5, config: DEFAULT_CONFIG };

const tables = Object.values(t).filter((x) => isTable(x));
const sizes = async () => Object.fromEntries(await Promise.all(tables.map(async (x) => [getTableName(x), (await db.select().from(x)).length] as const)));

async function start() {
  const ctx = await testWorkspace(db);
  const add = (displayName: string) => addPerson(ctx, { displayName, role: "Rigger", entryBasis: "visa_free", visaDays: null });
  const [mira, ade] = [await add("Mira, Jr."), await add("Ade Other")];
  for (const id of [mira, ade]) {
    await addStay(ctx, today, id, { country: "FR", from: "2026-05-01", to: "2026-05-10", source: "ticket", note: "" });
    await addStay(ctx, today, id, { country: "ES", from: "2027-06-01", to: "2027-06-10", source: "ticket", note: "=1+1" });
    await addExemption(ctx, id, { type: "other_flag", country: null, from: "2027-01-01", to: "2027-01-05" });
  }
  const jobId = await addJob(ctx, null, { name: "Autumn tour", status: "planned", note: "", needs: [{ role: "Rigger", quantity: 2 }], legs: [{ country: "DE", from: "2027-09-01", to: "2027-09-10", gapBefore: "stays" }] });
  const place = await assign(ctx, jobId, mira);
  await assign(ctx, jobId, ade);
  await copyScenario(ctx, ctx.scenarioId, "Copy");
  const token = await createLink(ctx, mira);
  await suggest(ctx, today, mira, { kind: "confirm", assignmentId: place });
  return { ctx, mira, ade, token };
}

describe("calendar", () => {
  const event = { uid: "a@crew90", title: "Must leave by: Mira", text: "One; two, three\\four\nfive", day: "2027-12-31" };
  const text = writeIcs("Plan", "About", [event], new Date("2027-08-01T10:20:30.400Z"));
  it("ends an all-day event on the next day", () => {
    expect(text).toContain("DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101\r\n");
    expect(text).toContain("DTSTAMP:20270801T102030Z\r\n");
  });
  it("escapes special characters and ends every line with CRLF", () => {
    expect(text).toContain("DESCRIPTION:One\\; two\\, three\\\\four\\nfive\r\n");
    expect(text.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  });
  it("folds long lines at 75 bytes without breaking a character", () => {
    const line = `SUMMARY:${"Zoë 🎪 Łódź ".repeat(30)}`;
    const parts = fold(line).split("\r\n");
    expect(parts.length).toBeGreaterThan(4);
    for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(line);
    expect(parts.slice(1).every((p) => p.startsWith(" "))).toBe(true);
  });
  it("has one event for each trip still to end, with the reasons to check, the date made and the notices", async () => {
    const { ctx, ade } = await start();
    await addExemption(ctx, ade, { type: "other_flag", country: null, from: "2027-09-01", to: "2027-09-02" });
    const events = leaveEvents(await loadPlan(ctx, settings));
    expect(events.map((e) => [e.title, e.day])).toEqual([
      ["Must leave by (check first): Ade Other", "2027-11-19"], ["Must leave by: Mira, Jr.", "2027-11-19"],
    ]);
    expect(events[0]!.text).toContain("Autumn tour");
    expect(events[0]!.text).toContain("not confirmed");
    for (const n of outputNotices(true)) expect(events[0]!.text).toContain(n);
    expect(events[0]!.text).toContain("Check: ");
    expect(events[1]!.text).not.toContain("Check: ");
    expect(events[0]!.text).toContain("Made 1 Aug 2027, based on dates entered in Crew90.");
    expect(new Set(events.map((e) => e.uid)).size).toBe(2);
  });
});

describe("CSV", () => {
  it("keeps cells from running as formulas and can be read back", () => {
    const rows = [["Name", "Note"], ["=HYPERLINK(1)", "+44"], ["-1", "@x"], ["\tx", "\rx"], ['Say "hi", ok', "two\nlines"]];
    const text = writeCsv(rows);
    expect(text.startsWith("\uFEFFName,Note\r\n'=HYPERLINK(1),'+44\r\n'-1,'@x\r\n")).toBe(true);
    const back = parseCsv(text).map((r) => r.cells);
    expect(back[4]).toEqual(rows[4]);
    for (const cell of back.flat()) expect(cell).not.toMatch(/^[=+\-@\t\r]/);
  });
  it("has one row for each person and says when it was made", async () => {
    const { ctx } = await start();
    const rows = crewTable(await loadPlan(ctx, settings));
    expect(rows[0]).toContain("Must leave by");
    expect(rows.slice(1, 3).map((r) => [r[0], r[1], r[3], r[5]])).toEqual([["Ade Other", "Rigger", "Clear", 70], ["Mira, Jr.", "Rigger", "Clear", 70]]);
    expect(rows.flat()).toContain("Made 1 Aug 2027, based on dates entered in Crew90.");
  });
});

describe("export", () => {
  it("has the whole workspace, archived people too, and no way into a link", async () => {
    const { ctx, ade, token } = await start();
    await setArchived(ctx, ade, true);
    const data = await exportWorkspace(ctx, today);
    const text = JSON.stringify(data);
    expect(data.people.map((p) => [p.name, p.stays.length, p.exemptions.length])).toEqual([["Ade Other", 2, 1], ["Mira, Jr.", 2, 1]]);
    expect(data.plans.map((p) => [p.name, p.live, p.jobs[0]!.crew.length])).toEqual([["Live plan", true, 2], ["Copy", false, 2]]);
    expect(data.people[1]!.corrections).toHaveLength(1);
    expect(data.people[1]!.personalLinks).toHaveLength(1);
    expect(text).not.toContain(token);
    expect(text).not.toMatch(/hash|password/i);
  });
  it("has one person without the others, and only for the owner", async () => {
    const { ctx, mira } = await start();
    const data = await exportPerson(ctx, today, mira);
    expect(data.person.name).toBe("Mira, Jr.");
    expect(data.jobs.map((j) => [j.plan, j.job, j.days.length])).toEqual([["Live plan", "Autumn tour", 1], ["Copy", "Autumn tour", 1]]);
    expect(JSON.stringify(data)).not.toContain("Ade");
    const other = await testWorkspace(db);
    await expect(exportPerson(other, today, mira)).rejects.toThrow(NotFoundError);
    expect((await exportWorkspace(other, today)).people).toEqual([]);
  });
});

describe("deleting", () => {
  it("removes a person from every table and leaves the others alone", async () => {
    const { ctx, mira, ade } = await start();
    const other = await testWorkspace(db);
    await expect(deletePerson(other, mira)).rejects.toThrow(NotFoundError);
    const before = await sizes();
    expect(await deletePerson(ctx, mira)).toBe("Mira, Jr.");
    const after = await sizes();
    const gone = Object.fromEntries(Object.keys(before).map((k) => [k, before[k]! - after[k]!]).filter(([, n]) => n));
    expect(gone).toEqual({ people: 1, stays: 2, exemptions: 1, assignments: 2, personal_links: 1, corrections: 1 });
    expect((await exportWorkspace(ctx, today)).people.map((p) => p.name)).toEqual(["Ade Other"]);
    await expect(exportPerson(ctx, today, mira)).rejects.toThrow(NotFoundError);
    expect((await exportPerson(ctx, today, ade)).jobs).toHaveLength(2);
  });
  it("leaves no rows behind when a workspace goes, and nothing else goes with it", async () => {
    const before = await sizes();
    const { ctx } = await start();
    await createSession(db, ctx.userId);
    const [user] = (await db.select().from(t.users)).filter((u) => u.id === ctx.userId);
    await countAttempt(db, `login:${user!.email}`, 10);
    const name = (await exportWorkspace(ctx, today)).workspace.name;
    await expect(deleteWorkspace(ctx, "something else")).rejects.toThrow(InputError);
    await deleteWorkspace(ctx, ` ${name} `);
    expect(await sizes()).toEqual(before);
  });
  it("also leaves nothing of a demo", async () => {
    const before = await sizes();
    const demo = await createDemo(db);
    await deleteWorkspace({ db, workspaceId: demo.workspaceId }, (await exportWorkspace({ db, workspaceId: demo.workspaceId }, today)).workspace.name);
    expect(await sizes()).toEqual(before);
  });
  it("clears only stays that ended more than 12 months ago, and no result from today on changes", async () => {
    const { ctx, mira, ade } = await start();
    const other = await start();
    await setArchived(ctx, ade, true);
    await addStay(ctx, today, mira, { country: "IT", from: "2026-07-20", to: "2026-08-01", source: "ticket", note: "" });
    expect(await oldStays(ctx, today)).toEqual([
      { personId: ade, name: "Ade Other", stays: 1, last: "2026-05-10" }, { personId: mira, name: "Mira, Jr.", stays: 1, last: "2026-05-10" },
    ]);
    const before = crewTable(await loadPlan(ctx, settings));
    expect(await deleteOldStays(ctx, today)).toBe(2);
    expect(await oldStays(ctx, today)).toEqual([]);
    expect(crewTable(await loadPlan(ctx, settings))).toEqual(before);
    expect(await oldStays(other.ctx, today)).toHaveLength(2);
  });
});
