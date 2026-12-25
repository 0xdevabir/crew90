"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { MAX_BYTES, type DateOrder, type ImportResult } from "@/lib/csv/read-import";
import { decodeText } from "@/lib/csv/parse";
import { STAY_SOURCES } from "@/lib/db/schema";
import { InputError } from "@/lib/errors";
import type { FormState } from "@/lib/form-state";
import * as s from "@/lib/schemas";
import { requireWorkspace, runForm } from "@/lib/server";
import { addStay, deleteStay, previewImport, saveImport, updateStay, type ImportSummary } from "@/lib/services/stays";

const stay = z.object({
  personId: s.recordId,
  id: s.optional(s.recordId),
  country: s.country,
  from: s.isoDate("the entry date"),
  to: s.optional(s.isoDate("the exit date")),
  source: z.enum(STAY_SOURCES, "Choose where the dates come from."),
  note: z.string().trim().max(200, "Use at most 200 characters."),
});

export async function saveStayAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(stay, form, async ({ personId, id, ...input }) => {
    if (id) await updateStay(ctx, ctx.today, personId, id, input);
    else await addStay(ctx, ctx.today, personId, input);
    revalidatePath("/app", "layout");
    return { ok: true, message: id ? "Stay saved." : "Stay added." };
  });
}

export async function deleteStayAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(z.object({ personId: s.recordId, id: s.recordId }), form, async ({ personId, id }) => {
    await deleteStay(ctx, personId, id);
    revalidatePath("/app", "layout");
  });
}

export type ImportState = { error?: string; result?: ImportResult; saved?: ImportSummary };

const importForm = z.object({ order: z.enum(["dmy", "mdy"]).nullable(), source: z.enum(STAY_SOURCES), save: z.boolean() });

/** Previews a file, or saves its valid rows. The file is read again each time, so nothing from the browser's preview is trusted. */
export async function importAction(form: FormData): Promise<ImportState> {
  const ctx = await requireWorkspace();
  const file = form.get("file");
  const options = importForm.safeParse({ order: form.get("order") || null, source: form.get("source"), save: form.get("save") === "yes" });
  if (!options.success || !(file instanceof File)) return { error: "Choose a CSV file." };
  if (file.size === 0) return { error: "The file is empty." };
  if (file.size > MAX_BYTES) return { error: "The file is larger than 5 MB. Split it into smaller files." };
  const text = decodeText(new Uint8Array(await file.arrayBuffer()));
  if (text.includes("\0")) return { error: "This is not a CSV file. In your spreadsheet, choose “Save as” and then CSV." };
  const { order, source, save }: { order: DateOrder | null; source: (typeof STAY_SOURCES)[number]; save: boolean } = options.data;
  if (!save) {
    const result = await previewImport(ctx, ctx.today, text, order);
    return result.error ? { error: result.error } : { result };
  }
  try {
    const saved = await saveImport(ctx, ctx.today, text, order, source);
    revalidatePath("/app", "layout");
    return { saved };
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    throw error;
  }
}
