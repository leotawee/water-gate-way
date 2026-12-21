# 2026-12-22 — Two contributors: workflow rules in the repo (`main` stays unlocked)

## [01:06] Investigation

- **Action:** `git status`; read-only `gh` queries on both repos (`leotawee/water-gate-way`, `XpkungZaza/water-gate-way`); `git show origin/main:…` for `ci.yml`, `README.md`, `AGENTS.md`, `CLAUDE.md`, the migrations and `scripts/create-user.ts`; read Next's `generate-agent-files.js`; read turn 16 of the previous session.
- **Why:** the request repeats the one the 00:59 session asked, whose confirmation form was cancelled, so every fact had to be re-checked live before designing anything. The checkout is 74 commits behind `origin/main`, so everything was read from the ref, not from disk.
- **Result:** the working repo is the fork (203 ahead of upstream, 0 behind; production deploys from its `main`). Collaborators: `leotawee` (admin), `kakaofull35-netizen` (write, 0 commits). `main` is unprotected (classic protection answers "Branch not protected", no rulesets), auto-merge is off, the Actions token is read-only. CI already runs Build, Typecheck, Lint, Test and Dependency audit on every PR. No `CONTRIBUTING.md`; `AGENTS.md` held only the two Next.js-managed blocks. README still said `/register` is open (it 404s since ADR-001) and listed only migration 001 (there are 001–007).
- **Rejected (mini-ADR):** working through upstream `XpkungZaza/water-gate-way` — its two open PRs (#1, #2) date from October/November with failing Vercel checks and the fork is 203 commits ahead; both people already have write access to the fork, so branches and PRs stay there.
- **Rejected (mini-ADR):** `.nvmrc` at `20.20.2` — `scripts/create-user.ts` imports `.ts` directly and README says it needs Node ≥ 22.6, so a pin would contradict the first script a new contributor runs. `CONTRIBUTING.md` states both versions instead.
- **Lesson:** 📌 GENERAL: inside a fork `gh` resolves to `upstream` before `origin` — a "no protection, READ permission" answer can describe the wrong repository. Name the repository explicitly (`-R owner/repo`, `repos/owner/repo/…`).

## [01:16] Docs

- **Action:** `git worktree add -b docs/two-contributor-workflow /tmp/wgw-collab origin/main`; new `CONTRIBUTING.md`; `README.md` (link under Documentation, step 1 = every migration in order, step 4 = self sign-up closed); `AGENTS.md` (section "Working in this repo" after `<!-- END:nextjs-agent-upgrade -->`).
- **Why:** the rules existed only in Leo's private global file, so contributor 2 and their agent saw none of them. README is where a human starts and `AGENTS.md` is where an agent starts (`CLAUDE.md` imports it). The new section sits outside the managed markers because `upsertManagedBlock` replaces only the text between them.
- **Result:** three files, +9 −2 plus the new file. Static check: 13/13 referenced paths exist or are ignored by design, 16/16 relative links resolve, the five check names equal the `name:` values in `ci.yml`, the four npm scripts exist, one lockfile. Markdown is outside ESLint's scope, so the PR's CI run is the only automated check.
- **Mistake:** the first read of `ci.yml` stopped at line 170 and missed the `deploy` job; caught when the verification printed seven job names instead of six. A `sed` using `#` as delimiter also failed on the `#` in "pull request #N", so the first branch-prefix tally was wrong.
- **Lesson:** when a summary counts things (jobs, checks, migrations), compare the count with the file's real length before writing it down.

## [01:26] Decision

- **Action:** one form — the rule for `main` (three options) and the Hard-Stop steps (commit/push/PR, protection, merge, cleanup).
- **Why:** locking `main` changes Leo's own flow (six direct pushes to `main` between 5 and 8 December), so it was his call; a push and a repo setting each need a yes.
- **Result:** Leo chose **no lock** — the rules stay documentation-enforced. Authorized: commit, push, PR. Not authorized: merge. The form's "apply branch protection" box came back ticked although it is undefined under "no lock"; it was the preselected default, so it was not applied — applying it would contradict the explicit answer. `CONTRIBUTING.md` reworded: "merge only when green" instead of "accepts only when green", and the Settings escape hatch removed.
- **Rejected (mini-ADR):** asking again which of the two he meant. The radio answer is explicit and the checkbox was the default; one sentence from him applies protection later if that was the intent.
- **Lesson:** 📌 GENERAL: never preselect an authorization checkbox that depends on another answer — a preselected default reads as approval.

## Summary

- Changed: `CONTRIBUTING.md` (new), `README.md`, `AGENTS.md`, this log — committed on `docs/two-contributor-workflow`.
- Unchanged: every GitHub setting (`main` stays unlocked, by Leo's decision), `ci.yml`, `package.json`, the main checkout and its pending `CameraGrid.tsx` edit.
- Remaining: Leo pushes the branch (the agent's `git push` is blocked by tool policy) → agent opens the PR → Leo merges after CI is green.
- Key decisions: shared-branch model inside the fork; no `.nvmrc`; `main` unlocked by Leo's call on 2026-12-22 — the five green checks are a written rule, not an enforced one.
- Top 3 lessons this session:
  1. 📌 GENERAL: in a fork, `gh` resolves to `upstream` before `origin`; name the repository in every query.
  2. 📌 GENERAL: a preselected authorization checkbox that depends on another answer is a false approval waiting to happen.
  3. Count the jobs, checks and migrations against the file's real length before writing the number down.
- Mistakes and dead ends (do not hide these): the first `ci.yml` read stopped at line 170 and missed the `deploy` job; a `sed` with `#` as delimiter broke on "pull request #N"; `.nvmrc` was drafted in the plan and rejected after reading `create-user.ts`; the previous session's identical request ended in a cancelled form, so this session did the reversible work first and asked once.
