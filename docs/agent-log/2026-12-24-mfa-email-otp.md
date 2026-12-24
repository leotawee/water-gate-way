# Second factor by emailed code

- **Action:** migration 008, `src/lib/auth/mfa.ts`, `/mfa` page, `mfa_ok` on sessions and remember tokens.
- **Why:** audit P2: accounts that control pumps had one factor. Owner chose email over an authenticator app (ADR-003).
- **Result:** tsc, lint, build pass; vitest 520/520. Docker image + throwaway Postgres, mail stubbed: pending session gets 401; reload sends no second mail; wrong and replaced codes refused; current code signs in; remembered device skips the prompt; sixth try is rate limited.
- **Lesson:** gate the second factor where the session is read, so every route inherits it.

## Summary
- Changed: the above, `.env.example`. Unchanged: password, Google and reset flows. Remaining: production migration, `MFA_ENABLED`.
- Not verified: real Resend delivery, Google sign-in with MFA, Firefox/WebKit, production.
- Key decisions: ADR-003. No recovery codes: `MFA_ENABLED` unset is the way back in.
- Top lessons: one choke point for auth state; claim a code before mailing it; keep the hash key out of the database.
- Mistakes & dead ends: first built as a TOTP app flow, replaced on the owner's choice.
