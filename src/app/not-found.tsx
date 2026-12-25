import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/site-shell";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <SiteShell>
      <div className="mx-auto max-w-[84rem] px-4 py-14 sm:px-6">
        <h1>There is no page here</h1>
        <p className="mt-3 max-w-[60ch] text-lg">Check the address for a typing mistake, or start again from one of these.</p>
        <p className="mt-5 flex flex-wrap gap-3">
          <Link className="btn btn-main" href="/">Home page</Link>
          <Link className="btn" href="/check">Free check</Link>
          <Link className="btn" href="/app">Your board</Link>
        </p>
      </div>
    </SiteShell>
  );
}
