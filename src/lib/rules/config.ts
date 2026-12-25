import type { Day } from "./dates";
import { parseDay } from "./dates";

/** PRD R1-R3. The window includes the day being checked: that day and the 179 before it. */
export const LIMIT = 90;
export const WINDOW = 180;

/** Bulgaria and Romania fully joined on this date; the app does not count anything earlier. */
export const EARLIEST_DATE = "2025-01-01";
export const EARLIEST_DAY: Day = parseDay(EARLIEST_DATE);
/** The first day whose whole window lies on or after EARLIEST_DATE. Results before it are not shown. */
export const FIRST_RESULT_DAY: Day = EARLIEST_DAY + WINDOW - 1;

export const RULES_CHECKED_ON = "2026-12-25";

/** Settings for points PRD 3.3 lists as unconfirmed. Each default is the careful choice. */
export type RuleConfig = {
  /** U2, PRD 3.3: whether days under a bilateral agreement count towards later windows. Not confirmed. */
  bilateralDaysCount: boolean;
  /** U3, PRD 3.3: whether permit-time days in other Schengen countries still count once the permit has ended. Not confirmed. */
  permitOtherCountryDays: "count" | "exclude";
  /** U4, PRD 3.3: when Cyprus joins. No date is law yet; a planner may set one as a what-if. */
  cyprusJoins: string | null;
  /** U5, PRD 3.3: whether days with an EU, EEA or Swiss relative are left out. Always labelled "check". */
  familyDaysExcluded: boolean;
};

// U1 (which time zone decides a crossing near midnight) has no setting: people enter the local
// calendar date where passport control happened. U6 (older visa-waiver agreements with a different
// rule) is the entry basis "other_rule", which never gives a clear result.

export const DEFAULT_CONFIG: RuleConfig = {
  bilateralDaysCount: true,
  permitOtherCountryDays: "count",
  cyprusJoins: null,
  familyDaysExcluded: true,
};

export const DEFAULT_MARGIN = 5;
