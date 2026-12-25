import { describe, expect, it } from "vitest";
import { breaches, buildPresence, DaySet, DEFAULT_CONFIG, formatDay, leaveBy, parseDay, type PersonInput } from "@/lib/rules";
import { randomPerson, seeded, START } from "./random";

const iso = (d: number | null) => (d === null ? null : formatDay(d));
const person = (...stays: [string, string, string][]): PersonInput => ({
  entryBasis: "visa_free", exemptions: [], stays: stays.map(([country, from, to], i) => ({ id: `s${i}`, country: country as "FR", from, to, status: "confirmed" })),
});
const leave = (input: PersonInput, today: string) =>
  leaveBy(buildPresence(input, { asOf: parseDay(today) }), parseDay(today)).map((r) => [r.area, iso(r.from), iso(r.to), iso(r.lastDay)]);

describe("must leave by", () => {
  it("gives the 90th day of a first trip, however long the trip is entered", () => {
    expect(leave(person(["FR", "2027-01-01", "2027-01-20"]), "2026-12-25")).toEqual([["schengen", "2027-01-01", "2027-01-20", "2027-03-31"]]);
    expect(leave(person(["FR", "2027-01-01", "2027-05-20"]), "2026-12-25")).toEqual([["schengen", "2027-01-01", "2027-05-20", "2027-03-31"]]);
  });
  it("treats trips without a gap as one, and keeps days for later trips", () => {
    expect(leave(person(["FR", "2027-01-01", "2027-01-20"], ["DE", "2027-01-20", "2027-02-10"]), "2026-12-25")).toEqual([["schengen", "2027-01-01", "2027-02-10", "2027-03-31"]]);
    // 40 later days leave 50 for the first trip.
    expect(leave(person(["FR", "2027-01-01", "2027-01-20"], ["DE", "2027-04-01", "2027-05-10"]), "2026-12-25")[0]).toEqual(["schengen", "2027-01-01", "2027-01-20", "2027-02-19"]);
  });
  it("has no day at all when the first day is over", () => {
    expect(leave(person(["FR", "2027-01-01", "2027-03-31"], ["DE", "2027-04-05", "2027-04-10"]), "2027-04-02")).toEqual([["schengen", "2027-04-05", "2027-04-10", null]]);
  });
  it("counts Cyprus on its own and leaves out past trips, the UK and days that do not count", () => {
    expect(leave(person(["FR", "2026-09-01", "2026-09-10"], ["GB", "2027-01-01", "2027-01-05"], ["CY", "2027-02-01", "2027-02-10"]), "2026-12-25")).toEqual([["cyprus", "2027-02-01", "2027-02-10", "2027-05-01"]]);
    expect(leave({ ...person(["FR", "2027-01-01", "2027-06-20"]), entryBasis: "eu_citizen" }, "2026-12-25")).toEqual([]);
  });
  it("agrees with the breaches: a trip can stay as entered only when it causes none", () => {
    const random = seeded(77);
    for (let n = 0; n < 150; n++) {
      const presence = buildPresence(randomPerson(random), { asOf: START, config: DEFAULT_CONFIG });
      for (const run of leaveBy(presence, START)) {
        const area = presence[run.area];
        const rest = (days: DaySet) => new DaySet(days.toArray().filter((d) => d < run.from || d > run.to));
        const outside = new Set(breaches({ ...area, days: rest(area.days), releases: area.releases.map((r) => ({ ...r, days: rest(r.days) })) }));
        const caused = breaches(area).some((d) => d >= run.from && !outside.has(d));
        expect({ n, from: run.from, fits: run.lastDay !== null && run.lastDay >= run.to }).toEqual({ n, from: run.from, fits: !caused });
      }
    }
  });
});
