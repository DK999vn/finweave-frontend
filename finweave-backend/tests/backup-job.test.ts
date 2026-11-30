// P1-13: Kiem tra Dockerfile.backup, fw-backup.yaml, budget bang thong Neon, R2 SigV4 client,
// luong runBackup (pg_dump -> age -> R2 + heartbeat) va runRestoreDrill (luon xoa branch Neon tam).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { root } from '../src/pins.ts';

const budgetMod = await import(pathToFileURL(resolve(root, 'infra/backup/budget.mjs')).href);
const r2Mod = await import(pathToFileURL(resolve(root, 'infra/backup/r2-client.mjs')).href);
const cliMod = await import(pathToFileURL(resolve(root, 'infra/backup/cli.mjs')).href);

test('P1-13: Dockerfile.backup va fw-backup.yaml ghim digest Postgres 18, khong latest, co user khong phai root', async () => {
  const df = await readFile(resolve(root, 'Dockerfile.backup'), 'utf8');
  assert.match(df, /postgres:18\.7-alpine@sha256:[0-9a-f]{64}/);
  assert.match(df, /\bage\b/);
  assert.match(df, /\bnodejs\b/);
  assert.match(df, /^USER\s+fwbackup$/m);
  assert.doesNotMatch(df, /:latest\b|\bcurl\b|\bwget\b/);

  const jobYaml = await readFile(resolve(root, 'infra/gcp/fw-backup.yaml'), 'utf8');
  assert.match(jobYaml, /^kind:\s+Job$/m);
  assert.match(jobYaml, /serviceAccountName:\s+fw-backup-rt@finweave-run\.iam\.gserviceaccount\.com/);
  assert.match(jobYaml, /secretName:\s+fw-backup-config/);
  assert.match(jobYaml, /key:\s+'1'/);
  assert.match(jobYaml, /readOnly:\s+true/);
  assert.match(jobYaml, /backup@sha256:[0-9a-f]{64}/);
  assert.doesNotMatch(jobYaml, /:latest\b/);

  const runbook = await readFile(resolve(root, 'docs/operations/runbooks/backup-failed.md'), 'utf8');
  assert.match(runbook, /restore-drill/);
});

test('P1-13: evaluateBackupBudget ap dung dung 3 nguong DB va gioi han 70%/90% bang thong Neon', () => {
  const { MIB, GIB, evaluateBackupBudget } = budgetMod;

  const nightly = evaluateBackupBudget({
    dbSizeBytes: 20 * MIB,
    monthlyEgressBytes: 500 * MIB,
    now: new Date('2026-11-30T02:00:00+07:00'),
  });
  assert.equal(nightly.shouldRun, true);
  assert.equal(nightly.cadence, 'nightly');
  assert.equal(nightly.warnings.length, 0);

  const oddSkip = evaluateBackupBudget({
    dbSizeBytes: 60 * MIB,
    monthlyEgressBytes: 500 * MIB,
    now: new Date('2026-11-29T02:00:00+07:00'),
  });
  assert.equal(oddSkip.cadence, 'every-2-days');
  assert.equal(oddSkip.shouldRun, false);
  assert.equal(oddSkip.reason, 'CADENCE_SKIP_ODD_DAY');

  const evenRun = evaluateBackupBudget({
    dbSizeBytes: 60 * MIB,
    monthlyEgressBytes: 500 * MIB,
    now: new Date('2026-11-30T02:00:00+07:00'),
  });
  assert.equal(evenRun.cadence, 'every-2-days');
  assert.equal(evenRun.shouldRun, true);

  const warn70 = evaluateBackupBudget({
    dbSizeBytes: 20 * MIB,
    monthlyEgressBytes: 3.6 * GIB,
  });
  assert.equal(warn70.shouldRun, true);
  assert.equal(warn70.warnings[0]?.code, 'EGRESS_BUDGET_70_PERCENT');

  const block90 = evaluateBackupBudget({
    dbSizeBytes: 20 * MIB,
    monthlyEgressBytes: 4.55 * GIB,
  });
  assert.equal(block90.shouldRun, false);
  assert.equal(block90.alert?.code, 'EGRESS_BUDGET_EXCEEDED');

  const over100 = evaluateBackupBudget({
    dbSizeBytes: 120 * MIB,
    monthlyEgressBytes: 100 * MIB,
  });
  assert.equal(over100.shouldRun, false);
  assert.equal(over100.cadence, 'upgrade-required');
  assert.equal(over100.alert?.code, 'DB_SIZE_UPGRADE_REQUIRED');
});

test('P1-13: R2 SigV4 client, runBackup va runRestoreDrill chay tron tru qua mock HTTP server va khong lo secret', async () => {
  const objects = new Map<string, Buffer>();
  const authHeaders: string[] = [];
  const heartbeats: unknown[] = [];
  const neonDeletedBranches: string[] = [];
  let createdBranchId = '';

  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');

      if (url.pathname.startsWith('/r2/')) {
        authHeaders.push(String(req.headers.authorization ?? ''));
        const bucketPrefix = '/r2/fw-backups';
        if (req.method === 'PUT' && url.pathname.startsWith(`${bucketPrefix}/`)) {
          const key = decodeURIComponent(url.pathname.slice(bucketPrefix.length + 1));
          objects.set(key, body);
          res.writeHead(200).end();
          return;
        }
        if (req.method === 'GET' && url.pathname === bucketPrefix && url.searchParams.get('list-type') === '2') {
          const prefix = url.searchParams.get('prefix') ?? '';
          const xmlKeys = [...objects.keys()]
            .filter(k => k.startsWith(prefix))
            .map(k => `<Contents><Key>${k}</Key></Contents>`)
            .join('');
          res.writeHead(200, { 'content-type': 'application/xml' }).end(`<ListBucketResult>${xmlKeys}</ListBucketResult>`);
          return;
        }
        if (req.method === 'GET' && url.pathname.startsWith(`${bucketPrefix}/`)) {
          const key = decodeURIComponent(url.pathname.slice(bucketPrefix.length + 1));
          const hit = objects.get(key);
          if (!hit) {
            res.writeHead(404).end();
            return;
          }
          res.writeHead(200).end(hit);
          return;
        }
      }

      if (url.pathname === '/heartbeat' && req.method === 'POST') {
        heartbeats.push(JSON.parse(body.toString('utf8')));
        res.writeHead(200).end('ok');
        return;
      }

      res.writeHead(404).end();
    });
  });

  await new Promise<void>(resolveReady => server.listen(0, '127.0.0.1', resolveReady));
  try {
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;
    const secretsToRedact = [
      'super-secret-db-password',
      'r2-secret-key-xyz',
      'AGE-SECRET-KEY-TESTONLY',
      'neon-secret-api-token',
    ];
    const config = {
      databaseUrl: `postgresql://fw_backup:${secretsToRedact[0]}@ep-test.ap-southeast-1.aws.neon.tech/finweave`,
      agePublicKey: 'age1examplepublickey',
      ageIdentity: secretsToRedact[2],
      neonApiKey: secretsToRedact[3],
      neonProjectId: 'proj-finweave-1',
      neonParentBranchId: 'br-main-1',
      heartbeatUrl: `${base}/heartbeat`,
      r2: {
        endpoint: `${base}/r2`,
        bucket: 'fw-backups',
        region: 'auto',
        accessKeyId: 'AKIAEXAMPLE',
        secretAccessKey: secretsToRedact[1],
      },
    };

    const logs: string[] = [];
    const customFetch: typeof fetch = async (input, init) => {
      const urlStr = String(input);
      if (urlStr.startsWith('https://console.neon.tech/api/v2/')) {
        if (init?.method === 'POST' && urlStr.endsWith('/branches')) {
          createdBranchId = 'br-drill-99';
          return new Response(
            JSON.stringify({
              branch: { id: createdBranchId },
              connection_uris: [{ connection_uri: 'postgresql://drill:pw@ep-drill.neon.tech/finweave' }],
            }),
            { status: 201 },
          );
        }
        if (init?.method === 'DELETE' && urlStr.endsWith('/branches/br-drill-99')) {
          neonDeletedBranches.push('br-drill-99');
          return new Response(null, { status: 204 });
        }
        return new Response(JSON.stringify({ project: { data_transfer_bytes: 100 * 1024 * 1024 } }), { status: 200 });
      }
      return fetch(input, init);
    };

    const backupRes = await cliMod.runBackup({
      config,
      now: new Date('2026-11-30T02:00:00Z'),
      queryDbSize: async () => 12 * 1024 * 1024,
      streamEncryptedDump: async () => Buffer.from('age-ciphertext-payload'),
      fetchImpl: customFetch,
      log: (o: unknown) => logs.push(JSON.stringify(o)),
    });

    assert.equal(backupRes.ok, true);
    assert.equal(backupRes.heartbeatOk, true);
    assert.equal(objects.size, 1);
    assert.equal(heartbeats.length, 1);
    assert.match(authHeaders[0]!, /^AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE\/\d{8}\/auto\/s3\/aws4_request/);

    const listed = await r2Mod.listBackupKeys(config.r2, 'backups/pg18/', customFetch);
    assert.equal(listed.length, 1);

    let tick = 0;
    const drillRes = await cliMod.runRestoreDrill({
      config,
      now: () => new Date(1_796_000_000_000 + tick++ * 42_000),
      streamDecryptAndRestore: async ({ ciphertext }: { ciphertext: Buffer }) => {
        assert.equal(ciphertext.toString('utf8'), 'age-ciphertext-payload');
      },
      verifyLedgerIntegrity: async () => true,
      fetchImpl: customFetch,
      log: (o: unknown) => logs.push(JSON.stringify(o)),
    });

    assert.equal(drillRes.ok, true);
    assert.equal(drillRes.ledgerBalanced, true);
    assert.equal(drillRes.branchDeleted, true);
    assert.equal(drillRes.rtoSeconds, 42);
    assert.equal(drillRes.withinRto24h, true);
    assert.deepEqual(neonDeletedBranches, ['br-drill-99']);

    // Dam bao branch tam van bi xoa ke ca khi kiem so cai that bai.
    await assert.rejects(
      () =>
        cliMod.runRestoreDrill({
          config,
          streamDecryptAndRestore: async () => {},
          verifyLedgerIntegrity: async () => false,
          fetchImpl: customFetch,
          log: (o: unknown) => logs.push(JSON.stringify(o)),
        }),
      /LEDGER_INTEGRITY_FAILED/,
    );
    assert.equal(neonDeletedBranches.length, 2);

    const joinedLogs = logs.join('\n');
    for (const secret of secretsToRedact) {
      assert.equal(joinedLogs.includes(secret), false, `Secret leaked into logs: ${secret}`);
    }
  } finally {
    await new Promise<void>(resolveClosed => server.close(() => resolveClosed()));
  }
});
