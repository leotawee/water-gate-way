import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireUser, authErrorResponse } from "@/lib/auth/dal";
import { deviceIdFor } from "@/lib/telemetry/recordLevel";
import { isGateId } from "@/lib/telemetry/topics";

export async function GET(request: NextRequest) {
  try {
    await requireUser();
    // WHY default gate-1: pre-multi-gate clients called without a gate param.
    const raw = new URL(request.url).searchParams.get("gate") ?? "gate-1";
    if (!isGateId(raw)) return NextResponse.json({ error: "invalid_gate" }, { status: 400 });
    const query = `
      SELECT id, device_id, water_height, measured_at
      FROM (
        SELECT id, device_id, water_height, measured_at
        FROM water_levels
        WHERE device_id = $1
        ORDER BY measured_at DESC
        LIMIT 24
      ) sub
      ORDER BY measured_at ASC;
    `;

    const { rows } = await db.query(query, [deviceIdFor(raw)]);
    return NextResponse.json(rows);
  } catch (error) {
    const denied = authErrorResponse(error);
    if (denied) return denied;
    // WHY: 503 + generic body so the dashboard cannot mistake an outage for real data.
    console.error('[API /water-level] DB error:', error);
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  }
}
