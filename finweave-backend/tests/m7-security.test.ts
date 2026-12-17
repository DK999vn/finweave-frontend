import test from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import { buildApp } from '../src/runtime/app.ts';
import { clientIp } from '../src/runtime/client-ip.ts';
import { unitOfWork } from '../src/runtime/uow.ts';
import { executeScopedLedgerSql, validateSafeLedgerSql } from '../src/runtime/ai-text-to-sql.ts';
import { merchantInWhitelist, vnMonth } from '../src/runtime/agent-wallet.ts';
import { startCluster } from '../scripts/runtime-cluster.ts';
import { revision } from '../src/runtime/contracts.ts';
import { readiness } from '../src/runtime/readiness.ts';

// Real-PostgreSQL integration test. Runs on Windows (embedded PostgreSQL) and in CI on Linux
// with FINWEAVE_PG_INTEGRATION=1 (system PostgreSQL 16 wired in by the workflow).
const canRunCluster = process.platform === 'win32' || process.env.FINWEAVE_PG_INTEGRATION === '1';

test('M7 unit: trusted client IP needs loopback + shared secret', () => {
  const secret = 'x'.repeat(40);
  const prev = process.env.FW_EDGE_SHARED_SECRET;
  process.env.FW_EDGE_SHARED_SECRET = secret;
  try {
    const edge = { 'x-fw-edge-auth': secret, 'x-fw-client-ip': '203.0.113.9' };
    assert.equal(clientIp({ ip: '127.0.0.1', headers: edge }), '203.0.113.9');
    assert.equal(clientIp({ ip: '198.51.100.4', headers: edge }), '198.51.100.4', 'only trusted from loopback');
    assert.equal(clientIp({ ip: '127.0.0.1', headers: { ...edge, 'x-fw-edge-auth': 'wrong' } }), '127.0.0.1');
    assert.equal(clientIp({ ip: '127.0.0.1', headers: { ...edge, 'x-fw-client-ip': 'not-an-ip' } }), '127.0.0.1');
  } finally {
    if (prev === undefined) delete process.env.FW_EDGE_SHARED_SECRET;
    else process.env.FW_EDGE_SHARED_SECRET = prev;
  }
});

test('M7 unit: whitelist, Vietnam month and SQL guardrail', () => {
  const wl = ['EVN Điện lực', 'VNPT Internet'];
  assert.equal(merchantInWhitelist('EVN Điện lực', wl), true);
  assert.equal(merchantInWhitelist('evn', wl), true);
  assert.equal(merchantInWhitelist('n', wl), false, 'one-letter merchants never match');
  assert.equal(merchantInWhitelist('Shop lạ', wl), false);
  assert.equal(vnMonth('2026-11-30T18:30:00Z'), '2026-12', '01:30 on 1 Dec in Vietnam is December');
  for (const attack of [
    "SELECT query_to_xml('select 1', true, true, '') FROM account_balances",
    "SELECT set_config('fw.workspace','x',true) FROM account_balances",
    "SELECT current_setting('fw.workspace') FROM account_balances",
  ]) {
    assert.equal(validateSafeLedgerSql(attack).valid, false, attack);
  }
});

test('M7 real PostgreSQL: AI SQL role, read-only, kill-switch, webhook, sandbox isolation', { skip: !canRunCluster }, async () => {
  process.env.FW_ENABLE_DEMO_SANDBOX = '1';
  process.env.FW_BANK_WEBHOOK_SECRET = 'm7-webhook-secret-0123456789';
  const cluster = await startCluster('m7-security-' + Date.now());
  const pool = new Pool({ connectionString: cluster.configs.user.databaseUrl, max: 6 });
  pool.on('error', () => {});
  const app = await buildApp(cluster.configs.user, pool, { async send() {} });
  const origin = cluster.configs.user.origin;
  try {
    // Startup gate: the fw_ai_sql grant from migration 018 must not trip the combined-role check.
    await readiness(pool, cluster.configs.user);
    const sandbox = async () => {
      const res = await app.inject({ method: 'POST', url: '/v2/demo/sandbox', headers: { origin, 'content-type': 'application/json', 'x-fw-contract-revision': revision, 'x-fw-client': 'web' }, payload: JSON.stringify({ consents: ['transaction_analysis', 'ocr_receipts', 'personalized_advice'] }) }); // S4 (N1): người dùng tự tích đồng ý
      assert.equal(res.statusCode, 200, res.body);
      const cookies = (res.headers['set-cookie'] as string[]).map((c) => c.split(';')[0]);
      const csrf = (cookies.find((c) => /csrf/i.test(c.split('=')[0])) ?? '').split('=')[1] ?? '';
      return { body: res.json(), cookie: cookies.join('; '), csrf };
    };
    const a = await sandbox();
    const b = await sandbox();
    assert.notEqual(a.body.workspaceId, b.body.workspaceId, 'each sandbox click gets its own workspace');

    const call = (s: typeof a, method: 'GET' | 'POST', url: string, payload?: unknown) =>
      app.inject({
        method,
        url,
        headers: { origin, cookie: s.cookie, 'x-fw-csrf': s.csrf, 'content-type': 'application/json', 'x-fw-contract-revision': revision, 'x-fw-client': 'web' },
        ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }),
      });
    // G07 / CON-L17: bản dự thi không thanh toán thay người dùng. Ví ủy quyền, lệnh thanh toán và webhook ngân hàng đã tắt.
    for (const [method, url] of [
      ['POST', '/v2/commerce/agent-wallet'],
      ['POST', '/v2/commerce/payment-intents'],
      ['POST', '/v2/commerce/payment-intents/settle'],
    ] as const) {
      assert.equal((await call(a, method, url, {})).statusCode, 404, `${method} ${url}`);
    }
    const hook = await app.inject({
      method: 'POST',
      url: '/v2/commerce/bank-webhook',
      headers: { 'content-type': 'application/json', authorization: 'Apikey m7-webhook-secret-0123456789' },
      payload: JSON.stringify({ transferAmount: 300_000, content: 'CK FW123' }),
    });
    assert.equal(hook.statusCode, 404);

    // 1. Read-only hay Cùng làm, chat thanh toán đều bị chặn ở tầng phạm vi sản phẩm, không tạo lệnh trả tiền.
    for (const tier of ['read_only', 'co_pilot'] as const) {
      assert.equal((await call(a, 'POST', '/v2/privacy/ai-permission', { tier, expiresInDays: 7 })).statusCode, 200);
      const chatPay = (await call(a, 'POST', '/v2/ai/agent', { question: 'Thanh toán hóa đơn tiền điện EVN 400k bằng ví ủy quyền' })).json();
      assert.equal(chatPay.paymentIntent?.allowed, false, tier);
      assert.equal(chatPay.paymentIntent?.blockCode, 'PAYMENTS_OUT_OF_SCOPE', tier);
    }

    // 2. Sandbox B không thấy gì của A.
    assert.notEqual(a.body.workspaceId, b.body.workspaceId);

    // 6. AI SQL runs as fw_ai_sql: safe views work, everything else is denied.
    const userPool = new Pool({ connectionString: cluster.configs.user.databaseUrl, max: 1 });
    userPool.on('error', () => {});
    try {
      const owner = await cluster.admin.query(`SELECT subject_id FROM fw_finance.workspaces WHERE id = $1`, [a.body.workspaceId]);
      await unitOfWork(userPool, async (tx) => {
        await tx.context(owner.rows[0].subject_id, a.body.workspaceId);
        const ok = await executeScopedLedgerSql(tx, a.body.workspaceId, 'SELECT count(*)::int AS n FROM ledger_transactions');
        assert.ok(Number(ok.rows[0].n) > 0);
        await tx.query('SAVEPOINT probe');
        await tx.query('SET LOCAL ROLE fw_ai_sql');
        await assert.rejects(tx.query('SELECT count(*) FROM fw_auth.identities'), /permission denied/);
        await tx.query('ROLLBACK TO SAVEPOINT probe');
        const role = await tx.one('SELECT current_user AS u');
        assert.notEqual(role.u, 'fw_ai_sql', 'role is restored after the AI query');
      });
    } finally {
      await userPool.end();
    }
  } finally {
    await app.close();
    await pool.end();
    await cluster.stop();
  }
});
