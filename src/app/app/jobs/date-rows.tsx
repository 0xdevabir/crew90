"use client";

import { Fragment, useId } from "react";
import { flushSync } from "react-dom";
import { CountryOptions } from "@/components/country-select";
import { EARLIEST_DATE } from "@/lib/rules";

export type DateRow = { key: number; country: string; from: string; to: string };

/** Country, first day and last day, one line each. Used for a job's legs and for actual dates. */
export function DateRows<R extends DateRow>({ rows, onRows, make, noun, between }: {
  rows: R[]; onRows: (rows: R[]) => void; make: (key: number, before: R | undefined) => R; noun: string; between?: (row: R, i: number) => React.ReactNode;
}) {
  const id = useId();
  const set = (i: number, part: Partial<DateRow>) => onRows(rows.map((r, n) => (n === i ? { ...r, ...part } : r)));
  const add = () => {
    const key = Math.max(0, ...rows.map((r) => r.key)) + 1;
    flushSync(() => onRows([...rows, make(key, rows[rows.length - 1])]));
    document.getElementById(`${id}c${key}`)?.focus();
  };
  return (
    <div>
      {rows.map((r, i) => {
        const label = `field-label ${i ? "sm:sr-only" : ""}`;
        const nth = rows.length > 1 ? `${noun} ${i + 1}, ` : "";
        return (
          <Fragment key={r.key}>
            {between?.(r, i)}
            <div role="group" aria-label={`${noun} ${i + 1}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-x-3 gap-y-2 max-sm:border-b max-sm:border-line max-sm:py-3 sm:grid-cols-[minmax(0,1fr)_9rem_9rem_2.75rem] sm:pb-2">
              <div className="max-sm:col-span-3">
                <label className={label} htmlFor={`${id}c${r.key}`}><span className="sr-only">{nth}</span>Country</label>
                <select id={`${id}c${r.key}`} className="field" value={r.country} onChange={(e) => set(i, { country: e.target.value })}>
                  <option value="">Choose a country</option>
                  <CountryOptions />
                </select>
              </div>
              <div>
                <label className={label} htmlFor={`${id}f${r.key}`}><span className="sr-only">{nth}</span>First day</label>
                <input id={`${id}f${r.key}`} type="date" className="field max-sm:px-1.5" min={EARLIEST_DATE} value={r.from}
                  onChange={(e) => set(i, r.to && e.target.value && r.to < e.target.value ? { from: e.target.value, to: e.target.value } : { from: e.target.value })} />
              </div>
              <div>
                <label className={label} htmlFor={`${id}t${r.key}`}><span className="sr-only">{nth}</span>Last day</label>
                <input id={`${id}t${r.key}`} type="date" className="field max-sm:px-1.5" min={r.from || EARLIEST_DATE} value={r.to} onChange={(e) => set(i, { to: e.target.value })} />
              </div>
              <button type="button" className="btn px-0 max-sm:w-11" onClick={() => onRows(rows.filter((_, n) => n !== i))} disabled={rows.length === 1} aria-label={`Remove ${noun.toLowerCase()} ${i + 1}`}>
                <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.75" /></svg>
              </button>
            </div>
          </Fragment>
        );
      })}
      <button type="button" className="btn btn-small mt-2" onClick={add}>Add a {noun.toLowerCase()}</button>
    </div>
  );
}
