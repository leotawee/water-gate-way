# ADR-004: the siren automation runs in the web server

Status: accepted (2026-12-27, owner asked for it to work with no dashboard open)

## Decision
- The Next.js server, which already holds the MQTT connection, watches every gate and sends A1/A0 itself (`src/lib/control/nightWatch.ts`). The browser no longer sends automatic commands.
- A person on camera between 00:00 and 06:00 Bangkok time sounds the siren (owner, 2026-12-27; it was 21:00 to 06:00). An operator's A0 silences it until that person has left.
- New: the stop waits for 5 seconds without a person, a command is repeated until the device reports it, and the demo ends after 1 hour.
- Automatic commands are `control_audit` rows without a user.

## Rejected
- On the Pi: survives a lost internet link, but needs a deploy on hardware at the site. Still the better final home.
- A separate worker container: the droplet has about 450 MB of RAM and one more thing to monitor.

## Risks
- Droplet, broker or link to the gate down = no automatic siren.
- No reading from the detector or the device = no command either way; a siren that is on stays on.
- State is in memory. A restart keeps the duty to switch off a siren it switched on (read from `control_audit`), but forgets a silence: a person still in view sounds the siren once more.
- One instance only. The deploy candidate runs with `TELEMETRY_RECORD=0`, which disables the watch.
- Whoever can publish to the broker can fake a person, or send A1 directly. Broker lockdown (`docs/ops/pi-droplet-alignment.md`) is the control.

## Off switch
`NIGHT_WATCH=0` in `app.env`, then recreate the container. The dashboard then shows the automation as unknown.
