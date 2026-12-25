"use client";

import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import { MAX_BYTES, type ImportResult, type ImportRow, type RowStatus } from "@/lib/csv/read-import";
import { countryName, longDate, parseDay, rangeText } from "@/lib/rules";
import { SourceOptions } from "../people/stay-forms";
import { importAction, type ImportState } from "../people/stay-actions";

const SHOWN = 200;
const GROUPS: { status: RowStatus; title: string; text: string }[] = [
  { status: "rejected", title: "Will not be saved", text: "Fix these rows in your file and import it again. Rows already saved are skipped." },
  { status: "valid", title: "Will be saved", text: "" },
  { status: "skipped", title: "Skipped", text: "Nothing to do for these rows." },
];
const rows = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? "row" : "rows"}`;

export function ImportTool() {
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [order, setOrder] = useState("");
  const [source, setSource] = useState("passport_stamp");
  const [state, setState] = useState<ImportState>({});
  const [pending, start] = useTransition();
  const latest = useRef(0);

  const send = (chosen: File, save: boolean, dates = order) => {
    const turn = ++latest.current;
    const form = new FormData();
    form.set("file", chosen);
    form.set("order", dates);
    form.set("source", source);
    form.set("save", save ? "yes" : "no");
    start(async () => {
      let next: ImportState;
      try {
        next = await importAction(form);
      } catch {
        next = { error: "The file could not be read or sent. If you changed it since choosing it, choose it again." };
      }
      if (turn === latest.current) setState((old) => (save && next.error ? { ...old, error: next.error } : next));
    });
  };
  const choose = (chosen: File | undefined) => {
    if (!chosen) return;
    setOrder("");
    setFile(chosen);
    if (chosen.size > MAX_BYTES) return setState({ error: "The file is larger than 5 MB. Split it into smaller files." });
    send(chosen, false, "");
  };

  const { result, saved } = state;
  const count = (s: RowStatus) => result?.rows.filter((r) => r.status === s).length ?? 0;
  if (saved) {
    return (
      <section className="panel p-4 sm:p-5" role="status">
        <h2>{saved.stays === 1 ? "1 stay saved" : `${saved.stays.toLocaleString("en-GB")} stays saved`}</h2>
        <p className="mt-2">For {saved.people} {saved.people === 1 ? "person" : "people"}{saved.newPeople ? `, ${saved.newPeople} of them new` : ""}.</p>
        {saved.newPeople > 0 && <p className="mt-1">New people are marked &ldquo;Check&rdquo; until you say how each one enters.</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link className="btn btn-main" href="/app/people">See the crew</Link>
          <button type="button" className="btn" onClick={() => { setState({}); setFile(null); setOrder(""); }}>Import another file</button>
        </div>
      </section>
    );
  }
  return (
    <div className="min-w-0 space-y-6" aria-busy={pending}>
      <section className="panel p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor={`${id}f`}>CSV file</label>
            <input
              id={`${id}f`} type="file" accept=".csv,.txt,.tsv,text/csv" className="field file:mr-3 file:border-0 file:border-r file:border-line-strong file:bg-transparent file:pr-3 file:font-medium"
              // Emptied on every click, so choosing the same file again reads its new contents.
              onClick={(e) => { e.currentTarget.value = ""; }} onChange={(e) => choose(e.target.files?.[0])}
              aria-invalid={!!state.error} aria-describedby={`${id}e`}
            />
          </div>
          <div>
            <label className="field-label" htmlFor={`${id}s`}>Where the dates come from</label>
            <select id={`${id}s`} className="field" value={source} onChange={(e) => setSource(e.target.value)}><SourceOptions /></select>
          </div>
        </div>
        <p id={`${id}e`} role="alert" className="field-error empty:hidden">{pending ? "" : state.error}</p>
        <p role="status" className="mt-2 text-quiet empty:hidden">{pending ? (result ? "Working…" : "Reading the file…") : ""}</p>
        {!file && <p className="field-hint">You see what each row does before anything is saved.</p>}
      </section>

      {result && file && (result.needsOrder || order !== "") && (
        <fieldset className="panel p-4 sm:p-5">
          <legend className="sr-only">How dates are written</legend>
          <h2>How are dates written in this file?</h2>
          <p className="mt-1 text-quiet">Dates such as {example(result)} can be read two ways.</p>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
            {([["dmy", "Day first, 14/03/2027"], ["mdy", "Month first, 03/14/2027"]] as const).map(([value, text]) => (
              <label key={value} className="flex items-center gap-2.5 py-1">
                <input type="radio" name={`${id}o`} className="h-5 w-5 accent-action" checked={order === value} onChange={() => { setOrder(value); send(file, false, value); }} />
                {text}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {result && file && !result.needsOrder && (
        <section className="panel p-4 sm:p-5">
          <h2>{count("valid") ? `${rows(count("valid"))} ready to save` : "Nothing new to save"}</h2>
          <p className="mt-1 text-quiet">{rows(count("rejected"))} with problems, {count("skipped")} skipped.</p>
          {result.ignoredColumns.length > 0 && <p className="mt-1 text-quiet">Columns not used: {result.ignoredColumns.slice(0, 12).map((c) => c.slice(0, 40)).join(", ")}.</p>}
          {count("valid") > 0 && <button type="button" className="btn btn-main mt-4" disabled={pending} onClick={() => send(file, true)}>Save {rows(count("valid"))}</button>}
          {GROUPS.map((g) => <RowGroup key={g.status} title={g.title} text={g.text} rows={result.rows.filter((r) => r.status === g.status)} />)}
        </section>
      )}
    </div>
  );
}

function example(result: ImportResult): string {
  const written = result.rows.flatMap((r) => [r.written.entry, r.written.exit]);
  return written.find((d) => /^\d{1,2}[/.-]\d{1,2}[/.-]\d{4}$/.test(d)) ?? "03/04/2027";
}

function RowGroup({ title, text, rows: list }: { title: string; text: string; rows: ImportRow[] }) {
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  return (
    <div className="mt-6">
      <h3>{title} ({list.length.toLocaleString("en-GB")})</h3>
      {text && <p className="text-sm text-quiet">{text}</p>}
      <ul className="mt-2 divide-y divide-line border-y border-line">
        {(all ? list : list.slice(0, SHOWN)).map((r) => (
          <li key={r.row} className="grid gap-x-4 py-2 sm:grid-cols-[4rem_minmax(0,10rem)_minmax(0,1fr)]">
            <span className="text-sm text-quiet">Row {r.row}</span>
            <span className="truncate font-medium">{r.stay?.name ?? (r.written.name || "No name")}</span>
            <span className="min-w-0 wrap-anywhere">
              {r.stay
                ? `${countryName(r.stay.country)}, ${r.stay.to ? rangeText(parseDay(r.stay.from), parseDay(r.stay.to)) : `from ${longDate(parseDay(r.stay.from))}`}`
                : [r.written.country, r.written.entry, r.written.exit].filter(Boolean).map((v) => v.slice(0, 40)).join(", ")}
              {r.messages.length > 0 && <span className={`block text-sm ${r.status === "rejected" ? "text-over" : "text-quiet"}`}>{r.messages.join(" ")}</span>}
            </span>
          </li>
        ))}
      </ul>
      {!all && list.length > SHOWN && <button type="button" className="btn btn-small mt-3" onClick={() => setAll(true)}>Show all {list.length.toLocaleString("en-GB")}</button>}
    </div>
  );
}
