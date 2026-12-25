"use client";

import { useId, useState } from "react";
import { ActionForm, Field, PartError, Submit } from "@/components/form/action-form";
import { gapDays, jobDays, legsError, type PlanLeg } from "@/lib/plan";
import { countryName, isCountryCode, tryParseDay, type RuleConfig } from "@/lib/rules";
import { saveJobAction } from "./actions";
import { DateRows, type DateRow } from "./date-rows";

export type JobDefaults = { id: string; name: string; status: "planned" | "confirmed"; note: string; legs: PlanLeg[]; needs: { role: string; quantity: number }[] };
type LegRow = DateRow & { gapBefore: PlanLeg["gapBefore"] };
type NeedRow = { key: number; role: string; quantity: string };

const newLeg = (key: number, before?: LegRow): LegRow => ({ key, country: "", from: before?.to ?? "", to: "", gapBefore: "stays" });

export function JobForm({ job, scenarioId, roles, config }: { job?: JobDefaults; scenarioId?: string; roles: string[]; config: RuleConfig }) {
  const id = useId();
  const [legs, setLegs] = useState<LegRow[]>(job ? job.legs.map((l, key) => ({ key, ...l })) : [newLeg(0)]);
  const [needs, setNeeds] = useState<NeedRow[]>(job ? job.needs.map((n, key) => ({ key, role: n.role, quantity: String(n.quantity) })) : []);
  const plain = legs.map(({ country, from, to, gapBefore }) => ({ country, from, to, gapBefore }));
  const days = legsError(plain) ? null : jobDays(plain as PlanLeg[], config);
  const setNeed = (i: number, part: Partial<NeedRow>) => setNeeds(needs.map((n, x) => (x === i ? { ...n, ...part } : n)));

  const gap = (leg: LegRow, i: number) => {
    const before = legs[i - 1];
    if (!before || tryParseDay(before.to) === null || tryParseDay(leg.from) === null) return null;
    const n = gapDays(before, leg);
    if (!n) return null;
    const place = isCountryCode(before.country) ? countryName(before.country) : "the country before";
    return (
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-l-4 border-line-strong bg-page py-2 pl-3 pr-2">
        <label htmlFor={`${id}g${leg.key}`}>{n === 1 ? "1 empty day" : `${n} empty days`} before this leg. The crew</label>
        <select id={`${id}g${leg.key}`} className="field w-auto" value={leg.gapBefore} onChange={(e) => setLegs(legs.map((l, x) => (x === i ? { ...l, gapBefore: e.target.value as LegRow["gapBefore"] } : l)))}>
          <option value="stays">stays in {place}</option>
          <option value="leaves">leaves and comes back</option>
        </select>
      </div>
    );
  };

  return (
    <ActionForm action={saveJobAction} className="space-y-6" label={job ? "Edit job" : "New job"}>
      {job && <input type="hidden" name="id" value={job.id} />}
      {scenarioId && <input type="hidden" name="scenarioId" value={scenarioId} />}
      <input type="hidden" name="legs" value={JSON.stringify(plain)} />
      <input type="hidden" name="needs" value={JSON.stringify(needs.map((n) => ({ role: n.role, quantity: Number(n.quantity) })))} />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <Field label="Job name" name="name" maxLength={80} defaultValue={job?.name} autoComplete="off" placeholder="Autumn tour, leg one" />
        <Field as="select" label="Status" name="status" defaultValue={job?.status ?? "planned"}>
          <option value="planned">Planned</option>
          <option value="confirmed">Confirmed</option>
        </Field>
      </div>

      <fieldset className="min-w-0">
        <legend className="font-head text-xl font-semibold">Where and when</legend>
        <p className="field-hint mb-3">One leg for each country, travel days included. Two legs can share the travel day.</p>
        <DateRows rows={legs} onRows={setLegs} make={newLeg} noun="Leg" between={gap} />
        <PartError name="legs" />
        <p className="mt-3" aria-live="polite">
          {days && (
            <>
              <strong className="font-medium">{days.total} {days.total === 1 ? "day" : "days"}</strong> in all, <strong className="font-medium">{days.schengen}</strong> of them Schengen days
              {days.cyprus > 0 && <> and <strong className="font-medium">{days.cyprus}</strong> counted for Cyprus</>}.
            </>
          )}
        </p>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="font-head text-xl font-semibold">Who is needed</legend>
        {needs.length === 0 && <p className="field-hint">Optional. Say how many people of each role this job needs, and Crew90 shows what is still open.</p>}
        <datalist id={`${id}r`}>{roles.map((r) => <option key={r} value={r} />)}</datalist>
        <ul className="mt-2 max-w-md space-y-2">
          {needs.map((n, i) => (
            <li key={n.key} className="grid grid-cols-[minmax(0,1fr)_5.5rem_2.75rem] items-end gap-3">
              <input aria-label={`Role ${i + 1}`} className="field" list={`${id}r`} maxLength={40} value={n.role} placeholder="Role" autoComplete="off" onChange={(e) => setNeed(i, { role: e.target.value })} />
              <input aria-label={`People needed for role ${i + 1}`} type="number" inputMode="numeric" min={1} max={99} className="field" value={n.quantity} onChange={(e) => setNeed(i, { quantity: e.target.value })} />
              <button type="button" className="btn px-0" aria-label={`Remove role ${i + 1}`} onClick={() => setNeeds(needs.filter((_, x) => x !== i))}>
                <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.75" /></svg>
              </button>
            </li>
          ))}
        </ul>
        <PartError name="needs" />
        <button type="button" className="btn btn-small mt-3" onClick={() => setNeeds([...needs, { key: Math.max(0, ...needs.map((n) => n.key)) + 1, role: "", quantity: "1" }])}>Add a role</button>
      </fieldset>

      <Field as="textarea" label="Note (optional)" name="note" maxLength={1000} defaultValue={job?.note} />
      <Submit>{job ? "Save job" : "Create job"}</Submit>
    </ActionForm>
  );
}

