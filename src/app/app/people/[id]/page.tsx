import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit, Tick } from "@/components/form/action-form";
import { LabelChip } from "@/components/label-chip";
import { NOTICE_EXEMPTION, RecordNotices } from "@/components/notices";
import { ENTRY_BASIS_TEXT, EXEMPTION_TEXT, SOURCE_TEXT } from "@/lib/labels";
import { evaluateOne, jobsOf, personInput, segmentsOf, stayTitles } from "@/lib/plan";
import { countryName, longDate, parseDay, rangeText } from "@/lib/rules";
import { or404, requireWorkspace } from "@/lib/server";
import { listRoles } from "@/lib/services/people";
import { currentLink, LINK_DAYS } from "@/lib/services/links";
import { loadPerson } from "@/lib/services/plan";
import { overlaps } from "@/lib/stay-check";
import { dateIn } from "@/lib/today";
import { archivePersonAction, deleteExemptionAction, deletePersonAction } from "../actions";
import { PersonCount } from "../person-count";
import { ExemptionForm, PersonForm } from "../person-forms";
import { LinkPanel } from "../link-panel";
import { DeleteStay, StayForm } from "../stay-forms";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { row } = await or404(loadPerson(await requireWorkspace(), (await params).id));
  return { title: row.displayName };
}

export default async function PersonPage({ params }: Props) {
  const ctx = await requireWorkspace();
  const { id } = await params;
  const [{ row, role, stays, exemptions, person, jobs }, roles, link] = await Promise.all([or404(loadPerson(ctx, id)), listRoles(ctx), or404(currentLink(ctx, id))]);
  const input = personInput(person, jobs);
  const shared = overlaps(stays, ctx.today);
  const byId = new Map(stays.map((s) => [s.id, s]));
  const settings = { today: ctx.today, margin: ctx.margin, config: ctx.config };
  return (
    <div className="px-4 py-6 sm:px-6">
      <p><Link className="link" href="/app/people">Crew</Link></p>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1>{row.displayName}</h1>
        <LabelChip result={evaluateOne(input, ctx)} />
        <Link className="link sm:ml-auto" href={`/app/print/person/${id}`}>Print a statement</Link>
      </div>
      <p className="mt-1 text-quiet">{role ?? "No role"}. Enters as: {ENTRY_BASIS_TEXT[row.entryBasis]}{row.visaDays ? `, ${row.visaDays} days on the sticker` : ""}{row.archivedAt ? ", archived" : ""}</p>

      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6">
          <PersonCount input={input} settings={settings} titles={stayTitles(person, jobs)} />
          {jobs.length > 0 && (
            <section className="panel p-4 sm:p-5">
              <h2>Jobs</h2>
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {jobsOf(jobs, id).map(({ job, assignment }) => {
                  const mine = segmentsOf(job.legs, assignment);
                  return (
                    <li key={job.id} className="grid gap-x-4 py-2.5 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
                      <Link className="link font-medium" href={`/app/jobs/${job.id}`}>{job.name}</Link>
                      <span>
                        {rangeText(parseDay(mine[0]!.from), parseDay(mine[mine.length - 1]!.to))}
                        <span className="block text-sm text-quiet">{assignment.done ? "Actual dates recorded, see the stays below" : job.status === "confirmed" ? "Confirmed" : "Planned"}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <section className="panel p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h2>Recorded stays</h2>
              <Link className="link" href="/app/import">Import a CSV</Link>
            </div>
            {stays.length === 0 ? (
              <p className="mt-1 max-w-[60ch] text-quiet">No stays recorded yet. Add every trip since the first one that could still count, or import a CSV with the whole crew.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {[...stays].reverse().map((s) => {
                  const other = byId.get(shared.get(s.id) ?? "");
                  return (
                    <li key={s.id}>
                      <details>
                        <summary className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-2.5 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto]">
                          <span className="font-medium">{countryName(s.country)}</span>
                          <span className="max-sm:col-span-2 max-sm:row-start-2">
                            {s.to ? rangeText(parseDay(s.from), parseDay(s.to)) : `From ${longDate(parseDay(s.from))}, no exit date yet`}
                            <span className={`block text-sm ${s.estimated ? "text-check" : "text-quiet"}`}>{SOURCE_TEXT[s.source]}{s.note ? `: ${s.note}` : ""}</span>
                            {other && <span className="block text-sm text-quiet">Overlaps {countryName(other.country)} from {longDate(parseDay(other.from))}. Shared days count once.</span>}
                          </span>
                          <span className="link text-sm">Edit</span>
                        </summary>
                        <div className="max-w-md pt-2 pb-5">
                          <StayForm personId={row.id} stay={{ id: s.id, country: s.country, from: s.from, to: s.to, source: s.source, note: s.note }} />
                          <DeleteStay personId={row.id} id={s.id} />
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section className="panel p-4 sm:p-5"><RecordNotices /></section>
        </div>

        <div className="space-y-6">
          <section className="panel p-4 sm:p-5">
            <h2 className="mb-4">Add a stay</h2>
            <StayForm personId={row.id} />
          </section>
          {!row.archivedAt && (
            <section className="panel p-4 sm:p-5">
              <h2>Personal link</h2>
              <p className="mt-1 text-quiet">{row.displayName} can check these trips and jobs without an account, and tell you what is wrong. Nothing changes until you accept it.</p>
              <LinkPanel
                personId={row.id} days={LINK_DAYS}
                link={link && { until: dateIn(ctx.timeZone, link.expiresAt), opened: link.lastOpenedAt && dateIn(ctx.timeZone, Date.parse(link.lastOpenedAt)) }}
              />
            </section>
          )}
          <section className="panel p-4 sm:p-5">
            <h2>Exemptions</h2>
            {exemptions.length === 0 ? (
              <p className="mt-1 text-quiet">None. Add one if a permit, long-stay visa or similar reason means some days do not count.</p>
            ) : (
              <>
                <ul className="mt-2 divide-y divide-line border-y border-line">
                  {exemptions.map((e) => (
                    <li key={e.id} className="py-3">
                      <p className="font-medium">{EXEMPTION_TEXT[e.type].name}{e.country ? `, ${countryName(e.country)}` : ""}</p>
                      <p>{e.to ? rangeText(parseDay(e.from), parseDay(e.to)) : `From ${longDate(parseDay(e.from))}, no end date`}</p>
                      <p className="field-hint">{EXEMPTION_TEXT[e.type].effect}</p>
                      <ActionForm action={deleteExemptionAction} className="mt-2">
                        <input type="hidden" name="personId" value={row.id} />
                        <input type="hidden" name="id" value={e.id} />
                        <Submit className="btn btn-small">Remove</Submit>
                      </ActionForm>
                    </li>
                  ))}
                </ul>
                <p className="field-hint">{NOTICE_EXEMPTION}</p>
              </>
            )}
            <details className="mt-3">
              <summary className="btn">Add an exemption</summary>
              <div className="mt-4"><ExemptionForm personId={row.id} /></div>
            </details>
          </section>
          <section className="panel p-4 sm:p-5">
            <h2 className="mb-4">Details</h2>
            <PersonForm roles={roles.map((r) => r.name)} person={{ id: row.id, name: row.displayName, role, entryBasis: row.entryBasis, visaDays: row.visaDays }} />
            <ActionForm action={archivePersonAction} className="mt-5 border-t border-line pt-4">
              <input type="hidden" name="personId" value={row.id} />
              <input type="hidden" name="archived" value={row.archivedAt ? "no" : "yes"} />
              <Submit className="btn">{row.archivedAt ? "Bring back to the crew" : "Archive"}</Submit>
              <p className="field-hint">{row.archivedAt ? "Shows this person on the board again." : "Takes this person off the board and keeps their dates."}</p>
            </ActionForm>
          </section>
          <section className="panel p-4 sm:p-5">
            <h2>Data about {row.displayName}</h2>
            <p className="mt-1 mb-3 text-quiet">One file with everything Crew90 keeps about this person. Your notes on their stays are in it, so read it before you pass it on.</p>
            <a className="btn" href={`/app/export/person/${id}`} download>Download the data</a>
            <details className="mt-4 border-t border-line pt-4">
              <summary className="btn btn-danger">Delete {row.displayName}</summary>
              <ActionForm action={deletePersonAction} className="mt-4 space-y-3" label="Delete this person">
                <input type="hidden" name="personId" value={row.id} />
                <p>Deletes the trips, exemptions, personal link and places on jobs, in the live plan and in every copy. It cannot be undone.</p>
                <p className="field-hint">If you typed the name in a note, a job or the name of a plan, it stays there until you change it.</p>
                <Tick name="sure">I want to delete {row.displayName} for good.</Tick>
                <Submit className="btn btn-danger">Delete for good</Submit>
              </ActionForm>
            </details>
          </section>
        </div>
      </div>
    </div>
  );
}
