import type { CountryCode } from "./countries";

export type StayStatus = "actual" | "confirmed" | "planned";

export type Stay = {
  id: string;
  country: CountryCode;
  from: string;
  /** null = no exit recorded yet */
  to: string | null;
  status: StayStatus;
  estimated?: boolean;
};

export const EXEMPTION_TYPES = [
  "eu_citizen",
  "residence_permit",
  "long_stay_visa",
  "family_of_eu_citizen",
  "bilateral_agreement",
  "other_flag",
] as const;
export type ExemptionType = (typeof EXEMPTION_TYPES)[number];

export type Exemption = {
  id: string;
  type: ExemptionType;
  country?: CountryCode;
  from: string;
  /** Last valid day, included. Only "eu_citizen" may have none. */
  to: string | null;
};

export const ENTRY_BASES = ["visa_free", "short_stay_visa", "eu_citizen", "other_rule", "unknown"] as const;
export type EntryBasis = (typeof ENTRY_BASES)[number];

export type PersonInput = {
  entryBasis: EntryBasis;
  visaDays?: number | null;
  stays: Stay[];
  exemptions: Exemption[];
};

export type Include = "all" | "confirmed";
export type CountArea = "schengen" | "cyprus";
