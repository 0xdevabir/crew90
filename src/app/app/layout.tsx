import type { Metadata } from "next";
import Link from "next/link";
import { logOut } from "@/app/(account)/actions";
import { Logo } from "@/components/logo";
import { NOTICE_OFFICERS, NOTICE_WORK } from "@/components/notices";
import { requireWorkspace } from "@/lib/server";
import { countOpen } from "@/lib/services/corrections";
import { AppNav } from "./nav";

export const metadata: Metadata = { robots: { index: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireWorkspace();
  const { name, isDemo } = ctx;
  const toReview = await countOpen(ctx);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-panel print:hidden">
        <div className="flex flex-wrap items-center gap-x-6 px-4 sm:px-6">
          <Link href="/app" aria-label="Crew90 board" className="py-2"><Logo /></Link>
          <AppNav toReview={toReview} />
          <div className="ml-auto flex items-center gap-4 py-2 max-sm:order-2">
            <span className="hidden max-w-56 truncate text-quiet lg:block">{name}</span>
            <form action={logOut}><button className="link">Log out</button></form>
          </div>
        </div>
      </header>
      {isDemo && (
        <p className="bg-ink px-4 py-1.5 text-sm text-white sm:px-6 print:mb-4 print:px-3"><strong className="font-medium">Demo.</strong> The company, people and dates are invented. <span className="print:hidden">Change anything you like.</span></p>
      )}
      <main id="main" className="flex-1">{children}</main>
      <footer className="border-t border-line px-4 py-4 text-sm text-quiet sm:px-6 print:hidden">
        <p className="max-w-[90ch]">{NOTICE_OFFICERS} {NOTICE_WORK}</p>
        <p className="mt-2 flex flex-wrap gap-x-5"><Link className="link" href="/method">How it counts</Link><Link className="link" href="/privacy">Privacy</Link></p>
      </footer>
    </div>
  );
}
