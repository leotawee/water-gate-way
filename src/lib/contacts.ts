import "server-only";
import { db } from "@/lib/db";

export type Contact = { id: string; name: string | null; role: "operator" | "admin"; phone: string | null; lineId: string | null };

/** Operators and admins that can be reached: no email (not needed to call someone), no disabled accounts.
 *  WHY explicit columns: this feeds a page for every operator, so only contact fields may leave the DB. */
export async function listContacts(): Promise<Contact[]> {
  const { rows } = await db.query(
    `select id, display_name, role, phone, line_id from users
     where role in ('operator','admin') and not disabled
     order by (role = 'admin') desc, display_name nulls last, created_at`,
  );
  return rows.map((r: { id: string; display_name: string | null; role: Contact["role"]; phone: string | null; line_id: string | null }) => ({
    id: r.id,
    name: r.display_name,
    role: r.role,
    phone: r.phone,
    lineId: r.line_id,
  }));
}
