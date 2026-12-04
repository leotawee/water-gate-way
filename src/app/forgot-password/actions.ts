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
        const link = `${appPublicUrl()}/reset-password?token=${token}`;
        // WHY table + inline styles: Gmail strips <style> tags and external CSS, so nothing fancier survives.
        const html = `<!doctype html><html lang="th"><meta charset="utf-8"><body style="margin:0;padding:24px;background:#f4f5f2;font-family:-apple-system,'Segoe UI',Roboto,'Noto Sans Thai','Noto Sans',sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border:1px solid #e1e4df;border-radius:12px;">
<tr><td style="padding:28px 32px 8px;">
<img src="${appPublicUrl()}/logo-mark.png" alt="" width="44" height="44" style="display:block;border-radius:10px;">
<h1 style="margin:16px 0 8px;font-size:20px;line-height:1.4;color:#142029;">ตั้งรหัสผ่านใหม่ให้บัญชีของคุณ</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:1.7;color:#55606a;">มีคำขอรีเซ็ตรหัสผ่านสำหรับบัญชีนี้ ลิงก์ด้านล่างใช้ได้ 30 นาที และใช้ได้ครั้งเดียว</p>
<a href="${link}" style="display:inline-block;background:#3860b0;color:#ffffff;font-weight:700;font-size:15px;text-decoration:none;padding:13px 28px;border-radius:8px;">ตั้งรหัสผ่านใหม่</a>
<p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#55606a;">ถ้าปุ่มไม่ทำงาน คัดลอกลิงก์นี้ไปวางในเบราว์เซอร์:<br><a href="${link}" style="color:#3860b0;word-break:break-all;">${link}</a></p>
</td></tr>
<tr><td style="padding:16px 32px 26px;border-top:1px solid #eef0ec;">
<p style="margin:0;font-size:12px;line-height:1.7;color:#7b858e;">ถ้าคุณไม่ได้ขอรีเซ็ตรหัสผ่าน ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้ตามปกติ<br>Water Gate Way · ระบบติดตามประตูน้ำแบบเรียลไทม์</p>
</td></tr>
</table></td></tr></table></body></html>`;
        await sendMail({
          to: email,
          subject: "รีเซ็ตรหัสผ่าน Water Gate Way",
          text: `ลิงก์ตั้งรหัสผ่านใหม่ (หมดอายุใน 30 นาที ใช้ได้ครั้งเดียว):\n${link}\n\nถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้`,
          html,
        });
      } catch (err) {
        console.error("[auth/requestReset] failed:", (err as Error).message);
      }
    });
  }

  // WHY redirect() outside try: it throws by design; the same destination for every non-rate-limited path.
  redirect("/forgot-password?sent=1");
}
