import assert from 'node:assert/strict';
import test from 'node:test';
import { Pool } from 'pg';
import { startCluster } from '../scripts/runtime-cluster.ts';
import {
  DEFAULT_CONSENT_VERSION,
  getGovernanceOverview,
  updateDataConsents,
} from '../src/runtime/data-governance.ts';
import { migrateRuntime } from '../src/runtime/migrate.ts';
import { unitOfWork } from '../src/runtime/uow.ts';

const canRunCluster = process.platform === 'win32' || process.env.FINWEAVE_PG_INTEGRATION === '1';

test('P0-13 unit: DEFAULT_CONSENT_VERSION uses Decree 356/2025', () => {
  assert.equal(DEFAULT_CONSENT_VERSION, 'nd-356-2025-v1');
});

test('P0-13 real PostgreSQL: migration 019 sets consent_version default to nd-356-2025-v1 and preserves historical rows', { skip: !canRunCluster }, async () => {
  const cluster = await startCluster('p0-13-consent-' + Date.now());
  const pool = new Pool({ connectionString: cluster.configs.user.databaseUrl, max: 4 });
  for (const p of [pool, cluster.admin]) p.on('error', () => {});

  try {
    // 1. migrateRuntime is idempotent across 001..019 and records 019 checksum
    const rerunChanged = await migrateRuntime(cluster.admin);
    assert.equal(rerunChanged, false);
    const migRow = await cluster.admin.query(
      "SELECT id, checksum FROM fw_runtime_meta.migrations WHERE id = '019'",
    );
    assert.equal(migRow.rowCount, 1);

    // 2. Column default in Postgres catalog is nd-356-2025-v1
    const colRow = await cluster.admin.query(
      `SELECT column_default
       FROM information_schema.columns
       WHERE table_schema = 'fw_ai'
         AND table_name = 'user_data_consents'
         AND column_name = 'consent_version'`,
    );
    assert.equal(colRow.rowCount, 1);
    assert.match(String(colRow.rows[0].column_default), /nd-356-2025-v1/);

    // 3. Create workspace & subject under admin, then test RLS-enforced runtime path
    const subjectId = 'SUBJ-P013';
    const workspaceId = 'WS-P013';
    await cluster.admin.query(
      `INSERT INTO fw_auth.identities(id, email, name, password, state)
       VALUES ($1, $2, 'Tester', 'hash', 'active')`,
      [subjectId, 'p013@test.local'],
    );
    await cluster.admin.query(
      `INSERT INTO fw_finance.workspaces(id, subject_id, tracking_start)
       VALUES ($1, $2, '2026-01-01')`,
      [workspaceId, subjectId],
    );

    // Historical row with decree-13-v1 stays intact
    await cluster.admin.query(
      `INSERT INTO fw_ai.user_data_consents(workspace_id, id, actor_id, consent_version, purposes, granted_at)
       VALUES ($1, 'c-legacy', $2, 'decree-13-v1', '["transaction_analysis"]'::jsonb, '2026-11-01T00:00:00Z')`,
      [workspaceId, subjectId],
    );

    // Implicit default on INSERT uses nd-356-2025-v1
    await cluster.admin.query(
      `INSERT INTO fw_ai.user_data_consents(workspace_id, id, actor_id, purposes, granted_at)
       VALUES ($1, 'c-default', $2, '["transaction_analysis"]'::jsonb, '2026-11-28T00:00:00Z')`,
      [workspaceId, subjectId],
    );
    const insertedDefault = await cluster.admin.query(
      `SELECT consent_version FROM fw_ai.user_data_consents WHERE workspace_id = $1 AND id = 'c-default'`,
      [workspaceId],
    );
    assert.equal(insertedDefault.rows[0].consent_version, 'nd-356-2025-v1');

    // 4. Runtime helper updateDataConsents writes nd-356-2025-v1 under RLS & overview surfaces it
    await unitOfWork(pool, async (tx) => {
      await tx.query(`SELECT set_config('fw.subject', $1, true), set_config('fw.workspace', $2, true)`, [
        subjectId,
        workspaceId,
      ]);
      await updateDataConsents(tx, workspaceId, subjectId, ['transaction_analysis', 'ocr_receipts']);
      const ov = await getGovernanceOverview(tx, workspaceId, { workspaceId, accounts: [], events: [], goals: [], plans: [] }, '2026-11');
      assert.equal(ov.securityAndPrivacy.consentVersion, 'nd-356-2025-v1');
      assert.deepEqual(ov.securityAndPrivacy.consents, ['transaction_analysis', 'ocr_receipts']);
    });

    const legacyCheck = await cluster.admin.query(
      `SELECT consent_version FROM fw_ai.user_data_consents WHERE workspace_id = $1 AND id = 'c-legacy'`,
      [workspaceId],
    );
    assert.equal(legacyCheck.rows[0].consent_version, 'decree-13-v1');
  } finally {
    await pool.end();
    await cluster.stop();
  }
});
