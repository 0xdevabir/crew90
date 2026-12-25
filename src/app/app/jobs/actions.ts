"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { STAY_SOURCES } from "@/lib/db/schema";
import type { FormState } from "@/lib/form-state";
import { planHref } from "@/lib/plan-href";
import * as s from "@/lib/schemas";
import { requireWorkspace, runForm } from "@/lib/server";
import { addJob, applyToPlan, assign, deleteJob, recordActual, reopen, setOwnDates, unassign, updateJob } from "@/lib/services/jobs";

const date = z.string().max(10);
const jobForm = z.object({
  id: s.optional(s.recordId),
  scenarioId: s.optional(s.recordId),
  name: s.line("a name for the job"),
  status: z.enum(["planned", "confirmed"], "Choose planned or confirmed."),
  note: z.string().trim().max(1000, "Use at most 1,000 characters."),
  legs: s.json(z.array(z.object({ country: s.country, from: date, to: date, gapBefore: z.enum(["stays", "leaves"]) }, "Choose a country and dates for every leg.")).max(40, "Use at most 40 legs.")),
  needs: s.json(z.array(z.object({
    role: s.line("a role on every line", 40),
    quantity: z.number("Enter how many people.").int("Enter a whole number of people.").min(1, "Enter at least 1 person.").max(99, "Enter at most 99 people."),
  })).max(30, "Use at most 30 roles.")),
});

export async function saveJobAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(jobForm, form, async ({ id, scenarioId, ...input }) => {
    if (!id) {
      const made = await addJob(ctx, scenarioId, input);
      revalidatePath("/app", "layout");
      redirect(`/app/jobs/${made}`);
    }
    const { reset } = await updateJob(ctx, id, input);
    revalidatePath("/app", "layout");
    return { ok: true, message: reset.length ? `Job saved. The own dates of ${reset.join(", ")} no longer fit, so they are back to the whole job.` : "Job saved." };
  });
}

export async function deleteJobAction(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireWorkspace();
  return runForm(z.object({ id: s.recordId }), form, async ({ id }) => {
    const { isLive, scenarioId } = await deleteJob(ctx, id);
    revalidatePath("/app", "layout");
    redirect(planHref("/app/jobs", { isLive, id: scenarioId }));
  });
}

/** Changes that need nothing more than ids and dates share this shape. */
async function change<S extends z.ZodType>(schema: S, form: FormData, work: (ctx: Awaited<ReturnType<typeof requireWorkspace>>, input: z.output<S>) => Promise<unknown>, message?: string) {
  const ctx = await requireWorkspace();
  return runForm(schema, form, async (input) => {
    await work(ctx, input);
    revalidatePath("/app", "layout");
    return { ok: true, message };
  });
}

const edit = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("move"), jobId: s.recordId, days: z.number().int().min(-1100).max(1100) }),
  z.object({ kind: z.literal("swap"), assignmentId: s.recordId, personId: s.recordId }),
  z.object({ kind: z.literal("dates"), assignmentId: s.recordId, arrive: s.isoDate().nullable(), depart: s.isoDate().nullable() }),
]);

export async function editPlanAction(_: FormState, form: FormData): Promise<FormState> {
  return change(z.object({ edit: s.json(edit) }), form, (ctx, input) => applyToPlan(ctx, input.edit));
}

export async function assignAction(_: FormState, form: FormData): Promise<FormState> {
  return change(z.object({ jobId: s.recordId, personId: s.recordId }), form, (ctx, { jobId, personId }) => assign(ctx, jobId, personId));
}

const one = z.object({ id: s.recordId });

export async function unassignAction(_: FormState, form: FormData): Promise<FormState> {
  return change(one, form, (ctx, { id }) => unassign(ctx, id));
}

export async function reopenAction(_: FormState, form: FormData): Promise<FormState> {
  return change(one, form, (ctx, { id }) => reopen(ctx, id));
}

export async function ownDatesAction(_: FormState, form: FormData): Promise<FormState> {
  const schema = z.object({ id: s.recordId, arrive: s.optional(s.isoDate("the arrival")), depart: s.optional(s.isoDate("the departure")) });
  return change(schema, form, (ctx, { id, arrive, depart }) => setOwnDates(ctx, id, arrive, depart), "Dates saved.");
}

export async function recordActualAction(_: FormState, form: FormData): Promise<FormState> {
  const schema = z.object({
    id: s.recordId,
    source: z.enum(STAY_SOURCES, "Choose where the dates come from."),
    stays: s.json(z.array(z.object({ country: s.country, from: date, to: date }, "Choose a country and dates for every line.")).max(40)),
  });
  return change(schema, form, (ctx, { id, source, stays }) => recordActual(ctx, ctx.today, id, stays, source));
}
