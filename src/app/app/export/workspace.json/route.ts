import { requireWorkspace } from "@/lib/server";
import { exportWorkspace } from "@/lib/services/privacy";
import { downloadJson } from "../download";

export async function GET() {
  const ctx = await requireWorkspace();
  return downloadJson(`crew90-workspace-${ctx.today}.json`, await exportWorkspace(ctx, ctx.today));
}
