import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireUser, authErrorResponse } from "@/lib/auth/dal";
import { controlByUser } from "@/lib/auth/rateLimit";
import { parseCommand } from "@/lib/control/commands";
import { forwardCommand } from "@/lib/control/forward";
import { getGate } from "@/lib/gatesDb";
import { clientIp } from "@/lib/http/clientIp";
import { sameOrigin } from "@/lib/http/sameOrigin";

type AuditStatus = "sent" | "rejected" | "failed" | "rate_limited";

const AUDIT_SQL = "insert into control_audit (user_id, gate_id, command, status, ip) values ($1, $2, $3, $4, $5)";

async function audit(userId: string, gateId: string, command: string, status: AuditStatus, ip: string | null) {
  try {
    await db.query(AUDIT_SQL, [userId, gateId, command, status, ip]);
  } catch (e) {
    // WHY: a lost audit row must not report a command that reached the pumps as an error.
    console.error("[API /control] audit insert failed:", e);
    if (ip === null) return;
    // WHY: defence in depth: an ip the inet column rejects must not drop the row; retry without it.
    try {
      await db.query(AUDIT_SQL, [userId, gateId, command, status, null]);
    } catch (e2) {
      console.error("[API /control] audit retry without ip failed:", e2);
    }
  }
}

/**
 * POST /api/control — body { gate, command } → 200 { ok, command } | 400 | 401 | 403 | 429 | 502.
 * The gate must exist, be active and have hardware (`gates.has_device`); only then is the command
 * published on that gate's command topic — a wrong gate id can never reach another cabinet.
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
    await audit(user.id, rawGate.slice(0, 16), typeof body.command === "string" ? body.command.slice(0, 32) : "", "rejected", ip);
    return NextResponse.json({ error: "invalid_gate" }, { status: 400 });
  }

  const cmd = parseCommand(body.command);
  if (!cmd) {
    // WHY: column is NOT NULL; cap stored attacker text.
    await audit(user.id, gate.id, typeof body.command === "string" ? body.command.slice(0, 32) : "", "rejected", ip);
    return NextResponse.json({ error: "invalid_command" }, { status: 400 });
  }

  const limit = controlByUser.hit(user.id);
  if (!limit.ok) {
    await audit(user.id, gate.id, cmd, "rate_limited", ip);
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
    );
  }

  const outcome = await forwardCommand(gate.id, cmd);
  await audit(user.id, gate.id, cmd, outcome, ip);
  return outcome === "sent"
    ? NextResponse.json({ ok: true, command: cmd })
    : NextResponse.json({ error: "device_unavailable" }, { status: 502 });
}
