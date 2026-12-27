import { NextResponse, type NextRequest } from "next/server";
import { requireUser, authErrorResponse } from "@/lib/auth/dal";
import { controlByUser } from "@/lib/auth/rateLimit";
import { auditCommand } from "@/lib/control/audit";
import { isWatchCommand, parseCommand } from "@/lib/control/commands";
import { forwardCommand } from "@/lib/control/forward";
import { applyWatchCommand, noteHumanCommand } from "@/lib/control/nightWatchRunner";
import { getGate } from "@/lib/gatesDb";
import { clientIp } from "@/lib/http/clientIp";
import { sameOrigin } from "@/lib/http/sameOrigin";

/**
 * POST /api/control — body { gate, command } → 200 { ok, command } | 400 | 401 | 403 | 429 | 502.
 * The gate must exist, be active and have hardware (`gates.has_device`); only then is the command
 * published on that gate's command topic — a wrong gate id can never reach another cabinet.
 * REARM / DEMO1 / DEMO0 steer the server's night watch instead of the device (demo: admin only).
 * Every outcome after auth writes exactly one control_audit row with the gate id.
 */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  let user;
  try {
    user = await requireUser("operator");
  } catch (e) {
    const denied = authErrorResponse(e);
    if (denied) return denied;
    console.error("[API /control] auth lookup failed:", e);
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
  const ip = clientIp(request.headers);

  let body: { gate?: unknown; command?: unknown };
  try {
    // WHY `?? {}`: JSON `null` parses to null; reading .gate on it must not 500 without an audit row.
    body = (await request.json()) ?? {};
  } catch {
    body = {};
  }
  const rawGate = typeof body.gate === "string" ? body.gate : "";
  // WHY DB lookup, not a regex only: the regex says the id is well-formed; the row says the gate
  // exists, is active and actually has a device to command. No row -> nothing is published.
  // WHY the try: a DB outage must read 503, not a raw 500.
  let gate;
  try {
    gate = await getGate(rawGate);
  } catch (e) {
    console.error("[API /control] gate lookup failed:", e);
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
  if (!gate || !gate.hasDevice) {
    await auditCommand(user.id, rawGate.slice(0, 16), typeof body.command === "string" ? body.command.slice(0, 32) : "", "rejected", ip);
    return NextResponse.json({ error: "invalid_gate" }, { status: 400 });
  }

  const watch = isWatchCommand(body.command) ? body.command : null;
  // WHY admin only: the demo lets the siren sound by day.
  if (watch && watch !== "REARM" && user.role !== "admin") {
    await auditCommand(user.id, gate.id, watch, "rejected", ip);
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const cmd = watch ?? parseCommand(body.command);
  if (!cmd) {
    // WHY: column is NOT NULL; cap stored attacker text.
    await auditCommand(user.id, gate.id, typeof body.command === "string" ? body.command.slice(0, 32) : "", "rejected", ip);
    return NextResponse.json({ error: "invalid_command" }, { status: 400 });
  }

  const limit = controlByUser.hit(user.id);
  if (!limit.ok) {
    await auditCommand(user.id, gate.id, cmd, "rate_limited", ip);
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
    );
  }

  const outcome = isWatchCommand(cmd)
    ? applyWatchCommand(gate.id, cmd) ? "sent" : "failed"
    : await forwardCommand(gate.id, cmd);
  if (outcome === "sent" && (cmd === "A1" || cmd === "A0")) noteHumanCommand(gate.id, cmd);
  await auditCommand(user.id, gate.id, cmd, outcome, ip);
  return outcome === "sent"
    ? NextResponse.json({ ok: true, command: cmd })
    : NextResponse.json({ error: "device_unavailable" }, { status: 502 });
}
