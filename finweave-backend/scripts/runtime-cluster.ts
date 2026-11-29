import { execFile, execSync } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile, unlink, readFile, appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'node:net';
import { Pool } from 'pg';
import { migrateRuntime } from '../src/runtime/migrate.ts';
import type { Config, Profile } from '../src/runtime/config.ts';

const exec = promisify(execFile);
const shortPath = (p: string) =>
  process.platform === 'win32'
    ? execSync(`for %I in ("${p}") do @echo %~sI`, { shell: 'cmd.exe', encoding: 'utf8' }).trim() || p
    : p;

const RUNTIME_PROFILES: Profile[] = ['user', 'ops', 'ingestion', 'market', 'forecast', 'agent', 'retention'];
const CLUSTER_ROLES = [
  ...RUNTIME_PROFILES.map(p => `fw_local_${p}`),
  'fw_local_ops_business',
  ...RUNTIME_PROFILES.map(p => `fw_runtime_${p}`),
  'fw_runtime_ops_business',
  'fw_runtime_operator',
  'fw_ai_sql',
];

export function buildExternalClusterDbName(label: string): string {
  const safe = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30) || 'run';
  return `fw_ci_${safe}_${randomBytes(4).toString('hex')}`;
}

export function isExternalClusterMode(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.FINWEAVE_PG_ADMIN_URL?.trim());
}

async function provisionRoles(admin: Pool, urlTemplate: URL): Promise<Record<Profile, Config>> {
  const configs = {} as Record<Profile, Config>;
  for (const profile of RUNTIME_PROFILES) {
    const login = 'fw_local_' + profile;
    const pass = randomBytes(32).toString('hex');
    // Fixed allowlisted identifiers and hex-generated secrets; no user SQL interpolation.
    await admin.query(`CREATE ROLE ${login} LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '${pass}' IN ROLE fw_runtime_${profile}`);
    const profileUrl = new URL(urlTemplate.toString());
    profileUrl.username = login;
    profileUrl.password = pass;
    configs[profile] = {
      profile,
      databaseUrl: profileUrl.toString(),
      origin: profile === 'ops' ? 'http://127.0.0.1:4311' : 'http://127.0.0.1:4310',
      pepper: randomBytes(32),
      replayKey: randomBytes(32),
      ...(profile === 'ops' ? { factorKey: randomBytes(32) } : {}),
      recoveryEpoch: 0,
      local: true,
    };
  }
  const businessPassword = randomBytes(32).toString('hex');
  await admin.query(
    `CREATE ROLE fw_local_ops_business LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '${businessPassword}' IN ROLE fw_runtime_ops_business`,
  );
  const businessUrl = new URL(urlTemplate.toString());
  businessUrl.username = 'fw_local_ops_business';
  businessUrl.password = businessPassword;
  configs.ops.opsBusinessDatabaseUrl = businessUrl.toString();
  return configs;
}

async function dropClusterRoles(maint: Pool): Promise<void> {
  for (const role of CLUSTER_ROLES) {
    await maint.query(`DROP ROLE IF EXISTS ${role}`).catch(() => {});
  }
}

async function startExternalCluster(label: string, rawAdminUrl: string) {
  const rawDir = resolve('.local', label);
  await mkdir(rawDir, { recursive: true });
  const dir = shortPath(rawDir);

  const maintUrl = new URL(rawAdminUrl);
  if (!['postgresql:', 'postgres:'].includes(maintUrl.protocol)) {
    throw Error('FINWEAVE_PG_ADMIN_URL_INVALID');
  }

  const dbName = buildExternalClusterDbName(label);
  const maint = new Pool({ connectionString: maintUrl.toString(), max: 2 });
  await dropClusterRoles(maint);
  await maint.query(`CREATE DATABASE "${dbName}"`);

  const dbUrl = new URL(maintUrl.toString());
  dbUrl.pathname = '/' + dbName;
  const adminUrl = dbUrl.toString();
  const admin = new Pool({ connectionString: adminUrl, max: 4 });

  try {
    await migrateRuntime(admin);
    const configs = await provisionRoles(admin, dbUrl);
    return {
      dir,
      cluster: dbName,
      admin,
      adminUrl,
      configs,
      async stop() {
        await admin.end();
        await maint.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`).catch(() => {});
        await dropClusterRoles(maint);
        await maint.end();
      },
    };
  } catch (e) {
    await admin.end().catch(() => {});
    await maint.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`).catch(() => {});
    await dropClusterRoles(maint);
    await maint.end().catch(() => {});
    throw e;
  }
}

export async function startCluster(label: string) {
  const externalUrl = process.env.FINWEAVE_PG_ADMIN_URL?.trim();
  if (externalUrl) {
    return startExternalCluster(label, externalUrl);
  }

  const { initdb, pg_ctl } = await import('@embedded-postgres/windows-x64');
  const rawDir = resolve('.local', label);
  await mkdir(rawDir, { recursive: true });
  const dir = shortPath(rawDir);
  const initdbBin = shortPath(initdb);
  const pgCtlBin = shortPath(pg_ctl);
  const password = randomBytes(32).toString('hex');
  const pw = resolve(dir, 'pw.tmp');
  const cluster = resolve(dir, 'pg');
  const server = createServer();
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  await new Promise<void>(r => server.close(() => r()));
  await writeFile(pw, password, { flag: 'wx' });
  try {
    await exec(initdbBin, ['-D', cluster, '-U', 'fw_local', '--auth=scram-sha-256', '--pwfile', pw, '--encoding=UTF8', '--locale=C'], {
      windowsHide: true,
      timeout: 60000,
    });
  } finally {
    await unlink(pw);
  }
  // Persist across restarts: never send SQL parameters/error detail to native logs.
  await appendFile(resolve(cluster, 'postgresql.conf'), '\n' + (await readFile('database/runtime/private-logging.conf', 'utf8')));
  await exec(
    pgCtlBin,
    ['-D', cluster, '-l', resolve(dir, 'postgres.log'), '-w', 'start', '-o', `-h 127.0.0.1 -p ${port} -c timezone=UTC -c max_connections=30`],
    { windowsHide: true, timeout: 60000 },
  );
  const adminUrl = `postgresql://fw_local:${password}@127.0.0.1:${port}/postgres`;
  const admin = new Pool({ connectionString: adminUrl, max: 4 });
  try {
    await migrateRuntime(admin);
    const configs = await provisionRoles(admin, new URL(adminUrl));
    return {
      dir,
      cluster,
      admin,
      adminUrl,
      configs,
      async stop() {
        await admin.end();
        await exec(pgCtlBin, ['-D', cluster, '-w', 'stop', '-m', 'fast'], { windowsHide: true, timeout: 30000 });
      },
    };
  } catch (e) {
    await admin.end();
    await exec(pgCtlBin, ['-D', cluster, '-w', 'stop', '-m', 'fast'], { windowsHide: true });
    throw e;
  }
}
