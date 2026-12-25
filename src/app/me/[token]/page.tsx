import type { Metadata } from "next";
import { RecordNotices, ResultNotices } from "@/components/notices";
import { getDb } from "@/lib/db";
import { countryName, longDate, parseDay, rangeText } from "@/lib/rules";
import { or404 } from "@/lib/server";
import { travellerView, type Sent } from "@/lib/services/corrections";
import { noteOpened, openLink } from "@/lib/services/links";
import { dateIn, todayIn } from "@/lib/today";
import { Answers, JobChange, StayChange, Withdraw } from "./forms";
import { MeShell } from "./shell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your trips", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Dates = { from: string; to: string | null };
const dates = ({ from, to }: Dates) => (to ? rangeText(parseDay(from), parseDay(to)) : `From ${longDate(parseDay(from))}, no exit date yet`);

function said({ kind, text }: Sent): string {
  if (kind === "confirm") return "You said these dates are right";
  if (kind === "remove") return "You said this did not happen or will not happen";
  if (text.dates) return `You suggested ${countryName(text.dates.country)}, ${dates(text.dates)}`;
  return `You suggested ${longDate(parseDay(text.own!.arrive!))} to ${longDate(parseDay(text.own!.depart!))}`;
}

function Status({ sent, company, token }: { sent: Sent; company: string; token: string }) {
  if (sent.status === "open") {
    return (
      <div className="mt-2 border-l-4 border-tight pl-3">
        <p><span className="font-medium">{said(sent)}.</span> Waiting for {company}.</p>
        <Withdraw token={token} id={sent.id} />
      </div>
    );
  }
  return <p className="mt-2 border-l-4 border-line-strong pl-3">{said(sent)}. {company} {sent.status} this.</p>;
}

export default async function TravellerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await or404(openLink(getDb(), token));
  const today = todayIn(link.timeZone);
  const view = await travellerView(link.ctx, today, link.personId);
  await noteOpened(getDb(), link.linkId);
  const { company } = link;
  return (
    <MeShell>
      <h1>{view.name}, are these dates right?</h1>
      <p className="mt-2 max-w-[60ch] text-lg">
        {company} uses them to count your days in the Schengen area. Confirm each one, or say what is wrong. Nothing changes until they accept it.
      </p>

      {view.jobs.length > 0 && (
        <section className="mt-8">
          <h2>Planned jobs</h2>
          <ul className="panel mt-3 divide-y divide-line">
            {view.jobs.map((j) => (
              <li key={j.id} className="p-4">
                <h3>{j.name}</h3>
                <p className="text-sm text-quiet">{j.confirmed ? "Confirmed job" : "Not confirmed yet"}</p>
                <ul className="mt-2">
                  {j.parts.map((p, i) => <li key={i} className="flex flex-wrap justify-between gap-x-4"><span className="font-medium">{countryName(p.country)}</span><span>{dates(p)}</span></li>)}
                </ul>
                {j.sent && <Status sent={j.sent} company={company} token={token} />}
                {j.sent?.status !== "open" && (
                  <Answers token={token} about="job" id={j.id} canConfirm={!(j.sent?.status === "accepted" && j.sent.kind === "confirm")} remove="I am not on this job" name={j.name}>
                    <JobChange token={token} id={j.id} arrive={j.parts[0]!.from} depart={j.parts[j.parts.length - 1]!.to} />
                  </Answers>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2>Trips in the last 12 months</h2>
        {view.stays.length === 0 ? <p className="mt-1 text-quiet">None recorded. Add any trip to Europe below.</p> : (
          <ul className="panel mt-3 divide-y divide-line">
            {view.stays.map((s) => (
              <li key={s.id} className="p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <h3>{countryName(s.country)}</h3>
                  <span>{dates(s)}</span>
                </div>
                {s.confirmed && !s.sent && <p className="text-sm text-clear">You confirmed these dates.</p>}
                {s.sent && !(s.confirmed && s.sent.status === "accepted") && <Status sent={s.sent} company={company} token={token} />}
                {s.confirmed && s.sent?.status === "accepted" && <p className="text-sm text-clear">You confirmed these dates.</p>}
                {s.sent?.status !== "open" && (
                  <Answers token={token} about="stay" id={s.id} canConfirm={!s.confirmed} remove="This trip did not happen" name={`${countryName(s.country)}, ${dates(s)}`}>
                    <StayChange token={token} stay={s} />
                  </Answers>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2>Add a missing trip</h2>
        <p className="mt-1 text-quiet">Include every trip to Europe since {longDate(parseDay(today) - 365)}, for work or not. Do not send passport numbers.</p>
        {view.added.length > 0 && (
          <ul className="panel mt-3 divide-y divide-line">
            {view.added.map((a) => (
              <li key={a.id} className="px-4 py-3">
                <p><span className="font-medium">{countryName(a.dates.country)},</span> {dates(a.dates)}</p>
                <p className="text-sm text-quiet">{a.status === "open" ? `Waiting for ${company}.` : `${company} ${a.status} this.`}</p>
                {a.status === "open" && <Withdraw token={token} id={a.id} />}
              </li>
            ))}
          </ul>
        )}
        <div className="panel mt-3 p-4"><StayChange token={token} /></div>
      </section>

      <div className="mt-8 space-y-5">
        <ResultNotices />
        <RecordNotices />
        <p className="border-t border-line-strong pt-4 text-sm text-quiet">
          This page shows only your own trips and jobs. The link works until {dateIn(link.timeZone, link.expiresAt)}. Anyone who has it can open this page, so do not pass it on.
        </p>
      </div>
    </MeShell>
  );
}
