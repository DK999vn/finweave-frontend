-- 019: Update default consent_version from Decree 13/2023 ('decree-13-v1')
-- to Decree 356/2025/ND-CP ('nd-356-2025-v1') per CON-L02 / NFR-30 / P0-13.
-- Historical consent rows keep the version originally consented to.

SET lock_timeout = '5s';

ALTER TABLE fw_ai.user_data_consents
  ALTER COLUMN consent_version SET DEFAULT 'nd-356-2025-v1';

COMMENT ON COLUMN fw_ai.user_data_consents.consent_version IS
  'Phiên bản văn bản đồng ý xử lý dữ liệu cá nhân theo NĐ 356/2025/NĐ-CP (mặc định: nd-356-2025-v1).';
