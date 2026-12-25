"use client";

import { createContext, Fragment, startTransition, useActionState, useContext, useEffect, useId, useRef } from "react";
import type { FormAction, FormState } from "@/lib/form-state";

const Context = createContext<{ state: FormState; pending: boolean }>({ state: {}, pending: false });

/** A form for a server action. Keeps what was typed when something needs fixing. */
export function ActionForm({ action, children, className, resetOnDone, onDone, label }: {
  action: FormAction; children: React.ReactNode; className?: string; resetOnDone?: boolean; onDone?: () => void; label?: string;
}) {
  // Counts successful sends. Used as a key, so a form that resets starts again with fresh fields.
  const [state, run, pending] = useActionState(async (old: FormState & { round: number }, data: FormData) => {
    const next = await action(old, data);
    return { ...next, round: old.round + (next.ok ? 1 : 0) };
  }, { round: 0 });
  const form = useRef<HTMLFormElement>(null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    if (state.fields) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    if (state.ok) done.current?.();
  }, [state]);
  return (
    <form
      ref={form} action={run} className={className} aria-label={label} noValidate
      onSubmit={(e) => {
        // Sending it ourselves stops React from clearing the form when there is a mistake in it.
        e.preventDefault();
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => run(data));
      }}
    >
      <Context value={{ state, pending }}><Fragment key={resetOnDone ? state.round : 0}>{children}</Fragment></Context>
      <div role="status" className="empty:hidden mt-2 text-action font-medium">{!pending && state.ok ? state.message : ""}</div>
      <div role="alert" className="empty:hidden field-error">{!pending && state.error ? state.error : ""}</div>
    </form>
  );
}

export function Submit({ children, className = "btn btn-main", name, value }: { children: React.ReactNode; className?: string; name?: string; value?: string }) {
  const { pending } = useContext(Context);
  return <button className={className} aria-busy={pending} disabled={pending} name={name} value={value}>{children}</button>;
}

type FieldProps = {
  label: string;
  name: string;
  hint?: React.ReactNode;
  className?: string;
  /** "select" takes its options as children. */
  as?: "input" | "select" | "textarea";
  children?: React.ReactNode;
} & Omit<React.AllHTMLAttributes<HTMLElement>, "children" | "name" | "as" | "label">;

/** Label, input, hint and error. */
export function Field({ label, name, hint, className, as: Tag = "input", children, ...input }: FieldProps) {
  const id = useId();
  const { state } = useContext(Context);
  const error = state.fields?.[name];
  const props = {
    id, name, className: "field", "aria-invalid": !!error,
    "aria-describedby": [hint && `${id}h`, error && `${id}e`].filter(Boolean).join(" ") || undefined,
  };
  return (
    <div className={className}>
      <label className="field-label" htmlFor={id}>{label}</label>
      <Tag {...(input as object)} {...props}>{children}</Tag>
      {hint && <p id={`${id}h`} className="field-hint">{hint}</p>}
      {error && <p id={`${id}e`} className="field-error">{error}</p>}
    </div>
  );
}

/** The message for a part of the form that is not one single input. */
export function PartError({ name }: { name: string }) {
  const error = useContext(Context).state.fields?.[name];
  return error ? <p className="field-error">{error}</p> : null;
}

export function Tick({ name, children, defaultChecked }: { name: string; children: React.ReactNode; defaultChecked?: boolean }) {
  const id = useId();
  const { state } = useContext(Context);
  const error = state.fields?.[name];
  return (
    <div>
      <label className="flex items-start gap-2.5 py-1">
        <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-1 h-5 w-5 shrink-0 accent-action" aria-invalid={!!error} aria-describedby={error ? id : undefined} />
        <span>{children}</span>
      </label>
      {error && <p id={id} className="field-error">{error}</p>}
    </div>
  );
}
