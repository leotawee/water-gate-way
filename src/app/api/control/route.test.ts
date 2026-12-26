import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  user: null as null | { id: string; email: string; role: string },
  query: null as unknown as ReturnType<typeof import("vitest").vi.fn>,
  gate: null as null | { id: string; hasDevice: boolean },
}));

vi.mock("@/lib/db", () => {
  h.query = vi.fn(async () => ({ rows: [], rowCount: 1 }));
  return { db: { query: h.query } };
});

// Fake DAL: same contract as src/lib/auth/dal.ts without cookies/DB.
vi.mock("@/lib/auth/dal", async () => {
  const { NextResponse } = await import("next/server");
  class AuthError extends Error {
    constructor(readonly code: "unauthenticated" | "forbidden") {
      super(code);
      this.name = "AuthError";
    }
  }
  const rank: Record<string, number> = { viewer: 0, operator: 1, admin: 2 };
  return {
    AuthError,
    requireUser: vi.fn(async (min: string) => {
      if (!h.user) throw new AuthError("unauthenticated");
      if ((rank[h.user.role] ?? -1) < (rank[min] ?? Infinity)) throw new AuthError("forbidden");
      return h.user;
    }),
    authErrorResponse: (e: unknown) =>
      e instanceof AuthError
        ? NextResponse.json({ error: e.code === "unauthenticated" ? "unauthorized" : "forbidden" }, { status: e.code === "unauthenticated" ? 401 : 403 })
        : null,
  };
});

vi.mock("@/lib/control/forward", () => ({ forwardCommand: vi.fn(async () => "sent") }));

vi.mock("@/lib/gatesDb", () => ({
  // Fake gate lookup: same contract as getGate (active gate row, or null).
  getGate: vi.fn(async (id: string) =>
    h.gate && h.gate.id === id
      ? { id: h.gate.id, name: "Gate 1", lat: 0, lng: 0, hasDevice: h.gate.hasDevice }
      : null,
  ),
}));

const watch = vi.hoisted(() => ({ applyWatchCommand: vi.fn(() => true), noteHumanCommand: vi.fn() }));
vi.mock("@/lib/control/nightWatchRunner", () => watch);

import { POST } from "./route";
import { forwardCommand } from "@/lib/control/forward";
import { requireUser } from "@/lib/auth/dal";

const APP = "http://localhost:3000";
let seq = 0;

const audits = () =>
  h.query.mock.calls.filter(([sql]) => /insert into control_audit/i.test(sql as string)).map(([, p]) => p as unknown[]);

beforeEach(() => {
  vi.clearAllMocks();
  // WHY: controlByUser is a module singleton; a fresh user id per test keeps buckets independent.
  h.user = { id: `00000000-0000-0000-0000-${String(++seq).padStart(12, "0")}`, email: "op@x.co", role: "operator" };
  vi.mocked(forwardCommand).mockResolvedValue("sent");
  h.gate = { id: "gate-1", hasDevice: true };
});

// Every request names its gate; tests that omit it on purpose build their own body.
function req(body: unknown, headers: Record<string, string> = {}, raw = false) {
  if (body && typeof body === "object" && !Array.isArray(body) && !("gate" in body) && !raw) {
    body = { gate: "gate-1", ...body };
  }
  return new Request(`${APP}/api/control`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: APP, "x-forwarded-for": "10.0.0.1, 203.0.113.9", ...headers },
    body: raw ? (body as string) : JSON.stringify(body),
  });
}

describe("POST /api/control", () => {
  it("401 without session, forwardCommand not called", async () => {
    h.user = null;
    const res = await POST(req({ command: "P1" }) as never);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
    expect(forwardCommand).not.toHaveBeenCalled();
    expect(audits()).toHaveLength(0);
  });

  it("viewer -> 403, forwardCommand not called", async () => {
    h.user!.role = "viewer";
    const res = await POST(req({ command: "P1" }) as never);
    expect(res.status).toBe(403);
    expect(forwardCommand).not.toHaveBeenCalled();
  });

  it("ZZ -> 400 invalid_command + audit rejected", async () => {
    const res = await POST(req({ command: "ZZ" }) as never);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_command" });
    expect(forwardCommand).not.toHaveBeenCalled();
    expect(audits()).toEqual([[h.user!.id, "gate-1", "ZZ", "rejected", "203.0.113.9"]]);
  });

  it("malformed JSON -> 400 invalid_gate, no publish", async () => {
    const res = await POST(req("{not json", {}, true) as never);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_gate" });
    expect(forwardCommand).not.toHaveBeenCalled();
    expect(audits()).toEqual([[h.user!.id, "", "", "rejected", "203.0.113.9"]]);
  });

  // REGRESSION: a JSON body of `null` made `body.gate` throw -> unhandled 500 with no audit row.
  it("JSON null body -> 400 invalid_gate with one rejected audit row", async () => {
    const res = await POST(req("null", {}, true) as never);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_gate" });
    expect(forwardCommand).not.toHaveBeenCalled();
    expect(audits()).toEqual([[h.user!.id, "", "", "rejected", "203.0.113.9"]]);
  });

  it("unknown gate id -> 400 invalid_gate, nothing published, nothing audited as sent", async () => {
    const res = await POST(req({ gate: "gate-9", command: "P1" }) as never);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_gate" });
    expect(forwardCommand).not.toHaveBeenCalled();
  });

  it("gate without hardware -> 400 invalid_gate, nothing published", async () => {
    h.gate = { id: "gate-1", hasDevice: false };
    const res = await POST(req({ gate: "gate-1", command: "P1" }) as never);
    expect(res.status).toBe(400);
    expect(forwardCommand).not.toHaveBeenCalled();
  });

  it("gate-2 commands are forwarded with gate-2's id, audited as gate-2", async () => {
    h.gate = { id: "gate-2", hasDevice: true };
    const res = await POST(req({ gate: "gate-2", command: "P1" }) as never);
    expect(res.status).toBe(200);
    expect(forwardCommand).toHaveBeenCalledWith("gate-2", "P1");
    expect(audits()).toEqual([[h.user!.id, "gate-2", "P1", "sent", "203.0.113.9"]]);
  });

  it("valid -> 200 + audit sent (normalized command)", async () => {
    const res = await POST(req({ command: " p1 " }) as never);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, command: "P1" });
    expect(forwardCommand).toHaveBeenCalledWith("gate-1", "P1");
    expect(audits()).toEqual([[h.user!.id, "gate-1", "P1", "sent", "203.0.113.9"]]);
  });

  it("x-real-ip fallback, and null ip when no proxy header", async () => {
    await POST(req({ command: "P1" }, { "x-forwarded-for": "", "x-real-ip": "198.51.100.4" }) as never);
    await POST(req({ command: "P0" }, { "x-forwarded-for": "" }) as never);
    expect(audits().map((a) => a[4])).toEqual(["198.51.100.4", null]);
  });

  it("garbage x-forwarded-for on a valid command -> 200, audit ip null (insert cannot fail on inet)", async () => {
    const res = await POST(req({ command: "P1" }, { "x-forwarded-for": "x" }) as never);
    expect(res.status).toBe(200);
    expect(audits()).toEqual([[h.user!.id, "gate-1", "P1", "sent", null]]);
  });

  it("zone-id x-forwarded-for on a valid command -> 200, audit ip null", async () => {
    const res = await POST(req({ command: "P1" }, { "x-forwarded-for": "fe80::1%eth0" }) as never);
    expect(res.status).toBe(200);
    expect(audits()).toEqual([[h.user!.id, "gate-1", "P1", "sent", null]]);
  });

  it("audit insert failure with an ip retries once with ip null", async () => {
    h.query.mockRejectedValueOnce(new Error("invalid input syntax for type inet"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST(req({ command: "P1" }) as never);
    expect(res.status).toBe(200);
    expect(audits()).toEqual([
      [h.user!.id, "gate-1", "P1", "sent", "203.0.113.9"],
      [h.user!.id, "gate-1", "P1", "sent", null],
    ]);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("second command within the same second is 429, Retry-After 1, audit rate_limited", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const t0 = Date.parse("2026-01-01T00:00:00Z");
      vi.setSystemTime(t0);
      expect((await POST(req({ command: "P1" }) as never)).status).toBe(200);
      vi.setSystemTime(t0 + 500);
      const res = await POST(req({ command: "P1" }) as never);
      expect(res.status).toBe(429);
      expect(await res.json()).toEqual({ error: "rate_limited" });
      expect(res.headers.get("retry-after")).toBe("1");
      expect(forwardCommand).toHaveBeenCalledTimes(1);
      expect(audits().at(-1)).toEqual([h.user!.id, "gate-1", "P1", "rate_limited", "203.0.113.9"]);
    } finally {
      vi.useRealTimers();
    }
  });

  // Operator pattern: one press per second for 11 presses. Must never hit the limiter.
  it("11 commands one second apart all pass (1 command per second per user)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const t0 = Date.parse("2026-01-01T00:00:00Z");
      for (let i = 0; i < 11; i++) {
        vi.setSystemTime(t0 + i * 1000);
        expect((await POST(req({ command: "P1" }) as never)).status).toBe(200);
      }
      expect(forwardCommand).toHaveBeenCalledTimes(11);
    } finally {
      vi.useRealTimers();
    }
  });

  it("invalid commands do not consume the rate limit", async () => {
    for (let i = 0; i < 12; i++) await POST(req({ command: "ZZ" }) as never);
    expect((await POST(req({ command: "P1" }) as never)).status).toBe(200);
  });

  it("FastAPI 503 -> 502 to client, audit status failed", async () => {
    vi.mocked(forwardCommand).mockResolvedValue("failed");
    const res = await POST(req({ command: "P1" }) as never);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "device_unavailable" });
    expect(audits()).toEqual([[h.user!.id, "gate-1", "P1", "failed", "203.0.113.9"]]);
  });

  it("audit insert failure does not turn a sent command into an error", async () => {
    h.query.mockRejectedValueOnce(new Error("db down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST(req({ command: "P1" }) as never);
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("foreign Origin -> 403 before auth", async () => {
    const res = await POST(req({ command: "P1" }, { origin: "https://evil.example" }) as never);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden" });
    expect(requireUser).not.toHaveBeenCalled();
    expect(forwardCommand).not.toHaveBeenCalled();
  });

  it("missing Origin -> 403", async () => {
    const r = req({ command: "P1" });
    r.headers.delete("origin");
    const res = await POST(r as never);
    expect(res.status).toBe(403);
    expect(requireUser).not.toHaveBeenCalled();
  });

  it("Origin matching x-forwarded-proto + host (TLS at nginx) is accepted", async () => {
    const res = await POST(
      req({ command: "P1" }, { origin: "https://gate.example", "x-forwarded-proto": "https", host: "gate.example" }) as never,
    );
    expect(res.status).toBe(200);
  });

  it("Origin matching x-forwarded-host is accepted; mismatched scheme is not", async () => {
    const ok = await POST(
      req({ command: "P1" }, { origin: "https://gate.example", "x-forwarded-proto": "https", "x-forwarded-host": "gate.example" }) as never,
    );
    expect(ok.status).toBe(200);
    const bad = await POST(
      req({ command: "P1" }, { origin: "http://gate.example", "x-forwarded-proto": "https", host: "gate.example" }) as never,
    );
    expect(bad.status).toBe(403);
  });
});

describe("POST /api/control and the night watch", () => {
  const send = (command: string) => POST(req({ command }) as never);

  it("tells the watch about a siren command only after it went out", async () => {
    expect((await send("A0")).status).toBe(200);
    expect(watch.noteHumanCommand).toHaveBeenCalledExactlyOnceWith("gate-1", "A0");
    watch.noteHumanCommand.mockClear();
    h.user!.id += "b";
    vi.mocked(forwardCommand).mockResolvedValue("failed");
    expect((await send("A0")).status).toBe(502);
    expect(watch.noteHumanCommand).not.toHaveBeenCalled();
  });

  it("re-arms for an operator without touching the device, and audits it", async () => {
    expect((await send("REARM")).status).toBe(200);
    expect(watch.applyWatchCommand).toHaveBeenCalledExactlyOnceWith("gate-1", "REARM");
    expect(forwardCommand).not.toHaveBeenCalled();
    expect(audits()).toHaveLength(1);
  });

  it("lets only an admin start the demo", async () => {
    expect((await send("DEMO1")).status).toBe(403);
    expect(watch.applyWatchCommand).not.toHaveBeenCalled();
    h.user!.role = "admin";
    expect((await send("DEMO1")).status).toBe(200);
  });

  it("answers 502 when the automation is off", async () => {
    watch.applyWatchCommand.mockReturnValueOnce(false);
    expect((await send("REARM")).status).toBe(502);
  });

  it("denies a viewer", async () => {
    h.user!.role = "viewer";
    expect((await send("REARM")).status).toBe(403);
    expect(watch.applyWatchCommand).not.toHaveBeenCalled();
  });
});
