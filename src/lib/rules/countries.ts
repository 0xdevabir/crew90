import type { Day } from "./dates";
import { parseDay } from "./dates";

export const COUNTRIES_CHECKED_ON = "2026-12-25";
export const SOURCE_COMMISSION = "https://home-affairs.ec.europa.eu/policies/schengen/schengen-area_en";
export const SOURCE_GOVUK = "https://www.gov.uk/travel-to-eu-schengen-area";

export type Area = "schengen" | "cyprus" | "none";

type CountryRow = { name: string; area: Area; inForceFrom?: string; source: string };

/**
 * PRD R4-R6. `inForceFrom` is only given where the country joined shortly before the earliest date
 * the app supports; everything else was in force long before it.
 */
const TABLE = {
  AT: { name: "Austria", area: "schengen", source: SOURCE_COMMISSION },
  BE: { name: "Belgium", area: "schengen", source: SOURCE_COMMISSION },
  BG: { name: "Bulgaria", area: "schengen", inForceFrom: "2025-01-01", source: SOURCE_COMMISSION },
  HR: { name: "Croatia", area: "schengen", source: SOURCE_COMMISSION },
  CZ: { name: "Czechia", area: "schengen", source: SOURCE_COMMISSION },
  DK: { name: "Denmark", area: "schengen", source: SOURCE_COMMISSION },
  EE: { name: "Estonia", area: "schengen", source: SOURCE_COMMISSION },
  FI: { name: "Finland", area: "schengen", source: SOURCE_COMMISSION },
  FR: { name: "France", area: "schengen", source: SOURCE_COMMISSION },
  DE: { name: "Germany", area: "schengen", source: SOURCE_COMMISSION },
  GR: { name: "Greece", area: "schengen", source: SOURCE_COMMISSION },
  HU: { name: "Hungary", area: "schengen", source: SOURCE_COMMISSION },
  IS: { name: "Iceland", area: "schengen", source: SOURCE_COMMISSION },
  IT: { name: "Italy", area: "schengen", source: SOURCE_COMMISSION },
  LV: { name: "Latvia", area: "schengen", source: SOURCE_COMMISSION },
  LI: { name: "Liechtenstein", area: "schengen", source: SOURCE_COMMISSION },
  LT: { name: "Lithuania", area: "schengen", source: SOURCE_COMMISSION },
  LU: { name: "Luxembourg", area: "schengen", source: SOURCE_COMMISSION },
  MT: { name: "Malta", area: "schengen", source: SOURCE_COMMISSION },
  NL: { name: "Netherlands", area: "schengen", source: SOURCE_COMMISSION },
  NO: { name: "Norway", area: "schengen", source: SOURCE_COMMISSION },
  PL: { name: "Poland", area: "schengen", source: SOURCE_COMMISSION },
  PT: { name: "Portugal", area: "schengen", source: SOURCE_COMMISSION },
  RO: { name: "Romania", area: "schengen", inForceFrom: "2025-01-01", source: SOURCE_COMMISSION },
  SK: { name: "Slovakia", area: "schengen", source: SOURCE_COMMISSION },
  SI: { name: "Slovenia", area: "schengen", source: SOURCE_COMMISSION },
  ES: { name: "Spain", area: "schengen", source: SOURCE_COMMISSION },
  SE: { name: "Sweden", area: "schengen", source: SOURCE_COMMISSION },
  CH: { name: "Switzerland", area: "schengen", source: SOURCE_COMMISSION },
  CY: { name: "Cyprus", area: "cyprus", source: SOURCE_GOVUK },
  IE: { name: "Ireland", area: "none", source: SOURCE_COMMISSION },
  GB: { name: "United Kingdom", area: "none", source: SOURCE_GOVUK },
  ZZ: { name: "Other, not Schengen", area: "none", source: SOURCE_COMMISSION },
  XS: { name: "Schengen, country unknown", area: "schengen", source: SOURCE_COMMISSION },
} as const satisfies Record<string, CountryRow>;

export type CountryCode = keyof typeof TABLE;
export const COUNTRIES: Record<CountryCode, CountryRow> = TABLE;
export const COUNTRY_CODES = Object.keys(TABLE) as CountryCode[];
/** The 29 member countries, without the "country unknown" placeholder. */
export const SCHENGEN_CODES = COUNTRY_CODES.filter((c) => COUNTRIES[c].area === "schengen" && c !== "XS");

export function isCountryCode(value: string): value is CountryCode {
  return Object.hasOwn(TABLE, value);
}

export function countryName(code: CountryCode): string {
  return COUNTRIES[code].name;
}

/** Which count a day in this country belongs to. `cyprusJoins` is a what-if date (U4) or null. */
export function areaOn(code: CountryCode, day: Day, cyprusJoins: Day | null): Area {
  if (code === "CY") return cyprusJoins !== null && day >= cyprusJoins ? "schengen" : "cyprus";
  const row = COUNTRIES[code];
  if (row.inForceFrom && day < parseDay(row.inForceFrom)) return "none";
  return row.area;
}
