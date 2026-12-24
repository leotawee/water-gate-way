import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { appPublicUrl, sendMail } from "@/lib/mail";
import { mfaSendByUser } from "./rateLimit";
import { hashToken } from "./session";

const TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;

// WHY keyed with the session token (never stored): a database leak cannot brute-force six digits.
const hashCode = (token: string, code: string) => createHmac("sha256", token).update(code).digest();

// WHY tables and inline styles: Gmail strips <style> and external CSS. The digits stay one text node so they
// can be copied or autofilled; letter-spacing does the grouping.
const codeEmail = (code: string) => `<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;padding:24px 12px;background:#f3f6fb;font-family:-apple-system,'Segoe UI',Roboto,'Noto Sans Thai','Noto Sans',sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">รหัสใช้ได้ 5 นาที ห้ามบอกรหัสนี้กับใคร</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background:#ffffff;border:1px solid #e1e4df;border-radius:16px;">
<tr><td align="center" style="padding:32px 24px 8px;">
<img src="${appPublicUrl()}/logo.png" alt="Water Gate Way" width="150" height="55" style="display:block;border:0;color:#202068;font-size:18px;font-weight:700;">
<h1 style="margin:24px 0 8px;font-size:20px;line-height:1.4;color:#142029;">รหัสเข้าสู่ระบบของคุณ</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:1.7;color:#55606a;">กรอกรหัสนี้ในหน้าเว็บเพื่อเข้าสู่ระบบ<br><span lang="en">Your verification code</span></p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#e8f0fb;border-radius:12px;padding:18px 20px 18px 30px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:10px;color:#202068;white-space:nowrap;">${code}</td></tr></table>
<p style="margin:14px 0 24px;font-size:13px;color:#55606a;">ใช้ได้ 5 นาที และใช้ได้ครั้งเดียว</p>
</td></tr>
<tr><td align="center" style="padding:18px 24px 26px;border-top:1px solid #eef0ec;">
<p style="margin:0;font-size:13px;line-height:1.7;color:#a35207;">ถ้าคุณไม่ได้เข้าสู่ระบบ ให้เปลี่ยนรหัสผ่านทันที</p>
<p style="margin:6px 0 0;font-size:12px;line-height:1.7;color:#7b858e;">ห้ามบอกรหัสนี้กับใคร<br>Water Gate Way · ระบบติดตามประตูน้ำแบบเรียลไทม์</p>
</td></tr>
</table></td></tr></table></body></html>`;

export type SendResult = "sent" | "pending" | "rate_limited" | "failed";

/** Mails a code for this session. Without `resend`, a code that is still alive is left alone. */
export async function sendMfaCode(token: string, user: { id: string; email: string }, resend = false): Promise<SendResult> {
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  // WHY claim before sending: two renders of the page must not mail two codes, only one of which works.
  const claimed = await db.query(
    `update sessions set otp_hash = $2, otp_expires_at = $3, otp_attempts = 0
      where token_hash = $1 and ($4 or otp_expires_at is null or otp_expires_at <= now())`,
    [hashToken(token), hashCode(token, code), new Date(Date.now() + TTL_MS), resend],
  );
  if (!claimed.rowCount) return "pending";

  let result: SendResult = "rate_limited";
  if (mfaSendByUser.hit(user.id).ok) {
    // WHY an English line and OTP-Token (IETF draft-goto-otp-token): mail clients find codes on their own
    // rules, which are unpublished; neither guarantees a "copy code" button.
    const text = `รหัสเข้าสู่ระบบ Water Gate Way ของคุณคือ ${code}\nYour verification code is ${code}\nใช้ได้ 5 นาที\n\nถ้าคุณไม่ได้เข้าสู่ระบบ ให้เปลี่ยนรหัสผ่านทันที`;
    result = await sendMail({
      to: user.email,
      subject: "รหัสยืนยัน Water Gate Way (verification code)",
      text,
      html: codeEmail(code),
      headers: { "OTP-Token": `"${code}"; origin="${new URL(appPublicUrl()).origin}"` },
    }).then(
      (ok): SendResult => (ok ? "sent" : "failed"),
      (): SendResult => "failed",
    );
  }
  // WHY release on failure: otherwise the page would claim a code is on its way for five minutes.
  if (result !== "sent") {
    await db.query("update sessions set otp_hash = null, otp_expires_at = null where token_hash = $1", [hashToken(token)]);
  }
  return result;
}

/** True once: the session becomes verified and the code is spent. */
export async function consumeMfaCode(token: string, code: string): Promise<boolean> {
  // WHY count first, atomically: parallel guesses cannot all read the same attempt number.
  const tried = await db.query(
    `update sessions set otp_attempts = otp_attempts + 1
      where token_hash = $1 and otp_expires_at > now() and otp_attempts < $2`,
    [hashToken(token), MAX_ATTEMPTS],
  );
  if (!tried.rowCount) return false;
  const used = await db.query(
    `update sessions set mfa_ok = true, otp_hash = null, otp_expires_at = null
      where token_hash = $1 and otp_hash = $2`,
    [hashToken(token), hashCode(token, code)],
  );
  return !!used.rowCount;
}
