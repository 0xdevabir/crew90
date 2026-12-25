"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { countAttempt, createAccount, createSession, logIn } from "@/lib/auth/accounts";
import { getDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import * as s from "@/lib/schemas";
import { callerKey, currentSession, runForm, startSession, stopSession } from "@/lib/server";
import { createDemo } from "@/lib/services/demo";

const signUpSchema = z.object({
  email: s.email,
  password: s.newPassword,
  workspaceName: s.line("your company or tour name"),
  timeZone: s.timeZone.catch("Europe/London"),
});

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const state = await runForm(signUpSchema, form, async (input) => {
    const db = getDb();
    await countAttempt(db, `signup:${await callerKey()}`, 30);
    const { userId } = await createAccount(db, input);
    await startSession(await createSession(db, userId));
  });
  if (state.ok) redirect("/app");
  return state;
}

const logInSchema = z.object({ email: s.email, password: z.string().min(1, "Enter your password.").max(200, "Use at most 200 characters.") });

export async function logInAction(_: FormState, form: FormData): Promise<FormState> {
  const state = await runForm(logInSchema, form, async ({ email, password }) => {
    await startSession(await logIn(getDb(), email, password));
  });
  if (state.ok) redirect("/app");
  return state;
}

/** Each visitor gets a private copy. Someone already signed in keeps their own workspace. */
export async function openDemo(): Promise<FormState> {
  if (!(await currentSession())) {
    const state = await runForm(z.object({}), new FormData(), async () => {
      const db = getDb();
      await countAttempt(db, `demo:${await callerKey()}`, 30);
      const { userId } = await createDemo(db);
      await startSession(await createSession(db, userId));
    });
    if (!state.ok) return state;
  }
  redirect("/app");
}

export async function logOut(): Promise<void> {
  await stopSession();
  redirect("/login");
}
