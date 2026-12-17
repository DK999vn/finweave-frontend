import assert from 'node:assert/strict';
import test from 'node:test';
import { Pool } from 'pg';
import type { LightMyRequestResponse } from 'fastify';
import { startCluster } from '../scripts/runtime-cluster.ts';
import { buildApp } from '../src/runtime/app.ts';
import type { Config } from '../src/runtime/config.ts';
import { contract, revision, validator } from '../src/runtime/contracts.ts';
import { token } from '../src/runtime/crypto.ts';
import { isSandboxEnabled, normalizeSandboxScenario } from '../src/runtime/sandbox.ts';

const canRunCluster = process.platform === 'win32' || process.env.FINWEAVE_PG_INTEGRATION === '1';
const pathFor = (op: string) => Object.entries(contract.paths).find(([, v]: any) => v.post?.operationId === op)![0];

const envelope = (
  op: string,
  input: unknown = {},
  workspaceId: string | null = null,
  expectedWorkspaceVersion: number | null = null,
  expectedObjectVersions: Record<string, number> = {},
  previewToken: string | null = null,
): any => ({
  contractVersion: '2.0.0',
  requestId: token(),
  workspaceId,
  operationId: op,
  input,
  mutation:
    contract.components.schemas[op + 'Request'].properties.mutation.type === 'null'
      ? null
      : { idempotencyKey: token(), expectedWorkspaceVersion, expectedObjectVersions, previewToken },
});

type Jar = { cookie: string; csrf: string };

function jarFrom(res: LightMyRequestResponse): Jar {
  const raw = res.headers['set-cookie'];
  const setCookies = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const pairs = setCookies.map((c) => c.split(';')[0]!);
  const csrfPair = pairs.find((p) => /csrf=/.test(p.split('=')[0] + '='));
  assert.ok(csrfPair && pairs.length >= 2, 'Phải trả về cookie phiên và CSRF');
  return { cookie: pairs.join('; '), csrf: csrfPair.slice(csrfPair.indexOf('=') + 1) };
}

function makeClient(app: Awaited<ReturnType<typeof buildApp>>, config: Config) {
  return async (
    op: string,
    input: unknown,
    session: Jar,
    workspaceId: string | null = null,
    expectedWorkspaceVersion: number | null = null,
    expectedObjectVersions: Record<string, number> = {},
    previewToken: string | null = null,
  ): Promise<{ res: LightMyRequestResponse; body: any }> => {
    const res = await app.inject({
      method: 'POST',
      url: pathFor(op),
      payload: envelope(op, input, workspaceId, expectedWorkspaceVersion, expectedObjectVersions, previewToken),
      headers: {
        'x-fw-contract-revision': revision,
        'content-type': 'application/json',
        origin: config.origin,
        'x-fw-client': 'web',
        cookie: session.cookie,
        'x-fw-csrf': session.csrf,
      },
    });
    const body: any = res.json();
    assert.ok(validator(res.statusCode === 200 ? op + 'Reply' : 'Error')(body), `${op}: ${JSON.stringify(body)}`);
    return { res, body };
  };
}

test('FR-DEMO-01 unit: isSandboxEnabled and normalizeSandboxScenario match environment and SRS rules', () => {
  assert.equal(isSandboxEnabled({ mode: 'production', local: false }, {}), false);
  assert.equal(isSandboxEnabled({ mode: 'production', local: false }, { FW_ENABLE_DEMO_SANDBOX: '1' }), true);
  assert.equal(isSandboxEnabled({ mode: 'production', local: false }, { FW_ENABLE_DEMO_SANDBOX: 'true' }), true);
  assert.equal(isSandboxEnabled({ mode: 'synthetic-local', local: true }, {}), true);
  assert.equal(isSandboxEnabled({ mode: undefined, local: true }, {}), true);

  assert.equal(normalizeSandboxScenario('F-MOMO-DEMO'), 'F-MOMO-DEMO');
  assert.equal(normalizeSandboxScenario('F-BASE'), 'F-BASE');
  assert.equal(normalizeSandboxScenario('F-EMPTY'), 'F-EMPTY');
  assert.equal(normalizeSandboxScenario('UNKNOWN'), 'F-MOMO-DEMO');
  assert.equal(normalizeSandboxScenario(undefined), 'F-MOMO-DEMO');
});

test('FR-DEMO-01 & FR-DEMO-02 real PostgreSQL: POST /v2/demo/sandbox creates isolated is_sandbox workspaces and blocks cross-session reads', { skip: !canRunCluster }, async () => {
  const cluster = await startCluster('m04-t01-ws-' + Date.now());
  const config = cluster.configs.user;
  const pool = new Pool({ connectionString: config.databaseUrl, max: 4 });
  for (const p of [pool, cluster.admin]) p.on('error', () => {});

  const app = await buildApp(config, pool, { async send() {} });
  const call = makeClient(app, config);

  try {
    // Migration 022 adds is_sandbox columns to workspaces & sessions
    const migRow = await cluster.admin.query(`SELECT id FROM fw_runtime_meta.migrations WHERE id = '022'`);
    assert.equal(migRow.rowCount, 1);

    const colCheck = await cluster.admin.query(
      `SELECT table_schema, table_name, column_name
       FROM information_schema.columns
       WHERE column_name = 'is_sandbox'
         AND ((table_schema = 'fw_finance' AND table_name = 'workspaces')
           OR (table_schema = 'fw_auth' AND table_name = 'sessions'))`,
    );
    assert.equal(colCheck.rowCount, 2);

    // Two sandbox launches create two completely independent workspaces & sessions
    // S4 (N1): Dùng thử mặc định chưa đồng ý; phiên A tự tích "Phân tích bằng AI" để hỏi sổ ở dưới.
    const resA = await app.inject({
      method: 'POST',
      url: '/v2/demo/sandbox',
      headers: { origin: config.origin, 'content-type': 'application/json' },
      payload: { consents: ['transaction_analysis'] },
    });
    assert.equal(resA.statusCode, 200, resA.body);
    const bodyA: any = resA.json();
    const jarA = jarFrom(resA);

    const resB = await app.inject({
      method: 'POST',
      url: '/v2/demo/sandbox',
      headers: { origin: config.origin, 'content-type': 'application/json' },
      payload: {},
    });
    assert.equal(resB.statusCode, 200, resB.body);
    const bodyB: any = resB.json();
    const jarB = jarFrom(resB);

    assert.equal(bodyA.isSandbox, true);
    assert.equal(bodyA.seeded, true);
    assert.equal(bodyA.scenario, 'F-MOMO-DEMO');
    assert.equal(bodyB.isSandbox, true);
    assert.notEqual(bodyA.workspaceId, bodyB.workspaceId);
    assert.notEqual(bodyA.session.sessionId, bodyB.session.sessionId);

    const dbFlags = await cluster.admin.query(
      `SELECT w.id AS ws_id, w.is_sandbox AS ws_sandbox, s.id AS sess_id, s.is_sandbox AS sess_sandbox
       FROM fw_finance.workspaces w
       JOIN fw_auth.sessions s ON s.subject_id = w.subject_id
       WHERE w.id IN ($1, $2)`,
      [bodyA.workspaceId, bodyB.workspaceId],
    );
    assert.equal(dbFlags.rowCount, 2);
    for (const row of dbFlags.rows) {
      assert.equal(row.ws_sandbox, true);
      assert.equal(row.sess_sandbox, true);
    }

    // Session A can read its own workspace, accounts & record a transaction
    const wsARead = await call('getWorkspace', {}, jarA, bodyA.workspaceId);
    assert.equal(wsARead.res.statusCode, 200);
    const accsA = await call('listAccounts', { page: { pageSize: 20, cursor: null }, includeArchived: false }, jarA, bodyA.workspaceId);
    assert.equal(accsA.res.statusCode, 200, JSON.stringify(accsA.body));
    assert.ok(accsA.body.data.items.length >= 2);
    const accIdA = accsA.body.data.items[0].id as string;
    const accVerA = accsA.body.data.items[0].version as number;

    const today = new Date().toISOString().slice(0, 10);
    const evInput = {
      kind: 'expense',
      posting: 'posted',
      accountId: accIdA,
      amount: { value: '45000', currency: 'VND' },
      date: today,
      category: 'Ăn uống',
      description: 'M04-ISOLATED-PHO-45K',
      reference: null,
    };
    const previewA = await call(
      'previewMutation',
      {
        operationId: 'createEvent',
        input: evInput,
        expectedWorkspaceVersion: wsARead.body.data.version,
        expectedObjectVersions: { [accIdA]: accVerA },
      },
      jarA,
      bodyA.workspaceId,
      wsARead.body.data.version,
    );
    assert.equal(previewA.res.statusCode, 200, JSON.stringify(previewA.body));
    const createdTxA = await call(
      'createEvent',
      evInput,
      jarA,
      bodyA.workspaceId,
      wsARead.body.data.version,
      { [accIdA]: accVerA },
      previewA.body.data.previewToken,
    );
    assert.equal(createdTxA.res.statusCode, 200, JSON.stringify(createdTxA.body));

    // Session B cannot read Session A's workspace or accounts, and Session B's workspace does not see A's transaction
    const aiLargestRes = await app.inject({
      method: 'POST',
      url: '/v2/ai/agent',
      headers: {
        cookie: jarA.cookie,
        origin: config.origin,
        'x-fw-csrf': jarA.csrf,
        'content-type': 'application/json',
      },
      payload: {
        workspaceId: bodyA.workspaceId,
        question: 'Khoản chi lớn nhất tháng trước là gì?',
      },
    });
    assert.equal(aiLargestRes.statusCode, 200, aiLargestRes.body);
    const aiLargestBody: any = aiLargestRes.json();
    assert.equal(aiLargestBody.mode, 'text_to_sql');
    assert.match(aiLargestBody.conclusion, /6\.500\.000/);
    assert.ok(!aiLargestBody.conclusion.includes('92.000'), `Expected 6.5M rent instead of 92k Grab: ${aiLargestBody.conclusion}`);

    const crossWs = await call('getWorkspace', {}, jarB, bodyA.workspaceId);
    assert.equal(crossWs.res.statusCode, 404);
    const crossAccs = await call('listAccounts', { page: { pageSize: 20, cursor: null }, includeArchived: false }, jarB, bodyA.workspaceId);
    assert.equal(crossAccs.res.statusCode, 404);

    const listB = await call('listWorkspaces', { page: { pageSize: 20, cursor: null } }, jarB);
    assert.equal(listB.res.statusCode, 200);
    assert.deepEqual(
      listB.body.data.items.map((x: any) => x.id),
      [bodyB.workspaceId],
    );
    const wsBRead = await call('getWorkspace', {}, jarB, bodyB.workspaceId);
    assert.equal(wsBRead.res.statusCode, 200);
    const endExcl = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const txListB = await call(
      'listTransactions',
      {
        context: {
          snapshotVersion: wsBRead.body.data.version,
          period: { start: '2020-01-01', endExclusive: endExcl, timezone: 'Asia/Ho_Chi_Minh' },
          accountIds: [],
        },
        page: { pageSize: 50, cursor: null },
        kind: 'all',
        posting: 'all',
        reconciliation: 'all',
        category: null,
        accountId: null,
        planItemId: null,
        search: 'M04-ISOLATED-PHO-45K',
        sort: 'date_asc_id',
      },
      jarB,
      bodyB.workspaceId,
    );
    assert.equal(txListB.res.statusCode, 200, JSON.stringify(txListB.body));
    assert.equal(txListB.body.data.items.length, 0);

    // Production app without FW_ENABLE_DEMO_SANDBOX rejects POST /v2/demo/sandbox
    const prevFlag = process.env.FW_ENABLE_DEMO_SANDBOX;
    delete process.env.FW_ENABLE_DEMO_SANDBOX;
    const prodApp = await buildApp(
      { ...config, mode: 'production', edgeSecrets: undefined },
      pool,
      { async send() {} },
    );
    try {
      const blocked = await prodApp.inject({
        method: 'POST',
        url: '/v2/demo/sandbox',
        headers: { origin: config.origin, 'content-type': 'application/json' },
        payload: {},
      });
      assert.equal(blocked.statusCode, 403);
    } finally {
      if (prevFlag !== undefined) process.env.FW_ENABLE_DEMO_SANDBOX = prevFlag;
      await prodApp.close();
    }
  } finally {
    await app.close();
    await pool.end();
    await cluster.stop();
  }
});
