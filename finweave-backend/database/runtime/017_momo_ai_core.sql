-- Additive MoMo TechDay Contest Sprint M0 core schema (unified 5 data groups, data hygiene, AI audit & memory).
-- Preserves all frozen contracts and works cleanly on both PostgreSQL 16 (embedded) and Neon Cloud PostgreSQL 16 (with pgvector).

CREATE SCHEMA IF NOT EXISTS fw_commerce;
CREATE SCHEMA IF NOT EXISTS fw_ai;

GRANT USAGE ON SCHEMA fw_commerce, fw_ai TO fw_runtime_user;

-- 1. Receipt line-items (multi-category item-level ledger extension)
CREATE TABLE IF NOT EXISTS fw_commerce.receipt_line_items (
  workspace_id text NOT NULL REFERENCES fw_finance.workspaces,
  id text NOT NULL,
  event_id text NOT NULL,
  line_no integer NOT NULL DEFAULT 1,
  sku_code text NOT NULL DEFAULT '',
  item_name text NOT NULL,
  normalized_item text NOT NULL,
  category text NOT NULL DEFAULT 'Chưa phân loại',
  need_tier text NOT NULL DEFAULT 'needs' CHECK (need_tier IN ('needs', 'wants', 'unexpected')),
  quantity numeric(12,3) NOT NULL DEFAULT 1,
  unit_price_vnd bigint NOT NULL DEFAULT 0,
  line_total_vnd bigint NOT NULL DEFAULT 0,
  shipping_fee_vnd bigint NOT NULL DEFAULT 0,
  discount_vnd bigint NOT NULL DEFAULT 0,
  order_status text NOT NULL DEFAULT 'completed' CHECK (order_status IN ('shipping', 'completed', 'cancelled', 'returned')),
  confidence_score numeric(4,3) NOT NULL DEFAULT 0.900,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id, id)
);
CREATE INDEX IF NOT EXISTS receipt_line_items_event_idx ON fw_commerce.receipt_line_items (workspace_id, event_id);
CREATE INDEX IF NOT EXISTS receipt_line_items_item_idx ON fw_commerce.receipt_line_items (workspace_id, normalized_item);

-- 2. Merchant normalization & user self-learning correction rules
CREATE TABLE IF NOT EXISTS fw_commerce.merchant_aliases (
  workspace_id text NOT NULL REFERENCES fw_finance.workspaces,
  id text NOT NULL,
  raw_pattern text NOT NULL,
  canonical_name text NOT NULL,
  default_category text,
  need_tier text CHECK (need_tier IS NULL OR need_tier IN ('needs', 'wants', 'unexpected')),
  learned_from_user boolean NOT NULL DEFAULT false,
  hit_count integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id, id),
  UNIQUE (workspace_id, raw_pattern)
);

-- 3. Payment perks, cards & e-wallet cashback offers
CREATE TABLE IF NOT EXISTS fw_commerce.payment_perks (
  workspace_id text NOT NULL REFERENCES fw_finance.workspaces,
  id text NOT NULL,
  account_id text,
  provider_name text NOT NULL,
  title text NOT NULL,
  category_scope text NOT NULL DEFAULT 'all',
  cashback_rate numeric(6,4) NOT NULL DEFAULT 0,
  max_discount_vnd bigint NOT NULL DEFAULT 0,
  min_spend_vnd bigint NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id, id)
);

-- 4. Shopping wishlist & price-drop tracking
CREATE TABLE IF NOT EXISTS fw_commerce.shopping_watchlist (
  workspace_id text NOT NULL REFERENCES fw_finance.workspaces,
  id text NOT NULL,
  title text NOT NULL,
  tier text NOT NULL DEFAULT 'tier1_retail' CHECK (tier IN ('tier1_retail', 'tier2_lifestyle_travel', 'tier3_major_asset')),
  category text NOT NULL DEFAULT 'Mua sắm',
  current_price_vnd bigint NOT NULL DEFAULT 0,
  target_price_vnd bigint,
  source_url text NOT NULL DEFAULT '',
  merchant_name text NOT NULL DEFAULT '',
  purchase_context text NOT NULL DEFAULT 'personal' CHECK (purchase_context IN ('personal', 'family', 'work', 'gift')),
  auto_alert_enabled boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'watching' CHECK (status IN ('watching', 'purchased', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS fw_commerce.wishlist_price_history (
  workspace_id text NOT NULL,
  id text NOT NULL,
  watchlist_id text NOT NULL,
  observed_price_vnd bigint NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  source text NOT NULL DEFAULT 'manual',
  PRIMARY KEY (workspace_id, id),
  FOREIGN KEY (workspace_id, watchlist_id) REFERENCES fw_commerce.shopping_watchlist (workspace_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS wishlist_price_history_idx ON fw_commerce.wishlist_price_history (workspace_id, watchlist_id, observed_at DESC);

-- 5. User finance cycle, permissions & shared funds/debts
CREATE TABLE IF NOT EXISTS fw_commerce.user_finance_profile (
  workspace_id text PRIMARY KEY REFERENCES fw_finance.workspaces,
  payday_of_month integer NOT NULL DEFAULT 5 CHECK (payday_of_month BETWEEN 1 AND 31),
  default_statement_day integer NOT NULL DEFAULT 25 CHECK (default_statement_day BETWEEN 1 AND 31),
  default_due_day integer NOT NULL DEFAULT 10 CHECK (default_due_day BETWEEN 1 AND 31),
  emergency_months_target integer NOT NULL DEFAULT 3 CHECK (emergency_months_target BETWEEN 1 AND 24),
  ai_permission_tier text NOT NULL DEFAULT 'co_pilot' CHECK (ai_permission_tier IN ('read_only', 'co_pilot', 'auto_envelope')),
  ai_permission_expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS fw_commerce.debts_and_shared_funds (
  workspace_id text NOT NULL REFERENCES fw_finance.workspaces,
  id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('receivable', 'payable', 'shared_fund')),
  counterparty text NOT NULL,
  title text NOT NULL,
  amount_vnd bigint NOT NULL CHECK (amount_vnd >= 0),
  paid_vnd bigint NOT NULL DEFAULT 0 CHECK (paid_vnd >= 0),
  due_date text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'settled', 'cancelled')),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id, id)
);

-- 6. Agent Spend Envelope, One-Time Payment Intents & Automation Rules
CREATE TABLE IF NOT EXISTS fw_commerce.agent_wallets (
  workspace_id text PRIMARY KEY REFERENCES fw_finance.workspaces,
  enabled boolean NOT NULL DEFAULT false,
  paused boolean NOT NULL DEFAULT false,
  monthly_cap_vnd bigint NOT NULL DEFAULT 2000000 CHECK (monthly_cap_vnd >= 0),
  per_tx_limit_vnd bigint NOT NULL DEFAULT 500000 CHECK (per_tx_limit_vnd >= 0),
  spent_this_month_vnd bigint NOT NULL DEFAULT 0 CHECK (spent_this_month_vnd >= 0),
  spent_month text NOT NULL DEFAULT '',
  merchant_whitelist jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS fw_commerce.payment_intents (
  workspace_id text NOT NULL REFERENCES fw_finance.workspaces,
  id text NOT NULL,
  intent_token text NOT NULL UNIQUE,
  bill_code text NOT NULL,
  merchant_canonical text NOT NULL,
  amount_vnd bigint NOT NULL CHECK (amount_vnd > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'authorized', 'settled', 'expired', 'cancelled')),
  requires_passkey boolean NOT NULL DEFAULT false,
  passkey_verified_at timestamptz,
  vietqr_payload text NOT NULL DEFAULT '',
  linked_event_id text,
  idempotency_key text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  settled_at timestamptz,
  PRIMARY KEY (workspace_id, id),
  UNIQUE (workspace_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS fw_commerce.automation_rules (
  workspace_id text NOT NULL REFERENCES fw_finance.workspaces,
  id text NOT NULL,
  rule_type text NOT NULL CHECK (rule_type IN ('recurring_bill', 'price_drop', 'auto_save')),
  name text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  enabled boolean NOT NULL DEFAULT true,
  last_triggered_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id, id)
);

-- 7. AI Governance, Audit Trail (Undo), Decree 13 Consents & RAG Memory
CREATE TABLE IF NOT EXISTS fw_ai.ai_audit_trail (
  workspace_id text NOT NULL REFERENCES fw_finance.workspaces,
  id text NOT NULL,
  actor_id text NOT NULL,
  action_type text NOT NULL,
  summary text NOT NULL,
  before_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  after_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  pii_redacted_count integer NOT NULL DEFAULT 0,
  undone_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id, id)
);
CREATE INDEX IF NOT EXISTS ai_audit_trail_recent_idx ON fw_ai.ai_audit_trail (workspace_id, created_at DESC);

CREATE TABLE IF NOT EXISTS fw_ai.user_data_consents (
  workspace_id text NOT NULL REFERENCES fw_finance.workspaces,
  id text NOT NULL,
  actor_id text NOT NULL,
  consent_version text NOT NULL DEFAULT 'decree-13-v1',
  purposes jsonb NOT NULL DEFAULT '[]'::jsonb,
  granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  revoked_at timestamptz,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS fw_ai.memory_chunks (
  workspace_id text NOT NULL REFERENCES fw_finance.workspaces,
  id text NOT NULL,
  source_type text NOT NULL,
  source_ref_id text NOT NULL,
  content_text text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  embedding_json jsonb,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id, id),
  UNIQUE (workspace_id, source_type, source_ref_id)
);

CREATE TABLE IF NOT EXISTS fw_ai.knowledge_chunks (
  id text PRIMARY KEY,
  doc_id text NOT NULL,
  title text NOT NULL,
  category text NOT NULL,
  effective_date text NOT NULL DEFAULT '',
  source_reference text NOT NULL DEFAULT '',
  chunk_index integer NOT NULL DEFAULT 0,
  content_text text NOT NULL,
  embedding_json jsonb,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

GRANT SELECT, INSERT, UPDATE ON fw_ai.knowledge_chunks TO fw_runtime_user;

-- Enable pgvector columns automatically when PostgreSQL host provides the vector extension (e.g., Neon Cloud PostgreSQL 16).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
    CREATE EXTENSION IF NOT EXISTS vector;
    ALTER TABLE fw_ai.memory_chunks ADD COLUMN IF NOT EXISTS embedding vector(768);
    ALTER TABLE fw_ai.knowledge_chunks ADD COLUMN IF NOT EXISTS embedding vector(768);
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- Enforce strict tenant-isolated RLS across every workspace-scoped table in fw_commerce and fw_ai.
DO $$
DECLARE
  tbl text;
  workspace_tables text[] := ARRAY[
    'fw_commerce.receipt_line_items',
    'fw_commerce.merchant_aliases',
    'fw_commerce.payment_perks',
    'fw_commerce.shopping_watchlist',
    'fw_commerce.wishlist_price_history',
    'fw_commerce.user_finance_profile',
    'fw_commerce.debts_and_shared_funds',
    'fw_commerce.agent_wallets',
    'fw_commerce.payment_intents',
    'fw_commerce.automation_rules',
    'fw_ai.ai_audit_trail',
    'fw_ai.user_data_consents',
    'fw_ai.memory_chunks'
  ];
BEGIN
  FOREACH tbl IN ARRAY workspace_tables LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS owned ON %s', tbl);
    EXECUTE format(
      'CREATE POLICY owned ON %s TO fw_runtime_user USING(workspace_id=current_setting(''fw.workspace'',true) AND EXISTS(SELECT 1 FROM fw_finance.workspaces w WHERE w.id=workspace_id AND NOT blocked)) WITH CHECK(workspace_id=current_setting(''fw.workspace'',true) AND EXISTS(SELECT 1 FROM fw_finance.workspaces w WHERE w.id=workspace_id AND NOT blocked))',
      tbl
    );
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %s TO fw_runtime_user', tbl);
  END LOOP;
END $$;
