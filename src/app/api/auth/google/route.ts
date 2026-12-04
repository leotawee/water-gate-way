import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { authUrl, googleConfig, newFlowSecrets } from "@/lib/auth/google";
import { googleByIp } from "@/lib/auth/rateLimit";
import { clientIp } from "@/lib/http/clientIp";

export const dynamic = "force-dynamic";

// ADR-001. Unauthenticated endpoint: per-IP limit like login/restore.
// WHY relative Location: request.url carries the server hostname, not the Host the browser used
// (same reasoning as /api/auth/restore).
const see = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const cfg = googleConfig();
  if (!cfg) return see("/login?google=0");

  const dest = request.headers.get("sec-fetch-dest");
  // WHY: only a top-level navigation may start a flow; prefetch/fetch would burn quota and cookies.
  if (dest !== null && dest !== "document") return new NextResponse(null, { status: 400, headers: { "Cache-Control": "no-store" } });

  if (!googleByIp.hit(clientIp(request.headers) ?? "unknown").ok) return see("/login?google=429");

  const secrets = newFlowSecrets();
  const next = new URL(request.url).searchParams.get("next") ?? "";
  const jar = await cookies();
  // WHY one cookie carries the whole flow: state, nonce, verifier and the validated next path.
  jar.set("wg_goog", JSON.stringify({ ...secrets, next }), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return see(authUrl(cfg, secrets));
}
