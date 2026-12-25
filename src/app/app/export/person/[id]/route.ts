import { or404, requireWorkspace } from "@/lib/server";
import { exportPerson } from "@/lib/services/privacy";
import { downloadJson } from "../../download";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireWorkspace();
  const data = await or404(exportPerson(ctx, ctx.today, (await params).id));
  return downloadJson(`crew90-${data.person.name}-${ctx.today}.json`, data);
}
