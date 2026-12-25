import Link from "next/link";
import { Logo } from "./logo";
import { NOTICE_OFFICERS, NOTICE_WORK } from "./notices";

export function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-panel">
        <div className="mx-auto flex max-w-[84rem] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <Link href="/" aria-label="Crew90 home">
            <Logo />
          </Link>
          <nav aria-label="Main" className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <Link className="link" href="/check">Free check</Link>
            <Link className="link max-sm:hidden" href="/method">How it counts</Link>
            <Link className="link" href="/login">Log in</Link>
            <Link className="btn btn-small" href="/signup">Create account</Link>
          </nav>
        </div>
      </header>
      <main id="main" className="flex-1">
        {children}
      </main>
      <footer className="border-t border-line bg-panel">
        <div className="mx-auto max-w-[84rem] px-4 py-6 text-sm text-quiet sm:px-6">
          <p className="max-w-[70ch]">{NOTICE_OFFICERS} {NOTICE_WORK}</p>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
            <Link className="link" href="/method">How it counts</Link>
            <Link className="link" href="/privacy">Privacy</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
