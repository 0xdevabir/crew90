"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import * as s from "@/lib/schemas";
import { requireWorkspace, runForm } from "@/lib/server";
import { accept, decline } from "@/lib/services/corrections";

export async function decideAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(z.object({ id: s.recordId, answer: z.enum(["accept", "decline"]) }), form, async ({ id, answer }) => {
    if (answer === "accept") await accept(ctx, ctx.today, id);
    else await decline(ctx, id);
    revalidatePath("/app", "layout");
    revalidatePath("/me/[token]", "page");
  });
}
