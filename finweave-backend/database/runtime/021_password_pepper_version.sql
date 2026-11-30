-- P4-03 (G-08): Theo doi phien ban pepper mat khau tren fw_auth.identities.
-- 0 = bam cu chua co pepper; >= 1 = Argon2id kem secret pepper theo phien ban.
SET lock_timeout = '5s';

ALTER TABLE fw_auth.identities
  ADD COLUMN IF NOT EXISTS password_pepper_version smallint NOT NULL DEFAULT 0;
