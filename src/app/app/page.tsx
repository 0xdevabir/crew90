import type { Metadata } from "next";
import Link from "next/link";
import { planParam, type PlanParams } from "@/lib/plan-href";
import { or404, requireWorkspace } from "@/lib/server";
import { loadPlan } from "@/lib/services/plan";
import { CopyBar } from "./copy-bar";
import { LiveBoard } from "./live-board";

export const metadata: Metadata = { title: "Board" };

export default async function BoardPage({ searchParams }: { searchParams: Promise<PlanParams> }) {
  const ctx = await requireWorkspace();
  const plan = await or404(loadPlan(ctx, ctx, planParam(await searchParams)));
  return (
    <div className="px-4 py-6 sm:px-6">
      <CopyBar scenario={plan.scenario} />
      {plan.people.length > 0 ? <LiveBoard key={plan.scenario.id} plan={plan} /> : (
        <section className="panel max-w-2xl p-5">
          <h1>No crew yet</h1>
          <p className="mt-2 mb-4">Add a person or import a CSV with everyone&rsquo;s past trips. Then add a job, and the board shows who goes over and on which date.</p>
          <p className="flex flex-wrap gap-3">
            <Link className="btn btn-main" href="/app/people">Add a person</Link>
            <Link className="btn" href="/app/import">Import a CSV</Link>
          </p>
        </section>
      )}
    </div>
  );
}
