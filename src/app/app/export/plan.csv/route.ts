import { writeCsv } from "@/lib/csv/write";
import { crewTable } from "@/lib/plan";
import { requireWorkspace } from "@/lib/server";
import { loadPlan } from "@/lib/services/plan";
import { download } from "../download";

export async function GET() {
  const ctx = await requireWorkspace();
  return download(`crew90-crew-${ctx.today}.csv`, "text/csv", writeCsv(crewTable(await loadPlan(ctx, ctx))));
}
