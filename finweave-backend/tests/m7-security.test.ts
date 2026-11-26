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
  const app = await buildApp(cluster.configs.user, pool, { async send() {} });
  const origin = cluster.configs.user.origin;
  try {
    // Startup gate: the fw_ai_sql grant from migration 018 must not trip the combined-role check.
    await readiness(pool, cluster.configs.user);
    const sandbox = async () => {
      const res = await app.inject({ method: 'POST', url: '/v2/demo/sandbox', headers: { origin, 'content-type': 'application/json', 'x-fw-contract-revision': revision, 'x-fw-client': 'web' }, payload: '{}' });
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
    const wallet = async (s: typeof a) => (await call(s, 'GET', '/v2/commerce/agent-wallet')).json();
    const cash = async (s: typeof a) => (await call(s, 'GET', '/v2/ai/briefing')).json().availableCashVnd as number;

    // 1. Read-only AI cannot touch the wallet or create payments through chat.
    await call(a, 'POST', '/v2/commerce/agent-wallet', { paused: true });
    assert.equal((await call(a, 'POST', '/v2/privacy/ai-permission', { tier: 'read_only', expiresInDays: 7 })).statusCode, 200);
    const capBefore = (await wallet(a)).monthlyCapVnd;
    const chatCap = (await call(a, 'POST', '/v2/ai/agent', { question: 'Đặt hạn mức ví 50 triệu mỗi tháng' })).json();
    assert.notEqual(chatCap.mode, 'tool_proposal');
    const afterChat = await wallet(a);
    assert.equal(afterChat.paused, true, 'chat never lifts the kill-switch');
    assert.equal(afterChat.monthlyCapVnd, capBefore, 'chat never changes the cap directly');
    const chatPay = (await call(a, 'POST', '/v2/ai/agent', { question: 'Thanh toán hóa đơn tiền điện EVN 400k bằng ví ủy quyền' })).json();
    assert.equal(chatPay.paymentIntent?.allowed, false);
    assert.equal(chatPay.paymentIntent?.blockCode, 'AI_READ_ONLY');

    // 2. With Co-Pilot rights, a wallet change is only a proposal that needs confirmation.
    await call(a, 'POST', '/v2/privacy/ai-permission', { tier: 'co_pilot', expiresInDays: 7 });
    const proposal = (await call(a, 'POST', '/v2/ai/agent', { question: 'Đặt hạn mức ví 3 triệu mỗi tháng, tối đa 1.5 triệu mỗi lần' })).json();
    assert.equal(proposal.mode, 'tool_proposal');
    assert.equal(proposal.toolCalls[0].name, 'configure_agent_wallet');
    assert.equal((await wallet(a)).monthlyCapVnd, capBefore);

    // 3. The kill-switch is re-checked at settlement.
    await call(a, 'POST', '/v2/commerce/agent-wallet', { paused: false });
    const intent = (await call(a, 'POST', '/v2/commerce/payment-intents', { merchantCanonical: 'EVN Điện lực', amountVnd: 300_000 })).json();
    assert.equal(intent.allowed, true, JSON.stringify(intent));
    await call(a, 'POST', '/v2/commerce/agent-wallet', { paused: true });
    const blocked = (await call(a, 'POST', '/v2/commerce/payment-intents/settle', { intentToken: intent.intent.intentToken, passkeyVerified: true })).json();
    assert.equal(blocked.code, 'WALLET_PAUSED');
    assert.equal(intent.intent.demoAccount, true, 'no real receiving account configured');

    // 4. A bank webhook (no signed-in user) finds and settles the intent; the ledger snapshot updates.
    const cashBefore = await cash(a);
    const hook = (content: string) =>
      app.inject({
        method: 'POST',
        url: '/v2/commerce/bank-webhook',
        headers: { 'content-type': 'application/json', authorization: 'Apikey m7-webhook-secret-0123456789' },
        payload: JSON.stringify({ transferAmount: 300_000, content }),
      });
    const settled = (await hook(`CK ${intent.intent.billCode} thanh toan`)).json();
    assert.equal(settled.status, 'PAID', JSON.stringify(settled));
    assert.equal((await hook(`CK ${intent.intent.billCode}`)).json().code, 'ALREADY_SETTLED');
    assert.equal(await cash(a), cashBefore - 300_000);

    // 5. Sandbox B sees none of A's activity.
    assert.equal((await wallet(b)).spentThisMonthVnd, 0);

    // 6. AI SQL runs as fw_ai_sql: safe views work, everything else is denied.
    const userPool = new Pool({ connectionString: cluster.configs.user.databaseUrl, max: 1 });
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
