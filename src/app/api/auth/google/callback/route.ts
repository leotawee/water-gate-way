import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { createSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/session";
import { exchangeCode, googleConfig, linkGoogleIdentity, statesMatch, verifyIdToken } from "@/lib/auth/google";
import { googleByIp } from "@/lib/auth/rateLimit";
import { safeNext } from "@/lib/auth/safeNext";
import { clientIp } from "@/lib/http/clientIp";

export const dynamic = "force-dynamic";

type Flow = { state: string; nonce: string; verifier: string; next: string };

const see = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
const back = (code: string, next: string) => see(`/login?google=${code}&next=${encodeURIComponent(safeNext(next))}`);

export async function GET(request: Request) {
  const jar = await cookies();
  const url = new URL(request.url);
  const state = url.searchParams.get("state") ?? undefined;
  const code = url.searchParams.get("code");
  // WHY: Google sends error=access_denied on user cancel; fold every failure into one generic login state.
  const rawFlow = jar.get("wg_goog")?.value;
  // WHY delete before validating: a flow cookie must be single-use even on the failure paths.
  jar.delete("wg_goog");

  let flow: Flow | null = null;
  try {
    flow = rawFlow ? (JSON.parse(rawFlow) as Flow) : null;
  } catch {
    flow = null;
  }
  const next = flow && typeof flow.next === "string" ? flow.next : "";
  if (!googleByIp.hit(clientIp(request.headers) ?? "unknown").ok) return back("429", next);
  if (!code || !flow || !statesMatch(state, flow.state)) return back("invalid", next);

  try {
    const cfg = googleConfig();
    if (!cfg) return back("invalid", next);
    const idToken = await exchangeCode(cfg, code, flow.verifier);
    const identity = idToken && verifyIdToken(idToken, cfg, flow.nonce);
    if (!identity) return back("invalid", next);

    // ADR-001: no auto-provisioning; first link wipes password + sessions + remember tokens
    // in one transaction (see linkGoogleIdentity).
    const user = await linkGoogleIdentity(identity);
    if (!user) return back("invalid", next);

    const { token, expiresAt } = await createSession(user.id);
    jar.set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
    try {
      await db.query("insert into action_audit (user_id, action, detail, ip) values ($1, 'login.ok', $2, $3)", [
        user.id,
        "google",
        clientIp(request.headers),
      ]);
    } catch {
      console.error("[auth/google] audit failed");
    }
    return see(safeNext(next));
  } catch (err) {
    console.error("[auth/google] callback failed:", (err as Error).message);
    return back("invalid", next);
  }
}
