-- Google OIDC sign-in (ADR-001): store Google's stable subject per user.
alter table users
  add column if not exists google_sub text unique;
