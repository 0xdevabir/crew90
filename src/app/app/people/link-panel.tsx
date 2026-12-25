"use client";

import { startTransition, useActionState, useId, useRef, useState } from "react";
import { cancelLinkAction, createLinkAction, type LinkState } from "./link-actions";

/** Makes, copies and cancels a traveller's link. The address is shown once, because only its hash is saved. */
export function LinkPanel({ personId, days, link }: { personId: string; days: number; link: { until: string; opened: string | null } | null }) {
  const [state, run, pending] = useActionState<LinkState, "create" | "cancel">(
    (_, what) => (what === "create" ? createLinkAction(personId) : cancelLinkAction(personId)), {},
  );
  const [copied, setCopied] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const copy = async () => {
    input.current?.select();
    try {
      await navigator.clipboard.writeText(state.url!);
      setCopied("Copied.");
    } catch {
      setCopied("Could not copy. The link is selected, so copy it from the field.");
    }
  };
  const press = (what: "create" | "cancel") => () => { setCopied(""); startTransition(() => run(what)); };
  return (
    <div className="mt-3">
      {link && (
        <p>
          Works until {link.until}. {link.opened ? `Last opened ${link.opened}.` : "Not opened yet."}
        </p>
      )}
      {state.url && link && (
        <div className="mt-3 border-l-4 border-action pl-3">
          <label className="field-label" htmlFor={id}>New link</label>
          <div className="flex gap-2">
            <input id={id} ref={input} className="field min-w-0" readOnly value={state.url} onFocus={(e) => e.target.select()} />
            <button type="button" className="btn btn-main" onClick={copy}>Copy</button>
          </div>
          <p className="field-hint">Send it to them yourself. It is shown only now. Anyone who has it can see this person&rsquo;s trips and jobs.</p>
        </div>
      )}
      <div role="status" className="empty:hidden mt-2 font-medium text-action">{copied || (!state.url && state.message)}</div>
      <div role="alert" className="empty:hidden field-error">{state.error}</div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn" disabled={pending} onClick={press("create")}>{link ? "Make a new link" : "Make a link"}</button>
        {link && <button type="button" className="btn btn-danger" disabled={pending} onClick={press("cancel")}>Cancel link</button>}
      </div>
      <p className="field-hint">{link ? "A new link replaces this one." : `Lasts ${days} days. You can cancel it at any time.`}</p>
    </div>
  );
}
