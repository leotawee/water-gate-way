# OTP page restyle

- **Action:** `/mfa` page and form, `.otp-input` in `globals.css`.
- **Why:** owner asked for a nicer page. One input painted as six boxes keeps paste and one-time-code autofill.
- **Result:** tsc, lint, build pass; vitest 520/520. Docker image, Chromium at 390 and 320 px: non-digits stripped, no sideways scroll, wrong code turns the boxes red, resend works with an empty field, correct code signs in, 0 CSP violations.
- **Lesson:** draw boxes behind one field instead of splitting into six inputs.

- **Email:** `src/lib/auth/mfa.ts` now sends an HTML version (tables, inline styles); plain text unchanged. Not checked in a real mail client.

- **Code detection:** English line in text and HTML, `OTP-Token` header bound to `APP_PUBLIC_URL`. Code kept out of the subject (lock screens). Gmail publishes no rules, so no "copy code" or Gemini behaviour is verified.

## Summary
- Changed: the above. Unchanged: verification logic. Remaining: check on a real iPhone.
- Not verified: Safari, Firefox, forced-colors mode, production.
- Key decisions: no input library; resend button skips validation.
- Top lessons: screenshot the full-field state, not only the empty one.
- Mistakes & dead ends: the caret sat outside the sixth box in the first version.
