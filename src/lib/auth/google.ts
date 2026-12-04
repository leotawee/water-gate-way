import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";

// ADR-001: Google OIDC sign-in without dependencies. The ID token is fetched server-side from
// Google's token endpoint over TLS, so the payload needs claim checks, not signature verification.

const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const EXPECTED_ISS = "https://accounts.google.com";

export type GoogleConfig = { clientId: string; clientSecret: string; redirectUri: string };
export type FlowSecrets = { state: string; nonce: string; verifier: string };
export type GoogleIdentity = { sub: string; email: string };

export function googleConfig(): GoogleConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  // WHY null, not throw: an environment without the variables simply hides the Google button.
  if (!clientId || !clientSecret || !redirectUri) return null;
  return { clientId, clientSecret, redirectUri };
}

export function newFlowSecrets(): FlowSecrets {
  return { state: randomBytes(16).toString("base64url"), nonce: randomBytes(16).toString("base64url"), verifier: randomBytes(48).toString("base64url") };
}

/** Google requires the plain RFC 7636 "S256" form, not base64url(label) of the raw bytes. */
const s256 = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");

export function authUrl(cfg: GoogleConfig, s: FlowSecrets): string {
  const u = new URL(AUTH_ENDPOINT);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", cfg.clientId);
  u.searchParams.set("redirect_uri", cfg.redirectUri);
  u.searchParams.set("scope", "openid email");
  u.searchParams.set("state", s.state);
  u.searchParams.set("nonce", s.nonce);
  u.searchParams.set("code_challenge", s256(s.verifier));
  u.searchParams.set("code_challenge_method", "S256");
  // WHY explicit: without this Google may show account chooser/consent for previously approved apps.
  u.searchParams.set("prompt", "select_account");
  return u.toString();
}

function decodeIdToken(idToken: string): Record<string, unknown> | null {
  const part = idToken.split(".")[1];
  if (!part) return null;
  try {
    return JSON.parse(Buffer.from(part, "base64").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Verifies iss/aud/exp/nonce/email_verified and returns the stable identity; null on any mismatch. */
export function verifyIdToken(idToken: string, cfg: GoogleConfig, expectedNonce: string): GoogleIdentity | null {
  const c = decodeIdToken(idToken);
  if (!c) return null;
  const str = (k: string) => (typeof c[k] === "string" ? (c[k] as string) : null);
  if (c.iss !== EXPECTED_ISS && c.iss !== "accounts.google.com") return null;
  if (str("aud") !== cfg.clientId) return null;
  const exp = typeof c.exp === "number" ? c.exp : Number.NaN;
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return null;
  const sub = str("sub");
  const email = str("email");
  if (str("nonce") !== expectedNonce || !sub) return null;
  if (!email || email.length > 254 || c.email_verified !== true) return null;
  return { sub, email: email.toLowerCase() };
}

export async function exchangeCode(cfg: GoogleConfig, code: string, verifier: string): Promise<string | null> {
  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri,
      code_verifier: verifier,
    }),
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { id_token?: unknown };
  return typeof body.id_token === "string" ? body.id_token : null;
}

export function statesMatch(a: string | undefined, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

export type LinkedUser = { id: string; linkedBefore: boolean };

/**
 * ADR-001: no auto-provisioning. Matches an already-linked subject, else an admin-created account by
 * verified email that is not yet linked and not disabled. WHY clearing password_hash on first link
 * (Leo picked option "ข"): a password registered in advance for someone else's email must not
 * survive the Google link. WHY one transaction: link + wipe must land together (threat model row 3).
 */
export async function linkGoogleIdentity(identity: GoogleIdentity): Promise<LinkedUser | null> {
  const client = await db.connect();
  try {
    await client.query("begin");
    // WHY RETURNING target.google_sub (the old value): RETURNING sees post-update values from u, so
    // u.google_sub would always equal $1 and "first link" would never fire.
    const { rows } = await client.query(
      `update users u
          set google_sub = $1,
              password_hash = case when target.google_sub is null then '' else u.password_hash end
        from (select id, google_sub from users
               where not disabled and (google_sub = $1 or (email = $2 and google_sub is null))) target
        where u.id = target.id
        returning u.id, target.google_sub is not null as linked_before`,
      [identity.sub, identity.email],
    );
    const row = rows[0] as { id: string; linked_before: boolean } | undefined;
    if (!row) {
      await client.query("rollback");
      return null;
    }
    if (!row.linked_before) {
      // WHY: only on first link; a returning user must not be signed out of other devices each login.
      await client.query("delete from sessions where user_id = $1", [row.id]);
      await client.query("delete from remember_tokens where user_id = $1", [row.id]);
    }
    await client.query("commit");
    return { id: row.id, linkedBefore: row.linked_before };
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
