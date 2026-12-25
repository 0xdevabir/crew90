import type { Metadata } from "next";
import Link from "next/link";
import { CALCULATOR_URL, RecordNotices, ResultNotices } from "@/components/notices";
import { SiteShell } from "@/components/site-shell";
import {
  COUNTRIES, COUNTRIES_CHECKED_ON, EARLIEST_DAY, FIRST_RESULT_DAY, LIMIT, longDate, parseDay, RULES_CHECKED_ON, SCHENGEN_CODES, SOURCE_COMMISSION,
  SOURCE_GOVUK, WINDOW,
} from "@/lib/rules";

export const metadata: Metadata = {
  title: "How the days are counted",
  description: "The rule Crew90 applies, its official sources, when they were checked, and the points nobody has confirmed.",
};

const CODE_URL = "https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02016R0399-20251012";
const HANDBOOK_URL = "https://data.consilium.europa.eu/doc/document/ST-14348-2022-ADD-1/en/pdf";

function Out({ href, children }: { href: string; children: React.ReactNode }) {
  return <a className="link" href={href} target="_blank" rel="noreferrer">{children}</a>;
}

const OPEN_POINTS: [string, string, string][] = [
  ["Crossings near midnight", "The Code says “date of entry” and “date of exit” but not which time zone decides.", "Enter the local date where passport control happened."],
  ["Bilateral agreements", "Some countries let some nationalities stay longer. We could not confirm if those days count towards later windows.", "The days still count, and the result asks you to check."],
  ["Other Schengen countries during a residence permit", "Whether those days use up the short stay after the permit ends is not confirmed.", "They count, which is the careful choice. A workspace can change this, and its results then ask you to check."],
  ["Cyprus joining Schengen", "The Commission said on 1 December 2026 that Cyprus is ready. The Council has not decided, so no date is law.", "Cyprus has its own count. A workspace can try a joining date as a what-if, and results that use it ask you to check."],
  ["Travelling with an EU, EEA or Swiss relative", "The handbook says these days are not counted. The Commission says people without a residence card are still registered at the border.", "The days are left out, and the result always asks you to check."],
  ["Older visa-waiver agreements", "Some counted “3 months in 6 months from first entry”. The handbook names the Bahamas, Brazil, Saint Kitts and Nevis, Mauritius and Seychelles. Some have changed since.", "Choose “Another rule applies”. The result is never shown as clear."],
  ["Touring crew and drivers", "We found no EU-level exemption for touring crew or truck drivers when we checked.", "Their days count like anyone else’s."],
];

export default function MethodPage() {
  return (
    <SiteShell>
      <article className="mx-auto max-w-[84rem] px-4 py-8 sm:px-6">
        <h1>How the days are counted</h1>
        <p className="mt-2 max-w-[65ch] text-lg">
          The rule is at most {LIMIT} days in any {WINDOW}-day period. Crew90 checks it on every day of every stay. Sources last checked on {longDate(parseDay(RULES_CHECKED_ON))}.
        </p>

        <div className="mt-8 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="space-y-10">
            <section>
              <h2>The count</h2>
              <ol className="mt-3 max-w-[70ch] list-decimal space-y-3 pl-5">
                <li>Every date from entry to exit is a day of stay. The entry day and the exit day both count. (<Out href={CODE_URL}>Schengen Borders Code, Article 6(2)</Out>)</li>
                <li>For each day of stay, look at that day and the {WINDOW - 1} days before it, and count the days of stay among them. (<Out href={CODE_URL}>Article 6(1)</Out> and the <Out href={CALCULATOR_URL}>Commission&rsquo;s calculator page</Out>)</li>
                <li>Day {LIMIT} is within the limit. Day {LIMIT + 1} is the first day over.</li>
                <li>A date counts once, even when two trips share it.</li>
              </ol>
              <p className="mt-3 max-w-[70ch]">
                The window includes the day being checked. We take this from the <Out href={HANDBOOK_URL}>2022 border guard handbook</Out>, which says {LIMIT} days
                away in a row allow a new stay of up to {LIMIT} days. Only a window counted this way gives that result.
              </p>
            </section>

            <section>
              <h2>Why the days used do not tell you how long someone can stay</h2>
              <p className="mt-3 max-w-[70ch]">
                Take 30 days in France from 10 January 2027 and 50 days in Germany from 1 March 2027. On 1 July, 80 days are used, so it looks as if only 10 remain.
                But the January days drop out while the person is staying, one for each day. They can stay 40 days. Crew90 works this out day by day.
              </p>
              <p className="mt-3">
                <Link className="link" href="/check#v1;b.visa_free.;t.FR.2027-01-10.2027-02-08;t.DE.2027-03-01.2027-04-19">Open this example in the free check</Link>
              </p>
            </section>

            <section>
              <h2>Days that are left out</h2>
              <dl className="mt-3 max-w-[70ch] space-y-3">
                <div><dt className="font-medium">Residence permit or long-stay visa</dt><dd>Days in the issuing country are left out. Days in other Schengen countries still count. If a travel day touches another Schengen country, it counts.</dd></div>
                <div><dt className="font-medium">After a permit ends</dt><dd>A short stay can start the next day without leaving. The handbook asks the traveller to register this with the authorities before the permit runs out.</dd></div>
                <div><dt className="font-medium">EU, EEA and Swiss citizens</dt><dd>The limit does not apply to them, so their days are left out.</dd></div>
                <div><dt className="font-medium">Short-stay visa</dt><dd>The sticker may allow fewer than {LIMIT} days. Then the sticker decides, and Crew90 asks you to check it.</dd></div>
              </dl>
            </section>

            <section>
              <h2>Points nobody has confirmed</h2>
              <p className="mt-2 max-w-[70ch]">We could not settle these from official sources. This is how Crew90 treats each one until someone does.</p>
              <dl className="mt-3 border-t border-line-strong">
                {OPEN_POINTS.map(([title, unknown, choice]) => (
                  <div key={title} className="grid gap-x-6 gap-y-1 border-b border-line py-3 sm:grid-cols-[13rem_1fr]">
                    <dt className="font-medium">{title}</dt>
                    <dd><p>{unknown}</p><p className="mt-1 text-quiet">{choice}</p></dd>
                  </div>
                ))}
              </dl>
            </section>

            <section>
              <h2>How we tested it</h2>
              <p className="mt-3 max-w-[70ch]">
                Two separate programs calculated a set of dated examples and agreed on all of them. The automated tests run those examples and random ones.
                The examples have not been compared with the European Commission&rsquo;s own calculator.
              </p>
            </section>
          </div>

          <aside className="space-y-8">
            <ResultNotices />
            <section>
              <h2 className="text-xl">Counted together</h2>
              <p className="mt-1 text-sm text-quiet">
                {SCHENGEN_CODES.length} countries, checked {longDate(parseDay(COUNTRIES_CHECKED_ON))} with the <Out href={SOURCE_COMMISSION}>Commission</Out> and <Out href={SOURCE_GOVUK}>GOV.UK</Out>.
              </p>
              <ul className="mt-2 columns-2 text-sm leading-7">{SCHENGEN_CODES.map((c) => <li key={c}>{COUNTRIES[c].name}</li>)}</ul>
            </section>
            <section>
              <h2 className="text-xl">Counted separately</h2>
              <p className="mt-1 text-sm">Cyprus has its own {LIMIT} days in {WINDOW}.</p>
            </section>
            <section>
              <h2 className="text-xl">Not counted</h2>
              <p className="mt-1 text-sm">Ireland, the United Kingdom and all other countries. They have their own rules, which Crew90 does not check.</p>
            </section>
            <section>
              <h2 className="text-xl">Dates covered</h2>
              <p className="mt-1 text-sm">
                Stays count from {longDate(EARLIEST_DAY)}, when Bulgaria and Romania fully joined. Results start on {longDate(FIRST_RESULT_DAY)}, the first day with a complete window.
              </p>
            </section>
          </aside>
        </div>
        <div className="mt-10 border-t border-line-strong pt-6"><RecordNotices /></div>
      </article>
    </SiteShell>
  );
}
