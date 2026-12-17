-- 16/12/2026: nhật ký từng lượt dùng AI và hạn mức theo tài khoản.
-- Mỗi lượt hỏi Trợ lý ghi một dòng, kể cả lượt bị chặn vì hết hạn mức và lượt của tài khoản không giới hạn (admin thử nghiệm).
-- Hạn mức ngày/tuần đếm trực tiếp trên bảng này (outcome = 'counted'), không có bộ đếm riêng.
-- Gắn theo tài khoản (subject_id), không theo workspace, giống fw_auth.rates. Không có khóa ngoại tới
-- fw_auth.identities để quy trình xóa tài khoản không bị chặn.
SET lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS fw_auth.ai_usage(
  id text PRIMARY KEY,
  subject_id text NOT NULL,
  endpoint text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('counted', 'unlimited', 'blocked')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  finished_at timestamptz,
  model_calls integer,
  failed_calls integer,
  prompt_tokens integer,
  completion_tokens integer,
  cost_usd numeric(12, 6),
  models text
);

CREATE INDEX IF NOT EXISTS ai_usage_subject_time ON fw_auth.ai_usage(subject_id, created_at);

GRANT SELECT, INSERT, UPDATE ON fw_auth.ai_usage TO fw_runtime_user;
