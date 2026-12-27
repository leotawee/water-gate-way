import "server-only";
import { db } from "@/lib/db";
import { getGate } from "@/lib/gatesDb";
import { onLiveStatus } from "@/lib/telemetry/broker";
import type { GateStatus } from "@/lib/telemetry/parseStatus";
import { STALE_MS } from "@/lib/telemetry/stale";
import { auditCommand } from "./audit";
import type { WatchCommand } from "./commands";
import { forwardCommand } from "./forward";
import { DEMO_MS, humanCommand, newWatch, rearm, step, type Watch, type WatchView } from "./nightWatch";

type Entry = {
  watch: Watch;
  listeners: Set<(v: WatchView) => void>;
  /** Did this process already ask the DB whether it left a siren on before a restart? */
  restored: "no" | "loading" | "yes";
  retryAt: number;
  sending: boolean;
  /** Last DB answer to "may this gate be commanded", used while the DB is down. */
  allowed: boolean;
};

const RESTORE_RETRY_MS = 30_000;

// WHY globalThis: instrumentation and the route handlers are bundled apart; both must see one state.
// TECH DEBT: in-process; needs a lock or a leader when more than one instance runs.
const g = globalThis as typeof globalThis & { __wgNightWatch?: Map<string, Entry> };

/** Starts the automation for the whole process, dashboard open or not. */
export function startNightWatch(): void {
  // WHY TELEMETRY_RECORD: the deploy candidate shares the live broker; it must never command the siren.
  if (process.env.TELEMETRY_RECORD === "0" || process.env.NIGHT_WATCH === "0" || g.__wgNightWatch) return;
  g.__wgNightWatch = new Map();
  onLiveStatus(onStatus);
  console.info("[night-watch] started");
}

function entry(gateId: string): Entry | null {
  const all = g.__wgNightWatch;
  if (!all) return null;
  let e = all.get(gateId);
  // Bounded by the broker's own gate cap: only gates it accepted get here.
  if (!e) all.set(gateId, (e = { watch: newWatch(), listeners: new Set(), restored: "no", retryAt: 0, sending: false, allowed: false }));
  return e;
}

const viewOf = ({ silenced, demoUntil }: Watch): WatchView => ({ silenced, demoUntil });

/** Runs a change and tells the open dashboards when what they show differs. */
function change<T>(e: Entry, fn: (w: Watch) => T): T {
  const before = viewOf(e.watch);
  const out = fn(e.watch);
  const after = viewOf(e.watch);
  if (before.silenced !== after.silenced || before.demoUntil !== after.demoUntil) for (const l of e.listeners) l(after);
  return out;
}

function onStatus(gateId: string, status: GateStatus): void {
  const e = entry(gateId);
  if (!e) return;
  const now = Date.now();
  // WHY: a detector message is merged into the last device status; a silent device makes both untrusted.
  if (now - Date.parse(status.receivedAt) > STALE_MS) return;
  if (e.restored !== "yes") return void restore(gateId, e, now);
  if (e.sending) return;
  const cmd = change(e, (w) => step(w, { now, personCount: status.personCount, alarm: status.devices.alarm }));
  if (cmd) void send(gateId, e, cmd);
}

/** WHY: a restart (every deploy) forgets that the siren is on; without this nobody would turn it off. */
async function restore(gateId: string, e: Entry, now: number): Promise<void> {
  if (e.restored === "loading" || now < e.retryAt) return;
  e.restored = "loading";
  try {
    const { rows } = await db.query(
      "select command, user_id from control_audit where gate_id = $1 and command in ('A1', 'A0') and status = 'sent' order by created_at desc, id desc limit 1",
      [gateId],
    );
    const last = rows[0] as { command: string; user_id: string | null } | undefined;
    if (last?.command === "A1" && last.user_id === null) e.watch.owned = true;
    e.restored = "yes";
  } catch (err) {
    console.error("[night-watch] restore failed:", err instanceof Error ? err.message : "unknown");
    e.restored = "no";
    e.retryAt = now + RESTORE_RETRY_MS;
  }
}

async function send(gateId: string, e: Entry, cmd: "A1" | "A0"): Promise<void> {
  e.sending = true;
  try {
    try {
      e.allowed = (await getGate(gateId))?.hasDevice === true;
    } catch (err) {
      // WHY keep the last answer: a DB outage at night must not mute the siren of a known gate.
      console.error("[night-watch] gate lookup failed:", err instanceof Error ? err.message : "unknown");
    }
    // WHY re-check: a human (or the person coming back) may have settled it during the lookup.
    if (!e.allowed || e.watch.want?.cmd !== cmd) return;
    await auditCommand(null, gateId, cmd, await forwardCommand(gateId, cmd), null);
  } finally {
    e.sending = false;
  }
}

/** A person sent a siren command through the API. */
export function noteHumanCommand(gateId: string, cmd: "A1" | "A0"): void {
  const e = entry(gateId);
  if (e) change(e, (w) => humanCommand(w, cmd, Date.now()));
}

/** Re-arm or the demo switch; false when the automation is off in this process. */
export function applyWatchCommand(gateId: string, cmd: WatchCommand): boolean {
  const e = entry(gateId);
  if (!e) return false;
  change(e, (w) => {
    if (cmd === "REARM") rearm(w);
    else w.demoUntil = cmd === "DEMO1" ? Date.now() + DEMO_MS : 0;
  });
  return true;
}

/** Current view at once, then every change. Silent when the automation is off, so the page shows "unknown". */
export function subscribeWatch(gateId: string, listener: (v: WatchView) => void): () => void {
  const e = entry(gateId);
  if (!e) return () => {};
  e.listeners.add(listener);
  listener(viewOf(e.watch));
  return () => e.listeners.delete(listener);
}
