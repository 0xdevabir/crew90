import type { CountryCode, EntryBasis, Exemption, RuleConfig } from "../rules";

/** Plain data for a whole plan. The server loads it once; the board works on it in the browser. */
export type PlanStay = { id: string; country: CountryCode; from: string; to: string | null; estimated: boolean };

export type PlanPerson = {
  id: string;
  name: string;
  roleId: string | null;
  entryBasis: EntryBasis;
  visaDays: number | null;
  stays: PlanStay[];
  exemptions: Exemption[];
};

export type PlanRole = { id: string; name: string };

export type PlanSettings = { today: string; margin: number; config: RuleConfig };

export type Plan = PlanSettings & { roles: PlanRole[]; people: PlanPerson[] };
