# ADR-002: Password reset by email via Resend

**Status:** Accepted
**Date:** 2026-12-04

## Context

Leo dropped Google sign-in (ADR-001 stays dormant — the button only renders when GOOGLE_* env
is set, so it is inert in production) and asked for a self-service "forgot password" that sends
email. The repo has no mail infrastructure. Self sign-up stays closed (ADR-001): a reset email
goes only to accounts an admin created.

## Decision

We will implement password reset with Resend called as a plain `fetch` POST to
`https://api.resend.com/emails` — no SDK dependency, same pattern as the Google OIDC client.
The reset link base URL comes from `APP_PUBLIC_URL` env, never from request headers (a Host
header must not be able to point the emailed link at an attacker domain). Reset tokens are
32 random bytes, stored as sha256, single-use, 30-minute expiry; a successful reset clears
password, sessions and remember tokens in one transaction. Requests are rate-limited per IP
and per (IP, email); the response is identical whether or not the email exists. If
`RESEND_API_KEY` is unset the endpoint still answers identically but logs and sends nothing —
email delivery is an ops concern, not a behavior difference.

## Consequences

### Positive

- Admins stop being the reset path; users recover on their own.
- No new npm dependency; the mail key is one env var.

### Negative / Trade-offs

- Requires SPF/DKIM (and recommended DMARC) on the sending domain, configured by hand in DNS.
- Resend outage = no self-service resets (admin reset via UserConfigDialog remains).
- A compromised mailbox can take over the account — inherent to any email reset; mitigated by
  30-minute single-use tokens and the session wipe.

## Alternatives Considered

| Option | Why rejected |
| ------ | ------------ |
| Google sign-in (ADR-001) | Dormant by owner decision 2026-12-04. |
| SMTP + nodemailer | Adds a dependency for what one fetch does. |
| Security questions / admin-only reset | Weak recovery factors; admin bottleneck returns. |
