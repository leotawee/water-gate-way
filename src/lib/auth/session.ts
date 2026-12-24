import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";

export type SessionUser = { id: string; email: string; role: "viewer" | "operator" | "admin" };

export const SESSION_COOKIE = "wg_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // matches cookie max age

// WHY: store only sha256(token) so a DB leak does not yield usable session tokens.
// WHY MFA_ENABLED is a switch: it rolls MFA out after the migration and turns it off if mail delivery breaks.
const mfaRequired = (role: string) => role !== "viewer" && process.env.MFA_ENABLED === "1";

export const hashToken = (token: string) => createHash("sha256").update(token).digest();

export async function createSession(userId: string, mfaOk = false): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.query("insert into sessions (user_id, token_hash, expires_at, mfa_ok) values ($1, $2, $3, $4)", [
    userId,
    hashToken(token),
    expiresAt,
    mfaOk,
  ]);
  return { token, expiresAt };
}

async function findSession(token: string | undefined): Promise<{ user: SessionUser; pending: boolean } | null> {
  if (!token) return null;
  const { rows } = await db.query(
    `select u.id, u.email, u.role, s.mfa_ok
       from sessions s join users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > $2 and not u.disabled`,
    [hashToken(token), new Date()],
  );
  const row = rows[0] as (SessionUser & { mfa_ok: boolean }) | undefined;
  if (!row) return null;
  const { mfa_ok, ...user } = row;
  return { user, pending: !mfa_ok && mfaRequired(user.role) };
}

/** The signed-in user. A session still waiting for its second factor is nobody. */
export async function getSessionUser(token: string | undefined): Promise<SessionUser | null> {
  const found = await findSession(token);
  return found && !found.pending ? found.user : null;
}

/** The user who passed the first factor and still owes the second. */
export async function getPendingMfaUser(token: string | undefined): Promise<SessionUser | null> {
  const found = await findSession(token);
  return found?.pending ? found.user : null;
}

export async function revokeSession(token: string): Promise<void> {
  await db.query("delete from sessions where token_hash = $1", [hashToken(token)]);
}

export function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
    maxAge: Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000)),
  };
}
