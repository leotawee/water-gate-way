import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  user: null as null | { id: string; role: string },
  unsubscribe: null as unknown as ReturnType<typeof import("vitest").vi.fn>,
  /** hasDevice of the looked-up gate; null -> no gate row at all. */
  gate: true as boolean | null,
}));

vi.mock("@/lib/auth/dal", async () => {
  const { NextResponse } = await import("next/server");
  class AuthError extends Error {
    constructor(readonly code: "unauthenticated" | "forbidden") {
      super(code);
    }
  }
  return {
    AuthError,
    requireUser: vi.fn(async () => {
      if (!h.user) throw new AuthError("unauthenticated");
      return h.user;
    }),
    authErrorResponse: (e: unknown) =>
      e instanceof AuthError ? NextResponse.json({ error: "unauthorized" }, { status: 401 }) : null,
  };
});

vi.mock("@/lib/telemetry/broker", () => {
  h.unsubscribe = vi.fn();
  return { subscribeStatus: vi.fn(() => h.unsubscribe) };
});

vi.mock("@/lib/gatesDb", () => ({
  // Fake gate lookup: same contract as getGate (active gate row, or null).
  getGate: vi.fn(async (id: string) =>
    h.gate === null ? null : { id, name: "G", lat: 0, lng: 0, hasDevice: h.gate },
  ),
}));

import { GET, HEAD } from "./route";

const get = (gate?: string) =>
  GET(new Request("http://localhost:3000/api/status/stream" + (gate ? `?gate=${gate}` : "")));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/status/stream", () => {
  it("requires a session", async () => {
    h.user = null;
    expect((await get()).status).toBe(401);
  });

  it("caps open streams at 6 per user and frees a slot when one closes", async () => {
    h.user = { id: "sse-a", role: "viewer" };
    const open = [];
    for (let i = 0; i < 6; i++) {
      const res = await get();
      expect(res.status).toBe(200);
      open.push(res);
    }
    const refused = await get();
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ error: "too_many_streams" });

    await open[0].body!.cancel(); // the tab closed
    expect(h.unsubscribe).toHaveBeenCalledTimes(1);
    expect((await get()).status).toBe(200);
    await Promise.all(open.slice(1).map((r) => r.body!.cancel()));
  });

  it("counts per user, not globally", async () => {
    h.user = { id: "sse-b", role: "viewer" };
    const mine = [];
    for (let i = 0; i < 6; i++) mine.push(await get());
    h.user = { id: "sse-c", role: "viewer" };
    const theirs = await get();
    expect(theirs.status).toBe(200);
    await theirs.body!.cancel();
    await Promise.all(mine.map((r) => r.body!.cancel()));
  });

  it("does not leak a slot when the same stream is cancelled twice", async () => {
    h.user = { id: "sse-d", role: "viewer" };
    const res = await get();
    await res.body!.cancel();
    await res.body!.cancel().catch(() => {});
    const again = [];
    for (let i = 0; i < 6; i++) again.push(await get());
    expect(again.every((r) => r.status === 200)).toBe(true);
    expect((await get()).status).toBe(429);
    await Promise.all(again.map((r) => r.body!.cancel()));
  });
});

describe("gate scoping", () => {
  it("streams only the requested gate and passes it to subscribeStatus", async () => {
    h.user = { id: "sse-f", role: "viewer" };
    h.gate = true;
    const res = await get("gate-2");
    expect(res.status).toBe(200);
    expect(vi.mocked((await import("@/lib/telemetry/broker")).subscribeStatus)).toHaveBeenCalledWith(
      "gate-2",
      expect.any(Function),
    );
    await res.body!.cancel();
  });

  it("400 on a malformed gate id without subscribing", async () => {
    h.user = { id: "sse-g", role: "viewer" };
    const res = await get("../etc/passwd");
    expect(res.status).toBe(400);
    expect(h.unsubscribe).not.toHaveBeenCalled();
  });

  // REGRESSION: the broker keeps bounded per-gate state; without this check a self-signup could
  // open streams for gate-2..gate-999, fill the cap, and starve the real cabinets.
  it("404 on a gate that has no row, without subscribing", async () => {
    h.user = { id: "sse-h", role: "viewer" };
    h.gate = null;
    const res = await get("gate-777");
    expect(res.status).toBe(404);
    expect(h.unsubscribe).not.toHaveBeenCalled();
  });

  it("404 on a gate without hardware, without subscribing", async () => {
    h.user = { id: "sse-i", role: "viewer" };
    h.gate = false;
    const res = await get("gate-2");
    expect(res.status).toBe(404);
    expect(h.unsubscribe).not.toHaveBeenCalled();
  });
});

describe("HEAD /api/status/stream", () => {
  it("is the cheap auth probe: 200 with a session and never opens a stream", async () => {
    h.user = { id: "sse-e", role: "viewer" };
    expect((await HEAD()).status).toBe(200);
    h.user = null;
    expect((await HEAD()).status).toBe(401);
  });
});
