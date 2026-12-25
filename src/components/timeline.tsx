"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Day, PersonResult } from "@/lib/rules";
import {
  areaOn, countryName, dayParts, LIMIT, longDate, MONTHS, parseDay, rangeText, shortDate, toRanges, used, WINDOW, windowStart,
} from "@/lib/rules";
import { Cross, LabelChip } from "./label-chip";

export type TimelineRow = {
  id: string;
  name: string;
  sub?: string;
  result: PersonResult;
  /** Extra text for a stay, such as the job name. */
  titles?: Record<string, string>;
  /** Stays to outline, for example those of the selected job. */
  focus?: ReadonlySet<string>;
};

/** A job in the lane above the people. */
export type TimelineJob = {
  id: string;
  name: string;
  status: "planned" | "confirmed";
  from: Day;
  to: Day;
  parts: { from: Day; to: Day; counted: boolean }[];
  /** False when real dates are recorded, so the job stays where it is. */
  movable: boolean;
};

type Props = {
  jobs?: TimelineJob[];
  selectedJob?: string | null;
  onJob?: (id: string) => void;
  /** Called while a job is dragged, and once with `done` when it is let go. */
  onDragJob?: (id: string, days: number, done: boolean) => void;
  rows: TimelineRow[];
  from: Day;
  to: Day;
  asOf: Day;
  day: Day;
  onDay: (day: Day) => void;
  selected?: string | null;
  onSelect?: (rowId: string, at?: Day) => void;
  cyprusJoins?: string | null;
  /** Pixels per day at least. The track grows to fill the space and scrolls when it cannot. */
  minDayWidth?: number;
  solo?: boolean;
  label: string;
  className?: string;
};

const KEYS: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -30, PageUp: 30 };

export function Timeline(props: Props) {
  const { rows, from, to, asOf, day, onDay, selected, onSelect, cyprusJoins = null, minDayWidth = 2, solo, label, className = "", jobs = [], selectedJob, onJob, onDragJob } = props;
  const total = to - from + 1;
  const scroller = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const pct = useCallback((n: number) => `${(n / total) * 100}%`, [total]);
  const clamp = useCallback((d: Day) => Math.min(Math.max(d, from), to), [from, to]);

  const dayAt = useCallback(
    (clientX: number) => {
      const box = ruler.current!.getBoundingClientRect();
      return clamp(from + Math.floor(((clientX - box.left) / box.width) * total));
    },
    [clamp, from, total],
  );

  // When the board is wider than the screen, start with the chosen day in view.
  useEffect(() => {
    const el = scroller.current;
    const track = ruler.current;
    if (!el || !track || el.scrollWidth <= el.clientWidth) return;
    const names = track.offsetLeft;
    const x = ((day - from + 1) / total) * track.offsetWidth;
    el.scrollLeft = Math.max(0, x - (el.clientWidth - names) * 0.72);
    // Only when the scale changes; following every step would fight with the user's own scrolling.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minDayWidth, from, to]);

  const drag = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      onDay(dayAt(e.clientX));
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) onDay(dayAt(e.clientX));
    },
  };

  const pick = useCallback((rowId: string, clientX: number) => { const at = dayAt(clientX); onDay(at); onSelect?.(rowId, at); }, [dayAt, onDay, onSelect]);
  const start = windowStart(day);
  const flip = day - from > total * 0.93;

  return (
    <div ref={scroller} className={`tl ${solo ? "tl-solo" : ""} ${className}`} role="group" aria-label={label} style={{ "--track-min": `${total * minDayWidth}px` } as React.CSSProperties}>
      <div className="tl-inner">
        <div className="tl-head">
          {!solo && (
            <div className="tl-corner flex items-end p-2.5 text-sm text-quiet">
              {rows.length} {rows.length === 1 ? "person" : "people"}
            </div>
          )}
          <div className="tl-ruler" ref={ruler} {...drag}>
            <Ruler from={from} to={to} wide={minDayWidth >= 5} />
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div className="tl-bracket" style={{ left: pct(start - from), width: pct(WINDOW) }}>
                <span className="tl-bracket-text">{WINDOW} days</span>
              </div>
            </div>
            <div
              className="tl-handle"
              style={{ left: `clamp(3rem, ${pct(day - from + 1)}, calc(100% - 3rem))` }}
              role="slider"
              tabIndex={0}
              aria-label="Date being counted"
              aria-valuemin={from}
              aria-valuemax={to}
              aria-valuenow={day}
              aria-valuetext={`${longDate(day)}, counting back to ${longDate(start)}`}
              onPointerDown={(e) => {
                // The label is wider than the edge it stands for, so keep the distance to it while dragging.
                e.stopPropagation();
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                e.currentTarget.dataset.grab = String(e.clientX);
                e.currentTarget.dataset.start = String(day);
              }}
              onPointerMove={(e) => {
                const el = e.currentTarget;
                if (!el.hasPointerCapture(e.pointerId)) return;
                const width = ruler.current!.getBoundingClientRect().width;
                onDay(clamp(Number(el.dataset.start) + Math.round(((e.clientX - Number(el.dataset.grab)) / width) * total)));
              }}
              onKeyDown={(e) => {
                const step = KEYS[e.key];
                const next = step ? clamp(day + step * (e.shiftKey ? 7 : 1)) : e.key === "Home" ? from : e.key === "End" ? to : null;
                if (next === null) return;
                e.preventDefault();
                onDay(next);
              }}
            >
              {shortDate(day)}
            </div>
          </div>
        </div>

        {jobs.length > 0 && (
          <JobLanes jobs={jobs} from={from} to={to} dayWidth={minDayWidth} selected={selectedJob} onJob={onJob} onDrag={onDragJob} />
        )}

        <div>
          {rows.map((row) => (
            <div key={row.id} className="tl-row" data-selected={selected === row.id}>
              {!solo && <NameCell row={row} selected={selected === row.id} onSelect={onSelect} />}
              <Track row={row} from={from} to={to} cyprusJoins={cyprusJoins} onPick={pick} />
              <Count row={row} day={day} left={(day - from + 1) / total} flip={flip} />
            </div>
          ))}
        </div>

        <div className="tl-layer" aria-hidden="true">
          <div className="tl-today" style={{ left: pct(asOf - from) }} />
          <div className="tl-scrim tl-scrim-before" style={{ width: pct(Math.max(0, start - from)) }} />
          <div className="tl-scrim tl-scrim-after" style={{ width: pct(Math.max(0, to - day)) }} />
          <div className="tl-edge" style={{ left: pct(start - from) }} />
          <div className="tl-edge" style={{ left: `calc(${pct(day - from + 1)} - 2px)` }} />
        </div>
      </div>
    </div>
  );
}

/** Jobs share a line when there is room for their names. */
function lanesOf(jobs: TimelineJob[], dayWidth: number): TimelineJob[][] {
  const lanes: { end: Day; jobs: TimelineJob[] }[] = [];
  for (const job of [...jobs].sort((a, b) => a.from - b.from)) {
    const end = Math.max(job.to, job.from + (job.name.length * 7.5 + 16) / dayWidth);
    const lane = lanes.find((l) => l.end < job.from);
    if (lane) { lane.jobs.push(job); lane.end = end; } else lanes.push({ end, jobs: [job] });
  }
  return lanes.map((l) => l.jobs);
}

function JobLanes({ jobs, from, to, dayWidth, selected, onJob, onDrag }: {
  jobs: TimelineJob[]; from: Day; to: Day; dayWidth: number; selected?: string | null; onJob?: (id: string) => void; onDrag?: Props["onDragJob"];
}) {
  const total = to - from + 1;
  const drag = useRef<{ x: number; days: number; moved: boolean; width: number } | null>(null);
  const suppressClick = useRef(false);
  const pct = (n: number) => `${(n / total) * 100}%`;
  // Lanes are kept while a job is dragged, so nothing jumps under the pointer.
  const key = jobs.map((j) => j.id).sort().join();
  const [lanes, setLanes] = useState(() => lanesOf(jobs, dayWidth).map((l) => l.map((j) => j.id)));
  const [laneKey, setLaneKey] = useState(`${key}|${dayWidth}`);
  const relane = () => setLanes(lanesOf(jobs, dayWidth).map((l) => l.map((j) => j.id)));
  if (laneKey !== `${key}|${dayWidth}`) { setLaneKey(`${key}|${dayWidth}`); relane(); }
  const byId = new Map(jobs.map((j) => [j.id, j]));

  return (
    <div className="border-b border-ink">
      {lanes.map((lane, i) => (
        <div key={i} className="tl-lane">
          <div className="tl-name text-sm text-quiet">{i === 0 ? `${jobs.length} ${jobs.length === 1 ? "job" : "jobs"}` : ""}</div>
          <div className="tl-track cursor-default">
            {lane.map((id) => byId.get(id)).filter((j) => j !== undefined).map((job) => {
              const late = job.from + (job.name.length * 7.5 + 16) / dayWidth > to;
              const at = Math.max(job.from, from);
              return (
                <button
                  key={job.id} type="button" className="tl-job" data-selected={selected === job.id} data-movable={job.movable && !!onDrag} data-late={late} aria-pressed={selected === job.id}
                  aria-label={`Job ${job.name}, ${rangeText(job.from, job.to)}, ${job.status}`}
                  title={`${job.name}, ${rangeText(job.from, job.to)}, ${job.status}${job.movable && onDrag ? ". Drag to try other dates." : ""}`}
                  style={{ left: pct(at - from), width: pct(job.to - at + 1) }}
                  onClick={() => { if (suppressClick.current) suppressClick.current = false; else onJob?.(job.id); }}
                  onPointerDown={(e) => {
                    suppressClick.current = false;
                    if (e.button !== 0 || e.pointerType === "touch" || !job.movable || !onDrag) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    drag.current = { x: e.clientX, days: 0, moved: false, width: e.currentTarget.parentElement!.getBoundingClientRect().width };
                  }}
                  onPointerMove={(e) => {
                    const d = drag.current;
                    if (!d) return;
                    if (!d.moved && Math.abs(e.clientX - d.x) < 4) return;
                    const days = Math.round(((e.clientX - d.x) / d.width) * total);
                    if (d.moved && days === d.days) return;
                    d.moved = true;
                    d.days = days;
                    onDrag!(job.id, days, false);
                  }}
                  onPointerUp={() => {
                    const d = drag.current;
                    drag.current = null;
                    if (!d?.moved) return;
                    suppressClick.current = true;
                    onDrag!(job.id, d.days, true);
                    relane();
                  }}
                  onPointerCancel={() => { if (drag.current?.moved) onDrag!(job.id, 0, true); drag.current = null; }}
                >
                  <span className="tl-job-name">{job.name}</span>
                  {job.parts.map((p, n) => (
                    <i key={n} className="tl-job-part" data-status={job.status} data-counted={p.counted}
                      style={{ left: `${((p.from - at) / (job.to - at + 1)) * 100}%`, width: `${((p.to - p.from + 1) / (job.to - at + 1)) * 100}%` }} />
                  ))}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function monthStarts(from: Day, to: Day): { day: Day; month: number; year: number; end: Day }[] {
  const out: { day: Day; month: number; year: number; end: Day }[] = [];
  for (let d = from; d <= to; d++) {
    const p = dayParts(d);
    if (d === from || p.date === 1) out.push({ day: d, month: p.month, year: p.year, end: to });
  }
  out.forEach((m, i) => (m.end = (out[i + 1]?.day ?? to + 1) - 1));
  return out;
}

const Ruler = memo(function Ruler({ from, to, wide }: { from: Day; to: Day; wide: boolean }) {
  const total = to - from + 1;
  const mondays: Day[] = [];
  for (let d = from; d <= to; d++) if (dayParts(d).weekday === 1) mondays.push(d);
  return (
    <div aria-hidden="true">
      {monthStarts(from, to).map((m) => (
        <div key={m.day} className="tl-month" style={{ left: `${((m.day - from) / total) * 100}%`, width: `${((m.end - m.day + 1) / total) * 100}%` }}>
          {MONTHS[m.month]} <small>{m.year}</small>
        </div>
      ))}
      {mondays.map((d) => (
        <div key={d} className="tl-week" style={{ left: `${((d - from) / total) * 100}%` }}>
          {wide && <span>{dayParts(d).date}</span>}
        </div>
      ))}
    </div>
  );
});

const NameCell = memo(function NameCell({ row, selected, onSelect }: { row: TimelineRow; selected: boolean; onSelect?: (id: string) => void }) {
  const inner = (
    <>
      <span className="min-w-0">
        <span className="block truncate font-medium">{row.name}</span>
        {row.sub && <span className="tl-sub block truncate text-sm">{row.sub}</span>}
      </span>
      <LabelChip result={row.result} />
    </>
  );
  if (!onSelect) return <div className="tl-name">{inner}</div>;
  return (
    <button type="button" className="tl-name" aria-pressed={selected} onClick={() => onSelect(row.id)}>
      {inner}
    </button>
  );
});

const STATUS_TEXT = { actual: "past or recorded", confirmed: "confirmed", planned: "planned" } as const;

const Track = memo(function Track({ row, from, to, cyprusJoins, onPick }: {
  row: TimelineRow; from: Day; to: Day; cyprusJoins: string | null; onPick: (id: string, x: number) => void;
}) {
  const total = to - from + 1;
  const place = (a: Day, b: Day) => ({ left: `${((a - from) / total) * 100}%`, width: `${((b - a + 1) / total) * 100}%` });
  const { presence, areas } = row.result;
  const joins = cyprusJoins === null ? null : parseDay(cyprusJoins);
  const months = useMemo(() => monthStarts(from, to), [from, to]);
  const visible = (r: { from: Day; to: Day }) => r.to >= from && r.from <= to;
  const cut = (r: { from: Day; to: Day }) => ({ from: Math.max(r.from, from), to: Math.min(r.to, to) });
  const breachRanges = [...areas.schengen.breachRanges, ...areas.cyprus.breachRanges].filter(visible).map(cut);
  return (
    <div className="tl-track" onClick={(e) => onPick(row.id, e.clientX)}>
      {months.map((m) => <i key={m.day} className="tl-monthline" style={{ left: `${((m.day - from) / total) * 100}%` }} />)}
      {presence.resolved.filter(visible).map(({ stay, from: a, to: b }) => {
        const c = cut({ from: a, to: b });
        const title = `${countryName(stay.country)}, ${rangeText(a, b)}, ${STATUS_TEXT[stay.status]}${stay.to === null ? ", no exit date" : ""}${stay.estimated ? ", estimated" : ""}`;
        return (
          <div
            key={stay.id}
            className="tl-bar"
            style={place(c.from, c.to)}
            data-status={stay.status}
            data-area={areaOn(stay.country, a, joins)}
            data-open={stay.to === null}
            data-focus={row.focus?.has(stay.id) ?? false}
            title={row.titles?.[stay.id] ? `${row.titles[stay.id]}: ${title}` : title}
          >
            <span>{stay.country}{stay.estimated ? "?" : ""}</span>
          </div>
        );
      })}
      {toRanges(presence.excluded).filter(visible).map(cut).map((r) => (
        <div key={r.from} className="tl-exempt" style={place(r.from, r.to)} title="Left out because of an exemption">
          <span>{presence.resolved.find((s) => s.from <= r.from && s.to >= r.from)?.stay.country}</span>
        </div>
      ))}
      {breachRanges.map((r, i) => (
        <div key={`${r.from}-${i}`} className="tl-breach hatch" style={place(r.from, r.to)}>
          <span className="tl-cross"><Cross /></span>
        </div>
      ))}
    </div>
  );
});

function Count({ row, day, left, flip }: { row: TimelineRow; day: Day; left: number; flip: boolean }) {
  const { schengen, cyprus } = row.result.presence;
  const n = used(schengen, day);
  const c = used(cyprus, day);
  const over = (n > LIMIT && schengen.days.has(day)) || (c > LIMIT && cyprus.days.has(day));
  return (
    <span
      className="tl-count"
      data-over={over}
      data-flip={flip}
      style={{ left: `calc(var(--names) + (100% - var(--names)) * ${left})` }}
      title={`${n} of ${LIMIT} days used on ${longDate(day)}${c ? `, and ${c} of ${LIMIT} in Cyprus` : ""}`}
    >
      <span className="sr-only">Days used on {longDate(day)}: </span>
      {n}
      {c > 0 && <span className="text-sm"> + {c} CY</span>}
    </span>
  );
}

export function TimelineLegend() {
  const items: [React.CSSProperties, Record<string, string>, string][] = [
    [{}, { "data-status": "actual" }, "Past"],
    [{}, { "data-status": "confirmed" }, "Confirmed"],
    [{}, { "data-status": "planned" }, "Planned"],
    [{}, { "data-status": "confirmed", "data-area": "none" }, "Not counted (UK, Ireland, other)"],
    [{}, { "data-status": "confirmed", "data-area": "cyprus" }, "Cyprus, counted separately"],
  ];
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
      {items.map(([style, data, text]) => (
        <li key={text} className="flex items-center gap-2">
          <span className="tl-bar" {...data} style={{ ...style, position: "relative", inset: "auto", width: "1.75rem", height: data["data-area"] === "none" ? "0.75rem" : "1rem" }} aria-hidden="true" />
          {text}
        </li>
      ))}
      <li className="flex items-center gap-2">
        <span className="h-4 w-7 border-[1.5px] border-dotted border-quiet bg-white" aria-hidden="true" /> Left out by an exemption
      </li>
      <li className="flex items-center gap-2">
        <span className="hatch grid h-4 w-7 place-items-center text-white" aria-hidden="true"><Cross /></span> Over {LIMIT} days
      </li>
      <li className="flex items-center gap-2"><span className="ml-3 h-4 border-l-2 border-dashed border-line-strong pr-1" aria-hidden="true" /> Today</li>
    </ul>
  );
}
