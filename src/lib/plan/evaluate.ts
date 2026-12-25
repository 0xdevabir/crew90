import { evaluatePerson, parseDay, type Include, type PersonInput, type PersonResult } from "../rules";
import type { Plan, PlanPerson, PlanSettings } from "./types";

/** Recorded stays belong to the person and always count as actual. */
export function personInput(person: PlanPerson): PersonInput {
  return {
    entryBasis: person.entryBasis,
    visaDays: person.visaDays,
    stays: person.stays.map((s) => ({ ...s, status: "actual" as const })),
    exemptions: person.exemptions,
  };
}

export function evaluateOne(input: PersonInput, settings: PlanSettings, include: Include = "all"): PersonResult {
  return evaluatePerson(input, { asOf: parseDay(settings.today), include, config: settings.config, margin: settings.margin });
}

export function evaluatePlan(plan: Plan, include: Include = "all"): Map<string, PersonResult> {
  return new Map(plan.people.map((p) => [p.id, evaluateOne(personInput(p), plan, include)]));
}
