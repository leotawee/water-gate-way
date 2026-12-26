import { describe, expect, it } from "vitest";
import type { GateStatus } from "@/lib/telemetry/parseStatus";
import { summarize } from "./summary";

type Patch = {
  liquid?: number | null;
  red?: boolean | null;
  blue?: boolean | null;
  pump?: boolean | null;
  relay1?: boolean | null;
};

const pick = <T>(value: T | undefined, fallback: T): T => (value === undefined ? fallback : value);

function status(patch: Patch = {}): GateStatus {
  return {
    radar: { liquid: pick(patch.liquid, 1.5), airGap: 2 },
    wireBreak: { red: pick(patch.red, false), blue: pick(patch.blue, false) },
    devices: { pump: pick(patch.pump, true), relay1: pick(patch.relay1, true) },
    receivedAt: "2026-12-26T00:00:00.000Z",
  } as GateStatus;
}

const unknown = { tone: "unknown", label: "ไม่ทราบสถานะ" };

describe("summarize", () => {
  it("reports everything unknown when the data is stale, even with full readings", () => {
    expect(summarize(status({ liquid: 6, red: true }), true)).toEqual({
      level: { ...unknown, value: null },
      wire: unknown,
      pumps: unknown,
    });
  });

  it("reports everything unknown when no status has arrived", () => {
    expect(summarize(null, false)).toEqual({
      level: { ...unknown, value: null },
      wire: unknown,
      pumps: unknown,
    });
  });

  it.each([
    [1.5, "on", "ปกติ", "1.50 ม."],
    [3, "warn", "ระดับเตือน", "3.00 ม."],
    [5.25, "danger", "ระดับอันตราย", "5.25 ม."],
  ])("labels a level of %s m with the %s band", (liquid, tone, label, value) => {
    expect(summarize(status({ liquid }), false).level).toEqual({ tone, label, value });
  });

  it("shows no level value when the radar reading is missing", () => {
    expect(summarize(status({ liquid: null }), false).level).toEqual({ ...unknown, value: null });
  });

  it.each([
    [true, false],
    [false, true],
    [true, null],
    [null, true],
  ])("flags a broken wire when red is %s and blue is %s", (red, blue) => {
    expect(summarize(status({ red, blue }), false).wire).toEqual({ tone: "danger", label: "ขาด" });
  });

  it("calls the wires normal only when both are confirmed intact", () => {
    expect(summarize(status(), false).wire).toEqual({ tone: "on", label: "ปกติ" });
    expect(summarize(status({ red: null }), false).wire).toEqual(unknown);
    expect(summarize(status({ blue: null }), false).wire).toEqual(unknown);
    expect(summarize(status({ red: null, blue: null }), false).wire).toEqual(unknown);
  });

  it.each([
    [true, true, "on", "ทำงานทั้ง 2 ตัว"],
    [true, false, "on", "ปั๊ม 1 ทำงาน"],
    [true, null, "on", "ปั๊ม 1 ทำงาน"],
    [false, true, "on", "ปั๊ม 2 ทำงาน"],
    [null, true, "on", "ปั๊ม 2 ทำงาน"],
    [false, false, "off", "ปิดทั้ง 2 ตัว"],
    [false, null, "unknown", "ไม่ทราบสถานะ"],
    [null, false, "unknown", "ไม่ทราบสถานะ"],
    [null, null, "unknown", "ไม่ทราบสถานะ"],
  ])("summarizes pump 1 %s and pump 2 %s", (pump, relay1, tone, label) => {
    expect(summarize(status({ pump, relay1 }), false).pumps).toEqual({ tone, label });
  });
});
