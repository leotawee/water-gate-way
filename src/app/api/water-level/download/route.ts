import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { requireUser, authErrorResponse } from '@/lib/auth/dal';
import { deviceIdFor } from '@/lib/telemetry/recordLevel';
import { isGateId } from '@/lib/telemetry/topics';

const CSV_DAYS = 90;
const CSV_MAX_ROWS = 200_000;

export async function GET(request: NextRequest) {
  try {
    await requireUser();
    // WHY default gate-1: pre-multi-gate clients called without a gate param.
    const raw = new URL(request.url).searchParams.get('gate') ?? 'gate-1';
    if (!isGateId(raw)) return NextResponse.json({ error: 'invalid_gate' }, { status: 400 });
    // WHY bounded: the old query read the whole table into a 256 MB container, so one viewer could take the app down
    // as the table grows. 90 days matches the retention in the system diagram.
    // shortcut: fixed window, no ?from/?to; add them when a customer needs a custom range.
    const query = `
      SELECT id, device_id, water_height, measured_at
      FROM water_levels
      WHERE device_id = $1
        AND measured_at >= now() - ($2::int * interval '1 day')
      ORDER BY measured_at DESC
      LIMIT $3;
    `;

    const { rows } = await db.query(query, [deviceIdFor(raw), CSV_DAYS, CSV_MAX_ROWS]);

    const csvHeader = 'id,device_id,water_height,measured_at\n';
    const csvRows = rows
      .map(
        (r) =>
          `${r.id},${r.device_id},${r.water_height},${new Date(
            r.measured_at
          ).toISOString()}`
      )
      .join('\n');

    return new NextResponse(csvHeader + csvRows, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': 'attachment; filename="water_levels_report.csv"',
      },
    });
  } catch (error) {
    const denied = authErrorResponse(error);
    if (denied) return denied;
    // WHY: no file on failure; a 503 JSON error is distinguishable from a CSV download.
    console.error('[API /water-level/download] DB error:', error);
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  }
}
