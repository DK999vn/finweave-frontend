-- Permit one-time confirmation of a manual stock declaration against a real instrument.
CREATE OR REPLACE FUNCTION fw_finance.holding_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN
 IF NEW.id<>OLD.id OR NEW.workspace_id<>OLD.workspace_id OR NEW.payload->'kind' IS DISTINCT FROM OLD.payload->'kind' THEN RAISE EXCEPTION 'HOLDING_PROFILE_IMMUTABLE' USING ERRCODE='23514'; END IF;
 IF NEW.payload->'catalogId' IS DISTINCT FROM OLD.payload->'catalogId' OR NEW.payload->'product' IS DISTINCT FROM OLD.payload->'product' OR NEW.payload->'purity' IS DISTINCT FROM OLD.payload->'purity' THEN
  IF NOT (OLD.payload->>'kind'='stock' AND OLD.payload->>'catalogId'='manual-stock' AND EXISTS(SELECT 1 FROM fw_finance.catalog c WHERE c.id=NEW.payload->>'catalogId' AND c.kind='stock' AND c.id LIKE 'stock-%' AND c.payload->'exchange'=NEW.payload->'market')) AND (OLD.payload->>'kind'<>'gold' OR NOT EXISTS(SELECT 1 FROM fw_finance.catalog c WHERE c.id=NEW.payload->>'catalogId' AND c.kind='gold' AND c.id LIKE 'gold-%' AND c.payload->'product'=NEW.payload->'product' AND c.payload->'purity'=NEW.payload->'purity' AND c.version=(NEW.payload->>'profileConfirmedVersion')::integer)) THEN RAISE EXCEPTION 'HOLDING_PROFILE_IMMUTABLE' USING ERRCODE='23514'; END IF;
 END IF; RETURN NEW;
END $$;
