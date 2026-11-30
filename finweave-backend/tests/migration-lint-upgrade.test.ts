// P9-05 (test-strategy §4.2): Lint SQL migration va test nang cap tu ban truoc (001..018 -> moi nhat)
// tren PostgreSQL that voi du lieu tong hop, bao toan so du so cai va phien ban dong y lich su.
import assert from 'node:assert/strict';
import { execFile, execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFile, mkdir, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { createServer as createNetServer } from 'node:net';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { initdb, pg_ctl } from '@embedded-postgres/windows-x64';
import { Pool } from 'pg';
import { sha } from '../src/runtime/crypto.ts';
import { migrateRuntime, RUNTIME_MIGRATION_FILES } from '../src/runtime/migrate.ts';
import { lintMigrationDirectory, lintMigrationSql, stripSqlComments } from '../src/runtime/migration-lint.ts';
import { unitOfWork } from '../src/runtime/uow.ts';

const execFileAsync = promisify(execFile);
const backendRoot = resolve(import.meta.dirname, '..');
const shortPath = (p: string) =>
  process.platform === 'win32'
    ? execSync(`for %I in ("${p}") do @echo %~sI`, { shell: 'cmd.exe', encoding: 'utf8' }).trim() || p
    : p;

const canRunRealPg = process.platform === 'win32' || Boolean(process.env.PGHOST || process.env.DATABASE_URL);

test('P9-05 unit: stripSqlComments va lintMigrationSql bat dung cac thao tac khoa bang nguy hiem', () => {
  assert.equal(
    stripSqlComments("-- DROP TABLE x;\nSELECT /* TRUNCATE y; */ 1;").replace(/\s+/g, ' ').trim(),
    'SELECT 1;',
  );

  const safeNew = `
    SET lock_timeout = '5s';
    ALTER TABLE fw_auth.identities ADD COLUMN IF NOT EXISTS note text;
    CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_identities_state ON fw_auth.identities(state);
    ALTER TABLE fw_auth.identities ADD CONSTRAINT chk_note_len CHECK (char_length(note) <= 500) NOT VALID;
  `;
  assert.equal(lintMigrationSql('099_safe_expand.sql', safeNew).ok, true);

  const safeNewTable = `
    SET lock_timeout = '5s';
    CREATE TABLE IF NOT EXISTS fw_ops.audit_notes (id text PRIMARY KEY, label text NOT NULL);
    CREATE INDEX idx_audit_notes_label ON fw_ops.audit_notes(label);
  `;
  assert.equal(lintMigrationSql('099_new_table_index.sql', safeNewTable).ok, true);

  const badNoTimeout = lintMigrationSql('099_no_timeout.sql', 'ALTER TABLE fw_auth.identities ADD COLUMN x text;');
  assert.equal(badNoTimeout.ok, false);
  assert.ok(badNoTimeout.violations.some(v => v.rule === 'MISSING_LOCK_TIMEOUT'));

  const badIndex = lintMigrationSql(
    '099_bad_idx.sql',
    "SET lock_timeout = '5s'; CREATE INDEX idx_foo ON fw_auth.identities(email);",
  );
  assert.equal(badIndex.ok, false);
  assert.ok(badIndex.violations.some(v => v.rule === 'NON_CONCURRENT_INDEX'));

  const badNotNull = lintMigrationSql(
    '099_bad_notnull.sql',
    "SET lock_timeout = '5s'; ALTER TABLE fw_auth.identities ADD COLUMN foo text NOT NULL;",
  );
  assert.equal(badNotNull.ok, false);
  assert.ok(badNotNull.violations.some(v => v.rule === 'ADD_COLUMN_NOT_NULL_WITHOUT_DEFAULT'));

  const badConstraint = lintMigrationSql(
    '099_bad_chk.sql',
    "SET lock_timeout = '5s'; ALTER TABLE fw_auth.identities ADD CONSTRAINT chk_ok CHECK (epoch >= 0);",
  );
  assert.equal(badConstraint.ok, false);
  assert.ok(badConstraint.violations.some(v => v.rule === 'ADD_CONSTRAINT_WITHOUT_NOT_VALID'));

  const badAlterType = lintMigrationSql(
    '099_bad_type.sql',
    "SET lock_timeout = '5s'; ALTER TABLE fw_auth.identities ALTER COLUMN name TYPE varchar(100);",
  );
  assert.equal(badAlterType.ok, false);
  assert.ok(badAlterType.violations.some(v => v.rule === 'ALTER_COLUMN_TYPE_LOCK'));

  const badLock = lintMigrationSql('099_bad_lock.sql', "SET lock_timeout = '5s'; LOCK TABLE fw_auth.identities;");
  assert.equal(badLock.ok, false);
  assert.ok(badLock.violations.some(v => v.rule === 'DANGEROUS_TABLE_LOCK'));

  const contractBlocked = lintMigrationSql(
    '099_drop_col.sql',
    "SET lock_timeout = '5s'; ALTER TABLE fw_auth.identities DROP COLUMN old_col;",
  );
  assert.equal(contractBlocked.ok, false);
  assert.ok(contractBlocked.violations.some(v => v.rule === 'DESTRUCTIVE_CONTRACT_REQUIRES_ALLOW'));

  const contractAllowed = lintMigrationSql(
    '099_drop_col.sql',
    "-- lint-allow: contract-migration\nSET lock_timeout = '5s'; ALTER TABLE fw_auth.identities DROP COLUMN IF EXISTS old_col;",
  );
  assert.equal(contractAllowed.ok, true);
});

test('P9-05 CLI: lint-migrations.ts xanh tren database/runtime hien tai', async () => {
  const dirRes = await lintMigrationDirectory(resolve(backendRoot, 'database/runtime'));
  assert.equal(dirRes.ok, true);
  assert.ok(dirRes.checkedFiles >= 20);
  assert.equal(dirRes.legacySkipped, 18);

  const run = await execFileAsync(process.execPath, [resolve(backendRoot, 'scripts/lint-migrations.ts')]);
  const parsed = JSON.parse(run.stdout);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.violations.length, 0);
});

async function startUpgradeTestDb(): Promise<{ pool: Pool; stop: () => Promise<void> }> {
  if (process.platform !== 'win32') {
    const dbName = `fw_upgrade_${Date.now()}`;
    const admin = new Pool({
      host: process.env.PGHOST ?? '127.0.0.1',
      port: Number(process.env.PGPORT ?? '5432'),
      user: process.env.PGUSER ?? 'postgres',
      password: process.env.PGPASSWORD ?? 'postgres',
      database: process.env.PGDATABASE ?? 'postgres',
    });
    await admin.query(`CREATE DATABASE ${dbName}`);
    const pool = new Pool({
      host: process.env.PGHOST ?? '127.0.0.1',
      port: Number(process.env.PGPORT ?? '5432'),
      user: process.env.PGUSER ?? 'postgres',
      password: process.env.PGPASSWORD ?? 'postgres',
      database: dbName,
    });
    return {
      pool,
      stop: async () => {
        await pool.end().catch(() => {});
        await admin.query(`DROP DATABASE IF EXISTS ${dbName}`).catch(() => {});
        await admin.end().catch(() => {});
      },
    };
  }

  const rawDir = resolve(backendRoot, '.local', `p9-05-upg-${Date.now()}`);
  await mkdir(rawDir, { recursive: true });
  const dir = shortPath(rawDir);
  const initdbBin = shortPath(initdb);
  const pgCtlBin = shortPath(pg_ctl);
  const pw = randomBytes(20).toString('hex');
  const pwFile = resolve(dir, 'pw.tmp');
  const clusterDir = resolve(dir, 'pg');

  const sock = createNetServer();
  await new Promise<void>(r => sock.listen(0, '127.0.0.1', r));
  const port = (sock.address() as { port: number }).port;
  await new Promise<void>(r => sock.close(() => r()));

  await writeFile(pwFile, pw, { flag: 'wx' });
  try {
    await execFileAsync(
      initdbBin,
      ['-D', clusterDir, '-U', 'fw_local', '--auth=scram-sha-256', '--pwfile', pwFile, '--encoding=UTF8', '--locale=C'],
      { windowsHide: true, timeout: 60000 },
    );
  } finally {
    await unlink(pwFile);
  }
  await appendFile(
    resolve(clusterDir, 'postgresql.conf'),
    '\n' + (await readFile(resolve(backendRoot, 'database/runtime/private-logging.conf'), 'utf8')),
  );
  await execFileAsync(
    pgCtlBin,
    ['-D', clusterDir, '-l', resolve(dir, 'postgres.log'), '-w', 'start', '-o', `-h 127.0.0.1 -p ${port} -c timezone=UTC -c max_connections=20`],
    { windowsHide: true, timeout: 60000 },
  );

  const pool = new Pool({ connectionString: `postgresql://fw_local:${pw}@127.0.0.1:${port}/postgres`, max: 4 });
  return {
    pool,
    stop: async () => {
      await pool.end().catch(() => {});
      await execFileAsync(pgCtlBin, ['-D', clusterDir, '-m', 'fast', 'stop'], { windowsHide: true, timeout: 15000 }).catch(() => {});
      await rm(rawDir, { recursive: true, force: true }).catch(() => {});
    },
  };
}

test('P9-05 PostgreSQL: nang cap tu ban truoc (001..018) len moi nhat bao toan du lieu tong hop', { skip: !canRunRealPg }, async () => {
  const { pool, stop } = await startUpgradeTestDb();
  pool.on('error', () => {});

  try {
    // 1. Ap chi cac migration 001..018 (schema ban truoc).
    const baselineFiles = RUNTIME_MIGRATION_FILES.slice(0, 18);
    await unitOfWork(pool, async tx => {
      await tx.lock('fw-runtime-migration');
      await tx.query('CREATE SCHEMA IF NOT EXISTS fw_runtime_meta');
      await tx.query('CREATE TABLE IF NOT EXISTS fw_runtime_meta.migrations(id text PRIMARY KEY,checksum text NOT NULL)');
      for (const name of baselineFiles) {
        const sql = await readFile(resolve(backendRoot, 'database/runtime', name), 'utf8');
        await tx.query(sql);
        await tx.query('INSERT INTO fw_runtime_meta.migrations VALUES($1,$2)', [name.slice(0, 3), sha(sql)]);
      }
    });

    // 2. Nap du lieu tong hop tren ban 018 (so cai can bang niem phong + dong y decree-13-v1).
    const subjectId = 'SUBJ-P905';
    const workspaceId = 'WS-P905';
    await pool.query(
      `INSERT INTO fw_auth.identities(id, email, name, password, state)
       VALUES ($1, 'p905@test.local', 'Upgrade Tester', 'hash-placeholder', 'active')`,
      [subjectId],
    );
    await pool.query(
      `INSERT INTO fw_finance.workspaces(id, subject_id, tracking_start)
       VALUES ($1, $2, '2026-01-01')`,
      [workspaceId, subjectId],
    );
    await pool.query(
      `INSERT INTO fw_finance.accounts(workspace_id, id, payload)
       VALUES ($1, 'A_BANK', '{"id":"A_BANK","name":"Vietcombank","kind":"bank"}'::jsonb)`,
      [workspaceId],
    );
    await pool.query(
      `INSERT INTO fw_finance.ledger_accounts(workspace_id, id, account_id, purpose)
       VALUES ($1, 'LA_BANK', 'A_BANK', 'asset'), ($1, 'LA_EQUITY', NULL, 'income')`,
      [workspaceId],
    );
    await unitOfWork(pool, async tx => {
      await tx.query(
        `INSERT INTO fw_finance.events(workspace_id, id, version, family, payload)
         VALUES ($1, 'EV_1', 0, 'income', '{"kind":"income","accountId":"A_BANK","amount":{"value":"150000","currency":"VND"},"date":"2026-11-15","posting":"posted"}'::jsonb)`,
        [workspaceId],
      );
      await tx.query(
        `INSERT INTO fw_finance.entry_groups(workspace_id, id, event_id, event_version, sealed)
         VALUES ($1, 'GRP_1', 'EV_1', 0, false)`,
        [workspaceId],
      );
      await tx.query(
        `INSERT INTO fw_finance.posting_lines(workspace_id, group_id, line_no, ledger_id, signed_amount, currency)
         VALUES ($1, 'GRP_1', 1, 'LA_BANK', 150000, 'VND'), ($1, 'GRP_1', 2, 'LA_EQUITY', -150000, 'VND')`,
        [workspaceId],
      );
      await tx.query(`UPDATE fw_finance.entry_groups SET sealed = true WHERE workspace_id = $1 AND id = 'GRP_1'`, [
        workspaceId,
      ]);
    });
    await pool.query(
      `INSERT INTO fw_ai.user_data_consents(workspace_id, id, actor_id, consent_version, purposes, granted_at)
       VALUES ($1, 'c-pre-upgrade', $2, 'decree-13-v1', '["transaction_analysis"]'::jsonb, '2026-11-01T00:00:00Z')`,
      [workspaceId, subjectId],
    );

    // 3. Nang cap len phien ban moi nhat va kiem tra idempotency.
    const upgraded = await migrateRuntime(pool);
    assert.equal(upgraded, true);
    const rerun = await migrateRuntime(pool);
    assert.equal(rerun, false);

    // 4. Kiem tra du lieu lich su va rang buoc sau nang cap.
    const migCount = await pool.query('SELECT count(*)::int AS cnt FROM fw_runtime_meta.migrations');
    assert.equal(migCount.rows[0].cnt, RUNTIME_MIGRATION_FILES.length);

    const consentOld = await pool.query(
      `SELECT consent_version FROM fw_ai.user_data_consents WHERE workspace_id = $1 AND id = 'c-pre-upgrade'`,
      [workspaceId],
    );
    assert.equal(consentOld.rows[0].consent_version, 'decree-13-v1');

    await pool.query(
      `INSERT INTO fw_ai.user_data_consents(workspace_id, id, actor_id, purposes, granted_at)
       VALUES ($1, 'c-post-upgrade', $2, '["transaction_analysis"]'::jsonb, '2026-11-30T00:00:00Z')`,
      [workspaceId, subjectId],
    );
    const consentNew = await pool.query(
      `SELECT consent_version FROM fw_ai.user_data_consents WHERE workspace_id = $1 AND id = 'c-post-upgrade'`,
      [workspaceId],
    );
    assert.equal(consentNew.rows[0].consent_version, 'nd-356-2025-v1');

    const ledgerSum = await pool.query(
      `SELECT sum(signed_amount)::text AS net, count(*)::int AS lines
       FROM fw_finance.posting_lines WHERE workspace_id = $1 AND group_id = 'GRP_1'`,
      [workspaceId],
    );
    assert.equal(ledgerSum.rows[0].net, '0');
    assert.equal(ledgerSum.rows[0].lines, 2);

    const flags = await pool.query('SELECT count(*)::int AS cnt FROM fw_ops.feature_flags');
    assert.ok(flags.rows[0].cnt >= 7);

    const rlsCheck = await pool.query(
      `SELECT rolbypassrls FROM pg_roles WHERE rolname = 'fw_runtime_user'`,
    );
    assert.equal(rlsCheck.rows[0].rolbypassrls, false);
  } finally {
    await stop();
  }
});
