# 2026-12-21 — Map WebGL guard (น้องเข้าไม่ได้บน Linux + Chrome)

## [18:05] Diagnose: "กดแล้ว 404" → จริง ๆ คือไม่มี WebGL

- **Action:** read-only: `git://log/origin/main`, `git://show/origin/main:<path>` (login, proxy, dal, admin logs, google routes, dashboard page, map components), MapLibre source in `~/Lab/cnx-crosswalk-monitor/node_modules/maplibre-gl/dist/maplibre-gl-dev.mjs`.
- **Why:** Debug Discipline step 1–2: the worktree was 34–66 commits behind, so production code was read from origin/main, never from disk.
- **Result:** no 404 path in the reported flow. Real fail path: MapLibre v6 `_setupPainter()` throws `GPUInitializationError` when `getContext("webgl2")` is null; `new maplibregl.Map()` was unguarded in `WaterGateMap.tsx` and `GateLocationMap.tsx` → `src/app/error.tsx` (the only error boundary) replaced the whole home page, gate list included. Introduced by commit `e764825` (Leaflet → MapLibre, 2026-12-04).
- **Lesson:** 📌 GENERAL: "works on my machine, not on his" with a canvas/WebGL library is the browser's GPU capability, not the account. The error message lives only in the console (`error.tsx` shows a generic card), so ask for the console, not the screen.
- **Dead ends:** asked for 404 evidence with a form; Leo found the WebGL message first. A second dead end: assuming the gate-1 default (`/dashboard` after login) was the cause — `gate-1` is the original gate and almost certainly active.

## [18:20] Sync + guard

- **Action:** `git fetch origin` (behind 34 → 66); `git rebase origin/main --autostash` on the shared checkout → blocked by workspace policy; `mv` of the untracked duplicate log undone; `git worktree add -b fix/map-webgl-guard /tmp/wgw-mapguard origin/main`; `npm ci --ignore-scripts` in the worktree; edited `src/components/WaterGateMap.tsx`, `src/components/GateLocationMap.tsx`.
- **Why:** Hard Stop needs a yes for sync + dependency install (given). The local commit `13c0f86` has the same patch-id as `1c2820d` on origin, so nothing is lost by branching from origin/main.
- **Result:** try/catch around `new maplibregl.Map()` in both components → `console.error` + `failed` state → a `role="status"` line in place of the map ("เบราว์เซอร์นี้ไม่รองรับแผนที่ …"). `tsc --noEmit` exit 0; `eslint` exit 0; `vitest run` 38 files / 507 tests pass.
- **Rejected (mini-ADR):** a `getContext("webgl2")` probe before rendering. It is a second mechanism and still needs the try/catch for a refused context; one catch covers both.
- **Rejected:** a component test for the fallback. vitest here is `environment: "node"` (no jsdom / testing-library); adding either is a new dependency for one assertion.
- **Lesson:** `react-hooks/set-state-in-effect` (eslint-plugin-react-hooks v6+) rejects a `setState` inside an effect; when the value can only be known after the effect ran, a one-line disable with a reason is the honest fix — do not move real logic into render to please the lint.

## Summary

- Changed: `src/components/WaterGateMap.tsx`, `src/components/GateLocationMap.tsx` (+ this log), on branch `fix/map-webgl-guard` in `/tmp/wgw-mapguard`.
- Unchanged: the shared checkout (`main`, ahead 1 / behind 66, `CameraGrid.tsx` edit and untracked log as found), production, database, nginx.
- Remaining: not verified in a browser with WebGL disabled (needs the dev server + `.env.local`); not committed or pushed; `npm run build` not run locally (CI runs it).
- Key decisions: // WHY: catch at the constructor — the gate list and the lat/lng inputs must survive a browser without WebGL2.
- Top 3 lessons this session:
  1. Read `origin/main`, not the disk, when the worktree is behind.
  2. A library that throws in an effect takes down the nearest error boundary — the whole route segment.
  3. The shared checkout blocks `rebase`; a private worktree from `origin/main` is the sanctioned route.
- Mistakes & dead ends: see entries above (404 chase, gate-1 hypothesis, blocked rebase, lint failure on first attempt).

## [18:23] Browser proof of the throw (correction to "not verified" above)

- **Action:** throwaway harness page served from the worktree, opened twice in omp's headless Chromium: normal, and with an init script making `HTMLCanvasElement.getContext` return null for `webgl*`. Harness and server removed afterwards.
- **Why:** the React component itself cannot be rendered without a database (local Postgres is down), so the load-bearing half — the constructor throws synchronously — was proven in a real browser instead of by reading source.
- **Result:** normal → `webgl2: true, threw: false`; no WebGL → `threw: true`, message "WebGL2 is required to display this map. We are sorry, but it seems that your browser does not support WebGL2…" (matches the log Leo read). A sync throw inside `useEffect` is exactly what the `try/catch` catches.
- **Still not verified:** the rendered fallback text and the gate list beside it on a real no-GPU machine (needs the dev server + `.env.local`, or the brother's Chrome after deploy).
- **Lesson:** the browser tool's `tab.run` runs in the tool runtime, not the page — read page state with `tab.evaluate`; `init_scripts` takes plain strings.
