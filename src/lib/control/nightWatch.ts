/**
 * The siren automation for one gate, as a pure state machine (no clock, no I/O).
 * Rule (owner, 2026-11-10; hours changed 2026-12-27): a person on camera between 00:00 and 06:00 sounds the siren; it stops
 * when nobody is seen; an operator can silence it until that person has left.
 */

/** What the dashboard shows of the automation. */
export type WatchView = { silenced: boolean; demoUntil: number };

export type Watch = WatchView & {
  /** Someone is on camera (survives a missed frame, see CLEAR_MS). */
  present: boolean;
  /** First zero after the last sighting. */
  emptySince: number | null;
  /** The siren was already sounded, or handled by a human, for the person now present. */
  fired: boolean;
  /** The automation turned the siren on, so it must turn it off again. */
  owned: boolean;
  /** Command still waiting for the device to report it. */
  want: { cmd: "A1" | "A0"; attempts: number; at: number } | null;
};

export type WatchInput = { now: number; personCount: number | null; alarm: boolean | null };

/** WHY not at the first zero: the detector sends 0 for a single missed frame; reacting to it would
 *  chop the siren on and off and lift a silence while the person is still standing there. */
export const CLEAR_MS = 5_000;
export const DEMO_MS = 60 * 60_000;
/** A reading this soon after a command may still show the state from before it. */
const SETTLE_MS = 5_000;
const RETRY_MS = 15_000;
const SLOW_RETRY_MS = 60_000;
const QUICK_ATTEMPTS = 3;

const BANGKOK_HOUR = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", hourCycle: "h23" });

/** 00:00 up to (not including) 06:00 Bangkok time, or any time while the demo runs. */
export function windowOpen(now: number, demoUntil: number): boolean {
  const hour = Number(BANGKOK_HOUR.format(now));
  return now < demoUntil || hour < 6;
}

export const newWatch = (): Watch => ({
  silenced: false,
  demoUntil: 0,
  present: false,
  emptySince: null,
  fired: false,
  owned: false,
  want: null,
});

/** Feeds one fresh reading in; returns the command to send now, if any. Mutates `w`. */
export function step(w: Watch, { now, personCount, alarm }: WatchInput): "A1" | "A0" | null {
  // WHY nothing on null: a dead detector must neither sound the siren nor stop it during an intrusion.
  if (personCount === null) return null;

  if (personCount > 0) {
    w.present = true;
    w.emptySince = null;
    if (w.want?.cmd === "A0") w.want = null;
    if (windowOpen(now, w.demoUntil) && !w.silenced && !w.fired && alarm !== true) {
      w.fired = true;
      w.owned = true;
      w.want = { cmd: "A1", attempts: 0, at: now };
    }
  } else {
    w.emptySince ??= now;
    if (now - w.emptySince >= CLEAR_MS) {
      w.present = false;
      w.silenced = false;
      w.fired = false;
      if (w.owned && w.want?.cmd !== "A0") w.want = { cmd: "A0", attempts: 0, at: now };
    }
  }
  return w.want && due(w, w.want, now, alarm);
}

/** MQTT here is fire-and-forget, so a command is repeated until the device reports its target. */
function due(w: Watch, want: NonNullable<Watch["want"]>, now: number, alarm: boolean | null): "A1" | "A0" | null {
  const since = now - want.at;
  if (want.attempts > 0) {
    const reached = alarm === (want.cmd === "A1") && since >= SETTLE_MS;
    // WHY give up on null: a device that never reports its siren cannot confirm anything.
    const hopeless = alarm === null && want.attempts >= QUICK_ATTEMPTS;
    if (reached || hopeless) {
      if (want.cmd === "A0") w.owned = false;
      w.want = null;
      return null;
    }
    if (since < (want.attempts < QUICK_ATTEMPTS ? RETRY_MS : SLOW_RETRY_MS)) return null;
  }
  want.attempts++;
  want.at = now;
  return want.cmd;
}

/** A human switched the siren: the automation lets go of it. Off while a person is watched = silenced. */
export function humanCommand(w: Watch, cmd: "A1" | "A0", now: number): void {
  w.want = null;
  w.owned = false;
  if (!w.present || !windowOpen(now, w.demoUntil)) return;
  w.fired = true;
  w.silenced = cmd === "A0";
}

/** Back to automatic: the next reading with a person sounds the siren again. */
export function rearm(w: Watch): void {
  w.silenced = false;
  w.fired = false;
}
