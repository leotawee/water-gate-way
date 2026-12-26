import { describe, expect, it } from "vitest";
import type { GateStatus } from "@/lib/telemetry/parseStatus";
import { settleNotes, type Notes } from "./controlNotes";

type Devices = GateStatus["devices"];

const dev = (o: Partial<Devices>): Devices => ({
  pump: null,
  alarm: null,
  light: null,
  relay1: null,
  relay2: null,
  master1: null,
  ...o,
});

describe("settleNotes", () => {
  it("confirms a waiting note once the device reports the target", () => {
    const notes: Notes = { pump: { cmd: "P1", phase: "waiting", at: 1 } };
    expect(settleNotes(notes, dev({ pump: true }), null)).toEqual({ pump: { cmd: "P1", phase: "confirmed", at: 1 } });
  });

  it("confirms a timed-out note when the device reports the target late", () => {
    const notes: Notes = { alarm: { cmd: "A0", phase: "timeout", at: 1 } };
    expect(settleNotes(notes, dev({ alarm: false }), null)).toEqual({ alarm: { cmd: "A0", phase: "confirmed", at: 1 } });
  });

  it("returns the same object when the target is not reached", () => {
    const notes: Notes = {
      pump: { cmd: "P1", phase: "waiting", at: 1 },
      relay1: { cmd: "R0", phase: "timeout", at: 1 },
    };
    expect(settleNotes(notes, dev({ pump: false, relay1: true }), null)).toBe(notes);
  });

  it("returns the same object when the note is already confirmed", () => {
    const notes: Notes = { pump: { cmd: "P1", phase: "confirmed", at: 1 } };
    expect(settleNotes(notes, dev({ pump: true }), null)).toBe(notes);
  });

  it("confirms a mode command from the reported mode, not from devices", () => {
    const notes: Notes = { mode: { cmd: "MANUAL", phase: "waiting", at: 1 } };
    expect(settleNotes(notes, null, "AUTO")).toBe(notes);
    expect(settleNotes(notes, null, "MANUAL")).toEqual({ mode: { cmd: "MANUAL", phase: "confirmed", at: 1 } });
  });

  it("keeps a failed note until the device reports the target, then drops it without claiming a confirmation", () => {
    const notes: Notes = { pump: { cmd: "P0", phase: "failed", reason: "อุปกรณ์ไม่พร้อมใช้งาน", at: 1 } };
    expect(settleNotes(notes, dev({ pump: true }), null)).toBe(notes);
    expect(settleNotes(notes, dev({ pump: false }), null)).toEqual({});
  });

  it("does not treat an unknown device state as confirmation", () => {
    const notes: Notes = { pump: { cmd: "P0", phase: "waiting", at: 1 }, mode: { cmd: "OFF", phase: "timeout", at: 1 } };
    expect(settleNotes(notes, dev({ pump: null }), null)).toBe(notes);
    expect(settleNotes(notes, null, null)).toBe(notes);
  });
});
