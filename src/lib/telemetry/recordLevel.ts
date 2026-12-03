import "server-only";
import type { GateStatus } from "./parseStatus";
import { db } from "@/lib/db";

export const DEFAULT_SAMPLE_SEC = 300;
const MAX_SAMPLE_SEC = 86_400;

/**
 * The `water_levels.device_id` value for a gate. WHY: gate-1's history was recorded as
 * "stm32-radar" before multi-gate existed — keeping that id preserves the chart history;
 * every new gate uses its own gate id.
 */
export function deviceIdFor(gateId: string): string {
  return gateId === "gate-1" ? "stm32-radar" : gateId;
}

/** WATER_LEVEL_SAMPLE_SEC -> milliseconds. Missing, non-numeric or < 1 -> default; capped at 86400 s. */
export function sampleMs(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, MAX_SAMPLE_SEC) * 1000 : DEFAULT_SAMPLE_SEC * 1000;
}

export function createLevelRecorder(
  insert: (liquid: number, at: Date) => Promise<unknown>,
  sampleMs: number,
): (status: GateStatus) => Promise<void> {
  // Time of the last recorded sample, in receivedAt ms. Number, not Date: only arithmetic is done.
  let lastAt: number | null = null;
  return async (status: GateStatus) => {
    const liquid = status.radar.liquid;
    const at = new Date(status.receivedAt);
    if (typeof liquid !== "number" || !Number.isFinite(liquid)) return;
    if (Number.isNaN(at.getTime())) return;
    if (lastAt !== null && at.getTime() - lastAt < sampleMs) return;
    // WHY: claim the window before awaiting, so two statuses arriving while an insert is in flight cannot both insert.
    lastAt = at.getTime();
    try {
      await insert(liquid, at);
    } catch (err) {
      // WHY: never log the payload; keep the window claimed so the retry waits for the next window, no hot loop.
      console.error("[telemetry] level insert failed:", err instanceof Error ? err.message : "unknown");
    }
  };
}

// WHY: one recorder per gate — each keeps its own sampling window, so a fast-reporting gate
// cannot starve a slower one. Lazily created; the map lives for the process lifetime.
const recorders = new Map<string, (status: GateStatus) => Promise<void>>();

// WHY TELEMETRY_RECORD=0: the deploy candidate shares the live DB; it must not write duplicate samples.
export const recordLevel: (gateId: string, status: GateStatus) => Promise<void> =
  process.env.TELEMETRY_RECORD === "0"
    ? async () => {}
    : (gateId, status) => {
        let rec = recorders.get(gateId);
        if (!rec) {
          const insert = (liquid: number, at: Date) =>
            db.query("insert into water_levels (device_id, water_height, measured_at) values ($1, $2, $3)", [
              deviceIdFor(gateId),
              liquid,
              at,
            ]);
          rec = createLevelRecorder(insert, sampleMs(process.env.WATER_LEVEL_SAMPLE_SEC));
          recorders.set(gateId, rec);
        }
        return rec(status);
      };
