import { describe, it, expect } from "vitest";
import { ALL_CAMERAS, CAMERAS_BY_GATE, camerasFor } from "./gates";

describe("gates", () => {
  it("camera allowlist covers every gate's streams", () => {
    expect(ALL_CAMERAS).toEqual({
      office1: true,
      office2: true,
      office3: true,
      "gate2-office1": true,
      "gate2-office2": true,
      "gate2-office3": true,
    });
  });

  it("gate-1 keeps the original stream names (go2rtc.yml on the live Pi is unchanged)", () => {
    expect(camerasFor("gate-1")).toEqual(["office1", "office2", "office3"]);
  });

  it("unknown gate -> no cameras (nothing to play)", () => {
    expect(camerasFor("gate-99")).toEqual([]);
  });

  // REGRESSION: a bare CAMERAS_BY_GATE[gateId] read let "constructor" resolve via Object.prototype.
  it("Object.prototype keys are not camera lists (gateId=constructor -> empty)", () => {
    expect(camerasFor("constructor")).toEqual([]);
    expect(camerasFor("hasOwnProperty")).toEqual([]);
  });

  it("every gate in the map has at least one camera", () => {
    for (const [gateId, cameras] of Object.entries(CAMERAS_BY_GATE)) {
      expect(cameras.length, gateId).toBeGreaterThan(0);
    }
  });
});
