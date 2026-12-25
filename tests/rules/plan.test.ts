import { describe, expect, it } from "vitest";
import {
  areaOn, blockOf, buildPresence, doubleBookings, earliestEntry, earliestShift, formatDay, maxStay, parseDay, planner, used,
  type CountryCode, type PersonInput,
} from "@/lib/rules";
import { allCases } from "./cases";
import { randomPerson, seeded, START } from "./random";

const iso = (d: number | null) => (d === null ? null : formatDay(d));

describe.each(allCases.map((c) => [`${c.id} ${c.title}`.trim(), c] as const))("%s", (_name, c) => {
  const p = buildPresence(c.input, c.options);
  it("longest stays and earliest entries match", () => {
    for (const [protectLater, stays, entries] of [
      [false, c.expected.maxStayFrom, c.expected.earliestEntry],
      [true, c.expected.maxStayFromProtectLater, c.expected.earliestEntryProtectLater],
    ] as const) {
      for (const [date, want] of Object.entries(stays ?? {})) {
        const got = maxStay(p, parseDay(date), { protectLater });
        expect({ date, days: got.days, lastDay: iso(got.lastDay) }).toEqual({ date, ...want });
      }
      for (const e of entries ?? []) {
        expect({ ...e, date: iso(earliestEntry(p, parseDay(e.from), e.length, { protectLater })) }).toEqual(e);
      }
    }
  });
});

/** Straight from the text of the rule, with no shortcuts, to compare with the engine. */
function slowUsed(input: PersonInput, day: number): number {
  let n = 0;
  for (let d = day - 179; d <= day; d++) {
    const here = input.stays
      .filter((s) => parseDay(s.from) <= d && parseDay(s.to!) >= d)
      .map((s) => s.country)
      .filter((c: CountryCode) => areaOn(c, d, null) === "schengen");
    if (!here.length) continue;
    const covered = here.every((c) =>
      input.exemptions.some((e) => e.country === c && parseDay(e.from) <= d && parseDay(e.to!) >= d));
    if (!covered) n++;
  }
  return n;
}

describe("properties on random plans", () => {
  const rand = seeded(90180);
  const people = Array.from({ length: 150 }, () => randomPerson(rand));
  const options = { asOf: START };

  it("a slow day-by-day count equals the fast one", () => {
    for (const input of people.slice(0, 40)) {
      const p = buildPresence(input, options);
      for (let d = START - 5; d < START + 660; d += 7) expect(used(p.schengen, d)).toBe(slowUsed(input, d));
    }
  });

  it("adding a day never lowers any count", () => {
    for (const input of people) {
      const day = START + Math.floor(rand() * 450);
      const more: PersonInput = { ...input, stays: [...input.stays, { id: "x", country: "XS", from: formatDay(day), to: formatDay(day), status: "actual" }] };
      const a = buildPresence(input, options);
      const b = buildPresence(more, options);
      for (let d = START; d < START + 660; d++) expect(used(b.schengen, d)).toBeGreaterThanOrEqual(used(a.schengen, d));
    }
  });

  it("order and duplicates of stays do not matter", () => {
    for (const input of people) {
      const mixed = [...input.stays, ...input.stays.map((s) => ({ ...s, id: `${s.id}b` }))].reverse();
      const a = buildPresence(input, options);
      const b = buildPresence({ ...input, stays: mixed }, options);
      expect(b.schengen.days.toArray()).toEqual(a.schengen.days.toArray());
      expect(b.excluded).toEqual(a.excluded);
    }
  });

  const breachesWith = (input: PersonInput, from: number, days: number) => {
    const p = buildPresence(
      { ...input, stays: [...input.stays, { id: "new", country: "XS", from: formatDay(from), to: formatDay(from + days - 1), status: "planned" }] },
      options,
    );
    return p.schengen.days.toArray().filter((d) => used(p.schengen, d) > 90);
  };
  const bad = (input: PersonInput, from: number, days: number) => {
    const p = buildPresence(input, options);
    return breachesWith(input, from, days).some((d) => (d >= from && d < from + days) || used(p.schengen, d) <= 90);
  };

  it("the longest stay is safe and one day more breaches or breaks a later day", () => {
    for (const input of people) {
      const entry = START + Math.floor(rand() * 500);
      const { days } = maxStay(buildPresence(input, options), entry);
      expect(days).toBeLessThanOrEqual(90);
      if (days) expect(bad(input, entry, days)).toBe(false);
      expect(bad(input, entry, days + 1)).toBe(true);
    }
  });

  it("the earliest entry works, and the day before it does not", () => {
    for (const input of people) {
      const from = START + Math.floor(rand() * 300);
      const length = 1 + Math.floor(rand() * 90);
      const p = buildPresence(input, options);
      const got = earliestEntry(p, from, length);
      expect(got).not.toBeNull();
      expect(bad(input, got!, length)).toBe(false);
      if (got! > from) {
        const touches = p.schengen.days.between(got! - 1, got! + length - 2) > 0;
        expect(touches || bad(input, got! - 1, length)).toBe(true);
      }
    }
  });

  it("moving a solid block gives the same date as the earliest entry", () => {
    for (const input of people) {
      const from = START + Math.floor(rand() * 300);
      const length = 1 + Math.floor(rand() * 60);
      const block = blockOf([{ country: "XS", from: formatDay(from), to: formatDay(from + length - 1) }], from);
      const plan = planner(input, options);
      expect(earliestShift([{ planner: plan, block }], from)).toBe(earliestEntry(plan.presence, from, length));
      expect(plan.leadingDays(block, from)).toBe(Math.min(length, maxStay(plan.presence, from).days));
    }
  });
});

describe("planning a job", () => {
  it("can step over days spent outside the count, such as a UK trip", () => {
    const input: PersonInput = {
      entryBasis: "visa_free", exemptions: [], stays: [{ id: "a", country: "GB", from: "2027-04-05", to: "2027-04-09", status: "confirmed" }],
    };
    const start = parseDay("2027-04-01");
    const plan = planner(input, { asOf: START });
    const block = blockOf([{ country: "IT", from: "2027-04-01", to: "2027-04-07" }], start);
    expect(iso(earliestShift([{ planner: plan, block }], start))).toBe("2027-04-01");
    expect(iso(earliestShift([{ planner: plan, block }], start, { avoidAllStays: true }))).toBe("2027-04-10");
    expect(iso(earliestEntry(plan.presence, start, 7, { avoidAllStays: true }))).toBe("2027-04-10");
  });

  it("rejects lengths outside 1 to 90", () => {
    const p = buildPresence({ entryBasis: "visa_free", stays: [], exemptions: [] }, { asOf: START });
    for (const n of [0, 91, 1.5, NaN]) expect(() => earliestEntry(p, START, n)).toThrow(RangeError);
  });

  it("a permit holder's days in the issuing country do not use up the count, other countries do", () => {
    const input: PersonInput = {
      entryBasis: "visa_free",
      stays: [{ id: "a", country: "FR", from: "2027-01-01", to: "2027-03-31", status: "actual" }],
      exemptions: [{ id: "p", type: "residence_permit", country: "DE", from: "2027-01-01", to: "2027-12-31" }],
    };
    const plan = planner(input, { asOf: START });
    const day = parseDay("2027-04-10");
    expect(plan.fitsBlock(blockOf([{ country: "DE", from: "2027-04-10", to: "2027-04-20" }], day), day)).toBe(true);
    expect(plan.fitsBlock(blockOf([{ country: "AT", from: "2027-04-10", to: "2027-04-10" }], day), day)).toBe(false);
  });

  it("finds one start date for a whole crew", () => {
    const person = (from: string, to: string): PersonInput => ({
      entryBasis: "visa_free", exemptions: [], stays: [{ id: "a", country: "ES", from, to, status: "actual" }],
    });
    const start = parseDay("2027-04-01");
    const block = blockOf([{ country: "IT", from: "2027-04-01", to: "2027-04-10" }], start);
    const a = planner(person("2027-01-01", "2027-03-31"), { asOf: START });
    const b = planner(person("2027-06-25", "2027-07-12"), { asOf: START });
    expect(iso(earliestShift([{ planner: a, block }], start))).toBe("2027-06-30");
    expect(iso(earliestShift([{ planner: a, block }, { planner: b, block }], start))).toBe("2027-07-13");
  });
});

describe("double booking", () => {
  const b = (id: string, from: string, to: string) => ({ id, from: parseDay(from), to: parseDay(to) });
  it("allows one shared travel day and reports anything more", () => {
    expect(doubleBookings([b("a", "2027-01-01", "2027-01-05"), b("b", "2027-01-05", "2027-01-09")])).toEqual([]);
    const [hit] = doubleBookings([b("a", "2027-01-01", "2027-01-06"), b("b", "2027-01-05", "2027-01-09")]);
    expect({ ...hit, from: iso(hit!.from), to: iso(hit!.to) }).toEqual({ a: "a", b: "b", from: "2027-01-05", to: "2027-01-06" });
    expect(doubleBookings([b("a", "2027-01-01", "2027-01-09"), b("b", "2027-01-05", "2027-01-05")])).toHaveLength(1);
    expect(doubleBookings([b("a", "2027-01-05", "2027-01-05"), b("b", "2027-01-05", "2027-01-05")])).toHaveLength(1);
  });
});
