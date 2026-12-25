import type { IcsEvent } from "../ics";
import { ENTRY_BASIS_TEXT } from "../labels";
import { NOTICE_EXEMPTIONS_OUT, NOTICE_OFFICERS, NOTICE_WORK } from "../notice-text";
import { formatDay, leaveBy, LIMIT, longDate, parseDay, rangeText, type Day, type LeaveBy, type PersonResult } from "../rules";
import { evaluatePlan, stayTitles } from "./evaluate";
import type { Plan, PlanJob, PlanPerson } from "./types";

export const madeText = (today: string) => `Made ${longDate(parseDay(today))}, based on dates entered in Crew90.`;

export const outputNotices = (exemptions: boolean) => [NOTICE_OFFICERS, NOTICE_WORK, ...(exemptions ? [NOTICE_EXEMPTIONS_OUT] : [])];

/** One trip that is on now or still to come, with the last day that stays within the limit. */
export type Departure = LeaveBy & {
  titles: string[];
  /** Some of these days are planned, not confirmed. */
  planned: boolean;
};

export function departures(person: PlanPerson, jobs: PlanJob[], result: PersonResult, today: Day): Departure[] {
  const titles = stayTitles(person, jobs);
  return leaveBy(result.presence, today).map((run) => {
    const stays = result.presence.resolved.filter((s) => s.to >= run.from && s.from <= run.to);
    return { ...run, titles: [...new Set(stays.flatMap((s) => titles[s.stay.id] ?? []))], planned: stays.some((s) => s.stay.status === "planned") };
  });
}

/** What the date is called everywhere: on paper, in the CSV and in the calendar. */
export const leaveText = (d: Pick<Departure, "area" | "lastDay">) =>
  (d.lastDay === null ? `Over ${LIMIT} days from the first day` : longDate(d.lastDay)) + (d.area === "cyprus" ? " (Cyprus)" : "");

/** All-day "Must leave by" events. When something about the person needs checking, the title says so. */
export function leaveEvents(plan: Plan): IcsEvent[] {
  const results = evaluatePlan(plan);
  return plan.people.flatMap((person) => {
    const result = results.get(person.id)!;
    return departures(person, plan.jobs, result, parseDay(plan.today)).map((d) => {
      const where = d.area === "cyprus" ? "Cyprus" : "Schengen countries";
      const check = result.checks.length ? " (check first)" : "";
      const text = [
        d.lastDay === null
          ? `The first day of this trip is already over ${LIMIT} days.`
          : `The last day in ${where} within ${LIMIT} days on this trip, if no other dates change.`,
        `Trip entered: ${rangeText(d.from, d.to)}${d.titles.length ? ` (${d.titles.join(", ")})` : ""}${d.planned ? ", with days that are not confirmed" : ""}.`,
        ...result.checks.map((c) => `Check: ${c.text}`),
        madeText(plan.today), ...outputNotices(person.exemptions.length > 0),
      ].join("\n");
      return {
        uid: `${person.id}-${d.area}-${formatDay(d.from)}@crew90`, day: formatDay(d.lastDay ?? d.from), text,
        title: d.lastDay === null ? `Over ${LIMIT} days on entry${check}: ${person.name}` : `Must leave ${d.area === "cyprus" ? "Cyprus " : ""}by${check}: ${person.name}`,
      };
    });
  }).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

const RESULT_TEXT = { over: `Over ${LIMIT} days`, check: "Check", tight: "Tight", clear: "Clear" } as const;

/** One row for each person, then the date made and the notices. */
export function crewTable(plan: Plan): (string | number | null)[][] {
  const results = evaluatePlan(plan);
  const role = new Map(plan.roles.map((r) => [r.id, r.name]));
  return [
    ["Name", "Role", "Enters as", "Result", "First day over", "Spare days", "To check", "Must leave by"],
    ...plan.people.map((p) => {
      const r = results.get(p.id)!;
      return [
        p.name, role.get(p.roleId ?? "") ?? "", ENTRY_BASIS_TEXT[p.entryBasis], RESULT_TEXT[r.label], r.firstBreach && formatDay(r.firstBreach.day),
        r.spareDays, r.checks.map((c) => c.short).join("; "), departures(p, plan.jobs, r, parseDay(plan.today)).map(leaveText).join("; "),
      ];
    }),
    [],
    [madeText(plan.today)],
    ...outputNotices(plan.people.some((p) => p.exemptions.length > 0)).map((n) => [n]),
  ];
}
