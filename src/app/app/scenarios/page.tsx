import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, Submit } from "@/components/form/action-form";
import { LabelChip } from "@/components/label-chip";
import { ResultNotices } from "@/components/notices";
import { comparePlans, highestCount, type PersonLine } from "@/lib/plan";
import { planHref } from "@/lib/plan-href";
import { LIMIT } from "@/lib/rules";
import { requireWorkspace } from "@/lib/server";
import { loadPlans } from "@/lib/services/scenarios";
import { copyAction, deleteCopyAction, makeLiveAction } from "./actions";

export const metadata: Metadata = { title: "Scenarios" };

export default async function ScenariosPage() {
  const ctx = await requireWorkspace();
  const plans = await loadPlans(ctx, ctx);
  const copies = plans.slice(1);
  const { totals, lines } = comparePlans(plans);
  const different = lines.filter((l) => l.differs);
  const same = lines.filter((l) => !l.differs);

  const total = (label: string, key: keyof (typeof totals)[number]) => (
    <tr className="border-t border-line">
      <th scope="row">{label}</th>
      {totals.map((t, i) => <td key={plans[i]!.scenario.id} className={`text-xl font-semibold ${key === "over" && t.over ? "text-over" : ""}`}>{t[key]}<Change now={t[key]} live={totals[0]![key]} /></td>)}
    </tr>
  );
  const line = ({ person, results }: PersonLine) => (
    <tr key={person.id} className="border-t border-line">
      <th scope="row"><Link className="hover:underline" href={`/app/people/${person.id}`}>{person.name}</Link></th>
      {results.map((r, i) => {
        const count = highestCount(r);
        return (
          <td key={plans[i]!.scenario.id}>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="min-w-10 text-lg font-semibold">{count ?? <span className="text-base font-normal text-quiet">None</span>}</span>
              <LabelChip result={r} />
            </span>
          </td>
        );
      })}
    </tr>
  );
  return (
    <div className="px-4 py-6 sm:px-6">
      <h1>Scenarios</h1>
      <p className="mt-1 max-w-[70ch] text-quiet">Copy the plan, move jobs and swap people in the copy, then compare. The live plan does not change until you say so.</p>

      <section className="panel mt-5 max-w-5xl p-4 sm:p-5">
        <h2 className="mb-3">Make a copy</h2>
        <ActionForm action={copyAction} label="Make a copy">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem_auto] sm:items-start">
            <Field label="Name of the copy" name="name" maxLength={60} placeholder="Tour one week later" required />
            <Field as="select" label="Copy from" name="from">{plans.map((p) => <option key={p.scenario.id} value={p.scenario.id}>{p.scenario.name}</option>)}</Field>
            <Submit className="btn btn-main sm:mt-7">Make copy</Submit>
          </div>
        </ActionForm>
      </section>

      {copies.length === 0 ? <p className="mt-6">No copies yet. Once there is one, both plans are compared here.</p> : (
        <section className="mt-8 max-w-5xl">
          <h2 className="mb-3">Compare</h2>
          <div className="panel relative overflow-x-auto" tabIndex={0} role="region" aria-label="Comparison of plans">
            <table className="compare w-full text-left">
              <thead>
                <tr>
                  <td />
                  {plans.map(({ scenario }) => (
                    <th key={scenario.id} scope="col">
                      <span className="block text-lg leading-tight">{scenario.name}</span>
                      <Link className="link text-sm font-normal" href={planHref("/app", scenario)}>Open board<span className="sr-only"> of {scenario.name}</span></Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {total(`People over ${LIMIT} days`, "over")}
                {total("Days over, all people", "breachDays")}
                {total("People to check", "check")}
                {total("Places still open", "open")}
              </tbody>
              {different.length > 0 && (
                <tbody>
                  <tr className="compare-head"><th scope="colgroup" colSpan={plans.length + 1}>Different between plans</th></tr>
                  {different.map(line)}
                </tbody>
              )}
              {same.length > 0 && (
                <tbody>
                  <tr className="compare-head"><th scope="colgroup" colSpan={plans.length + 1}>The same in every plan</th></tr>
                  {same.map(line)}
                </tbody>
              )}
            </table>
          </div>
          <p className="mt-2 text-sm text-quiet">The number beside each person is their highest count on any day of stay from today on. “None” means no trips ahead.</p>
          <div className="mt-3"><ResultNotices exemptions={plans[0]!.people.some((p) => p.exemptions.length > 0)} /></div>

          <h2 className="mt-8 mb-3">Copies</h2>
          <ul className="panel divide-y divide-line">
            {copies.map(({ scenario }) => (
              <li key={scenario.id} className="px-4 py-3">
                <p className="text-lg font-medium">{scenario.name}</p>
                <div className="mt-1 space-y-2">
                  <details>
                    <summary className="link">Make this the live plan</summary>
                    <ActionForm action={makeLiveAction} className="mt-2 mb-3" label={`Make ${scenario.name} the live plan`}>
                      <input type="hidden" name="id" value={scenario.id} />
                      <p className="mb-3 max-w-[65ch]">Everyone&rsquo;s results, personal links and exports will use “{scenario.name}”. The plan that is live now stays here as a copy.</p>
                      <Submit>Make live</Submit>
                    </ActionForm>
                  </details>
                  <details>
                    <summary className="link">Delete this copy</summary>
                    <ActionForm action={deleteCopyAction} className="mt-2 mb-3" label={`Delete ${scenario.name}`}>
                      <input type="hidden" name="id" value={scenario.id} />
                      <p className="mb-3 max-w-[65ch]">Its jobs and crew lists go for good. The live plan and everyone&rsquo;s past trips stay.</p>
                      <Submit className="btn btn-danger">Delete copy</Submit>
                    </ActionForm>
                  </details>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Change({ now, live }: { now: number; live: number }) {
  if (now === live) return null;
  return <span className="ml-2 text-sm font-normal text-quiet">{Math.abs(now - live)} {now > live ? "more" : "fewer"}</span>;
}
