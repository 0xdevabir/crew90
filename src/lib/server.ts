import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { getDb } from "./db";
import { endSession, readSession, SESSION_MS } from "./auth/accounts";
import { appUrl } from "./env";
import { InputError, NotFoundError } from "./errors";
import type { FormState } from "./form-state";
import type { RuleConfig } from "./rules";
import { readRuleConfig } from "./schemas";
import type { Ctx } from "./services/workspace";
import { todayIn } from "./today";

const COOKIE = "crew90_session";

export async function startSession(token: string): Promise<void> {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: appUrl().startsWith("https:"), path: "/", maxAge: SESSION_MS / 1000,
  });
}

export async function stopSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await endSession(getDb(), token);
  jar.delete(COOKIE);
}

export const currentSession = cache(async () => readSession(getDb(), (await cookies()).get(COOKIE)?.value));

export type Signed = Ctx & {
  email: string; name: string; timeZone: string; margin: number; config: RuleConfig; isDemo: boolean; today: string;
};

/** The signed-in planner's workspace, or the login page. */
export const requireWorkspace = cache(async (): Promise<Signed> => {
  const session = await currentSession();
  if (!session) redirect("/login");
  const w = session.workspace;
  return {
    db: getDb(), workspaceId: w.id, email: session.user.email, name: w.name, timeZone: w.timeZone, margin: w.margin,
    config: readRuleConfig(w.ruleConfig), isDemo: w.isDemo, today: todayIn(w.timeZone),
  };
});

/** Turns "not yours or not there" into the 404 page. */
export async function or404<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/** Checks the form, runs the work, and turns mistakes into messages beside the fields. */
export async function runForm<S extends z.ZodType>(schema: S, form: FormData, work: (input: z.output<S>) => Promise<FormState | void>): Promise<FormState> {
  const raw: Record<string, unknown> = {};
  for (const key of new Set(form.keys())) if (!key.startsWith("$")) raw[key] = form.get(key);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const { fieldErrors, formErrors } = z.flattenError(parsed.error);
    const fields = Object.fromEntries(Object.entries(fieldErrors as Record<string, string[]>).map(([k, v]) => [k, v[0]!]));
    return { fields, error: formErrors[0] ?? "Some fields need fixing." };
  }
  try {
    return (await work(parsed.data)) ?? { ok: true };
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    if (error instanceof InputError) return error.field ? { fields: { [error.field]: error.message }, error: "Some fields need fixing." } : { error: error.message };
    throw error;
  }
}

/** Best guess at who is calling, only used to slow down abuse. */
export async function callerKey(): Promise<string> {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
