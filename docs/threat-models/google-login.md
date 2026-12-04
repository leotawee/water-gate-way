## Threat Model: Google Login (OAuth/OIDC callback)

### 1. Assets

- Session cookies (full account control), users table (roles), remember tokens,
  Google client secret, audit log integrity

### 2. Trust Boundaries

- Internet → /api/auth/google (+ /callback) — unauthenticated
- Google token endpoint → our callback (server-to-server, TLS)
- Browser → Google consent screen (we never see the password)
- App → Postgres

### 3. Actors

| Actor | Trust Level | Notes |
| ------------------ | ----------- | ----- |
| Unauthenticated visitor | Untrusted | Can start and complete OAuth flows |
| Google | External service | Only source of identity claims; token fetched server-side |
| Authenticated user | Low trust | Own data only |
| Admin | Elevated | Creates the accounts Google may link to |

### 4. Attack Surface

- GET /api/auth/google (start), GET /api/auth/google/callback (state, code, error params)
- /login error rendering, cookie set by the flow (wg_goog)

### 5. Threats (STRIDE)

| Threat | STRIDE | Likelihood | Impact | Mitigation |
| ------ | ------ | ---------- | ------ | ---------- |
| Forged/redirected callback (code interception, missing state) | S | Med | High | `state` in httpOnly cookie, timing-safe compare, single use, PKCE verifier bound in cookie |
| Token replay across flows | S/T | Low | High | `nonce` claim checked, verifier single-use, flow cookie max-age 10 min |
| Pre-registered password survives Google link (account takeover) | E | Med | High | First link clears password + sessions + remember tokens; /register closed so no new pre-registration |
| Unknown Google identity creates an account | E | Med | Med | Reject unless `google_sub` or an admin-created email exists; never auto-provision |
| Unverified Google email claims a local identity | S | Low | High | Require `email_verified=true`; match email case-insensitively (citext) |
| Brute force / DoS of callback | D | Med | Low | Per-IP limiter, 429 + Retry-After (same store as login) |
| Client secret leak | I | Low | High | Secret only in server env; never returned to client; `.env.example` holds placeholders |
| Open redirect via `next`/Google error params | T | Med | Med | `safeNext()` on every redirect; Google params are not echoed |
| Login-failure oracle (which emails exist) | I | Med | Low | Unknown identity and disabled account render the same /login error; audit stores ids, never emails |
| Session fixation via flow | S | Low | High | Session minted fresh with the existing createSession(); no reuse of flow state |

### 6. Residual Risks

- Google outage/lockout locks the user out — accepted; admin password reset is the recovery path.
- Compromised Google account = compromised WGW account — accepted; Google MFA mitigates.
- in-process rate-limit store — single instance today (TECH DEBT: Redis when scaled).

### 7. Controls Required (before shipping)

- [x] state + nonce + PKCE, all in one short-lived httpOnly cookie
- [x] email_verified, iss, aud, exp checked server-side
- [x] first link clears password_hash, sessions, remember tokens
- [x] no auto-provisioning; /register closed
- [x] per-IP rate limit with Retry-After on both endpoints
- [x] safeNext() on every redirect; generic error at /login
