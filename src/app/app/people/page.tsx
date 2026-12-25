import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, Submit } from "@/components/form/action-form";
import { LabelChip } from "@/components/label-chip";
import { ENTRY_BASIS_TEXT } from "@/lib/labels";
import { evaluatePlan } from "@/lib/plan";
import { requireWorkspace } from "@/lib/server";
import { listArchived, listRoles } from "@/lib/services/people";
import { oldStays } from "@/lib/services/privacy";
import { loadPlan } from "@/lib/services/plan";
import { deleteRoleAction, renameRoleAction } from "./actions";
import { PersonForm } from "./person-forms";

export const metadata: Metadata = { title: "Crew" };

export default async function PeoplePage() {
  const ctx = await requireWorkspace();
  const [plan, roles, archived, old] = await Promise.all([loadPlan(ctx, ctx), listRoles(ctx), listArchived(ctx), oldStays(ctx, ctx.today)]);
  const results = evaluatePlan(plan);
  const roleName = new Map(roles.map((r) => [r.id, r.name]));
  return (
    <div className="px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Crew</h1>
        <Link className="btn" href="/app/import">Import a CSV</Link>
      </div>
      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-8">
          {plan.people.length === 0 ? (
            <section className="panel p-5">
              <h2>No crew yet</h2>
              <p className="mt-2 max-w-[60ch]">Add the first person with the form on this page, or import a CSV with everyone&rsquo;s past trips.</p>
            </section>
          ) : (
            <ul className="panel divide-y divide-line">
              {plan.people.map((p) => {
                const result = results.get(p.id)!;
                return (
                  <li key={p.id}>
                    <Link href={`/app/people/${p.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3 hover:bg-page md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]">
                      <span className="min-w-0">
                        <span className="block truncate text-lg font-medium">{p.name}</span>
                        <span className="block truncate text-sm text-quiet">{p.roleId ? roleName.get(p.roleId) : "No role"}</span>
                      </span>
                      <span className="text-sm text-quiet max-md:col-span-2 max-md:row-start-2 max-md:mt-1">
                        {ENTRY_BASIS_TEXT[p.entryBasis]}
                        {p.stays.length > 0 && <span>, {p.stays.length} {p.stays.length === 1 ? "stay" : "stays"}</span>}
                        {result.checks.length > 0 && <span className="block text-check">Check: {result.checks.map((c) => c.short).join("; ")}</span>}
                      </span>
                      <LabelChip result={result} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {roles.length > 0 && (
            <section>
              <h2>Roles</h2>
              <p className="mt-1 text-quiet">Used to match people to what a job needs.</p>
              <ul className="panel mt-3 divide-y divide-line">
                {roles.map((r) => (
                  <li key={r.id} className="px-4">
                    <details>
                      <summary className="flex items-baseline justify-between gap-4 py-3">
                        <span className="font-medium">{r.name}</span>
                        <span className="text-sm text-quiet">{r.people} {r.people === 1 ? "person" : "people"}</span>
                      </summary>
                      <div className="flex flex-wrap items-end gap-3 pb-4">
                        <ActionForm action={renameRoleAction} className="grid grid-cols-[minmax(0,16rem)_auto] items-end gap-x-3">
                          <input type="hidden" name="id" value={r.id} />
                          <Field label="Role name" name="name" defaultValue={r.name} maxLength={40} />
                          <Submit className="btn">Rename</Submit>
                        </ActionForm>
                        <ActionForm action={deleteRoleAction}>
                          <input type="hidden" name="id" value={r.id} />
                          <Submit className="btn btn-danger">Delete role</Submit>
                        </ActionForm>
                        {r.people > 0 && <p className="field-hint w-full">Deleting it leaves these people without a role.</p>}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {archived.length > 0 && (
            <section>
              <h2>Archived</h2>
              <p className="mt-1 text-quiet">Not on the board. Their dates are kept.</p>
              <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                {archived.map((p) => <li key={p.id}><Link className="link" href={`/app/people/${p.id}`}>{p.name}</Link></li>)}
              </ul>
            </section>
          )}
          {old.length > 0 && (
            <p>Some stays ended more than 12 months ago and no longer change any count from today on. <Link className="link" href="/app/settings#old-stays">Look at old stays</Link></p>
          )}
        </div>
        <section className="panel p-4 sm:p-5">
          <h2 className="mb-4">Add a person</h2>
          <PersonForm roles={roles.map((r) => r.name)} />
        </section>
      </div>
    </div>
  );
}
