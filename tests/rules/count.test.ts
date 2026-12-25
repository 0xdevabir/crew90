import { describe, expect, it } from "vitest";
import {
  areaOn, breaches, buildPresence, COUNTRIES, DEFAULT_CONFIG, FIRST_RESULT_DAY, formatDay, parseDay, SCHENGEN_CODES, toRanges, tryParseDay, used,
  windowDetail, windowStart, type PersonInput,
} from "@/lib/rules";
import { allCases, examples, fuzz } from "./cases";

it("loads every case from both files", () => {
  expect(examples.length).toBe(23);
  expect(fuzz.length).toBe(120);
});

describe.each(allCases.map((c) => [`${c.id} ${c.title}`.trim(), c] as const))("%s", (_name, c) => {
  const p = buildPresence(c.input, c.options);

  it("counts, breaches and left-out days match", () => {
    for (const [date, want] of Object.entries(c.expected.count)) {
      expect({ date, start: formatDay(windowStart(parseDay(date))), used: used(p.schengen, parseDay(date)) }).toEqual({
        date, start: want.windowStart, used: want.used,
      });
    }
    for (const [date, want] of Object.entries(c.expected.cyprusCount ?? {})) {
      expect({ date, used: used(p.cyprus, parseDay(date)) }).toEqual({ date, used: want });
    }
    const days = breaches(p.schengen);
    expect(days.length).toBe(c.expected.breachDays);
    expect(days.length ? formatDay(days[0]!) : null).toBe(c.expected.firstBreach);
    expect(toRanges(days).map((r) => ({ from: formatDay(r.from), to: formatDay(r.to) }))).toEqual(c.expected.breachRanges);
    expect(p.schengen.days.size).toBe(c.expected.totalCountedDays);
    expect(p.excluded.length).toBe(c.expected.excludedDays ?? 0);
  });

  it("the trips shown for a date add up to the count", () => {
    for (const date of Object.keys(c.expected.count)) {
      const detail = windowDetail(p, "schengen", parseDay(date));
      expect(detail.trips.reduce((n, t) => n + t.days, 0)).toBe(detail.used);
      const cy = windowDetail(p, "cyprus", parseDay(date));
      expect(cy.trips.reduce((n, t) => n + t.days, 0)).toBe(cy.used);
    }
  });
});

describe("countries", () => {
  it("has exactly 29 Schengen countries, each with a name and a source", () => {
    expect(SCHENGEN_CODES).toHaveLength(29);
    expect(new Set(SCHENGEN_CODES.map((c) => COUNTRIES[c].name)).size).toBe(29);
    for (const row of Object.values(COUNTRIES)) expect(row.source).toMatch(/^https:/);
  });

  it("keeps Cyprus, Ireland and the UK out of the 29", () => {
    for (const code of ["CY", "IE", "GB", "ZZ", "XS"]) expect(SCHENGEN_CODES).not.toContain(code);
    const day = parseDay("2027-01-01");
    expect(areaOn("CY", day, null)).toBe("cyprus");
    expect(areaOn("IE", day, null)).toBe("none");
    expect(areaOn("BG", parseDay("2024-12-31"), null)).toBe("none");
    expect(areaOn("BG", parseDay("2025-01-01"), null)).toBe("schengen");
  });
});

describe("dates", () => {
  it.each(["2027-02-29", "2027-13-01", "2027-00-10", "2027-04-31", "2027-4-1", "01/04/2027", "", "2027-04-01T00:00"])(
    "rejects %s", (bad) => expect(tryParseDay(bad)).toBeNull(),
  );
  it("round-trips real dates and leap days", () => {
    for (const ok of ["2028-02-29", "2025-01-01", "2027-12-31"]) expect(formatDay(parseDay(ok))).toBe(ok);
  });
  it("starts showing results once a whole window lies after the earliest date", () => {
    expect(formatDay(FIRST_RESULT_DAY)).toBe("2025-06-29");
  });
});

describe("settings for unconfirmed points", () => {
  const base: PersonInput = {
    entryBasis: "visa_free",
    stays: [{ id: "a", country: "FR", from: "2027-01-01", to: "2027-02-09", status: "actual" }],
    exemptions: [{ id: "p", type: "residence_permit", country: "DE", from: "2026-01-01", to: "2027-02-28" }],
  };
  const asOf = parseDay("2027-01-01");

  it("U3: permit-time days elsewhere keep counting by default, and stop after the permit when set to exclude", () => {
    const careful = buildPresence(base, { asOf });
    expect(used(careful.schengen, parseDay("2027-03-01"))).toBe(40);
    const other = buildPresence(base, { asOf, config: { ...DEFAULT_CONFIG, permitOtherCountryDays: "exclude" } });
    expect(used(other.schengen, parseDay("2027-02-28"))).toBe(40);
    expect(used(other.schengen, parseDay("2027-03-01"))).toBe(0);
    expect(other.usesPermitRelease).toBe(true);
  });

  it("U5: family days are left out by default and count when the setting is off", () => {
    const input: PersonInput = { ...base, exemptions: [{ id: "f", type: "family_of_eu_citizen", from: "2027-01-01", to: "2027-01-31" }] };
    expect(buildPresence(input, { asOf }).schengen.days.size).toBe(9);
    expect(buildPresence(input, { asOf, config: { ...DEFAULT_CONFIG, familyDaysExcluded: false } }).schengen.days.size).toBe(40);
  });

  it("U2: bilateral days count by default and are only taken out in the named country when the setting is off", () => {
    const input: PersonInput = { ...base, exemptions: [{ id: "b", type: "bilateral_agreement", country: "FR", from: "2027-01-01", to: "2027-01-31" }] };
    expect(buildPresence(input, { asOf }).schengen.days.size).toBe(40);
    expect(buildPresence(input, { asOf, config: { ...DEFAULT_CONFIG, bilateralDaysCount: false } }).schengen.days.size).toBe(9);
  });

  it("a day shared with a country the permit does not cover still counts", () => {
    const input: PersonInput = {
      ...base,
      stays: [
        { id: "a", country: "DE", from: "2027-01-01", to: "2027-01-10", status: "actual" },
        { id: "b", country: "FR", from: "2027-01-10", to: "2027-01-12", status: "actual" },
      ],
    };
    const p = buildPresence(input, { asOf });
    expect(p.schengen.days.toArray().map(formatDay)).toEqual(["2027-01-10", "2027-01-11", "2027-01-12"]);
  });

  it("an EU, EEA or Swiss citizen has no counted days anywhere", () => {
    const p = buildPresence({ ...base, entryBasis: "eu_citizen" }, { asOf });
    expect(p.schengen.days.size + p.cyprus.days.size).toBe(0);
  });
});
