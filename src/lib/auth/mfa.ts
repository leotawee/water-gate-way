import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { sendMail } from "@/lib/mail";
import { mfaSendByUser } from "./rateLimit";
import { hashToken } from "./session";

const TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;

// WHY keyed with the session token (never stored): a database leak cannot brute-force six digits.
const hashCode = (token: string, code: string) => createHmac("sha256", token).update(code).digest();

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
    const text = `รหัสเข้าสู่ระบบ Water Gate Way ของคุณคือ ${code}\nใช้ได้ 5 นาที\n\nถ้าคุณไม่ได้เข้าสู่ระบบ ให้เปลี่ยนรหัสผ่านทันที`;
    result = await sendMail({ to: user.email, subject: "รหัสเข้าสู่ระบบ Water Gate Way", text }).then(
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
