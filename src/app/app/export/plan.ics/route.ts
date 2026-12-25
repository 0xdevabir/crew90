import { writeIcs } from "@/lib/ics";
import { leaveEvents, madeText, outputNotices } from "@/lib/plan";
import { requireWorkspace } from "@/lib/server";
import { loadPlan } from "@/lib/services/plan";
import { download } from "../download";

export async function GET() {
  const ctx = await requireWorkspace();
  const events = leaveEvents(await loadPlan(ctx, ctx));
  // A calendar file must hold at least one event.
  if (!events.length) return new Response("There are no trips in the plan that somebody still has to leave.", { status: 404 });
  const about = [madeText(ctx.today), ...outputNotices(false)].join(" ");
  return download(`crew90-must-leave-by-${ctx.today}.ics`, "text/calendar", writeIcs(`Must leave by: ${ctx.name}`, about, events, new Date()));
}
