import Link from "next/link";
import { planHref } from "@/lib/plan-href";

/** Says plainly that this is a copy, on every page that can change it. Nothing on the live plan. */
export function CopyBar({ scenario }: { scenario: { id: string; name: string; isLive: boolean } }) {
  if (scenario.isLive) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-1 border-2 border-dashed border-ink bg-panel px-4 py-2.5">
      <p className="mr-auto"><strong className="font-medium">Copy: {scenario.name}.</strong> Changes here do not touch the live plan.</p>
      <Link className="link" href={planHref("/app", scenario)}>Board</Link>
      <Link className="link" href={planHref("/app/jobs", scenario)}>Jobs</Link>
      <Link className="link" href="/app/scenarios">Compare</Link>
      <Link className="link" href="/app">Live plan</Link>
    </div>
  );
}
