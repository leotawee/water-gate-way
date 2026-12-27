import "server-only";
import { connect, type MqttClient } from "mqtt";
import { parseStatus, type GateStatus } from "./parseStatus";
import { recordLevel } from "./recordLevel";
import {
  LEGACY_PERSON_TOPIC,
  LEGACY_STATUS_TOPIC,
  extraStatusTopic,
  gateFromPersonTopic,
  gateFromStatusTopic,
} from "./topics";

export type ConnState = "connected" | "disconnected";
export type StatusEvent = { type: "status"; status: GateStatus } | { type: "conn"; state: ConnState };
type Listener = (e: StatusEvent) => void;

/** Everything that is per gate: last status, its listeners, its detector reading. */
type GateState = {
  last: GateStatus | null;
  listeners: Set<Listener>;
  lastWarn: number;
  /** Latest person count from the detector and when it arrived (ms); never part of `last`'s freshness. */
  person: { n: number; at: number } | null;
};

/** One MQTT connection for the whole process; state fans out per gate. */
type State = {
  client: MqttClient | null;
  conn: ConnState;
  gates: Map<string, GateState>;
  /** Hears every live reading of every gate, with or without a dashboard open. */
  onLive: ((gateId: string, status: GateStatus) => void) | null;
};

const MAX_PAYLOAD = 64 * 1024;
// A detector count older than this is not shown (the detector may have died; the STM32 status keeps flowing).
const PERSON_MAX_AGE_MS = 30_000;
const WARN_EVERY_MS = 60_000;
const PUBLISH_TIMEOUT_MS = 5_000;

// WHY: globalThis survives Next dev hot reloads, so one broker connection per process, not per reload.
const g = globalThis as typeof globalThis & { __wgTelemetry?: State };

// WHY: a bounded ceiling on known gates. Anyone who can publish could mint unlimited gate ids
// under stm32/+/status|person; each would grow this Map and a level recorder until the
// 256 MB container dies. // TECH DEBT: replace with an allowlist of active gates from the DB.
const MAX_GATES = 64;

function gateState(s: State, gateId: string): GateState | null {
  let gs = s.gates.get(gateId);
  if (!gs) {
    if (s.gates.size >= MAX_GATES) return null;
    gs = { last: null, listeners: new Set(), lastWarn: -Infinity, person: null };
    s.gates.set(gateId, gs);
  }
  return gs;
}

function emit(gs: GateState, e: StatusEvent) {
  for (const l of gs.listeners) {
    try {
      l(e);
    } catch (err) {
      console.error("[telemetry] listener failed:", err instanceof Error ? err.message : "unknown");
    }
  }
}

function setConn(s: State, conn: ConnState) {
  if (s.conn === conn) return;
  s.conn = conn;
  // The connection is shared, so every gate's listeners hear about it.
  for (const gs of s.gates.values()) emit(gs, { type: "conn", state: conn });
}

// WHY: never echo the payload; it is untrusted and may be large.
// WHY not recordLevel here: person messages can arrive every few seconds; recording the merged
// status would duplicate water-level rows between real radar readings. Detection only mutates
// personCount, never the level source.
function personCountFrom(payload: Buffer): number | null {
  if (payload.length > MAX_PAYLOAD) return null;
  try {
    const o: unknown = JSON.parse(payload.toString("utf8"));
    if (typeof o !== "object" || o === null || Array.isArray(o) || !("person_count" in o)) return null;
    const v: unknown = o.person_count;
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    if (typeof v === "string" && v.trim() !== "") {
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    }
    return null;
  } catch {
    return null;
  }
}

function applyPerson(s: State, gateId: string, gs: GateState, payload: Buffer) {
  const n = personCountFrom(payload);
  if (n === null) return;
  gs.person = { n, at: Date.now() };
  // WHY: no status yet -> nothing to show; the count is merged into the first real status.
  if (!gs.last) return;
  // WHY: receivedAt is deliberately NOT touched. It means "when the STM32 last reported", and isStale()
  // trusts it; a detector message must never make a dead device look fresh.
  const merged = { ...gs.last, personCount: n };
  gs.last = merged;
  emit(gs, { type: "status", status: merged });
  s.onLive?.(gateId, merged);
}

/** A real status carries no person count; add the detector's latest while it is still fresh. */
function withPerson(gs: GateState, status: GateStatus): GateStatus {
  if (status.personCount !== null || !gs.person) return status;
  return Date.now() - gs.person.at <= PERSON_MAX_AGE_MS ? { ...status, personCount: gs.person.n } : status;
}

function warnBadPayload(gs: GateState, topic: string) {
  const now = Date.now();
  if (now - gs.lastWarn < WARN_EVERY_MS) return;
  gs.lastWarn = now;
  console.warn(`[telemetry] dropped unparseable message on ${topic}`);
}

function start(s: State) {
  const url = process.env.MQTT_URL;
  if (!url) {
    console.error("[telemetry] MQTT_URL is not set; telemetry stream stays disconnected");
    return;
  }
  const client = connect(url, {
    username: process.env.MQTT_USERNAME || undefined,
    password: process.env.MQTT_PASSWORD || undefined,
    reconnectPeriod: 5_000,
    // WHY: publish() must fail while offline, not queue and deliver a stale pump command after a reconnect.
    queueQoSZero: false,
  });
  s.client = client;

  // WHY `stm32/+/status`: every future gate is covered by one wildcard subscription; the legacy
  // flat topics stay until both cabinets' firmware speaks the canonical per-gate layout.
  const extra = extraStatusTopic();
  const topics = [
    ...new Set([
      LEGACY_STATUS_TOPIC,
      LEGACY_PERSON_TOPIC,
      "stm32/+/status",
      "stm32/+/person",
      ...(extra ? [extra] : []),
    ]),
  ];

  client.on("connect", () => {
    setConn(s, "connected");
    // WHY: subscribe on every connect; a clean session after reconnect drops subscriptions.
    client.subscribe(topics, (err) => {
      if (err) console.error("[telemetry] subscribe failed:", err.message);
    });
  });
  client.on("offline", () => setConn(s, "disconnected"));
  client.on("close", () => setConn(s, "disconnected"));
  client.on("error", (err) => {
    console.error("[telemetry] mqtt error:", err.message);
    setConn(s, "disconnected");
  });
  client.on("message", (topic, payload, packet) => {
    // The broker replays the last stored message on every (re)connect; it may be hours old.
    const replayed = packet?.retain === true;
    const personGate = gateFromPersonTopic(topic);
    if (personGate) {
      // WHY drop: an old "1 person" would sound the siren at every restart. The detector repeats itself every 5 s.
      if (replayed) return;
      const gs = gateState(s, personGate);
      if (gs) applyPerson(s, personGate, gs, payload);
      return;
    }
    const gateId = gateFromStatusTopic(topic) ?? (extra && topic === extra ? "gate-1" : null);
    // An unknown topic (another tenant's device, a typo) is ignored, never parsed.
    if (!gateId) return;
    const gs = gateState(s, gateId);
    if (!gs) {
      console.warn(`[telemetry] dropped message for unknown gate ${gateId} (gate cap reached)`);
      return;
    }
    let status: GateStatus | null = null;
    if (payload.length <= MAX_PAYLOAD) {
      try {
        status = parseStatus(JSON.parse(payload.toString("utf8")), new Date());
      } catch {
        status = null;
      }
    }
    if (!status) return warnBadPayload(gs, topic);
    status = withPerson(gs, status);
    gs.last = status;
    void recordLevel(gateId, status);
    emit(gs, { type: "status", status });
    if (!replayed) s.onLive?.(gateId, status);
  });
}

// WHY: the connection must start at server boot, not on the first visitor, or nothing is recorded while nobody has the dashboard open.
export function startTelemetry(): void {
  state();
}

/** One process-wide hook for the night watch. */
export function onLiveStatus(fn: (gateId: string, status: GateStatus) => void): void {
  state().onLive = fn;
}

function state(): State {
  if (!g.__wgTelemetry) {
    const s: State = { client: null, conn: "disconnected", gates: new Map(), onLive: null };
    g.__wgTelemetry = s;
    start(s);
  }
  return g.__wgTelemetry;
}

/**
 * Publishes through the same connection as the status subscriber. Resolves true once mqtt.js has
 * written the message to the broker connection; false when the broker is not connected, mqtt.js
 * reports an error, or nothing happens within 5 s. QoS 0: at most once, never retried or replayed.
 * Delivery to the subscriber is not confirmed; the status stream shows the effect.
 */
export function publish(topic: string, payload: string): Promise<boolean> {
  const s = state();
  const client = s.client;
  if (!client || s.conn !== "connected") return Promise.resolve(false);
  // WHY not Promise.withResolvers: the prod image is node:20.20.2-bookworm-slim (Dockerfile), which has no withResolvers.
  return new Promise((resolve) => {
    // shortcut: a callback arriving after the timeout is ignored (promise already settled), so a
    // slow write may report "failed" for a command that went out; acceptable, commands are idempotent.
    const timer = setTimeout(() => resolve(false), PUBLISH_TIMEOUT_MS);
    client.publish(topic, payload, { qos: 0 }, (err) => {
      clearTimeout(timer);
      if (err) console.error("[telemetry] publish failed:", err.message);
      resolve(!err);
    });
  });
}

/** Listener gets the current conn state (and last status, if any) immediately, then live events — for this gate only. */
export function subscribeStatus(gateId: string, listener: Listener): () => void {
  const s = state();
  const gs = gateState(s, gateId);
  // Gate cap reached: nothing to attach to; the stream stays connected but silent.
  if (!gs) {
    console.warn(`[telemetry] no state for gate ${gateId} (gate cap reached)`);
    return () => {};
  }
  gs.listeners.add(listener);
  try {
    listener({ type: "conn", state: s.conn });
    if (gs.last) listener({ type: "status", status: gs.last });
  } catch (err) {
    console.error("[telemetry] listener failed:", err instanceof Error ? err.message : "unknown");
  }
  return () => {
    gs.listeners.delete(listener);
  };
}
