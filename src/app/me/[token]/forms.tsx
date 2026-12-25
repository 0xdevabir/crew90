"use client";

import { CountryOptions } from "@/components/country-select";
import { ActionForm, Field, Submit } from "@/components/form/action-form";
import { EARLIEST_DATE } from "@/lib/rules";
import { answerAction, changeJobAction, changeStayAction, withdrawAction } from "./actions";

type Keys = { token: string; id: string };
const Hidden = (props: Record<string, string>) => <>{Object.entries(props).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}</>;

export function Answers({ token, id, about, canConfirm, remove, name, children }: Keys & {
  about: "stay" | "job"; canConfirm: boolean; remove: string; name: string; children: React.ReactNode;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-start gap-2">
      {canConfirm && (
        <ActionForm action={answerAction} label={`Confirm ${name}`}>
          <Hidden token={token} id={id} about={about} kind="confirm" />
          <Submit>Dates are right</Submit>
        </ActionForm>
      )}
      <details className="min-w-0 open:w-full">
        <summary className="btn">Something is wrong</summary>
        <div className="mt-3 border-l-4 border-line-strong pl-4">
          {children}
          <ActionForm action={answerAction} className="mt-4 border-t border-line pt-4" label={`Remove ${name}`}>
            <Hidden token={token} id={id} about={about} kind="remove" />
            <Submit className="btn">{remove}</Submit>
          </ActionForm>
        </div>
      </details>
    </div>
  );
}

export function StayChange({ token, stay }: { token: string; stay?: { id: string; country: string; from: string; to: string | null } }) {
  return (
    <ActionForm action={changeStayAction} className="space-y-4" resetOnDone={!stay} label={stay ? "Suggest other dates" : "Add a missing trip"}>
      <Hidden token={token} id={stay?.id ?? ""} />
      <Field as="select" label="Country" name="country" defaultValue={stay?.country ?? ""}>
        {!stay && <option value="">Choose a country</option>}
        <CountryOptions />
      </Field>
      <div>
        <div className="grid gap-3 min-[26rem]:grid-cols-2">
          <Field label="Entry date" name="from" type="date" min={EARLIEST_DATE} defaultValue={stay?.from} />
          <Field label="Exit date" name="to" type="date" min={EARLIEST_DATE} defaultValue={stay?.to ?? ""} />
        </div>
        <p className="field-hint">The days you passed border control. Leave the exit empty if you are still there.</p>
      </div>
      <Submit>{stay ? "Send these dates" : "Send this trip"}</Submit>
    </ActionForm>
  );
}

export function JobChange({ token, id, arrive, depart }: Keys & { arrive: string; depart: string }) {
  return (
    <ActionForm action={changeJobAction} className="space-y-4" label="Suggest other dates">
      <Hidden token={token} id={id} />
      <div>
        <div className="grid gap-3 min-[26rem]:grid-cols-2">
          <Field label="First day" name="arrive" type="date" min={EARLIEST_DATE} defaultValue={arrive} />
          <Field label="Last day" name="depart" type="date" min={EARLIEST_DATE} defaultValue={depart} />
        </div>
        <p className="field-hint">Include travel days.</p>
      </div>
      <Submit>Send these dates</Submit>
    </ActionForm>
  );
}

export function Withdraw({ token, id }: Keys) {
  return (
    <ActionForm action={withdrawAction} className="mt-1">
      <Hidden token={token} id={id} />
      <Submit className="link">Take this back</Submit>
    </ActionForm>
  );
}
