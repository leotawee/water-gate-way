"use client";

import { useEffect, useState } from "react";
import type { WatchView } from "@/lib/control/nightWatch";
import type { GateStatus } from "@/lib/telemetry/parseStatus";
import { useRedirectToLogin } from "./useRedirectToLogin";

export type GateConn = "connecting" | "connected" | "disconnected";


const RETRY_MS = 5_000;

/** Live gate telemetry from the authenticated SSE stream (same origin, session cookie). */
export function useGateStatus(gateId: string): { status: GateStatus | null; conn: GateConn; watch: WatchView | null } {
  const [status, setStatus] = useState<GateStatus | null>(null);
  // null = the server's night watch is off, or has not reported yet.
  const [watch, setWatch] = useState<WatchView | null>(null);
  const [conn, setConn] = useState<GateConn>("connecting");

  const redirectToLogin = useRedirectToLogin();

  useEffect(() => {
    let es: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    let probing = false;

    const open = () => {
      es = new EventSource(`/api/status/stream?gate=${encodeURIComponent(gateId)}`);
      es.onmessage = (m) => {
        let e: { type?: string; state?: GateConn; status?: GateStatus; watch?: WatchView };
        try {
          e = JSON.parse(m.data);
        } catch {
          return;
        }
        if (e.type === "status" && e.status) setStatus(e.status);
        else if (e.type === "watch" && e.watch) setWatch(e.watch);
        else if (e.type === "conn" && (e.state === "connected" || e.state === "disconnected")) setConn(e.state);
      };
      es.onerror = () => {
        setConn("disconnected");
        if (probing) return;
        probing = true;
        // WHY: EventSource hides the status code; HEAD runs the same auth check without opening a stream.
        fetch(`/api/status/stream?gate=${encodeURIComponent(gateId)}`, { method: "HEAD", cache: "no-store" })
          .then((r) => r.status === 401)
          .catch(() => false)
          .then((unauthorized) => {
            probing = false;
            if (disposed) return;
            if (unauthorized) {
              es?.close();
              redirectToLogin();
              return;
            }
            // WHY: a non-200 response (e.g. 503) closes EventSource for good; reopen it ourselves.
            if (es?.readyState === EventSource.CLOSED && !retry) {
              retry = setTimeout(() => {
                retry = null;
                if (!disposed) open();
              }, RETRY_MS);
            }
          });
      };
    };

    open();
    return () => {
      disposed = true;
      if (retry) clearTimeout(retry);
      es?.close();
    };
  }, [gateId, redirectToLogin]);

  return { status, conn, watch };
}
