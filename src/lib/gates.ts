export type Gate = { id: string; name: string; lat: number; lng: number; hasDevice: boolean };

/**
 * go2rtc stream names the camera proxy may request, per gate. WHY in code, not the DB: the
 * stream names live in go2rtc.yml on each Pi — one config per cabinet, so a code map is the
 * single source of truth until a cabinet can add cameras without a deploy. gate-1 keeps the
 * original stream names; new gates prefix theirs so the global allowlist cannot collide.
 * // TECH DEBT: move to a `cameras jsonb` column on `gates` when cameras change per cabinet.
 */
export const CAMERAS_BY_GATE: Readonly<Record<string, readonly string[]>> = {
  "gate-1": ["office1", "office2", "office3"],
  "gate-2": ["gate2-office1", "gate2-office2", "gate2-office3"],
};

/** Every stream name the proxy may request, across all gates (the proxy's allowlist). */
export const ALL_CAMERAS: Readonly<Record<string, true>> = Object.fromEntries(
  Object.values(CAMERAS_BY_GATE).flat().map((c) => [c, true as const]),
);

export function camerasFor(gateId: string): readonly string[] {
  // WHY Object.hasOwn: a URL-supplied gate id like "constructor" must not reach Object.prototype.
  return Object.hasOwn(CAMERAS_BY_GATE, gateId) ? CAMERAS_BY_GATE[gateId] : [];
}
