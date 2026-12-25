"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import * as s from "@/lib/schemas";
import { runForm } from "@/lib/server";
import { suggest, withdraw } from "@/lib/services/corrections";
import { openLink } from "@/lib/services/links";
import { todayIn } from "@/lib/today";

const token = z.string().max(100);
const stay = { country: s.country, from: s.isoDate("the entry date"), to: s.optional(s.isoDate("the exit date")) };

/** Opens the link again for every request. Who it belongs to never comes from the form. */
async function sender(value: string) {
  const link = await openLink(getDb(), value);
  return { ...link, today: todayIn(link.timeZone) };
}
function refresh() {
  revalidatePath("/me/[token]", "page");
  revalidatePath("/app", "layout");
}

const SENT: FormState = { ok: true, message: "Sent." };

export async function answerAction(_: FormState, form: FormData): Promise<FormState> {
  const input = z.object({ token, about: z.enum(["stay", "job"]), id: s.recordId, kind: z.enum(["confirm", "remove"]) });
  return runForm(input, form, async ({ token, about, id, kind }) => {
    const { ctx, today, personId } = await sender(token);
    await suggest(ctx, today, personId, about === "stay" ? { kind, stayId: id } : { kind, assignmentId: id });
    refresh();
    return SENT;
  });
}

export async function changeStayAction(_: FormState, form: FormData): Promise<FormState> {
  return runForm(z.object({ token, id: s.optional(s.recordId), ...stay }), form, async ({ token, id, ...dates }) => {
    const { ctx, today, personId } = await sender(token);
    await suggest(ctx, today, personId, id ? { kind: "change", stayId: id, dates } : { kind: "add", dates });
    refresh();
    return SENT;
  });
}

export async function changeJobAction(_: FormState, form: FormData): Promise<FormState> {
  const input = z.object({ token, id: s.recordId, arrive: s.isoDate("the first day"), depart: s.isoDate("the last day") });
  return runForm(input, form, async ({ token, id, arrive, depart }) => {
    const { ctx, today, personId } = await sender(token);
    await suggest(ctx, today, personId, { kind: "change", assignmentId: id, own: { arrive, depart } });
    refresh();
    return SENT;
  });
}

export async function withdrawAction(_: FormState, form: FormData): Promise<FormState> {
  return runForm(z.object({ token, id: s.recordId }), form, async ({ token, id }) => {
    const { ctx, personId } = await sender(token);
    await withdraw(ctx, personId, id);
    refresh();
  });
}
