/**
 * MQTT topic mapping for the multi-gate layout.
 *
 * Canonical topics are per gate: `stm32/<gateId>/status` and `stm32/<gateId>/cmd`.
 * Gate-1 keeps the legacy flat topics (`stm32/status/all`, `stm32/cmd`, person topic
 * `water/gate/person`) until its Pi is upgraded; the mapping below is the only place
 * that knows about them. // TECH DEBT: drop the legacy aliases once both cabinets'
 * firmware publishes/subscribes the canonical topics.
 */

const GATE_ID = /^gate-[0-9]{1,4}$/;

export const LEGACY_STATUS_TOPIC = "stm32/status/all";
export const LEGACY_COMMAND_TOPIC = "stm32/cmd";
/** The Pi's YOLO detector for gate-1; per-gate detectors move to `stm32/<gateId>/person`. */
export const LEGACY_PERSON_TOPIC = "water/gate/person";

export function isGateId(v: string): boolean {
  return GATE_ID.test(v);
}

/** The gate a published status topic belongs to, or null for unknown topics. */
export function gateFromStatusTopic(topic: string): string | null {
  if (topic === LEGACY_STATUS_TOPIC) return "gate-1";
  const m = /^stm32\/(gate-[0-9]{1,4})\/status$/.exec(topic);
  return m ? m[1] : null;
}

/** Gate the person-detector topic belongs to, or null. */
export function gateFromPersonTopic(topic: string): string | null {
  if (topic === LEGACY_PERSON_TOPIC) return "gate-1";
  const m = /^stm32\/(gate-[0-9]{1,4})\/person$/.exec(topic);
  return m ? m[1] : null;
}

/**
 * Topic to publish one command on. WHY: gate-1 keeps the legacy topic — its cmd_node
 * only subscribes there; every other gate gets its own per-gate command topic.
 */
export function commandTopicFor(gateId: string): string {
  return gateId === "gate-1" ? LEGACY_COMMAND_TOPIC : `stm32/${gateId}/cmd`;
}

/** The extra status topic from MQTT_TOPIC_STATUS (ai-receiver's Format A) rides gate-1. */
export function extraStatusTopic(): string | null {
  const t = process.env.MQTT_TOPIC_STATUS;
  return t && t !== LEGACY_STATUS_TOPIC ? t : null;
}
