import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFile, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { initdb, pg_ctl } from '@embedded-postgres/windows-x64';
import { Client } from 'pg';
import { RUNTIME_MIGRATION_FILES } from '../src/runtime/migrate.ts';
import {
  assertDirectPostgresEndpoint,
  DEFAULT_MIGRATION_LOCK_KEY,
  rehearseOnNeonBranch,
  runLockedRuntimeMigration,
  verifySchemaPostMigration,
} from '../src/runtime/neon-migrate.ts';

const exec = promisify(execFile);
const shortPath = (p: string) =>
  process.platform === 'win32'
    ? execSync(`for %I in ("${p}") do @echo %~sI`, { shell: 'cmd.exe', encoding: 'utf8' }).trim() || p
    : p;

test('P1-12 unit: assertDirectPostgresEndpoint rejects Neon pooler hostnames and accepts direct endpoints', () => {
  assert.throws(
    () => assertDirectPostgresEndpoint('postgresql://u:p@ep-cool-morning-123-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require'),
    /DIRECT_ENDPOINT_REQUIRED/,
  );
  assert.throws(() => assertDirectPostgresEndpoint(''), /NEON_DIRECT_DATABASE_URL_REQUIRED/);
  assert.throws(() => assertDirectPostgresEndpoint('http://localhost:5432/db'), /NEON_DATABASE_URL_INVALID/);

  const parsed = assertDirectPostgresEndpoint(
    'postgresql://u:p@ep-cool-morning-123.ap-southeast-1.aws.neon.tech/neondb?sslmode=require',
  );
  assert.equal(parsed.hostname, 'ep-cool-morning-123.ap-southeast-1.aws.neon.tech');
});

test('P1-12 unit: rehearseOnNeonBranch creates branch, runs migrate+verify, and deletes branch even on failure', async () => {
  const apiLog: string[] = [];
  let deleteCount = 0;

  const server = createHttpServer((req, res) => {
    apiLog.push(`${req.method} ${req.url}`);
    if (req.method === 'POST' && req.url === '/api/v2/projects/proj-1/branches') {
      res.writeHead(201, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          branch: { id: 'br-rehearsal-1' },
          connection_uris: [
            { connection_uri: 'postgresql://mig:pw@ep-test.ap-southeast-1.aws.neon.tech/neondb?sslmode=require' },
          ],
        }),
      );
      return;
    }
    if (req.method === 'DELETE' && req.url === '/api/v2/projects/proj-1/branches/br-rehearsal-1') {
      deleteCount++;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ branch: { id: 'br-rehearsal-1' } }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const addr = server.address() as { port: number };
  const apiBaseUrl = `http://127.0.0.1:${addr.port}/api/v2`;

  try {
    const okResult = await rehearseOnNeonBranch({
      apiKey: 'neon-test-key',
      projectId: 'proj-1',
      apiBaseUrl,
      migrateFn: async conn => {
        assert.match(conn, /ep-test\.ap-southeast-1\.aws\.neon\.tech/);
        return { changed: true, appliedIds: ['001'], totalMigrations: 18, elapsedMs: 12 };
      },
      verifyFn: async () => ({
        ok: true,
        migrationCount: 18,
        schemas: ['fw_auth', 'fw_control', 'fw_finance', 'fw_dispatch', 'fw_ops'],
        unbalancedGroups: 0,
      }),
    });
    assert.equal(okResult.branchId, 'br-rehearsal-1');
    assert.equal(okResult.deleted, true);
    assert.equal(deleteCount, 1);

    await assert.rejects(
      rehearseOnNeonBranch({
        apiKey: 'neon-test-key',
        projectId: 'proj-1',
        apiBaseUrl,
        migrateFn: async () => {
          throw new Error('MIGRATION_FAILURE_INJECTED');
        },
      }),
      /MIGRATION_FAILURE_INJECTED/,
    );
    assert.equal(deleteCount, 2, 'temporary Neon branch must be deleted even if rehearsal fails');
  } finally {
    await new Promise<void>(r => server.close(() => r()));
  }
});

// Dựng PostgreSQL bằng bản embedded chỉ có cho Windows (initdb.exe); trên Linux CI bỏ qua như các test cluster khác.
test('P1-12 PostgreSQL: parallel locked migrations apply exactly once, schema verifies, and lock timeout rejects cleanly', { skip: process.platform !== 'win32' }, async () => {
  const rawDir = resolve('.local', 'p1-12-mig-' + Date.now());
  await mkdir(rawDir, { recursive: true });
  const dir = shortPath(rawDir);
  const initdbBin = shortPath(initdb);
  const pgCtlBin = shortPath(pg_ctl);
  const password = randomBytes(24).toString('hex');
  const pwFile = resolve(dir, 'pw.tmp');
  const clusterDir = resolve(dir, 'pg');

  const sock = createNetServer();
  await new Promise<void>(r => sock.listen(0, '127.0.0.1', r));
  const port = (sock.address() as { port: number }).port;
  await new Promise<void>(r => sock.close(() => r()));

  await writeFile(pwFile, password, { flag: 'wx' });
  try {
    await exec(initdbBin, ['-D', clusterDir, '-U', 'fw_local', '--auth=scram-sha-256', '--pwfile', pwFile, '--encoding=UTF8', '--locale=C'], {
      windowsHide: true,
      timeout: 60000,
    });
  } finally {
    await unlink(pwFile);
  }
  await appendFile(resolve(clusterDir, 'postgresql.conf'), '\n' + (await readFile('database/runtime/private-logging.conf', 'utf8')));
  await exec(
    pgCtlBin,
    ['-D', clusterDir, '-l', resolve(dir, 'postgres.log'), '-w', 'start', '-o', `-h 127.0.0.1 -p ${port} -c timezone=UTC -c max_connections=20`],
    { windowsHide: true, timeout: 60000 },
  );

  const connUrl = `postgresql://fw_local:${password}@127.0.0.1:${port}/postgres`;

  try {
    // Run two locked migrations concurrently against an empty DB: both succeed, exactly ONE applies!
    const [r1, r2] = await Promise.all([
      runLockedRuntimeMigration(connUrl),
      runLockedRuntimeMigration(connUrl),
    ]);

    assert.equal([r1, r2].filter(r => r.changed).length, 1);
    assert.equal([r1, r2].filter(r => !r.changed).length, 1);
    const winner = r1.changed ? r1 : r2;
    const loser = r1.changed ? r2 : r1;
    assert.equal(winner.appliedIds.length, RUNTIME_MIGRATION_FILES.length);
    assert.equal(loser.appliedIds.length, 0);
    assert.equal(winner.totalMigrations, RUNTIME_MIGRATION_FILES.length);
    assert.equal(loser.totalMigrations, RUNTIME_MIGRATION_FILES.length);

    // Schema & ledger post-migration verification passes
    const verify = await verifySchemaPostMigration(connUrl);
    assert.equal(verify.ok, true);
    assert.equal(verify.migrationCount, RUNTIME_MIGRATION_FILES.length);
    assert.equal(verify.unbalancedGroups, 0);

    // Hold the session advisory lock externally -> lock_timeout cancels competing runner with 55P03
    const holder = new Client({ connectionString: connUrl });
    await holder.connect();
    try {
      await holder.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [DEFAULT_MIGRATION_LOCK_KEY]);
      await assert.rejects(
        runLockedRuntimeMigration(connUrl, { lockTimeout: '250ms', statementTimeout: '5s' }),
        (err: any) => err?.code === '55P03',
      );
      await holder.query('SELECT pg_advisory_unlock(hashtextextended($1, 0))', [DEFAULT_MIGRATION_LOCK_KEY]);
    } finally {
      await holder.end();
    }
  } finally {
    await exec(pgCtlBin, ['-D', clusterDir, '-w', 'stop', '-m', 'fast'], { windowsHide: true, timeout: 30000 }).catch(() => {});
  }
});
