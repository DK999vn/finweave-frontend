-- ADR-0019: Server-backed feature flags with expiry tracking and 60s cache.
SET lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS fw_ops.feature_flags (
  name text PRIMARY KEY CHECK (name ~ '^[a-z][a-z0-9._-]{1,63}$'),
  enabled boolean NOT NULL DEFAULT false,
  rollout_pct integer NOT NULL DEFAULT 100 CHECK (rollout_pct >= 0 AND rollout_pct <= 100),
  allowlist_subjects text[] NOT NULL DEFAULT '{}',
  owner text NOT NULL,
  expires_at timestamptz NOT NULL,
  description text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

INSERT INTO fw_ops.feature_flags (name, enabled, rollout_pct, allowlist_subjects, owner, expires_at, description)
VALUES
  ('ai.assistant.enabled', true, 100, '{}', 'assistant', '2027-06-01T00:00:00Z', 'Kill switch for AI Assistant chat and ReAct'),
  ('ai.ocr.enabled', true, 100, '{}', 'ingestion', '2027-06-01T00:00:00Z', 'Kill switch for receipt and screenshot OCR'),
  ('ai.voice.enabled', true, 100, '{}', 'assistant', '2027-06-01T00:00:00Z', 'Kill switch for voice transcription and TTS'),
  ('demo.sandbox.enabled', true, 100, '{}', 'identity', '2027-06-01T00:00:00Z', 'Kill switch for reviewer synthetic sample workspace'),
  ('commerce.advisor.enabled', true, 100, '{}', 'commerce', '2027-06-01T00:00:00Z', 'Kill switch for shopping decision advisor'),
  ('offline.queue.enabled', true, 100, '{}', 'ledger', '2027-06-01T00:00:00Z', 'Kill switch for browser offline write queue'),
  ('commerce.affiliate.enabled', false, 0, '{}', 'commerce', '2027-06-01T00:00:00Z', 'Disabled affiliate link decorator per ADR-0019')
ON CONFLICT (name) DO NOTHING;

GRANT USAGE ON SCHEMA fw_ops TO fw_runtime_user;
GRANT SELECT ON fw_ops.feature_flags TO fw_runtime_user;
GRANT USAGE ON SCHEMA fw_ops TO fw_runtime_ops_business;
GRANT SELECT, INSERT, UPDATE ON fw_ops.feature_flags TO fw_runtime_ops, fw_runtime_ops_business;
