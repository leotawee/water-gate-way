import "server-only";
import { db } from "@/lib/db";

export type AuditStatus = "sent" | "rejected" | "failed" | "rate_limited";

const AUDIT_SQL = "insert into control_audit (user_id, gate_id, command, status, ip) values ($1, $2, $3, $4, $5)";

/** One control_audit row. `userId` null = the night watch sent it, not a person. */
export async function auditCommand(userId: string | null, gateId: string, command: string, status: AuditStatus, ip: string | null) {
  try {
    await db.query(AUDIT_SQL, [userId, gateId, command, status, ip]);
  } catch (e) {
    // WHY: a lost audit row must not report a command that reached the pumps as an error.
    console.error("[control/audit] insert failed:", e);
    if (ip === null) return;
    // WHY: defence in depth: an ip the inet column rejects must not drop the row; retry without it.
    try {
      await db.query(AUDIT_SQL, [userId, gateId, command, status, null]);
    } catch (e2) {
      console.error("[control/audit] retry without ip failed:", e2);
    }
  }
}
