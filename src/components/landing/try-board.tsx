"use client";

import { useState } from "react";
import { Board } from "@/components/board/board";
import { applyEdit, type Edit, type Plan } from "@/lib/plan";

/** The real planning board on example data. Changes stay in this browser tab. */
export function TryBoard({ plan: start }: { plan: Plan }) {
  const [plan, setPlan] = useState(start);
  return <Board plan={plan} onEdit={(edit: Edit) => setPlan((p) => applyEdit<Plan>(p, edit))} links={false} heading="h2" />;
}
