"use client";

import { useMemo, useState } from "react";
import { boardRange, jobLane, overFirst, sortedIds } from "@/components/board/board";
import { LabelChip } from "@/components/label-chip";
import { PrintButton, PrintNotices } from "@/components/print";
import { Timeline, TimelineLegend } from "@/components/timeline";
import { DateStepper } from "@/components/window-panel";
import { departures, evaluatePlan, jobEnd, jobStart, leaveText, segmentsOf, stayTitles, type Plan } from "@/lib/plan";
import { countryName, LIMIT, longDate, parseDay, rangeText, type Day } from "@/lib/rules";

/** The live plan on paper: the board for one date, then everyone, then the jobs. */
export function PlanSheet({ plan, name }: { plan: Plan; name: string }) {
  const results = useMemo(() => evaluatePlan(plan), [plan]);
  const over = useMemo(() => overFirst(plan, results), [plan, results]);
  const today = parseDay(plan.today);
  const [from, to] = useMemo(() => boardRange(plan), [plan]);
  const [day, setDay] = useState<Day>(Math.min(Math.max(over[0]?.day ?? today, from), to));
  const people = useMemo(() => {
    const byId = new Map(plan.people.map((p) => [p.id, p]));
    return sortedIds(plan, results, "problems").map((id) => byId.get(id)!);
  }, [plan, results]);
  const role = new Map(plan.roles.map((r) => [r.id, r.name]));
  const nameOf = new Map(plan.people.map((p) => [p.id, p.name]));
  return (
    <article>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1>{name}</h1>
          <p className="mt-1 text-lg">
            {over.length === 0 ? `Nobody goes over ${LIMIT} days on these dates.` : `${over.length} of ${plan.people.length} ${over.length === 1 ? "goes" : "go"} over ${LIMIT} days. First is ${over[0]!.person.name}, on ${longDate(over[0]!.day)}.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 print:hidden">
          <DateStepper day={day} onDay={setDay} min={from} max={to} />
          <PrintButton />
        </div>
      </div>
      <p className="mt-3 mb-2">Days used on {longDate(day)}, counted from the dates between the two black lines.</p>
      {plan.people.length > 0 && (
        <Timeline
          label="Planning board" from={from} to={to} asOf={today} day={day} onDay={setDay} minDayWidth={2} cyprusJoins={plan.config.cyprusJoins} jobs={jobLane(plan, from)}
          rows={people.map((p) => ({ id: p.id, name: p.name, sub: role.get(p.roleId ?? ""), result: results.get(p.id)!, titles: stayTitles(p, plan.jobs) }))}
        />
      )}
      <div className="mt-3"><TimelineLegend /></div>

      <div className="relative overflow-x-auto print:overflow-visible" tabIndex={0} role="region" aria-label="Board">
        <table className="sheet mt-8 min-w-[44rem] break-before-page print:mt-0 print:min-w-0">
          <caption>Everyone</caption>
          <thead><tr><th>Name</th><th>Result</th><th>Must leave by</th><th>To check</th></tr></thead>
          <tbody>
            {people.map((p) => {
              const r = results.get(p.id)!;
              return (
                <tr key={p.id}>
                  <td><span className="font-medium">{p.name}</span><span className="block text-sm text-quiet">{role.get(p.roleId ?? "") ?? "No role"}</span></td>
                  <td>
                    <LabelChip result={r} />
                    {r.firstBreach && <span className="mt-1 block text-sm">First day over: {longDate(r.firstBreach.day)}</span>}
                  </td>
                  <td>{departures(p, plan.jobs, r, today).map((d) => <span key={`${d.area}${d.from}`} className="block"><span className="font-medium">{leaveText(d)}</span> <span className="text-sm text-quiet">{d.titles.join(", ") || rangeText(d.from, d.to)}</span></span>)}</td>
                  <td className="text-sm">{r.checks.map((c) => <span key={c.code} className="block">{c.text}</span>)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {plan.jobs.length > 0 && (
          <table className="sheet mt-8 min-w-[44rem] print:min-w-0">
            <caption>Jobs</caption>
            <thead><tr><th>Job</th><th>Where</th><th>Crew</th></tr></thead>
            <tbody>
              {plan.jobs.map((j) => (
                <tr key={j.id}>
                  <td><span className="font-medium">{j.name}</span><span className="block text-sm text-quiet">{rangeText(parseDay(jobStart(j)), parseDay(jobEnd(j)))}, {j.status}</span></td>
                  <td>{j.legs.map((l, i) => <span key={i} className="block">{countryName(l.country)} <span className="text-sm text-quiet">{rangeText(parseDay(l.from), parseDay(l.to))}</span></span>)}</td>
                  <td>
                    {j.assignments.map((a) => {
                      const mine = segmentsOf(j.legs, a);
                      const whole = !a.arrive && !a.depart;
                      return <span key={a.id} className="block">{nameOf.get(a.personId)}{!whole && <span className="text-sm text-quiet"> {rangeText(parseDay(mine[0]!.from), parseDay(mine[mine.length - 1]!.to))}</span>}</span>;
                    })}
                    {j.assignments.length === 0 && "Nobody assigned yet"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <PrintNotices today={plan.today} exemptions={plan.people.some((p) => p.exemptions.length > 0)} />
    </article>
  );
}
