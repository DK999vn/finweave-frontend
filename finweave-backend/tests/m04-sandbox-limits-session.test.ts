import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { Pool } from 'pg';
import { startCluster } from '../scripts/runtime-cluster.ts';
import { buildApp } from '../src/runtime/app.ts';
import type { Config } from '../src/runtime/config.ts';
import { contract, revision, validator } from '../src/runtime/contracts.ts';
import { token } from '../src/runtime/crypto.ts';
import { ApiError } from '../src/runtime/errors.ts';
import { Identity } from '../src/runtime/identity.ts';
import {
  DEFAULT_SANDBOX_CONSENTS,
  normalizeSandboxConsents,
  SANDBOX_ABSOLUTE_TTL_MS,
  SANDBOX_GLOBAL_RATE_LIMIT,
  SANDBOX_GLOBAL_RATE_WINDOW_S,
  SANDBOX_IDLE_TTL_MS,
  SANDBOX_IP_RATE_LIMIT,
  SANDBOX_IP_RATE_WINDOW_S,
} from '../src/runtime/sandbox.ts';

const canRunCluster = process.platform === 'win32' || process.env.FINWEAVE_PG_INTEGRATION === '1';
const pathFor = (op: string) => Object.entries(contract.paths).find(([, v]: any) => v.post?.operationId === op)![0];

test('FR-DEMO-03 & FR-DEMO-04 unit: constants and normalizeSandboxConsents enforce SRS bounds', () => {
  assert.equal(SANDBOX_IP_RATE_LIMIT, 30);
  assert.equal(SANDBOX_IP_RATE_WINDOW_S, 300);
  assert.equal(SANDBOX_GLOBAL_RATE_LIMIT, 300);
  assert.equal(SANDBOX_GLOBAL_RATE_WINDOW_S, 3600);
  assert.equal(SANDBOX_IDLE_TTL_MS, 4 * 3600_000);
  assert.equal(SANDBOX_ABSOLUTE_TTL_MS, 24 * 3600_000);

  assert.deepEqual(normalizeSandboxConsents(undefined), [...DEFAULT_SANDBOX_CONSENTS]);
  assert.equal(normalizeSandboxConsents(undefined).includes('voice_recording'), false);
  assert.deepEqual(
    normalizeSandboxConsents(['transaction_analysis', 'voice_recording', 'unknown_purpose', 'voice_recording']),
    ['transaction_analysis', 'voice_recording'],
  );
  assert.deepEqual(normalizeSandboxConsents([]), []);
});

test('FR-DEMO-04 unit (fake clock): sandbox session expires at 4h idle and 24h absolute without OTP', async () => {
  const cfg: Config = {
    profile: 'user',
    mode: 'synthetic-local',
    databaseUrl: 'postgresql://127.0.0.1:5432/finweave',
    origin: 'http://127.0.0.1:4310',
    pepper: randomBytes(32),
    replayKey: randomBytes(32),
    recoveryEpoch: 0,
    local: true,
  };
  const identity = new Identity(cfg, 'dummy-hash');
  let fakeNow = Date.UTC(2026, 10, 30, 8, 0, 0);
  const T0 = fakeNow;
  let storedSession: any = null;
  const userRow = { id: 'sbx-clock', email: 'clock@sandbox.finweave.demo', name: 'Khách', state: 'active', epoch: 0 };

  const fakeTx: any = {
    async now() {
      return fakeNow;
    },
    async context() {},
    async one(sql: string) {
      if (sql.includes('fw_control.read_state')) return { locked: false, epoch: 0 };
      if (sql.includes('FROM fw_auth.sessions WHERE secret_digest') || sql.includes('FROM fw_auth.sessions WHERE id')) {
        return storedSession;
      }
      if (sql.includes('FROM fw_auth.identities')) return userRow;
      return null;
    },
    async query(sql: string, params: any[] = []) {
      if (sql.includes('INSERT INTO fw_auth.sessions')) {
        storedSession = {
          id: params[0],
          subject_id: params[1],
          kind: params[2],
          secret_digest: params[3],
          csrf_digest: params[4],
          public_key: params[5],
          installation_id: params[6],
          epoch: params[7],
          recovery_epoch: params[8],
          expires_at: params[9],
          absolute_at: params[10],
          idle_at: params[9],
          is_sandbox: params[11],
          revoked: false,
        };
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('SELECT id FROM fw_finance.workspaces')) {
        return { rows: [{ id: 'ws-sbx-clock' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const delivery = await identity.issue(fakeTx, userRow, 0, null, {
    idleMs: SANDBOX_IDLE_TTL_MS,
    absoluteMs: SANDBOX_ABSOLUTE_TTL_MS,
    isSandbox: true,
  });
  assert.equal(storedSession.is_sandbox, true);
  assert.equal(new Date(storedSession.idle_at).getTime() - T0, 4 * 3600_000);
  assert.equal(new Date(storedSession.absolute_at).getTime() - T0, 24 * 3600_000);

  const sessionCookie = delivery.cookies![0]!.split(';')[0]!;
  const reqEnv = { contractVersion: '2.0.0', requestId: 'r1', workspaceId: null, operationId: 'getSession', input: {}, mutation: null } as any;
  const httpReq = { headers: { cookie: sessionCookie } } as any;

  // Still valid 1s before 4h idle deadline
  fakeNow = T0 + SANDBOX_IDLE_TTL_MS - 1000;
  const okActor = await identity.actor(fakeTx, reqEnv, httpReq);
  assert.equal(okActor.session.id, storedSession.id);

  // Expired once 4h idle passes without activity
  fakeNow = T0 + SANDBOX_IDLE_TTL_MS + 1;
  await assert.rejects(
    () => identity.actor(fakeTx, reqEnv, httpReq),
    (err: any) => err instanceof ApiError && err.code === 'UNAUTHENTICATED' && err.status === 401,
  );

  // Even with idle refreshed repeatedly near 24h, absolute 24h cap still expires the session
  storedSession.idle_at = new Date(T0 + 27 * 3600_000);
  storedSession.expires_at = new Date(T0 + 27 * 3600_000);
  fakeNow = T0 + SANDBOX_ABSOLUTE_TTL_MS - 1000;
  await identity.actor(fakeTx, reqEnv, httpReq);

  fakeNow = T0 + SANDBOX_ABSOLUTE_TTL_MS + 1;
  await assert.rejects(
    () => identity.actor(fakeTx, reqEnv, httpReq),
    (err: any) => err instanceof ApiError && err.code === 'UNAUTHENTICATED' && err.status === 401,
  );
});

test('FR-DEMO-03 & FR-DEMO-04 real PostgreSQL: IP rate limit (30/5m), global limit, no-OTP session TTLs, co_pilot, nd-356 consents, and 4h mutation idle refresh', { skip: !canRunCluster }, async () => {
  const cluster = await startCluster('m04-t02-limits-' + Date.now());
  const config = cluster.configs.user;
  const pool = new Pool({ connectionString: config.databaseUrl, max: 4 });
  for (const p of [pool, cluster.admin]) p.on('error', () => {});

  const mails: any[] = [];
  const app = await buildApp(config, pool, { async send(m) { mails.push(m); } });
  let globalBlockedApp: Awaited<ReturnType<typeof buildApp>> | null = null;

  try {
    // 1. 30 requests from the same IP in 5 minutes all succeed; 31st returns 429 with Retry-After and creates NO workspace
    let lastCookie = '';
    let lastCsrf = '';
    let lastWsId = '';
    for (let i = 0; i < 30; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/v2/demo/sandbox',
        headers: { origin: config.origin, 'content-type': 'application/json' },
        payload: i === 0 ? { consents: ['transaction_analysis', 'ocr_receipts'] } : {},
      });
      assert.equal(res.statusCode, 200, `Request #${i + 1} failed: ${res.body}`);
      if (i === 0) {
        const body0: any = res.json();
        lastWsId = body0.workspaceId;
        const setCookies = (res.headers['set-cookie'] as string[]) ?? [];
        const pairs = setCookies.map((c) => c.split(';')[0]!);
        lastCookie = pairs.join('; ');
        const csrfPair = pairs.find((p) => /csrf=/.test(p.split('=')[0] + '='))!;
        lastCsrf = csrfPair.slice(csrfPair.indexOf('=') + 1);

        // No OTP mail emitted
        assert.equal(mails.length, 0);
        assert.equal(body0.aiPermissionTier, 'co_pilot');
        assert.deepEqual(body0.consents, ['transaction_analysis', 'ocr_receipts']);
      }
    }

    const before31Count = Number((await cluster.admin.query(`SELECT count(*) AS n FROM fw_finance.workspaces WHERE is_sandbox = true`)).rows[0].n);
    assert.equal(before31Count, 30);

    const req31 = await app.inject({
      method: 'POST',
      url: '/v2/demo/sandbox',
      headers: { origin: config.origin, 'content-type': 'application/json' },
      payload: {},
    });
    assert.equal(req31.statusCode, 429);
    const body31: any = req31.json();
    assert.equal(body31.code, 'RATE_LIMITED');
    assert.ok(req31.headers['retry-after']);

    const after31Count = Number((await cluster.admin.query(`SELECT count(*) AS n FROM fw_finance.workspaces WHERE is_sandbox = true`)).rows[0].n);
    assert.equal(after31Count, 30);

    // 2. Verify persisted session 4h/24h bounds, AI co_pilot tier, nd-356-2025-v1 consents (no voice by default), and 4h idle refresh on mutation
    const sessRow = (
      await cluster.admin.query(
        `SELECT s.id, s.is_sandbox, EXTRACT(EPOCH FROM (s.idle_at - clock_timestamp())) AS idle_s, EXTRACT(EPOCH FROM (s.absolute_at - clock_timestamp())) AS abs_s
         FROM fw_auth.sessions s
         JOIN fw_finance.workspaces w ON w.subject_id = s.subject_id
         WHERE w.id = $1`,
        [lastWsId],
      )
    ).rows[0];
    assert.equal(sessRow.is_sandbox, true);
    assert.ok(Math.abs(Number(sessRow.idle_s) - 4 * 3600) < 60);
    assert.ok(Math.abs(Number(sessRow.abs_s) - 24 * 3600) < 60);

    const govRows = await cluster.admin.query(
      `SELECT consent_version, purposes FROM fw_ai.user_data_consents WHERE workspace_id = $1`,
      [lastWsId],
    );
    assert.equal(govRows.rowCount, 1);
    assert.equal(govRows.rows[0].consent_version, 'nd-356-2025-v1');
    assert.deepEqual(govRows.rows[0].purposes, ['transaction_analysis', 'ocr_receipts']);

    const tierRow = await cluster.admin.query(
      `SELECT ai_permission_tier FROM fw_commerce.user_finance_profile WHERE workspace_id = $1`,
      [lastWsId],
    );
    assert.equal(tierRow.rows[0].ai_permission_tier, 'co_pilot');

    // Run a web mutation (createAccount via previewMutation) and verify idle window remains ~4h (never shrinks to 30m!)
    const wsGetRes = await app.inject({
      method: 'POST',
      url: pathFor('getWorkspace'),
      headers: {
        'x-fw-contract-revision': revision,
        'content-type': 'application/json',
        origin: config.origin,
        'x-fw-client': 'web',
        cookie: lastCookie,
        'x-fw-csrf': lastCsrf,
      },
      payload: {
        contractVersion: '2.0.0',
        requestId: token(),
        workspaceId: lastWsId,
        operationId: 'getWorkspace',
        input: {},
        mutation: null,
      },
    });
    assert.equal(wsGetRes.statusCode, 200, wsGetRes.body);
    const wsVersion = Number((wsGetRes.json() as any).data.version);

    const accInput = { name: 'Tiết kiệm thêm', kind: 'bank', opening: { value: '1000000', currency: 'VND' }, openingDate: '2026-10-01' };
    const prevRes = await app.inject({
      method: 'POST',
      url: pathFor('previewMutation'),
      headers: {
        'x-fw-contract-revision': revision,
        'content-type': 'application/json',
        origin: config.origin,
        'x-fw-client': 'web',
        cookie: lastCookie,
        'x-fw-csrf': lastCsrf,
      },
      payload: {
        contractVersion: '2.0.0',
        requestId: token(),
        workspaceId: lastWsId,
        operationId: 'previewMutation',
        input: { operationId: 'createAccount', input: accInput, expectedWorkspaceVersion: wsVersion, expectedObjectVersions: {} },
        mutation: { idempotencyKey: token(), expectedWorkspaceVersion: wsVersion, expectedObjectVersions: {}, previewToken: null },
      },
    });
    assert.equal(prevRes.statusCode, 200, prevRes.body);
    const prevBody: any = prevRes.json();
    assert.ok(validator('previewMutationReply')(prevBody));

    const mutRes = await app.inject({
      method: 'POST',
      url: pathFor('createAccount'),
      headers: {
        'x-fw-contract-revision': revision,
        'content-type': 'application/json',
        origin: config.origin,
        'x-fw-client': 'web',
        cookie: lastCookie,
        'x-fw-csrf': lastCsrf,
      },
      payload: {
        contractVersion: '2.0.0',
        requestId: token(),
        workspaceId: lastWsId,
        operationId: 'createAccount',
        input: accInput,
        mutation: { idempotencyKey: token(), expectedWorkspaceVersion: wsVersion, expectedObjectVersions: {}, previewToken: (prevBody as any).data.previewToken },
      },
    });
    assert.equal(mutRes.statusCode, 200, mutRes.body);

    const idleAfterMut = Number(
      (await cluster.admin.query(`SELECT EXTRACT(EPOCH FROM (idle_at - clock_timestamp())) AS rem FROM fw_auth.sessions WHERE id = $1`, [sessRow.id])).rows[0].rem,
    );
    assert.ok(idleAfterMut > 3.5 * 3600, `Expected sandbox mutation to retain ~4h idle window, got ${idleAfterMut}s`);

    // 3. Global rate limit test using a different IP bucket (remoteAddress via sandboxLimits override on shared rates table)
    globalBlockedApp = await buildApp(
      config,
      pool,
      { async send() {} },
      () => {},
      { sandboxLimits: { ipLimit: 100, globalLimit: 30 } },
    );
    const globalRes = await globalBlockedApp.inject({
      method: 'POST',
      url: '/v2/demo/sandbox',
      remoteAddress: '10.20.30.40',
      headers: { origin: config.origin, 'content-type': 'application/json' },
      payload: {},
    });
    assert.equal(globalRes.statusCode, 429);
    assert.equal((globalRes.json() as any).code, 'RATE_LIMITED');
    const afterGlobalCount = Number((await cluster.admin.query(`SELECT count(*) AS n FROM fw_finance.workspaces WHERE is_sandbox = true`)).rows[0].n);
    assert.equal(afterGlobalCount, 30);
  } finally {
    await globalBlockedApp?.close();
    await app.close();
    await pool.end();
    await cluster.stop();
  }
});
