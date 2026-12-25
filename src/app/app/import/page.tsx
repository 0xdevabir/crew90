import type { Metadata } from "next";
import Link from "next/link";
import { requireWorkspace } from "@/lib/server";
import { ImportTool } from "./import-tool";

export const metadata: Metadata = { title: "Import stays" };

const COLUMNS: [string, string][] = [
  ["name", "As shown in your crew list. New names are added as new people."],
  ["entry_date", "2027-03-14, or 14/03/2027. The local date at passport control."],
  ["exit_date", "Same. Leave it empty if they have not left yet."],
  ["country", "English name or two-letter code. Use “Other” outside Schengen."],
  ["note", "Optional, up to 200 characters."],
];

export default async function ImportPage() {
  await requireWorkspace();
  return (
    <div className="px-4 py-6 sm:px-6">
      <p><Link className="link" href="/app/people">Crew</Link></p>
      <h1 className="mt-1">Import stays</h1>
      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <ImportTool />
        <section className="panel p-4 sm:p-5">
          <h2>What the file needs</h2>
          <p className="mt-1 text-quiet">One row per stay, with these names in the first row.</p>
          <dl className="mt-3 divide-y divide-line border-y border-line">
            {COLUMNS.map(([name, text]) => (
              <div key={name} className="py-2.5">
                <dt className="font-medium">{name}</dt>
                <dd className="text-sm text-quiet">{text}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3"><a className="link" href="/crew90-import-example.csv" download>Download an example file</a></p>
          <p className="field-hint">Leave out passport numbers, nationalities and birth dates. Crew90 does not need them, and it ignores any other column.</p>
        </section>
      </div>
    </div>
  );
}
