import type { CountryCode, EntryBasis, Exemption, RuleConfig } from "../rules";

/** Plain data for a whole plan. The server loads it once; the board works on it in the browser. */
export type PlanStay = { id: string; country: CountryCode; from: string; to: string | null; estimated: boolean; note: string };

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

export type PlanLeg = { country: CountryCode; from: string; to: string; gapBefore: "stays" | "leaves" };
export type PlanNeed = { roleId: string; quantity: number };
/** `arrive` and `depart` are null when the person does the whole job. Once `done`, only the recorded stays count. */
export type PlanAssignment = { id: string; personId: string; arrive: string | null; depart: string | null; done: boolean };

export type PlanJob = {
  id: string;
  name: string;
  status: "planned" | "confirmed";
  note: string;
  legs: PlanLeg[];
  needs: PlanNeed[];
  assignments: PlanAssignment[];
};

export type PlanSettings = { today: string; margin: number; config: RuleConfig };

export type Plan = PlanSettings & {
  scenario: { id: string; name: string; isLive: boolean };
  roles: PlanRole[];
  people: PlanPerson[];
  jobs: PlanJob[];
};
