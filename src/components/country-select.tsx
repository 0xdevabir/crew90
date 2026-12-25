import type { CountryCode } from "@/lib/rules";
import { COUNTRIES, SCHENGEN_CODES } from "@/lib/rules";

const SORTED = [...SCHENGEN_CODES].sort((a, b) => COUNTRIES[a].name.localeCompare(COUNTRIES[b].name));

export function CountryOptions({ schengenOnly = false }: { schengenOnly?: boolean }) {
  const option = (c: CountryCode) => <option key={c} value={c}>{COUNTRIES[c].name}</option>;
  if (schengenOnly) return <>{SORTED.map(option)}{option("CY")}</>;
  return (
    <>
      <optgroup label="Schengen, counted together">{SORTED.map(option)}{option("XS")}</optgroup>
      <optgroup label="Counted separately">{option("CY")}</optgroup>
      <optgroup label="Not counted">{option("GB")}{option("IE")}{option("ZZ")}</optgroup>
    </>
  );
}
