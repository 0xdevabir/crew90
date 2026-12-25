import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DemoOffer } from "../open-demo";
import { ActionForm, Field, Submit } from "@/components/form/action-form";
import { currentSession } from "@/lib/server";
import { logInAction } from "../actions";

export const metadata: Metadata = { title: "Log in" };

export default async function LogInPage() {
  if (await currentSession()) redirect("/app");
  return (
    <>
      <h1>Log in</h1>
      <ActionForm action={logInAction} className="mt-5 space-y-4">
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        <Submit>Log in</Submit>
      </ActionForm>
      <p className="mt-6">No account yet? <Link className="link" href="/signup">Create one</Link></p>
      <DemoOffer />
    </>
  );
}
