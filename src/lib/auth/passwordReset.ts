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

/**
 * Single-use consume + password set + wipe in one transaction.
 * WHY the token row is the update target: under READ COMMITTED a concurrent consume re-checks only
 * the token row's new snapshot, so used tokens cannot be spent twice (threat model row 2).
 * WHY `not disabled` on the user update: an outstanding link of a disabled account must not work.
 * WHY killing the user's other outstanding links: a reset invalidates every older email.
 */
export async function consumeResetToken(token: string, passwordHash: string): Promise<ConsumeResult> {
  const client = await db.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query(
      `update password_resets
          set used_at = now()
        where token_hash = $1 and used_at is null and expires_at > now()
        returning user_id`,
      [hashToken(token)],
    );
    const row = rows[0] as { user_id: string } | undefined;
    if (!row) {
      await client.query("rollback");
      return null;
    }
    const { rows: users } = await client.query(
      "update users set password_hash = $1 where id = $2 and not disabled returning id",
      [passwordHash, row.user_id],
    );
    if (!(users[0] as { id: string } | undefined)) {
      await client.query("rollback");
      return null;
    }
    await client.query("update password_resets set used_at = now() where user_id = $1 and used_at is null", [row.user_id]);
    // WHY wipe: a stolen session or remember token must not survive a password the attacker did not choose.
    await client.query("delete from sessions where user_id = $1", [row.user_id]);
    await client.query("delete from remember_tokens where user_id = $1", [row.user_id]);
    await client.query("commit");
    return { userId: row.user_id };
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
