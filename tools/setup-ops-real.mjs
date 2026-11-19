#!/usr/bin/env node
/**
 * Setup Real Admin / Operations for FinWeave on Neon PostgreSQL:
 * 1. Creates dedicated restricted roles fw_neon_ops and fw_neon_ops_business in Neon DB.
 * 2. Seeds fw_ops.identities with an operator-provided email and random password/TOTP seed.
 * 3. Writes finweave/.local/docker-ops-secret.json with separate auth and business pools.
 * 4. Writes finweave-web/admin/.env.local (VITE_ADMIN_DATA_MODE=backend).
 */
import { randomBytes } from 'node:crypto';
import { writeFileSync, chmodSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = resolve(root, 'finweave-backend');
const { Pool } = createRequire(resolve(backendDir, 'package.json'))('pg');
const { hashPassword, seal, token } = await import(pathToFileURL(resolve(backendDir, 'src/runtime/crypto.ts')).href);

const rotateMode = process.argv.includes('--rotate') || process.env.FW_OPS_ROTATE === '1';
const credentialsPath = resolve(root, '.local', 'admin-credentials.json');
if (existsSync(credentialsPath) && !rotateMode) {
  throw new Error('Admin credential file already exists; pass --rotate or FW_OPS_ROTATE=1 to rotate credentials.');
}
const opsSecretPath = resolve(root, '.local', 'docker-ops-secret.json');
const adminEnvPath = resolve(root, 'finweave-web', 'admin', '.env.local');

const adminEmail = process.env.FW_OPS_ADMIN_EMAIL?.trim().toLowerCase();
if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(adminEmail) || adminEmail.endsWith('.test')) {
  throw new Error('Set FW_OPS_ADMIN_EMAIL to a real operator email before provisioning.');
}
const adminDbUrl = process.env.FW_PROVISIONER_DATABASE_URL?.trim();
if (!adminDbUrl) throw new Error('Set FW_PROVISIONER_DATABASE_URL to a separate privileged provisioning connection; runtime credentials cannot provision roles.');
const adminPool = new Pool({ connectionString: adminDbUrl, max: 2 });

const opsPass = randomBytes(16).toString('hex');
const businessPass = randomBytes(16).toString('hex');

const parsed = new URL(adminDbUrl);
const host = parsed.host;
const dbName = parsed.pathname.replace(/^\//, '');

const opsDbUrl = `postgresql://fw_neon_ops:${opsPass}@${host}/${dbName}?sslmode=require`;
const opsBusinessDbUrl = `postgresql://fw_neon_ops_business:${businessPass}@${host}/${dbName}?sslmode=require`;

try {
  console.log('1. Configuring PostgreSQL roles in Neon DB...');
  await adminPool.query(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'fw_neon_ops') THEN
        CREATE ROLE fw_neon_ops LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB PASSWORD '${opsPass}' IN ROLE fw_runtime_ops;
      ELSE
        ALTER ROLE fw_neon_ops WITH LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB PASSWORD '${opsPass}';
      END IF;
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'fw_neon_ops_business') THEN
        CREATE ROLE fw_neon_ops_business LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB PASSWORD '${businessPass}' IN ROLE fw_runtime_ops_business;
      ELSE
        ALTER ROLE fw_neon_ops_business WITH LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB PASSWORD '${businessPass}';
      END IF;
    END $$;
  `);

  // Grant permissions to access schema
  await adminPool.query('GRANT USAGE ON SCHEMA fw_control, fw_ops, fw_ops_private TO fw_neon_ops');
  await adminPool.query('GRANT USAGE ON SCHEMA fw_control, fw_ops, fw_ops_private, fw_dispatch, fw_finance TO fw_neon_ops_business');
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
    recoveryEpoch: 0,
    local: false,
  };

  writeFileSync(opsSecretPath, JSON.stringify(opsSecret, null, 2) + '\n', { mode: 0o600 });
  console.log('2. Wrote ops secret:', opsSecretPath);

  // 3. Seed Real Admin Identity
  const adminPass = randomBytes(32).toString('base64url');
  const adminSeed = randomBytes(32);
  await adminPool.query("UPDATE fw_ops.sessions SET revoked = true WHERE subject_id IN (SELECT id FROM fw_ops.identities WHERE email LIKE '%.local' OR email LIKE '%.test')");
  await adminPool.query("UPDATE fw_ops.identities SET active = false, epoch = epoch + 1 WHERE email LIKE '%.local' OR email LIKE '%.test'");

  let adminId = token();
  const priorAdmin = await adminPool.query('SELECT id FROM fw_ops.identities WHERE email=$1', [adminEmail]);
  if (priorAdmin.rowCount && !rotateMode) {
    throw new Error('Operator identity already exists; pass --rotate or FW_OPS_ROTATE=1 to rotate credentials and revoke active sessions.');
  }
  const hashedPass = await hashPassword(adminPass);
  if (priorAdmin.rowCount && rotateMode) {
    adminId = priorAdmin.rows[0].id;
    const sealedSeed = seal(factorKey, adminSeed.toString('base64url'), 'totp:' + adminId);
    await adminPool.query(
      'UPDATE fw_ops.identities SET password = $2, seed = $3, active = true, epoch = epoch + 1, last_step = 0 WHERE id = $1',
      [adminId, hashedPass, sealedSeed],
    );
    await adminPool.query('UPDATE fw_ops.sessions SET revoked = true WHERE subject_id = $1', [adminId]);
    console.log('3. Rotated existing admin identity in Neon DB and revoked prior sessions.');
  } else {
    const sealedSeed = seal(factorKey, adminSeed.toString('base64url'), 'totp:' + adminId);
    await adminPool.query(
      'INSERT INTO fw_ops.identities(id, email, password, seed, active) VALUES($1, $2, $3, $4, true)',
      [adminId, adminEmail, hashedPass, sealedSeed],
    );
    console.log('3. Seeded real admin in Neon DB:');
    console.log('   Admin identity created with a randomly generated password and TOTP seed.');
  }

  // 4. Save admin credentials file
  const credsPath = resolve(root, '.local', 'admin-credentials.json');
  writeFileSync(
    credsPath,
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
  chmodSync(credsPath, 0o600);
  console.log('4. Wrote admin credentials to:', credsPath);

  // 5. Write admin environment variable
  const adminEnvContent = [
    'VITE_ADMIN_DATA_MODE=backend',
    'VITE_OPS_API_URL=http://127.0.0.1:4183',
    '',
  ].join('\n');
  writeFileSync(adminEnvPath, adminEnvContent, 'utf8');
  console.log('5. Wrote admin/.env.local (VITE_ADMIN_DATA_MODE=backend)');
} finally {
  await adminPool.end();
}
