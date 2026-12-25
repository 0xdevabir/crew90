import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { t, type Db } from "@/lib/db";
import { demoPlan } from "@/lib/demo/plan";
import { clashesOf, evaluateOne, evaluatePlan, openNeeds, personInput, stayTitles, withPerson } from "@/lib/plan";
import { DEFAULT_CONFIG, parseDay } from "@/lib/rules";
import { createDemo } from "@/lib/services/demo";
import { loadPlan } from "@/lib/services/plan";
import { getWorkspace } from "@/lib/services/workspace";
import { testDb, testWorkspace } from "./db";

let db: Db;
beforeAll(async () => { db = await testDb(); });

describe.each(["2026-12-25", "2027-06-14", "2028-02-29"])("demo seeded on %s", (today) => {
  it("shows every situation the demo is for", async () => {
    const { workspaceId } = await createDemo(db, new Date(`${today}T12:00:00Z`));
    const plan = await loadPlan({ db, workspaceId }, { today, margin: 5, config: DEFAULT_CONFIG });
    const results = evaluatePlan(plan);
    const of = (name: string) => {
      const person = plan.people.find((p) => p.name === name)!;
      return { person, result: results.get(person.id)! };
    };
    expect([plan.people.length, plan.roles.length, plan.jobs.length]).toEqual([12, 4, 4]);
    expect(plan.people.every((p) => p.stays.length === 6)).toBe(true);
    expect(plan.jobs.some((j) => j.legs.some((l) => l.country === "GB"))).toBe(true);
    expect(plan.people.flatMap((p) => clashesOf(plan.jobs, p.id))).toEqual([]);
    expect(Object.fromEntries(plan.people.map((p) => [p.name, results.get(p.id)!.label]))).toEqual({
      "Mira Sand": "over", "Juno Hart": "tight", "Owen Slate": "check", "Lina Forss": "check", "Ade Cole": "clear", "Bea Quill": "clear",
      "Dario Penn": "clear", "Kit Marlow": "clear", "Noor Bell": "clear", "Petra Lund": "clear", "Sam Orchard": "clear", "Tomas Reel": "clear",
    });
    expect([...results.values()].flatMap((r) => r.checks.map((c) => c.code)).sort()).toEqual(["entry_unknown", "open_stay"]);

    // Mira goes over partway through the arena tour.
    const arena = plan.jobs.find((j) => j.name === "Winter arena tour")!;
    const first = of("Mira Sand").result.firstBreach!.day;
    expect(first).toBeGreaterThan(parseDay(arena.legs[0]!.from));
    expect(first).toBeLessThan(parseDay(arena.legs.at(-1)!.to));

    // Ade, a rigger who is free, could do it. Tomas could not.
    const tryOut = (name: string) => evaluateOne(personInput(of(name).person, withPerson(plan.jobs, arena.id, of(name).person.id)), plan).label;
    expect(tryOut("Ade Cole")).toBe("clear");
    expect(tryOut("Tomas Reel")).toBe("over");

    // Petra's German days are left out. Her French ones count.
    const petra = of("Petra Lund").result.presence;
    expect(petra.excluded.length).toBeGreaterThan(0);
    expect(petra.schengen.days.has(parseDay(arena.legs[1]!.from) + 1)).toBe(true);
    expect(petra.schengen.days.has(parseDay(arena.legs[0]!.from))).toBe(false);

    expect(of("Noor Bell").result.presence.cyprus.days.size).toBe(62);
    expect(openNeeds(plan, plan.jobs.find((j) => j.name === "Nordic club run")!).map((n) => `${n.role} ${n.missing}`)).toEqual(["Rigger 1"]);
    expect(Object.values(stayTitles(of("Mira Sand").person, plan.jobs))).toContain("Winter arena tour");

    // The landing page uses the same plan without a database.
    const plain = demoPlan(today);
    expect([...evaluatePlan(plain).values()].map((r) => r.headline)).toEqual([...results.values()].map((r) => r.headline));
  });
});

describe("demo workspaces", () => {
  it("gives each visitor a separate one, marked as a demo", async () => {
    const [a, b] = [await createDemo(db), await createDemo(db)];
    expect(a.workspaceId).not.toBe(b.workspaceId);
    expect((await getWorkspace({ db, workspaceId: a.workspaceId })).isDemo).toBe(true);
    const settings = { today: "2027-01-01", margin: 5, config: DEFAULT_CONFIG };
    const people = async (workspaceId: string) => (await loadPlan({ db, workspaceId }, settings)).people.map((p) => p.id);
    const other = new Set(await people(b.workspaceId));
    expect((await people(a.workspaceId)).some((id) => other.has(id))).toBe(false);
  });
  it("deletes demos older than a week and nothing else", async () => {
    const now = new Date();
    const old = new Date(now.getTime() - 8 * 24 * 3_600_000).toISOString();
    const [stale, fresh, real] = [await createDemo(db), await createDemo(db), await testWorkspace(db)];
    for (const id of [stale.workspaceId, real.workspaceId]) await db.update(t.workspaces).set({ createdAt: old }).where(eq(t.workspaces.id, id));
    await createDemo(db, now);
    const left = (await db.select({ id: t.workspaces.id }).from(t.workspaces)).map((w) => w.id);
    expect(left).not.toContain(stale.workspaceId);
    expect(left).toEqual(expect.arrayContaining([fresh.workspaceId, real.workspaceId]));
    expect(await db.select().from(t.people).where(eq(t.people.workspaceId, stale.workspaceId))).toEqual([]);
    expect(await db.query.users.findFirst({ where: eq(t.users.id, stale.userId) })).toBeUndefined();
  });
});
