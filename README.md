# Crew90

Plan European jobs for a whole non-EU crew. See, before booking, who runs out of Schengen days, on which date, and who can go instead.

Non-EU visitors may stay in the Schengen area for 90 days in any 180-day period, looking back 180 days from every day of the stay. That is easy to get wrong for one person and very easy to get wrong for twelve. Crew90 counts past trips and planned jobs together, marks the first day each person goes over, and works out which changes would fix it.

**It is a planning aid, not legal advice.** Read [What it does not decide](#what-it-does-not-decide) and [Unconfirmed rules](#unconfirmed-rules) before you rely on it.

## Run it

Needs Node 22 or newer and pnpm.

```sh
pnpm install
pnpm dev        # http://localhost:3102
```

The database is a local SQLite file, `data/crew90.db`, created on the first start. For the production build:

```sh
pnpm build
pnpm start      # http://localhost:3102
```

No `.env` file is needed. Two optional settings are in `.env.example`:

| Setting | Default | What it does |
|---|---|---|
| `DATABASE_URL` | `file:./data/crew90.db` | Where the database is |
| `APP_URL` | `http://localhost:3102` | Public address, used in personal links. With `https://`, cookies are marked secure |

**Demo:** press "Open the demo" on the first page. It needs no login and makes a fresh workspace of 12 invented people with one conflict to solve. The free check for one person is at `/check` and the dates stay in the browser.

## What is in it

- **Planning board.** Everyone's past trips and jobs on one time line, with the first day over 90, a sliding 180-day window, and a details panel that lists every counted day range.
- **Fixes.** Who can go instead, the last safe exit day, and the earliest dates that work for one person or the whole job. Each suggestion protects later jobs too.
- **What-if copies.** Try a change without touching the live plan, compare, then make it live.
- **Crew records.** People, entry basis, dated exemptions, travel history by hand or from a CSV file.
- **Personal links.** A traveller confirms or corrects their own dates without an account. The planner accepts or rejects.
- **Outputs.** Print sheets, CSV, calendar file, a full download of the workspace, and delete.

## What it does not decide

- **Border officers decide** who may enter and for how long, using official records that may differ from the dates you entered. Check the official record as well.
- **Staying is not working.** Days that remain under the 90-day limit do not give anyone the right to work. Work permits are separate for each country.
- **Exemptions are typed in by the planner.** Crew90 does not check them. A residence permit or long-stay visa covers only the country that issued it.
- **Ireland is not counted.** Cyprus has its own separate 90/180 count until it joins.
- It never asks for passport numbers, nationalities or dates of birth, so it cannot tell you which rule applies to someone.

## Unconfirmed rules

The rules were checked against published sources on 25 December 2026. The sources are listed on the `/method` page and in `docs/PRD.md`, section 3. These points could not be confirmed. Re-check all of them before using Crew90 for real travel.

| # | Not confirmed | What Crew90 does |
|---|---|---|
| U1 | Which time zone decides the date of a border crossing near midnight | Uses the local calendar date at passport control |
| U2 | Whether days under a bilateral agreement count towards later windows | Counts them, and marks the result "Check" |
| U3 | Whether days in other Schengen countries during a residence permit still count after the permit ends | Counts them. There is a setting to leave them out, which marks results "Check" |
| U4 | When Cyprus joins the Schengen area, and how earlier Cyprus days are treated then | Counts Cyprus separately. A planner can set a date as a what-if, which marks results "Check" |
| U5 | How border systems treat a non-EU relative of an EU citizen who has no residence card | Leaves the marked days out, and marks the result "Check" |
| U6 | Whether some older visa-waiver agreements still use "3 months in 6 months" (the handbook names the Bahamas, Brazil, Saint Kitts and Nevis, Mauritius and the Seychelles) | "Another rule applies" on a person. They never get a clear result |

No EU-level exemption for touring crew or lorry drivers was found on that date (R13 in the requirements). One may have been agreed since.

**The worked examples in `docs/rule-examples.json` and `docs/rule-fuzz.json` have not been compared with the European Commission's own [short-stay calculator](https://home-affairs.ec.europa.eu/policies/schengen/border-crossing/short-stay-calculator_en).** They were worked out from the text of the regulation, so passing tests show that the code matches that reading, not that the authorities would agree.

## Check it

```sh
pnpm check       # types, lint and unit tests
pnpm test:e2e    # browser tests against a production build; stop `pnpm dev` first
```

The browser tests need Chromium once: `pnpm exec playwright install chromium`. They use port 3102 and their own database, `data/e2e.db`. They go through the main workflow, check every main page at 1440 and 390 px wide, and run automatic accessibility checks. Those checks find only some problems. Nobody has tested the app with a screen reader.

## How it is built

Next.js, React, TypeScript, Tailwind CSS, Drizzle and SQLite (libSQL).

- `src/lib/rules/` does all the date counting. It takes plain values, never reads the clock and imports nothing from the rest of the app. A lint rule stops other files from doing their own 90 and 180 day sums.
- `src/lib/services/` reads and writes the database. Every query is limited to the signed-in workspace.
- `docs/PRD.md` has the requirements and `docs/PLAN.md` the build plan with changes.

## Before you put it online

- Use `https://` and set `APP_URL` to the public address.
- Put the database on storage that survives restarts and arrange backups. The app does not make any.
- The database holds people's travel dates and is not encrypted by the app. Say on the privacy page who runs the server and how to reach them.
- There is no email sending, and no way to change or reset a password. A planner who forgets it loses access. Personal links are copied and sent by the planner.
- Have someone qualified review the counting rules and the open points above.
