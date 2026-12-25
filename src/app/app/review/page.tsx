import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/form/action-form";
import { LabelChip } from "@/components/label-chip";
import { ResultNotices } from "@/components/notices";
import { evaluateOne, personInput, segmentsOf, type Correction } from "@/lib/plan";
import { countryName, longDate, parseDay, rangeText } from "@/lib/rules";
import { requireWorkspace } from "@/lib/server";
import { isOver, openCorrections, type OpenItem } from "@/lib/services/corrections";
import { dateIn } from "@/lib/today";
import { decideAction } from "./actions";

export const metadata: Metadata = { title: "Review" };

type Dates = { country: Parameters<typeof countryName>[0]; from: string; to: string | null };
const span = ({ from, to }: Pick<Dates, "from" | "to">) => (to ? rangeText(parseDay(from), parseDay(to)) : `from ${longDate(parseDay(from))}, no exit date yet`);
const whole = (parts: Dates[]) => span({ from: parts[0]!.from, to: parts[parts.length - 1]!.to });

/** What was sent, what the plan says now, and what accepting does. */
function describe(c: Correction, today: string): { title: string; now: string | null; sent: string; effect: string } {
  if (c.kind === "add") {
    return { title: "A trip is missing", now: null, sent: `${countryName(c.dates.country)}, ${span(c.dates)}`, effect: "Adds this stay." };
  }
  if ("stay" in c) {
    const now = `${countryName(c.stay.country)}, ${span(c.stay)}`;
    if (c.kind === "change") return { title: "Other dates for a trip", now, sent: `${countryName(c.dates.country)}, ${span(c.dates)}`, effect: "Changes the stay to these dates." };
    if (c.kind === "remove") return { title: "This trip did not happen", now, sent: "Remove it", effect: "Deletes this stay." };
    return { title: "These dates are right", now, sent: "The same dates", effect: "Marks the stay as confirmed by the traveller." };
  }
  const now = `${c.job.name}, ${whole(segmentsOf(c.job.legs, c.assignment))}`;
  const over = isOver(c, today);
  if (c.kind === "change") return { title: "Other dates for a job", now, sent: whole(segmentsOf(c.job.legs, c.own)), effect: over ? "Records these as the actual dates." : "Sets these as their own dates on the job." };
  if (c.kind === "remove") return { title: "Not on this job", now, sent: "Take them off the job", effect: "Takes this person off the job." };
  return { title: "Job dates are right", now, sent: "The same dates", effect: over ? "Records these as the actual dates." : "Changes nothing in the plan. It notes that the traveller agrees." };
}

export default async function ReviewPage() {
  const ctx = await requireWorkspace();
  const { plan, people } = await openCorrections(ctx, ctx);
  return (
    <div className="px-4 py-6 sm:px-6">
      <div className="max-w-5xl">
        <h1>Review</h1>
        <p className="mt-1 max-w-[65ch] text-quiet">What travellers sent through their personal links. Nothing changes until you accept it.</p>
        {people.length === 0 ? (
          <section className="panel mt-5 p-5">
            <h2>Nothing to review</h2>
            <p className="mt-2 max-w-[60ch]">Open someone in <Link className="link" href="/app/people">Crew</Link> and make a personal link. When they confirm or correct a date, it appears here.</p>
          </section>
        ) : (
          <>
            <div className="mt-5 space-y-6">
              {people.map(({ person, items }) => (
                <section key={person.id} className="panel">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line-strong px-4 py-3">
                    <h2><Link className="hover:underline" href={`/app/people/${person.id}`}>{person.name}</Link></h2>
                    <span className="flex items-center gap-2 text-quiet">Now <LabelChip result={evaluateOne(personInput(person, plan.jobs), plan)} /></span>
                  </div>
                  <ul className="divide-y divide-line">{items.map((item) => <Item key={item.id} item={item} name={person.name} today={ctx.today} sent={dateIn(ctx.timeZone, Date.parse(item.sentAt))} />)}</ul>
                </section>
              ))}
            </div>
            <div className="mt-5"><ResultNotices exemptions={people.some((p) => p.person.exemptions.length > 0)} /></div>
          </>
        )}
      </div>
    </div>
  );
}

function Item({ item, name, today, sent }: { item: OpenItem; name: string; today: string; sent: string }) {
  const { correction: c, after, moved } = item;
  const text = c && describe(c, today);
  const stale = moved && c?.kind === "confirm";
  return (
    <li className="grid gap-x-8 gap-y-3 p-4 md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <h3>{text?.title ?? "No longer in the plan"}</h3>
        <p className="text-sm text-quiet">Sent {sent}</p>
        {text ? (
          <dl className="mt-2 grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1">
            {text.now && <><dt className="text-quiet">In the plan</dt><dd>{text.now}</dd></>}
            <dt className="text-quiet">{name.split(" ")[0]} says</dt><dd className="font-medium">{text.sent}</dd>
            <dt className="text-quiet">If accepted</dt>
            <dd>{stale ? "The dates changed after this was sent. Decline it and ask again." : text.effect} {!stale && after && <span className="ml-1 inline-block align-middle"><LabelChip result={after} /></span>}</dd>
          </dl>
        ) : <p className="mt-2">The trip or job this was about has been removed since.</p>}
        {moved && !stale && <p className="mt-2 text-check">The dates in the plan changed after this was sent.</p>}
      </div>
      <ActionForm action={decideAction} className="flex flex-wrap items-center gap-2 self-center" label={`Decide on ${text?.title.toLowerCase() ?? "this"}`}>
        <input type="hidden" name="id" value={item.id} />
        {c && !stale && <Submit name="answer" value="accept">Accept</Submit>}
        <Submit className="btn" name="answer" value="decline">Decline</Submit>
      </ActionForm>
    </li>
  );
}
