import { describe, expect, it } from "vitest";
import { humanCommand, newWatch, rearm, step, windowOpen, type Watch } from "./nightWatch";

const NIGHT = Date.parse("2026-12-26T01:00:00+07:00");
const DAY = Date.parse("2026-12-26T12:00:00+07:00");

/** Feeds [seconds after start, people, siren] readings and returns the commands with their time. */
function run(w: Watch, readings: [number, number | null, boolean | null][], start = NIGHT) {
  return readings.flatMap(([s, personCount, alarm]) => {
    const cmd = step(w, { now: start + s * 1000, personCount, alarm });
    return cmd ? [`${s}:${cmd}`] : [];
  });
}

describe("windowOpen", () => {
  it("is 00:00 up to 06:00 Bangkok time", () => {
    const at = (t: string) => windowOpen(Date.parse(`2026-12-26T${t}+07:00`), 0);
    expect(["23:59:59", "00:00:00", "05:59:59", "06:00:00", "21:00:00"].map(at)).toEqual([false, true, true, false, false]);
  });
  it("is open by day while the demo runs", () => {
    expect(windowOpen(DAY, DAY + 1)).toBe(true);
    expect(windowOpen(DAY, DAY)).toBe(false);
  });
});

describe("night watch", () => {
  it("sounds the siren once for a person and stops it after they left", () => {
    const w = newWatch();
    expect(run(w, [[0, 1, false], [2, 1, false], [6, 2, true], [60, 1, true], [62, 0, true], [64, 0, true], [67, 0, true], [73, 0, false], [100, 0, false]]))
      .toEqual(["0:A1", "67:A0"]);
  });

  it("does nothing by day, and starts at midnight for a person already there", () => {
    const w = newWatch();
    expect(run(w, [[0, 1, false]], DAY)).toEqual([]);
    expect(run(w, [[0, 1, false]])).toEqual(["0:A1"]);
  });

  it("ignores single missed frames, for the siren and for a silence", () => {
    const w = newWatch();
    expect(run(w, [[0, 1, false], [6, 1, true], [7, 0, true], [8, 1, true], [9, 0, true], [10, 1, true]])).toEqual(["0:A1"]);
    humanCommand(w, "A0", NIGHT + 11_000);
    expect(run(w, [[12, 0, true], [13, 1, false], [14, 0, false], [15, 1, false]])).toEqual([]);
    expect(w.silenced).toBe(true);
  });

  it("stays silent until the silenced person has left, then guards again", () => {
    const w = newWatch();
    run(w, [[0, 1, false], [6, 1, true]]);
    humanCommand(w, "A0", NIGHT + 7_000);
    expect(run(w, [[8, 1, true], [10, 1, false], [600, 1, false], [601, 0, false], [607, 0, false]])).toEqual([]);
    expect(w.silenced).toBe(false);
    expect(run(w, [[700, 1, false]])).toEqual(["700:A1"]);
  });

  it("re-arming with the person still there sounds the siren", () => {
    const w = newWatch();
    run(w, [[0, 1, false]]);
    humanCommand(w, "A0", NIGHT + 1_000);
    rearm(w);
    expect(run(w, [[2, 1, false]])).toEqual(["2:A1"]);
  });

  it("leaves the siren on when the detector goes quiet", () => {
    const w = newWatch();
    expect(run(w, [[0, 1, false], [6, 1, true], [40, null, true], [900, null, true]])).toEqual(["0:A1"]);
  });

  it("repeats a command the device did not take, slower after three tries", () => {
    const w = newWatch();
    expect(run(w, [[0, 1, false], [10, 1, false], [15, 1, false], [30, 1, false], [50, 1, false], [90, 1, false], [96, 1, true]]))
      .toEqual(["0:A1", "15:A1", "30:A1", "90:A1"]);
    expect(run(w, [[100, 0, true], [106, 0, true], [121, 0, true], [127, 0, false], [200, 0, false]])).toEqual(["106:A0", "121:A0"]);
  });

  it("still sends the stop when the person leaves before the siren was reported on", () => {
    const w = newWatch();
    expect(run(w, [[0, 1, false], [1, 0, false], [6, 0, false], [8, 0, true], [12, 0, true], [21, 0, true], [27, 0, false]]))
      .toEqual(["0:A1", "6:A0", "21:A0"]);
  });

  it("does not repeat forever when the device never reports its siren", () => {
    const w = newWatch();
    expect(run(w, [[0, 1, null], [15, 1, null], [30, 1, null], [90, 1, null], [300, 1, null]])).toEqual(["0:A1", "15:A1", "30:A1"]);
  });

  it("does not switch off a siren a human switched on", () => {
    const w = newWatch();
    run(w, [[0, 0, false]]);
    humanCommand(w, "A1", NIGHT);
    expect(run(w, [[2, 1, true], [10, 0, true], [20, 0, true]])).toEqual([]);
  });
});
