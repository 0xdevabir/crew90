import { connection } from "next/server";
import Link from "next/link";
import { DaysReturn } from "@/components/landing/days-return";
import { TryBoard } from "@/components/landing/try-board";
import { RecordNotices, ResultNotices } from "@/components/notices";
import { SiteShell } from "@/components/site-shell";
import { demoPlan } from "@/lib/demo/plan";
import { LIMIT } from "@/lib/rules";
import { todayIn } from "@/lib/today";
import { OpenDemo } from "./(account)/open-demo";

const ANSWERS: [string, string][] = [
  ["Who goes over, and on which date?", "Every past stay and every booked job is counted day by day. You get a name and the first day over, and the trips behind that number."],
  ["Who can go instead?", "For each problem, Crew90 lists people with the same role who stay inside the limit, the last day someone could leave the job, and nearby dates that would work."],
  ["What if the job moves?", "Drag it on the board and the labels change as you go. Copy the whole plan to try a bigger change, then compare the two."],
  ["When does each person have to leave?", "The date is on the printed sheet and in a calendar file, one entry for each trip."],
  ["Are the dates right?", "Send each traveller a private link to confirm or correct their own dates. They need no account and see nobody else. You accept or decline each change."],
  ["Do I have to type it all in?", "No. Import a CSV of past trips. Each stay keeps its source, such as a stamp, a ticket or an estimate."],
];

export default async function Home() {
  // The example dates are set around today, so the page is made on each visit.
  await connection();
  const plan = demoPlan(todayIn());
  return (
    <SiteShell>
      <div className="mx-auto max-w-[84rem] px-4 sm:px-6">
        <section className="grid items-end gap-x-12 gap-y-6 pt-8 pb-8 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_26rem]">
          <h1 className="max-w-[17ch] text-[2.75rem] leading-none sm:text-6xl lg:text-7xl">Know who runs out of Schengen days before you book</h1>
          <div>
            <p className="text-lg">Crew90 plans European jobs for a whole non-EU crew. It shows who goes over {LIMIT} days, on which date, and who can go instead.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <OpenDemo className="btn btn-main" />
              <Link className="btn" href="/check">Check one person, free</Link>
            </div>
          </div>
        </section>

        <section aria-label="Try the planning board" className="border-t-[3px] border-ink pt-4 pb-14">
          <p className="mb-4 max-w-[80ch]">
            <strong className="font-medium">Example data.</strong> The company, people and dates are invented. This is the working board, so pick a person, swap someone or move a job. Nothing here is saved.
          </p>
          <TryBoard plan={plan} />
        </section>

        <section className="border-t border-line-strong py-14"><DaysReturn /></section>

        <section className="border-t border-line-strong py-14">
          <h2 className="text-3xl">What a planner asks</h2>
          <dl className="mt-5 border-t border-line">
            {ANSWERS.map(([question, answer]) => (
              <div key={question} className="grid gap-x-12 gap-y-1 border-b border-line py-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
                <dt className="font-head text-xl leading-tight font-semibold">{question}</dt>
                <dd className="max-w-[70ch]">{answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="border-t border-line-strong py-14">
          <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
            <h2 className="text-3xl">What it cannot tell you</h2>
            <div className="max-w-[70ch] space-y-4">
              <ResultNotices />
              <p>
                Some points of the rule are not settled in any official source we could find. For each one, Crew90 takes the careful reading or asks you to check.{" "}
                <Link className="link" href="/method">See how the days are counted and what is unconfirmed</Link>
              </p>
              <p>Crew90 never asks for a passport number, a nationality or a date of birth. <Link className="link" href="/privacy">Read what it stores</Link></p>
            </div>
          </div>
          <div className="mt-8 border-t border-line pt-6"><RecordNotices /></div>
        </section>
      </div>
    </SiteShell>
  );
}
