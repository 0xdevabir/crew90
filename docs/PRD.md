# Crew90: product requirements

Plan European jobs for a whole non-EU crew. See, before booking, who runs out of Schengen days, on which date, and who can go instead.

Folder and repo `crew90`, dev port **3102**. Rules checked 2026-12-25. The dated examples are data files the tests must load: `docs/rule-examples.json` and `docs/rule-fuzz.json`.

## 1. Users
- **Planner** (tour or production manager, event-build or installation company, small haulier): has an account, owns crew, history, jobs and scenarios. 5-60 people.
- **Traveller** (crew member): no account. Opens a personal link to confirm or correct their own dates.
- **Visitor**: uses the free single-person checker without an account.

## 2. Core workflow
Add a job with dates and countries -> assign crew -> see who goes over, and on which date -> swap a person or move dates until the plan is clear -> export the crew plan.

## 3. The rule

### 3.1 What the law says
Schengen Borders Code, Regulation (EU) 2016/399, consolidated text of 12 October 2025 ([EUR-Lex](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02016R0399-20251012)):
- Art 6(1): "no more than 90 days in any 180-day period, which entails considering the 180-day period preceding each day of stay".
- Art 6(1a): the period "shall be calculated as a single period for the Member States operating the EES" and "separately for each of the Member States which do not operate the EES".
- Art 6(2): "the date of entry shall be considered as the first day of stay on the territory of the Member States and the date of exit shall be considered as the last day of stay". "Periods of stay authorised under a residence permit or a long-stay visa shall not be taken into account".

### 3.2 Status of each rule

| # | Rule | Status | Source and effect |
|---|---|---|---|
| R1 | Entry day and exit day both count | **Confirmed** | Art 6(2) |
| R2 | Rolling window, checked on every day of stay | **Confirmed** | Art 6(1); [Commission calculator page](https://home-affairs.ec.europa.eu/policies/schengen/border-crossing/short-stay-calculator_en): "count back 180 days from each day of your stay" |
| R3 | The window is 180 days including the day checked (that day and the 179 before it) | **Confirmed by an official example** | The [border guard handbook, 2022](https://data.consilium.europa.eu/doc/document/ST-14348-2022-ADD-1/en/pdf) says an uninterrupted 90-day absence allows a new stay of up to 90 days. Only the 180-inclusive window gives that (E05, E06) |
| R4 | 29 Schengen countries count together | **Confirmed** | [Commission](https://home-affairs.ec.europa.eu/policies/schengen/schengen-area_en): 25 EU states plus Iceland, Liechtenstein, Norway, Switzerland; [GOV.UK](https://www.gov.uk/travel-to-eu-schengen-area) names all 29 |
| R5 | Cyprus is not in the 29. It has its own separate 90/180 count | **Confirmed; the idea file did not mention it** | Art 6(1a); GOV.UK |
| R6 | Ireland is outside, with its own rules | **Confirmed** | Commission. Not counted by this app |
| R7 | Days in the country that issued a residence permit or long-stay visa are left out | **Confirmed** | Art 6(2) |
| R8 | The permit holder's days in *other* Schengen countries still have a 90/180 limit | **Correction: a permit is not a blanket exemption** | [Norwegian immigration authority](https://udi.no/en/answer-pages/frequently-asked-questions-about-visitor-visa/i-have-a-residence-permit-in-a-schengen-country-but-i-am-going-to-visit-norway.-do-i-need-to-apply-for-a-visitor-visa). The Commission calculator page is worded more loosely |
| R9 | A short stay can start the day after a permit expires, without leaving | **Confirmed**, with a condition | Handbook. The traveller should ask the authorities *before* expiry to register the start of the short stay, or risks being treated as staying illegally |
| R10 | A short-stay visa may allow fewer than 90 days | **Confirmed** | Commission: if the sticker shows a shorter stay, "don't use this calculator" |
| R11 | Bilateral agreements can allow longer stays in one country | **Exists; details unconfirmed** | The handbook points to Art 20(2) of the Schengen Convention. [Luxembourg's page](https://guichet.public.lu/en/citoyens/immigration/visite/loisir/prolongation-court-sejour/prolongation-sejour-accord-bilateral.html) shows limits: named nationalities, private or business-meeting visits, stay only there (Benelux for some), leave through its airport |
| R12 | EES fully live at external borders since 10 April 2026 | **Confirmed** | [Commission](https://home-affairs.ec.europa.eu/news/entryexit-system-ees-fully-operational-2026-04-10_en) |
| R13 | No EU-level exemption for touring crew or truck drivers | **None found** as of 2026-12-25 | A [Council Presidency note, 18 March 2026](https://statewatch.org/wp-content/uploads/2026/06/7335-2026-Entry-Exit.pdf) proposed the line that no regulatory change would come "in the next months". Re-check before launch |

### 3.3 Unconfirmed points and their settings
Keep these in one file, `src/lib/rules/config.ts`, each with a comment pointing here. U2-U5 are typed settings with the default shown.

| # | Unconfirmed | Setting and default |
|---|---|---|
| U1 | Which time zone decides the date of a crossing near midnight. The Code only says "date of entry" and "date of exit" | No setting. We use the local calendar date where passport control happened, and say so beside date fields |
| U2 | Whether days covered by a bilateral agreement count towards later windows. The Commission's 2019 list (CELEX 52019XC0408(02)) could not be opened | `bilateralDaysCount: true`. Days still count; the result gets a "check" label |
| U3 | Whether permit-time days in other Schengen countries use up the short stay after the permit ends | `permitOtherCountryDays: 'count'` (careful choice). Alternative `'exclude'` |
| U4 | When Cyprus joins, and how earlier Cyprus days are treated then. The Commission said on 1 December 2026 that Cyprus is ready; the Council must still decide, and Cyprus is aiming for July 2027 ([Euronews](https://www.euronews.com/2026/12/01/eu-commission-gives-cyprus-green-light-to-join-schengen-area), [Cyprus Mail](https://cyprus-mail.com/2026/12/09/cyprus-targets-july-2027-for-full-schengen-membership)) | `cyprusJoins: null`. A planner may set a date as a what-if. Earlier Cyprus days stay in the Cyprus count |
| U5 | How EES treats a non-EU relative without a residence card. The handbook says days accompanying or joining an EU citizen are not counted; the Commission says such people are still registered in EES | `familyDaysExcluded: true`, always labelled "check" |
| U6 | Some EU visa-waiver agreements used "3 months in 6 months from first entry" (handbook: Bahamas, Brazil, Saint Kitts and Nevis, Mauritius, Seychelles). Some have since been amended; the current state of each was not confirmed | Person setting "Another rule applies": no green result |

The app must not present a U item as fact. A `/method` page lists sources, the check date and these open points.

### 3.4 Algorithm
**Dates.** A date is a plain calendar date, `YYYY-MM-DD`. Internally use whole day numbers (days since 1970-01-01, UTC arithmetic). Never use local-time `Date` methods, times, or 24-hour differences. "Today" is only a default input, taken from the workspace's IANA time zone; the engine never reads the clock. Earliest supported date: **2025-01-01**, when Bulgaria and Romania fully joined. Imports ending before that are skipped with a notice; ones that cross it are cut to start there. Results for days before 2025-06-29 are not shown, because their window reaches further back.

**Inputs per person.** Stays (country, from, to or open), exemptions, and settings. All ranges include both ends.

**Step 1: make day sets.** For each stay, take every date from `from` to `to`.
- Country in the Schengen list on that date, or `XS` (Schengen, country unknown): add to the **Schengen set**.
- `CY` before its join date: add to the **Cyprus set**.
- Anywhere else, including Ireland and the UK (`ZZ` = other, not Schengen): ignore.
- They are sets, so overlapping, nested or same-day stays never count a date twice.

**Step 2: take out exempt days** from the Schengen set, per country on each date:
- `eu_citizen`: every day in the exemption's dates.
- `residence_permit`, `long_stay_visa`: only days in the issuing country. If a day includes any other Schengen country (a travel day), it counts. `XS` always counts.
- `family_of_eu_citizen`: every day in the dates (U5).
- `bilateral_agreement`, `other_flag`: nothing is taken out. They only add a "check" label.
- Validity includes the last valid day. An exemption can have no end date only for `eu_citizen`.

**Step 3: count.** `used(d)` = dates in the Schengen set from `d - 179` to `d`, both included.

**Step 4: breaches.** A date `d` in the set is a breach when `used(d) > 90`. Day 90 is fine; day 91 is the first breach. Dates outside the set are never breaches. Run steps 3-4 separately on the Cyprus set.

**Longest stay from date E** (`maxStay`). Take stays before E, add E, E+1, ... and stop at the first date with `used > 90`. The answer is the number of days added and the last safe day; 0 if E itself fails.
- Do **not** calculate this as `90 - used(E)`. Old days drop out of the window during the stay. In E07 that shortcut gives 10 days; the right answer is 40.
- `protectLater: true` (default in the planner) also keeps later stays, and stops if the new days would turn any later date that was fine into a breach. Dates inside the new stay must always be 90 or less, even if they were breaches before.

**Earliest date someone can return for N days** (`earliestEntry`). From a start date, move forward one day at a time and return the first E where E to E+N-1 touches no existing stay and `maxStay(E) >= N`. Search up to 181 days past the later of the start date and the last stay. N is 1-90; reject others.

**Earliest shift for a job** (`earliestShift`). The same search for a list of day offsets instead of a solid block, because a job may have days outside Schengen. For a solid block it must equal `earliestEntry` with `protectLater`.

**Open stays** (no exit recorded). Count to the `asOf` date. Any result after `asOf` is **incomplete** and can never be green until an expected exit is entered.

**Planned and confirmed.** Stays are `actual`, `confirmed` or `planned`. The board counts all three by default; a switch leaves out `planned`. `actual` and `confirmed` always count.

**Jobs to days.** A job has ordered legs (country, from, to). Each leg becomes a stay. If two legs have empty days between them, the planner picks "stays in the previous country" (default, counts) or "leaves". Each assignment can have its own arrival and departure dates.

**Double booking** (two jobs on one date for one person) is a separate warning. One shared travel day at the edge is allowed. It does not change the count.

### 3.5 Result labels
| Label | When | Wording |
|---|---|---|
| Over | Any breach date on or after `asOf` | "Over 90 days from 1 Apr 2027" |
| Check | No breach from `asOf` on, but: a breach date before `asOf` ("Dates entered show more than 90 days before today"), a flag from U2/U5/U6 is used, there is an open stay, an estimated date, an unknown entry basis, or a visa that allows under 90 days | "Needs checking: ..." with the reason |
| Tight | **Spare days** are at or below the workspace margin (default 5) | "3 spare days" |
| Clear | None of the above | "Within 90 days on the dates entered" |

Two numbers, never mixed up:
- **Spare days** = 90 minus the highest `used(d)` on any day of stay from `asOf` on. It says how close the current plan gets to the limit. With no such days, the person is not Tight. If Cyprus days exist, use the lower of the two areas.
- **Can stay** = `maxStay` from a chosen date. It answers "if they enter on this date, how long can they stay?"

The order is Over, Check, Tight, Clear. If Over and Check both apply, show Over first and list the checks. Never write "legal", "allowed", "guaranteed" or "compliant". The margin changes only the label, never the count.

### 3.6 Worked examples
Calculated by a script, then matched by a second implementation written in another language and another method: no differences here or on 400 random cases (120 of them are in `rule-fuzz.json`). **They have not been run through the Commission's own calculator**; a person should do that before launch ([page](https://home-affairs.ec.europa.eu/policies/schengen/border-crossing/short-stay-calculator_en)).

E15 follows an example in the handbook (15 days alone, one month with an EU spouse, 75 days left); the handbook gives no dates, so these are ours. In the JSON, `maxStayFrom` and `earliestEntry` ignore stays on or after the entry date; the `ProtectLater` versions do not.

| ID | What it shows | Stays (first and last day) | Expected |
|---|---|---|---|
| E01 | Same-day trip counts as one day | FR 2027-03-10 to 2027-03-10 | 2027-03-10: 1 used<br>2027-09-05: 1 used<br>2027-09-06: 0 used<br>no breach |
| E02 | Entry day and exit day both count | DE 2027-03-01 to 2027-03-10 | 2027-03-01: 1 used<br>2027-03-10: 10 used<br>2027-03-11: 10 used<br>no breach |
| E03 | Exactly 90 days in a row is allowed | ES 2027-01-01 to 2027-03-31 | 2027-03-31: 90 used<br>no breach<br>longest stay from 2027-01-01: 90 days, last day 2027-03-31 |
| E04 | The 91st day is the first breach | ES 2027-01-01 to 2027-04-02 | 2027-03-31: 90 used<br>2027-04-01: 91 used<br>2027-04-02: 92 used<br>**breach 2027-04-01 to 2027-04-02** |
| E05 | After 90 days in, 90 full days out gives a fresh 90 | ES 2027-01-01 to 2027-03-31 | no breach<br>longest stay from 2027-06-29: 0 days<br>longest stay from 2027-06-30: 90 days, last day 2027-09-27<br>earliest entry for 1 day(s) from 2027-04-01: **2027-06-30**<br>earliest entry for 90 day(s) from 2027-04-01: **2027-06-30** |
| E06 | Returning one day too early breaches on the entry day | ES 2027-01-01 to 2027-03-31<br>IT 2027-06-29 to 2027-07-02 | 2027-06-29: 91 used<br>2027-06-30: 91 used<br>2027-07-02: 91 used<br>**breach 2027-06-29 to 2027-07-02** |
| E07 | Several trips add up; 90 minus days used is not the allowed stay | FR 2027-01-10 to 2027-02-08<br>DE 2027-03-01 to 2027-04-19 | 2027-04-19: 80 used<br>2027-07-01: 80 used<br>no breach<br>longest stay from 2027-04-25: 10 days, last day 2027-05-04<br>longest stay from 2027-07-01: 40 days, last day 2027-08-09<br>longest stay from 2027-07-09: 40 days, last day 2027-08-17<br>earliest entry for 14 day(s) from 2027-04-20: **2027-06-29** |
| E08 | Leave and return on the same day: the shared day counts once | FR 2027-05-01 to 2027-05-10<br>FR 2027-05-10 to 2027-05-19 | 2027-05-19: 19 used<br>no breach |
| E09 | Overlapping and nested records are merged, never added | DE 2027-05-01 to 2027-05-20<br>AT 2027-05-15 to 2027-05-25<br>AT 2027-05-17 to 2027-05-18 | 2027-05-25: 25 used<br>no breach |
| E10 | Tour with a UK leg: travel days count, days only in the UK do not | FR 2027-09-01 to 2027-09-05<br>GB 2027-09-05 to 2027-09-08<br>DE 2027-09-08 to 2027-09-12 | 2027-09-05: 5 used<br>2027-09-07: 5 used<br>2027-09-08: 6 used<br>2027-09-12: 10 used<br>no breach |
| E11 | Cyprus has its own separate count | GR 2027-02-01 to 2027-04-11<br>CY 2027-04-12 to 2027-05-31 | 2027-04-11: 70 used<br>2027-05-31: 70 used<br>Cyprus 2027-04-11: 0 used<br>Cyprus 2027-05-31: 50 used<br>no breach<br>longest stay from 2027-06-01: 20 days, last day 2027-06-20 |
| E12 | What-if: Cyprus join date set to 2027-07-01 (assumption, not law) | CY 2027-06-21 to 2027-07-10 | 2027-06-30: 0 used<br>2027-07-10: 10 used<br>Cyprus 2027-06-30: 10 used<br>Cyprus 2027-07-10: 10 used<br>no breach |
| E13 | Residence permit: days in the issuing country are left out, other Schengen days count | DE 2027-01-01 to 2027-04-30<br>FR 2027-04-30 to 2027-05-09<br>DE 2027-05-09 to 2027-06-30<br>*residence permit DE 2026-09-01 to 2027-08-31* | 2027-04-29: 0 used<br>2027-05-09: 10 used<br>2027-06-30: 10 used<br>no breach |
| E14 | Short stay starts the day after a permit expires | AT 2027-02-01 to 2027-08-15<br>*residence permit AT 2026-08-01 to 2027-07-31* | 2027-07-31: 0 used<br>2027-08-01: 1 used<br>2027-08-15: 15 used<br>no breach<br>longest stay from 2027-08-01: 90 days, last day 2027-10-29 |
| E15 | Handbook example: 15 days alone, a month with EU spouse, 75 days left | AT 2027-01-01 to 2027-01-15<br>PT 2027-01-16 to 2027-02-15<br>*with EU relative 2027-01-16 to 2027-02-15* | 2027-02-15: 15 used<br>no breach<br>longest stay from 2027-02-16: 75 days, last day 2027-05-01 |
| E16 | Leap day 2028 is an ordinary counted day | IT 2028-01-01 to 2028-03-31 | 2028-03-30: 90 used<br>2028-03-31: 91 used<br>**breach 2028-03-31**<br>longest stay from 2028-01-01: 90 days, last day 2028-03-30 |
| E17a | Confirmed trips only | NL 2027-02-01 to 2027-03-31 (confirmed)<br>BE 2027-04-15 to 2027-05-20 (planned)<br>*planned trips left out* | 2027-05-20: 59 used<br>no breach |
| E17b | Same person, planned trips included | NL 2027-02-01 to 2027-03-31 (confirmed)<br>BE 2027-04-15 to 2027-05-20 (planned) | 2027-05-14: 89 used<br>2027-05-15: 90 used<br>2027-05-16: 91 used<br>2027-05-20: 95 used<br>**breach 2027-05-16 to 2027-05-20** |
| E18 | A new trip can break a later trip already planned | SE 2027-06-01 to 2027-08-09 (confirmed) | no breach<br>longest stay from 2027-04-01: 90 days, last day 2027-06-29<br>same, protecting later trips, from 2027-04-01: 20 days, last day 2027-04-20<br>earliest entry for 30 day(s) from 2027-04-01, protecting later trips: **2027-11-08** |
| E19 | Bilateral agreement flag never changes the count | PL 2027-01-01 to 2027-04-05<br>*bilateral flag PL 2027-04-01 to 2027-04-30* | 2027-03-31: 90 used<br>2027-04-05: 95 used<br>**breach 2027-04-01 to 2027-04-05** |
| E20 | Open stay (no exit recorded), checked on 2027-03-20 | HR 2027-03-01 to (open) | 2027-03-20: 20 used<br>no breach<br>longest stay from 2027-03-01: 90 days, last day 2027-05-29 |
| E21 | Year end: the window ignores calendar years | NO 2026-11-15 to 2027-01-15<br>CH 2027-02-01 to 2027-03-05 | 2027-01-15: 62 used<br>2027-02-28: 90 used<br>2027-03-01: 91 used<br>2027-03-05: 95 used<br>**breach 2027-03-01 to 2027-03-05**<br>earliest entry for 5 day(s) from 2027-03-06: **2027-05-19** |
| E22 | Unknown Schengen country is counted even with a permit | XS 2027-03-01 to 2027-03-05<br>DE 2027-03-06 to 2027-03-15<br>*residence permit DE 2027-01-01 to 2027-12-31* | 2027-03-15: 5 used<br>no breach |

## 4. User stories and acceptance criteria

**S1 Free check.** A visitor enters trips and sees the first problem date.
- E04 dates give "Over 90 days from 1 Apr 2027". E03 dates give no breach.
- Trip dates are not sent to the server. A share link keeps them after `#` in the address.

**S2 Account.** A planner signs up with email and password, or opens the demo.
- Every record belongs to a workspace. Another workspace's id returns 404, for reads and writes.
- Demo data is marked "Demo" on every page and uses invented names.

**S3 Crew.** A planner adds a person: display name, role, entry basis (visa-free / short-stay visa / EU, EEA or Swiss citizen / another rule applies / not sure), optional exemptions.
- No field, import column or note prompt asks for passport number, nationality, date of birth or a document scan.
- An exemption needs type, start, and issuing country where relevant, plus the tick "I have checked this; Crew90 does not decide it".
- "Not sure" and "another rule applies" never give a Clear label.
- A short-stay visa can store its allowed days. Under 90 gives Check with "follow the visa sticker".

**S4 Travel history.** A planner adds past stays by form or CSV.
- CSV columns: `name, entry_date, exit_date, country, note`. A preview shows valid, skipped and rejected rows with reasons before anything is saved.
- ISO dates are read directly. For dates like 03/04/2027 the planner must choose day-first or month-first.
- Exit before entry is rejected. Overlaps are shown but can be saved, since days count once.
- Each stay records where the date came from: passport stamp, EES check, ticket, traveller confirmed, estimate. Estimates give Check.

**S5 Board.** People down, dates across.
- The exact breach dates are marked, with a text or icon as well as colour. Selecting a date opens the day-by-day count: window start and end, days used, and which trips they came from.
- Changing a job's dates updates the labels without a page reload.
- 60 people over 12 months stays usable; engine time for that is under 300 ms in a test.
- On a phone it becomes a list of people with labels and first problem dates.

**S6 Jobs.** A planner creates a job with legs and role needs, and assigns people.
- E10 as a job gives 10 Schengen days.
- An assignment that causes a breach is saved but marked at once, with the first date.

**S7 Fixes.** For a person who is Over, the app offers:
- replacements with the same role, not double booked, and with no new breach on any date, most spare days (with this job included) first;
- the last safe exit date, from `maxStay`;
- the earliest date this person, or the whole crew, could do the job.
- "Swap" or "Move job" applies the change, and every label is recalculated by the engine. If nothing fits, the app says so.

**S8 Scenarios.** A planner copies the plan, changes the copy, and compares.
- Changing a copy never changes the live plan. The comparison shows people over, total breach days and days used per person.
- "Make this the live plan" asks first and keeps the old plan as a copy.

**S9 Outputs.**
- One-page crew plan (print view), personal day statement, crew CSV, and `.ics` file with "Must leave by" all-day events.
- An all-day event on 31 March has `DTSTART;VALUE=DATE:20270331` and `DTEND;VALUE=DATE:20270401`.
- Every output shows the date made, "based on dates entered", and the notices in section 5.

**S10 Personal link.** A traveller opens a link, sees only their own stays and assignments, and confirms or suggests a correction.
- The planner accepts or declines corrections; nothing changes before that.
- Links last 30 days by default, can be cancelled, and are stored only as a hash. An expired or cancelled link shows the same plain page as a wrong one.

**S11 Privacy.** A planner can download or permanently delete one person or the whole workspace. The app points out stays that ended over 12 months ago, which no longer affect the count, and offers to delete them.

## 5. Notices the app must carry
Next to results, not only in the footer. Suggested text:
- **Border officers decide.** "Crew90 counts the dates you enter. Border officers decide who may enter and for how long, using official records that may differ from yours."
- **Staying is not working.** "Having days left does not give anyone the right to work. Check work permits separately for each country."
- **Check the official record.** Link to the Commission calculator and to the EU's [Check how long you can stay](https://travel-europe.europa.eu/ees/check-how-long-you-can-stay) tool. [Which?](https://www.which.co.uk/news/article/check-ees-status-online-a9ofH8w3kSwi) reports that the EU tool asks for a passport number and leaves out visits before 10 April 2026, so say the traveller should use it themselves and should not send the planner their passport number. We could not open the tool to confirm this.
- **Keep proof.** Records can be wrong: in a [case reported in November 2026](https://trans.info/en/68-days-according-to-the-company-92-according-to-the-authorities-the-lorry-driver-has-been-banned-from-entering-the-schengen-area-for-a-year-517288) a company counted 68 days for a driver and the authorities counted 92. Suggest keeping tickets and boarding passes.
- **Exemptions are the user's.** "You added this exemption. Crew90 has not checked it."

## 6. Out of scope
Visa, work-permit, tax or social security advice; booking; connections to border systems; storing passport details or scans; Ireland's rules; working out exemptions from nationality; payments (prices are shown as planned, with no checkout); email sending (links are copied by the planner); multiple planners per workspace; offline use.

## 7. Success measures
- All cases in both JSON files pass.
- A new user reaches a first conflict in the demo within two clicks of the landing page.
- The core workflow works on a 390 px wide screen.
