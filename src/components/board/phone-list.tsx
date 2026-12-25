"use client";

import Link from "next/link";
import { useState } from "react";
import { DayLedger } from "@/components/day-ledger";
import { LabelChip } from "@/components/label-chip";
import { ResultNotices } from "@/components/notices";
import { DateStepper, WindowDetailTable } from "@/components/window-panel";
import { stayTitles, type PlanPerson } from "@/lib/plan";
import { parseDay, WINDOW } from "@/lib/rules";
import { JobsOfPerson, PersonFixes, type PanelProps } from "./panels";

/** The board on a phone: who has a problem and when, then that person's days from top to bottom. */
export function PhoneList({ ids, ...shared }: PanelProps & { ids: string[] }) {
  const { plan } = shared;
  const people = new Map(plan.people.map((p) => [p.id, p]));
  return (
    <>
      <ul className="panel divide-y divide-line">
        {ids.map((id) => <PhonePerson key={id} {...shared} person={people.get(id)!} />)}
      </ul>
      <div className="mt-4"><ResultNotices exemptions={ids.some((id) => people.get(id)!.exemptions.length > 0) && "several"} /></div>
    </>
  );
}

function PhonePerson({ plan, results, links, onEdit, person }: PanelProps & { person: PlanPerson }) {
  const result = results.get(person.id)!;
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const today = parseDay(plan.today);
  const day = chosen ?? result.firstBreach?.day ?? result.presence.present.last() ?? today;
  const titles = stayTitles(person, plan.jobs);
  const role = plan.roles.find((r) => r.id === person.roleId)?.name;
  return (
    <li>
      <details onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}>
        <summary className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2.5">
          <span className="min-w-0">
            <span className="block truncate text-lg leading-tight font-medium">{person.name}</span>
            {role && <span className="block truncate text-sm text-quiet">{role}</span>}
          </span>
          <LabelChip result={result} />
          {(result.label === "over" || result.label === "check") && (
            <span className={`col-span-2 text-sm ${result.label === "over" ? "font-medium text-over" : "text-check"}`}>{result.headline}</span>
          )}
        </summary>
        {open && (
          <div className="space-y-4 border-t border-dashed border-line px-3 pt-3 pb-5">
            {result.checks.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-sm">{result.checks.map((c) => <li key={c.code}>{c.text}</li>)}</ul>}
            {result.label === "over" && <PersonFixes plan={plan} person={person} onEdit={onEdit} />}
            <DateStepper day={day} onDay={setChosen} min={today - WINDOW} max={today + 2 * WINDOW} id={`phone-${person.id}`} />
            <WindowDetailTable result={result} day={day} titles={titles} />
            <JobsOfPerson plan={plan} person={person} />
            <div>
              <h3 className="mb-1">Day by day</h3>
              <DayLedger result={result} titles={titles} onDay={setChosen} />
            </div>
            {links && <p><Link className="link" href={`/app/people/${person.id}`}>Open {person.name}</Link></p>}
          </div>
        )}
      </details>
    </li>
  );
}
