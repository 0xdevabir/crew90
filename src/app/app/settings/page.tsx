import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, Submit } from "@/components/form/action-form";
import { LIMIT, longDate, parseDay } from "@/lib/rules";
import { requireWorkspace } from "@/lib/server";
import { saveSettingsAction } from "./actions";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const w = await requireWorkspace();
  const zones = [...new Set([w.timeZone, "UTC", ...Intl.supportedValuesOf("timeZone")])].sort();
  return (
    <div className="px-4 py-6 sm:px-6">
      <h1>Settings</h1>
      <div className="mt-5 grid max-w-5xl gap-6 lg:grid-cols-2">
        <ActionForm action={saveSettingsAction} className="panel space-y-5 p-4 sm:p-5 lg:col-span-2">
          <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2">
            <Field label="Company or tour name" name="name" defaultValue={w.name} maxLength={80} />
            <Field as="select" defaultValue={w.timeZone} label="Time zone" name="timeZone" hint={`Decides which date is today. Today is ${longDate(parseDay(w.today))}.`}>
              {zones.map((z) => <option key={z}>{z}</option>)}
            </Field>
            <Field
              label="Tight margin, in days" name="margin" type="number" inputMode="numeric" min={0} max={LIMIT} defaultValue={w.margin} className="[&_.field]:max-w-28"
              hint={`Someone is marked tight when their highest count comes within this many days of ${LIMIT}. It changes the label, never the count.`}
            />
          </div>
          <fieldset className="border-t border-line pt-4">
            <legend className="float-left mb-3 w-full font-head text-xl font-semibold">Points nobody has confirmed</legend>
            <p className="clear-both mb-4 max-w-[70ch]">
              These change the count for the whole workspace. Any result that relies on a change here is marked &ldquo;Check&rdquo;. <Link className="link" href="/method">Read how days are counted</Link>
            </p>
            <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2">
              <Field label="What if Cyprus joins Schengen on" name="cyprusJoins" type="date" defaultValue={w.config.cyprusJoins ?? ""} hint="No date is law yet. Leave empty to count Cyprus separately." />
              <Field label="Days in other Schengen countries while a permit is valid" name="permitOtherCountryDays" as="select" defaultValue={w.config.permitOtherCountryDays}>
                <option value="count">Count after the permit ends too (careful)</option>
                <option value="exclude">Stop counting when the permit ends</option>
              </Field>
            </div>
          </fieldset>
          <Submit>Save settings</Submit>
        </ActionForm>
      </div>
    </div>
  );
}
