import { describe, expect, it } from "vitest";
import {
  dayRows, DEFAULT_CONFIG, evaluatePerson, formatDay, parseDay, type EvaluateOptions, type Exemption, type PersonInput, type Stay,
} from "@/lib/rules";
import { randomPerson, seeded, START } from "./random";

const stay = (country: Stay["country"], from: string, to: string | null, more: Partial<Stay> = {}): Stay => ({
  id: `${country}${from}`, country, from, to, status: "actual", ...more,
});
const person = (stays: Stay[], more: Partial<PersonInput> = {}): PersonInput => ({ entryBasis: "visa_free", stays, exemptions: [], ...more });
const run = (input: PersonInput, asOf = "2027-01-01", more: Partial<EvaluateOptions> = {}) =>
  evaluatePerson(input, { asOf: parseDay(asOf), ...more });
const short = stay("DE", "2027-02-01", "2027-02-10");

describe("labels", () => {
  it("over: any breach on or after today, with its first date", () => {
    const r = run(person([stay("ES", "2027-01-01", "2027-04-02")]));
    expect(r.label).toBe("over");
    expect(r.headline).toBe("Over 90 days from 1 Apr 2027");
    expect(r.breachDays).toBe(2);
    expect(r.spareDays).toBe(-2);
  });

  it("over in Cyprus says so", () => {
    const r = run(person([stay("CY", "2027-01-01", "2027-04-02")]));
    expect(r.headline).toBe("Over 90 days in Cyprus from 1 Apr 2027");
  });

  it("over comes first and still lists the checks", () => {
    const r = run(person([stay("ES", "2027-01-01", "2027-04-02", { estimated: true })], { entryBasis: "unknown" }));
    expect(r.label).toBe("over");
    expect(r.checks.map((c) => c.code)).toEqual(["estimate", "entry_unknown"]);
  });

  it("check: a breach that is already in the past", () => {
    const r = run(person([stay("ES", "2027-01-01", "2027-04-02")]), "2027-05-01");
    expect(r.label).toBe("check");
    expect(r.checks[0]).toMatchObject({ code: "past_breach", text: "Dates entered show more than 90 days before today." });
  });

  const exemption = (type: Exemption["type"], country?: Exemption["country"]): Exemption => ({
    id: "x", type, country, from: "2027-01-01", to: "2027-12-31",
  });
  it.each([
    ["family_of_eu_citizen", "family", undefined],
    ["bilateral_agreement", "bilateral", "DE"],
    ["other_flag", "other_flag", undefined],
  ] as const)("check: %s is used", (type, code, country) => {
    const r = run(person([short], { exemptions: [exemption(type, country)] }));
    expect(r.label).toBe("check");
    expect(r.checks.map((c) => c.code)).toEqual([code]);
  });

  it("an exemption that touches no stay adds nothing", () => {
    const r = run(person([short], { exemptions: [{ ...exemption("bilateral_agreement", "PL") }] }));
    expect(r.label).toBe("clear");
  });

  it("check: an open stay is incomplete and never clear", () => {
    const r = run(person([stay("HR", "2027-03-01", null)]), "2027-03-20");
    expect(r.label).toBe("check");
    expect(r.incomplete).toBe(true);
  });

  it("check: an estimated date", () => {
    expect(run(person([{ ...short, estimated: true }])).checks[0]?.code).toBe("estimate");
  });

  it.each([["unknown", "entry_unknown"], ["other_rule", "other_rule"]] as const)("check: entry basis %s", (entryBasis, code) => {
    const r = run(person([], { entryBasis }));
    expect(r.label).toBe("check");
    expect(r.checks[0]?.code).toBe(code);
  });

  it("check: a visa under 90 days or without its days, but not a 90-day visa", () => {
    const visa = (visaDays: number | null) => run(person([short], { entryBasis: "short_stay_visa", visaDays }));
    expect(visa(30).headline).toBe("Needs checking: follow the visa sticker");
    expect(visa(null).label).toBe("check");
    expect(visa(90).label).toBe("clear");
  });

  it("check: settings for unconfirmed points that differ from the careful default", () => {
    const cy = run(person([stay("CY", "2027-06-21", "2027-07-10")]), "2027-01-01", { config: { ...DEFAULT_CONFIG, cyprusJoins: "2027-07-01" } });
    expect(cy.checks.map((c) => c.code)).toEqual(["cyprus_what_if"]);
    const permit = person([short], { exemptions: [exemption("residence_permit", "FR")] });
    expect(run(permit).label).toBe("clear");
    expect(run(permit, "2027-01-01", { config: { ...DEFAULT_CONFIG, permitOtherCountryDays: "exclude" } }).label).toBe("check");
  });

  it("tight: spare days at or below the margin, and the margin changes the label only", () => {
    const input = person([stay("SE", "2027-01-01", "2027-03-26")]); // 85 days
    const tight = run(input);
    expect([tight.label, tight.headline, tight.spareDays]).toEqual(["tight", "5 spare days", 5]);
    const loose = run(input, "2027-01-01", { margin: 4 });
    expect([loose.label, loose.spareDays]).toEqual(["clear", 5]);
    expect(loose.areas).toEqual(tight.areas);
    expect(run(person([stay("SE", "2027-01-01", "2027-03-30")])).headline).toBe("1 spare day");
    expect(run(person([stay("SE", "2027-01-01", "2027-03-31")])).headline).toBe("0 spare days");
  });

  it("clear: and nobody is tight without days of stay from today on", () => {
    expect(run(person([short])).headline).toBe("Within 90 days on the dates entered");
    const past = run(person([stay("SE", "2027-01-01", "2027-03-31")]), "2027-04-01");
    expect([past.label, past.spareDays]).toEqual(["clear", null]);
  });

  it("spare days use the lower of the two areas", () => {
    const r = run(person([stay("GR", "2027-02-01", "2027-02-10"), stay("CY", "2027-03-01", "2027-05-20")]));
    expect(r.spareDays).toBe(90 - 81);
  });

  it("planned trips can be left out", () => {
    const input = person([stay("NL", "2027-02-01", "2027-03-31", { status: "confirmed" }), stay("BE", "2027-04-15", "2027-05-20", { status: "planned" })]);
    expect(run(input).headline).toBe("Over 90 days from 16 May 2027");
    expect(run(input, "2027-01-01", { include: "confirmed" }).label).toBe("clear");
  });

  it("never uses words that sound like a legal promise", () => {
    const rand = seeded(7);
    for (let i = 0; i < 200; i++) {
      const r = evaluatePerson(randomPerson(rand), { asOf: START + Math.floor(rand() * 200) });
      expect([r.headline, ...r.checks.map((c) => c.text)].join(" ")).not.toMatch(/\blegal|guarantee|complian|days left\b/i);
    }
  });
});

it("day rows never start before the first date with a whole window", () => {
  const r = run(person([stay("DE", "2025-05-01", "2025-07-10")]), "2025-07-10");
  const rows = dayRows(r.presence, "schengen", parseDay("2025-05-01"), parseDay("2025-07-10"));
  expect(formatDay(rows[0]!.day)).toBe("2025-06-29");
  expect(rows.at(-1)).toMatchObject({ used: 71, inArea: true, breach: false });
});

it("evaluates 60 people over 12 months in under 300 ms", () => {
  const rand = seeded(60);
  const crew = Array.from({ length: 60 }, () => randomPerson(rand, 14));
  crew.forEach((p) => evaluatePerson(p, { asOf: START })); // warm up
  // The best of three, so that other programs on a busy machine do not decide the result.
  const times = [1, 2, 3].map(() => {
    const start = performance.now();
    for (const p of crew) dayRows(evaluatePerson(p, { asOf: START }).presence, "schengen", START, START + 365);
    return performance.now() - start;
  });
  expect(Math.min(...times)).toBeLessThan(300);
});
