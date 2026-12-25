import type { PersonResult } from "@/lib/rules";
import { shortDate, spareText } from "@/lib/rules";

export function Cross({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 10 10" className={`h-2.5 w-2.5 shrink-0 ${className}`} aria-hidden="true">
      <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

/** Never colour alone: a cross for over, a question mark for check, the number for tight, plain for clear. */
export function LabelChip({ result }: { result: Pick<PersonResult, "label" | "firstBreach" | "spareDays"> }) {
  const { label, firstBreach, spareDays } = result;
  return (
    <span className="chip" data-label={label}>
      {label === "over" && (
        <>
          <Cross /> Over {firstBreach && shortDate(firstBreach.day)}
        </>
      )}
      {label === "check" && (
        <>
          <b aria-hidden="true">?</b> Check
        </>
      )}
      {label === "tight" && spareText(spareDays ?? 0)}
      {label === "clear" && "Clear"}
    </span>
  );
}
