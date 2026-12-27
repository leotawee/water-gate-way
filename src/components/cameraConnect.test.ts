import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MSE_WINDOW_MS,
  WEBRTC_WINDOW_MS,
  canReceiveH264,
  ICE_CAP_MS,
  ICE_SETTLE_MS,
  MSE_PREFERRED_TTL_MS,
  forgetMse,
  preferredTransport,
  rememberMse,
  waitForIceCandidates,
} from "./cameraConnect";

describe("canReceiveH264", () => {
  const stub = (caps: { codecs: { mimeType: string }[] } | null | undefined) => {
    const g = globalThis as unknown as { RTCRtpReceiver?: unknown };
    if (caps === undefined) delete g.RTCRtpReceiver;
    else g.RTCRtpReceiver = { getCapabilities: () => caps };
  };

  it("is true when the WebRTC stack lists H.264 in any letter case", () => {
    stub({ codecs: [{ mimeType: "video/VP8" }, { mimeType: "video/H264" }] });
    expect(canReceiveH264()).toBe(true);
  });

  // REGRESSION: a codec-less Chromium used to pay the whole connect window on WebRTC it can never play.
  it("is false when only other codecs are listed", () => {
    stub({ codecs: [{ mimeType: "video/VP8" }, { mimeType: "video/VP9" }] });
    expect(canReceiveH264()).toBe(false);
    stub({ codecs: [] });
    expect(canReceiveH264()).toBe(false);
  });

  it("treats an unknown capability list as supported", () => {
    stub(null);
    expect(canReceiveH264()).toBe(true);
    stub(undefined);
    expect(canReceiveH264()).toBe(true);
  });
});

class FakePc extends EventTarget {
  iceGatheringState: RTCIceGatheringState = "new";
  localDescription: { sdp: string } | null = null;
  setState(s: RTCIceGatheringState) {
    this.iceGatheringState = s;
    this.dispatchEvent(new Event("icegatheringstatechange"));
  }
  candidate(line: string) {
    this.dispatchEvent(Object.assign(new Event("icecandidate"), { candidate: { candidate: line } }));
  }
}
const HOST = "candidate:1 1 udp 2122260223 192.168.1.5 50000 typ host generation 0";
const SRFLX = "candidate:2 1 udp 1686052607 203.0.113.9 50001 typ srflx raddr 192.168.1.5 rport 50000";

describe("waitForIceCandidates", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const track = (pc: FakePc) => {
    const state = { done: false };
    void waitForIceCandidates(pc as unknown as RTCPeerConnection).then(() => (state.done = true));
    return state;
  };

  // REGRESSION: the non-trickle offer was sent with 0 candidates because the first
  // `icegatheringstatechange` ("gathering") resolved the wait.
  it("does not resolve just because gathering started", async () => {
    const pc = new FakePc();
    const s = track(pc);
    pc.setState("gathering");
    await vi.advanceTimersByTimeAsync(ICE_SETTLE_MS * 2);
    expect(s.done).toBe(false);
  });

  it("resolves ICE_SETTLE_MS after the first srflx candidate", async () => {
    const pc = new FakePc();
    const s = track(pc);
    pc.setState("gathering");
    pc.candidate(HOST);
    await vi.advanceTimersByTimeAsync(ICE_SETTLE_MS * 2);
    expect(s.done).toBe(false); // host candidates alone are not enough
    pc.candidate(SRFLX);
    await vi.advanceTimersByTimeAsync(ICE_SETTLE_MS - 1);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(s.done).toBe(true);
  });

  it("gives up at ICE_CAP_MS when STUN never answers (host-only offer)", async () => {
    const pc = new FakePc();
    const s = track(pc);
    pc.setState("gathering");
    pc.candidate(HOST);
    await vi.advanceTimersByTimeAsync(ICE_CAP_MS - 1);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(s.done).toBe(true);
  });

  it("resolves at once when gathering completes", async () => {
    const pc = new FakePc();
    const s = track(pc);
    pc.setState("complete");
    await vi.advanceTimersByTimeAsync(0);
    expect(s.done).toBe(true);
  });

  it("resolves at once when gathering is already complete", async () => {
    const pc = new FakePc();
    pc.iceGatheringState = "complete";
    const s = track(pc);
    await vi.advanceTimersByTimeAsync(0);
    expect(s.done).toBe(true);
  });

  // The srflx event can fire between setLocalDescription() and our listener; the SDP already has it.
  it("sees a srflx candidate that is already in the local description", async () => {
    const pc = new FakePc();
    pc.localDescription = { sdp: `v=0\r\na=${SRFLX}\r\n` };
    const s = track(pc);
    await vi.advanceTimersByTimeAsync(ICE_SETTLE_MS - 1);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(s.done).toBe(true);
  });

  it("recognises a srflx line that ends right after the type (no raddr/rport)", async () => {
    const pc = new FakePc();
    const s = track(pc);
    pc.candidate("candidate:3 1 udp 1686052607 203.0.113.9 50002 typ srflx");
    await vi.advanceTimersByTimeAsync(ICE_SETTLE_MS);
    expect(s.done).toBe(true);
  });

  it("does not treat a host candidate that mentions srflx in its address as srflx", async () => {
    const pc = new FakePc();
    const s = track(pc);
    pc.candidate("candidate:4 1 udp 2122260223 192.168.1.5 50003 typ host generation 0");
    await vi.advanceTimersByTimeAsync(ICE_SETTLE_MS * 2);
    expect(s.done).toBe(false);
  });

  it("leaves no timers behind", async () => {
    const pc = new FakePc();
    track(pc);
    pc.candidate(SRFLX);
    await vi.advanceTimersByTimeAsync(ICE_SETTLE_MS);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("connect window policy", () => {
  // WebRTC's clock covers the ICE wait, the POST through the tunnel and the first keyframe.
  it("gives WebRTC room beyond the ICE cap but steps down soon on a UDP-blocked network", () => {
    expect(WEBRTC_WINDOW_MS).toBeGreaterThanOrEqual(ICE_CAP_MS + 1_000);
    expect(WEBRTC_WINDOW_MS).toBeLessThanOrEqual(5_000);
  });

  // Bounded: after both windows without a frame the tile shows the offline card instead of spinning.
  it("gives MSE a longer window while keeping the whole ladder short", () => {
    expect(MSE_WINDOW_MS).toBeGreaterThanOrEqual(8_000);
    expect(WEBRTC_WINDOW_MS + MSE_WINDOW_MS).toBeLessThanOrEqual(15_000);
  });
});

describe("preferredTransport / rememberMse", () => {
  const memory = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
  };

  it("starts with WebRTC when nothing is remembered or there is no storage", () => {
    expect(preferredTransport(memory(), 1_000)).toBe("webrtc");
    expect(preferredTransport(null, 1_000)).toBe("webrtc");
  });

  it("remembers MSE for MSE_PREFERRED_TTL_MS, then tries WebRTC again", () => {
    const store = memory();
    rememberMse(store, 1_000);
    expect(preferredTransport(store, 1_000 + MSE_PREFERRED_TTL_MS - 1)).toBe("mse");
    expect(preferredTransport(store, 1_000 + MSE_PREFERRED_TTL_MS)).toBe("webrtc");
  });

  it("forgetMse makes the next load start on WebRTC again", () => {
    const store = memory();
    rememberMse(store, 1_000);
    forgetMse(store);
    expect(preferredTransport(store, 1_001)).toBe("webrtc");
    expect(() => forgetMse(null)).not.toThrow();
  });

  it("ignores a corrupt value", () => {
    const store = memory();
    store.setItem("wgw.camera.mse-until", "not-a-number");
    expect(preferredTransport(store, 1_000)).toBe("webrtc");
  });

  it("survives storage that throws (Safari private mode)", () => {
    const boom = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    expect(preferredTransport(boom, 1_000)).toBe("webrtc");
    expect(() => rememberMse(boom, 1_000)).not.toThrow();
  });
});
