"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CountryOptions } from "@/components/country-select";
import { DayLedger } from "@/components/day-ledger";
import { LabelChip } from "@/components/label-chip";
import { ResultNotices } from "@/components/notices";
import { Timeline } from "@/components/timeline";
import { DateStepper, WindowDetailTable } from "@/components/window-panel";
import { ENTRY_BASIS_TEXT, EXEMPTION_TEXT } from "@/lib/labels";
import {
  addDays, earliestEntry, EARLIEST_DATE, EARLIEST_DAY, ENTRY_BASES, evaluatePerson, EXEMPTION_TYPES, LIMIT, longDate, maxStay, parseDay, stayProblem,
  tryParseDay, WINDOW, type CountryCode, type Day, type EntryBasis, type ExemptionType, type PersonInput, type PersonResult,
} from "@/lib/rules";
import { decodeCheck, encodeCheck, MAX_ITEMS, type CheckState } from "@/lib/share-link";
import { todayIn } from "@/lib/today";

type Trip = CheckState["trips"][number] & { key: number };
type Exemption = CheckState["exemptions"][number] & { key: number; ticked: boolean };

let nextKey = 1;
const blankTrip = (): Trip => ({ key: nextKey++, country: "FR", from: "", to: "" });

function tripError(t: Trip): { field: "from" | "to"; message: string } | null {
  if (!t.from && !t.to) return null;
  if (!t.from) return { field: "from", message: "Enter the entry date." };
  if (!t.to) return { field: "to", message: "Enter the exit date, or the expected one." };
  const problem = stayProblem(t.from, t.to);
  if (problem) return problem;
  if (parseDay(t.from) < EARLIEST_DAY) return { field: "from", message: `Crew90 counts from ${longDate(EARLIEST_DAY)}. Leave out earlier days.` };
  if (parseDay(t.to) - parseDay(t.from) > 1100) return { field: "to", message: "This stay is over three years long. Check the year." };
  return null;
}

function exemptionError(e: Exemption): string | null {
  const info = EXEMPTION_TEXT[e.type];
  if (info.needsCountry && !e.country) return "Choose the issuing country.";
  if (tryParseDay(e.from) === null) return "Enter the first valid day.";
  if (e.type !== "eu_citizen" && tryParseDay(e.to) === null) return "Enter the last valid day.";
  if (e.to && stayProblem(e.from, e.to)) return "The last day is before the first day.";
  if (!e.ticked) return "Tick the box to use this exemption.";
  return null;
}

export function CheckTool() {
  const [today, setToday] = useState<string | null>(null);
  const [basis, setBasis] = useState<EntryBasis>("visa_free");
  const [visaDays, setVisaDays] = useState("");
  const [trips, setTrips] = useState<Trip[]>([]);
  const [exemptions, setExemptions] = useState<Exemption[]>([]);
  const [copied, setCopied] = useState<"" | "done" | "failed">("");

  useEffect(() => {
    const load = () => {
      const state = decodeCheck(window.location.hash);
      setToday(todayIn());
      if (!state) return setTrips((old) => (old.length ? old : [blankTrip()]));
      setBasis(state.basis);
      setVisaDays(state.visaDays);
      setTrips(state.trips.length ? state.trips.map((t) => ({ ...t, key: nextKey++ })) : [blankTrip()]);
      setExemptions(state.exemptions.map((e) => ({ ...e, key: nextKey++, ticked: false })));
    };
    load();
    window.addEventListener("hashchange", load);
    return () => window.removeEventListener("hashchange", load);
  }, []);

  const input = useMemo<PersonInput>(
    () => ({
      entryBasis: basis,
      visaDays: visaDays ? Number(visaDays) : null,
      stays: trips
        .filter((t) => t.from && t.to && !tripError(t))
        .map((t) => ({ id: String(t.key), country: t.country, from: t.from, to: t.to, status: today && t.from > today ? "planned" : "actual" })),
      exemptions: exemptions
        .filter((e) => !exemptionError(e))
        .map((e) => ({ id: String(e.key), type: e.type, country: e.country || undefined, from: e.from, to: e.to || null })),
    }),
    [basis, visaDays, trips, exemptions, today],
  );
  const result = useMemo(() => (today ? evaluatePerson(input, { asOf: parseDay(today) }) : null), [input, today]);

  const patchTrip = (key: number, patch: Partial<Trip>) => setTrips((list) => list.map((t) => (t.key === key ? { ...t, ...patch } : t)));
  const patchExemption = (key: number, patch: Partial<Exemption>) =>
    setExemptions((list) => list.map((e) => (e.key === key ? { ...e, ...patch } : e)));

  const share = async () => {
    const url = `${window.location.origin}/check#${encodeCheck({ basis, visaDays, trips: trips.filter((t) => t.from || t.to), exemptions })}`;
    window.history.replaceState(null, "", url);
    try {
      await navigator.clipboard.writeText(url);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };

  const example = () => {
    const base = today ?? todayIn();
    setBasis("visa_free");
    setExemptions([]);
    setTrips([
      { key: nextKey++, country: "FR", from: addDays(base, -96), to: addDays(base, -60) },
      { key: nextKey++, country: "DE", from: addDays(base, -30), to: addDays(base, -5) },
      { key: nextKey++, country: "IT", from: addDays(base, 14), to: addDays(base, 45) },
    ]);
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <form className="panel p-4 sm:p-5" onSubmit={(e) => e.preventDefault()} autoComplete="off">
        <h2>Trips</h2>
        <p className="field-hint">The entry day and the exit day both count. Use the local date where passport control happened.</p>
        <ol className="mt-3 space-y-4">
          {trips.map((t, i) => (
            <TripFields key={t.key} trip={t} index={i} onChange={(p) => patchTrip(t.key, p)} onRemove={() => setTrips((l) => l.filter((x) => x.key !== t.key))} />
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn" disabled={trips.length >= MAX_ITEMS} onClick={() => setTrips((l) => [...l, blankTrip()])}>Add trip</button>
          <button type="button" className="btn" onClick={example}>Fill in an example</button>
        </div>

        <h2 className="mt-7">How this person enters</h2>
        <label className="mt-2 block">
          <span className="field-label">Entry basis</span>
          <select className="field" value={basis} onChange={(e) => setBasis(e.target.value as EntryBasis)}>
            {ENTRY_BASES.map((b) => <option key={b} value={b}>{ENTRY_BASIS_TEXT[b]}</option>)}
          </select>
        </label>
        {basis === "short_stay_visa" && (
          <label className="mt-3 block">
            <span className="field-label">Days printed on the visa sticker</span>
            <input className="field max-w-28" type="number" inputMode="numeric" min={1} max={LIMIT} value={visaDays} onChange={(e) => setVisaDays(e.target.value.replace(/\D/g, "").slice(0, 2))} />
          </label>
        )}

        <h2 className="mt-7">Exemptions</h2>
        <p className="field-hint">Only if you have a permit, a long-stay visa or a similar reason for some days not to count.</p>
        <ol className="mt-3 space-y-5">
          {exemptions.map((e, i) => (
            <ExemptionFields key={e.key} item={e} index={i} onChange={(p) => patchExemption(e.key, p)} onRemove={() => setExemptions((l) => l.filter((x) => x.key !== e.key))} />
          ))}
        </ol>
        <button
          type="button" className="btn mt-3" disabled={exemptions.length >= MAX_ITEMS}
          onClick={() => setExemptions((l) => [...l, { key: nextKey++, type: "residence_permit", country: "", from: "", to: "", ticked: false }])}
        >
          Add exemption
        </button>

        <div className="mt-7 border-t border-line pt-4">
          <button type="button" className="btn btn-main w-full" onClick={share}>Copy a link to this check</button>
          <p className="field-hint" role="status">
            {copied === "done" && "Link copied. Anyone who has it can read these dates."}
            {copied === "failed" && "The link is in the address bar. Copy it from there."}
            {!copied && "Your dates stay in this browser. The link carries them after the # sign, a part browsers do not send to our server."}
          </p>
        </div>
      </form>

      {result && today ? <Result result={result} today={today} hasExemptions={exemptions.length > 0} /> : <div className="panel min-h-80 p-5 text-quiet">Loading the count…</div>}
    </div>
  );
}

function TripFields({ trip, index, onChange, onRemove }: { trip: Trip; index: number; onChange: (p: Partial<Trip>) => void; onRemove: () => void }) {
  const id = useId();
  const error = tripError(trip);
  return (
    <li className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-3">
      <div className="col-span-2 flex items-end gap-3">
        <label className="flex-1">
          <span className="field-label">Country, trip {index + 1}</span>
          <select className="field" value={trip.country} onChange={(e) => onChange({ country: e.target.value as CountryCode })}>
            <CountryOptions />
          </select>
        </label>
        <button type="button" className="btn" onClick={onRemove} aria-label={`Remove trip ${index + 1}`}>Remove</button>
      </div>
      {(["from", "to"] as const).map((field) => (
        <label key={field}>
          <span className="field-label">{field === "from" ? "Entry day" : "Exit day"}</span>
          <input
            type="date" className="field" min={EARLIEST_DATE} value={trip[field]} onChange={(e) => onChange({ [field]: e.target.value })}
            aria-invalid={error?.field === field} aria-describedby={error?.field === field ? id : undefined}
          />
        </label>
      ))}
      {error && <p id={id} className="field-error col-span-2 mt-0">{error.message}</p>}
    </li>
  );
}

function ExemptionFields({ item, index, onChange, onRemove }: { item: Exemption; index: number; onChange: (p: Partial<Exemption>) => void; onRemove: () => void }) {
  const info = EXEMPTION_TEXT[item.type];
  const error = exemptionError(item);
  return (
    <li className="space-y-2 border-t border-line pt-3">
      <div className="flex items-end gap-3">
        <label className="min-w-0 flex-1">
          <span className="field-label">Exemption {index + 1}</span>
          <select className="field" value={item.type} onChange={(e) => onChange({ type: e.target.value as ExemptionType })}>
            {EXEMPTION_TYPES.map((t) => <option key={t} value={t}>{EXEMPTION_TEXT[t].name}</option>)}
          </select>
        </label>
        <button type="button" className="btn" onClick={onRemove} aria-label={`Remove exemption ${index + 1}`}>Remove</button>
      </div>
      <p className="field-hint">{info.effect}</p>
      {info.needsCountry && (
        <label className="block">
          <span className="field-label">Issuing country</span>
          <select className="field" value={item.country} onChange={(e) => onChange({ country: e.target.value as CountryCode })}>
            <option value="">Choose a country</option>
            <CountryOptions schengenOnly />
          </select>
        </label>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="field-label">First valid day</span>
          <input type="date" className="field" value={item.from} onChange={(e) => onChange({ from: e.target.value })} />
        </label>
        <label>
          <span className="field-label">Last valid day{item.type === "eu_citizen" ? " (optional)" : ""}</span>
          <input type="date" className="field" value={item.to} onChange={(e) => onChange({ to: e.target.value })} />
        </label>
      </div>
      <label className="flex items-start gap-2.5 py-1">
        <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-action" checked={item.ticked} onChange={(e) => onChange({ ticked: e.target.checked })} />
        <span>I have checked this; Crew90 does not decide it.</span>
      </label>
      {error && <p className="field-error">Not used yet. {error}</p>}
    </li>
  );
}

function Result({ result, today, hasExemptions }: { result: PersonResult; today: string; hasExemptions: boolean }) {
  const asOf = parseDay(today);
  const first = result.presence.present.first();
  const last = result.presence.present.last();
  const problem = result.firstBreach?.day ?? null;
  const [chosen, setChosen] = useState<Day | null>(null);
  const day = chosen ?? problem ?? last ?? asOf;
  const from = Math.min(first ?? asOf, asOf, day - WINDOW) - 5;
  const to = Math.max(last ?? asOf, asOf, day) + 45;
  const detail = useRef<HTMLDivElement>(null);

  if (first === null) {
    return (
      <section className="panel p-5" aria-live="polite">
        <h2>No trips to count yet</h2>
        <p className="mt-2 max-w-[60ch]">Enter an entry day and an exit day. The result appears here as you type, with the count behind every day.</p>
      </section>
    );
  }
  return (
    <div className="min-w-0 space-y-6">
      <section className="panel p-4 sm:p-5" aria-label="Result">
        <div aria-live="polite">
          <LabelChip result={result} />
          <h2 className="mt-2 text-3xl sm:text-4xl">{result.headline}</h2>
          {result.checks.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5">{result.checks.map((c) => <li key={c.code}>{c.text}</li>)}</ul>
          )}
          {result.label === "over" && <p className="mt-2">Every day marked in red is over {LIMIT} days when you count back {WINDOW} days from it.</p>}
        </div>
        <div className="mt-4"><ResultNotices exemptions={hasExemptions} /></div>
      </section>

      <section className="panel p-4 sm:p-5">
        <h2>The count behind it</h2>
        <p className="mt-1 text-quiet">Pick a date, or drag the black date along the ruler. Trips to the left of the bracket no longer count.</p>
        <div className="my-3"><DateStepper day={day} onDay={setChosen} min={from + 5} max={to} /></div>
        <Timeline
          solo label="Trips by date" rows={[{ id: "me", name: "This person", result }]} from={from} to={to} asOf={asOf} day={day} onDay={setChosen} minDayWidth={2.4}
        />
        <div className="mt-4" ref={detail}><WindowDetailTable result={result} day={day} /></div>
      </section>

      <WhatNext result={result} start={Math.max(asOf, (last ?? asOf) + 1)} />

      <section className="panel p-4 sm:p-5">
        <h2>Day by day</h2>
        <div className="mt-3">
          <DayLedger result={result} onDay={(d) => { setChosen(d); detail.current?.scrollIntoView({ block: "center" }); }} />
        </div>
      </section>
    </div>
  );
}

function WhatNext({ result, start }: { result: PersonResult; start: Day }) {
  const id = useId();
  const [entryText, setEntry] = useState<string | null>(null);
  const [lengthText, setLength] = useState("14");
  const entryValue = entryText ?? new Date(start * 86_400_000).toISOString().slice(0, 10);
  const entry = tryParseDay(entryValue);
  const length = Number(lengthText);
  const validLength = Number.isInteger(length) && length >= 1 && length <= LIMIT;
  const stay = entry === null ? null : maxStay(result.presence, entry);
  const next = entry === null || !validLength ? null : earliestEntry(result.presence, entry, length);
  return (
    <section className="panel p-4 sm:p-5">
      <h2>The next trip</h2>
      <p className="mt-1 text-quiet">For a stay in Schengen countries. Later trips you entered stay as they are.</p>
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
