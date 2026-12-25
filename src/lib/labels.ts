import type { EntryBasis, ExemptionType } from "@/lib/rules";

export const ENTRY_BASIS_TEXT: Record<EntryBasis, string> = {
  visa_free: "Visa-free visitor",
  short_stay_visa: "Short-stay visa",
  eu_citizen: "EU, EEA or Swiss citizen",
  other_rule: "Another rule applies",
  unknown: "Not sure",
};

export const EXEMPTION_TEXT: Record<ExemptionType, { name: string; effect: string; needsCountry: boolean }> = {
  residence_permit: {
    name: "Residence permit",
    effect: "Leaves out days in the issuing country only. Days in other Schengen countries still count.",
    needsCountry: true,
  },
  long_stay_visa: {
    name: "Long-stay visa",
    effect: "Leaves out days in the issuing country only. Days in other Schengen countries still count.",
    needsCountry: true,
  },
  eu_citizen: { name: "EU, EEA or Swiss citizen", effect: "Leaves out every day in these dates.", needsCountry: false },
  family_of_eu_citizen: {
    name: "With an EU, EEA or Swiss relative",
    effect: "Leaves out every day in these dates. Always marked for checking, because border systems may count them.",
    needsCountry: false,
  },
  bilateral_agreement: {
    name: "Bilateral agreement",
    effect: "Leaves nothing out. Adds a reminder to check it.",
    needsCountry: true,
  },
  other_flag: { name: "Something else to check", effect: "Leaves nothing out. Adds a reminder to check it.", needsCountry: false },
};

export const SOURCE_TEXT = {
  passport_stamp: "Passport stamp",
  ees_check: "EU entry/exit check",
  ticket: "Ticket or booking",
  traveller_confirmed: "Traveller confirmed",
  estimate: "Estimate",
} as const;
