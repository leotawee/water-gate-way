# 2026-12-04 — Multi-device (multi-gate) refactor

Council (Orion/Luna/Atlas) decided: canonical topics `stm32/{gateId}/status|cmd`, gate-1 keeps
legacy aliases (`stm32/status/all`, `stm32/cmd`, `water/gate/person`), one MQTT connection with
`Map<gateId, GateState>`, cameras stay in code (`CAMERAS_BY_GATE`), ship order ACL → app → Pi.

## [00:40] Topic mapping module

- **Action:** new `src/lib/telemetry/topics.ts`
- **Why:** single place that knows legacy↔canonical mapping; broker + control both import it.
- **Result:** done.
- **Lesson:** put the compatibility mapping in one module, not scattered through callers.

## [00:45] broker.ts per-gate rewrite

- **Action:** rewrote `src/lib/telemetry/broker.ts` — `Map<gateId, GateState>`, wildcard
  sub `stm32/+/status` + legacy topics, `subscribeStatus(gateId, listener)`.
- **Result:** done. Style rules made me switch `publish()` to `Promise.withResolvers`, then an
  advisory reverted it: prod image is node:20.20.2 (Dockerfile) which has no withResolvers.
- **Lesson:** 📌 GENERAL: check the runtime version before adopting newer JS builtins; tsconfig
  `lib: esnext` makes typecheck blind to runtime availability.

## [00:52] control / SSE / water-level / cameras

- **Action:** `forwardCommand(gateId, cmd)` (gate-1 → legacy `stm32/cmd`); `/api/control` now
  requires body `{gate, command}`, resolves the gate from DB (`has_device` required) before
  publishing — wrong gate id can never command another cabinet; audit row carries `gate_id`
  (new migration `db/migrations/005_multi_device.sql`, **not yet applied** — apply before deploy).
  SSE + water-level + CSV download accept `?gate=` (default gate-1, old URLs keep working).
  Cameras: `CAMERAS_BY_GATE` + global `ALL_CAMERAS` allowlist; gate-2 streams `gate2-office*`
  (must exist in that Pi's go2rtc.yml).
- **Result:** done.
- **Lesson:** gate→topic resolution must whitelist from the DB; never fall through by index.

## [01:00] MISTAKE: overwrote a tracked test file

- **Action:** `write` to `src/app/api/camera/stream/route.test.ts` replaced an existing 266-line
  suite (slot/limit coverage) with my new one — a Hard Stop violation.
- **Fix:** restored via `git show HEAD:…` (git checkout is blocked by policy), appended only the
  new prototype-key regression describe block.
- **Lesson:** always `git status`/`ls` before `write`; `write` is whole-file replacement.

## [01:02] Security regressions caught in review

- **Action:** `ALLOWED[src]` bare index on a `Object.fromEntries` Record let `?src=constructor`
  pass via Object.prototype → fixed with `Object.hasOwn` in both camera routes and `camerasFor`;
  JSON body `null` in `/api/control` made `body.gate` throw → 500 without audit → `?? {}`.
  Regression tests added for both.
- **Lesson:** 📌 GENERAL: string-keyed Record lookups on external input must go through
  `Object.hasOwn` (prototype chain), and parsed JSON must be null-checked before member access.

## [01:05] Verification

- typecheck ✓, eslint ✓, vitest 491/491 ✓, `npm run build` exit=1 **pre-existing**:
  Next.js 16.4.3 `SecurityFatalError` version-advisory gate — happens after full compile +
  18/18 static pages; my diff doesn't touch package.json/lockfile. Needs `next upgrade`
  (dependency change → not done without Leo's go-ahead).

## Summary

- Changed: broker, topics (new), recordLevel, forward, control route, status/stream route,
  useGateStatus, water-level routes, camera routes, gates.ts, CameraGrid, ControlPanel,
  WaterLevelChart, DashboardClient, db/migrations/005_multi_device.sql (new), 8 test files.
- Remaining (ops): ① apply 005 migration, ② mosquitto ACL: add `read stm32/+/status`,
  `read stm32/gate-2/status`, `write stm32/+/cmd` for nextjs (keep legacy grants), ③ gate-2 Pi:
  go2rtc streams gate2-office*, publish `stm32/gate-2/status`, subscribe `stm32/gate-2/cmd`,
  ④ later: upgrade both Pis to canonical topics then drop aliases, ⑤ `next upgrade` for the
  build gate.
- Top lessons: runtime-version gates beat typecheck; prototype-chain allowlist bypass;
  whitelist gate→topic from DB only.

## Corrections after cross-model review (01:20)

- **Ship order was NOT unanimous**: Orion put ACL third ("ACL first denies new topics or breaks
  old clients" — its reason looks wrong: adding grants only widens access, but its citation of
  `broker-lockdown.md:61-66` was not independently verified). Luna/Atlas put ACL first. Decision
  (additive ACL → app → Pi) is mine, not consensus. Also: lockdown is not applied yet —
  `docs/ops/pi-droplet-alignment.md` records `allow_anonymous true` still live, so ACL ordering
  is currently moot until lockdown ships.
- **Council was effectively 2-member**: Atlas's file tools failed (stale `~/VSCode/mypet` hook
  path — same `~/VSCode` → `~/Lab` move that broke the guild-master symlink; other VSCode paths
  are probably stale too). Its answer rests only on the brief; treat its one real split
  (cameras in DB `jsonb`) with less weight — and it would be a Hard Stop migration, rejected.
- Fixes applied from review: subscribe `stm32/+/person` (gate-2 detector would never arrive),
  bounded `MAX_GATES = 64` on the per-gate Map (attacker-minted gate ids could OOM the 256 MB
  container; TECH DEBT: DB allowlist), `/api/control` getGate outage → 503 not raw 500,
  `<LiveDashboard key={gate.id}>` so a client-side ?gate= navigation remounts SSE/chart and
  clears ControlPanel's pending notes (cross-gate mixup), CSV filename carries the gate id.
- Not changed on purpose: `MAX_STREAMS_TOTAL = 12` stays global for now — with two cabinets on
  separate Pi uplinks one gate can starve the other; revisit when gate-2 actually streams
  (TECH DEBT noted in code). Restore of the overwritten test file used `git show HEAD:…` +
  write-back (git checkout is blocked by policy); final diff on that file is additions-only
  (17 insertions, 0 deletions).

## Admin gates remake — impeccable pass (01:40)

- Remake of /admin/gates add-gate flow: leaflet tap-to-pin picker + GPS button + gate- prefix id
  with server-suggested number (max+1, never reuse) + empty-state CTA. Files: new
  GateLocationPicker/GateLocationMap, GateFields, CreateGateDialog, admin/gates/page.tsx.
- Review round: id input strips leading zeros (007 vs gate-7 PK split), suggestedNumber docstring
  = max+1, leaflet invalidateSize after dialog open animation.
- **Permissions-Policy narrowed**: `geolocation=()` → `geolocation=(self)` in next.config.ts —
  the GPS button needs same-origin geolocation; camera/mic/payment/usb stay fully denied and the
  browser still prompts the user. Flagged to Leo (security header change).
- AGENTS.md: `next dev` regenerated its own agent-rules block (upstream tool, not my content) —
  reported; keep out of the task commit or commit separately.
- Checks: typecheck ✓ lint ✓ vitest 494/494 ✓ detector [] ✓. Visual verify PENDING — no local
  postgres (127.0.0.1:5432 closed; insert attempt failed ECONNREFUSED, no account was created
  anywhere); awaiting Leo: provide dev DB/admin login, or approve spinning up a local DB.

## Visual verification + Next upgrade (02:00)

- Leo approved: local DB + next upgrade in worktree + visual verify.
- DB: existing container `wgw-pg` (postgres:16, Leo's old dev DB — started, never deleted).
  Migrations 003/004 turned out MISSING (remember_tokens, action_audit, users alter) and were
  applied, then 005. Lesson: check `\dt` against every migration file, not the last one only.
- Upgrade: worktree `/tmp/wgw-upgrade` branch `upgrade-next` commit 2543a3f — next+eslint-config-next
  exact 16.5.0; build exit=0 (gate cleared), typecheck/lint/470 tests pass. Skipped per advisory,
  Leo decides: (a) `experimental.agentUpgrade` config, (b) canary telemetry report command.
- Verify (headless WebKit over https): login -> /admin/gates empty state -> create gate-1 via
  remake: id prefix + suggested number, map tap places pin (lat/lng auto-filled), GPS button
  present, submit -> confirm dialog -> list updates; mobile 375px: no overflow, dialog fits,
  suggestion correctly became gate-2 (max+1). Throwaway screenshots exposed a headless artifact
  (content-visibility renders grey blocks) — DOM checks used alongside screenshots.
- Cleanup: gate-1 row, throwaway admin (agent-verify@local.test) + all its session/audit/remember
  rows deleted (verified 0 gates, 1 user); dev server stopped; throwaway pems removed. mkcert
  root CA stays in keychain (Leo approved) for future local https dev.
- AGENTS.md: next dev regenerated its own agent-rules block again (uncommitted, upstream tool).

## [00:05] Applied migration 005 on production (Leo approved)

- **Action:** ran 005_multi_device.sql on droplet (watergate-postgres, search_path=wgw,public, ON_ERROR_STOP): ALTER TABLE control_audit ADD gate_id default 'gate-1', COMMENT, index. 430 existing rows defaulted to gate-1.
- **Why:** deployed app writes gate_id on every command; without the column every control send failed.
- **Result:** column + index verified in wgw schema. Remaining ops: mosquitto ACL grants, gate-2 Pi topics/streams.
- **Lesson:** ship migrations before the code that writes new columns — the CI gate cannot catch DB drift.
