import { OpenDemo } from "./(account)/open-demo";
import { SiteShell } from "@/components/site-shell";

export default function Home() {
  return (
    <SiteShell>
      <div className="mx-auto max-w-[84rem] px-4 py-12 sm:px-6">
        <h1 className="max-w-[18ch] text-5xl">Know who runs out of Schengen days before you book.</h1>
        <p className="mt-4 max-w-[60ch] text-lg">
          Crew90 plans European jobs for a non-EU crew: who goes over 90 days, on which date, and who can go instead.
        </p>
        <div className="mt-6"><OpenDemo className="btn btn-main" /></div>
      </div>
    </SiteShell>
  );
}
