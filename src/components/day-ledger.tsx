import type { Day, PersonResult } from "@/lib/rules";
import { countryName, dayRows, FIRST_RESULT_DAY, LIMIT, rangeText, shortDate, WEEKDAYS, dayParts } from "@/lib/rules";
import { Cross } from "./label-chip";

/** Every day of every stay with the days used on it. One group per stay, newest first. */
export function DayLedger({ result, titles, onDay, openAll = false }: {
  result: PersonResult; titles?: Record<string, string>; onDay?: (d: Day) => void; openAll?: boolean;
}) {
  const stays = [...result.presence.resolved].reverse();
  const problem = result.firstBreach?.day;
  if (!stays.length) return <p className="text-quiet">No stays to list yet.</p>;
  return (
    <div className="divide-y divide-line border-y border-line">
      {stays.map(({ stay, from, to }) => {
        const area = stay.country === "CY" && result.presence.cyprus.days.has(from) ? "cyprus" : "schengen";
        const rows = dayRows(result.presence, area, from, to);
        const breach = rows.some((r) => r.breach);
        const peak = Math.max(0, ...rows.filter((r) => r.inArea).map((r) => r.used));
        const counted = rows.some((r) => r.inArea);
        return (
          <details key={stay.id} open={openAll || (problem !== undefined && problem >= from && problem <= to)}>
            <summary className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5">
              <span>
                <span className="font-medium">{countryName(stay.country)}</span>{" "}
                <span className="text-quiet">{rangeText(from, to)}{stay.to === null ? ", no exit date yet" : ""}{titles?.[stay.id] ? `, ${titles[stay.id]}` : ""}</span>
              </span>
              <span className={`text-sm ${breach ? "font-medium text-over" : "text-quiet"}`}>
                {to < FIRST_RESULT_DAY ? "Counted, but too early to show results" : counted ? `Highest count ${peak} of ${LIMIT}` : "Not counted"}
              </span>
            </summary>
            {rows.length > 0 && (
              <ol className="columns-[11rem] gap-6 pb-3 text-sm">
                {rows.map((r) => {
                  const text = (
                    <>
                      <span>{WEEKDAYS[dayParts(r.day).weekday]} {shortDate(r.day)}</span>
                      <span className="flex items-center gap-1 font-medium">
                        {r.breach && <><Cross /><span className="sr-only">Over: </span></>}
                        {r.inArea ? r.used : r.excluded ? "left out" : "–"}
                        <span className="sr-only">{r.inArea ? " days used" : r.excluded ? "" : " not counted"}{onDay && ". Show this count"}</span>
                      </span>
                    </>
                  );
                  const cls = `relative flex w-full break-inside-avoid justify-between px-1.5 py-0.5 text-left ${r.breach ? "bg-over text-white" : ""}`;
                  return (
                    <li key={r.day}>
                      {onDay ? (
                        <button type="button" className={`${cls} hover:outline hover:outline-ink`} onClick={() => onDay(r.day)}>
                          {text}
                        </button>
                      ) : (
                        <span className={cls}>{text}</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </details>
        );
      })}
    </div>
  );
}
