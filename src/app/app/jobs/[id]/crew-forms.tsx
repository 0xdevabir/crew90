"use client";

import { useState } from "react";
import { ActionForm, Field, PartError, Submit } from "@/components/form/action-form";
import type { Segment } from "@/lib/plan";
import { SourceOptions } from "../../people/stay-forms";
import { ownDatesAction, recordActualAction, reopenAction, unassignAction } from "../actions";
import { DateRows, type DateRow } from "../date-rows";

export function OwnDates({ id, name, arrive, depart, start, end }: { id: string; name: string; arrive: string | null; depart: string | null; start: string; end: string }) {
  return (
    <ActionForm action={ownDatesAction} label={`Own dates for ${name}`}>
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 sm:grid-cols-[10rem_10rem_10rem] sm:items-start">
        <Field label="Arrives" name="arrive" type="date" defaultValue={arrive ?? ""} />
        <Field label="Leaves" name="depart" type="date" defaultValue={depart ?? ""} />
        <Submit className="btn sm:mt-7">Save dates</Submit>
      </div>
      <p className="field-hint">Leave both empty for the whole job, {start} to {end}. Arriving early or leaving late counts too.</p>
    </ActionForm>
  );
}

export function Remove({ id }: { id: string }) {
  return (
    <ActionForm action={unassignAction}>
      <input type="hidden" name="id" value={id} />
      <Submit className="btn btn-danger">Remove from this job</Submit>
    </ActionForm>
  );
}

export function Reopen({ id }: { id: string }) {
  return (
    <ActionForm action={reopenAction}>
      <input type="hidden" name="id" value={id} />
      <Submit className="btn">Go back to the planned dates</Submit>
      <p className="field-hint">Deletes the stays recorded from this job and counts the plan again.</p>
    </ActionForm>
  );
}

export function RecordActual({ id, name, planned }: { id: string; name: string; planned: Segment[] }) {
  const [rows, setRows] = useState<DateRow[]>(planned.map((s, key) => ({ key, ...s })));
  return (
    <div>
      <ActionForm action={recordActualAction} label={`Actual dates for ${name}`} className="space-y-4">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="stays" value={JSON.stringify(rows.map(({ country, from, to }) => ({ country, from, to })))} />
        <div>
          <DateRows rows={rows} onRows={setRows} make={(key, before) => ({ key, country: "", from: before?.to ?? "", to: "" })} noun="Stay" />
          <PartError name="stays" />
        </div>
        <Field as="select" label="Where the dates come from" name="source" defaultValue="passport_stamp" className="max-w-xs"><SourceOptions /></Field>
        <Submit>Record these dates</Submit>
      </ActionForm>
      <ActionForm action={recordActualAction} className="mt-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="stays" value="[]" />
        <input type="hidden" name="source" value="traveller_confirmed" />
        <Submit className="btn">{name} did not travel</Submit>
      </ActionForm>
    </div>
  );
}
