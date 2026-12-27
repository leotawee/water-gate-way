"use client";

// WebRTC (WHEP relay through /api/camera/webrtc) is the primary transport; MSE fMP4 over
// /api/camera/stream is the fallback when UDP is blocked. See the stream effect below.
import { useEffect, useRef, useState } from "react";
import { VideocameraOffIcon } from "@solar-icons/react/linear/videocamera-off";
import { DangerTriangleIcon } from "@solar-icons/react/linear/danger-triangle";
import { useRedirectToLogin } from "@/hooks/useRedirectToLogin";
import {
  MSE_WINDOW_MS,
  WEBRTC_WINDOW_MS,
  canReceiveH264,
  forgetMse,
  preferredTransport,
  rememberMse,
  waitForIceCandidates,
  type Transport,
} from "./cameraConnect";
import { liveEdgeAction } from "./liveEdge";

interface Go2RTCPlayerProps {
  streamName: string;
  label?: string;
}

type Status = "connecting" | "connected" | "offline" | "unsupported";

// WHY: a frozen picture must not stay labelled LIVE; playback progress is the only reliable signal.
const STALL_MS = 8_000;
// Same STUN the proven v1.0 dashboard used; go2rtc.yml carries its own STUN candidate for the Pi side.
const ICE_SERVERS: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];

// localStorage throws in some Safari privacy modes; the policy helpers accept null.
function browserStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// Safari on iOS 17.1+ exposes MSE only as ManagedMediaSource.
type MSCtor = typeof MediaSource;
function mediaSourceCtor(): MSCtor | null {
  const w = window as unknown as { ManagedMediaSource?: MSCtor; MediaSource?: MSCtor };
  return w.ManagedMediaSource ?? w.MediaSource ?? null;
}

/**
 * Live camera tile. Transport: WebRTC first — the browser trades SDP offers with go2rtc on the Pi
 * through the one-shot authenticated relay (/api/camera/webrtc), then media flows P2P over UDP and
 * never touches the server or the Cloudflare tunnel (which cuts long streams). When WebRTC fails, or
 * shows no frame within its own window, the tile steps down to the MSE fMP4 fallback over the HTTP
 * proxy, which gets a fresh window; if that also ends without a frame, the tile goes offline (a quiet
 * error card). The manual ลองใหม่ button runs the ladder again from WebRTC, and so does returning to the
 * tab unless an MSE fallback is still remembered.
 * A browser that cannot decode H.264 on either transport (a Chromium build without proprietary codecs)
 * gets the "unsupported" card instead: the camera is fine, and a retry cannot change the answer.
 * WHY: a dead feed must never spin like it is loading.
 */
export default function Go2RTCPlayer({ streamName, label }: Go2RTCPlayerProps) {
  const [status, setStatus] = useState<Status>("connecting");
  // Bumping `attempt` remounts <video> and opens a fresh stream.
  const [attempt, setAttempt] = useState(0);
  // WHY lazy: a phone that already fell back to MSE should not pay the WebRTC window again on every page load.
  const [transport, setTransport] = useState<Transport>(() =>
    typeof window === "undefined" ? "webrtc" : preferredTransport(browserStore(), Date.now()),
  );
  // WHY: a hidden tab drops the stream so the server closes it and frees the slot.
  const [hidden, setHidden] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastProgress = useRef(0);
  // True between "WebRTC gave up, MSE started" and the first MSE frame: only then is the fallback worth remembering.
  const fellBack = useRef(false);
  // The live attempt's teardown, so a failure (or a closed window) can stop an in-flight connection at once.
  const stop = useRef<() => void>(() => {});

  // Transports this browser cannot play H.264 on. Both at once is a browser limit, not an outage.
  const unplayable = useRef<Record<Transport, boolean>>({ webrtc: false, mse: false });

  const reconnect = () => {
    setStatus("connecting");
    setAttempt((n) => n + 1);
  };
  // Manual retry: nothing automatic behind it — the user decides when to run the ladder again.
  const retry = () => {
    fellBack.current = false;
    setTransport("webrtc");
    reconnect();
  };
  const fail = () => {
    // Offline is terminal; a late failure from an already-stopped attempt must not restart anything.
    if (status !== "connected" && status !== "connecting") return;
    // WHY now, not at effect cleanup: a late event from this attempt must not count against the next one.
    stop.current();
    // A drop while playing (peer blip, the 10-min server cut): a fresh bounded window reconnects.
    if (status === "connected") {
      reconnect();
      return;
    }
    if (transport === "webrtc") {
      // One step down the ladder: the peer path is likely blocked — try MSE over the HTTP proxy.
      fellBack.current = true; // remembered only once MSE actually plays (a Pi outage fails both transports)
      setTransport("mse");
      setAttempt((n) => n + 1);
      return;
    }
    // MSE failed too (relay caps, Pi down): do not keep new page loads pinned to it.
    forgetMse(browserStore());
    setStatus(unplayable.current.webrtc && unplayable.current.mse ? "unsupported" : "offline");
  };
  // WHY: effects below capture these by closure; a ref keeps them current without re-running the stream effect.
  const redirectToLogin = useRedirectToLogin();
  const actions = useRef({ fail, reconnect, redirectToLogin });
  actions.current = { fail, reconnect, redirectToLogin };

  useEffect(() => {
    const onVisibilityChange = () => {
      const isHidden = document.visibilityState === "hidden";
      setHidden(isHidden);
      if (!isHidden) {
        // Returning to the tab starts one fresh bounded window — the only automatic reconnect
        // (nobody watches a hidden tab; a wall dashboard heals on the next glance).
        // WHY re-pick the transport here and never in reconnect(): a short outage must not pin the tab to MSE,
        // but a drop while playing should resume on the transport that was just working.
        fellBack.current = false;
        setTransport(preferredTransport(browserStore(), Date.now()));
        setStatus("connecting");
        setAttempt((n) => n + 1);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  // The stream.
  useEffect(() => {
    const video = videoRef.current;
    if (hidden || !video) return;
    const abort = new AbortController();
    let teardown: () => void = () => {};
    stop.current = () => teardown();

    // ---- WebRTC (primary): SDP relay, then P2P media straight from the Pi. ----
    if (transport === "webrtc") {
      // An offer is built from these capabilities, so skipping costs nothing: no window, no orphan on the Pi.
      if (!canReceiveH264()) unplayable.current.webrtc = true;
      if (typeof RTCPeerConnection === "undefined" || unplayable.current.webrtc) {
        actions.current.fail();
        return;
      }
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS, iceCandidatePoolSize: 4 });
      let closed = false;
      pc.addTransceiver("video", { direction: "recvonly" });
      pc.addTransceiver("audio", { direction: "recvonly" });
      pc.ontrack = (e) => {
        if (closed) return;
        video.srcObject = e.streams[0];
        void video.play().catch(() => {});
      };
      pc.onconnectionstatechange = () => {
        if (closed) return;
        const st = pc.connectionState;
        if (st === "failed" || st === "disconnected") actions.current.fail();
        // "closed" only happens from our own cleanup during unmount — nothing to do.
      };

      const run = async () => {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        // WHY wait for candidates: the relay is non-trickle — an offer without a srflx candidate cannot be
        // reached from a phone off the LAN/tailnet (the Pi has nothing to punch towards).
        await waitForIceCandidates(pc);
        // WHY: the tile may have been hidden or retried during the wait; an offer posted now would leave an
        // orphan consumer on the Pi (go2rtc keeps it ~30 s).
        if (closed) return;
        const res = await fetch(`/api/camera/webrtc?src=${encodeURIComponent(streamName)}`, {
          method: "POST",
          headers: { "Content-Type": "application/sdp" },
          body: pc.localDescription?.sdp ?? "",
          cache: "no-store",
          signal: abort.signal,
        });
        if (res.status === 401) {
          actions.current.redirectToLogin();
          return;
        }
        if (!res.ok) throw new Error(`relay ${res.status}`);
        const answer = await res.text();
        if (!answer.startsWith("v=0")) throw new Error("go2rtc returned a non-SDP answer");
        if (!closed) await pc.setRemoteDescription({ type: "answer", sdp: answer });
      };

      teardown = () => {
        closed = true;
        abort.abort(); // also cancels a POST that is already in flight
        try {
          pc.close();
        } catch {
          // already closed — nothing to do
        }
        video.srcObject = null;
      };
      run().catch((e: unknown) => {
        if (abort.signal.aborted || closed) return;
        if (process.env.NODE_ENV !== "production") console.debug(`[camera-webrtc] ${streamName}:`, e);
        actions.current.fail();
      });

      return () => teardown();
    }

    // ---- MSE fallback: fMP4 over the HTTP proxy (survives UDP-blocked networks). ----
    const src = `/api/camera/stream?src=${encodeURIComponent(streamName)}&n=${attempt}`;
    const MS = mediaSourceCtor();
    let objectUrl: string | null = null;

    // Fallback without MSE: plain progressive playback, started explicitly (autoplay alone never starts it).
    if (!MS) {
      video.src = src;
      const start = () => void video.play().catch(() => {});
      video.addEventListener("loadeddata", start);
      teardown = () => {
        video.removeEventListener("loadeddata", start);
        video.removeAttribute("src");
        video.load();
      };
      return () => teardown();
    }

    const run = async () => {
      const res = await fetch(src, { cache: "no-store", signal: abort.signal });
      if (res.status === 401) {
        actions.current.redirectToLogin();
        return;
      }
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || !res.body) throw new Error(`stream ${res.status} ${type}`);
      if (!MS.isTypeSupported(type)) {
        // go2rtc serves H.264 only: an MSE that cannot take it will never play this stream.
        unplayable.current.mse = true;
        throw new Error(`codec ${type}`);
      }

      const ms = new MS();
      objectUrl = URL.createObjectURL(ms);
      // WHY: ManagedMediaSource only opens when remote playback (AirPlay) is disabled.
      video.disableRemotePlayback = true;
      video.src = objectUrl;
      await new Promise<void>((resolve) => ms.addEventListener("sourceopen", () => resolve(), { once: true }));
      const sb = ms.addSourceBuffer(type);
      sb.mode = "segments";
      ms.duration = Infinity;

      const queue: Uint8Array<ArrayBuffer>[] = [];
      const pump = () => {
        if (sb.updating || queue.length === 0 || ms.readyState !== "open") return;
        try {
          sb.appendBuffer(queue.shift()!);
        } catch {
          // QuotaExceededError: drop the backlog and resync at the live edge on the next fragment.
          queue.length = 0;
        }
      };
      sb.addEventListener("updateend", () => {
        const b = sb.buffered;
        const act = liveEdgeAction(
          b.length ? { start: b.start(0), end: b.end(b.length - 1), currentTime: video.currentTime } : null,
        );
        if (act.seekTo !== null) video.currentTime = act.seekTo;
        if (act.trimBefore !== null && !sb.updating) {
          sb.remove(0, act.trimBefore);
          return; // the remove fires updateend again, which pumps the queue
        }
        if (video.paused) void video.play().catch(() => {});
        pump();
      });

      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        // The server ends each stream after 10 minutes (session re-check): fail() reconnects a playing tile.
        // A body that ends before the first frame is an MSE failure; reconnecting here would loop without pause.
        if (done) return actions.current.fail();
        // WHY: fetch body chunks are always backed by a plain ArrayBuffer (never shared memory).
        queue.push(value as Uint8Array<ArrayBuffer>);
        pump();
      }
    };

    teardown = () => {
      abort.abort(); // closes the HTTP stream, so the server frees the slot
      video.removeAttribute("src");
      video.load();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    run().catch((e: unknown) => {
      if (abort.signal.aborted) return;
      if (process.env.NODE_ENV !== "production") console.debug(`[camera] ${streamName}:`, e);
      actions.current.fail();
    });

    return () => teardown();
  }, [attempt, hidden, streamName, transport]);

  // Connect window: one bounded clock per transport. `attempt` is deliberately not a dependency, so a
  // reconnect before a first frame (the progressive fallback's `ended`) cannot restart it. Closing without
  // a frame is a failure like any other: WebRTC steps down to MSE, MSE goes offline.
  useEffect(() => {
    if (status !== "connecting" || hidden) return;
    const id = window.setTimeout(
      () => actions.current.fail(),
      transport === "webrtc" ? WEBRTC_WINDOW_MS : MSE_WINDOW_MS,
    );
    return () => clearTimeout(id);
  }, [status, hidden, transport]);

  // Stall watchdog: no playback progress for 8 s while connected means a frozen picture; reconnect.
  useEffect(() => {
    if (status !== "connected" || hidden) return;
    const id = setInterval(() => {
      if (Date.now() - lastProgress.current > STALL_MS) actions.current.reconnect();
    }, 2_000);
    return () => clearInterval(id);
  }, [status, hidden]);

  // WHY: labels come from the grid position (กล้อง 1, กล้อง 2, …); the fallback never shows a raw stream id.
  const displayLabel = label ?? "กล้อง";

  const down = status === "offline" || status === "unsupported";

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      {!hidden && (
        <video
          ref={videoRef}
          key={attempt}
          muted
          playsInline
          aria-label={displayLabel}
          className="h-full w-full object-cover"
          onPlaying={() => {
            lastProgress.current = Date.now();
            if (transport === "mse" && fellBack.current) {
              fellBack.current = false;
              rememberMse(browserStore(), Date.now());
            }
            setStatus("connected");
          }}
          onTimeUpdate={() => {
            lastProgress.current = Date.now();
          }}
          // MSE sources never end; this only fires on the progressive fallback.
          onEnded={() => setTimeout(reconnect, 1_000)}
        />
      )}

      {/* Status: dot + word (never colour alone). z-10 keeps both chips readable above the
          connecting/failed overlays instead of dimmed underneath them. */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
        <span
          aria-hidden="true"
          className={`size-2.5 rounded-full transition-colors duration-(--dur-base) ${
            status === "connected" ? "bg-on" : down ? "bg-danger" : "bg-warn"
          }`}
        />
        <span className="text-xs font-bold text-white">
          {status === "connected"
            ? "สด"
            : status === "connecting"
              ? "กำลังเชื่อมต่อ"
              : status === "unsupported"
                ? "ไม่รองรับ"
                : "ออฟไลน์"}
        </span>
      </div>

      {/* Camera label: small white chip */}
      <div className="absolute bottom-3 left-3 z-10 rounded-md bg-white px-2 py-1">
        <span className="text-xs font-bold text-fg">{displayLabel}</span>
      </div>

      {/* WHY one persistent overlay: connecting/offline flip (10-min server cut, stall reconnect, tab
          return); the motion policy (globals.css) reserves keyframes for one-shot appearances, so
          visibility is a class toggle on a never-unmounting overlay instead of conditional mounts. */}
      <div
        aria-hidden={status === "connected" || undefined}
        className={`cam-overlay absolute inset-0 flex items-center justify-center ${
          down ? "bg-black/80" : "bg-black/60"
        } ${status === "connected" ? "pointer-events-none opacity-0" : "opacity-100"}`}
      >
        {status === "connecting" && (
          <div className="size-8 rounded-full border-2 border-white/80 border-t-transparent animate-spin" />
        )}
        {down && (
          <div role="status" className="flex max-w-full flex-col items-center gap-3 px-4 text-center">
            {status === "unsupported" ? (
              <DangerTriangleIcon aria-hidden="true" className="size-8 text-white/80" />
            ) : (
              <VideocameraOffIcon aria-hidden="true" className="size-8 text-white/80" />
            )}
            <p className="text-sm font-bold text-white">
              {status === "unsupported" ? "เบราว์เซอร์นี้ไม่รองรับวิดีโอ" : "กล้องออฟไลน์"}
            </p>
            <p className="text-xs text-white/70">
              {status === "unsupported"
                ? "เปิดด้วย Chrome หรือ Edge เพื่อรับชมกล้องสด"
                : "ไม่สามารถเชื่อมต่อสตรีมได้"}
            </p>
            {status === "offline" && (
              <button
                onClick={retry}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md border border-white/40 bg-transparent px-4 text-sm font-bold text-white transition-colors duration-150 hover:bg-white/10"
              >
                ลองใหม่
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
