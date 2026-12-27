import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  client: null as null | (import("node:events").EventEmitter & { publish: ReturnType<typeof vi.fn> }),
  last: [] as { command: string; user_id: string | null }[],
  gate: (async () => ({ hasDevice: true })) as () => Promise<{ hasDevice: boolean } | null>,
  audits: [] as unknown[][],
}));

vi.mock("@/lib/telemetry/recordLevel", () => ({ recordLevel: vi.fn(async () => {}) }));
vi.mock("@/lib/gatesDb", () => ({ getGate: vi.fn(() => h.gate()) }));
vi.mock("@/lib/db", () => ({
  db: {
    query: vi.fn(async (sql: string, params: unknown[]) => {
      if (/^insert into control_audit/.test(sql)) h.audits.push(params);
      return { rows: /^select command/.test(sql) ? h.last : [] };
    }),
  },
}));
vi.mock("mqtt", () => ({
  connect: vi.fn(() => {
    h.client = Object.assign(new EventEmitter(), {
      subscribe: vi.fn(),
      publish: vi.fn((_t: string, _p: string, _o: unknown, cb: (e?: Error) => void) => cb()),
    });
    return h.client;
  }),
}));

import { applyWatchCommand, noteHumanCommand, startNightWatch, subscribeWatch } from "./nightWatchRunner";

const NIGHT = Date.parse("2026-12-26T01:00:00+07:00");
const sent = () => h.client!.publish.mock.calls.map(([topic, cmd]) => `${topic} ${cmd}`);
const settle = () => vi.advanceTimersByTimeAsync(0);
async function person(n: number, retain = false, topic = "water/gate/person") {
  h.client!.emit("message", topic, Buffer.from(JSON.stringify({ person_count: n })), { retain });
  await settle();
}
async function status(alarm: boolean, topic = "stm32/status/all") {
  h.client!.emit("message", topic, Buffer.from(JSON.stringify({ alarm: { state: alarm } })), { retain: false });
  await settle();
}
async function boot() {
  startNightWatch();
  h.client?.emit("connect");
  await status(false);
}

beforeEach(() => {
  vi.useFakeTimers({ now: NIGHT });
  const g = globalThis as { __wgTelemetry?: unknown; __wgNightWatch?: unknown };
  delete g.__wgTelemetry;
  delete g.__wgNightWatch;
  Object.assign(h, { client: null, last: [], audits: [], gate: async () => ({ hasDevice: true }) });
  vi.stubEnv("MQTT_URL", "mqtt://127.0.0.1:1883");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("night watch runner", () => {
  it("sounds the siren with no dashboard open and audits it without a user", async () => {
    await boot();
    await person(1);
    expect(sent()).toEqual(["stm32/cmd A1"]);
    expect(h.audits).toEqual([[null, "gate-1", "A1", "sent", null]]);
  });

  it("uses the gate's own command topic", async () => {
    await boot();
    await status(false, "stm32/gate-2/status");
    await person(1, false, "stm32/gate-2/person");
    expect(sent()).toEqual(["stm32/gate-2/cmd A1"]);
  });

  it("ignores the person count the broker replays on connect", async () => {
    await boot();
    await person(1, true);
    await status(false);
    expect(sent()).toEqual([]);
  });

  it.each(["TELEMETRY_RECORD", "NIGHT_WATCH"])("%s=0 never commands and reports nothing", async (name) => {
    vi.stubEnv(name, "0");
    startNightWatch();
    const seen: unknown[] = [];
    subscribeWatch("gate-1", (v) => seen.push(v));
    expect(applyWatchCommand("gate-1", "REARM")).toBe(false);
    expect(seen).toEqual([]);
    expect(h.client).toBeNull();
  });

  it("does not act on a person while the device itself is silent", async () => {
    await boot();
    vi.setSystemTime(NIGHT + 31_000);
    await person(1);
    expect(sent()).toEqual([]);
  });

  it("never commands a gate that is inactive or has no device", async () => {
    h.gate = async () => null;
    await boot();
    await person(1);
    expect(sent()).toEqual([]);
    expect(h.audits).toEqual([]);
  });

  it("turns off a siren it left on before a restart", async () => {
    h.last = [{ command: "A1", user_id: null }];
    await boot();
    await person(0);
    vi.setSystemTime(NIGHT + 6_000);
    await status(true);
    expect(sent()).toEqual(["stm32/cmd A0"]);
  });

  it("leaves a siren alone that a person switched on before a restart", async () => {
    h.last = [{ command: "A1", user_id: "u1" }];
    await boot();
    await person(0);
    vi.setSystemTime(NIGHT + 6_000);
    await status(true);
    expect(sent()).toEqual([]);
  });

  it("drops its command when a human switches the siren off during the gate lookup", async () => {
    let answer = (_: { hasDevice: boolean }) => {};
    h.gate = () => new Promise((r) => (answer = r));
    await boot();
    await person(1);
    noteHumanCommand("gate-1", "A0");
    answer({ hasDevice: true });
    await settle();
    expect(sent()).toEqual([]);
  });

  it("keeps guarding a known gate while the database is down", async () => {
    await boot();
    await person(1);
    noteHumanCommand("gate-1", "A0");
    applyWatchCommand("gate-1", "REARM");
    h.gate = async () => Promise.reject(new Error("db down"));
    await person(1);
    expect(sent()).toEqual(["stm32/cmd A1", "stm32/cmd A1"]);
  });

  it("tells open dashboards about silence, re-arm and a demo that ends by itself", async () => {
    await boot();
    const seen: unknown[] = [];
    subscribeWatch("gate-1", (v) => seen.push(v));
    await person(1);
    noteHumanCommand("gate-1", "A0");
    applyWatchCommand("gate-1", "REARM");
    applyWatchCommand("gate-1", "DEMO1");
    expect(seen).toEqual([
      { silenced: false, demoUntil: 0 },
      { silenced: true, demoUntil: 0 },
      { silenced: false, demoUntil: 0 },
      { silenced: false, demoUntil: NIGHT + 3_600_000 },
    ]);
  });
});
