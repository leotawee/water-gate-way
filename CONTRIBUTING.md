# Contributing

Two people push to this repository. These rules keep `main` deployable.

## Where work happens

- This is the working repo; its `main` is what production runs. Once a merge's CI run is green, the droplet deploys it within about 5 minutes ([deploy/pull/README.md](deploy/pull/README.md)). A merge is a deploy: merge deliberately.
- The repo is a fork of `XpkungZaza/water-gate-way`, but all current work happens here. Branch and open pull requests in this repo.

## Setup

- Node `24.24.0` is what CI and the droplet run (`NODE_VERSION` in [.github/workflows/ci.yml](.github/workflows/ci.yml)). `scripts/create-user.ts` needs Node 22.6+, which this covers.
- npm only: `npm ci` installs exactly `package-lock.json`. Never add a second lockfile.
- `cp .env.example .env.local`. Real values never go in git; `.env*`, `go2rtc.yaml` and `mqtt-bridge.service` are ignored for that reason.
- Database: apply `db/migrations/*.sql` in numeric order to a local Postgres. [First-time setup](README.md#first-time-setup) covers roles and grants.
- `npm run dev` starts the dashboard; `node scripts/create-user.ts <email> <role>` creates the first local account.

## Branch, commit, pull request

1. Branch off a fresh `main` as `feat/<topic>`, `fix/<topic>`, `ui/<topic>` or `docs/<topic>`. Never commit on `main`.
2. Subject line: `type(scope): what changed` (`feat`, `fix`, `docs`, `ci`, `deps`, `ui`), as in `git log`.
3. Run the CI gates before opening the PR:

   ```bash
   npm run build && npm run typecheck && npm run lint && npm test
   npm audit --audit-level=high
   ```

4. Open the PR against `main`: title = commit subject, body = what changed and why (a screenshot for UI changes).
5. Merge only when all five checks are green: Build, Typecheck, Lint, Test, Dependency audit. `main` is not locked, so nothing enforces this; it is the rule anyway, because a merge deploys. No approval is needed: merge your own PR by hand, with a merge commit (auto-merge is off). If CI itself is broken, tell the other person before merging a red run. Review each other's PRs when it helps.

## Easy to miss

- **Migrations are applied by hand, never by the deployer.** A PR that adds or needs a `db/migrations/00N_*.sql` says so, so the owner can apply it to production before the code merges.
- **A red `main` ships nothing.** The droplet deploys only successful `main` runs; fix forward with a PR. A newly published advisory can turn Dependency audit red on an unchanged `main` — fix it with a `deps:` PR.
- Tests are vitest in a Node environment (`src/**/*.test.ts`, `tests/**/*.test.ts`); there is no DOM, so components are not render-tested.
- Decisions live in `docs/adr/` and `docs/threat-models/`; add one when a change deserves it.
- Agents follow [AGENTS.md](AGENTS.md) and the same rules: an agent never pushes to `main`.
