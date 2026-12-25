import { NOTICE_EXEMPTION, NOTICE_EXEMPTIONS_OUT, NOTICE_OFFICERS, NOTICE_WORK } from "@/lib/notice-text";

export const CALCULATOR_URL = "https://home-affairs.ec.europa.eu/policies/schengen/border-crossing/short-stay-calculator_en";
export const EES_CHECK_URL = "https://travel-europe.europa.eu/ees/check-how-long-you-can-stay";

export { NOTICE_EXEMPTION, NOTICE_OFFICERS, NOTICE_WORK };

/** Goes directly beside a result. Use "several" when the result is about more than one person. */
export function ResultNotices({ exemptions = false }: { exemptions?: boolean | "several" }) {
  return (
    <div className="border-l-4 border-ink bg-page px-3 py-2.5 text-sm">
      <p><strong className="font-medium">Border officers decide.</strong> {NOTICE_OFFICERS}</p>
      <p className="mt-1.5"><strong className="font-medium">Staying is not working.</strong> {NOTICE_WORK}</p>
      {exemptions && <p className="mt-1.5"><strong className="font-medium">Exemptions are yours.</strong> {exemptions === "several" ? NOTICE_EXEMPTIONS_OUT : NOTICE_EXEMPTION}</p>}
    </div>
  );
}

export function RecordNotices() {
  return (
    <div className="grid gap-x-8 gap-y-4 text-sm md:grid-cols-2">
      <div>
        <h3>Check the official record</h3>
        <p className="mt-1">
          Compare dates with the <a className="link" href={CALCULATOR_URL} rel="noreferrer" target="_blank">European Commission calculator</a>.
          Travellers can also use the EU&rsquo;s <a className="link" href={EES_CHECK_URL} rel="noreferrer" target="_blank">Check how long you can stay</a> tool.
          It is reported to ask for a passport number and to leave out visits before 10 April 2026, so the traveller should use it
          themselves and should not send their passport number to a planner.
        </p>
      </div>
      <div>
        <h3>Keep proof</h3>
        <p className="mt-1">
          Records can be wrong. In a{" "}
          <a className="link" href="https://trans.info/en/68-days-according-to-the-company-92-according-to-the-authorities-the-lorry-driver-has-been-banned-from-entering-the-schengen-area-for-a-year-517288" rel="noreferrer" target="_blank">
            case reported in November 2026
          </a>
          , a company counted 68 days for a driver and the authorities counted 92. Keep tickets and boarding passes.
        </p>
      </div>
    </div>
  );
}
