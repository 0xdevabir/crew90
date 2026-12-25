import type { Metadata } from "next";
import Link from "next/link";
import { planHref, planParam, type PlanParams } from "@/lib/plan-href";
import { or404, requireWorkspace } from "@/lib/server";
import { ownScenario } from "@/lib/services/jobs";
import { listRoles } from "@/lib/services/people";
import { CopyBar } from "../../copy-bar";
import { JobForm } from "../job-form";

export const metadata: Metadata = { title: "New job" };

export default async function NewJobPage({ searchParams }: { searchParams: Promise<PlanParams> }) {
  const ctx = await requireWorkspace();
  const [scenario, roles] = await Promise.all([or404(ownScenario(ctx, planParam(await searchParams))), listRoles(ctx)]);
  return (
    <div className="max-w-4xl px-4 py-6 sm:px-6">
      <CopyBar scenario={scenario} />
      <p><Link className="link" href={planHref("/app/jobs", scenario)}>Jobs</Link></p>
      <h1 className="mt-1 mb-5">New job</h1>
      <section className="panel p-4 sm:p-6"><JobForm scenarioId={scenario.id} roles={roles.map((r) => r.name)} config={ctx.config} /></section>
    </div>
  );
}
