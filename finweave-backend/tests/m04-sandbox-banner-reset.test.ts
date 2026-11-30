import assert from 'node:assert/strict';
import test from 'node:test';
import { Pool } from 'pg';
import type { LightMyRequestResponse } from 'fastify';
import { startCluster } from '../scripts/runtime-cluster.ts';
import { buildApp } from '../src/runtime/app.ts';
import type { Config } from '../src/runtime/config.ts';
import { contract, revision, validator } from '../src/runtime/contracts.ts';
import { token } from '../src/runtime/crypto.ts';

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
    session: Jar | null,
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
        ...(session ? { cookie: session.cookie, 'x-fw-csrf': session.csrf } : {}),
      },
    });
    const body: any = res.json();
    assert.ok(validator(res.statusCode === 200 ? op + 'Reply' : 'Error')(body), `${op}: ${JSON.stringify(body)}`);
    return { res, body };
  };
}

test('FR-DEMO-05 & FR-DEMO-06 real PostgreSQL: real registration transfers zero sandbox data, and POST /v2/demo/sandbox/reset restores initial sample balance and enforces CSRF/sandbox guard', { skip: !canRunCluster }, async () => {
  const cluster = await startCluster('m04-t03-banner-' + Date.now());
  const config = cluster.configs.user;
  const pool = new Pool({ connectionString: config.databaseUrl, max: 4 });
  for (const p of [pool, cluster.admin]) p.on('error', () => {});

  const mails: any[] = [];
  const app = await buildApp(config, pool, { async send(m) { mails.push(m); } });
  const call = makeClient(app, config);

  try {
    // 1. Launch sandbox session (F-MOMO-DEMO) and record initial cash balance
    const sbxRes = await app.inject({
      method: 'POST',
      url: '/v2/demo/sandbox',
      headers: { origin: config.origin, 'content-type': 'application/json' },
      payload: { scenario: 'F-MOMO-DEMO' },
    });
    assert.equal(sbxRes.statusCode, 200, sbxRes.body);
    const sbxBody: any = sbxRes.json();
    const sbxJar = jarFrom(sbxRes);
    const oldWsId = sbxBody.workspaceId as string;

    const endExcl = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const wsRead = await call('getWorkspace', {}, sbxJar, oldWsId);
    assert.equal(wsRead.res.statusCode, 200);
    const baseCtx = {
      snapshotVersion: wsRead.body.data.version,
      period: { start: '2020-01-01', endExclusive: endExcl, timezone: 'Asia/Ho_Chi_Minh' },
      accountIds: [],
    };
    const initOverview = await call('getOverview', { context: baseCtx }, sbxJar, oldWsId);
    assert.equal(initOverview.res.statusCode, 200, JSON.stringify(initOverview.body));
    const initialCash = BigInt(initOverview.body.data.cash.value.value);

    // 2. Mutate sandbox workspace with a 500,000 VND expense -> cash drops
    const accs = await call('listAccounts', { page: { pageSize: 20, cursor: null }, includeArchived: false }, sbxJar, oldWsId);
    assert.equal(accs.res.statusCode, 200);
    const accId = accs.body.data.items[0].id as string;
    const accVer = accs.body.data.items[0].version as number;
    const today = new Date().toISOString().slice(0, 10);

    const evInput = {
      kind: 'expense',
      posting: 'posted',
      accountId: accId,
      amount: { value: '500000', currency: 'VND' },
      date: today,
      category: 'Ăn uống',
      description: 'M04-T03-MUTATED-EXPENSE',
      reference: null,
    };
    const prev = await call(
      'previewMutation',
      { operationId: 'createEvent', input: evInput, expectedWorkspaceVersion: wsRead.body.data.version, expectedObjectVersions: { [accId]: accVer } },
      sbxJar,
      oldWsId,
      wsRead.body.data.version,
    );
    assert.equal(prev.res.statusCode, 200, JSON.stringify(prev.body));
    const evRes = await call(
      'createEvent',
      evInput,
      sbxJar,
      oldWsId,
      wsRead.body.data.version,
      { [accId]: accVer },
      prev.body.data.previewToken,
    );
    assert.equal(evRes.res.statusCode, 200, JSON.stringify(evRes.body));

    const wsAfterMut = await call('getWorkspace', {}, sbxJar, oldWsId);
    const mutOverview = await call(
      'getOverview',
      { context: { snapshotVersion: wsAfterMut.body.data.version, period: baseCtx.period, accountIds: [] } },
      sbxJar,
      oldWsId,
    );
    assert.equal(BigInt(mutOverview.body.data.cash.value.value), initialCash - 500_000n);

    // 3. FR-DEMO-06: Reset without CSRF header fails 403
    const noCsrfReset = await app.inject({
      method: 'POST',
      url: '/v2/demo/sandbox/reset',
      headers: { origin: config.origin, 'content-type': 'application/json', cookie: sbxJar.cookie },
      payload: { scenario: 'F-MOMO-DEMO' },
    });
    assert.equal(noCsrfReset.statusCode, 403);

    // 4. FR-DEMO-06: Reset back to F-MOMO-DEMO restores clean initial cash and blocks old workspace
    const resetRes = await app.inject({
      method: 'POST',
      url: '/v2/demo/sandbox/reset',
      headers: { origin: config.origin, 'content-type': 'application/json', cookie: sbxJar.cookie, 'x-fw-csrf': sbxJar.csrf },
      payload: { scenario: 'F-MOMO-DEMO' },
    });
    assert.equal(resetRes.statusCode, 200, resetRes.body);
    const resetBody: any = resetRes.json();
    assert.equal(resetBody.isSandbox, true);
    assert.equal(resetBody.seeded, true);
    assert.equal(resetBody.scenario, 'F-MOMO-DEMO');
    assert.notEqual(resetBody.workspaceId, oldWsId);

    const oldRow = await cluster.admin.query(`SELECT blocked FROM fw_finance.workspaces WHERE id = $1`, [oldWsId]);
    assert.equal(oldRow.rows[0].blocked, true);

    const newWsRead = await call('getWorkspace', {}, sbxJar, resetBody.workspaceId);
    assert.equal(newWsRead.res.statusCode, 200);
    const resetOverview = await call(
      'getOverview',
      { context: { snapshotVersion: newWsRead.body.data.version, period: baseCtx.period, accountIds: [] } },
      sbxJar,
      resetBody.workspaceId,
    );
    assert.equal(BigInt(resetOverview.body.data.cash.value.value), initialCash);

    // Switch dataset to F-EMPTY -> 0 accounts
    const emptyReset = await app.inject({
      method: 'POST',
      url: '/v2/demo/sandbox/reset',
      headers: { origin: config.origin, 'content-type': 'application/json', cookie: sbxJar.cookie, 'x-fw-csrf': sbxJar.csrf },
      payload: { scenario: 'F-EMPTY' },
    });
    assert.equal(emptyReset.statusCode, 200);
    const emptyBody: any = emptyReset.json();
    assert.equal(emptyBody.scenario, 'F-EMPTY');
    const emptyAccs = await call('listAccounts', { page: { pageSize: 20, cursor: null }, includeArchived: false }, sbxJar, emptyBody.workspaceId);
    assert.equal(emptyAccs.body.data.items.length, 0);

    // 5. FR-DEMO-05: Registering a real user creates an empty non-sandbox workspace with zero carried-over sandbox data
    const realPass = 'StrongRealPass!2026';
    const regStart = await call(
      'registerIdentity',
      {
        email: 'real-after-sandbox@owner.test',
        name: 'Chủ sổ thật',
        password: realPass,
        passwordConfirmation: realPass,
        syntheticAcknowledgement: true,
        installationPublicKey: null,
      },
      null,
    );
    assert.equal(regStart.res.statusCode, 200, JSON.stringify(regStart.body));
    const regVerify = await call(
      'verifyIdentityChallenge',
      { challengeId: regStart.body.data.challengeId, code: mails.at(-1).code },
      null,
    );
    assert.equal(regVerify.res.statusCode, 200, JSON.stringify(regVerify.body));
    const realJar = jarFrom(regVerify.res);

    const realWs = await call('createWorkspace', { trackingStart: '2026-01-01', currency: 'VND', timezone: 'Asia/Ho_Chi_Minh' }, realJar);
    assert.equal(realWs.res.statusCode, 200, JSON.stringify(realWs.body));
    const realWsId = realWs.body.data.id as string;

    const realDbFlags = await cluster.admin.query(
      `SELECT w.is_sandbox AS ws_sbx, s.is_sandbox AS sess_sbx
       FROM fw_finance.workspaces w
       JOIN fw_auth.sessions s ON s.subject_id = w.subject_id
       WHERE w.id = $1`,
      [realWsId],
    );
    assert.equal(realDbFlags.rows[0].ws_sbx, false);
    assert.equal(realDbFlags.rows[0].sess_sbx, false);

    const realAccs = await call('listAccounts', { page: { pageSize: 20, cursor: null }, includeArchived: false }, realJar, realWsId);
    assert.equal(realAccs.body.data.items.length, 0);
    const realTxs = await call(
      'listTransactions',
      {
        context: { snapshotVersion: realWs.body.data.version, period: baseCtx.period, accountIds: [] },
        page: { pageSize: 50, cursor: null },
        kind: 'all',
        posting: 'all',
        reconciliation: 'all',
        category: null,
        accountId: null,
        planItemId: null,
        search: '',
        sort: 'date_asc_id',
      },
      realJar,
      realWsId,
    );
    assert.equal(realTxs.body.data.items.length, 0);

    // Real user cannot read sandbox workspace nor call /v2/demo/sandbox/reset
    const crossRead = await call('getWorkspace', {}, realJar, resetBody.workspaceId);
    assert.equal(crossRead.res.statusCode, 404);
    const nonSandboxReset = await app.inject({
      method: 'POST',
      url: '/v2/demo/sandbox/reset',
      headers: { origin: config.origin, 'content-type': 'application/json', cookie: realJar.cookie, 'x-fw-csrf': realJar.csrf },
      payload: { scenario: 'F-MOMO-DEMO' },
    });
    assert.equal(nonSandboxReset.statusCode, 403);
  } finally {
    await app.close();
    await pool.end();
    await cluster.stop();
  }
});
