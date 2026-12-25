"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { ENTRY_BASES, EXEMPTION_TYPES, LIMIT } from "@/lib/rules";
import * as s from "@/lib/schemas";
import { requireWorkspace, runForm } from "@/lib/server";
import { addExemption, addPerson, deleteExemption, deleteRole, renameRole, setArchived, updatePerson } from "@/lib/services/people";
import { deletePerson } from "@/lib/services/privacy";

const details = z.object({
  displayName: s.line("a name", 60),
  role: s.optional(s.line("a role", 40)),
  entryBasis: z.enum(ENTRY_BASES),
  visaDays: s.optional(z.coerce.number({ error: "Enter a number." }).int("Enter a whole number.").min(1, "Use 1 or more.").max(LIMIT, `Use ${LIMIT} or less.`)),
});

const refresh = () => revalidatePath("/app", "layout");

export async function addPersonAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  let id = "";
  const state = await runForm(details, form, async (input) => { id = await addPerson(ctx, input); });
  if (!id) return state;
  refresh();
  redirect(`/app/people/${id}`);
}

export async function updatePersonAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(details.extend({ personId: s.recordId }), form, async ({ personId, ...input }) => {
    await updatePerson(ctx, personId, input);
    refresh();
    return { ok: true, message: "Details saved." };
  });
}

export async function archivePersonAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(z.object({ personId: s.recordId, archived: z.enum(["yes", "no"]) }), form, async (input) => {
    await setArchived(ctx, input.personId, input.archived === "yes");
    refresh();
  });
}

export async function deletePersonAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  const state = await runForm(z.object({ personId: s.recordId, sure: s.checked("Tick the box to delete this person.") }), form, async ({ personId }) => {
    await deletePerson(ctx, personId);
  });
  if (!state.ok) return state;
  refresh();
  redirect("/app/people");
}

const exemption = z.object({
  personId: s.recordId,
  type: z.enum(EXEMPTION_TYPES),
  country: s.optional(s.country),
  from: s.isoDate("the first valid day", "2000-01-01"),
  to: s.optional(s.isoDate("the last valid day", "2000-01-01")),
  acknowledged: s.checked("Tick the box to add this exemption."),
});

export async function addExemptionAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(exemption, form, async ({ personId, type, country, from, to }) => {
    await addExemption(ctx, personId, { type, country, from, to });
    refresh();
    return { ok: true, message: "Exemption added." };
  });
}

export async function deleteExemptionAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(z.object({ personId: s.recordId, id: s.recordId }), form, async (input) => {
    await deleteExemption(ctx, input.personId, input.id);
    refresh();
  });
}

export async function renameRoleAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(z.object({ id: s.recordId, name: s.line("a role", 40) }), form, async (input) => {
    await renameRole(ctx, input.id, input.name);
    refresh();
    return { ok: true, message: "Role renamed." };
  });
}

export async function deleteRoleAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(z.object({ id: s.recordId }), form, async (input) => {
    await deleteRole(ctx, input.id);
    refresh();
  });
}
