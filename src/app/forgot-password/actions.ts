"use server";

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
 * ADR-002: identical outcome for existing and unknown emails (no enumeration), identical even
 * when the mail service is unconfigured. The link base is APP_PUBLIC_URL — never request headers.
 */
export async function requestReset(_prev: ForgotState, form: FormData): Promise<ForgotState> {
  const raw = form.get("email");
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  // WHY still rate-limit before validation: garbage floods cost the same lookup as real requests.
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
    const token = await createResetToken(userId);
    // WHY its own try: a mail failure must not turn into a 500 or a different response.
    try {
      await sendMail({
        to: email,
        subject: "รีเซ็ตรหัสผ่าน Water Gate Way",
        text: `ลิงก์ตั้งรหัสผ่านใหม่ (หมดอายุใน 30 นาที ใช้ได้ครั้งเดียว):\n${appPublicUrl()}/reset-password?token=${token}\n\nถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้`,
      });
    } catch (err) {
      console.error("[auth/requestReset] mail failed:", (err as Error).message);
    }
  }

  // WHY redirect() outside try: it throws by design; the same destination for every non-rate-limited path.
  redirect("/forgot-password?sent=1");
}
