import type { CountryCode, PersonInput, Stay } from "@/lib/rules";
import { formatDay, parseDay } from "@/lib/rules";

/** Small seeded generator, so a failing case can be repeated. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const START = parseDay("2027-01-01");
const COUNTRIES: CountryCode[] = ["DE", "FR", "XS", "CY", "GB", "PL"];

export function randomPerson(rand: () => number, maxStays = 7): PersonInput {
  const int = (n: number) => Math.floor(rand() * n);
  const stays: Stay[] = Array.from({ length: int(maxStays) + 1 }, (_, i) => {
    const from = START + int(400);
    return {
      id: `s${i}`, country: COUNTRIES[int(COUNTRIES.length)]!, status: "actual",
      from: formatDay(from), to: formatDay(from + int(60)),
    };
  });
  const exemptions: PersonInput["exemptions"] = rand() < 0.4
    ? [{ id: "e0", type: "residence_permit", country: "DE", from: formatDay(START + int(200)), to: formatDay(START + 200 + int(200)) }]
    : [];
  return { entryBasis: "visa_free", stays, exemptions };
}
