import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/form/action-form";
import { FixList } from "@/components/fix-list";
import { LabelChip } from "@/components/label-chip";
import { ResultNotices } from "@/components/notices";
import {
  clashesOf, evaluateOne, evaluatePlan, fixesFor, jobAddsBreach, jobEnd, jobStart, needsOf, personInput, segmentsOf, withPerson, type Clash, type Plan, type PlanJob, type PlanPerson,
} from "@/lib/plan";
import { LABELS, longDate, parseDay, rangeText } from "@/lib/rules";
import { planHref } from "@/lib/plan-href";
import { or404, requireWorkspace } from "@/lib/server";
import { ownJob } from "@/lib/services/jobs";
import { loadPlan } from "@/lib/services/plan";
import { CopyBar } from "../../copy-bar";
import { assignAction, deleteJobAction, editPlanAction } from "../actions";
import { JobForm } from "../job-form";
import { OwnDates, RecordActual, Remove, Reopen } from "./crew-forms";
import { JobTimeline } from "./job-timeline";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await or404(ownJob(await requireWorkspace(), (await params).id))).name };
}

const range = (from: string, to: string) => rangeText(parseDay(from), parseDay(to));

function clashText(clash: Clash, jobId: string) {
  const other = clash.a.id === jobId ? clash.b : clash.a;
  return `Also on ${other.name}, ${range(clash.from, clash.to)}.`;
}
const clashHere = (jobs: PlanJob[], personId: string, jobId: string) => clashesOf(jobs, personId).filter((c) => c.a.id === jobId || c.b.id === jobId);

/** Everyone not on the job yet, with the label they would have on it. The roles still missing come first. */
function candidates(plan: Plan, job: PlanJob) {
  const missing = new Set(needsOf(plan, job).filter((n) => n.missing).map((n) => n.roleId));
  const on = new Set(job.assignments.map((a) => a.personId));
  const rank = (c: { person: PlanPerson; result: ReturnType<typeof evaluateOne> }) =>
    (c.person.roleId && missing.has(c.person.roleId) ? 0 : 10) + (LABELS.length - LABELS.indexOf(c.result.label));
  return plan.people.filter((p) => !on.has(p.id)).map((person) => {
    const jobs = withPerson(plan.jobs, job.id, person.id);
    return { person, result: evaluateOne(personInput(person, jobs), plan), clashes: clashHere(jobs, person.id, job.id) };
  }).sort((a, b) => rank(a) - rank(b) || (b.result.spareDays ?? 0) - (a.result.spareDays ?? 0));
}

export default async function JobPage({ params }: Props) {
  const ctx = await requireWorkspace();
  const { id } = await params;
  const { scenarioId } = await or404(ownJob(ctx, id));
  const plan = await or404(loadPlan(ctx, ctx, scenarioId));
  const job = plan.jobs.find((j) => j.id === id)!;
  const results = evaluatePlan(plan);
  const people = new Map(plan.people.map((p) => [p.id, p]));
  const role = (p: PlanPerson) => plan.roles.find((r) => r.id === p.roleId)?.name ?? "No role";
  const needs = needsOf(plan, job);
  const crew = job.assignments.map((a) => ({ a, person: people.get(a.personId)!, result: results.get(a.personId)! }));
  const others = candidates(plan, job);
  const toFix = crew.filter(({ a, result }) => result.label === "over" && jobAddsBreach(plan, job, a));
  const settings = { today: plan.today, margin: plan.margin, config: plan.config };
  const started = jobStart(job) <= plan.today;
  return (
    <div className="px-4 py-6 sm:px-6">
      <CopyBar scenario={plan.scenario} />
      <p><Link className="link" href={planHref("/app/jobs", plan.scenario)}>Jobs</Link></p>
      <h1 className="mt-1">{job.name}</h1>
      <p className="mt-1 text-lg">{range(jobStart(job), jobEnd(job))}. {job.status === "confirmed" ? "Confirmed" : "Planned"}.</p>
      {job.note && <p className="mt-1 max-w-[70ch] whitespace-pre-line text-quiet">{job.note}</p>}

      <div className="mt-5 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_36rem]">
        <div className="min-w-0 space-y-6">
          <section className="panel p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2>Crew on this job</h2>
              {needs.length > 0 && (
                <ul className="flex flex-wrap gap-x-5">
                  {needs.map((n) => <li key={n.roleId} className={n.missing ? "font-medium" : "text-quiet"}>{n.role}: {n.have} of {n.quantity}</li>)}
                </ul>
              )}
            </div>
            {crew.length === 0 ? <p className="mt-1 text-quiet">Nobody yet. Add people from the list below.</p> : (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {crew.map(({ a, person, result }) => {
                  const mine = segmentsOf(job.legs, a);
                  const own = a.arrive || a.depart;
                  return (
                    <li key={a.id}>
                      <details>
                        <summary className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 py-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto]">
                          <span className="min-w-0">
                            <span className="block truncate text-lg leading-tight font-medium">{person.name}</span>
                            <span className="block truncate text-sm text-quiet">{role(person)}</span>
                          </span>
                          <span className="text-sm max-sm:col-span-2 max-sm:row-start-2">
                            <span className="block">{a.done ? "Actual dates recorded" : own ? range(mine[0]!.from, mine[mine.length - 1]!.to) : "Whole job"}</span>
                            {result.label === "over" && <span className="block font-medium text-over">{result.headline}</span>}
                            {result.label === "check" && <span className="block text-check">{result.headline}</span>}
                            {!a.done && clashHere(plan.jobs, person.id, job.id).map((c) => <span key={c.a.id + c.b.id} className="block font-medium">Double booked. {clashText(c, job.id)}</span>)}
                          </span>
                          <span className="flex flex-col items-end gap-1"><LabelChip result={result} /><span className="link text-sm">Change</span></span>
                        </summary>
                        <div className="space-y-5 border-t border-dashed border-line pt-4 pb-6">
                          {a.done ? (plan.scenario.isLive ? <Reopen id={a.id} /> : <p className="text-quiet">Actual dates were recorded in the live plan. Change them there.</p>) : (
                            <>
                              <OwnDates id={a.id} name={person.name} arrive={a.arrive} depart={a.depart} start={longDate(parseDay(jobStart(job)))} end={longDate(parseDay(jobEnd(job)))} />
                              {started && plan.scenario.isLive && (
                                <details open={mine.every((s) => s.to < plan.today)}>
                                  <summary className="btn">Record actual dates</summary>
                                  <div className="mt-3">
                                    <p className="mb-3 max-w-[60ch] text-quiet">When {person.name} is home, enter the real dates. They replace the planned ones in the count.</p>
                                    <RecordActual id={a.id} name={person.name} planned={mine} />
                                  </div>
                                </details>
                              )}
                              <Remove id={a.id} />
                            </>
                          )}
                          <p><Link className="link" href={`/app/people/${person.id}`}>See every date for {person.name}</Link></p>
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="mt-4"><ResultNotices exemptions={crew.some((c) => c.person.exemptions.length > 0)} /></div>
          </section>

          {toFix.length > 0 && (
            <section className="panel space-y-5 p-4 sm:p-5">
              <h2>Who goes over because of this job</h2>
              {toFix.map(({ a, person, result }) => (
                <div key={a.id}>
                  <p className="mb-2"><span className="font-medium">{person.name}.</span> {result.headline}</p>
                  <FixList job={job} person={person} role={plan.roles.find((r) => r.id === person.roleId)?.name} fixes={fixesFor(plan, job, a)}
                    apply={(edit, text, label) => (
                      <ActionForm action={editPlanAction} className="shrink-0">
                        <input type="hidden" name="edit" value={JSON.stringify(edit)} />
                        <Submit className="btn btn-small">{text}<span className="sr-only">. {label}</span></Submit>
                      </ActionForm>
                    )} />
                </div>
              ))}
            </section>
          )}

          {crew.length > 0 && (
            <section className="panel p-4 sm:p-5">
              <h2 className="mb-3">Their dates</h2>
              <JobTimeline job={job} jobs={plan.jobs} people={crew.map((c) => c.person)} settings={settings} />
            </section>
          )}

          <section className="panel p-4 sm:p-5">
            <h2>Add people</h2>
            <p className="mt-1 text-quiet">The label shows how each person would stand with this job added.</p>
            {others.length === 0 && <p className="mt-3">{plan.people.length ? "Everyone is on this job." : <>No crew yet. <Link className="link" href="/app/people">Add a person</Link> first.</>}</p>}
            {others.length > 0 && (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {others.map(({ person, result, clashes }) => (
                  <li key={person.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{person.name}</span>
                      <span className="block text-sm text-quiet">{role(person)}{clashes.length > 0 && <span className="text-ink">. {clashes.map((c) => clashText(c, job.id)).join(" ")}</span>}</span>
                    </span>
                    <LabelChip result={result} />
                    <ActionForm action={assignAction} label={`Add ${person.name}`}>
                      <input type="hidden" name="jobId" value={job.id} />
                      <input type="hidden" name="personId" value={person.id} />
                      <Submit className="btn btn-small">Add<span className="sr-only"> {person.name}</span></Submit>
                    </ActionForm>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="panel p-4 sm:p-5">
            <h2 className="mb-4">Job details</h2>
            <JobForm
              key={JSON.stringify(job.legs)} roles={plan.roles.map((r) => r.name)} config={plan.config}
              job={{ id: job.id, name: job.name, status: job.status, note: job.note, legs: job.legs, needs: needs.map((n) => ({ role: n.role, quantity: n.quantity })) }}
            />
          </section>
          <details className="panel p-4 sm:p-5">
            <summary className="link">Delete this job</summary>
            <ActionForm action={deleteJobAction} className="mt-3">
              <input type="hidden" name="id" value={job.id} />
              <p className="mb-3">Takes {job.name} off the plan for everyone. Actual dates already recorded stay with each person.</p>
              <Submit className="btn btn-danger">Delete job</Submit>
            </ActionForm>
          </details>
        </div>
      </div>
    </div>
  );
}
