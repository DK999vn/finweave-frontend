-- G20 (01/12/2026): 023 bật RLS cho fw_privacy.* nhưng chưa có policy nào, nên fw_runtime_user không đọc/ghi được.
-- Policy theo workspace hiện tại (fw.workspace). Không kèm điều kiện "workspace chưa bị khóa" để người dùng vẫn
-- xem và hủy được yêu cầu xóa của mình khi tài khoản đang đóng băng.
SET lock_timeout = '5s';

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['export_requests', 'deletion_requests', 'support_grants'] LOOP
    EXECUTE format('ALTER TABLE fw_privacy.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS owned ON fw_privacy.%I', t);
    EXECUTE format(
      'CREATE POLICY owned ON fw_privacy.%I TO fw_runtime_user USING (workspace_id = current_setting(''fw.workspace'', true)) WITH CHECK (workspace_id = current_setting(''fw.workspace'', true))',
      t
    );
  END LOOP;
END $$;
