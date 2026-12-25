import Link from "next/link";
import { Logo } from "./logo";

export function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-panel">
        <div className="mx-auto flex max-w-[84rem] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <Link href="/" aria-label="Crew90 home">
            <Logo />
          </Link>
        </div>
      </header>
      <main id="main" className="flex-1">
        {children}
      </main>
      <footer className="border-t border-line bg-panel">
        <div className="mx-auto max-w-[84rem] px-4 py-6 text-sm text-quiet sm:px-6">
          <p className="max-w-[70ch]">
            Crew90 counts the dates you enter. Border officers decide who may enter and for how long. Having days to spare
            does not give anyone the right to work.
          </p>
        </div>
      </footer>
    </div>
  );
}
