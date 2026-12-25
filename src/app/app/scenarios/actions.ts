"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import * as s from "@/lib/schemas";
import { requireWorkspace, runForm } from "@/lib/server";
import { copyScenario, deleteCopy, makeLive } from "@/lib/services/scenarios";

export async function copyAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(z.object({ from: s.recordId, name: s.line("a name for the copy", 60) }), form, async ({ from, name }) => {
    const id = await copyScenario(ctx, from, name);
    revalidatePath("/app", "layout");
    redirect(`/app?plan=${id}`);
  });
}

export async function deleteCopyAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(z.object({ id: s.recordId }), form, async ({ id }) => {
    await deleteCopy(ctx, id);
    revalidatePath("/app", "layout");
    return { ok: true };
  });
}

export async function makeLiveAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(z.object({ id: s.recordId }), form, async ({ id }) => {
    await makeLive(ctx, ctx.today, id);
    revalidatePath("/app", "layout");
    redirect("/app");
  });
}
