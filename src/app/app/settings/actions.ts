"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import * as s from "@/lib/schemas";
import { requireWorkspace, runForm, stopSession } from "@/lib/server";
import { deleteOldStays, deleteWorkspace } from "@/lib/services/privacy";
import { saveSettings } from "@/lib/services/workspace";

const schema = z.object({
  name: s.line("a name"),
  timeZone: s.timeZone,
  margin: s.margin,
  cyprusJoins: s.optional(s.isoDate()),
  permitOtherCountryDays: z.enum(["count", "exclude"]),
});

export async function saveSettingsAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(schema, form, async (input) => {
    await saveSettings(ctx, input);
    revalidatePath("/app", "layout");
    return { ok: true, message: "Settings saved." };
  });
}

export async function deleteOldStaysAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(z.object({ sure: s.checked("Tick the box to delete old stays.") }), form, async () => {
    await deleteOldStays(ctx, ctx.today);
    revalidatePath("/app", "layout");
  });
}

export async function deleteWorkspaceAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  const state = await runForm(z.object({ name: s.line("the name") }), form, ({ name }) => deleteWorkspace(ctx, name));
  if (!state.ok) return state;
  await stopSession();
  redirect("/login?deleted");
}
