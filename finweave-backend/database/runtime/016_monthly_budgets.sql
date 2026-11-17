CREATE TABLE fw_business.budgets(
 workspace_id text REFERENCES fw_finance.workspaces,id text,version integer NOT NULL DEFAULT 0,
 payload jsonb NOT NULL,PRIMARY KEY(workspace_id,id)
);
CREATE UNIQUE INDEX monthly_budget_unique ON fw_business.budgets(workspace_id,(payload->>'month'));
ALTER TABLE fw_business.budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE fw_business.budgets FORCE ROW LEVEL SECURITY;
CREATE POLICY owned ON fw_business.budgets TO fw_runtime_user
 USING(workspace_id=current_setting('fw.workspace',true) AND EXISTS(SELECT 1 FROM fw_finance.workspaces w WHERE w.id=workspace_id AND NOT blocked))
 WITH CHECK(workspace_id=current_setting('fw.workspace',true) AND EXISTS(SELECT 1 FROM fw_finance.workspaces w WHERE w.id=workspace_id AND NOT blocked));
GRANT SELECT,INSERT,UPDATE ON fw_business.budgets TO fw_runtime_user;
ALTER FUNCTION fw_business.capture(text) RENAME TO capture_before_budgets;
CREATE FUNCTION fw_business.capture(w text) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT fw_business.capture_before_budgets(w)||jsonb_build_object('budgets',(SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY id),'[]') FROM fw_business.budgets r WHERE workspace_id=w))
$$;
REVOKE ALL ON FUNCTION fw_business.capture(text),fw_business.capture_before_budgets(text) FROM PUBLIC;
