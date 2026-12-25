import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DemoOffer } from "../open-demo";
import { ActionForm, Field, Submit } from "@/components/form/action-form";
import { currentSession } from "@/lib/server";
import { signUp } from "../actions";
import { BrowserTimeZone } from "./time-zone";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignUpPage() {
  if (await currentSession()) redirect("/app");
  return (
    <>
      <h1>Create an account</h1>
      <p className="mt-2">One account holds one company&rsquo;s crew and plans.</p>
      <ActionForm action={signUp} className="mt-5 space-y-4">
        <Field label="Company or tour name" name="workspaceName" autoComplete="organization" maxLength={80} required />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={10} required hint="At least 10 characters. Crew90 sends no email, so keep it somewhere safe: it cannot be reset." />
        <BrowserTimeZone />
        <Submit>Create account</Submit>
      </ActionForm>
      <p className="mt-6">Already have one? <Link className="link" href="/login">Log in</Link></p>
      <DemoOffer />
    </>
  );
}
