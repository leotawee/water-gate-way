# ADR-003: emailed one-time code for operator and admin

Status: accepted (2026-12-24, owner chose email over an authenticator app)

## Decision
- A 6-digit code mailed through Resend, 5 minutes, 5 attempts, 5 sends per 15 minutes per account.
- The session carries `mfa_ok`; until then it is not a user anywhere. A remembered device keeps the pass for 30 days.
- `MFA_ENABLED=1` turns it on.

## Rejected
- TOTP app: works without mail and survives a mailbox takeover, but needs setup on every phone.

## Consequences
- Whoever controls the mailbox can reset the password and receive the code. This protects against a leaked password, not a leaked mailbox.
- If mail delivery fails, operators cannot sign in: unset `MFA_ENABLED`.

## Rollout
1. Apply `db/migrations/008_mfa.sql`, then deploy.
2. Confirm "forgot password" mail arrives (same sender).
3. Set `MFA_ENABLED=1` in `app.env`, recreate the container.
