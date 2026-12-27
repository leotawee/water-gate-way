export type Transport = "webrtc" | "mse";

// WHY: the relay is non-trickle, so the offer must already carry a server-reflexive (srflx) candidate or
// the Pi cannot punch a hole towards a phone off the LAN/tailnet. Measured in Chrome: host candidates
// arrive at ~5 ms, srflx at ~50 ms, and the "complete" event never arrives (so waiting for it burns the cap).
export const ICE_SETTLE_MS = 250; // collect a little more after the first srflx (IPv6, second interface)
export const ICE_CAP_MS = 2_500; // STUN blocked: send a host-only offer rather than hang

// WHY: a dead feed must never spin like it is loading. Each transport gets its own bounded window from
// the start of its attempt; when it closes without a frame the ladder steps down (WebRTC → MSE) or the
// tile shows the offline card, and only the manual retry starts a new window — no automatic retry loop.
// WebRTC's window must fit the ICE cap plus a POST through the tunnel and the wait for the first
// keyframe, but stay short: a UDP-blocked phone must not sit on a transport that cannot work.
export const WEBRTC_WINDOW_MS = 4_000;
// MSE rides the HTTP proxy (no ICE to negotiate), so its window is mostly tunnel latency + first keyframe;
// it gets the full old budget, for a stream that opens but never delivers a frame.
export const MSE_WINDOW_MS = 10_000;

type IcePc = Pick<RTCPeerConnection, "iceGatheringState" | "localDescription" | "addEventListener" | "removeEventListener">;

// WHY \b and no surrounding spaces: a srflx line may end right after the type when raddr/rport are omitted.
const SRFLX = /\btyp srflx\b/;

/** Resolves when the offer is worth sending: gathering complete, ICE_SETTLE_MS after the first srflx, or the cap. */
export function waitForIceCandidates(pc: IcePc, capMs = ICE_CAP_MS, settleMs = ICE_SETTLE_MS): Promise<void> {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === "complete") return resolve();
    let settle: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      clearTimeout(cap);
      clearTimeout(settle);
      pc.removeEventListener("icecandidate", onCandidate);
      pc.removeEventListener("icegatheringstatechange", onState);
      resolve();
    };
    const startSettle = () => {
      if (settle === undefined) settle = setTimeout(finish, settleMs);
    };
    const onCandidate = (e: Event) => {
      if (SRFLX.test((e as RTCPeerConnectionIceEvent).candidate?.candidate ?? "")) startSettle();
    };
    // WHY check the state: the first change is "gathering" (it just started), not "complete".
    const onState = () => {
      if (pc.iceGatheringState === "complete") finish();
    };
    const cap = setTimeout(finish, capMs);
    pc.addEventListener("icecandidate", onCandidate);
    pc.addEventListener("icegatheringstatechange", onState);
    // WHY: a srflx event can fire between setLocalDescription() and the listener above; the SDP already has it.
    if (SRFLX.test(pc.localDescription?.sdp ?? "")) startSettle();
  });
}

// shortcut: per-browser memory with a TTL, no network-change detection; upgrade if phones roam between Wi-Fi and 4G often.
const MSE_UNTIL_KEY = "wgw.camera.mse-until";
export const MSE_PREFERRED_TTL_MS = 10 * 60_000;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** After WebRTC failed here and MSE then played, start the next page loads on MSE for a while instead of paying the timeouts again. */
export function rememberMse(store: Store | null, nowMs: number): void {
  try {
    store?.setItem(MSE_UNTIL_KEY, String(nowMs + MSE_PREFERRED_TTL_MS));
  } catch {
    // storage blocked (private mode): the tile still falls back, it just forgets
  }
}

/** Forget the fallback (MSE itself is failing): the next page load tries WebRTC first. */
export function forgetMse(store: Store | null): void {
  try {
    store?.removeItem(MSE_UNTIL_KEY);
  } catch {
    // storage blocked: nothing was remembered either
  }
}

export function preferredTransport(store: Store | null, nowMs: number): Transport {
  try {
    const until = Number(store?.getItem(MSE_UNTIL_KEY));
    return Number.isFinite(until) && until > nowMs ? "mse" : "webrtc";
  } catch {
    return "webrtc";
  }
}

/** True when this browser's WebRTC stack can receive H.264 — the only video codec go2rtc sends here.
 * An unknown capability list counts as supported: a wrong "no" would skip a path that works. */
export function canReceiveH264(): boolean {
  const codecs = globalThis.RTCRtpReceiver?.getCapabilities?.("video")?.codecs;
  return !codecs || codecs.some((c) => c.mimeType.toLowerCase() === "video/h264");
}
