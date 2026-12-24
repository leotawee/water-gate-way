-- Emailed one-time code as the second factor for operator and admin accounts.
-- Apply BEFORE deploying the code that reads these columns. Safe to re-run; old code ignores them.
alter table sessions add column if not exists mfa_ok boolean not null default false;
alter table sessions add column if not exists otp_hash bytea;
alter table sessions add column if not exists otp_expires_at timestamptz;
alter table sessions add column if not exists otp_attempts integer not null default 0;
alter table remember_tokens add column if not exists mfa_ok boolean not null default false;
