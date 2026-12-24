import "server-only";

// ADR-002: Resend called as a plain fetch — no SDK. Without RESEND_API_KEY the app answers
// reset requests identically but sends nothing (email delivery is an ops concern, not behavior).
export type MailInput = { to: string; subject: string; text: string; html?: string; headers?: Record<string, string> };

export async function sendMail({ to, subject, text, html, headers }: MailInput): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM ?? "Water Gate Way <noreply@hyxc.io>";
  if (!key) {
    console.error("[mail] RESEND_API_KEY not set; mail suppressed");
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    // JSON.stringify drops the optional fields when they are undefined.
    body: JSON.stringify({ from, to: [to], subject, text, html, headers }),
  });
  if (!res.ok) console.error("[mail] send failed:", res.status);
  return res.ok;
}

/** WHY env, not request headers: a forged Host header must never aim the emailed link at an attacker domain. */
export function appPublicUrl(): string {
  return process.env.APP_PUBLIC_URL ?? "http://localhost:3000";
}
