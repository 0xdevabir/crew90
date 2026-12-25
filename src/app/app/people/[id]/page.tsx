import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/form/action-form";
import { LabelChip } from "@/components/label-chip";
import { NOTICE_EXEMPTION, ResultNotices } from "@/components/notices";
import { ENTRY_BASIS_TEXT, EXEMPTION_TEXT } from "@/lib/labels";
import { evaluateOne, personInput } from "@/lib/plan";
import { countryName, longDate, parseDay, rangeText } from "@/lib/rules";
import { or404, requireWorkspace } from "@/lib/server";
import { listRoles } from "@/lib/services/people";
import { loadPerson } from "@/lib/services/plan";
import { archivePersonAction, deleteExemptionAction } from "../actions";
import { ExemptionForm, PersonForm } from "../person-forms";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { row } = await or404(loadPerson(await requireWorkspace(), (await params).id));
  return { title: row.displayName };
}

export default async function PersonPage({ params }: Props) {
  const ctx = await requireWorkspace();
  const { id } = await params;
  const [{ row, role, exemptions, person }, roles] = await Promise.all([or404(loadPerson(ctx, id)), listRoles(ctx)]);
  const result = evaluateOne(personInput(person), ctx);
  return (
    <div className="px-4 py-6 sm:px-6">
      <p><Link className="link" href="/app/people">Crew</Link></p>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1>{row.displayName}</h1>
        <LabelChip result={result} />
      </div>
      <p className="mt-1 text-quiet">{role ?? "No role"}. Enters as: {ENTRY_BASIS_TEXT[row.entryBasis]}{row.visaDays ? `, ${row.visaDays} days on the sticker` : ""}{row.archivedAt ? ", archived" : ""}</p>

      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6">
          <section className="panel p-4 sm:p-5" aria-label="Result">
            <h2 className="text-3xl">{result.headline}</h2>
            {result.checks.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5">{result.checks.map((c) => <li key={c.code}>{c.text}</li>)}</ul>}
            <div className="mt-4"><ResultNotices exemptions={exemptions.length > 0} /></div>
          </section>
        </div>

        <div className="space-y-6">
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
        </div>
      </div>
    </div>
  );
}
