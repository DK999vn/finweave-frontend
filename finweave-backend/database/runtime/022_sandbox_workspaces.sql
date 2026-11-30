-- M04-T01 (FR-DEMO-02, FR-DEMO-04): Danh dau workspace va phien dung thu bang co is_sandbox.
SET lock_timeout = '5s';

ALTER TABLE fw_finance.workspaces
  ADD COLUMN IF NOT EXISTS is_sandbox boolean NOT NULL DEFAULT false;

ALTER TABLE fw_auth.sessions
  ADD COLUMN IF NOT EXISTS is_sandbox boolean NOT NULL DEFAULT false;
