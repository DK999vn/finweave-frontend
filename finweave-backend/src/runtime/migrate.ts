import { readFile } from 'node:fs/promises';
import type { Pool } from 'pg';
import { sha } from './crypto.ts';
import { unitOfWork, type UnitOfWorkOptions } from './uow.ts';

export const RUNTIME_MIGRATION_FILES = [
  '001_runtime.sql',
  '002_auth_payload_expiry.sql',
  '003_ops_restore_gate.sql',
  '004_job_device_fences.sql',
  '005_financial_engine.sql',
  '006_async_sources.sql',
  '007_business_workflows.sql',
  '008_assistant_planning.sql',
  '009_agent_runtime.sql',
  '010_ops_services.sql',
  '011_operations.sql',
  '012_expired_preview_retention.sql',
  '013_gold_profiles.sql',
  '014_stock_instruments.sql',
  '015_stock_profile_confirmation.sql',
  '016_monthly_budgets.sql',
  '017_momo_ai_core.sql',
  '018_security_hardening.sql',
  '019_consent_version_nd356.sql',
  '020_feature_flags.sql',
  '021_password_pepper_version.sql',
  '022_sandbox_workspaces.sql',
  '023_privacy_admin_workflows.sql',
  '024_privacy_policies.sql',
  '025_ai_usage.sql',
] as const;

export async function migrateRuntime(pool: Pool, options?: UnitOfWorkOptions) {
  const migrations = await Promise.all(
    RUNTIME_MIGRATION_FILES.map(async name => {
      const sql = await readFile(new URL('../../database/runtime/' + name, import.meta.url), 'utf8');
      // Checksum đã ghi có thể từ bản checkout CRLF (Windows) hoặc LF (Linux/Docker): coi hai kiểu xuống dòng là một.
      const lf = sql.replace(/\r\n/g, '\n');
      return { id: name.slice(0, 3), sql, hash: sha(sql), accepted: new Set([sha(sql), sha(lf), sha(lf.replace(/\n/g, '\r\n'))]) };
    }),
  );
  return unitOfWork(
    pool,
    async tx => {
      await tx.lock('fw-runtime-migration');
      await tx.query('CREATE SCHEMA IF NOT EXISTS fw_runtime_meta');
      await tx.query('CREATE TABLE IF NOT EXISTS fw_runtime_meta.migrations(id text PRIMARY KEY,checksum text NOT NULL)');
      let changed = false;
      for (const m of migrations) {
        const old = await tx.one('SELECT * FROM fw_runtime_meta.migrations WHERE id=$1', [m.id]);
        if (old) {
          if (!m.accepted.has(old.checksum)) throw Error('RUNTIME_MIGRATION_CHECKSUM_MISMATCH:' + m.id);
          continue;
        }
        await tx.query(m.sql);
        await tx.query('INSERT INTO fw_runtime_meta.migrations VALUES($1,$2)', [m.id, m.hash]);
        changed = true;
      }
      return changed;
    },
    false,
    options,
  );
}
