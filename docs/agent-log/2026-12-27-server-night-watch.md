# Siren automation on the server

- **Action:** `nightWatch.ts` (rule) and `nightWatchRunner.ts` (MQTT, DB, state) replace the automation in `AiAlarmRow.tsx`. ADR-004.
- **Why:** the siren only worked while an operator kept a dashboard open.
- **Result:** tsc, lint, vitest 608/608. Docker image, real Mosquitto, simulated device, no dashboard: siren on for a person, one missed frame ignored, off after they leave, off again after an app restart, repeated until a deaf device answered, unchanged while the detector was dead. In Chromium: silence, re-arm, demo, viewer, log text.
- **Lesson:** MQTT replays the last retained message on connect. Without a check, an old "1 person" would sound the siren at every deploy.

## Summary
- Changed: the above, broker, control and stream routes, dashboard row, log text. Unchanged: database schema.
- Not verified: the real device, camera and siren; production.
- The owner then moved the hours from 21:00-06:00 to 00:00-06:00; covered by unit tests, the Docker run used the old hours.
- Key decisions: no command without fresh data from both device and detector; the deploy candidate never commands.
- Remaining: broker lockdown; moving the watch to the Pi would also cover a lost internet link.
- Mistakes & dead ends: none that changed the design.
