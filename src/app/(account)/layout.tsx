import { SiteShell } from "@/components/site-shell";

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteShell>
      <div className="mx-auto max-w-[84rem] px-4 py-10 sm:px-6 sm:py-14">
        <div className="panel max-w-lg p-5 sm:p-8">{children}</div>
      </div>
    </SiteShell>
  );
}
