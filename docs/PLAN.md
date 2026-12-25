# Crew90: build plan

Read `PRD.md` first. Section 3 is the specification for the engine. If code and `rule-examples.json` disagree, the code is wrong; do not edit the JSON to make a test pass.

## 1. Stack
Next.js App Router, TypeScript strict, Tailwind, SQLite with Drizzle, Zod, Vitest, pnpm.

- **SQLite driver: `@libsql/client` with a local file** (`drizzle-orm/libsql`). This is the one change to the usual choice: it ships ready-made binaries, so install does not depend on pnpm approving a native build, as `better-sqlite3` can.
- **Fonts: `@fontsource` packages**, not Google Fonts at build time, so it builds offline.
- **No PDF, calendar, date or drag-and-drop library.** Use a print stylesheet, a small `.ics` writer, whole day numbers, and date fields plus "earlier/later" buttons.
- `pnpm install && pnpm dev` must work with no `.env`. `dev` runs `tsx scripts/setup.ts && next dev -p 3102`; setup creates the folder, runs migrations, and seeds only an empty database. `start` also uses port 3102.
- Env, all optional: `DATABASE_URL` (default `file:./data/crew90.db`), `APP_URL` (default `http://localhost:3102`). Nothing else.
- Current Next.js versions have no `next lint` command (run ESLint directly) and `params`, `cookies()` and `headers()` are async.

## 2. Structure
```
src/lib/rules/        PURE: no React, database, clock, network or env
  dates.ts            parseDay, formatDay, addDays, eachDay
  countries.ts        29 countries + CY, IE, GB, ZZ, XS; name, area, in force from, source, checked on
  config.ts           LIMIT 90, WINDOW 180, settings U2-U5 with defaults
  presence.ts         stays + exemptions -> Schengen set, Cyprus set, excluded days, check reasons
  count.ts            used, breaches, breach ranges, windowDetail
  plan.ts             maxStay, earliestEntry, earliestShift, doubleBookings
  status.ts           over / check / tight / clear, with reasons
  fixes.ts            replacements, lastSafeExit, earliest job dates
  index.ts            public functions only
src/lib/              db, auth, csv, ics, jobs-to-stays, evaluate-plan (loads data, calls rules)
src/app/              pages, server actions, route handlers
tests/rules, tests/app
```
Only `rules/` may contain 90, 180 or window arithmetic. Pages show what the engine returns and never recalculate. Add an ESLint import restriction so `rules/` cannot import from outside itself.

**Main types**
```ts
type Day = number; // days since 1970-01-01
type Stay = { id: string; country: CountryCode; from: string; to: string | null;
  status: 'actual' | 'confirmed' | 'planned'; estimated?: boolean };
type Exemption = { id: string; type: 'eu_citizen' | 'residence_permit' | 'long_stay_visa'
  | 'family_of_eu_citizen' | 'bilateral_agreement' | 'other_flag';
  country?: CountryCode; from: string; to: string | null };
type PersonInput = { entryBasis: 'visa_free' | 'short_stay_visa' | 'eu_citizen' | 'other_rule' | 'unknown';
  visaDays?: number; stays: Stay[]; exemptions: Exemption[] };
evaluatePerson(input, { asOf, include: 'all' | 'confirmed', config, margin }): PersonResult
```
`PersonResult`: label, reasons, first breach, breach ranges, spare days, and per-area (Schengen, Cyprus) counts, plus `windowDetail(date)` listing the days used by each stay. `entryBasis: 'eu_citizen'` means every day is exempt.

**Speed.** Turn the day set into a 0/1 array with running totals, so `used(d)` is one subtraction.

## 3. Data model
Text ids (random, 128 bits), ISO date strings, `created_at` on all tables. Foreign keys on, with cascade delete; test it, since SQLite leaves them off unless enabled on the connection.

| Table | Main columns |
|---|---|
| users | email (unique, lower case), password_hash (scrypt with salt) |
| sessions | token_hash, user_id, expires_at |
| login_attempts | key_hash, count, window_start |
| workspaces | owner_id, name, time_zone, margin (default 5), rule_config (JSON checked by Zod), is_demo |
| roles | workspace_id, name |
| people | workspace_id, display_name, role_id, entry_basis, visa_days, archived_at |
| exemptions | person_id, type, country, from, to, acknowledged_at |
| stays | person_id, country, from, to (null = open), source, estimated, note, from_assignment_id |
| scenarios | workspace_id, name, is_live (one per workspace), copied_from_id |
| jobs | scenario_id, name, status (planned/confirmed), note |
| job_legs | job_id, position, country, from, to, gap_before (stays/leaves) |
| job_needs | job_id, role_id, quantity |
| assignments | job_id, person_id, arrive, depart (null = whole job), done_at |
| personal_links | person_id, token_hash, expires_at, revoked_at, last_opened_at |
| corrections | person_id, stay_id or assignment_id, kind (confirm/change/add/remove), proposed (JSON), status, decided_at |

**Past stays belong to the person, plans belong to a scenario.** When a job is over, "Record actual dates" creates stays and sets `done_at`; the engine then ignores that assignment's planned days, so a corrected shorter trip is not hidden by the plan. Copying a scenario copies jobs, legs, needs and assignments, including `done_at`.

## 4. Pages and routes

| Path | Purpose |
|---|---|
| `/` | Landing page with a working mini board, the free check, planned prices marked "planned pricing, no checkout yet" |
| `/check` | Free single-person check, all in the browser |
| `/method` | How days are counted, sources, check date, open points U1-U6 |
| `/privacy` | What is stored and how to delete it |
| `/signup`, `/login` | Account; "Open the demo" creates a private demo workspace |
| `/app` | Board (home) |
| `/app/people`, `/app/people/[id]` | Crew; one person's dates, day count and exemptions |
| `/app/import` | CSV preview and import |
| `/app/jobs/[id]` | Legs, needs, assignments, fixes |
| `/app/scenarios` | Copy and compare |
| `/app/review` | Corrections from travellers |
| `/app/settings` | Time zone, margin, what-if Cyprus date, export, delete |
| `/app/print/plan`, `/app/print/person/[id]` | Print pages |
| `/app/export/plan.csv`, `/app/export/plan.ics`, `/app/export/workspace.json` | Downloads |
| `/me/[token]` | Traveller page |

Use server actions for changes. Every action: find session -> check input with Zod -> load the record *through* its workspace -> act. One helper does the ownership step; tests try it with a second workspace. Check `Origin` on any POST route handler.

`/me/[token]`: `noindex`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`. It shows no other person's name.

CSV downloads: put `'` before cells starting with `=`, `+`, `-`, `@`, tab or carriage return.

## 5. Design direction
The user is a tour manager at a loading dock or in an airport queue. It should feel like a good route sheet: dense, dated, readable at arm's length. No stock travel photos, globes, planes or passport pictures.

- **The one memorable thing: the sliding window.** Selecting a date on the board draws a bracket over the 180 days behind it, with days used at one end. Moving the date moves the bracket, and old trips visibly drop out. The landing page uses the real component with labelled example data.
- **Type:** Barlow Condensed (600) for dates, headings and counts; Barlow (400/500) for text. Tabular figures everywhere. 15 px minimum text on the board, 16 px in forms.
- **Colour:** page `#EDF1F0`, panels `#FFFFFF`, ink `#14211D`, quiet text `#51605B`, lines `#C9D3D0`, main action `#0B5C5A`. Labels: clear `#2B7A78`, tight `#E3A008` with ink text, over `#B92D1C`, check `#5B4A9C`. Check contrast (4.5:1 for text).
- **Never colour alone:** over has diagonal hatching and a cross, check a dotted outline and "?", tight shows the spare days, clear is plain.
- **Layout:** square-cornered board, month and week ruler fixed at the top, names fixed at the left, details in a right-hand panel. On phones: a person list with label and first problem date, then a vertical day list. No card grid on the home screen.
- **Tone:** short and factual. "Mira goes over on 16 May." No jokes about borders, no alarm words, no legal promises.
- **Empty states** say the next step: "No crew yet. Add a person or import a CSV." Errors say what to fix.
- Keyboard use, visible focus, labelled fields, and reduced motion respected.

## 6. Demo data
Invented company "Northlight Rigging (demo)", 12 invented people, 4 roles, about 6 past trips each, and 4 jobs including one with a UK leg. **Dates are relative to the day of seeding**, so the demo does not go stale. It must include one person over partway through a job, one suitable replacement, one tight, one with a German residence permit working in France, one open stay, and one person with separate Cyprus days. A test runs the seed through the engine for three different "today" dates and checks those outcomes.

## 7. Features
One feature = one commit and push. Every feature includes its validation, empty and error states, phone layout and tests.

- [x] **F1 Project base.** App, strict TypeScript, Tailwind, ESLint, Vitest, fonts and colours, base layout, scripts, `.env.example`, `.gitignore` (data and env files), README start. *Done when* a clean clone runs on 3102 and typecheck, lint, test and build pass.
- [x] **F2 Rule engine: dates, countries, counting.** `dates`, `countries`, `config`, `presence`, `count`. *Done when* all `count`, `cyprusCount`, breach, `totalCountedDays` and `excludedDays` values in both JSON files pass; there are exactly 29 Schengen countries; tests pass under `TZ=Pacific/Auckland`, `America/Los_Angeles` and `UTC`; invalid dates such as 2027-02-29 are rejected.
- [x] **F3 Rule engine: planning and labels.** `plan`, `status`. *Done when* all `maxStay` and `earliestEntry` values in both files pass, plus these property tests on random data: a slow day-by-day count equals the fast one; adding a day never lowers any count; order and duplicates of stays do not matter; staying one day past `maxStay` always breaches or breaks a later day; the day before `earliestEntry` always fails; `earliestShift` of a solid block equals `earliestEntry` with later trips protected; the longest unbroken stay is never above 90. Every row in PRD 3.5 has a test.
- [x] **F4 Free check and method page.** `/check` with trips, exemptions, first problem date, day-by-day count and share link after `#`; `/method`; the shared notices from PRD 5. *Done when* E03, E04 and E07 can be repeated on screen and no trip data appears in a network request.
- [x] **F5 Database, accounts, workspace.** Schema, migrations, setup script, sign-up, login, logout, login limit, ownership helper, settings. *Done when* second-workspace tests return 404 and changing the margin changes labels only.
- [x] **F6 Crew and exemptions.** People, roles, entry basis, exemptions with the tick. *Done when* E13 and E14 work through saved records and no passport, nationality or birth-date field exists.
- [x] **F7 Travel history and CSV import.** Form, open stays, sources, preview, date-order choice, overlap notes, person page with day count. *Done when* a mixed file saves only valid rows, re-importing the same file adds nothing, and 5 MB or 5,000 rows is the limit with a clear error.
- [x] **F8 Jobs, legs and assignments.** Legs, gaps, role needs, own arrival and departure, double-booking warning, "Record actual dates". *Done when* E10 as a job gives 10 days, a "stays" gap counts, and actual dates replace planned ones.
- [x] **F9 Planning board.** Grid, labels, sliding window bracket, details panel, planned/confirmed switch, phone list. *Done when* changing a job updates labels at once and the 60-person, 12-month engine test is under 300 ms.
- [x] **F10 Demo workspace.** Seed from section 6 and "Open the demo". *Done when* the seed tests pass and each visitor gets a separate workspace. Delete demo workspaces older than 7 days when a new one is made.
- [x] **F11 Fix finder.** Replacements, last safe exit, earliest dates for one person or the crew, apply buttons. *Done when* the demo conflict is cleared by a swap, no suggestion creates a new breach on any date (random test), and "nothing fits" is shown when true.
- [x] **F12 Scenarios.** Copy, edit, compare, make live. *Done when* tests show the live plan is unchanged by edits to a copy.
- [x] **F13 Personal links and corrections.** Create, copy, cancel, traveller page, review page. *Done when* a traveller cannot see another person, and expired, cancelled and wrong links look the same.
- [x] **F14 Outputs and privacy.** Print pages, CSV, `.ics`, workspace export, delete person and workspace, old-stay clean-up. *Done when* the `.ics` end date is the next day, long lines are folded, CSV cells are made safe, and deleting leaves no rows behind.
- [x] **F15 Landing page and finish.** Landing page, privacy page, 404 and error pages, accessibility and 390 px pass, full README. *Done when* a clean install, build, all tests and the whole core workflow in the running app have been checked.

If time runs short, cut in this order: scenario "make live", whole-crew date search, workspace JSON export. Never cut F2, F3, the notices or ownership checks.

## 8. Watch list
1. `90 - used` is not the days someone can stay (E07). For "how long can they stay from this date", always use `maxStay`. "Spare days" is a different number, defined in PRD 3.5. Do not use the phrase "days left" in the app.
2. A residence permit covers its issuing country only (E13).
3. Cyprus is a separate count, not zero (E11).
4. `new Date('2027-03-01')` is UTC but local getters shift it. Use the engine's date functions in the interface too.
5. A date can be fine when looked at alone and still break a later trip (E18). The planner protects later trips by default.
6. Do not turn "Check" into green to tidy the screen.
7. README: say what the product does not decide, that examples have not been compared with the Commission's calculator, and to re-check U1-U6 and R13 before launch.
8. No invented customers, testimonials or usage numbers.

## 9. Changes from plan
- **"Touches no existing stay" (PRD 3.4) means counted days.** The JSON cases F0 and F78 only pass when a search may cross Cyprus days or days a permit leaves out. The engine follows the JSON by default. The app itself passes `avoidAllStays`, so it never suggests a job on a day someone is in the UK, in Cyprus or on another trip.
- **Settings that differ from the careful default give "Check".** PRD 3.5 lists U2, U5 and U6. A what-if Cyprus date (U4) and `permitOtherCountryDays: 'exclude'` (U3) also rely on something unconfirmed, so a result that uses them is "Check". With the defaults, U3 and U4 do not add a label.
- **A short-stay visa with no days entered gives "Check"** until the number on the sticker is typed in.
- **Exemptions also apply to the separate Cyprus count** (EU citizens, and permits issued by Cyprus). Art 6(2) makes no difference between the two counts, and no JSON case covers it.
- **"Must leave by"** is worked out for each unbroken run of counted days: the last day that stays within the limit with later trips still possible, if no other dates change. Someone with an open check gets "(check first)" in the calendar title.
- **Traveller links.** One working link per person; a new one replaces the old. The page shows no day count and no notes, has no free-text field, and lists only trips from the last 365 days.
- **No prices are shown anywhere.** The plan asked for "planned pricing" on the landing page; the brief for the build said no prices.
- **Browser tests are part of the repository.** `pnpm test:e2e` builds the app and runs the core workflow, width checks and accessibility checks. The plan only asked for a manual pass.
