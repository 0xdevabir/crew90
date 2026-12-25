import type { Metadata } from "next";
import Link from "next/link";
import { DayLedger } from "@/components/day-ledger";
import { ResultNotices } from "@/components/notices";
import { PrintButton, PrintNotices } from "@/components/print";
import { ENTRY_BASIS_TEXT, EXEMPTION_TEXT, SOURCE_TEXT } from "@/lib/labels";
import { departures, evaluateOne, leaveText, personInput, stayTitles } from "@/lib/plan";
import { countryName, LIMIT, longDate, parseDay, rangeText, WINDOW } from "@/lib/rules";
import { or404, requireWorkspace } from "@/lib/server";
import { loadPerson } from "@/lib/services/plan";

export const metadata: Metadata = { title: "Statement" };

/** What Crew90 knows about one person, to hand over or keep with their tickets. Notes stay with the planner. */
export default async function StatementPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireWorkspace();
  const { row, role, stays, exemptions, person, jobs } = await or404(loadPerson(ctx, (await params).id));
  const result = evaluateOne(personInput(person, jobs), ctx);
  const leave = departures(person, jobs, result, parseDay(ctx.today));
  return (
    <article className="mx-auto max-w-[52rem] px-4 py-6 sm:px-6 print:max-w-none print:p-0">
      <style>{"@page { size: A4 portrait; margin: 14mm; }"}</style>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link className="link" href={`/app/people/${row.id}`}>{row.displayName}</Link>
        <PrintButton />
      </div>
      <h1>{row.displayName}</h1>
      <p className="mt-1">{ctx.name}{role ? `, ${role}` : ""}. Enters as: {ENTRY_BASIS_TEXT[row.entryBasis]}{row.visaDays ? `, ${row.visaDays} days on the sticker` : ""}.</p>
      <p className="mt-5 text-2xl font-head font-semibold">{result.headline}</p>
      {result.checks.length > 0 && <ul className="mt-2 list-disc pl-5">{result.checks.map((c) => <li key={c.code}>{c.text}</li>)}</ul>}
      <div className="mt-4"><ResultNotices exemptions={exemptions.length > 0} /></div>

      {leave.length > 0 && (
        <table className="sheet mt-7">
          <caption>Must leave by, if no other dates change</caption>
          <thead><tr><th>Trip</th><th>Last day within {LIMIT}</th></tr></thead>
          <tbody>{leave.map((d) => <tr key={`${d.area}${d.from}`}><td>{rangeText(d.from, d.to)}<span className="block text-sm text-quiet">{d.titles.join(", ")}{d.planned ? `${d.titles.length ? ", " : ""}not confirmed yet` : ""}</span></td><td className="font-medium">{leaveText(d)}</td></tr>)}</tbody>
        </table>
      )}
      {exemptions.length > 0 && (
        <table className="sheet mt-7">
          <caption>Exemptions entered</caption>
          <thead><tr><th>Type</th><th>Valid</th></tr></thead>
          <tbody>{exemptions.map((e) => <tr key={e.id}><td>{EXEMPTION_TEXT[e.type].name}{e.country ? `, ${countryName(e.country)}` : ""}</td><td>{e.to ? rangeText(parseDay(e.from), parseDay(e.to)) : `From ${longDate(parseDay(e.from))}, no end date`}</td></tr>)}</tbody>
        </table>
      )}
      {stays.length > 0 && (
        <table className="sheet mt-7">
          <caption>Recorded stays</caption>
          <thead><tr><th>Country</th><th>Dates</th><th>Where the dates come from</th></tr></thead>
          <tbody>{[...stays].reverse().map((s) => <tr key={s.id}><td>{countryName(s.country)}</td><td>{s.to ? rangeText(parseDay(s.from), parseDay(s.to)) : `From ${longDate(parseDay(s.from))}, no exit date yet`}</td><td>{SOURCE_TEXT[s.source]}</td></tr>)}</tbody>
        </table>
      )}
      <section className="mt-7">
        <h2>Every day</h2>
        <p className="mt-1 mb-3 text-quiet">The number beside each date is how many days are used in the {WINDOW} days that end on it. {LIMIT} is the most.</p>
        <DayLedger result={result} titles={stayTitles(person, jobs)} openAll />
      </section>
      <PrintNotices today={ctx.today} exemptions={exemptions.length > 0} />
    </article>
  );
}
