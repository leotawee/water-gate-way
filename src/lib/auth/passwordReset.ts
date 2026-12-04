import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";

const TTL_MS = 30 * 60 * 1000;
const hashToken = (t: string) => createHash("sha256").update(t).digest();

export type ResetRequestResult = { token: string | null };

/** Issues a single-use reset token for one user. Callers must not branch on whether an email matched. */
export async function createResetToken(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.query(
    "insert into password_resets (user_id, token_hash, expires_at) values ($1, $2, $3)",
    [userId, hashToken(token), new Date(Date.now() + TTL_MS)],
  );
  return token;
}

export type ConsumeResult = { userId: string } | null;

/** Single-use consume + password set + session/remember wipe in one transaction (threat model rows 2-3). */
export async function consumeResetToken(token: string, passwordHash: string): Promise<ConsumeResult> {
  const client = await db.connect();
  try {
    await client.query("begin");
    // WHY one UPDATE: expiry, unused and match are enforced at consume time, so a replayed or
    // expired token can never set a password even under a concurrent request.
    const { rows } = await client.query(
      `update users u
          set password_hash = $1
        from password_resets pr
        where pr.token_hash = $2 and pr.expires_at > now() and pr.used_at is null and u.id = pr.user_id
        returning u.id, pr.id as reset_id`,
      [passwordHash, hashToken(token)],
    );
    const row = rows[0] as { id: string; reset_id: string } | undefined;
    if (!row) {
      await client.query("rollback");
      return null;
    }
    await client.query("update password_resets set used_at = now() where id = $1", [row.reset_id]);
    // WHY wipe: a stolen session or remember token must not survive a password the attacker did not choose.
    await client.query("delete from sessions where user_id = $1", [row.id]);
    await client.query("delete from remember_tokens where user_id = $1", [row.id]);
    await client.query("commit");
    return { userId: row.id };
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
