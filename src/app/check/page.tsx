import type { Metadata } from "next";
import { RecordNotices } from "@/components/notices";
import { SiteShell } from "@/components/site-shell";
import { CheckTool } from "./check-tool";

export const metadata: Metadata = {
  title: "Check one person's Schengen days",
  description: "Enter trips and see the first day over 90 in any 180, with the count behind every day. Nothing is sent to a server.",
};

export default function CheckPage() {
  return (
    <SiteShell>
      <div className="mx-auto max-w-[84rem] px-4 py-8 sm:px-6">
        <h1>Check one person&rsquo;s dates</h1>
        <p className="mt-2 mb-6 max-w-[65ch] text-lg">
          Enter past and planned trips. You get the first day over the limit and the count behind it. No account needed.
        </p>
        <CheckTool />
        <div className="mt-8 border-t border-line-strong pt-6"><RecordNotices /></div>
      </div>
    </SiteShell>
  );
}
