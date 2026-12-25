import { ENTRY_BASES, EXEMPTION_TYPES, isCountryCode, tryParseDay, type CountryCode, type EntryBasis, type ExemptionType } from "@/lib/rules";

/** What the free check keeps. It lives in the page and, if the visitor asks, after # in the address. */
export type CheckTrip = { country: CountryCode; from: string; to: string };
export type CheckExemption = { type: ExemptionType; country: CountryCode | ""; from: string; to: string };
export type CheckState = { basis: EntryBasis; visaDays: string; trips: CheckTrip[]; exemptions: CheckExemption[] };

export const MAX_ITEMS = 60;

const date = (s: string | undefined) => (s && tryParseDay(s) !== null ? s : "");

/** Example: #v1;b.visa_free.;t.FR.2027-01-10.2027-02-08;x.residence_permit.DE.2026-09-01.2027-08-31 */
export function encodeCheck(state: CheckState): string {
  return [
    "v1",
    `b.${state.basis}.${state.visaDays}`,
    ...state.trips.map((t) => `t.${t.country}.${t.from}.${t.to}`),
    ...state.exemptions.map((e) => `x.${e.type}.${e.country}.${e.from}.${e.to}`),
  ].join(";");
}

/** Reads a link someone else may have edited, so everything is checked. Returns null when it is not ours. */
export function decodeCheck(hash: string): CheckState | null {
  let text: string;
  try {
    text = decodeURIComponent(hash.replace(/^#/, ""));
  } catch {
    return null;
  }
  const [version, ...parts] = text.split(";");
  if (version !== "v1") return null;
  const state: CheckState = { basis: "visa_free", visaDays: "", trips: [], exemptions: [] };
  for (const part of parts) {
    const [kind, a = "", b = "", c = "", d = ""] = part.split(".");
    if (kind === "b") {
      state.basis = ENTRY_BASES.find((x) => x === a) ?? "visa_free";
      state.visaDays = /^\d{1,2}$/.test(b) ? b : "";
    } else if (kind === "t" && isCountryCode(a) && state.trips.length < MAX_ITEMS) {
      state.trips.push({ country: a, from: date(b), to: date(c) });
    } else if (kind === "x" && state.exemptions.length < MAX_ITEMS) {
      const type = EXEMPTION_TYPES.find((x) => x === a);
      if (type) state.exemptions.push({ type, country: isCountryCode(b) ? b : "", from: date(c), to: date(d) });
    }
  }
  return state;
}
