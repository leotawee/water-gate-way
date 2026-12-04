## Threat Model: Password reset by email (Resend)

### 1. Assets

- Reset tokens (account takeover), session cookies, users table, RESEND_API_KEY, audit log

### 2. Trust Boundaries

- Internet → /forgot-password (POST action), /reset-password (POST action) — unauthenticated
- App → Resend API (server-to-server, TLS, Bearer key)
- Email → user's mailbox (outside our control)

### 3. Actors

| Actor | Trust Level | Notes |
| ------------------ | ----------- | ----- |
| Unauthenticated visitor | Untrusted | Can request resets and spend tokens |
| Resend | External service | Sends the mail; never receives tokens (link built server-side) |
| Mailbox owner | Trusted holder | Whoever reads the mail can reset the account |

### 4. Attack Surface

- POST forgot-password action, GET/POST /reset-password?token=…
- Email content (link URL), rate-limiter buckets

### 5. Threats (STRIDE)

| Threat | STRIDE | Likelihood | Impact | Mitigation |
| ------ | ------ | ---------- | ------ | ---------- |
| Host-header poisoning of the emailed link | T | Med | High | Link base from APP_PUBLIC_URL env, never request headers |
| Reset-token brute force / enumeration | S | Low | High | 256-bit random, sha256 stored, 30-min expiry, single use, rate limited |
| Token reuse / replay | S/T | Med | High | used_at checked and set in the same UPDATE; used tokens never match again |
| Email enumeration via differential responses or timing | I | Med | Med | Identical response text for existing and unknown emails; same dummy work before answering |
| Reset-request flood (mailbox bombing, cost) | D | Med | Low | Per-IP and per-(IP,email) limiters, 429 + Retry-After; one mail per request window |
| Reset token leaks into logs/audit | I | Med | High | Audit stores action+ip only; token hashed at rest; never logged |
| Mailbox compromise → takeover | S/E | Med | High | Inherent to email reset; 30-min window + sessions wiped on reset; admin can disable account |
| API key leak | I | Low | High | Key only in server env (.env.example carries placeholders) |

### 6. Residual Risks

- Resend outage blocks self-service reset — accepted; admin reset remains.
- Mail in spam without DNS records — ops task: SPF/DKIM/DMARC on the sending domain (owner).

### 7. Controls Required (before shipping)

- [x] APP_PUBLIC_URL-based link, no request-host trust
- [x] hashed single-use expiring token, transactional consume
- [x] identical responses (no enumeration), rate limits with Retry-After
- [x] no tokens or emails in logs/audit; sessions + remember tokens wiped on reset
