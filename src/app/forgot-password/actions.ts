"use server";

import { after } from "next/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createResetToken } from "@/lib/auth/passwordReset";
import { sendMail, appPublicUrl } from "@/lib/mail";
import { forgotByIp, forgotByEmailIp } from "@/lib/auth/rateLimit";
import { clientIp } from "@/lib/http/clientIp";

export type ForgotState = { error: "rate_limited"; retryAfterSec: number } | undefined;

const EMAIL_MAX = 254;

/**
 * ADR-002: identical outcome for existing and unknown emails (no enumeration). WHY after(): the
 * token insert + mail run after the response, so every non-rate-limited request does exactly one
 * SELECT and redirects the same way — a DB or mail failure cannot become an error page, which
 * would otherwise reveal that an email has an account.
 * The link base is APP_PUBLIC_URL — never request headers.
 */
export async function requestReset(_prev: ForgotState, form: FormData): Promise<ForgotState> {
  const raw = form.get("email");
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  // WHY rate-limit before validation: garbage floods cost the same lookup as real requests.
  const ip = clientIp(await headers()) ?? "unknown";
  const byIp = forgotByIp.hit(ip);
  if (!byIp.ok) return { error: "rate_limited", retryAfterSec: byIp.retryAfterSec };
  const byEmail = forgotByEmailIp.hit(`${ip}|${email}`);
  if (!byEmail.ok) return { error: "rate_limited", retryAfterSec: byEmail.retryAfterSec };

  let userId: string | undefined;
  if (email.length <= EMAIL_MAX) {
    // WHY not disabled: a disabled account must not be a way back in.
    const { rows } = await db.query("select id from users where email = $1 and not disabled limit 1", [email]);
    userId = (rows[0] as { id: string } | undefined)?.id;
  }

  if (userId) {
    // WHY its own try inside after(): a mail/DB failure is logged, never surfaced, never timed.
    after(async () => {
      try {
        const token = await createResetToken(userId);
        await sendMail({
          to: email,
          subject: "รีเซ็ตรหัสผ่าน Water Gate Way",
          text: `ลิงก์ตั้งรหัสผ่านใหม่ (หมดอายุใน 30 นาที ใช้ได้ครั้งเดียว):\n${appPublicUrl()}/reset-password?token=${token}\n\nถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้`,
        });
      } catch (err) {
        console.error("[auth/requestReset] failed:", (err as Error).message);
      }
    });
  }

  // WHY redirect() outside try: it throws by design; the same destination for every non-rate-limited path.
  redirect("/forgot-password?sent=1");
}
