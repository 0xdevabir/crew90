import { readFileSync } from "node:fs";
import type { Exemption, PersonInput, RuleConfig, Stay } from "@/lib/rules";
import { DEFAULT_CONFIG, parseDay } from "@/lib/rules";

type Expected = {
  totalCountedDays: number;
  excludedDays?: number;
  breachRanges: { from: string; to: string }[];
  breachDays: number;
  firstBreach: string | null;
  count: Record<string, { windowStart: string; used: number }>;
  cyprusCount?: Record<string, number>;
  maxStayFrom?: Record<string, { days: number; lastDay: string | null }>;
  maxStayFromProtectLater?: Record<string, { days: number; lastDay: string | null }>;
  earliestEntry?: { from: string; length: number; date: string | null }[];
  earliestEntryProtectLater?: { from: string; length: number; date: string | null }[];
};
type RawCase = {
  id: string;
  title: string;
  include?: "all" | "confirmed";
  asOf?: string;
  config?: Partial<RuleConfig>;
  stays: { country: Stay["country"]; from: string; to?: string; status?: Stay["status"] }[];
  exemptions?: Omit<Exemption, "id">[];
  expected: Expected;
};

export type RuleCase = RawCase & { input: PersonInput; options: { asOf: number; include: "all" | "confirmed"; config: RuleConfig } };

function load(file: string): RuleCase[] {
  const { cases } = JSON.parse(readFileSync(`docs/${file}`, "utf8")) as { cases: RawCase[] };
  return cases.map((c) => ({
    ...c,
    input: {
      entryBasis: "visa_free",
      stays: c.stays.map((s, i) => ({ id: `s${i}`, status: "actual", ...s, to: s.to ?? null })),
      exemptions: (c.exemptions ?? []).map((e, i) => ({ ...e, id: `e${i}`, to: e.to ?? null })),
    },
    options: {
      asOf: parseDay(c.asOf ?? "2027-01-01"),
      include: c.include ?? "all",
      config: { ...DEFAULT_CONFIG, ...c.config },
    },
  }));
}

export const examples = load("rule-examples.json");
export const fuzz = load("rule-fuzz.json");
export const allCases = [...examples, ...fuzz];
