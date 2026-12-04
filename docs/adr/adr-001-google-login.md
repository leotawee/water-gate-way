# ADR-001: Google Login as the secondary sign-in method

**Status:** Accepted
**Date:** 2026-12-04

## Context

Users forgot passwords and admins had to reset them manually. Leo asked for Google login.
The default stack in AGENTS.md is custom JWT or WebAuthn (passkeys); self sign-up existed
and allowed anyone to create a viewer account.

## Decision

We will add Google OIDC sign-in as a second way to sign in, without new dependencies:
the ID token comes straight from Google's token endpoint over TLS, so no JWT library or
OAuth SDK is needed — the handler verifies issuer, audience, expiry, nonce and
`email_verified` itself. Password sign-in stays for admins (recovery path). Self
sign-up (/register) is closed at the same time: a Google account only ever links to a
user an admin created. On the first link the old password, sessions and remember tokens
are cleared, so a password registered in advance cannot survive the link (ADR-001
closes the pre-registration hijack Leo approved as option "ข").

## Consequences

### Positive

- No forgotten-password flow to build; Google MFA applies.
- Account universe stays admin-controlled; Google only proves identity.

### Negative / Trade-offs

- A lost or locked Google account locks the user out (admin can reset a password).
- First link invalidates the user's password sessions; a user who also wanted password
  sign-in must ask an admin for a reset.
- Google Cloud console setup (client id/secret) is a manual step per environment.

## Alternatives Considered

| Option | Why rejected |
| ------ | ------------ |
| Passkeys (WebAuthn) — the stack default | No third-party account or outage, better field fit, but needs per-device enrollment UX and a recovery flow first; revisit after Google login proves out. |
| LINE Login | Same external-dependency shape; Leo chose Google. |
| Email magic links | Requires an mail provider, SPF/DKIM, and a token surface; heaviest option. |
| Status quo (admin resets) | Works, but is the load Leo wanted removed. |
