#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { readiness } from '../finweave-backend/src/runtime/readiness.ts';

const { Pool } = createRequire(new URL('../finweave-backend/package.json', import.meta.url))('pg');
const sourcePath = new URL('../.local/docker-user-secret.json', import.meta.url);
const rehearsalPath = new URL('../.local/phase-c-rehearsal/user.json', import.meta.url);
const outputDir = new URL('../.local/phase-c-production/', import.meta.url);
const candidatePath = new URL('user.json', outputDir);
const directHost = url => url.hostname.replace('-pooler.', '.');

async function prepare() {
  const source = JSON.parse(await readFile(sourcePath, 'utf8'));
  const current = new URL(source.databaseUrl);
  const rehearsal = new URL(JSON.parse(await readFile(rehearsalPath, 'utf8')).databaseUrl);
  const raw = process.env.FW_PRODUCTION_PROVISIONER_DATABASE_URL?.trim();
  if (!raw) throw new Error('PRODUCTION_URL_REQUIRED');
  const provisioner = new URL(raw.replace(/^postgres:\/\//, 'postgresql://'));
  if (source.profile !== 'user' || current.username !== 'neondb_owner' ||
      provisioner.protocol !== 'postgresql:' || provisioner.username !== 'neondb_owner' || !provisioner.password ||
      !provisioner.hostname.endsWith('.neon.tech') || provisioner.hostname !== directHost(current) ||
      provisioner.hostname === directHost(rehearsal) || provisioner.pathname !== current.pathname) {
    throw new Error('PRODUCTION_TARGET_MISMATCH');
  }

  provisioner.searchParams.set('sslmode', 'verify-full');
  const target = new URL(provisioner);
  target.username = 'fw_neon_user';

  const prior = await readFile(candidatePath, 'utf8').then(JSON.parse).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (prior) {
    const previousUrl = new URL(prior.databaseUrl);
    const sameConfig = Object.keys(source).every(key => key === 'databaseUrl' || prior[key] === source[key]);
    if (!sameConfig || previousUrl.username !== target.username || previousUrl.hostname !== target.hostname ||
        previousUrl.pathname !== target.pathname || !/^[a-f0-9]{64}$/.test(previousUrl.password)) {
      throw new Error('PRODUCTION_CANDIDATE_MISMATCH');
    }
    target.password = previousUrl.password;
    if (previousUrl.href !== target.href) throw new Error('PRODUCTION_CANDIDATE_MISMATCH');
  } else {
    target.password = randomBytes(32).toString('hex');
  }

  const pool = new Pool({ connectionString: provisioner.href, max: 1, connectionTimeoutMillis: 15000 });
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const { rows: [state] } = await client.query('SELECT epoch, locked, maintenance FROM fw_control.state');
    if (state?.locked !== false || state.maintenance !== false || state.epoch !== source.recoveryEpoch) {
      throw new Error('PRODUCTION_DB_STATE_MISMATCH');
    }

    const { rowCount: existingRole } = await client.query("SELECT 1 FROM pg_roles WHERE rolname='fw_neon_user'");
    if (existingRole && !prior) throw new Error('PRODUCTION_RUNTIME_ROLE_ALREADY_EXISTS');
    if (!prior) {
      await mkdir(outputDir, { recursive: true, mode: 0o700 });
      const candidate = { ...source, databaseUrl: target.href };
      await writeFile(candidatePath, JSON.stringify(candidate, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    }
    if (!existingRole) {
      await client.query(`CREATE ROLE fw_neon_user LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION PASSWORD '${target.password}'`);
      await client.query('GRANT fw_runtime_user TO fw_neon_user');
    }
    await client.query('COMMIT');
  } catch (error) {
    await client?.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client?.release();
    await pool.end();
  }

  const runtimePool = new Pool({ connectionString: target.href, max: 1, connectionTimeoutMillis: 15000 });
  try {
    await readiness(runtimePool, source);
    const { rows: [state] } = await runtimePool.query('SELECT epoch, locked, maintenance FROM fw_control.state');
    if (state?.locked !== false || state.maintenance !== false || state.epoch !== source.recoveryEpoch) {
      throw new Error('PRODUCTION_DB_STATE_MISMATCH');
    }
  } finally {
    await runtimePool.end();
  }
  console.log('PASS: fw_neon_user passed readiness on the production database.');
  console.log('Candidate: .local/phase-c-production/user.json');
}

try {
  await prepare();
} catch (error) {
  const label = /^(PRODUCTION_[A-Z_]+|STARTUP_[A-Z_]+|PROCESS_DB_CAPABILITY_MISMATCH)$/.test(error.message)
    ? error.message : /^[A-Z0-9_]+$/.test(error.code ?? '') ? error.code : 'PRODUCTION_PREPARE_FAILED';
  console.error(`Phase C production preparation stopped (${label}).`);
  process.exitCode = 1;
}
