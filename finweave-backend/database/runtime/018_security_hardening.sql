-- 018: security hardening after the M6 review (2026-11-26).
-- Additive and idempotent. Run as the database owner (the role that ran 001..017).

-- 1. Least-privilege role for AI-generated SQL.
--    It owns nothing and receives no table grants; the runtime only GRANTs SELECT on the
--    per-request temp tables that hold the workspace-scoped ledger views, then SET LOCAL ROLE.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fw_ai_sql') THEN
    CREATE ROLE fw_ai_sql NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
END $$;
GRANT fw_ai_sql TO fw_runtime_user;

-- 2. Payment intents remember their kind and category, so settlement can re-evaluate policy
--    and the ledger event keeps the right category.
ALTER TABLE fw_commerce.payment_intents ADD COLUMN IF NOT EXISTS intent_kind text NOT NULL DEFAULT 'recurring_bill';
ALTER TABLE fw_commerce.payment_intents ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'Hóa đơn';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_intents_kind_check') THEN
    ALTER TABLE fw_commerce.payment_intents
      ADD CONSTRAINT payment_intents_kind_check CHECK (intent_kind IN ('recurring_bill', 'shopping_checkout'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS payment_intents_bill_code_idx ON fw_commerce.payment_intents (bill_code);

-- 3. Bank webhooks arrive without a signed-in user, so RLS hides every workspace.
--    This narrow definer function maps a bill code to its workspace and owner only;
--    the runtime then switches RLS context to that owner before reading anything else.
DROP POLICY IF EXISTS bill_code_resolver ON fw_commerce.payment_intents;
CREATE POLICY bill_code_resolver ON fw_commerce.payment_intents FOR SELECT TO CURRENT_USER USING (true);
DROP POLICY IF EXISTS bill_code_resolver ON fw_finance.workspaces;
CREATE POLICY bill_code_resolver ON fw_finance.workspaces FOR SELECT TO CURRENT_USER USING (true);

CREATE OR REPLACE FUNCTION fw_commerce.resolve_bill_code(p_code text)
RETURNS TABLE (workspace_id text, subject_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT pi.workspace_id, w.subject_id
  FROM fw_commerce.payment_intents pi
  JOIN fw_finance.workspaces w ON w.id = pi.workspace_id
  WHERE pi.bill_code = upper(p_code) AND NOT w.blocked
  ORDER BY pi.created_at DESC
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION fw_commerce.resolve_bill_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fw_commerce.resolve_bill_code(text) TO fw_runtime_user;
