"use client";

import { useMemo, useState } from "react";
import { Timeline, TimelineLegend, type TimelineJob, type TimelineRow } from "@/components/timeline";
import { DateStepper } from "@/components/window-panel";
import {
  assignmentStays, evaluatePlan, findAssignment, jobEnd, jobsOf, jobStart, oppositeOf, shiftJob, stayTitles, wholeJob, type Edit, type Plan,
} from "@/lib/plan";
import { areaOn, LABELS, LIMIT, longDate, parseDay, WINDOW, type Day, type Include, type PersonResult } from "@/lib/rules";
import { JobPanel, Overview, PersonPanel } from "./panels";
import { PhoneList } from "./phone-list";

export type BoardProps = {
  plan: Plan;
  /** Saves the change. The plan passed back in should already include it. */
  onEdit: (edit: Edit) => void;
  error?: string | null;
  /** Links to the pages behind a person or a job. Left out on the landing page. */
  links?: boolean;
  heading?: "h1" | "h2";
};
export type Selection = { kind: "person" | "job"; id: string } | null;

const ZOOM: [string, number][] = [["Year", 1.7], ["Quarter", 6], ["Month", 16]];
const SORTS = { problems: "Problems first", name: "Name", role: "Role" } as const;
type Sort = keyof typeof SORTS;

export function sortedIds(plan: Plan, results: Map<string, PersonResult>, sort: Sort): string[] {
  const role = new Map(plan.roles.map((r) => [r.id, r.name]));
  const byName = [...plan.people].sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "role") byName.sort((a, b) => (role.get(a.roleId ?? "") ?? "\uffff").localeCompare(role.get(b.roleId ?? "") ?? "\uffff"));
  if (sort === "problems") {
    const rank = (id: string) => LABELS.indexOf(results.get(id)!.label);
    byName.sort((a, b) => rank(a.id) - rank(b.id) || (results.get(a.id)!.firstBreach?.day ?? 0) - (results.get(b.id)!.firstBreach?.day ?? 0));
  }
  return byName.map((p) => p.id);
}

/** From the start of the 180 days that end today until well after the last job. */
export function boardRange(plan: Plan): [Day, Day] {
  const today = parseDay(plan.today);
  return [today - WINDOW + 10, Math.max(today + 185, ...plan.jobs.map((j) => parseDay(jobEnd(j)) + 45))];
}

export const jobLane = (plan: Plan, from: Day): TimelineJob[] => plan.jobs.filter((j) => parseDay(jobEnd(j)) >= from).map((j) => ({
  id: j.id, name: j.name, status: j.status, from: parseDay(jobStart(j)), to: parseDay(jobEnd(j)), movable: !j.assignments.some((a) => a.done),
  parts: wholeJob(j.legs).map((s) => ({ from: parseDay(s.from), to: parseDay(s.to), counted: areaOn(s.country, parseDay(s.from), null) !== "none" })),
}));

/** The first people who go over, soonest first. */
export function overFirst(plan: Plan, results: Map<string, PersonResult>) {
  return plan.people.flatMap((person) => {
    const result = results.get(person.id)!;
    return result.firstBreach ? [{ person, result, day: result.firstBreach.day }] : [];
  }).sort((a, b) => a.day - b.day);
}

function describe(plan: Plan, edit: Edit): string {
  if (edit.kind === "move") {
    const n = Math.abs(edit.days);
    return `Moved ${plan.jobs.find((j) => j.id === edit.jobId)?.name} ${n} ${n === 1 ? "day" : "days"} ${edit.days > 0 ? "later" : "earlier"}.`;
  }
  const name = (id?: string) => plan.people.find((p) => p.id === id)?.name;
  const at = findAssignment(plan.jobs, edit.assignmentId);
  return edit.kind === "swap"
    ? `${name(edit.personId)} replaces ${name(at?.assignment.personId)} on ${at?.job.name}.`
    : `${name(at?.assignment.personId)} leaves ${at?.job.name} on ${edit.depart ? longDate(parseDay(edit.depart)) : "the last day"}.`;
}

export function Board({ plan: saved, onEdit, error, links = true, heading: Heading = "h1" }: BoardProps) {
  const [drag, setDrag] = useState<{ id: string; days: number } | null>(null);
  const [include, setInclude] = useState<Include>("all");
  const [zoom, setZoom] = useState(0);
  const [role, setRole] = useState("");
  const [undo, setUndo] = useState<{ back: Edit; text: string } | null>(null);
  const [sort, setSort] = useState<Sort>("problems");

  const plan = useMemo(() => (drag ? { ...saved, jobs: saved.jobs.map((j) => (j.id === drag.id ? shiftJob(j, drag.days) : j)) } : saved), [saved, drag]);
  const results = useMemo(() => evaluatePlan(plan, include), [plan, include]);
  const over = useMemo(() => overFirst(plan, results), [plan, results]);
  const today = parseDay(plan.today);

  const [selection, setSelection] = useState<Selection>(over[0] ? { kind: "person", id: over[0].person.id } : null);
  const [day, setDay] = useState<Day>(over[0]?.day ?? today);
  // The order only changes when asked, so rows stay put while dates are being tried.
  const [order, setOrder] = useState(() => sortedIds(plan, results, sort));

  const jobIds = plan.jobs.map((j) => j.id).join();
  // The ruler stays still while jobs are moved.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const [from, to] = useMemo(() => boardRange(saved), [jobIds, today]);
  const shownDay = Math.min(Math.max(day, from), to);

  const job = selection?.kind === "job" ? plan.jobs.find((j) => j.id === selection.id) : undefined;
  const person = selection?.kind === "person" ? plan.people.find((p) => p.id === selection.id) : undefined;
  const roleName = useMemo(() => new Map(plan.roles.map((r) => [r.id, r.name])), [plan.roles]);

  const rows = useMemo((): TimelineRow[] => {
    const people = new Map(plan.people.map((p) => [p.id, p]));
    const ids = [...order.filter((id) => people.has(id)), ...plan.people.map((p) => p.id).filter((id) => !order.includes(id))];
    return ids.map((id) => people.get(id)!).filter((p) => !role || p.roleId === role).map((p) => ({
      id: p.id, name: p.name, sub: roleName.get(p.roleId ?? ""), result: results.get(p.id)!, titles: stayTitles(p, plan.jobs),
      focus: job && new Set(jobsOf([job], p.id).flatMap((x) => assignmentStays(x.job, x.assignment).map((s) => s.id))),
    }));
  }, [plan, results, order, role, job, roleName]);

  const lane = useMemo(() => jobLane(plan, from), [plan, from]);

  const pickPerson = (id: string, at?: Day) => {
    setSelection({ kind: "person", id });
    const first = results.get(id)?.firstBreach?.day;
    if (at !== undefined) setDay(at);
    else if (first !== undefined) setDay(first);
  };
  const pickJob = (id: string) => {
    setSelection({ kind: "job", id });
    const j = plan.jobs.find((x) => x.id === id)!;
    const crew = new Set(j.assignments.map((a) => a.personId));
    setDay(over.find((o) => crew.has(o.person.id))?.day ?? parseDay(jobEnd(j)));
  };
  const change = (edit: Edit) => {
    onEdit(edit);
    const last = undo?.back;
    if (edit.kind === "move" && last?.kind === "move" && last.jobId === edit.jobId) {
      // Several small moves of one job are undone together.
      const days = edit.days - last.days;
      setUndo(days ? { back: { ...edit, days: -days }, text: describe(saved, { ...edit, days }) } : null);
      return;
    }
    const back = oppositeOf(saved, edit);
    setUndo(back && { back, text: describe(saved, edit) });
  };
  const move = (jobId: string, days: number) => { if (days) change({ kind: "move", jobId, days }); };
  const dragJob = (id: string, days: number, done: boolean) => {
    if (!done) { setDrag({ id, days }); if (job?.id !== id) setSelection({ kind: "job", id }); return; }
    setDrag(null);
    move(id, days);
  };

  const checks = plan.people.filter((p) => results.get(p.id)!.label === "check").length;
  const shared = { plan, results, day: shownDay, onDay: setDay, onEdit: change, links, include };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div aria-live="polite">
          <Heading className="text-3xl sm:text-4xl">
            {over.length === 0 ? `Nobody goes over ${LIMIT} days on these dates` : `${over.length} of ${plan.people.length} ${over.length === 1 ? "goes" : "go"} over ${LIMIT} days`}
          </Heading>
          <p className="mt-1 min-h-6 text-quiet">
            {over[0] && <>First is {over[0].person.name}, on {longDate(over[0].day)}. </>}
            {checks > 0 && <>{checks} {checks === 1 ? "person needs" : "people need"} checking. </>}
            {include === "confirmed" && <>Planned jobs are left out. </>}
          </p>
        </div>
        <Choice label="Count" value={include} onChange={(v) => setInclude(v as Include)} options={[["all", "All jobs"], ["confirmed", "Confirmed only"]]} />
      </div>

      <p role="status" className="mt-1 min-h-6">
        {error ? <span className="font-medium text-over">{error}</span> : undo && !drag && (
          <>{undo.text} <button type="button" className="link" onClick={() => { onEdit(undo.back); setUndo(null); }}>Undo</button></>
        )}
      </p>

      <div className="mt-2 md:hidden"><PhoneList {...shared} ids={rows.map((r) => r.id)} /></div>

      <div className="mt-2 hidden md:block">
        <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2">
          <DateStepper day={shownDay} onDay={setDay} min={from} max={to} id="board-date" />
          <Choice label="Show" value={String(zoom)} onChange={(v) => setZoom(Number(v))} options={ZOOM.map(([name], i) => [String(i), name])} />
          <label className="flex items-center gap-2">
            Order
            <select className="field min-h-9 w-auto py-0.5" value={sort} onChange={(e) => { const s = e.target.value as Sort; setSort(s); setOrder(sortedIds(plan, results, s)); }}>
              {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          {plan.roles.length > 1 && (
            <label className="flex items-center gap-2">
              Role
              <select className="field min-h-9 w-auto py-0.5" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="">All</option>
                {plan.roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
          )}
        </div>
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="min-w-0">
            <Timeline
              label="Planning board" className="max-h-[calc(100dvh-3rem)]" rows={rows} from={from} to={to} asOf={today} day={shownDay} onDay={setDay} minDayWidth={ZOOM[zoom]![1]}
              selected={person?.id} onSelect={(id, at) => pickPerson(id, at)} cyprusJoins={plan.config.cyprusJoins}
              jobs={lane} selectedJob={job?.id} onJob={pickJob} onDragJob={dragJob}
            />
            <div className="mt-3"><TimelineLegend /></div>
          </div>
          <aside aria-label="Details" className="panel p-4 xl:sticky xl:top-3 xl:max-h-[calc(100dvh-1.5rem)] xl:overflow-y-auto">
            {(person || job) && <button type="button" className="link mb-2 text-sm" onClick={() => setSelection(null)}>Back to overview</button>}
            {person ? <PersonPanel {...shared} person={person} onJob={pickJob} />
              : job ? <JobPanel {...shared} job={job} moving={drag?.id === job.id ? drag.days : 0} onMove={(days) => move(job.id, days)} onPerson={pickPerson} />
                : <Overview {...shared} over={over} onPerson={pickPerson} onJob={pickJob} />}
          </aside>
        </div>
      </div>
    </div>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-2">
      <span aria-hidden="true">{label}</span>
      <div className="flex">
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
            className="btn btn-small -ml-px first:ml-0 aria-pressed:relative aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">{text}</button>
        ))}
      </div>
    </div>
  );
}

