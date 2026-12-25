# Crew90

Plan European jobs for a whole non-EU crew. See, before booking, who runs out of Schengen days, on which date, and who can go instead.

## Run it

Needs Node 22 or newer and pnpm.

```sh
pnpm install
pnpm dev        # http://localhost:3102
```

No `.env` file is needed. `.env.example` lists the two optional settings.

## Check it

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

Requirements are in `docs/PRD.md`. The build plan, with progress ticks, is in `docs/PLAN.md`.
