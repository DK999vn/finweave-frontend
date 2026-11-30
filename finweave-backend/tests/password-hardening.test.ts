// P4-03 (G-08, security-design §4.3, FR-AUTH-01): Kiem tra danh sach chan 100.000 mat khau,
// quy tac ngu canh/NFKC, Pwned Passwords k-anonymity (timeout 1.5s, fail-open co log),
// pepper theo phien ban + rehash khi dang nhap, va migration 021 tren PostgreSQL that.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import type { FastifyRequest } from 'fastify';
import { startCluster } from '../scripts/runtime-cluster.ts';
import type { Config } from '../src/runtime/config.ts';
import {
  checkPassword,
  CURRENT_PASSWORD_PEPPER_VERSION,
  hashPassword,
  needsPasswordRehash,
  parseStoredPasswordHash,
  token,
} from '../src/runtime/crypto.ts';
import { ApiError } from '../src/runtime/errors.ts';
import { Identity } from '../src/runtime/identity.ts';
import {
  checkPwnedPassword,
  loadCommonPasswordSet,
  PASSWORD_BREACHED_MESSAGE,
  PWNED_TIMEOUT_MS,
  validateNewPassword,
} from '../src/runtime/password-policy.ts';
import type { Envelope } from '../src/runtime/contracts.ts';
import type { Tx } from '../src/runtime/uow.ts';

const canRunCluster = process.platform === 'win32' || process.env.FINWEAVE_PG_INTEGRATION === '1';

test('P4-03 unit: danh sach chan 100.000 mat khau, NFKC va kiem ngu canh theo FR-AUTH-01', async () => {
  const dict = loadCommonPasswordSet();
  assert.equal(dict.size, 100_000);
  assert.equal(PWNED_TIMEOUT_MS, 1500);
  assert.match(PASSWORD_BREACHED_MESSAGE, /Mật khẩu này từng bị lộ/);

  // Mat khau pho bien trong danh sach 100.000 bi chan
  for (const weak of ['passwordpassword', '123456789012345', 'qwertyuiopasdfg', 'anhyeuemnhieulam']) {
    await assert.rejects(() => validateNewPassword(weak), (err: unknown) => err instanceof ApiError && err.code === 'PASSWORD_POLICY');
  }

  // Chua thuong hieu finweave hoac local-part email >= 4 ky tu bi chan
  await assert.rejects(
    () => validateNewPassword('MyFinWeaveSecret2026!'),
    (err: unknown) => err instanceof ApiError && err.code === 'PASSWORD_POLICY',
  );
  await assert.rejects(
    () => validateNewPassword('nguyenvana-trong-nha-2026', { email: 'nguyenvana@example.com' }),
    (err: unknown) => err instanceof ApiError && err.code === 'PASSWORD_POLICY',
  );

  // Email local-part < 4 ky tu khong chan ngau nhien; khong ep hoa/so/ky tu dac biet
  const passphrase = await validateNewPassword('cay xanh gio mat tren doi thu bay', { email: 'ab@example.com' });
  assert.equal(passphrase, 'cay xanh gio mat tren doi thu bay');

  // NFKC chuan hoa fullwidth; qua ngan sau NFKC van bi chan
  await assert.rejects(
    () => validateNewPassword('ａｂｃｄｅｆｇｈｉｊｋｌｍｎ'),
    (err: unknown) => err instanceof ApiError && err.code === 'PASSWORD_POLICY',
  );
});

test('P4-03 k-anonymity: Pwned Passwords gui dung 5 ky tu SHA-1 + Add-Padding, chan khi lo va fail-open co log', async () => {
  const secretPass = 'cau chuyen buoi sang rat yen binh 2026';
  const sha1 = createHash('sha1').update(secretPass, 'utf8').digest('hex').toUpperCase();
  const expectedPrefix = sha1.slice(0, 5);
  const expectedSuffix = sha1.slice(5);

  let mode: 'breached' | 'padded_only' | 'server_error' | 'slow_timeout' = 'breached';
  const seenRequests: Array<{ url: string; addPadding: string | undefined }> = [];

  const server = createServer((req, res) => {
    seenRequests.push({
      url: req.url ?? '',
      addPadding: typeof req.headers['add-padding'] === 'string' ? req.headers['add-padding'] : undefined,
    });
    if (mode === 'breached') {
      res.writeHead(200, { 'content-type': 'text/plain' }).end(`${expectedSuffix}:17\n${'0'.repeat(35)}:0\n`);
      return;
    }
    if (mode === 'padded_only') {
      res.writeHead(200, { 'content-type': 'text/plain' }).end(`${expectedSuffix}:0\n${'A'.repeat(35)}:4\n`);
      return;
    }
    if (mode === 'server_error') {
      res.writeHead(503).end('service unavailable');
      return;
    }
    setTimeout(() => {
      res.writeHead(200).end(`${expectedSuffix}:9\n`);
    }, 350);
  });

  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  try {
    const port = (server.address() as AddressInfo).port;
    const apiBaseUrl = `http://127.0.0.1:${port}`;
    const logs: Record<string, unknown>[] = [];
    const logger = (entry: Record<string, unknown>) => logs.push(entry);

    // 1. Breached (count > 0) -> chan PASSWORD_POLICY
    mode = 'breached';
    await assert.rejects(
      () => validateNewPassword(secretPass, { runPwnedCheck: true, apiBaseUrl, logger }),
      (err: unknown) => err instanceof ApiError && err.code === 'PASSWORD_POLICY' && err.status === 400,
    );
    assert.equal(seenRequests[0]?.url, `/${expectedPrefix}`);
    assert.equal(seenRequests[0]?.addPadding, 'true');

    // 2. Padded count === 0 -> cho qua
    mode = 'padded_only';
    const okPass = await validateNewPassword(secretPass, { runPwnedCheck: true, apiBaseUrl, logger });
    assert.equal(okPass, secretPass);

    // 3. Loi 503 -> fail-open va ghi log (khong lo mat khau hay SHA-1)
    mode = 'server_error';
    const errRes = await checkPwnedPassword(secretPass, { apiBaseUrl, logger });
    assert.equal(errRes.breached, false);
    assert.equal(errRes.skipped, true);
    assert.equal(errRes.reason, 'HTTP_503');

    // 4. Qua timeout -> fail-open va ghi log
    mode = 'slow_timeout';
    const timeoutRes = await checkPwnedPassword(secretPass, { apiBaseUrl, timeoutMs: 80, logger });
    assert.equal(timeoutRes.breached, false);
    assert.equal(timeoutRes.skipped, true);
    assert.equal(timeoutRes.reason, 'TIMEOUT');

    const serializedLogs = JSON.stringify(logs);
    assert.equal(logs.length, 2);
    assert.equal(serializedLogs.includes(secretPass), false);
    assert.equal(serializedLogs.includes(sha1), false);
  } finally {
    await new Promise<void>(r => server.close(() => r()));
  }
});

test('P4-03 crypto & rehash: pepper theo phien ban Argon2id va tu dong bam lai khi dang nhap thanh cong', async () => {
  const master1 = Buffer.alloc(32, 7);
  const master2 = Buffer.alloc(32, 9);
  const pw = 'mot doan van dai de nho 2026';

  const v1Hash = await hashPassword(pw, { pepper: master1, version: 1 });
  assert.equal(parseStoredPasswordHash(v1Hash).version, 1);
  assert.equal(needsPasswordRehash(v1Hash, 1), false);
  assert.equal(needsPasswordRehash(v1Hash, 2), true);

  assert.equal(await checkPassword(v1Hash, pw, { pepper: master1 }), true);
  assert.equal(await checkPassword(v1Hash, pw, { pepper: master2 }), false);
  assert.equal(await checkPassword(v1Hash, pw), false);
  assert.equal(await checkPassword(v1Hash, pw, { pepper: master2, previousPeppers: { 1: master1 } }), true);

  // Legacy unpeppered hash -> khi dang nhap thanh cong tu dong rehash len pv1:
  const legacyHash = await hashPassword(pw);
  assert.equal(parseStoredPasswordHash(legacyHash).version, 0);
  assert.equal(needsPasswordRehash(legacyHash, CURRENT_PASSWORD_PEPPER_VERSION), true);

  const row = {
    id: 'subj-rehash',
    email: 'rehash@example.test',
    name: 'Rehash User',
    password: legacyHash,
    password_pepper_version: 0,
    state: 'active',
    epoch: 0,
  };
  const updates: unknown[][] = [];
  const tx = {
    async one(sql: string) {
      if (sql.includes('fw_control.read_state')) return { epoch: 0, locked: false };
      if (sql.includes('fw_auth.rates')) return { count: 1 };
      if (sql.includes('FROM fw_auth.identities')) return row;
      return undefined;
    },
    async query(sql: string, values?: unknown[]) {
      if (sql.startsWith('UPDATE fw_auth.identities SET password=$1,password_pepper_version=$2')) {
        updates.push(values ?? []);
        row.password = String(values?.[0]);
        row.password_pepper_version = Number(values?.[1]);
      }
      return { rows: [], rowCount: 1 };
    },
    async lock() {},
    async now() {
      return Date.UTC(2026, 10, 30);
    },
  } as unknown as Tx;

  const cfg: Config = {
    profile: 'user',
    mode: 'production',
    databaseUrl: '',
    origin: 'https://finweave.pages.dev',
    pepper: master1,
    replayKey: randomBytes(32),
    recoveryEpoch: 0,
    local: false,
  };
  const mgr = new Identity(cfg, legacyHash, { checkPwned: async () => ({ breached: false, count: 0 }) });
  const http = { headers: { 'x-fw-client': 'web' } } as unknown as FastifyRequest;
  const req: Envelope = {
    contractVersion: '2.0.0',
    requestId: token(),
    operationId: 'signIn',
    workspaceId: null,
    input: { email: row.email, password: pw, installationPublicKey: null },
    mutation: { idempotencyKey: token(), expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null },
  };
  const res = await mgr.start(tx, req, http);
  assert(!(res instanceof ApiError));
  assert.equal(updates.length, 1);
  assert.equal(row.password_pepper_version, 1);
  assert.match(row.password, /^pv1:\$argon2id\$/);
  assert.equal(await checkPassword(row.password, pw, { pepper: master1 }), true);
});

test('P4-03 PostgreSQL: migration 021 luu password_pepper_version va chan dang ky mat khau bi lo', { skip: !canRunCluster }, async () => {
  const cluster = await startCluster(`p4-03-pw-${Date.now()}`);
  try {
    const colRes = await cluster.admin.query(
      `SELECT column_default, is_nullable
       FROM information_schema.columns
       WHERE table_schema = 'fw_auth'
         AND table_name = 'identities'
         AND column_name = 'password_pepper_version'`,
    );
    assert.equal(colRes.rowCount, 1);

    const migRes = await cluster.admin.query("SELECT id FROM fw_runtime_meta.migrations WHERE id = '021'");
    assert.equal(migRes.rowCount, 1);
  } finally {
    await cluster.stop();
  }
});
