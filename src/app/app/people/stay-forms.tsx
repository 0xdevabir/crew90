"use client";

import { useState } from "react";
import { CountryOptions } from "@/components/country-select";
import { ActionForm, Field, Submit } from "@/components/form/action-form";
import { SOURCE_TEXT } from "@/lib/labels";
import { EARLIEST_DATE } from "@/lib/rules";
import { deleteStayAction, saveStayAction } from "./stay-actions";

type Source = keyof typeof SOURCE_TEXT;
export type StayDefaults = { id: string; country: string; from: string; to: string | null; source: Source; note: string };

export const SourceOptions = () => (Object.keys(SOURCE_TEXT) as Source[]).map((s) => <option key={s} value={s}>{SOURCE_TEXT[s]}</option>);

export function StayForm({ personId, stay }: { personId: string; stay?: StayDefaults }) {
  const [source, setSource] = useState<Source>(stay?.source ?? "passport_stamp");
  return (
    <ActionForm action={saveStayAction} className="space-y-4" resetOnDone={!stay} label={stay ? "Edit stay" : "Add a stay"}>
      <input type="hidden" name="personId" value={personId} />
      {stay && <input type="hidden" name="id" value={stay.id} />}
      <Field as="select" label="Country" name="country" defaultValue={stay?.country ?? ""}>
        {!stay && <option value="">Choose a country</option>}
        <CountryOptions />
      </Field>
      <div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Entry date" name="from" type="date" min={EARLIEST_DATE} defaultValue={stay?.from} />
          <Field label="Exit date" name="to" type="date" min={EARLIEST_DATE} defaultValue={stay?.to ?? ""} />
        </div>
        <p className="field-hint">Use the local date where passport control happened. Leave the exit empty if they are still there.</p>
      </div>
      <Field
        as="select" label="Where the dates come from" name="source" value={source} onChange={(e) => setSource((e.target as HTMLSelectElement).value as Source)}
        hint={source === "estimate" ? "Estimated dates mark this person “Check” until you confirm them." : undefined}
      >
        <SourceOptions />
      </Field>
      <Field label="Note (optional)" name="note" maxLength={200} defaultValue={stay?.note} autoComplete="off" />
      <Submit className={stay ? "btn" : "btn btn-main"}>{stay ? "Save stay" : "Add stay"}</Submit>
    </ActionForm>
  );
}

export function DeleteStay({ personId, id }: { personId: string; id: string }) {
  return (
    <ActionForm action={deleteStayAction} className="mt-3">
      <input type="hidden" name="personId" value={personId} />
      <input type="hidden" name="id" value={id} />
      <Submit className="btn btn-danger">Delete stay</Submit>
    </ActionForm>
  );
}
