#!/usr/bin/env node
/**
 * Setup Real Admin / Operations for FinWeave on Neon PostgreSQL:
 * 1. Creates dedicated restricted roles fw_neon_ops and fw_neon_ops_business in Neon DB.
 * 2. Seeds fw_ops.identities with an operator-provided email and random password/TOTP seed.
 * 3. Writes finweave/.local/docker-ops-secret.json with separate auth and business pools.
 * 4. Writes finweave-web/admin/.env.local (VITE_ADMIN_DATA_MODE=backend).
 */
import { randomBytes } from 'node:crypto';
import { writeFileSync, chmodSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = resolve(root, 'finweave-backend');
const { Pool } = createRequire(resolve(backendDir, 'package.json'))('pg');
const { hashPassword, seal, token } = await import(pathToFileURL(resolve(backendDir, 'src/runtime/crypto.ts')).href);

const rotateMode = process.argv.includes('--rotate') || process.env.FW_OPS_ROTATE === '1';
const rehearsal = process.argv.includes('--rehearsal');
const production = process.argv.includes('--production');
if (rehearsal && production) throw new Error('OPS_CONFLICTING_TARGETS');
if (production && !rotateMode) throw new Error('OPS_ROTATE_REQUIRED');
const phaseC = rehearsal || production;
const outputDir = resolve(root, '.local', rehearsal ? 'phase-c-rehearsal' : production ? 'phase-c-production' : '');
const credentialsPath = resolve(outputDir, 'admin-credentials.json');
if (existsSync(credentialsPath) && !rotateMode) {
  throw new Error('Admin credential file already exists; pass --rotate or FW_OPS_ROTATE=1 to rotate credentials.');
}
const opsSecretPath = resolve(outputDir, phaseC ? 'ops.json' : 'docker-ops-secret.json');
const adminEnvPath = resolve(root, 'finweave-web', 'admin', '.env.local');

const adminEmail = process.env.FW_OPS_ADMIN_EMAIL?.trim().toLowerCase();
if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(adminEmail) || /\.(?:local|test)$/.test(adminEmail)) {
  throw new Error('Set FW_OPS_ADMIN_EMAIL to a real operator email before provisioning.');
}
const adminDbUrl = process.env.FW_PROVISIONER_DATABASE_URL?.trim();
if (!adminDbUrl) throw new Error('Set FW_PROVISIONER_DATABASE_URL to a separate privileged provisioning connection; runtime credentials cannot provision roles.');
let parsed;
try {
  parsed = new URL(adminDbUrl.replace(/^postgres:\/\//, 'postgresql://'));
} catch {
  throw new Error('Invalid provisioning URL');
}
if (phaseC) {
  const targetError = rehearsal ? 'REHEARSAL_TARGET_MISMATCH' : 'PRODUCTION_TARGET_MISMATCH';
  const expectedDb = new URL(JSON.parse(readFileSync(resolve(outputDir, 'user.json'), 'utf8')).databaseUrl);
  const rehearsalDb = new URL(JSON.parse(readFileSync(resolve(root, '.local/phase-c-rehearsal/user.json'), 'utf8')).databaseUrl);
  const liveDb = new URL(JSON.parse(readFileSync(resolve(root, '.local/docker-user-secret.json'), 'utf8')).databaseUrl);
  const directHost = url => url.hostname.replace('-pooler.', '.');
  if (parsed.protocol !== 'postgresql:' || !parsed.password || !parsed.hostname.endsWith('.neon.tech') ||
      expectedDb.username !== 'fw_neon_user' || parsed.hostname !== directHost(expectedDb) || parsed.pathname !== expectedDb.pathname) {
    throw new Error(targetError);
  }
  if (rehearsal && parsed.hostname === directHost(liveDb)) throw new Error(targetError);
  if (production && (parsed.username !== 'neondb_owner' || liveDb.username !== 'fw_neon_user' ||
      parsed.hostname !== directHost(liveDb) || parsed.pathname !== liveDb.pathname || parsed.hostname === directHost(rehearsalDb))) {
    throw new Error(targetError);
  }
  parsed.searchParams.set('sslmode', 'verify-full');
}
const adminPool = new Pool({ connectionString: parsed.href, max: 2, connectionTimeoutMillis: 15000 });

const opsPass = randomBytes(16).toString('hex');
const businessPass = randomBytes(16).toString('hex');

const host = parsed.host;
const dbName = parsed.pathname.replace(/^\//, '');

const opsDbUrl = `postgresql://fw_neon_ops:${opsPass}@${host}/${dbName}?sslmode=verify-full`;
const opsBusinessDbUrl = `postgresql://fw_neon_ops_business:${businessPass}@${host}/${dbName}?sslmode=verify-full`;

let client;
try {
  client = await adminPool.connect();
  await client.query('BEGIN');
  const { rows: [state] } = await client.query('SELECT epoch, locked, maintenance FROM fw_control.state');
  if (!Number.isInteger(state?.epoch) || state.locked !== false || state.maintenance !== false) {
    throw new Error('OPS_DB_STATE_UNEXPECTED');
  }
  const priorAdmin = await client.query('SELECT id FROM fw_ops.identities WHERE email=$1', [adminEmail]);
  if (priorAdmin.rowCount && !rotateMode) throw new Error('OPS_ROTATE_REQUIRED');
  const { rows: [{ otherAdmins }] } = await client.query(`SELECT EXISTS (
    SELECT 1 FROM fw_ops.identities WHERE active AND email <> $1 AND email NOT LIKE '%.local' AND email NOT LIKE '%.test'
  ) AS "otherAdmins"`, [adminEmail]);
  if (otherAdmins) throw new Error('OPS_OTHER_ACTIVE_ADMINS');
  mkdirSync(outputDir, { recursive: true, mode: 0o700 });
  console.log('1. Configuring PostgreSQL roles in Neon DB...');
  await client.query(`
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('fw_neon_ops', 'fw_neon_ops_business')
        AND (NOT rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)) THEN
        RAISE EXCEPTION 'OPS_UNSAFE_RUNTIME_ROLE';
      END IF;
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'fw_neon_ops') THEN
        CREATE ROLE fw_neon_ops LOGIN PASSWORD '${opsPass}' IN ROLE fw_runtime_ops;
      ELSE
        ALTER ROLE fw_neon_ops WITH PASSWORD '${opsPass}';
      END IF;
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'fw_neon_ops_business') THEN
        CREATE ROLE fw_neon_ops_business LOGIN PASSWORD '${businessPass}' IN ROLE fw_runtime_ops_business;
      ELSE
        ALTER ROLE fw_neon_ops_business WITH PASSWORD '${businessPass}';
      END IF;
    END $$;
  `);

  // Grant permissions to access schema
  await client.query('GRANT USAGE ON SCHEMA fw_control, fw_ops, fw_ops_private TO fw_neon_ops');
  await client.query('GRANT USAGE ON SCHEMA fw_control, fw_ops, fw_ops_private, fw_dispatch TO fw_neon_ops_business');
  await client.query('REVOKE USAGE ON SCHEMA fw_finance FROM fw_neon_ops, fw_neon_ops_business');
  console.log('   Roles fw_neon_ops and fw_neon_ops_business configured.');

  // 2. Setup Ops Secret
  const factorKey = randomBytes(32);
  const pepper = randomBytes(32);
  const replayKey = randomBytes(32);

  const opsSecret = {
    profile: 'ops',
    databaseUrl: opsDbUrl,
    opsBusinessDatabaseUrl: opsBusinessDbUrl,
    origin: 'http://127.0.0.1:4311',
    pepper: pepper.toString('base64url'),
    replayKey: replayKey.toString('base64url'),
    factorKey: factorKey.toString('base64url'),
    recoveryEpoch: state.epoch,
    local: false,
  };

  // 3. Seed Real Admin Identity
  const adminPass = randomBytes(32).toString('base64url');
  const adminSeed = randomBytes(32);
  await client.query("UPDATE fw_ops.sessions SET revoked = true WHERE subject_id IN (SELECT id FROM fw_ops.identities WHERE email LIKE '%.local' OR email LIKE '%.test')");
  await client.query("UPDATE fw_ops.identities SET active = false, epoch = epoch + 1 WHERE active AND (email LIKE '%.local' OR email LIKE '%.test')");

  let adminId = token();
  const hashedPass = await hashPassword(adminPass);
  if (priorAdmin.rowCount && rotateMode) {
    adminId = priorAdmin.rows[0].id;
    const sealedSeed = seal(factorKey, adminSeed.toString('base64url'), 'totp:' + adminId);
    await client.query(
      'UPDATE fw_ops.identities SET password = $2, seed = $3, active = true, epoch = epoch + 1, last_step = 0 WHERE id = $1',
      [adminId, hashedPass, sealedSeed],
    );
    await client.query('UPDATE fw_ops.sessions SET revoked = true WHERE subject_id = $1', [adminId]);
    console.log('3. Rotated existing admin identity in Neon DB and revoked prior sessions.');
  } else {
    const sealedSeed = seal(factorKey, adminSeed.toString('base64url'), 'totp:' + adminId);
    await client.query(
      'INSERT INTO fw_ops.identities(id, email, password, seed, active) VALUES($1, $2, $3, $4, true)',
      [adminId, adminEmail, hashedPass, sealedSeed],
    );
    console.log('3. Seeded real admin in Neon DB:');
    console.log('   Admin identity created with a randomly generated password and TOTP seed.');
  }
  await client.query('COMMIT');
  writeFileSync(opsSecretPath, JSON.stringify(opsSecret, null, 2) + '\n', { mode: 0o600 });
  console.log('Wrote ops secret:', opsSecretPath);

  // 4. Save admin credentials file
  writeFileSync(
    credentialsPath,
    JSON.stringify(
      {
        email: adminEmail,
        password: adminPass,
        seedBase64Url: adminSeed.toString('base64url'),
        note: 'Run node tools/get-mfa.mjs for live 6-digit TOTP MFA code',
      },
      null,
      2
    ) + '\n',
    { mode: 0o600, flag: rotateMode ? 'w' : 'wx' }
  );
  chmodSync(credentialsPath, 0o600);
  console.log('Wrote admin credentials:', credentialsPath);

  // 5. Write admin environment variable
  const adminEnvContent = [
    'VITE_ADMIN_DATA_MODE=backend',
    'VITE_OPS_API_URL=http://127.0.0.1:4183',
    '',
  ].join('\n');
  if (!phaseC) {
    writeFileSync(adminEnvPath, adminEnvContent, 'utf8');
    console.log('5. Wrote admin/.env.local (VITE_ADMIN_DATA_MODE=backend)');
  }
} catch (error) {
  await client?.query('ROLLBACK').catch(() => {});
  const code = /^OPS_[A-Z_]+$/.test(error.message) ? error.message
    : /^[A-Z0-9_]+$/.test(error.code ?? '') ? error.code : 'OPS_SETUP_FAILED';
  console.error(`Admin setup stopped (${code}).`);
  process.exitCode = 1;
} finally {
  client?.release();
  await adminPool.end();
}
