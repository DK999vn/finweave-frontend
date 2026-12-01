import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { computeProactiveBriefing, unwrapMoneyVnd } from '../src/runtime/ai-briefing.ts';
import { computeFinancialForecastRadar } from '../src/runtime/ai-forecasting.ts';
import { runGeminiReActLoop } from '../src/runtime/ai-function-calling.ts';
import { LEDGER_VIEW_DDL, validateSafeLedgerSql } from '../src/runtime/ai-text-to-sql.ts';
import {
  evaluateAgentPaymentPolicy,
  prepareBillOrCheckout,
  processBankWebhook,
  verifyBankWebhookAuth,
} from '../src/runtime/agent-wallet.ts';
import { loadConfig } from '../src/runtime/config.ts';
import {
  decryptSensitiveField,
  encryptSensitiveField,
  getGovernanceOverview,
  hasConsentPurpose,
  updateDataConsents,
} from '../src/runtime/data-governance.ts';
import {
  buildCuratedShoppingCatalog,
  parseAgentWalletCapsFromText,
} from '../src/runtime/shopping-decision.ts';
import { safeSubquery, type Tx } from '../src/runtime/uow.ts';

function realJsonbFacts() {
  return {
    workspaceId: 'WS-M6-JSONB',
    clock: '2026-11-25T10:00:00+07:00',
    accounts: [
      {
        id: 'acc-bank',
        payload: {
          name: 'TPBank Chính',
          kind: 'bank',
          openingBalance: { value: '20000000', currency: 'VND' },
          archived: false,
        },
      },
    ],
    events: [
      {
        id: 'ev-inc',
        payload: {
          kind: 'income',
          accountId: 'acc-bank',
          amount: { value: '15000000', currency: 'VND' },
          date: '2026-11-05',
          category: 'Thu nhập',
          description: 'Lương tháng 11',
          posting: 'posted',
        },
      },
      {
        id: 'ev-adj',
        payload: {
          kind: 'adjustment',
          accountId: 'acc-bank',
          amount: { value: '500000', currency: 'VND' },
          signed: '-500000',
          date: '2026-11-10',
          category: 'Điều chỉnh',
          description: 'Đối chiếu số dư thực tế',
          posting: 'posted',
        },
      },
      {
        id: 'ev-bill-prev',
        payload: {
          kind: 'expense',
          accountId: 'acc-bank',
          amount: { value: '800000', currency: 'VND' },
          date: '2026-10-28',
          category: 'Hóa đơn',
          description: 'EVN Điện lực tháng 10',
          posting: 'posted',
        },
      },
    ],
    plans: [
      {
        id: 'pl-internet',
        payload: {
          name: 'VNPT Internet Cáp quang',
          kind: 'expense',
          recurrence: 'monthly',
          amount: { value: '275000', currency: 'VND' },
          dayOfMonth: 28,
          accountId: 'acc-bank',
          category: 'Hóa đơn',
          status: 'active',
        },
      },
    ],
    goals: [
      {
        id: 'goal-house',
        payload: {
          name: 'Quỹ Dự phòng Khẩn cấp',
          status: 'active',
          target: { value: '60000000', currency: 'VND' },
          contributionSchedule: { amount: { value: '4000000', currency: 'VND' }, dayOfMonth: 5 },
          due: '2027-08-01',
        },
      },
    ],
    allocations: [
      {
        id: 'alloc-1',
        payload: {
          goalId: 'goal-house',
          accountId: 'acc-bank',
          amount: { value: '12000000', currency: 'VND' },
        },
      },
    ],
    budgets: [
      {
        id: 'b-2026-11',
        month: '2026-11',
        payload: {
          month: '2026-11',
          income: { value: '15000000', currency: 'VND' },
          reserve: { value: '2000000', currency: 'VND' },
          categories: [{ category: 'Hóa đơn', amount: { value: '1500000', currency: 'VND' } }],
        },
      },
    ],
  };
}

test('M6.1 Unwrap PostgreSQL JSONB Money objects accurately in briefing & 7-model forecasting', async () => {
  assert.equal(unwrapMoneyVnd({ value: '30000000', currency: 'VND' }), 30_000_000);
  assert.equal(unwrapMoneyVnd('-125000'), -125_000);

  const facts = realJsonbFacts();
  const briefing = computeProactiveBriefing(facts, '2026-11-25T10:00:00+07:00', {
    paydayOfMonth: 5,
    emergencyMonthsTarget: 6,
  });

  // 20M opening - 500k negative adjustment + 15M income - 800k expense = 33,700,000 VND
  assert.equal(briefing.availableCashVnd, 33_700_000);
  // contributionSchedule amount = 4,000,000 VND
  assert.equal(briefing.monthlyGoalAllocationVnd, 4_000_000);
  // Plan item dayOfMonth=28 with Money.value=275,000 must appear in upcomingBills7d
  assert(briefing.upcomingBills7d.some((b) => b.merchant === 'VNPT Internet Cáp quang' && b.expectedAmountVnd === 275_000));
  assert(briefing.cycleInsights && briefing.cycleInsights.daysUntilPayday !== null);

  const radar = await computeFinancialForecastRadar(facts, {
    tx: null,
    workspaceId: 'WS-M6-JSONB',
    clockIso: '2026-11-25T10:00:00+07:00',
    watchlistItems: [{ title: 'Máy lọc không khí', currentPriceVnd: 3_200_000, targetPriceVnd: 2_800_000 }],
  });
  assert.equal(radar.goalForecasts.length, 1);
  assert.equal(radar.goalForecasts[0].targetVnd, 60_000_000);
  assert.equal(radar.goalForecasts[0].allocatedVnd, 12_000_000);
  assert.equal(radar.goalForecasts[0].monthlyContributionVnd, 4_000_000);
  // Fewer than 2 history points -> neutral collecting signal, never fabricated 90-day markup
  assert.equal(radar.wishlistSignals.length, 1);
  assert.equal(radar.wishlistSignals[0].verdict, 'fair_price');
  assert(radar.wishlistSignals[0].label.includes('đang thu thập'));
});

test('M6.1 safeSubquery uses PostgreSQL SAVEPOINT and prevents 25P02 transaction poisoning', async () => {
  const executedSql: string[] = [];
  const fakeTx = {
    async query(sql: string) {
      executedSql.push(sql.trim());
      if (sql.includes('BROKEN_OPTIONAL_TABLE')) {
        throw new Error('relation "BROKEN_OPTIONAL_TABLE" does not exist');
      }
      return { rows: [{ ok: 1 }], rowCount: 1, command: 'SELECT', oid: 0, fields: [] };
    },
    async one() {
      return { ok: 1 };
    },
  } as unknown as Tx;

  const fallback = await safeSubquery(
    fakeTx,
    'optional-check',
    async () => {
      await fakeTx.query('SELECT * FROM BROKEN_OPTIONAL_TABLE');
      return ['real'];
    },
    ['safe-fallback'],
  );
  assert.deepEqual(fallback, ['safe-fallback']);
  assert(executedSql.some((s) => s.startsWith('SAVEPOINT fw_sp_optional_check')));
  assert(executedSql.some((s) => s.startsWith('ROLLBACK TO SAVEPOINT fw_sp_optional_check')));
  assert(executedSql.some((s) => s.startsWith('RELEASE SAVEPOINT fw_sp_optional_check')));

  const ok = await safeSubquery(fakeTx, 'healthy_check', async () => 42, 0);
  assert.equal(ok, 42);
});

test('M6.1 LEDGER_VIEW_DDL joins entry_groups sealed flag, unwraps budget reserve safely, and allows plan_items', () => {
  assert(LEDGER_VIEW_DDL.includes('LEFT JOIN fw_finance.entry_groups'));
  assert(LEDGER_VIEW_DDL.includes('FILTER (WHERE g.sealed = true)'));
  assert(LEDGER_VIEW_DDL.includes("payload #>> '{reserve,value}'"));
  assert(LEDGER_VIEW_DDL.includes('plan_items AS'));

  const valid = validateSafeLedgerSql("SELECT name, amount_vnd FROM plan_items WHERE status = 'active'");
  assert.equal(valid.valid, true);

  const blocked = validateSafeLedgerSql('DELETE FROM ledger_transactions');
  assert.equal(blocked.valid, false);
});

test('M6.1 & M6.4 Bank webhook honors source_webhook consent and bumps accounts + workspaces versions for fw_business.facts', async () => {
  const secret = 'm6-webhook-secret';
  const intentRes = await prepareBillOrCheckout({
    tx: null,
    workspaceId: 'WS-M6-WH',
    merchantCanonical: 'EVN Điện lực',
    amountVnd: 350_000,
    category: 'Hóa đơn',
  });
  assert.equal(intentRes.allowed, true);
  const billCode = intentRes.intent!.billCode;

  // Revoke source_webhook consent (explicit source_* list without source_webhook) -> processBankWebhook ignores cleanly
  await updateDataConsents(null, 'WS-M6-WH', 'u1', ['transaction_analysis', 'source_sms']);
  assert.equal(await hasConsentPurpose(null, 'WS-M6-WH', 'source_webhook'), false);
  const blockedWh = await processBankWebhook({
    tx: null,
    payload: { workspaceId: 'WS-M6-WH', transferType: 'in', transferAmount: 350_000, content: billCode },
  });
  assert.equal(blockedWh.matched, false);
  assert.equal(blockedWh.status, 'IGNORED');

  // Re-enable source_webhook and settle through mock PostgreSQL Tx
  await updateDataConsents(null, 'WS-M6-WH', 'u1', ['transaction_analysis', 'source_webhook']);
  const writes: string[] = [];
  const mockTx = {
    async context() {},
    async query(sql: string) {
      writes.push(sql.replace(/\s+/g, ' ').trim());
      return { rows: [], rowCount: 1, command: 'SELECT', oid: 0, fields: [] };
    },
    async one(sql: string) {
      const s = sql.replace(/\s+/g, ' ').trim();
      // CON-L02: không có bản ghi đồng ý là chưa đồng ý, nên DB giả phải có bản ghi cho phép source_webhook.
      if (s.includes('FROM fw_ai.user_data_consents')) {
        return { purposes: ['transaction_analysis', 'source_webhook'], revoked_at: null };
      }
      if (s.includes('fw_commerce.resolve_bill_code')) {
        return { workspace_id: 'WS-M6-WH', subject_id: 'u1' };
      }
      if (s.includes('FROM fw_commerce.payment_intents')) {
        return {
          id: intentRes.intent!.id,
          workspace_id: 'WS-M6-WH',
          intent_token: intentRes.intent!.intentToken,
          bill_code: billCode,
          merchant_canonical: 'EVN Điện lực',
          category: 'Hóa đơn',
          amount_vnd: '350000',
          requires_passkey: false,
          passkey_reasons: [],
          vietqr_payload: intentRes.intent!.vietQrPayload,
          bank_bin: '970423',
          account_no: '0001',
          status: 'pending',
          expires_at: new Date(Date.now() + 600_000).toISOString(),
          created_at: new Date().toISOString(),
        };
      }
      if (s.includes('FROM fw_finance.accounts')) {
        return { id: 'acc-bank', version: 2 };
      }
      return null;
    },
  } as unknown as Tx;

  const settledWh = await processBankWebhook({
    tx: mockTx,
    payload: { workspaceId: 'WS-M6-WH', transferType: 'in', transferAmount: 350_000, content: billCode },
  });
  assert.equal(verifyBankWebhookAuth({ 'x-fw-webhook-secret': secret }, '{}', secret), true);
  assert.equal(settledWh.matched, true);
  assert.equal(settledWh.status, 'PAID');
  assert(writes.some((w) => w.includes('UPDATE fw_finance.accounts SET version = version + 1')));
  assert(writes.some((w) => w.includes('INSERT INTO fw_finance.history')));
  assert(writes.some((w) => w.includes('UPDATE fw_finance.workspaces SET version = version + 1')));
});

test('M6.2 Production CORS override and Cloudflare Worker Gateway preflight headers', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fw-m6-cfg-'));
  const secretPath = join(dir, 'secret.json');
  const prevEnv = {
    FW_PROFILE: process.env.FW_PROFILE,
    FW_MODE: process.env.FW_MODE,
    FW_SECRET_FILE: process.env.FW_SECRET_FILE,
    FW_CORS_ORIGIN: process.env.FW_CORS_ORIGIN,
    FW_DATA_ENCRYPTION_KEY: process.env.FW_DATA_ENCRYPTION_KEY,
    FW_EDGE_SHARED_SECRET: process.env.FW_EDGE_SHARED_SECRET,
  };
  try {
    await writeFile(
      secretPath,
      JSON.stringify({
        profile: 'user',
        databaseUrl: 'postgresql://user:pass@ep-demo.neon.tech/finweave?sslmode=require',
        origin: 'https://old-origin.example',
        pepper: Buffer.alloc(32, 1).toString('base64url'),
        replayKey: Buffer.alloc(32, 2).toString('base64url'),
        recoveryEpoch: 0,
        local: false,
      }),
    );
    process.env.FW_PROFILE = 'user';
    process.env.FW_MODE = 'production';
    process.env.FW_SECRET_FILE = secretPath;
    process.env.FW_CORS_ORIGIN = 'https://finweave.pages.dev';
    process.env.FW_DATA_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    // P1-10: production bắt buộc có secret của gateway.
    process.env.FW_EDGE_SHARED_SECRET = 'm6-edge-shared-secret-0123456789abcdef';

    const cfg = await loadConfig();
    assert.equal(cfg.origin, 'https://finweave.pages.dev');

    const gatewaySource = await readFile(join(import.meta.dirname, '../../infra/cloudflare/worker-gateway.ts'), 'utf8');
    assert(gatewaySource.includes("'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'"));
    for (const headerName of ['X-FW-Workspace', 'X-Webhook-Signature', 'X-SePay-Signature', 'X-Casso-Signature']) {
      assert(gatewaySource.includes(headerName));
    }
  } finally {
    process.env.FW_PROFILE = prevEnv.FW_PROFILE;
    process.env.FW_MODE = prevEnv.FW_MODE;
    process.env.FW_SECRET_FILE = prevEnv.FW_SECRET_FILE;
    process.env.FW_CORS_ORIGIN = prevEnv.FW_CORS_ORIGIN;
    if (prevEnv.FW_DATA_ENCRYPTION_KEY === undefined) delete process.env.FW_DATA_ENCRYPTION_KEY;
    else process.env.FW_DATA_ENCRYPTION_KEY = prevEnv.FW_DATA_ENCRYPTION_KEY;
    if (prevEnv.FW_EDGE_SHARED_SECRET === undefined) delete process.env.FW_EDGE_SHARED_SECRET;
    else process.env.FW_EDGE_SHARED_SECRET = prevEnv.FW_EDGE_SHARED_SECRET;
    await rm(dir, { recursive: true, force: true });
  }
});

test('M6.3 Dynamic shopping catalog avoids headphone fallback bias & parses VN wallet caps', () => {
  const iphone = buildCuratedShoppingCatalog('Mua điện thoại iPhone 16 Pro Max');
  assert(iphone.some((p) => /iphone|samsung|xiaomi/i.test(p.title)));
  assert(!iphone.some((p) => /sony wh-1000xm5/i.test(p.title)));

  const fridge = buildCuratedShoppingCatalog('Mua tủ lạnh Inverter 2 cánh');
  assert(fridge.some((p) => /tủ lạnh/i.test(p.title)));
  assert(!fridge.some((p) => /sony wh-1000xm5/i.test(p.title)));

  const chair = buildCuratedShoppingCatalog('Mua ghế công thái học văn phòng');
  assert.equal(chair.length, 3);
  assert(!chair.some((p) => /sony wh-1000xm5/i.test(p.title)));

  const hp = buildCuratedShoppingCatalog('Tìm tai nghe chống ồn Bluetooth');
  assert(hp.some((p) => /sony|bose|jbl|soundcore/i.test(p.title)));

  const caps = parseAgentWalletCapsFromText('Đặt hạn mức ví AI tối đa 5tr mỗi tháng, mỗi giao dịch 800k');
  assert.equal(caps.monthlyCapVnd, 5_000_000);
  assert.equal(caps.maxSingleTxVnd, 800_000);
});

test('M6.3 Live ReAct loop executes Shopping Tools 7+8 and Debt/Automation Tools 14+15 end-to-end', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'fake-m6-test-key';
  let step = 0;
  const mockFetch: typeof fetch = async () => {
    step += 1;
    if (step === 1) {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: 'model',
                parts: [
                  { functionCall: { name: 'search_shopping_products', args: { query: 'laptop văn phòng', maxPriceVnd: 18_000_000 } } },
                  { functionCall: { name: 'evaluate_purchase_affordability', args: { itemTitle: 'Laptop văn phòng', priceVnd: 17_500_000, category: 'Công nghệ' } } },
                  { functionCall: { name: 'manage_debts_shared_funds', args: { action: 'create', kind: 'receivable', counterparty: 'Minh', amountVnd: 500_000 } } },
                  { functionCall: { name: 'manage_automation_rules', args: { action: 'configure_wallet', monthlyCapVnd: 4_000_000, perTxLimitVnd: 800_000 } } },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              role: 'model',
              parts: [{ text: 'Đã đánh giá khả năng mua laptop, ghi nhận khoản Minh vay 500.000 ₫ và cập nhật Ví AI.' }],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    const res = await runGeminiReActLoop({
      workspaceId: 'WS-M6-REACT',
      turnId: 'turn-m6',
      clockIso: '2026-11-25T10:00:00+07:00',
      question: 'Tìm laptop văn phòng dưới 18 triệu, ghi nhớ Minh vay 500k và đặt ví AI 4tr/tháng',
      sanitizedQuestion: 'Tìm laptop văn phòng dưới 18 triệu, ghi nhớ bạn vay 500k và đặt ví AI 4tr/tháng',
      factsPayload: realJsonbFacts(),
      sensitiveList: [],
      pii: { redactedCount: 1, redactedTypes: ['person'] },
      history: [],
      marketProvider: { goldQuote: async () => null as any, stockQuotes: async () => [] },
      reactFetcher: mockFetch,
    });
    assert(res !== null);
    assert(res.mode === 'shopping_decision' || res.mode === 'react_agent');
    assert(res.shoppingDecision);
    const tools = res.toolsUsed ?? [];
    const calls = res.toolCalls ?? [];
    assert(tools.includes('search_shopping_products'));
    assert(tools.includes('evaluate_purchase_affordability'));
    assert(tools.includes('manage_debts_shared_funds'));
    assert(tools.includes('manage_automation_rules'));
    assert(calls.some((t) => t.name === 'manage_debts_shared_funds' && t.requiresConfirmation === true));
  } finally {
    process.env.GEMINI_API_KEY = prevKey;
  }
});

test('M6.4 Governance reports honest AES-256-GCM fieldLevelActive status & encrypts sensitive strings', async () => {
  const prevEnc = process.env.FW_DATA_ENCRYPTION_KEY;
  delete process.env.FW_DATA_ENCRYPTION_KEY;
  const offOv = await getGovernanceOverview(null, 'WS-M6-GOV', realJsonbFacts(), '2026-11');
  assert.equal(offOv.securityAndPrivacy.encryption.algorithm, 'AES-256-GCM');
  assert.equal(offOv.securityAndPrivacy.encryption.fieldLevelActive, false);

  process.env.FW_DATA_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  try {
    const onOv = await getGovernanceOverview(null, 'WS-M6-GOV', realJsonbFacts(), '2026-11');
    assert.equal(onOv.securityAndPrivacy.encryption.fieldLevelActive, true);
    const cipher = encryptSensitiveField('Audit entry Nghị định 13', 'WS-M6-GOV');
    assert(cipher.startsWith('aes256gcm:'));
    assert.equal(decryptSensitiveField(cipher, 'WS-M6-GOV'), 'Audit entry Nghị định 13');
  } finally {
    if (prevEnc === undefined) delete process.env.FW_DATA_ENCRYPTION_KEY;
    else process.env.FW_DATA_ENCRYPTION_KEY = prevEnc;
  }

  // Ensure evaluateAgentPaymentPolicy runs deterministically with zero error
  const policy = evaluateAgentPaymentPolicy(
    {
      workspaceId: 'WS-M6-GOV',
      enabled: true,
      paused: false,
      monthlyCapVnd: 5_000_000,
      perTxLimitVnd: 1_000_000,
      spentThisMonthVnd: 0,
      spentMonth: '2026-11',
      merchantWhitelist: ['EVN'],
    },
    {
      merchantCanonical: 'EVN Điện lực',
      amountVnd: 500_000,
    },
  );
  assert.equal(policy.allowed, true);
});
