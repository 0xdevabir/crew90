"use client";

import { useMemo, useState } from "react";
import { Timeline, TimelineLegend, type TimelineRow } from "@/components/timeline";
import { DateStepper, WindowDetailTable } from "@/components/window-panel";
import { evaluateOne, jobEnd, jobStart, personInput, stayTitles, type PlanJob, type PlanPerson, type PlanSettings } from "@/lib/plan";
import { parseDay, WINDOW } from "@/lib/rules";

/** The people on one job, with the days before it that still count. */
export function JobTimeline({ job, jobs, people, settings }: { job: PlanJob; jobs: PlanJob[]; people: PlanPerson[]; settings: PlanSettings }) {
  const rows = useMemo(() => people.map((p): TimelineRow => ({
    id: p.id, name: p.name, titles: stayTitles(p, jobs), result: evaluateOne(personInput(p, jobs), settings),
    focus: new Set(job.assignments.filter((a) => a.personId === p.id).flatMap((a) => job.legs.map((_, i) => `${a.id}:${i}`))),
  })), [people, jobs, job, settings]);
  const [start, end] = [parseDay(jobStart(job)), parseDay(jobEnd(job))];
  const [day, setDay] = useState(end);
  const [chosen, setChosen] = useState<string | null>(null);
  const [from, to] = [start - WINDOW, end + 21];
  const row = rows.find((r) => r.id === chosen);
  const shown = Math.min(Math.max(day, from), to);
  return (
    <>
      <div className="mb-3"><DateStepper day={shown} onDay={setDay} min={from} max={to} id="job-date" /></div>
      <Timeline
        label={`Crew on ${job.name}`} rows={rows} from={from} to={to} asOf={parseDay(settings.today)} day={shown} onDay={setDay}
        selected={chosen} onSelect={setChosen} cyprusJoins={settings.config.cyprusJoins} minDayWidth={2.6}
      />
      <div className="mt-3"><TimelineLegend /></div>
      {row && (
        <div className="mt-5 max-w-2xl">
          <h3 className="mb-2">{row.name}</h3>
          <WindowDetailTable result={row.result} day={shown} titles={row.titles} />
        </div>
      )}
    </>
  );
}
