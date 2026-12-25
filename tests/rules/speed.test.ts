import { performance } from "node:perf_hooks";
import { expect, it } from "vitest";
import { evaluatePlan, type Plan } from "@/lib/plan";
import { addDays, DEFAULT_CONFIG } from "@/lib/rules";

/** 60 people, each with a year of past trips and a year of jobs. */
function bigPlan(): Plan {
  const start = "2026-04-12";
  const people = Array.from({ length: 60 }, (_, p) => ({
    id: `p${p}`, name: `Person ${p}`, roleId: null, entryBasis: "visa_free" as const, visaDays: null, exemptions: [],
    stays: Array.from({ length: 12 }, (_, i) => {
      const from = addDays(start, i * 22 + (p % 9));
      return { id: `s${p}-${i}`, country: i % 4 === 3 ? "GB" as const : "FR" as const, from, to: addDays(from, 6 + (p % 5)), estimated: false, note: "" };
    }),
  }));
  const jobs = Array.from({ length: 24 }, (_, j) => {
    const from = addDays("2027-01-05", j * 15);
    return {
      id: `j${j}`, name: `Job ${j}`, status: "planned" as const, note: "", needs: [],
      legs: [{ country: "DE" as const, from, to: addDays(from, 5), gapBefore: "stays" as const }, { country: "IT" as const, from: addDays(from, 6), to: addDays(from, 12), gapBefore: "stays" as const }],
      assignments: people.filter((_, p) => (p + j) % 3 !== 0).map((p) => ({ id: `${j}-${p.id}`, personId: p.id, arrive: null, depart: null, done: false })),
    };
  });
  return { today: "2027-01-01", margin: 5, config: DEFAULT_CONFIG, scenario: { id: "s", name: "Live plan", isLive: true }, roles: [], people, jobs };
}

it("evaluates 60 people over 12 months in under 300 ms", () => {
  const plan = bigPlan();
  evaluatePlan(plan);
  const times = Array.from({ length: 5 }, () => {
    const t = performance.now();
    expect(evaluatePlan(plan).size).toBe(60);
    return performance.now() - t;
  }).sort((a, b) => a - b);
  expect(times[2]).toBeLessThan(300);
});
