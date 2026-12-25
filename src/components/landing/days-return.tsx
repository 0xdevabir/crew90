"use client";

import { useMemo, useState } from "react";
import { Timeline } from "@/components/timeline";
import { DateStepper } from "@/components/window-panel";
import { addDays, evaluatePerson, formatDay, LIMIT, longDate, maxStay, parseDay, used, windowDetail, type Stay } from "@/lib/rules";

const ENTER = parseDay("2027-07-01");
const FROM = parseDay("2026-12-20");
const TO = parseDay("2027-08-31");
const PAST: Stay[] = [
  { id: "winter", country: "FR", from: "2027-01-10", to: "2027-02-08", status: "actual" },
  { id: "spring", country: "DE", from: "2027-03-01", to: "2027-04-19", status: "actual" },
];

/** Shows on a real count why "90 minus the days used" gives the wrong answer. */
export function DaysReturn() {
  const [day, setDay] = useState(ENTER);
  const { result, stay, usedBefore } = useMemo(() => {
    const before = evaluatePerson({ entryBasis: "visa_free", stays: PAST, exemptions: [] }, { asOf: ENTER }).presence;
    const stay = maxStay(before, ENTER);
    const next: Stay = { id: "next", country: "IT", from: formatDay(ENTER), to: addDays(formatDay(ENTER), stay.days - 1), status: "planned" };
    return {
      stay, usedBefore: used(before.schengen, ENTER - 1),
      result: evaluatePerson({ entryBasis: "visa_free", stays: [...PAST, next], exemptions: [] }, { asOf: ENTER }),
    };
  }, []);
  const detail = windowDetail(result.presence, "schengen", day);
  const total = detail.trips.reduce((n, t) => n + t.days, 0);
  const winter = detail.trips.find((t) => t.stayId === "winter")?.days ?? 0;
  const all = PAST[0]!;
  const winterAll = parseDay(all.to!) - parseDay(all.from) + 1;
  const gone = day >= ENTER ? winterAll - winter : 0;

  return (
    <div className="grid items-start gap-x-12 gap-y-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <div>
        <h2 className="text-3xl">Old days drop out while someone is away</h2>
        <p className="mt-3">
          This person has used {usedBefore} days when they enter Italy on {longDate(ENTER)}. Take that from {LIMIT} and it looks as if they must go home after {LIMIT - usedBefore}.
        </p>
        <p className="mt-3">
          They can stay {stay.days}, to {longDate(stay.lastDay!)}. The January days leave the count one by one as the 180 days move on. Crew90 checks this for every day of every trip.
        </p>
      </div>
      <div className="panel min-w-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-[44ch]">Drag the black date along the ruler, or step through the summer.</p>
          <DateStepper id="return-date" day={day} onDay={setDay} min={FROM} max={TO} />
        </div>
        <Timeline className="mt-4" solo label="Example trips by date" rows={[{ id: "example", name: "Example", result }]} from={FROM} to={TO} asOf={ENTER} day={day} onDay={setDay} minDayWidth={2.4} />
        <p className="mt-3 text-lg" aria-live="polite">
          <strong className="font-medium">{longDate(day)}: {total} of {LIMIT} used.</strong>{" "}
          {gone > 0 && (gone === winterAll ? `All ${winterAll} days in France have dropped out.` : `${gone} of the ${winterAll} days in France ${gone === 1 ? "has" : "have"} dropped out.`)}
        </p>
      </div>
    </div>
  );
}
