import { Logo } from "@/components/logo";

/** No menu and no links into the product. This page belongs to the traveller. */
export function MeShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-panel">
        <div className="mx-auto max-w-2xl px-4 py-3"><Logo /></div>
      </header>
      <main id="main" className="mx-auto max-w-2xl px-4 py-6">{children}</main>
    </div>
  );
}
