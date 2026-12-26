import type { GateStatus } from "@/lib/telemetry/parseStatus";
import { levelBand, BAND_LABEL } from "./levels";

export type Tone = "on" | "off" | "warn" | "danger" | "unknown";
export type Item = { tone: Tone; label: string };
export type Summary = {
  level: Item & { value: string | null };
  wire: Item;
  pumps: Item;
};

const UNKNOWN: Item = { tone: "unknown", label: "ไม่ทราบสถานะ" };

/** Stale wins over everything: a dead feed must never look like a live reading. */
export function summarize(status: GateStatus | null, stale: boolean): Summary {
  if (stale || status === null) {
    return { level: { ...UNKNOWN, value: null }, wire: UNKNOWN, pumps: UNKNOWN };
  }
  return {
    level: levelItem(status.radar.liquid),
    wire: wireItem(status.wireBreak.red, status.wireBreak.blue),
    pumps: pumpItem(status.devices.pump, status.devices.relay1),
  };
}

function levelItem(liquid: number | null): Summary["level"] {
  if (liquid === null) return { ...UNKNOWN, value: null };
  const band = levelBand(liquid);
  const tone: Tone = band === "normal" ? "on" : band;
  return { tone, label: BAND_LABEL[band], value: `${liquid.toFixed(2)} ม.` };
}

function wireItem(red: boolean | null, blue: boolean | null): Item {
  if (red === true || blue === true) return { tone: "danger", label: "ขาด" };
  if (red === false && blue === false) return { tone: "on", label: "ปกติ" };
  return UNKNOWN;
}

function pumpItem(pump: boolean | null, pump2: boolean | null): Item {
  if (pump === null && pump2 === null) return UNKNOWN;
  if (pump === true && pump2 === true) return { tone: "on", label: "ทำงานทั้ง 2 ตัว" };
  if (pump === true) return { tone: "on", label: "ปั๊ม 1 ทำงาน" };
  if (pump2 === true) return { tone: "on", label: "ปั๊ม 2 ทำงาน" };
  if (pump === false && pump2 === false) return { tone: "off", label: "ปิดทั้ง 2 ตัว" };
  return UNKNOWN;
}
