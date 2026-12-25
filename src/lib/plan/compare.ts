import { LIMIT, type PersonResult } from "../rules";
import { evaluatePlan, openNeeds } from "./evaluate";
import type { Plan, PlanPerson } from "./types";

export type PersonLine = { person: PlanPerson; results: PersonResult[]; differs: boolean };
export type Comparison = {
  totals: { over: number; breachDays: number; check: number; open: number }[];
  /** People whose numbers are not the same in every plan come first. */
  lines: PersonLine[];
};

/** The highest count on any day of stay from today on. Null when no trip lies ahead. */
export const highestCount = (r: Pick<PersonResult, "spareDays">) => (r.spareDays === null ? null : LIMIT - r.spareDays);

/** All plans share the same people and stays; only jobs differ. */
export function comparePlans(plans: Plan[]): Comparison {
  const all = plans.map((p) => evaluatePlan(p));
  const lines = (plans[0]?.people ?? []).map((person): PersonLine => {
    const results = all.map((r) => r.get(person.id)!);
    const first = results[0]!;
    const differs = results.some((r) => r.label !== first.label || r.spareDays !== first.spareDays || r.breachDays !== first.breachDays || r.firstBreach?.day !== first.firstBreach?.day);
    return { person, results, differs };
  });
  return {
    totals: plans.map((plan, i) => {
      const results = [...all[i]!.values()];
      return {
        over: results.filter((r) => r.label === "over").length,
        breachDays: results.reduce((n, r) => n + r.breachDays, 0),
        check: results.filter((r) => r.label === "check").length,
        open: plan.jobs.reduce((n, job) => n + openNeeds(plan, job).reduce((m, x) => m + x.missing, 0), 0),
      };
    }),
    lines: [...lines.filter((l) => l.differs), ...lines.filter((l) => !l.differs)],
  };
}
