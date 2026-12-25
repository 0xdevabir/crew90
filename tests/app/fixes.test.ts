import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { demoPlan } from "@/lib/demo/plan";
import { NotFoundError } from "@/lib/errors";
import {
  applyEdit, assignmentStays, breachKeys, clashesOf, crewMove, evaluatePlan, fixesFor, jobAddsBreach, newBreaches, oppositeOf, ownDatesFit, type Plan, type PlanJob,
} from "@/lib/plan";
import { addDays, DEFAULT_CONFIG, formatDay, parseDay, type CountryCode } from "@/lib/rules";
import { createDemo } from "@/lib/services/demo";
import { applyToPlan } from "@/lib/services/jobs";
import { loadPlan } from "@/lib/services/plan";
import { randomPerson, seeded, START } from "../rules/random";
import { testDb, testWorkspace } from "./db";

const TODAY = "2026-12-25";
const settings = { today: TODAY, margin: 5, config: DEFAULT_CONFIG };
let db: Db;
beforeAll(async () => { db = await testDb(); });

function conflict(plan: Plan) {
  const person = plan.people.find((p) => p.name === "Mira Sand")!;
  const job = plan.jobs.find((j) => j.name === "Winter arena tour")!;
  const assignment = job.assignments.find((a) => a.personId === person.id)!;
  return { person, job, assignment, fixes: fixesFor(plan, job, assignment) };
}

/** Dates that break after an edit and were fine before it, for anyone in the plan. */
function harm(before: Plan, after: Plan): string[] {
  const [a, b] = [evaluatePlan(before), evaluatePlan(after)];
  return before.people.flatMap((p) => newBreaches(a.get(p.id)!, b.get(p.id)!));
}

describe("the demo conflict", () => {
  const plan = demoPlan(TODAY);
  const { job, assignment, fixes, person } = conflict(plan);
  it("is caused by the arena tour", () => {
    expect(jobAddsBreach(plan, job, assignment)).toBe(true);
    expect(jobAddsBreach(plan, job, job.assignments.find((a) => a.personId === "juno")!)).toBe(false);
  });
  it("offers Ade and nobody who is busy, over or in another role", () => {
    expect(fixes.replacements.map((r) => r.person.name)).toEqual(["Ade Cole"]);
  });
  it("the last exit is one day before the first day over", () => {
    const first = evaluatePlan(plan).get(person.id)!.firstBreach!.day;
    expect(fixes.lastExit!.day).toBe(first - 1);
    expect(evaluatePlan(applyEdit(plan, fixes.lastExit!.edit)).get(person.id)!.label).toBe("tight");
  });
  it("finds a later start for one person and for the crew", () => {
    expect(fixes.personStart).toBeGreaterThan(parseDay(job.legs[0]!.from));
    expect(fixes.crewMove!.start).toBeGreaterThanOrEqual(fixes.personStart!);
    const moved = applyEdit(plan, fixes.crewMove!.edit);
    expect([...evaluatePlan(moved).values()].filter((r) => r.label === "over")).toEqual([]);
    expect(moved.people.flatMap((p) => clashesOf(moved.jobs, p.id))).toEqual([]);
  });
  it("every edit has an opposite", () => {
    for (const edit of [fixes.replacements[0]!.edit, fixes.lastExit!.edit, fixes.crewMove!.edit]) {
      expect(applyEdit(applyEdit(plan, edit), oppositeOf(plan, edit)!).jobs).toEqual(plan.jobs);
    }
  });
  it("is cleared by a swap that is saved", async () => {
    const { workspaceId } = await createDemo(db, new Date(`${TODAY}T12:00:00Z`));
    const ctx = { db, workspaceId };
    const saved = await loadPlan(ctx, settings);
    const { edit } = conflict(saved).fixes.replacements[0]!;
    const stranger = await testWorkspace(db);
    await expect(applyToPlan(stranger, edit)).rejects.toThrow(NotFoundError);
    await applyToPlan(ctx, edit);
    const after = await loadPlan(ctx, settings);
    expect([...evaluatePlan(after).values()].filter((r) => r.label === "over")).toEqual([]);
    await expect(applyToPlan(ctx, edit)).rejects.toThrow("already on this job");
  });
  it("cannot swap in a person from another workspace", async () => {
    const [a, b] = [await createDemo(db), await createDemo(db)];
    const [mine, theirs] = [await loadPlan({ db, ...a }, settings), await loadPlan({ db, ...b }, settings)];
    await expect(applyToPlan({ db, ...a }, { kind: "swap", assignmentId: mine.jobs[0]!.assignments[0]!.id, personId: theirs.people[0]!.id })).rejects.toThrow(NotFoundError);
  });
});

describe("when nothing fits", () => {
  it("says so for a job that is too long for anyone", () => {
    const plan = demoPlan(TODAY);
    const from = addDays(TODAY, 200);
    const long: PlanJob = {
      id: "long", name: "Residency", status: "planned", note: "", needs: [],
      legs: [{ country: "FR", from, to: addDays(from, 99), gapBefore: "stays" }],
      assignments: [{ id: "x", personId: "mira", arrive: null, depart: null, done: false }],
    };
    const crowded = { ...plan, jobs: [...plan.jobs, long] };
    const fixes = fixesFor(crowded, long, long.assignments[0]!);
    expect(fixes.replacements).toEqual([]);
    expect([fixes.personStart, fixes.crewMove]).toEqual([null, null]);
    expect(fixes.lastExit!.day - parseDay(from)).toBe(89);
  });
  it("does not move a job with recorded dates", () => {
    const plan = demoPlan(TODAY);
    const job = { ...plan.jobs[1]!, assignments: plan.jobs[1]!.assignments.map((a, i) => ({ ...a, done: i === 0 })) };
    expect(crewMove(plan, job)).toBeNull();
  });
});

describe("random plans", () => {
  const countries: CountryCode[] = ["DE", "FR", "GB", "CY", "NL"];
  function randomPlan(rand: () => number): Plan {
    const int = (n: number) => Math.floor(rand() * n);
    const people = Array.from({ length: 8 }, (_, i) => {
      const input = randomPerson(rand, 5);
      return {
        id: `p${i}`, name: `Person ${i}`, roleId: i % 2 ? "a" : "b", entryBasis: input.entryBasis, visaDays: null, exemptions: input.exemptions,
        stays: input.stays.map((s) => ({ id: `p${i}${s.id}`, country: s.country, from: s.from, to: s.to, estimated: false, note: "" })),
      };
    });
    const jobs = Array.from({ length: 4 }, (_, j): PlanJob => {
      let day = START + 100 + int(250);
      const legs = Array.from({ length: 1 + int(3) }, () => {
        const from = day;
        const to = from + int(35);
        day = to + int(6);
        return { country: countries[int(countries.length)]!, from: formatDay(from), to: formatDay(to), gapBefore: rand() < 0.5 ? "stays" as const : "leaves" as const };
      });
      return {
        id: `j${j}`, name: `Job ${j}`, status: "planned", note: "", needs: [], legs,
        assignments: people.filter(() => rand() < 0.35).map((p) => {
          const arrive = rand() < 0.2 ? addDays(legs[0]!.from, int(9) - 3) : null;
          return { id: `${j}${p.id}`, personId: p.id, arrive: arrive && ownDatesFit(legs, { arrive, depart: null }) ? arrive : null, depart: null, done: false };
        }),
      };
    });
    const config = { ...DEFAULT_CONFIG, permitOtherCountryDays: rand() < 0.3 ? "exclude" as const : "count" as const };
    return { today: formatDay(START + 90), margin: 5, config, scenario: { id: "s", name: "Live plan", isLive: true }, roles: [], people, jobs };
  }
  it("no suggestion creates a new breach on any date, and each last exit is the last one", () => {
    const seen = { replacements: 0, lastExit: 0, crewMove: 0 };
    for (let seed = 1; seed <= 150; seed++) {
      const plan = randomPlan(seeded(seed));
      for (const job of plan.jobs) {
        for (const assignment of job.assignments) {
          if (!jobAddsBreach(plan, job, assignment)) continue;
          const { replacements, lastExit, crewMove: move } = fixesFor(plan, job, assignment);
          for (const { edit, person } of replacements) {
            const after = applyEdit(plan, edit);
            expect(harm(plan, after), `seed ${seed}`).toEqual([]);
            expect(clashesOf(after.jobs, person.id).filter((c) => c.a.id === job.id || c.b.id === job.id), `seed ${seed}`).toEqual([]);
            seen.replacements++;
          }
          if (lastExit) {
            expect(harm(plan, applyEdit(plan, lastExit.edit)), `seed ${seed}`).toEqual([]);
            const next = assignmentStays(job, assignment).flatMap((s) => [parseDay(s.from), lastExit.day + 1].filter((d) => d > lastExit.day && d >= parseDay(s.from) && d <= parseDay(s.to!)));
            const later = applyEdit(plan, { kind: "dates", assignmentId: assignment.id, arrive: assignment.arrive, depart: formatDay(Math.min(...next)) });
            const gone = { ...plan, jobs: plan.jobs.map((j) => ({ ...j, assignments: j.assignments.filter((a) => a.id !== assignment.id) })) };
            // The added day either breaks a date that was fine, or is itself a day this person is already over on.
            const last = Math.min(...next);
            const alreadyOver = breachKeys(evaluatePlan(later).get(assignment.personId)!.presence).some((d) => d.slice(1) === String(last));
            expect(alreadyOver || harm(gone, later).length > 0, `seed ${seed}`).toBe(true);
            seen.lastExit++;
          }
          if (move) { expect(harm(plan, applyEdit(plan, move.edit)), `seed ${seed}`).toEqual([]); seen.crewMove++; }
        }
      }
    }
    for (const n of Object.values(seen)) expect(n).toBeGreaterThan(20);
  });
});
