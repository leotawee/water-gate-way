-- ADR-002: self-service password reset. Tokens stored as sha256; single use; 30-minute expiry.
create table if not exists password_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash bytea unique not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists password_resets_user_idx on password_resets(user_id);

-- WHY guarded: local/dev databases without the app role must not fail the migration.
-- No sequence grant: the PK is a uuid default, not a serial.
do $$ begin
  execute 'grant select, insert, update, delete on password_resets to water_admin';
exception when undefined_object then null;
end $$;
