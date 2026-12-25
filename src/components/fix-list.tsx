import { LabelChip } from "@/components/label-chip";
import type { Edit, Fixes, PlanJob, PlanPerson } from "@/lib/plan";
import { longDate } from "@/lib/rules";

/**
 * What can be done about one person on one job. `apply` draws the button, so the board can use a click
 * and the job page a form.
 */
export function FixList({ job, person, role, fixes, apply }: {
  job: PlanJob; person: PlanPerson; role?: string; fixes: Fixes;
  apply: (edit: Edit, text: string, label: string) => React.ReactNode;
}) {
  const { replacements, lastExit, personStart, crewMove } = fixes;
  const alone = job.assignments.length === 1;
  const nothing = !replacements.length && !lastExit && !crewMove;
  const days = (n: number) => `${n} ${n === 1 ? "day" : "days"} later`;
  return (
    <section aria-label={`Ways to fix ${person.name} on ${job.name}`}>
      <h3>{nothing ? `Nothing fits for ${job.name}` : `Ways to fix ${job.name}`}</h3>
      <ul className="mt-1 divide-y divide-line border-y border-line text-sm">
        {replacements.slice(0, 4).map(({ person: other, result, edit }) => (
          <li key={other.id} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0"><span className="block font-medium">{other.name} goes instead</span><span className="mt-0.5 block"><LabelChip result={result} /></span></span>
            {apply(edit, "Swap", `Swap ${person.name} for ${other.name}`)}
          </li>
        ))}
        {replacements.length === 0 && <li className="py-2 text-quiet">{role ? `No other ${role.toLowerCase()} is free for these dates without going over.` : "Nobody else without a role is free for these dates without going over."}</li>}
        {lastExit ? (
          <li className="flex items-center justify-between gap-3 py-2">
            <span><span className="block font-medium">Leave by {longDate(lastExit.day)}</span><span className="text-quiet">The last day on this job that still fits.</span></span>
            {apply(lastExit.edit, "Leave then", `Leave then: ${person.name} leaves by ${longDate(lastExit.day)}`)}
          </li>
        ) : <li className="py-2 text-quiet">Leaving early does not help.</li>}
        {crewMove ? (
          <li className="flex items-center justify-between gap-3 py-2">
            <span><span className="block font-medium">Start on {longDate(crewMove.start)}</span><span className="text-quiet">{alone ? `${days(crewMove.days)}.` : `The first start the whole crew can do, ${days(crewMove.days)}.`}</span></span>
            {apply(crewMove.edit, "Move", `Move ${job.name} to start on ${longDate(crewMove.start)}`)}
          </li>
        ) : <li className="py-2 text-quiet">{alone ? "No later start works for this job." : "No later start works for the whole crew."}</li>}
        {!alone && personStart !== null && personStart !== crewMove?.start && <li className="py-2 text-quiet">{person.name} alone could start on {longDate(personStart)}.</li>}
      </ul>
      {nothing && <p className="mt-1 text-sm">Try a shorter job, fewer days in Schengen, or another person.</p>}
    </section>
  );
}
