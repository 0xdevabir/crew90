"use client";

import Link from "next/link";
import { useMemo } from "react";
import { FixList } from "@/components/fix-list";
import { LabelChip } from "@/components/label-chip";
import { ResultNotices } from "@/components/notices";
import { WindowDetailTable } from "@/components/window-panel";
import { clashesOf, fixesFor, jobAddsBreach, jobEnd, jobsOf, jobStart, needsOf, segmentsOf, stayTitles, type Clash, type Edit, type Plan, type PlanJob, type PlanPerson } from "@/lib/plan";
import { planHref } from "@/lib/plan-href";
import { countryName, LABELS, LIMIT, longDate, maxStay, parseDay, rangeText, shortDate, type Day, type Include, type PersonResult } from "@/lib/rules";
import type { overFirst } from "./board";

export type PanelProps = {
  plan: Plan; results: Map<string, PersonResult>; day: Day; onDay: (d: Day) => void; onEdit: (edit: Edit) => void; links: boolean; include: Include;
};

const range = (from: string, to: string) => rangeText(parseDay(from), parseDay(to));

function clashText(clash: Clash, jobId?: string) {
  const other = clash.a.id === jobId ? clash.b : clash.a;
  const when = range(clash.from, clash.to);
  return jobId ? `Also on ${other.name}, ${when}` : `Double booked ${when}: ${clash.a.name} and ${clash.b.name}`;
}

/** The job whose days first take this person over, if a job does. */
export function causeOf(plan: Plan, person: PlanPerson, day: Day): PlanJob | undefined {
  return jobsOf(plan.jobs, person.id).find(({ job, assignment }) => !assignment.done
    && segmentsOf(job.legs, assignment).some((s) => parseDay(s.from) <= day && day <= parseDay(s.to)))?.job;
}

/** Suggestions for the first job that takes this person over. Works on every date in the plan, planned jobs included. */
export function PersonFixes({ plan, person, onEdit }: Pick<PanelProps, "plan" | "onEdit"> & { person: PlanPerson }) {
  const found = useMemo(() => {
    const cause = jobsOf(plan.jobs, person.id).sort((a, b) => (jobStart(a.job) < jobStart(b.job) ? -1 : 1)).find(({ job, assignment }) => jobAddsBreach(plan, job, assignment));
    return cause && { ...cause, fixes: fixesFor(plan, cause.job, cause.assignment) };
  }, [plan, person]);
  if (!found) return <p className="text-sm">No change to one job clears this. The days come from recorded stays, or from two jobs on the same dates.</p>;
  return (
    <FixList job={found.job} fixes={found.fixes} person={person} role={plan.roles.find((r) => r.id === person.roleId)?.name}
      apply={(edit, text, label) => <button type="button" className="btn btn-small shrink-0" aria-label={label} onClick={() => onEdit(edit)}>{text}</button>} />
  );
}

export function PersonPanel({ plan, results, day, person, onJob, onEdit, links }: PanelProps & { person: PlanPerson; onJob: (id: string) => void }) {
  const result = results.get(person.id)!;
  const role = plan.roles.find((r) => r.id === person.roleId)?.name;
  const clashes = clashesOf(plan.jobs, person.id);
  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-start justify-between gap-3">
          <h2>{links ? <Link className="hover:underline" href={`/app/people/${person.id}`}>{person.name}</Link> : person.name}</h2>
          <LabelChip result={result} />
        </div>
        {role && <p className="text-quiet">{role}</p>}
      </div>
      <div>
        <p className={`text-lg leading-snug font-medium ${result.label === "over" ? "text-over" : ""}`}>{result.headline}</p>
        {result.checks.length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{result.checks.map((c) => <li key={c.code}>{c.text}</li>)}</ul>}
        {clashes.map((c) => <p key={c.a.id + c.b.id} className="mt-1 text-sm font-medium">{clashText(c)}.</p>)}
      </div>
      {result.label === "over" && <PersonFixes plan={plan} person={person} onEdit={onEdit} />}
      <WindowDetailTable result={result} day={day} titles={stayTitles(person, plan.jobs)} />
      <StayFrom result={result} day={day} />
      <JobsOfPerson plan={plan} person={person} onJob={onJob} />
      <ResultNotices exemptions={person.exemptions.length > 0} />
      {links && <p><Link className="link" href={`/app/people/${person.id}`}>Every date for {person.name}</Link></p>}
    </div>
  );
}

function StayFrom({ result, day }: { result: PersonResult; day: Day }) {
  const { days, lastDay } = maxStay(result.presence, day);
  return (
    <p className="text-sm">
      <span className="font-medium">In Schengen from {shortDate(day)}: </span>
      {days === 0 || lastDay === null ? `no day possible without going over ${LIMIT} or breaking a later trip.` : <>up to {days} {days === 1 ? "day" : "days"} in a row, with {longDate(lastDay)} as the last day.</>}
    </p>
  );
}

export function JobsOfPerson({ plan, person, onJob }: { plan: Plan; person: PlanPerson; onJob?: (id: string) => void }) {
  const mine = jobsOf(plan.jobs, person.id);
  if (!mine.length) return <p className="text-sm text-quiet">Not on any job.</p>;
  return (
    <section>
      <h3>Jobs</h3>
      <ul className="mt-1 divide-y divide-line border-y border-line text-sm">
        {mine.map(({ job, assignment }) => {
          const parts = segmentsOf(job.legs, assignment);
          return (
            <li key={job.id} className="flex justify-between gap-3 py-1.5">
              {onJob ? <button type="button" className="link text-left" onClick={() => onJob(job.id)}>{job.name}</button> : <span className="font-medium">{job.name}</span>}
              <span className="shrink-0 text-quiet">{range(parts[0]!.from, parts[parts.length - 1]!.to)}{assignment.done ? ", done" : ""}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function JobPanel({ plan, results, job, moving, onMove, onPerson, links }: PanelProps & {
  job: PlanJob; moving: number; onMove: (days: number) => void; onPerson: (id: string) => void;
}) {
  const people = new Map(plan.people.map((p) => [p.id, p]));
  const fixed = job.assignments.some((a) => a.done);
  const crew = job.assignments.map((a) => ({ a, person: people.get(a.personId)!, result: results.get(a.personId)! }))
    .sort((x, y) => LABELS.indexOf(x.result.label) - LABELS.indexOf(y.result.label) || x.person.name.localeCompare(y.person.name));
  const needs = needsOf(plan, job);
  const step = (n: number, text: string, label: string) => <button type="button" className="btn btn-small flex-1" onClick={() => onMove(n)} aria-label={`${text}, ${label}`}>{text}</button>;
  return (
    <div className="space-y-4">
      <div>
        <h2>{links ? <Link className="hover:underline" href={`/app/jobs/${job.id}`}>{job.name}</Link> : job.name}</h2>
        <p className="mt-0.5 text-lg font-medium">{range(jobStart(job), jobEnd(job))}</p>
        <p className="text-sm text-quiet">
          {moving ? `Trying ${Math.abs(moving)} ${Math.abs(moving) === 1 ? "day" : "days"} ${moving > 0 ? "later" : "earlier"}` : job.status === "confirmed" ? "Confirmed" : "Planned"}
        </p>
      </div>
      <ul className="text-sm">
        {job.legs.map((l, i) => <li key={i} className="flex justify-between gap-3"><span>{countryName(l.country)}</span><span className="text-quiet">{range(l.from, l.to)}</span></li>)}
      </ul>
      {fixed ? <p className="text-sm text-quiet">Actual dates are recorded, so this job stays where it is.</p> : (
        <div role="group" aria-label={`Move ${job.name}`}>
          <p className="mb-1 font-medium">Move the whole job</p>
          <div className="flex gap-1.5">
            {step(-7, "−7 days", "7 days earlier")}{step(-1, "−1", "1 day earlier")}{step(1, "+1", "1 day later")}{step(7, "+7 days", "7 days later")}
          </div>
          <p className="field-hint">Or drag its bar above the names. Labels change as you go.</p>
        </div>
      )}
      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h3>Crew</h3>
          {needs.length > 0 && <p className="text-sm text-quiet">{needs.map((n) => `${n.role} ${n.have} of ${n.quantity}`).join(", ")}</p>}
        </div>
        {crew.length === 0 ? <p className="mt-1 text-sm text-quiet">Nobody is on this job yet.</p> : (
          <ul className="mt-1 divide-y divide-line border-y border-line">
            {crew.map(({ a, person, result }) => {
              const clash = clashesOf(plan.jobs, person.id).find((c) => c.a.id === job.id || c.b.id === job.id);
              return (
                <li key={a.id}>
                  <button type="button" className="flex w-full items-center justify-between gap-3 py-1.5 text-left hover:bg-page" onClick={() => onPerson(person.id)}>
                    <span className="min-w-0"><span className="block truncate font-medium">{person.name}</span>{clash && <span className="block text-sm">{clashText(clash, job.id)}</span>}</span>
                    <LabelChip result={result} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <ResultNotices exemptions={crew.some((c) => c.person.exemptions.length > 0) && "several"} />
      {links && <p><Link className="link" href={`/app/jobs/${job.id}`}>Edit legs and crew</Link></p>}
    </div>
  );
}

export function Overview({ plan, results, over, onPerson, onJob, links }: PanelProps & {
  over: ReturnType<typeof overFirst>; onPerson: (id: string) => void; onJob: (id: string) => void;
}) {
  const checks = plan.people.filter((p) => results.get(p.id)!.label === "check");
  const open = plan.jobs.flatMap((job) => needsOf(plan, job).filter((n) => n.missing > 0).map((n) => ({ job, n })));
  return (
    <div className="space-y-5">
      <section>
        <h2>Who goes over</h2>
        {over.length === 0 ? <p className="mt-1 text-quiet">Nobody, on the dates entered.</p> : (
          <ol className="mt-2 divide-y divide-line border-y border-line">
            {over.map(({ person, day }) => {
              const job = causeOf(plan, person, day);
              return (
                <li key={person.id} className="py-2">
                  <button type="button" className="link font-medium" onClick={() => onPerson(person.id)}>{person.name}</button> on {longDate(day)}
                  {job && <span className="block text-sm text-quiet">During {job.name}</span>}
                </li>
              );
            })}
          </ol>
        )}
      </section>
      {checks.length > 0 && (
        <section>
          <h3>Needs checking</h3>
          <ul className="mt-1 text-sm">
            {checks.map((p) => <li key={p.id} className="py-0.5"><button type="button" className="link" onClick={() => onPerson(p.id)}>{p.name}</button>: {results.get(p.id)!.checks.map((c) => c.short).join("; ")}</li>)}
          </ul>
        </section>
      )}
      {open.length > 0 && (
        <section>
          <h3>Places still open</h3>
          <ul className="mt-1 text-sm">
            {open.map(({ job, n }) => <li key={job.id + n.roleId} className="py-0.5"><button type="button" className="link" onClick={() => onJob(job.id)}>{job.name}</button>: {n.missing} {n.role}</li>)}
          </ul>
        </section>
      )}
      {plan.jobs.length === 0 && <p>No jobs yet. {links && <><Link className="link" href={planHref("/app/jobs/new", plan.scenario)}>Add a job</Link> to see who can do it.</>}</p>}
      <p className="text-sm text-quiet">Choose a person or a job on the board to see the count behind it.</p>
      <ResultNotices exemptions={plan.people.some((p) => p.exemptions.length > 0) && "several"} />
    </div>
  );
}
