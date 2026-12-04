"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { consumeResetToken } from "@/lib/auth/passwordReset";
import { forgotByIp } from "@/lib/auth/rateLimit";
import { clientIp } from "@/lib/http/clientIp";

export type ResetState = { error: "invalid" | "rate_limited" | "mismatch" | "password" } | undefined;

const PASSWORD_MIN = 8;
const PASSWORD_MAX = 1024;

/**
 * Consumes a reset token and sets the new password. The token hash lookup, expiry, single-use
 * flag and the wipe of sessions/remember tokens all happen inside consumeResetToken's transaction.
 * Errors are one generic "invalid" — expiry, reuse, unknown token and wrong format look the same.
 */
export async function resetPassword(_prev: ResetState, form: FormData): Promise<ResetState> {
  const ip = clientIp(await headers()) ?? "unknown";
  if (!forgotByIp.hit(ip).ok) return { error: "rate_limited" };

  const token = form.get("token");
  const password = form.get("password");
  const confirm = form.get("confirm");
  if (typeof token !== "string" || !token || typeof password !== "string") return { error: "invalid" };
  // WHY its own error: a user with a valid link who typed a short password must not read
  // "link invalid" and request a new one for nothing. Length reveals nothing about the token.
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) return { error: "password" };
  if (password !== confirm) return { error: "mismatch" };

  let userId: string | null = null;
  try {
    const result = await consumeResetToken(token, await hashPassword(password));
    userId = result?.userId ?? null;
  } catch (err) {
    console.error("[auth/resetPassword] failed:", (err as Error).message);
    return { error: "invalid" };
  }
  if (!userId) return { error: "invalid" };

  // WHY ids and ip only, never the token (hashed at rest, never logged).
  try {
    await db.query("insert into action_audit (user_id, action, ip) values ($1, 'password.reset', $2)", [
      userId,
      clientIp(await headers()),
    ]);
  } catch {
    console.error("[auth/resetPassword] audit failed");
  }

  redirect("/login?reset=1");
}
