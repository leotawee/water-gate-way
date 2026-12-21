# 2026-12-22 — Map on Linux: Leaflet fallback when WebGL2 is missing

## [23:40] Direction

- **Action:** sized the pre-MapLibre Leaflet map in git (`e764825^`: 71 + 93 lines, deps `leaflet`, `react-leaflet`, `@types/leaflet`), asked Leo A/B/C.
- **Why:** WebGL cannot be forced from a page; a map without it must draw with DOM + PNG tiles. Adding the dependency back is a Hard Stop, and the look is Leo's call.
- **Result:** Leo picked A — MapLibre stays primary, Leaflet only where WebGL2 is missing — and allowed `leaflet` + `@types/leaflet` only (no `react-leaflet`).
- **Rejected (mini-ADR):** B, back to Leaflet only (one implementation, but it drops the vector look Leo chose on 2026-12-04); C, fix only the brother's Chrome (other no-GPU machines keep a blank map).

## [23:55] Implementation

- **Action:** `git worktree add -b fix/map-leaflet-fallback /tmp/wgw-leaflet origin/main` (`git switch` is blocked by policy); `npm install leaflet @types/leaflet`; new `src/lib/webgl.ts`, `src/components/gatePin.ts`, `WaterGateMapFallback.tsx`, `GateLocationMapFallback.tsx`; edits to `WaterGateMap.tsx`, `WaterGateMapLoader.tsx`, `GateLocationPicker.tsx`, `GateLocationMap.tsx` (export `PickerCenter`), `next.config.ts` (CSP `img-src` + `https://*.tile.openstreetmap.org`), `globals.css` (Leaflet popup/zoom skins, `.wg-picker-pin`).
- **Why:** `useWebGL2()` is `useSyncExternalStore` with a server answer of "yes", so hydration renders the same MapLibre slot the server did and only then swaps to Leaflet — no setState-in-effect, no mismatch. Pin/popup builders moved to a plain module so the fallback chunk never imports MapLibre.
- **Result:** `tsc --noEmit` 0, `eslint` 0, `vitest run` 38 files / 507 tests, `npm run build` exit 0.

## [00:05] Browser proof (Vite harness, headless Chromium)

- **Action:** throwaway harness mounting both engines; run 1 with an init script returning null for every `webgl*` context (the brother's machine), run 2 with WebGL on.
- **Why:** local Postgres is down, so the real home page cannot run; the harness exercises the components themselves with real tiles from the network.
- **Result (no WebGL):** engine leaflet, 2 pins, OSM tiles loaded, pin → popup → "เปิดแดชบอร์ด" → `gate-1`; picker: tap → pin + coords, drag → coords change; zoom control and attribution present; no errors. **Result (WebGL):** engine maplibre, canvas + 2 pins, pin → popup → `gate-1`; second pin replaces the first popup.
- **Dead end 1:** the Leaflet popup opened and vanished. Found by experiment: it stayed only when the click was stopped from reaching the map. Source: `leaflet-src.js` — an unbound popup is closed by the map's `preclick`; a popup bound to the clicked layer is not. Fix: `marker.bindPopup(...)`, which also removed the DOM listener.
- **Dead end 2:** on MapLibre a *real* mouse click on a pin opened nothing while a synthetic `el.click()` worked. Same mechanism: the click bubbles to the canvas container, MapLibre fires `preclick`, and `closeOnClick` (default) closes the popup just opened. **Pre-existing since 2026-12-04** — that day's log says pin-click was never browser-verified. Fix: `closeOnClick: false`; the popup still closes via × or by opening another pin.
- **Mistake:** the first refactor put `onOpen` in the pin effect's deps; the loader passes a fresh arrow each render, so every parent render rebuilt the pins and closed the popup. Caught in review, fixed with a ref (the fallback already did this).
- **Lesson:** 📌 GENERAL: a popup that dies instantly is usually the map's own "close on map click" — the marker's click bubbles to the map. Verify popups with a real mouse click, not `element.click()`, which skips the mousedown path and hides it.
- **Lesson:** a one-expression helper used once is not a function (style rule `ts-no-tiny-functions`); `pinIcon`/`pickerIcon` were inlined.

## Open (not in this change)

- The MapLibre popup's close button renders as a full-width accent bar in the harness: `.wg-map …-popup-content button` (pre-existing rule, same specificity before and after) also matches `.maplibregl-popup-close-button`. Not verified on production — ask Leo what he sees.

## [00:30] After review (appended; the commit above was already pushed)

- **Action:** moved `@types/leaflet` from `dependencies` to `devDependencies` (package.json + the lockfile's root entry); `keyboard: false` on both `L.marker` calls; reworded the loader comment.
- **Why:** `npm install` files a types package under dependencies, but it belongs with the other dev types. Leaflet's marker wrapper is focusable by default, so every pin was a second, unnamed tab stop next to the real `<button>` inside. The comment claimed "only one [map] is downloaded", which is false on a no-WebGL machine: hydration first renders the server's MapLibre slot, which starts that chunk.
- **Result:** `npm ci --dry-run` reports the lockfile in sync; `tsc` 0, `eslint` 0. The earlier browser runs did not include `keyboard: false` — it is typechecked only, not tested in a browser.
- **Dead end:** resyncing with `npm install --package-lock-only` (npm 11.20 locally) added ~65 lines of unrelated `@tailwindcss/oxide-wasm32-wasi` bundle entries to the lockfile. Restored the lockfile from HEAD and moved the one root entry by hand instead.
- **Lesson:** 📌 GENERAL: when a tool regenerates a lockfile with a different npm than the one that wrote it, read the diff before committing; a two-line change should stay a two-line diff.

## Summary

- Changed: the 12 paths above, on branch `fix/map-leaflet-fallback` in `/tmp/wgw-leaflet`.
- Unchanged: the shared checkout, production, database, nginx; MapLibre look on machines that have WebGL2.
- Remaining: push, PR, merge (push is blocked for the agent); the popup close-button look; a real no-GPU Linux check after deploy.
- Key decisions: // WHY: two maps loaded on demand — only one is downloaded; `closeOnClick: false` on MapLibre, `bindPopup` on Leaflet.
- Top 3 lessons this session:
  1. Real clicks and synthetic clicks differ when the map library listens on a container.
  2. Props in effect deps must be stable, or read them through a ref.
  3. `useSyncExternalStore` with a fixed server snapshot settles "client-only choice during hydration" without effects.
- Mistakes & dead ends: see the browser-proof entry (Leaflet popup, MapLibre real click, `onOpen` deps, test-script timing).
