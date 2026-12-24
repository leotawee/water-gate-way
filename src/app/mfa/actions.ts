"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { consumeMfaCode, sendMfaCode } from "@/lib/auth/mfa";
import { mfaByUser, mfaByUserDaily } from "@/lib/auth/rateLimit";
import { markRememberTokenMfa, REMEMBER_COOKIE } from "@/lib/auth/remember";
import { safeNext } from "@/lib/auth/safeNext";
import { getPendingMfaUser, SESSION_COOKIE } from "@/lib/auth/session";
import { clientIp } from "@/lib/http/clientIp";

export type MfaState = { message: "invalid" | "rate_limited" | "sent" | "failed" } | undefined;

export async function verifyMfa(_prev: MfaState, form: FormData): Promise<MfaState> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const user = await getPendingMfaUser(token);
  if (!user) redirect("/login");

  if (form.get("intent") === "resend") {
    const sent = await sendMfaCode(token!, user, true);
    return { message: sent === "pending" ? "failed" : sent };
  }
  if (!mfaByUser.hit(user.id).ok || !mfaByUserDaily.hit(user.id).ok) return { message: "rate_limited" };

  const raw = form.get("code");
  const code = typeof raw === "string" ? raw.replace(/\s/g, "") : "";
  const ok = /^\d{6}$/.test(code) && (await consumeMfaCode(token!, code));
  try {
    await db.query("insert into action_audit (user_id, action, ip) values ($1, $2, $3)", [
      user.id,
      ok ? "mfa.ok" : "mfa.fail",
      clientIp(await headers()),
    ]);
  } catch {
    console.error("[auth/mfa] audit failed");
  }
  if (!ok) return { message: "invalid" };

  await markRememberTokenMfa(jar.get(REMEMBER_COOKIE)?.value);
  const next = form.get("next");
  redirect(safeNext(typeof next === "string" ? next : null));
}
