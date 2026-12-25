import { z } from "zod";
import { DEFAULT_CONFIG, EARLIEST_DATE, isCountryCode, LIMIT, longDate, parseDay, tryParseDay, type CountryCode, type RuleConfig } from "./rules";
import { isTimeZone } from "./today";

const LAST_DATE = "2099-12-31";

export const line = (label: string, max = 80) =>
  z.string({ error: `Enter ${label}.` }).trim().min(1, `Enter ${label}.`).max(max, `Use at most ${max} characters.`);

export const isoDate = (label = "a date", earliest: string = EARLIEST_DATE) =>
  z.string({ error: `Enter ${label}.` }).min(1, { error: `Enter ${label}.`, abort: true }).refine((s) => tryParseDay(s) !== null, "This date does not exist.")
    .refine((s) => tryParseDay(s) === null || (s >= earliest && s <= LAST_DATE), `Use a date from ${longDate(parseDay(earliest))} on.`);

/** An empty form field becomes null. */
export const optional = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === "" || v === undefined ? null : v), schema.nullable());

export const country = z.custom<CountryCode>((v) => typeof v === "string" && isCountryCode(v), "Choose a country.");
export const recordId = z.string().regex(/^[0-9a-f]{32}$/, "Choose one from the list.");
/** A list sent by a form as JSON text. */
export const json = <T extends z.ZodType>(schema: T) =>
  z.string().max(100_000).transform((text, ctx) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      ctx.addIssue("Could not read this part of the form.");
      return z.NEVER;
    }
  }).pipe(schema);
export const checked = (message: string) => z.literal("on", { error: message });

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter an email address, like name@company.com."));
export const newPassword = z.string().min(10, "Use at least 10 characters.").max(200, "Use at most 200 characters.");
export const timeZone = z.string().refine(isTimeZone, "Choose a time zone from the list.");
export const margin = z.coerce.number({ error: "Enter a number." }).int("Enter a whole number.").min(0, "Use 0 or more.").max(LIMIT, `Use ${LIMIT} or less.`);

export const ruleConfigSchema = z.object({
  bilateralDaysCount: z.boolean(),
  permitOtherCountryDays: z.enum(["count", "exclude"]),
  cyprusJoins: z.string().refine((s) => tryParseDay(s) !== null).nullable(),
  familyDaysExcluded: z.boolean(),
});

/** Settings that cannot be read fall back to the careful defaults. */
export function readRuleConfig(json: string): RuleConfig {
  try {
    return ruleConfigSchema.parse(JSON.parse(json));
  } catch {
    return DEFAULT_CONFIG;
  }
}

