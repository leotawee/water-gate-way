-- Multi-device: attribute every control command to the gate it targeted.
-- Apply BEFORE deploying the app version that writes gate_id (the insert names the column).
alter table control_audit
  add column if not exists gate_id text not null default 'gate-1';

-- WHY a default: pre-multi-gate rows were all gate-1; new inserts always pass an explicit id.
comment on column control_audit.gate_id is 'gate id (gates.id) the command targeted; ''gate-1'' for pre-multi-gate rows';

create index if not exists control_audit_gate_created_idx on control_audit (gate_id, created_at desc);
