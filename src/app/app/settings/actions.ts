"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import * as s from "@/lib/schemas";
import { requireWorkspace, runForm } from "@/lib/server";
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
