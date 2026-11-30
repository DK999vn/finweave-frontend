-- M09-T02 / M09-T03 / M09-T06: Privacy exports, deletion state machine, support grants & two-person ops approvals.
SET lock_timeout = '5s';

CREATE SCHEMA IF NOT EXISTS fw_privacy;

CREATE TABLE IF NOT EXISTS fw_privacy.export_requests (
  id uuid PRIMARY KEY,
  workspace_id text NOT NULL,
  format text NOT NULL CHECK (format IN ('json', 'csv')),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  downloaded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS fw_privacy.deletion_requests (
  workspace_id text PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('requested', 'frozen', 'crypto_shredded', 'erased', 'cancelled')),
  mode text NOT NULL CHECK (mode IN ('7d', 'immediate')),
  freeze_active boolean NOT NULL DEFAULT true,
  scheduled_erase_at timestamptz NOT NULL,
  notice_sent_at timestamptz,
  key_shredded_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS fw_privacy.support_grants (
  id uuid PRIMARY KEY,
  workspace_id text NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  read_only boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS fw_ops.approvals (
  id uuid PRIMARY KEY,
  action_type text NOT NULL CHECK (action_type IN ('restore_backup', 'delete_user_account', 'security_config_change')),
  target_id text NOT NULL,
  reason text NOT NULL,
  creator_id text NOT NULL,
  approver_id text,
  status text NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'executed')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  decided_at timestamptz,
  CONSTRAINT fw_ops_no_self_approval CHECK (approver_id IS NULL OR approver_id <> creator_id)
);

ALTER TABLE fw_privacy.export_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE fw_privacy.deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE fw_privacy.support_grants ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA fw_privacy TO fw_runtime_user, fw_runtime_ops, fw_runtime_ops_business;
GRANT SELECT, INSERT, UPDATE ON fw_privacy.export_requests, fw_privacy.deletion_requests, fw_privacy.support_grants TO fw_runtime_user;
GRANT SELECT ON fw_privacy.support_grants TO fw_runtime_ops, fw_runtime_ops_business;
GRANT SELECT, INSERT, UPDATE ON fw_ops.approvals TO fw_runtime_ops, fw_runtime_ops_business;
