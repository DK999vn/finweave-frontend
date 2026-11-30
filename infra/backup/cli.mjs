// P1-13: Cloud Run Job fw-backup — stream pg_dump 18 -> age -> R2, heartbeat, restore-drill.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { evaluateBackupBudget } from './budget.mjs';
import {
  downloadEncryptedBackup,
  listBackupKeys,
  selectLatestBackupKey,
  uploadEncryptedBackup,
} from './r2-client.mjs';

export async function loadBackupConfig(filePath = process.env.FW_BACKUP_CONFIG_FILE || '/secrets/fw-backup/config.json') {
  const raw = await readFile(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object') throw new Error('BACKUP_CONFIG_INVALID');
  return parsed;
}

export function formatBackupKey(now = new Date()) {
  const iso = now.toISOString();
  const datePart = iso.slice(0, 10).replace(/-/g, '/');
  const stamp = iso.replace(/[:.]/g, '-');
  return `backups/pg18/${datePart}/finweave-${stamp}.dump.age`;
}

function collectStderr(child) {
  let err = '';
  child.stderr.on('data', chunk => {
    err += String(chunk);
  });
  return () => err.trim();
}

/**
 * Stream pg_dump --format=custom directly into age -r <publicKey> with zero plaintext disk writes.
 */
export async function defaultStreamEncryptedDump({ databaseUrl, agePublicKey }) {
  return new Promise((resolve, reject) => {
    const pgDump = spawn('pg_dump', ['--format=custom', '--no-owner', '--no-privileges', databaseUrl], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const age = spawn('age', ['-r', agePublicKey], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const pgDumpErr = collectStderr(pgDump);
    const ageErr = collectStderr(age);
    const chunks = [];

    pgDump.stdout.pipe(age.stdin);
    age.stdout.on('data', chunk => chunks.push(chunk));

    let pgExit = null;
    let ageExit = null;
    let settled = false;

    const fail = err => {
      if (settled) return;
      settled = true;
      pgDump.kill('SIGTERM');
      age.kill('SIGTERM');
      reject(err);
    };

    pgDump.on('error', fail);
    age.on('error', fail);
    pgDump.stdout.on('error', fail);
    age.stdin.on('error', fail);

    const maybeFinish = () => {
      if (settled || pgExit === null || ageExit === null) return;
      if (pgExit !== 0) {
        return fail(new Error(`PG_DUMP_FAILED:${pgExit}:${pgDumpErr()}`));
      }
      if (ageExit !== 0) {
        return fail(new Error(`AGE_ENCRYPT_FAILED:${ageExit}:${ageErr()}`));
      }
      settled = true;
      resolve(Buffer.concat(chunks));
    };

    pgDump.on('close', code => {
      pgExit = code ?? 1;
      maybeFinish();
    });
    age.on('close', code => {
      ageExit = code ?? 1;
      maybeFinish();
    });
  });
}

/**
 * Stream ciphertext from memory through age -d -> pg_restore with zero plaintext dump file on disk.
 */
export async function defaultStreamDecryptAndRestore({ ciphertext, ageIdentity, branchDatabaseUrl }) {
  return new Promise((resolve, reject) => {
    const age = spawn('age', ['-d', '-i', '/dev/fd/3'], {
      stdio: ['pipe', 'pipe', 'pipe', 'pipe'],
    });
    const pgRestore = spawn(
      'pg_restore',
      ['--clean', '--if-exists', '--no-owner', '--no-privileges', '--dbname', branchDatabaseUrl],
      { stdio: ['pipe', 'ignore', 'pipe'] },
    );

    const ageErr = collectStderr(age);
    const restoreErr = collectStderr(pgRestore);
    let ageExit = null;
    let restoreExit = null;
    let settled = false;

    const fail = err => {
      if (settled) return;
      settled = true;
      age.kill('SIGTERM');
      pgRestore.kill('SIGTERM');
      reject(err);
    };

    age.on('error', fail);
    pgRestore.on('error', fail);
    age.stdout.pipe(pgRestore.stdin);

    age.stdio[3].end(`${ageIdentity}\n`);
    age.stdin.end(ciphertext);

    const maybeFinish = () => {
      if (settled || ageExit === null || restoreExit === null) return;
      if (ageExit !== 0) {
        return fail(new Error(`AGE_DECRYPT_FAILED:${ageExit}:${ageErr()}`));
      }
      if (restoreExit !== 0) {
        return fail(new Error(`PG_RESTORE_FAILED:${restoreExit}:${restoreErr()}`));
      }
      settled = true;
      resolve();
    };

    age.on('close', code => {
      ageExit = code ?? 1;
      maybeFinish();
    });
    pgRestore.on('close', code => {
      restoreExit = code ?? 1;
      maybeFinish();
    });
  });
}

async function runPsqlScalar(databaseUrl, sql) {
  return new Promise((resolve, reject) => {
    const child = spawn('psql', [databaseUrl, '-At', '-c', sql], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    const err = collectStderr(child);
    child.stdout.on('data', c => {
      out += String(c);
    });
    child.on('error', reject);
    child.on('close', code => {
      if (code !== 0) return reject(new Error(`PSQL_FAILED:${code}:${err()}`));
      resolve(out.trim());
    });
  });
}

export async function defaultQueryDbSize(databaseUrl) {
  const raw = await runPsqlScalar(databaseUrl, 'SELECT pg_database_size(current_database())::bigint;');
  return Number(raw);
}

export async function defaultVerifyLedgerIntegrity(databaseUrl) {
  const raw = await runPsqlScalar(
    databaseUrl,
    'SELECT COUNT(*)::int FROM (SELECT entry_group_id FROM ledger_entries GROUP BY entry_group_id HAVING SUM(amount_minor) <> 0) t;',
  );
  return Number(raw) === 0;
}

export async function defaultQueryNeonEgress({ neonApiKey, neonProjectId, fetchImpl = fetch }) {
  if (!neonApiKey || !neonProjectId) return 0;
  const res = await fetchImpl(`https://console.neon.tech/api/v2/projects/${encodeURIComponent(neonProjectId)}`, {
    headers: { authorization: `Bearer ${neonApiKey}`, accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`NEON_PROJECT_QUERY_FAILED:${res.status}`);
  const body = await res.json();
  return Number(body?.project?.data_transfer_bytes ?? 0);
}

export async function runBackup(deps) {
  const {
    config,
    now = new Date(),
    force = false,
    queryDbSize = defaultQueryDbSize,
    queryNeonEgress = defaultQueryNeonEgress,
    streamEncryptedDump = defaultStreamEncryptedDump,
    uploadBackup = uploadEncryptedBackup,
    fetchImpl = fetch,
    log = obj => console.log(JSON.stringify(obj)),
  } = deps;

  const dbSizeBytes = await queryDbSize(config.databaseUrl);
  const monthlyEgressBytes = await queryNeonEgress({
    neonApiKey: config.neonApiKey,
    neonProjectId: config.neonProjectId,
    fetchImpl,
  });

  const budget = evaluateBackupBudget({ dbSizeBytes, monthlyEgressBytes, now, force });
  for (const warning of budget.warnings) {
    log({ event: 'backup_budget_warning', ...warning });
  }
  if (!budget.shouldRun) {
    log({ event: 'backup_skipped', reason: budget.reason, cadence: budget.cadence, alert: budget.alert });
    if (budget.alert) {
      throw new Error(budget.reason);
    }
    return { ok: true, skipped: true, reason: budget.reason };
  }

  const ciphertext = await streamEncryptedDump({
    databaseUrl: config.databaseUrl,
    agePublicKey: config.agePublicKey,
  });
  const sha256 = createHash('sha256').update(ciphertext).digest('hex');
  const key = formatBackupKey(now);

  await uploadBackup(config.r2, key, ciphertext, { sha256 }, fetchImpl);

  let heartbeatOk = false;
  if (config.heartbeatUrl) {
    const hbRes = await fetchImpl(config.heartbeatUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ service: 'fw-backup', status: 'ok', key, bytes: ciphertext.byteLength, sha256 }),
    });
    if (!hbRes.ok) throw new Error(`HEARTBEAT_FAILED:${hbRes.status}`);
    heartbeatOk = true;
  }

  const summary = {
    event: 'backup_completed',
    ok: true,
    skipped: false,
    key,
    dbSizeBytes,
    encryptedBytes: ciphertext.byteLength,
    sha256,
    cadence: budget.cadence,
    heartbeatOk,
  };
  log(summary);
  return summary;
}

export async function runRestoreDrill(deps) {
  const {
    config,
    now = () => new Date(),
    listKeys = listBackupKeys,
    downloadBackup = downloadEncryptedBackup,
    streamDecryptAndRestore = defaultStreamDecryptAndRestore,
    verifyLedgerIntegrity = defaultVerifyLedgerIntegrity,
    fetchImpl = fetch,
    log = obj => console.log(JSON.stringify(obj)),
  } = deps;

  const startedAt = now();
  const keys = await listKeys(config.r2, 'backups/pg18/', fetchImpl);
  const backupKey = selectLatestBackupKey(keys);
  const ciphertext = await downloadBackup(config.r2, backupKey, fetchImpl);

  const branchName = `restore-drill-${startedAt.toISOString().replace(/[:.]/g, '-').toLowerCase()}`;
  const createRes = await fetchImpl(
    `https://console.neon.tech/api/v2/projects/${encodeURIComponent(config.neonProjectId)}/branches`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${config.neonApiKey}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        endpoints: [{ type: 'read_write' }],
        branch: {
          name: branchName,
          ...(config.neonParentBranchId ? { parent_id: config.neonParentBranchId } : {}),
        },
      }),
    },
  );
  if (!createRes.ok) {
    throw new Error(`NEON_BRANCH_CREATE_FAILED:${createRes.status}`);
  }
  const branchData = await createRes.json();
  const branchId = branchData?.branch?.id;
  const branchDatabaseUrl = branchData?.connection_uris?.[0]?.connection_uri;
  if (!branchId || !branchDatabaseUrl) {
    throw new Error('NEON_BRANCH_MISSING_URI');
  }

  let branchDeleted = false;
  let ledgerBalanced = false;
  try {
    await streamDecryptAndRestore({
      ciphertext,
      ageIdentity: config.ageIdentity,
      branchDatabaseUrl,
    });
    ledgerBalanced = await verifyLedgerIntegrity(branchDatabaseUrl);
    if (!ledgerBalanced) {
      throw new Error('LEDGER_INTEGRITY_FAILED');
    }
  } finally {
    const delRes = await fetchImpl(
      `https://console.neon.tech/api/v2/projects/${encodeURIComponent(config.neonProjectId)}/branches/${encodeURIComponent(branchId)}`,
      {
        method: 'DELETE',
        headers: { authorization: `Bearer ${config.neonApiKey}` },
      },
    );
    branchDeleted = delRes.ok;
  }

  const finishedAt = now();
  const rtoSeconds = Math.max(0, Math.round((finishedAt.getTime() - startedAt.getTime()) / 1000));
  const report = {
    event: 'restore_drill_completed',
    ok: true,
    backupKey,
    branchId,
    branchDeleted,
    ledgerBalanced,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    rtoSeconds,
    withinRto24h: rtoSeconds <= 86400,
  };
  log(report);
  return report;
}

const isEntrypoint = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isEntrypoint) {
  const mode = process.argv[2] || 'backup';
  const config = await loadBackupConfig();
  if (mode === 'restore-drill') {
    await runRestoreDrill({ config });
  } else if (mode === 'backup') {
    await runBackup({ config });
  } else {
    console.error(`Unknown mode: ${mode}`);
    process.exit(2);
  }
}
