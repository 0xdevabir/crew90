import type { Metadata } from "next";
import Link from "next/link";
import { evaluatePlan, jobEnd, jobStart, openNeeds, waitingForActuals } from "@/lib/plan";
import { countryName, LIMIT, parseDay, rangeText } from "@/lib/rules";
import { planHref, planParam, type PlanParams } from "@/lib/plan-href";
import { or404, requireWorkspace } from "@/lib/server";
import { loadPlan } from "@/lib/services/plan";
import { CopyBar } from "../copy-bar";

export const metadata: Metadata = { title: "Jobs" };

export default async function JobsPage({ searchParams }: { searchParams: Promise<PlanParams> }) {
  const ctx = await requireWorkspace();
  const plan = await or404(loadPlan(ctx, ctx, planParam(await searchParams)));
  const newJob = planHref("/app/jobs/new", plan.scenario);
  const results = evaluatePlan(plan);
  const now = plan.jobs.filter((j) => jobEnd(j) >= plan.today);
  const past = plan.jobs.filter((j) => jobEnd(j) < plan.today).reverse();

  const list = (jobs: typeof now) => (
    <ul className="panel divide-y divide-line">
      {jobs.map((job) => {
        const over = job.assignments.filter((a) => !a.done && results.get(a.personId)?.label === "over").length;
        const open = openNeeds(plan, job);
        const waiting = waitingForActuals(job, plan.today).length;
        return (
          <li key={job.id}>
            <Link href={`/app/jobs/${job.id}`} className="grid gap-x-6 gap-y-1 px-4 py-3 hover:bg-page md:grid-cols-[13rem_minmax(0,1fr)_auto] md:items-baseline">
              <span className="font-head text-xl leading-tight font-semibold">{rangeText(parseDay(jobStart(job)), parseDay(jobEnd(job)))}</span>
              <span className="min-w-0">
                <span className="text-lg font-medium">{job.name}</span>
                <span className="block text-sm text-quiet">{job.legs.map((l) => countryName(l.country)).filter((c, i, all) => c !== all[i - 1]).join(", then ")}</span>
              </span>
              <span className="text-sm md:text-right">
                <span className="block">{job.status === "confirmed" ? "Confirmed" : "Planned"}, {job.assignments.length} {job.assignments.length === 1 ? "person" : "people"}</span>
                {over > 0 && <span className="block font-medium text-over">{over} over {LIMIT} days</span>}
                {open.length > 0 && <span className="block text-quiet">Still needs {open.map((n) => `${n.missing} ${n.role}`).join(", ")}</span>}
                {waiting > 0 && <span className="block text-check">Actual dates missing for {waiting}</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="px-4 py-6 sm:px-6">
      <CopyBar scenario={plan.scenario} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Jobs</h1>
        {plan.jobs.length > 0 && <Link className="btn btn-main" href={newJob}>New job</Link>}
      </div>
      <div className="mt-5 max-w-5xl space-y-8">
        {plan.jobs.length === 0 && (
          <section className="panel p-5">
            <h2>No jobs yet</h2>
            <p className="mt-2 mb-4 max-w-[60ch]">Add a job with its countries and dates, then put people on it. You see at once who goes over, and on which date.</p>
            <Link className="btn btn-main" href={newJob}>New job</Link>
          </section>
        )}
        {now.length > 0 && list(now)}
        {past.length > 0 && <section><h2 className="mb-3">Finished</h2>{list(past)}</section>}
      </div>
    </div>
  );
}
