"use client";

import { startTransition, useOptimistic, useState } from "react";
import { Board } from "@/components/board/board";
import { shiftJob, type Plan } from "@/lib/plan";
import { moveJobAction } from "./jobs/actions";

/** The board on the saved plan. A move shows at once and is taken back if saving fails. */
export function LiveBoard({ plan }: { plan: Plan }) {
  const [shown, moveNow] = useOptimistic(plan, (p, m: { id: string; days: number }) => ({ ...p, jobs: p.jobs.map((j) => (j.id === m.id ? shiftJob(j, m.days) : j)) }));
  const [error, setError] = useState<string | null>(null);
  const onMove = (id: string, days: number) => startTransition(async () => {
    moveNow({ id, days });
    const form = new FormData();
    form.set("id", id);
    form.set("days", String(days));
    const result = await moveJobAction({}, form).catch(() => ({ error: "Could not save the move. Check your connection and try again." }));
    setError(("error" in result && result.error) || null);
  });
  return <Board plan={shown} onMove={onMove} error={error} />;
}
