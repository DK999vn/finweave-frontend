#!/usr/bin/env node
/**
 * Step 6: Cross-Platform Encrypted Database Backup, Restore Drill & Off-Host Cloud Replication
 *
 * 1. Connects to Neon PostgreSQL (or DATABASE_URL) and exports all fw_* tables.
 * 2. Compresses (gzip level 9) + encrypts with AES-256-GCM (scrypt key derivation).
 * 3. Generates SHA-256 manifest in finweave/.local/backups/.
 * 4. Runs automated Restore Verification Drill (SHA-256 + AES-256-GCM decrypt + row-count match).
 * 5. Replicates encrypted archive off-host to Cloudflare D1 (finweave-d1) and optionally Backblaze B2.
 * 6. Prunes local backup files older than RETENTION_DAYS (default: 7).
 */
import { spawnSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = resolve(root, 'finweave-backend');
const { Pool } = createRequire(resolve(backendDir, 'package.json'))('pg');

const envPath = resolve(root, '.env');
const secretPath = resolve(root, '.local', 'docker-user-secret.json');
const backupsDir = resolve(root, '.local', 'backups');
const MAGIC = Buffer.from('FWBK01', 'ascii');

function loadEnvFile(path) {
  const vars = {};
  if (!existsSync(path)) return vars;
  const content = readFileSync(path, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

const fileEnv = loadEnvFile(envPath);
const getEnv = (name) => (process.env[name] || fileEnv[name] || '').trim();

let databaseUrl = getEnv('DATABASE_URL');
if (!databaseUrl && existsSync(secretPath)) {
  try {
    const secret = JSON.parse(readFileSync(secretPath, 'utf8'));
    if (typeof secret.databaseUrl === 'string') {
      databaseUrl = secret.databaseUrl.trim();
    }
  } catch (err) {
    console.error(`Failed to parse ${secretPath}: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

if (!databaseUrl) {
  console.error('ERROR: Missing DATABASE_URL in .env or databaseUrl in .local/docker-user-secret.json.');
  process.exit(1);
}

let passphrase = getEnv('BACKUP_PASSPHRASE');
if (!passphrase) {
  passphrase = randomBytes(32).toString('base64url');
  if (existsSync(envPath)) {
    const existing = readFileSync(envPath, 'utf8');
    const prefix = existing.length > 0 && !existing.endsWith('\n') ? '\n' : '';
    writeFileSync(envPath, `${existing}${prefix}BACKUP_PASSPHRASE=${passphrase}\n`, { mode: 0o600 });
  } else {
    writeFileSync(envPath, `BACKUP_PASSPHRASE=${passphrase}\n`, { mode: 0o600 });
  }
  console.log('Generated new 32-byte BACKUP_PASSPHRASE and persisted it to finweave/.env (git-ignored).');
}

const parsedDb = new URL(databaseUrl);
console.log(`[backup] Step A: Snapshotting PostgreSQL host ${parsedDb.hostname} ...`);

const pool = new Pool({
  connectionString: databaseUrl,
  max: 2,
  connectionTimeoutMillis: 15000,
});

let snapshot;
try {
  const tableRes = await pool.query(
    `SELECT table_schema, table_name
     FROM information_schema.tables
     WHERE table_schema LIKE 'fw_%' AND table_type = 'BASE TABLE'
     ORDER BY table_schema, table_name`,
  );

  const tables = {};
  const tableCounts = {};
  const schemasSet = new Set();
  let totalRows = 0;

  for (const row of tableRes.rows) {
    const schema = String(row.table_schema);
    const table = String(row.table_name);
    const fullName = `${schema}.${table}`;
    schemasSet.add(schema);

    const safeSchema = `"${schema.replaceAll('"', '""')}"`;
    const safeTable = `"${table.replaceAll('"', '""')}"`;
    const dataRes = await pool.query(`SELECT * FROM ${safeSchema}.${safeTable}`);
    tables[fullName] = dataRes.rows;
    tableCounts[fullName] = dataRes.rows.length;
    totalRows += dataRes.rows.length;
  }

  snapshot = {
    createdAt: new Date().toISOString(),
    schemas: [...schemasSet].sort(),
    tableCounts,
    totalRows,
    tables,
  };
  console.log(
    `[backup] Exported ${Object.keys(tables).length} tables across ${snapshot.schemas.length} schemas (${totalRows} total rows).`,
  );
} finally {
  await pool.end();
}

console.log('[backup] Step B: Compressing (gzip-9) & encrypting (AES-256-GCM)...');
mkdirSync(backupsDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const baseName = `finweave-${stamp}.backup.enc`;
const encPath = resolve(backupsDir, baseName);
const shaPath = `${encPath}.sha256`;

const jsonText = JSON.stringify(snapshot, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
const compressed = gzipSync(Buffer.from(jsonText, 'utf8'), { level: 9 });

const salt = randomBytes(16);
const iv = randomBytes(12);
const encKey = scryptSync(passphrase, salt, 32);
const cipher = createCipheriv('aes-256-gcm', encKey, iv);
const ciphertext = Buffer.concat([cipher.update(compressed), cipher.final()]);
const authTag = cipher.getAuthTag();
const archive = Buffer.concat([MAGIC, salt, iv, authTag, ciphertext]);

writeFileSync(encPath, archive, { mode: 0o600 });
const sha256Hex = createHash('sha256').update(archive).digest('hex');
writeFileSync(shaPath, `${sha256Hex}  ${baseName}\n`, { mode: 0o600 });

console.log(`[backup] Wrote encrypted archive: ${encPath} (${archive.length} bytes)`);
console.log(`[backup] SHA-256: ${sha256Hex}`);

console.log('[backup] Step C: Running automated Restore Verification Drill...');
const diskEnc = readFileSync(encPath);
const diskShaLine = readFileSync(shaPath, 'utf8').trim();
const expectedSha = diskShaLine.split(/\s+/)[0];
const actualSha = createHash('sha256').update(diskEnc).digest('hex');

if (actualSha !== expectedSha) {
  console.error(`ERROR: SHA-256 mismatch! Expected ${expectedSha}, got ${actualSha}`);
  process.exit(1);
}
if (!diskEnc.subarray(0, 6).equals(MAGIC)) {
  console.error('ERROR: Invalid backup header magic.');
  process.exit(1);
}

const rSalt = diskEnc.subarray(6, 22);
const rIv = diskEnc.subarray(22, 34);
const rTag = diskEnc.subarray(34, 50);
const rCipher = diskEnc.subarray(50);

const decKey = scryptSync(passphrase, rSalt, 32);
const decipher = createDecipheriv('aes-256-gcm', decKey, rIv);
decipher.setAuthTag(rTag);
const decryptedGz = Buffer.concat([decipher.update(rCipher), decipher.final()]);
const restored = JSON.parse(gunzipSync(decryptedGz).toString('utf8'));

if (
  restored.totalRows !== snapshot.totalRows ||
  Object.keys(restored.tables).length !== Object.keys(snapshot.tables).length
) {
  console.error('ERROR: Restore verification row/table count mismatch.');
  process.exit(1);
}
for (const tableName of Object.keys(snapshot.tables)) {
  if (!Array.isArray(restored.tables[tableName]) || restored.tables[tableName].length !== snapshot.tables[tableName].length) {
    console.error(`ERROR: Table ${tableName} count mismatch during restore drill.`);
    process.exit(1);
  }
}
console.log(
  `[backup] Restore Drill PASSED: SHA-256 verified, AES-256-GCM AuthTag verified, ${Object.keys(restored.tables).length} tables / ${restored.totalRows} rows intact.`,
);

console.log('[backup] Step D1: Replicating encrypted archive off-host to Cloudflare D1 (finweave-d1)...');
const payloadB64 = diskEnc.toString('base64');
const CHUNK_SIZE = 40000;
const chunks = [];
for (let offset = 0; offset < payloadB64.length; offset += CHUNK_SIZE) {
  chunks.push(payloadB64.slice(offset, offset + CHUNK_SIZE));
}

{
  const sqlFileRel = '.local/backups/.d1-upload.sql';
  const sqlFileAbs = resolve(root, sqlFileRel);
  const safeId = baseName.replaceAll("'", "''");
  const safeCreatedAt = snapshot.createdAt.replaceAll("'", "''");
  const safeSha = actualSha.replaceAll("'", "''");

  const sqlStatements = [
    'DROP TABLE IF EXISTS fw_cloud_backups;',
    'CREATE TABLE IF NOT EXISTS fw_cloud_backup_manifests (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, sha256 TEXT NOT NULL, byte_size INTEGER NOT NULL, total_rows INTEGER NOT NULL, chunk_count INTEGER NOT NULL);',
    'CREATE TABLE IF NOT EXISTS fw_cloud_backup_chunks (backup_id TEXT NOT NULL, chunk_index INTEGER NOT NULL, chunk_b64 TEXT NOT NULL, PRIMARY KEY (backup_id, chunk_index));',
    'DELETE FROM fw_cloud_backup_chunks WHERE backup_id NOT IN (SELECT id FROM fw_cloud_backup_manifests ORDER BY created_at DESC LIMIT 2);',
    'DELETE FROM fw_cloud_backup_manifests WHERE id NOT IN (SELECT id FROM fw_cloud_backup_manifests ORDER BY created_at DESC LIMIT 2);',
    `INSERT OR REPLACE INTO fw_cloud_backup_manifests (id, created_at, sha256, byte_size, total_rows, chunk_count) VALUES ('${safeId}', '${safeCreatedAt}', '${safeSha}', ${diskEnc.length}, ${snapshot.totalRows}, ${chunks.length});`,
  ];

  for (let i = 0; i < chunks.length; i += 1) {
    const safeChunk = chunks[i].replaceAll("'", "''");
    sqlStatements.push(
      `INSERT OR REPLACE INTO fw_cloud_backup_chunks (backup_id, chunk_index, chunk_b64) VALUES ('${safeId}', ${i}, '${safeChunk}');`,
    );
  }

  writeFileSync(sqlFileAbs, sqlStatements.join('\n') + '\n', 'utf8');
  try {
    const wranglerArgs = [
      'wrangler',
      'd1',
      'execute',
      'finweave-d1',
      '--remote',
      '--yes',
      '--config',
      'infra/cloudflare/wrangler.toml',
      '--file',
      sqlFileRel,
    ];
    const run =
      process.platform === 'win32'
        ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npx.cmd', ...wranglerArgs], {
            cwd: root,
            encoding: 'utf8',
          })
        : spawnSync('npx', wranglerArgs, { cwd: root, encoding: 'utf8' });

    if (run.status !== 0) {
      console.error(`ERROR: Cloudflare D1 replication failed (exit ${run.status}):\n${run.stdout}\n${run.stderr}`);
      process.exit(1);
    }

    const verifyArgs = [
      'wrangler',
      'd1',
      'execute',
      'finweave-d1',
      '--remote',
      '--yes',
      '--json',
      '--config',
      'infra/cloudflare/wrangler.toml',
      '--command',
      'SELECT m.id, m.created_at, m.sha256, m.byte_size, m.total_rows, m.chunk_count, COUNT(c.chunk_index) AS stored_chunks FROM fw_cloud_backup_manifests m LEFT JOIN fw_cloud_backup_chunks c ON c.backup_id = m.id GROUP BY m.id ORDER BY m.created_at DESC LIMIT 3;',
    ];
    const verify =
      process.platform === 'win32'
        ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npx.cmd', ...verifyArgs], {
            cwd: root,
            encoding: 'utf8',
          })
        : spawnSync('npx', verifyArgs, { cwd: root, encoding: 'utf8' });

    if (verify.status !== 0) {
      console.error(`ERROR: D1 verification query failed:\n${verify.stdout}\n${verify.stderr}`);
      process.exit(1);
    }

    const parsedD1 = JSON.parse(verify.stdout);
    const rows = parsedD1?.[0]?.results || [];
    const currentRow = rows.find((r) => r.id === baseName);
    if (!currentRow || Number(currentRow.stored_chunks) !== Number(currentRow.chunk_count)) {
      console.error('ERROR: Cloudflare D1 chunk count verification failed!', rows);
      process.exit(1);
    }
    console.log(`[backup] Cloudflare D1 replication PASSED (${rows.length} recent cloud backup manifest(s) in finweave-d1):`);
    for (const r of rows) {
      console.log(`  - ${r.id} | rows=${r.total_rows} | bytes=${r.byte_size} | chunks=${r.stored_chunks}/${r.chunk_count} | at=${r.created_at}`);
    }
  } finally {
    if (existsSync(sqlFileAbs)) {
      unlinkSync(sqlFileAbs);
    }
  }
}

console.log('[backup] Step D2: Checking optional Backblaze B2 Native API upload...');
const b2KeyId = getEnv('B2_KEY_ID');
const b2AppKey = getEnv('B2_APPLICATION_KEY');
const b2BucketId = getEnv('B2_BUCKET_ID');

if (!b2KeyId || !b2AppKey || !b2BucketId) {
  console.log('[backup] Backblaze B2 keys (B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET_ID) not configured in .env yet (optional; Cloudflare D1 off-host replication is already active).');
} else {
  const b2AuthRes = await fetch('https://api.backblazeb2.com/b2api/v2/b2_authorize_account', {
    headers: {
      Authorization: `Basic ${Buffer.from(`${b2KeyId}:${b2AppKey}`).toString('base64')}`,
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!b2AuthRes.ok) {
    console.error(`ERROR: Backblaze B2 authorize failed: HTTP ${b2AuthRes.status} ${await b2AuthRes.text()}`);
    process.exit(1);
  }
  const b2Auth = await b2AuthRes.json();
  const uploadUrlRes = await fetch(`${b2Auth.apiUrl}/b2api/v2/b2_get_upload_url`, {
    method: 'POST',
    headers: {
      Authorization: b2Auth.authorizationToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ bucketId: b2BucketId }),
    signal: AbortSignal.timeout(10000),
  });
  if (!uploadUrlRes.ok) {
    console.error(`ERROR: Backblaze B2 get_upload_url failed: HTTP ${uploadUrlRes.status} ${await uploadUrlRes.text()}`);
    process.exit(1);
  }
  const uploadUrlData = await uploadUrlRes.json();
  const sha1Hex = createHash('sha1').update(diskEnc).digest('hex');
  const uploadRes = await fetch(uploadUrlData.uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: uploadUrlData.authorizationToken,
      'X-Bz-File-Name': encodeURIComponent(`daily/${baseName}`).replace(/%2F/g, '/'),
      'Content-Type': 'application/octet-stream',
      'X-Bz-Content-Sha1': sha1Hex,
      'Content-Length': String(diskEnc.length),
    },
    body: diskEnc,
    signal: AbortSignal.timeout(20000),
  });
  if (!uploadRes.ok) {
    console.error(`ERROR: Backblaze B2 file upload failed: HTTP ${uploadRes.status} ${await uploadRes.text()}`);
    process.exit(1);
  }
  const uploaded = await uploadRes.json();
  console.log(`[backup] Backblaze B2 upload PASSED: fileId=${uploaded.fileId}, name=${uploaded.fileName}`);
}

const rawRetention = Number(getEnv('RETENTION_DAYS') || '7');
const retentionDays = Number.isFinite(rawRetention) && rawRetention > 0 ? rawRetention : 7;
const cutoffMs = Date.now() - retentionDays * 86400_000;
let pruned = 0;
let kept = 0;

for (const name of readdirSync(backupsDir)) {
  if (!name.endsWith('.backup.enc') && !name.endsWith('.backup.enc.sha256')) continue;
  const full = resolve(backupsDir, name);
  const st = statSync(full);
  if (st.mtimeMs < cutoffMs) {
    unlinkSync(full);
    pruned += 1;
  } else {
    kept += 1;
  }
}
console.log(`[backup] Step E: Retention check (${retentionDays} days): kept ${kept} file(s), pruned ${pruned} expired file(s).`);
console.log('[backup] Step 6 completed successfully.');
