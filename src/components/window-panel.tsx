"use client";

import type { CountArea, Day, PersonResult } from "@/lib/rules";
import { countryName, formatDay, LIMIT, longDate, rangeText, tryParseDay, windowDetail } from "@/lib/rules";

export function DateStepper({ day, onDay, min, max, id = "count-date" }: { day: Day; onDay: (d: Day) => void; min: Day; max: Day; id?: string }) {
  const go = (d: Day) => onDay(Math.min(Math.max(d, min), max));
  const step = (n: number, text: string, label: string) => (
    <button type="button" className="btn btn-small px-2.5" onClick={() => go(day + n)} disabled={n < 0 ? day <= min : day >= max}>
      {text}<span className="sr-only">{label}</span>
    </button>
  );
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {step(-7, "−7", " days, one week earlier")}
      {step(-1, "−1", " day, one day earlier")}
      <label className="sr-only" htmlFor={id}>Date being counted</label>
      <input
        id={id} type="date" className="field min-h-9 w-auto py-0.5" value={formatDay(day)} min={formatDay(min)} max={formatDay(max)}
        onChange={(e) => { const d = tryParseDay(e.target.value); if (d !== null) go(d); }}
      />
      {step(1, "+1", " day, one day later")}
      {step(7, "+7", " days, one week later")}
    </div>
  );
}

/** How the count for one date was made. The rows always add up to the total. */
export function WindowDetailTable({ result, day, titles }: { result: PersonResult; day: Day; titles?: Record<string, string> }) {
  const areas: CountArea[] = result.presence.cyprus.days.size ? ["schengen", "cyprus"] : ["schengen"];
  return (
    <div className="space-y-4">
      {areas.map((area) => {
        const detail = windowDetail(result.presence, area, day);
        return (
          <section key={area} aria-label={area === "cyprus" ? "Cyprus count" : "Schengen count"}>
            <div className="flex items-baseline justify-between gap-3 border-b-[3px] border-ink pb-1">
              <p className="font-head text-lg font-semibold">
                {area === "cyprus" ? "Cyprus, " : ""}{rangeText(detail.windowStart, day)}
              </p>
              <p className={`font-head text-2xl leading-none font-semibold whitespace-nowrap ${detail.breach ? "text-over" : ""}`}>
                {detail.used} <span className="text-base">of {LIMIT} used</span>
              </p>
            </div>
            {detail.trips.length ? (
              <table className="w-full text-sm">
                <thead className="sr-only"><tr><th>Stay</th><th>Dates in the window</th><th>Days counted</th></tr></thead>
                <tbody>
                  {detail.trips.map((t) => {
                    const stay = result.presence.resolved.find((r) => r.stay.id === t.stayId)!.stay;
                    return (
                      <tr key={t.stayId} className="border-b border-line align-top">
                        <td className="py-1.5 pr-2">
                          {countryName(stay.country)}
                          {titles?.[t.stayId] && <span className="block text-quiet">{titles[t.stayId]}</span>}
                        </td>
                        <td className="py-1.5 pr-2 text-quiet">
                          {rangeText(t.from, t.to)}
                          {t.shared > 0 && <span className="block">{t.shared} already counted above</span>}
                          {t.excluded > 0 && <span className="block">{t.excluded} left out by an exemption</span>}
                        </td>
                        <td className="py-1.5 text-right font-medium">{t.days}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="py-1.5 text-sm text-quiet">No {area === "cyprus" ? "Cyprus" : "Schengen"} days in this window.</p>
            )}
            {!detail.inArea && detail.trips.length > 0 && (
              <p className="mt-1.5 text-sm text-quiet">Not a counted day of stay on {longDate(day)}, so this date is not checked against the limit.</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
