# Map popup: × rendered as a full-width accent bar over the gate name

## Reproduce
- Mounted the real `WaterGateMap` in a Vite harness (stubbed gates), opened a pin: `.maplibregl-popup-close-button` measured 158x36, `rgb(56, 96, 176)` background, `elementFromPoint` at the name = the × button. Same in Chromium; Firefox and WebKit render the same DOM.
- Present since `e764825` (MapLibre 6): the library puts its own × inside `.maplibregl-popup-content`, and a `.wg-map button` rule skinned it as the primary button.

## Fix
- `globals.css`: button skin scoped to `.wg-map .wg-popup button` (the root `buildPopup` creates), the × gets its own muted style, and `.wg-popup-name` reserves 22px on the right (both maps) so long names wrap before the ×.
- `gatePin.ts`: name row gets class `wg-popup-name`.
- Design check (ui-ux-pro-max, touch target + focus rules): the × was 22x24 (Leaflet 24x24) next to map drag and the pin chips, so it is now `min 32x32`. A larger box reaches 20px into the card's 12px padding, so the name reservation moved from MapLibre-only to both libraries (Leaflet's × also overlaps the content: its margin is 12px). The earlier "Leaflet needs no reservation" note was wrong; short names just hid it.
- Not done: 44px touch size under `pointer: coarse`. Could not emulate a coarse pointer to verify it, so it is not shipped.

## Verified
- Chromium and WebKit, real `WaterGateMap` and Leaflet fallback, real mouse click, after the 32px change: × 32x32 transparent, text end vs × left measured with a Range (not the row box), `textUnderClose: false` for "Gate 3 - Mae Kuang Mishima" (MapLibre wraps to 2 lines, Leaflet 1). Short name "Gate 1 - Nam Ping" (MapLibre) ran in Chromium only, not WebKit. Open button still accent in Chromium.
- Firefox: short-name DOM fixture from before the 32px change only. Firefox with a long name and the 32px × is UNVERIFIED.
- Leaflet popup rendered in Times in the harness (`--font-sans` empty there; the real app sets it via the `font-sans` class on `<html>`). Harness artifact is assumed, not verified in the app.
- After the 32px change: `tsc --noEmit`, `npm run lint` and `npm run build` exited 0; vitest 513/513.
- Not tested on real Linux/Windows; engines on macOS only.

## Open
- After a popup opens, MapLibre focuses "เปิดแดชบอร์ด" and `:focus-visible` matched even after a `clickAt` mouse click (Chromium), so a 2px accent ring shows. This diff does not touch focus rules (`globals.css:74`), but it was not compared against main, so whether it predates this change is unverified.

## Lesson
- 📌 GENERAL: a wrapper-level `button { … }` rule also hits buttons a third-party library injects. Scope skins to the element you build.

## Summary
- Changed: `src/app/globals.css`, `src/components/gatePin.ts`, this log. Unchanged: map components, focus rules. Remaining: items marked UNVERIFIED or not done above, and the focus ring under Open.
- Key decisions: scope the button skin to `.wg-popup` (the element we build) instead of overriding the library's ×; 32px hit area; no 44px coarse-pointer size without a way to verify it.
- Top 3 lessons:
  1. 📌 GENERAL: scope skins to elements you build.
  2. Test popups with the longest name; a short one hid the Leaflet overlap.
  3. Measure where text ends (a Range), not the row's box.
- Mistakes & dead ends: assumed Leaflet needed no name reservation (wrong: its × overlaps the content too); `pkill -f "vite.*3978"` did not stop the harness server, so a later start found the port taken (stopped by the PID from `lsof` instead).
