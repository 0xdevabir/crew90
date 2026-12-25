"use client";

import { startTransition, useOptimistic, useState } from "react";
import { Board } from "@/components/board/board";
import { applyEdit, type Edit, type Plan } from "@/lib/plan";
import { editPlanAction } from "./jobs/actions";

/** The board on a saved plan. A change shows at once and is taken back if saving fails. */
export function LiveBoard({ plan }: { plan: Plan }) {
  const [shown, showNow] = useOptimistic(plan, applyEdit<Plan>);
  const [error, setError] = useState<string | null>(null);
  const onEdit = (edit: Edit) => startTransition(async () => {
    showNow(edit);
    const form = new FormData();
    form.set("edit", JSON.stringify(edit));
    const result = await editPlanAction({}, form).catch(() => ({ error: "Could not save the change. Check your connection and try again." }));
    setError(("error" in result && result.error) || null);
  });
  return <Board plan={shown} onEdit={onEdit} error={error} />;
}
