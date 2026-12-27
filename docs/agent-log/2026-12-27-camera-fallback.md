# Camera fallback on UDP-blocked networks

- **Action:** WebRTC gets a 4 s window and then steps down to MSE by itself; MSE gets its own 10 s. "ลองใหม่" runs WebRTC then MSE again.
- **Why:** the old 10 s timeout set the offline card directly, so it never tried MSE, and retry started on WebRTC again.
- **Result:** tsc, eslint, full vitest suite (579/579) pass. CameraRig's browser run (headless Chromium only, localhost, simulated relay and peer, no real camera; the rig strips STUN and the ICE candidate pool and simulates hide/show) first found the loop below. Rerun of the fix: all scenarios pass; a hung WebRTC goes live by MSE at 4.1 s; an MSE body ending early makes 1 GET and goes offline; a server cut makes 1 new GET; a WebRTC peer dying mid-play recovers by MSE after 11.1 s without a picture.
- **Lesson:** a timeout is a failure; send it through the same path as the other failures or it skips the fallback.

## Summary
- Changed: `Go2RTCPlayer.tsx`, `cameraConnect.ts` and its test. Unchanged: API routes, `liveEdge.ts`, styles, Thai copy. Remaining: check on a UDP-blocked network and a real phone; a dashboard that is never hidden stays on MSE after a fallback until reload.
- Key decisions: `fail()` stops the attempt at once so late events cannot count against the next one; an MSE body ending goes through `fail()` (playing reconnects, still connecting goes offline, no backoff); returning to the tab picks the transport like a page load, `reconnect()` does not so a drop while playing resumes on the working transport; `lastFailed` removed.
- Mistakes & dead ends (all found in review or the browser run): tab return stayed pinned to MSE after a short outage, holding one of 12 relay slots; a `windowTimer` cleared in `onPlaying` could leave a tile spinning with no window, for a race that only cost a step down; the tab-return fix deleted the `attempt` bump, unreported and unnoticed by tsc, lint and tests; an MSE body ending before its first frame reconnected with no delay, about 1,100 GETs/s until the window closed (older bug, made reachable by the automatic step-down).
