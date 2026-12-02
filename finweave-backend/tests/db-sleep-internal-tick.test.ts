import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { startCluster } from '../scripts/runtime-cluster.ts';
import { buildApp } from '../src/runtime/app.ts';
import { digest, token } from '../src/runtime/crypto.ts';
import { contract, revision } from '../src/runtime/contracts.ts';
import { runInternalTick } from '../src/runtime/internal-tick.ts';

function pathFor(op: string): string {
  const entry = Object.entries(contract.paths).find(([, v]: any) => v.post?.operationId === op);
  if (!entry) throw Error('MISSING_OPERATION:' + op);
  return entry[0];
}

const backendRoot = resolve(import.meta.dirname, '..');

test('P1-03 static: no idle setInterval timers in main.ts or app.ts', async () => {
  const mainSrc = await readFile(resolve(backendRoot, 'src/runtime/main.ts'), 'utf8');
  const appSrc = await readFile(resolve(backendRoot, 'src/runtime/app.ts'), 'utf8');
  assert.doesNotMatch(mainSrc, /\bsetInterval\s*\(/);
  assert.doesNotMatch(mainSrc, /expireAuthArtifacts/);
  assert.doesNotMatch(appSrc, /\bsetInterval\s*\(/);
  assert.doesNotMatch(appSrc, /marketTimer/);
});

test('P1-03 PostgreSQL: /health skips DB, /ready checks DB, /internal/tick auth+idempotency, read-time OTP expiry, and request-inline worker', async () => {
  const cluster = await startCluster('p1-03-tick-' + Date.now());
  const userPool = new Pool({ connectionString: cluster.configs.user.databaseUrl, max: 4 });
  userPool.on('error', () => {});
  let dbQueryCount = 0;
  const countingPool = new Proxy(userPool, {
    get(target, prop, receiver) {
      if (prop === 'query') {
        return (...args: any[]) => {
          dbQueryCount++;
          return (target.query as any)(...args);
        };
      }
      if (prop === 'connect') {
        return (...args: any[]) => {
          dbQueryCount++;
          return (target.connect as any)(...args);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  }) as unknown as Pool;

  let forecastRuns = 0;
  let ingestionRuns = 0;
  let agentRuns = 0;
  const mails: any[] = [];
  const cronSecret = 'test-cron-secret-p1-03-value';

  const app = await buildApp(
    cluster.configs.user,
    countingPool,
    {
      async send(m) {
        mails.push(m);
      },
    },
    () => {},
    {
      cronSecret,
      inlineWorkers: {
        tickBudgetMs: 10_000,
        opportunisticSweepIntervalMs: 15 * 60 * 1000,
        runForecast: async () => {
          forecastRuns++;
          return forecastRuns === 1;
        },
        runIngestion: async () => {
          ingestionRuns++;
          return ingestionRuns === 1;
        },
        runAgent: async () => {
          agentRuns++;
          return agentRuns === 1;
        },
      },
    },
  );

  try {
    // 1. /health MUST NOT touch DB even when locked=true
    dbQueryCount = 0;
    await cluster.admin.query('UPDATE fw_control.state SET locked=true');
    const hLocked = await app.inject('/health');
    assert.equal(hLocked.statusCode, 200);
    assert.deepEqual(hLocked.json(), { healthy: true, profile: 'user' });
    assert.equal(dbQueryCount, 0, '/health must not issue any DB query or checkout');

    // 2. /ready MUST check DB
    const rLocked = await app.inject('/ready');
    assert.equal(rLocked.statusCode, 503);
    assert.equal(rLocked.json().ready, false);
    assert.ok(dbQueryCount > 0, '/ready must query DB');

    await cluster.admin.query('UPDATE fw_control.state SET locked=false');
    const rOk = await app.inject('/ready');
    assert.equal(rOk.statusCode, 200);
    assert.equal(rOk.json().ready, true);

    // 3. POST /internal/tick authentication & 503 unconfigured app
    const unconfiguredApp = await buildApp(
      cluster.configs.user,
      userPool,
      { async send() {} },
      () => {},
      { cronSecret: '' },
    );
    try {
      const noSecretRes = await unconfiguredApp.inject({
        method: 'POST',
        url: '/internal/tick',
        headers: { 'x-fw-cron-secret': cronSecret },
      });
      assert.equal(noSecretRes.statusCode, 503);
    } finally {
      await unconfiguredApp.close();
    }

    const missingHeader = await app.inject({ method: 'POST', url: '/internal/tick' });
    assert.equal(missingHeader.statusCode, 401);

    const wrongHeader = await app.inject({
      method: 'POST',
      url: '/internal/tick',
      headers: { 'x-fw-cron-secret': 'wrong-secret' },
    });
    assert.equal(wrongHeader.statusCode, 401);

    // Insert an expired nonce to prove tick cleans up expired auth artifacts
    const expiredNonce = 'expired_nonce_' + token();
    await cluster.admin.query(
      "INSERT INTO fw_auth.nonces(principal, nonce, expires_at) VALUES('p1-03-test', $1, clock_timestamp() - interval '10 minutes')",
      [expiredNonce],
    );

    const tick1 = await app.inject({
      method: 'POST',
      url: '/internal/tick',
      headers: { 'x-fw-cron-secret': cronSecret },
    });
    assert.equal(tick1.statusCode, 200);
    const body1 = tick1.json();
    assert.equal(body1.ok, true);
    assert.equal(body1.skipped, false);
    assert.equal(body1.tasks.authExpired, true);
    assert.equal(body1.tasks.ingestionProcessed, 1);
    assert.equal(body1.tasks.forecastProcessed, 1);
    assert.equal(body1.tasks.agentProcessed, 1);

    const remaining = (
      await cluster.admin.query('SELECT count(*)::int AS c FROM fw_auth.nonces WHERE nonce=$1', [expiredNonce])
    ).rows[0].c;
    assert.equal(remaining, 0);

    // Idempotent second call
    const tick2 = await app.inject({
      method: 'POST',
      url: '/internal/tick',
      headers: { 'x-fw-cron-secret': cronSecret },
    });
    assert.equal(tick2.statusCode, 200);
    assert.equal(tick2.json().ok, true);

    // Concurrency: two parallel runInternalTick calls on same profile -> one runs, one skips safely
    const [concA, concB] = await Promise.all([
      runInternalTick(userPool, 'user', {
        runIngestion: async () => {
          await new Promise(r => setTimeout(r, 80));
          return false;
        },
      }),
      runInternalTick(userPool, 'user'),
    ]);
    assert.equal(concA.skipped !== concB.skipped, true);

    // 4. Read-time OTP expiry without background polling
    const headers = {
      'content-type': 'application/json',
      origin: cluster.configs.user.origin,
      'x-fw-client': 'web',
      'x-fw-contract-revision': revision,
    };
    const call = (op: string, input: any, extraHeaders: Record<string, string> = {}, workspaceId: string | null = null, expectedWorkspaceVersion: number | null = 0, previewToken: string | null = null) =>
      app.inject({
        method: 'POST',
        url: pathFor(op),
        headers: { ...headers, ...extraHeaders },
        payload: {
          contractVersion: '2.0.0',
          requestId: token(),
          operationId: op,
          workspaceId,
          input,
          mutation: {
            idempotencyKey: token(),
            expectedWorkspaceVersion,
            expectedObjectVersions: {},
            previewToken,
          },
        },
      });

    const pw = 'Synthetic P1-03 Passw0rd! 2026';
    const reg = await call('registerIdentity', {
      email: 'p103@owner.test',
      name: 'P1 03 Owner',
      password: pw,
      passwordConfirmation: pw,
      syntheticAcknowledgement: true,
      installationPublicKey: null,
    }, {}, null, null);
    assert.equal(reg.statusCode, 200, reg.body);
    const challengeId = reg.json().data.challengeId;
    const mailCode = mails.at(-1).code;

    // Backdate expires_at in DB and immediately verify without running any cleanup
    await cluster.admin.query("UPDATE fw_auth.challenges SET expires_at = clock_timestamp() - interval '1 second' WHERE id=$1", [
      challengeId,
    ]);
    const expiredVerify = await call('verifyIdentityChallenge', { challengeId, code: mailCode }, {}, null, null);
    assert.equal(expiredVerify.statusCode, 401);
    assert.equal(expiredVerify.json().code, 'CHALLENGE_EXPIRED');

    // 5. Request-inline worker execution when a request enqueues work
    const regFresh = await call('registerIdentity', {
      email: 'p103-inline@owner.test',
      name: 'P1 03 Inline Owner',
      password: pw,
      passwordConfirmation: pw,
      syntheticAcknowledgement: true,
      installationPublicKey: null,
    }, {}, null, null);
    assert.equal(regFresh.statusCode, 200, regFresh.body);
    const verified = await call('verifyIdentityChallenge', {
      challengeId: regFresh.json().data.challengeId,
      code: mails.at(-1).code,
    }, {}, null, null);
    assert.equal(verified.statusCode, 200, verified.body);
    const setCookies = verified.headers['set-cookie'] as string[];
    const auth = {
      cookie: setCookies.map(c => c.split(';')[0]).join('; '),
      'x-fw-csrf': setCookies[1]!.split(';')[0]!.split('=')[1]!,
    };

    const wsRes = await call('createWorkspace', { trackingStart: '2026-10-12', currency: 'VND', timezone: 'Asia/Ho_Chi_Minh' }, auth, null, null);
    assert.equal(wsRes.statusCode, 200, wsRes.body);
    const workspaceId = wsRes.json().data.id;

    const accInput = { name: 'Tiền mặt', kind: 'cash', opening: { value: '1000000', currency: 'VND' }, openingDate: '2026-10-12' };
    const previewRes = await call('previewMutation', { operationId: 'createAccount', input: accInput, expectedWorkspaceVersion: 0, expectedObjectVersions: {} }, auth, workspaceId, 0);
    assert.equal(previewRes.statusCode, 200, previewRes.body);
    const accRes = await call('createAccount', accInput, auth, workspaceId, 0, previewRes.json().data.previewToken);
    assert.equal(accRes.statusCode, 200, accRes.body);
    const accountId = accRes.json().data.affectedIds[0];

    const forecastRunsBefore = forecastRuns;
    const fcRes = await call(
      'startForecastRun',
      {
        baseSnapshotId: null,
        settings: {
          months: 12,
          income: '0',
          expense: '0',
          incomeGrowth: '0',
          inflation: '0',
          cashReturn: '0',
          stockReturn: '0',
          goldReturn: '0',
          stockVolatility: '0',
          goldVolatility: '0',
          incomeVolatility: '0',
          expenseVolatility: '0',
          reserveMonths: '0',
          investSurplus: '0',
          goldWeight: '0',
          debt: '0',
          debtAPR: '0',
          debtPayment: '0',
          stress: false,
          stressStart: 1,
          stressMonths: 1,
          incomeDrop: '0',
          stockShock: '0',
          inflationShock: '0',
          realMoney: false,
          poolCash: false,
        },
        scopeAccountIds: [accountId],
        goalIds: [],
        seed: 'p103-inline-seed',
        trials: 1,
        overduePolicy: 'retain_overdue',
      },
      auth,
      workspaceId,
      1,
    );
    assert.equal(fcRes.statusCode, 202, fcRes.body);
    assert.ok(forecastRuns > forecastRunsBefore, 'inline forecast worker must run inside the request that created work');

    // Digest sanity check
    assert.ok(digest(cluster.configs.user.pepper, 'test', 'ok').length > 0);
  } finally {
    await app.close();
    await userPool.end();
    await cluster.stop();
  }
});
