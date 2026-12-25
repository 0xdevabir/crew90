"use client";

import { madeText, outputNotices } from "@/lib/plan";

export function PrintButton() {
  return <button type="button" className="btn btn-main" onClick={() => window.print()}>Print or save as PDF</button>;
}

/** Date made and notices, on every page that leaves Crew90. */
export function PrintNotices({ today, exemptions }: { today: string; exemptions: boolean }) {
  return (
    <footer className="mt-6 break-inside-avoid border-t border-ink pt-3 text-sm">
      <p className="font-medium">{madeText(today)}</p>
      {outputNotices(exemptions).map((n) => <p key={n} className="mt-1">{n}</p>)}
    </footer>
  );
}
