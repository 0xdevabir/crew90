"use client";

import { useId, useState } from "react";
import { CountryOptions } from "@/components/country-select";
import { ActionForm, Field, Submit, Tick } from "@/components/form/action-form";
import { ENTRY_BASIS_TEXT, EXEMPTION_TEXT } from "@/lib/labels";
import { ENTRY_BASES, EXEMPTION_TYPES, LIMIT, type EntryBasis, type ExemptionType } from "@/lib/rules";
import { addExemptionAction, addPersonAction, updatePersonAction } from "./actions";

export type PersonDefaults = { id: string; name: string; role: string | null; entryBasis: EntryBasis; visaDays: number | null };

const BASIS_HINT: Record<EntryBasis, string> = {
  visa_free: `The standard rule: ${LIMIT} days in any 180-day period.`,
  short_stay_visa: "The number of days on the visa sticker comes first, even when the 90-day count shows more.",
  eu_citizen: "No days are counted.",
  other_rule: "Some visa agreements use a different rule. Crew90 cannot count those, so this person is always marked “Check”.",
  unknown: "This person is marked “Check” until you choose.",
};

export function PersonForm({ person, roles }: { person?: PersonDefaults; roles: string[] }) {
  const list = useId();
  const [basis, setBasis] = useState<EntryBasis>(person?.entryBasis ?? "visa_free");
  return (
    <ActionForm action={person ? updatePersonAction : addPersonAction} className="space-y-4" label={person ? "Edit details" : "Add a person"}>
      {person && <input type="hidden" name="personId" value={person.id} />}
      <Field label="Name to show" name="displayName" maxLength={60} defaultValue={person?.name} autoComplete="off" hint={person ? undefined : "The name your crew uses. Nothing from a passport is needed."} />
      <Field label="Role" name="role" maxLength={40} defaultValue={person?.role ?? ""} list={list} autoComplete="off" placeholder="Rigger" hint="Pick one you use already or type a new one. Swaps are only offered within a role." />
      <datalist id={list}>{roles.map((r) => <option key={r} value={r} />)}</datalist>
      <Field as="select" label="Enters as" name="entryBasis" value={basis} onChange={(e) => setBasis((e.target as HTMLSelectElement).value as EntryBasis)} hint={BASIS_HINT[basis]}>
        {ENTRY_BASES.map((b) => <option key={b} value={b}>{ENTRY_BASIS_TEXT[b]}</option>)}
      </Field>
      {basis === "short_stay_visa" && (
        <Field label="Days printed on the visa sticker" name="visaDays" type="number" inputMode="numeric" min={1} max={LIMIT} defaultValue={person?.visaDays ?? ""} className="[&_.field]:max-w-28" />
      )}
      <Submit>{person ? "Save details" : "Add person"}</Submit>
    </ActionForm>
  );
}

export function ExemptionForm({ personId }: { personId: string }) {
  const [type, setType] = useState<ExemptionType>("residence_permit");
  const info = EXEMPTION_TEXT[type];
  return (
    <ActionForm action={addExemptionAction} className="space-y-4" resetOnDone onDone={() => setType("residence_permit")} label="Add an exemption">
      <input type="hidden" name="personId" value={personId} />
      <Field as="select" label="Type" name="type" value={type} onChange={(e) => setType((e.target as HTMLSelectElement).value as ExemptionType)} hint={info.effect}>
        {EXEMPTION_TYPES.map((x) => <option key={x} value={x}>{EXEMPTION_TEXT[x].name}</option>)}
      </Field>
      {info.needsCountry && (
        <Field as="select" label="Issuing country" name="country" defaultValue="">
          <option value="">Choose a country</option>
          <CountryOptions schengenOnly />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="First valid day" name="from" type="date" />
        <Field label={type === "eu_citizen" ? "Last valid day (optional)" : "Last valid day"} name="to" type="date" />
      </div>
      <Tick name="acknowledged">I have checked this; Crew90 does not decide it.</Tick>
      <Submit className="btn">Add exemption</Submit>
    </ActionForm>
  );
}
