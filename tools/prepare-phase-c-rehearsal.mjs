#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readiness } from '../finweave-backend/src/runtime/readiness.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const { Pool } = createRequire(resolve(root, 'finweave-backend/package.json'))('pg');
const sourcePath = resolve(root, '.local/docker-user-secret.json');
const rehearsalDir = resolve(root, '.local/phase-c-rehearsal');
const targetPath = resolve(rehearsalDir, 'user.json');
const host = url => url.hostname.replace('-pooler.', '.');

async function prepare() {
  const source = JSON.parse(await readFile(sourcePath, 'utf8'));
  const current = new URL(source.databaseUrl);
  const raw = process.env.FW_REHEARSAL_PROVISIONER_DATABASE_URL?.trim();
  if (!raw) throw new Error('REHEARSAL_URL_REQUIRED');
  const provisioner = new URL(raw.replace(/^postgres:\/\//, 'postgresql://'));
  const expectedHost = process.env.FW_REHEARSAL_NEON_HOST?.trim().toLowerCase();

  if (source.profile !== 'user' || !current.hostname.endsWith('.neon.tech') ||
      provisioner.protocol !== 'postgresql:' || !provisioner.hostname.endsWith('.neon.tech') ||
      provisioner.hostname !== expectedHost || provisioner.hostname !== host(provisioner) ||
      host(provisioner) === host(current) || !provisioner.password ||
      provisioner.pathname !== current.pathname ||
      !['require', 'verify-ca', 'verify-full'].includes(provisioner.searchParams.get('sslmode'))) {
    throw new Error('REHEARSAL_TARGET_MISMATCH');
  }

  const existing = await lstat(targetPath).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (existing) throw new Error('REHEARSAL_CONFIG_ALREADY_EXISTS');

  const runtimePassword = randomBytes(32).toString('hex');
  const pool = new Pool({ connectionString: provisioner.href, max: 1, connectionTimeoutMillis: 15000 });
  let state;
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    ({ rows: [state] } = await client.query('SELECT epoch, locked, maintenance FROM fw_control.state'));
    if (state?.locked !== false || state.maintenance !== false || !Number.isInteger(state.epoch)) {
      throw new Error('REHEARSAL_DB_STATE_UNEXPECTED');
    }
    await client.query(`DO $role$ BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fw_neon_user') THEN
        ALTER ROLE fw_neon_user WITH LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION PASSWORD '${runtimePassword}';
      ELSE
        CREATE ROLE fw_neon_user LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION PASSWORD '${runtimePassword}';
      END IF;
    END $role$`);
    await client.query('GRANT fw_runtime_user TO fw_neon_user');
    const { rows: [{ unexpected }] } = await client.query(`SELECT EXISTS (
      SELECT 1 FROM pg_roles WHERE rolname NOT IN ('fw_neon_user', 'fw_runtime_user')
        AND pg_has_role('fw_neon_user', oid, 'member')
    ) AS unexpected`);
    if (unexpected) throw new Error('REHEARSAL_ROLE_HAS_EXTRA_MEMBERSHIPS');
    await client.query('COMMIT');
  } catch (error) {
    await client?.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client?.release();
    await pool.end();
  }

  const runtime = new URL(provisioner);
  runtime.username = 'fw_neon_user';
  runtime.password = runtimePassword;
  const runtimePool = new Pool({ connectionString: runtime.href, max: 1, connectionTimeoutMillis: 15000 });
  try {
    await readiness(runtimePool, { profile: 'user', recoveryEpoch: state.epoch });
  } finally {
    await runtimePool.end();
  }

  await mkdir(rehearsalDir, { recursive: true, mode: 0o700 });
  const config = { ...source, databaseUrl: runtime.href, recoveryEpoch: state.epoch };
  await writeFile(targetPath, JSON.stringify(config, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  console.log('PASS: fw_neon_user passed FinWeave readiness on the rehearsal database.');
  console.log('Rehearsal config: .local/phase-c-rehearsal/user.json');
}

try {
  await prepare();
} catch (error) {
  // PostgreSQL and URL errors can include connection or statement details.
  const label = /^(REHEARSAL_[A-Z_]+|STARTUP_[A-Z_]+|PROCESS_DB_CAPABILITY_MISMATCH)$/.test(error.message)
    ? error.message : error.code ?? 'REHEARSAL_PREPARE_FAILED';
  console.error(`Phase C rehearsal stopped (${label}).`);
  process.exitCode = 1;
}
