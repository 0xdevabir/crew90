import type { Metadata } from "next";
import Link from "next/link";
import { requireWorkspace } from "@/lib/server";
import { loadPlan } from "@/lib/services/plan";
import { PlanSheet } from "./plan-sheet";

export const metadata: Metadata = { title: "Print the plan" };

export default async function PrintPlanPage() {
  const ctx = await requireWorkspace();
  return (
    <div className="mx-auto max-w-[78rem] px-4 py-6 sm:px-6 print:max-w-none print:p-0">
      <style>{"@page { size: A4 landscape; margin: 11mm; }"}</style>
      <p className="mb-4 print:hidden"><Link className="link" href="/app">Board</Link></p>
      <PlanSheet plan={await loadPlan(ctx, ctx)} name={ctx.name} />
    </div>
  );
}
