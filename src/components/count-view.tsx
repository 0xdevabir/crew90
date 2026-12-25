"use client";

import { useId, useRef, useState } from "react";
import { DayLedger } from "@/components/day-ledger";
import { LabelChip } from "@/components/label-chip";
import { Timeline } from "@/components/timeline";
import { DateStepper, WindowDetailTable } from "@/components/window-panel";
import { earliestEntry, EARLIEST_DATE, formatDay, LIMIT, longDate, maxStay, tryParseDay, WINDOW, type Day, type PersonResult } from "@/lib/rules";

/** The headline for one person and every reason to check it. */
export function ResultText({ result, chip }: { result: PersonResult; chip?: boolean }) {
  return (
    <>
      {chip && <div className="mb-2"><LabelChip result={result} /></div>}
      <h2 className="text-3xl sm:text-4xl">{result.headline}</h2>
      {result.checks.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5">{result.checks.map((c) => <li key={c.code}>{c.text}</li>)}</ul>}
      {result.label === "over" && <p className="mt-2">Every day marked in red is over {LIMIT} days when you count back {WINDOW} days from it.</p>}
    </>
  );
}

/** One person's dates on the ruler, the count behind a chosen date, what fits next, and every day. */
export function CountView({ result, asOf, titles, cyprusJoins }: { result: PersonResult; asOf: Day; titles?: Record<string, string>; cyprusJoins?: string | null }) {
  const first = result.presence.present.first() ?? asOf;
  const last = result.presence.present.last() ?? asOf;
  const [chosen, setChosen] = useState<Day | null>(null);
  const day = chosen ?? result.firstBreach?.day ?? last;
  const from = Math.min(first, asOf, day - WINDOW) - 5;
  const to = Math.max(last, asOf, day) + 45;
  const detail = useRef<HTMLDivElement>(null);
  return (
    <>
      <section className="panel p-4 sm:p-5">
        <h2>The count behind it</h2>
        <p className="mt-1 text-quiet">Pick a date, or drag the black date along the ruler. Trips to the left of the bracket no longer count.</p>
        <div className="my-3"><DateStepper day={day} onDay={setChosen} min={from + 5} max={to} /></div>
        <Timeline
          solo label="Trips by date" rows={[{ id: "me", name: "This person", result, titles }]} from={from} to={to} asOf={asOf} day={day} onDay={setChosen}
          minDayWidth={2.4} cyprusJoins={cyprusJoins}
        />
        <div className="mt-4" ref={detail}><WindowDetailTable result={result} day={day} titles={titles} /></div>
      </section>

      <WhatNext result={result} start={Math.max(asOf, last + 1)} />

      <section className="panel p-4 sm:p-5">
        <h2>Day by day</h2>
        <div className="mt-3">
          <DayLedger result={result} titles={titles} onDay={(d) => { setChosen(d); detail.current?.scrollIntoView({ block: "center" }); }} />
        </div>
      </section>
    </>
  );
}

function WhatNext({ result, start }: { result: PersonResult; start: Day }) {
  const id = useId();
  const [entryText, setEntry] = useState<string | null>(null);
  const [lengthText, setLength] = useState("14");
  const entryValue = entryText ?? formatDay(start);
  const entry = tryParseDay(entryValue);
  const length = Number(lengthText);
  const validLength = Number.isInteger(length) && length >= 1 && length <= LIMIT;
  const stay = entry === null ? null : maxStay(result.presence, entry);
  const next = entry === null || !validLength ? null : earliestEntry(result.presence, entry, length);
  return (
    <section className="panel p-4 sm:p-5">
      <h2>The next trip</h2>
      <p className="mt-1 text-quiet">For a stay in Schengen countries. Later trips already entered stay as they are.</p>
      <div className="mt-3 grid gap-5 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor={`${id}e`}>Entering on</label>
          <input id={`${id}e`} type="date" className="field" value={entryValue} min={EARLIEST_DATE} onChange={(e) => setEntry(e.target.value)} />
          <p className="mt-2" aria-live="polite">
            {entry === null ? "Enter a date." : stay!.days === 0
              ? `Entering on ${longDate(entry)} would go over ${LIMIT} days or break a later trip.`
              : <>Up to <strong className="font-medium">{stay!.days} {stay!.days === 1 ? "day" : "days"}</strong>, with {longDate(stay!.lastDay!)} as the last day.</>}
          </p>
        </div>
        <div>
          <label className="field-label" htmlFor={`${id}l`}>Days needed in a row</label>
          <input id={`${id}l`} type="number" inputMode="numeric" min={1} max={LIMIT} className="field" value={lengthText} onChange={(e) => setLength(e.target.value)} aria-invalid={!validLength} />
          <p className="mt-2" aria-live="polite">
            {!validLength ? `Enter a whole number from 1 to ${LIMIT}.` : entry === null ? "" : next === null
              ? "No date fits in the period searched."
              : <>Earliest entry from that date: <strong className="font-medium">{longDate(next)}</strong>.</>}
          </p>
        </div>
      </div>
    </section>
  );
}
