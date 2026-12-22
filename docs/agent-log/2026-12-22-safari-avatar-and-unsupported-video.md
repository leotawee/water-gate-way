# 2026-12-22 — Safari avatar upload (JPEG fallback) and the "unsupported video" camera card

Fixes findings 1 and 2 of the 2026-12-22 browser-support audit (Windows / macOS / Linux; Chrome, Firefox, Safari).

## [≈12:55] Read the paths and probe the engines

- **Action:** read `ProfileForm.tsx`, `actions.ts`, `avatar/route.ts`, `webp.ts`, `Go2RTCPlayer.tsx`, `cameraConnect.ts` and their tests on `origin/main` (`bd4e8f0`); probed `canvas.toBlob` on omp's headless WebKit 27.2 and Chromium 159 at `about:blank`.
- **Why:** the fix for the avatar rests on one fact that must not come from memory: can WebKit encode JPEG?
- **Result:** WebKit: `image/webp` → `image/png` (34 KB), `image/jpeg` → `image/jpeg` (8 KB). Chromium: `image/webp` (2.8 KB), `image/jpeg` (5 KB).
- **Lesson:** 📌 GENERAL: before building on "browser X cannot do Y", run the probe on the engine you have; the audit's WebP result came from the same probe, and the JPEG answer decided the whole design.

## [13:00] Avatar: JPEG fallback on the client, magic bytes on the server

- **Action:** new `src/lib/profile/encodeAvatar.ts` (taken out of `ProfileForm.tsx`); renamed `webp.ts` → `avatarType.ts` (`isWebpBytes` → `avatarType`: `"image/webp" | "image/jpeg" | null`); `actions.ts` accepts both; `avatar/route.ts` serves the type the bytes say; help text no longer promises WebP.
- **Why:** every Safari (WebKit, also iOS) gets PNG from `toBlob("image/webp")`, the client rejected it, and the user was told to use another browser.
- **Decisions (mini-ADR):**
  - JPEG from the existing canvas, not a server-side `sharp` conversion: no new dependency, no CPU on the droplet, and the 300 KB cap and "server never sees the original" property stay.
  - The column keeps the name `avatar_webp` and also holds Safari's JPEG: a rename is a production migration (manual, by hand on the droplet) for no behaviour change. The type is re-derived from the bytes when serving, so nothing else has to know.
  - The fallback paints white under the image: JPEG has no alpha and a transparent PNG would otherwise come out black. The WebP path is untouched, so Chrome keeps transparency.
- **Lesson:** when a stored blob can be one of several formats, derive the served `Content-Type` from the bytes, never from the column name.

## [13:00] Camera: detect a browser without H.264 and say so

- **Action:** `cameraConnect.ts` gained `canReceiveH264()`; `Go2RTCPlayer.tsx` skips WebRTC at once when the stack lists no H.264, separates "relay failed" (non-2xx) from "MSE cannot take this codec", and adds the status `unsupported` with its own card and no retry button.
- **Why:** both transports carry go2rtc's H.264 (`avc1.640029`). On a codec-less browser the tile spent the 10 s window, opened a consumer on the Pi, and ended on "กล้องออฟไลน์", which blames the camera.
- **Decisions (mini-ADR):**
  - Skip, do not try: the SDP offer is built from `RTCRtpReceiver.getCapabilities`, so a browser that lists no H.264 can never negotiate it. Unknown capabilities count as supported — a wrong "no" would skip a path that works.
  - No retry button on the unsupported card: nothing in the same browser session can change the answer, and each retry opened another stream consumer on the Pi.
  - Not done: a VP8/VP9 output at go2rtc. The real `go2rtc.yaml` lives on the Pi and cannot be read from here.
- **Lesson:** label a failure by its cause. "Offline" and "this browser cannot play it" need different cards because they call for different actions.

## [13:01] Style rules against the first draft

- **Action:** rewrote the encoder as one loop over `["image/webp", "image/jpeg"]` instead of two one-line helpers; kept `new Promise` for `canvas.toBlob`.
- **Why:** the one-line wrappers added nothing; and `Promise.withResolvers()` needs Safari 17.4 / Firefox 121, above the app's floor (Safari 16.4, Firefox 111 — Next.js 16), with no polyfill. It would have thrown on exactly the older browsers the fix is for.
- **Lesson:** 📌 GENERAL: a lint rule that recommends a newer API is wrong in browser code when the API is newer than the browser floor; check the floor before adopting.

## [13:03] Tests

- **Action:** `actions.test.ts` (magic bytes: WebP, JFIF, DQT-first JPEG, RIFF-but-WAV, PNG, truncated; upload: PNG declared as WebP rejected, Safari JPEG stored), new `avatar/route.test.ts` (JPEG served as `image/jpeg`, WebP still `image/webp`), `cameraConnect.test.ts` (`canReceiveH264`: listed, not listed, unknown).
- **Why:** upload validation is on the "always test" list; the route test covers the consumer-visible half (JPEG served as `image/webp` renders nothing).
- **Result:** 32/32 in the three files.
- **Dead end:** my "JPEG without JFIF" fixture was `FF D8 DB 00 4F` — not a JPEG. The signature is `FF D8 FF`; fixed the fixture to `FF D8 FF DB 00 43`. The sniffer was right, the test was wrong.
- **Lesson:** 📌 GENERAL: when a test fails, ask which side is wrong before touching either; here the failing assertion protected a correct implementation.

## [13:03] Checks

- **Action:** `npx tsc --noEmit`, `npx eslint <10 changed files>`, `npx vitest run <3 files>`.
- **Result:** tsc exit 0, eslint exit 0, vitest 32/32.
- **Dead end:** a `node -e` one-liner that parsed `tsconfig.json` as JSON crashed on trailing commas and, being chained with `&&`, stopped `tsc` from running at all; the exit code 1 belonged to the one-liner. Re-ran `tsc` on its own.
- **Lesson:** never chain a check behind a helper command; a failing helper then looks like a failing check.

## [13:05] Real-engine proof (throwaway Vite harness)

- **Action:** mounted the real `Go2RTCPlayer` with the real `globals.css` in a harness under the worktree; stubbed `fetch` for `/api/camera/stream` (200 + `video/mp4; codecs="avc1.640029"`, or 502) and faked a codec-less browser (`RTCRtpReceiver` lists only VP8, `MediaSource.isTypeSupported` false); ran the real `encodeAvatar` on a transparent 320×200 PNG.
- **Why:** vitest runs in `node` (no DOM), so neither the card nor the encoder can be proven there; the real page needs a session, Postgres and the Pi.
- **Result:**
  - Unsupported: chip "ไม่รองรับ", card "เบราว์เซอร์นี้ไม่รองรับวิดีโอ / เปิดด้วย Chrome หรือ Edge เพื่อรับชมกล้องสด", 0 buttons, 0 spinners, 0 page errors.
  - Relay 502: chip "ออฟไลน์", card "กล้องออฟไลน์ / ไม่สามารถเชื่อมต่อสตรีมได้" with the "ลองใหม่" button — the old path is intact.
  - Encoder: WebKit → `image/jpeg` 6,064 B `avatar.jpg`, corner `[249,249,249,255]` (white), centre `[32,32,104,255]` (crop centred). Chromium → `image/webp` 3,334 B, corner `[0,0,0,0]` (still transparent).
- **Lesson:** a component harness with a stubbed network is the cheapest honest proof for UI that needs a backend; it must be deleted before the commit, or CI typechecks and lints it.

## [13:06] Cleanup

- **Action:** stopped vite, deleted `harness-tmp/`, re-ran `git status` in both checkouts.
- **Result:** fix worktree holds only the task's files; the shared checkout still has its pending `CameraGrid.tsx` edit and the untracked 2026-12-04 log, untouched.

## Summary

- Changed: `src/lib/profile/encodeAvatar.ts` (new), `src/lib/profile/avatarType.ts` (renamed from `webp.ts`), `src/app/profile/ProfileForm.tsx`, `src/app/profile/actions.ts`, `src/app/api/users/me/avatar/route.ts`, `src/components/cameraConnect.ts`, `src/components/Go2RTCPlayer.tsx`; tests `actions.test.ts`, `cameraConnect.test.ts`, `avatar/route.test.ts` (new).
- Unchanged: the database (no migration), the WebP path on Chrome, the offline card and its retry, the go2rtc setup on the Pi, `README.md:26` ("No WebRTC" is still out of date — not part of this task).
- Remaining: not verified on a real Safari / iPhone, a real codec-less Linux build or Windows N (no such device here; the harness faked the codec absence); whether go2rtc could offer VP8/VP9 instead is still unknown; `README.md:26` still needs its one-line fix.
- Key decisions: JPEG fallback made in the existing canvas; `avatar_webp` keeps its name and the served type comes from the bytes; WebRTC is skipped, not attempted, when H.264 is absent from the capabilities; the unsupported card has no retry.
- Top 3 lessons this session:
  1. 📌 GENERAL: probe the engine before designing around what it "cannot" do.
  2. 📌 GENERAL: check the browser floor before adopting an API a lint rule recommends.
  3. 📌 GENERAL: a failure card must name the cause the user can act on.
- Mistakes & dead ends (do not hide these): two edits failed because a `@@:before` block was left with a dangling `@@:find`; done with `@@:rep` instead. A `node -e` JSON parse of `tsconfig.json` hid the first `tsc` run. A wrong JPEG fixture failed a correct sniffer. The first encoder draft had two one-line helpers that the style rule rejects. The Vite job inherited the command's 120 s timeout, so the browser proof had to run immediately.
