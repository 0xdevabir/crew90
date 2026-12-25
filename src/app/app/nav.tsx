"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS: [string, string][] = [["/app", "Board"], ["/app/people", "Crew"], ["/app/jobs", "Jobs"], ["/app/scenarios", "Scenarios"], ["/app/review", "Review"], ["/app/settings", "Settings"]];

export function AppNav({ toReview }: { toReview: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Planner" className="flex self-end overflow-x-auto max-sm:order-3 max-sm:-mx-4 max-sm:w-[calc(100%+2rem)] max-sm:border-t max-sm:border-line max-sm:px-2">
      {LINKS.map(([href, text]) => {
        const here = href === "/app" ? path === "/app" : path.startsWith(href) || (href === "/app/people" && path === "/app/import");
        return (
          <Link key={href} href={href} aria-current={here ? "page" : undefined} className="border-b-4 border-transparent px-2.5 pt-3 pb-2 whitespace-nowrap hover:border-line-strong aria-[current=page]:border-ink aria-[current=page]:font-medium">
            {text}
            {href === "/app/review" && toReview > 0 && <span className="ml-1.5 bg-ink px-1.5 text-sm font-medium text-white">{toReview}<span className="sr-only"> waiting</span></span>}
          </Link>
        );
      })}
    </nav>
  );
}
