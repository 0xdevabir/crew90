/** The mark is the product's one idea: a bracket over a stretch of days. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex flex-col items-start font-head text-[1.75rem] leading-none font-semibold ${className}`}>
      <svg viewBox="0 0 74 7" className="mb-0.5 h-[7px] w-[4.65rem]" aria-hidden="true">
        <path d="M1 7V1h72v6" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M46 3v4M55 3v4M64 3v4" stroke="currentColor" strokeWidth="2" />
      </svg>
      Crew90
    </span>
  );
}
