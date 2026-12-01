import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { computeFinancialForecastRadar } from '../src/runtime/ai-forecasting.ts';
import {
  buildVietQrEmvCoPayload,
  defaultAgentWallet,
  IN_MEMORY_LEDGER_EVENTS,
  prepareBillOrCheckout,
  processBankWebhook,
  settlePaymentIntent,
  verifyBankWebhookAuth,
} from '../src/runtime/agent-wallet.ts';
import { REACT_TOOL_DECLARATIONS, runAiAgentOrchestrator } from '../src/runtime/ai-function-calling.ts';
import { updateDataConsents } from '../src/runtime/data-governance.ts';
import { AGENT_PAYMENTS_ENABLED } from '../src/runtime/product-scope.ts';

function sampleM4Facts() {
  return {
    workspaceId: 'WS-M4',
    accounts: [
      { id: 'bank', version: 1, payload: { name: 'TPBank Chính', kind: 'bank', openingBalance: { value: '42000000', currency: 'VND' }, archived: false } },
      { id: 'wallet', version: 1, payload: { name: 'Ví MoMo', kind: 'wallet', openingBalance: { value: '4500000', currency: 'VND' }, archived: false } },
    ],
    events: [
      { id: 'inc1', version: 0, family: 'inc1', payload: { kind: 'income', accountId: 'bank', amount: { value: '32000000', currency: 'VND' }, date: '2026-11-05', category: 'Thu nhập', description: 'Lương tháng 11', posting: 'posted' } },
      { id: 'vnpt9', version: 0, family: 'vnpt9', payload: { kind: 'expense', accountId: 'bank', amount: { value: '220000', currency: 'VND' }, date: '2026-09-23', category: 'Hóa đơn', description: 'VNPT Internet tháng 9', posting: 'posted' } },
      { id: 'vnpt10', version: 0, family: 'vnpt10', payload: { kind: 'expense', accountId: 'bank', amount: { value: '220000', currency: 'VND' }, date: '2026-10-23', category: 'Hóa đơn', description: 'VNPT Internet tháng 10', posting: 'posted' } },
      { id: 'vnpt11', version: 0, family: 'vnpt11', payload: { kind: 'expense', accountId: 'bank', amount: { value: '265000', currency: 'VND' }, date: '2026-11-23', category: 'Hóa đơn', description: 'VNPT Internet tháng 11', posting: 'posted' } },
      { id: 'evn9', version: 0, family: 'evn9', payload: { kind: 'expense', accountId: 'bank', amount: { value: '850000', currency: 'VND' }, date: '2026-09-29', category: 'Hóa đơn', description: 'EVN Điện lực tháng 9', posting: 'posted' } },
      { id: 'evn10', version: 0, family: 'evn10', payload: { kind: 'expense', accountId: 'bank', amount: { value: '880000', currency: 'VND' }, date: '2026-10-29', category: 'Hóa đơn', description: 'EVN Điện lực tháng 10', posting: 'posted' } },
      { id: 'fjm1', version: 0, family: 'fjm1', payload: { kind: 'expense', accountId: 'wallet', amount: { value: '106500', currency: 'VND' }, date: '2026-11-21', category: 'Ăn uống', description: 'Siêu thị FujiMart (VnPay) · 6 món', posting: 'posted' } },
    ],
    budgets: [],
    goals: [
      { id: 'G1', payload: { name: 'Mua nhà 2 tỷ', status: 'active', target: '2000000000', due: '2031-11-01', allocations: [{ amount: '25000000' }], contributionSchedule: { amount: '10000000', account: 'bank', start: '2026-12-05', day: 5 } } },
    ],
    plans: [],
    allocations: [],
    links: [],
  };
}

test('GATE M4 Model Suite: verifies all 7 proactive forecasting models', async () => {
  const facts = sampleM4Facts();
  const radar = await computeFinancialForecastRadar(facts, { clockIso: '2026-11-25T18:00:00+07:00' });

  // 1. Cashflow & Safe-to-Spend (6 projection points)
  assert.equal(radar.cashflowForecast.points.length, 6);
  assert(radar.cashflowForecast.safeToSpendVnd > 0);
  // 2. Runway days & zero-balance date
  assert(radar.runway.runwayDays > 0);
  assert.match(radar.runway.zeroBalanceDate, /^\d{4}-\d{2}-\d{2}$/);
  // 3. Recurring 30d EVN bill & VNPT >10% Price Creep
  assert(radar.recurringBills.upcoming30d.some((b) => b.merchant === 'EVN Điện lực'));
  assert(radar.recurringBills.priceCreepAlerts.some((c) => c.merchant === 'VNPT Internet' && c.increasePct > 10));
  // 4. Repurchase alert for Lavie mineral water from receipt_line_items
  assert(radar.repurchaseAlerts.some((r) => r.itemName.includes('Nước khoáng')));
  // 5. Seasonal 12/12 spike alert
  assert(radar.seasonalAlerts.some((s) => s.eventName.includes('12/12')));
  // 6. Wishlist Sale-Ao vs Mua ngay classification
  assert(radar.wishlistSignals.some((w) => w.verdict === 'great_deal_buy_now'));
  assert(radar.wishlistSignals.some((w) => w.verdict === 'overpriced_wait'));
  // 7. Goal completion timeline
  assert.equal(radar.goalForecasts.length, 1);
  assert.equal(radar.goalForecasts[0].goalName, 'Mua nhà 2 tỷ');
});

test('GATE M4 Security: 5-layer policy blocks P2P, caps, price-drop guard, requires Passkey & stops replay/expiry', async () => {
  const wallet = defaultAgentWallet('WS-M4-SEC', '2026-11');

  // 1. Block P2P outside whitelist
  const p2pBlocked = await prepareBillOrCheckout({
    workspaceId: 'WS-M4-SEC',
    walletOverride: wallet,
    merchantCanonical: 'Nguyen Van B P2P',
    amountVnd: 300_000,
  });
  assert.equal(p2pBlocked.allowed, false);
  assert.equal(p2pBlocked.blockCode, 'P2P_TRANSFER_BLOCKED');

  // 2. Block exceeding monthlyCap (2,000,000 VND)
  const capBlocked = await prepareBillOrCheckout({
    workspaceId: 'WS-M4-SEC',
    walletOverride: { ...wallet, spentThisMonthVnd: 1_800_000 },
    merchantCanonical: 'EVN Điện lực',
    amountVnd: 865_000,
  });
  assert.equal(capBlocked.allowed, false);
  assert.equal(capBlocked.blockCode, 'MONTHLY_CAP_EXCEEDED');

  // 3. Block shopping checkout when Affordability < 70
  const affBlocked = await prepareBillOrCheckout({
    workspaceId: 'WS-M4-SEC',
    walletOverride: wallet,
    merchantCanonical: 'CellphoneS',
    amountVnd: 450_000,
    intentKind: 'shopping_checkout',
    targetPriceVnd: 500_000,
    affordabilityScore: 55,
  });
  assert.equal(affBlocked.allowed, false);
  assert.equal(affBlocked.blockCode, 'AFFORDABILITY_BELOW_70');

  // 4. Require Passkey step-up when > perTxLimit (865k > 500k) OR >20% spike (VNPT 265k vs 220k)
  const evnPi = await prepareBillOrCheckout({
    workspaceId: 'WS-M4-SEC',
    walletOverride: { ...wallet },
    merchantCanonical: 'EVN Điện lực',
    amountVnd: 865_000,
    nowMs: 1_700_000_000_000,
  });
  assert.equal(evnPi.allowed, true);
  assert(evnPi.intent);
  assert.equal(evnPi.intent.requiresPasskey, true);

  const withoutPasskey = await settlePaymentIntent({
    workspaceId: 'WS-M4-SEC',
    walletOverride: { ...wallet },
    intentToken: evnPi.intent.intentToken,
    passkeyVerified: false,
    nowMs: 1_700_000_050_000,
  });
  assert.equal(withoutPasskey.settled, false);
  assert.equal(withoutPasskey.code, 'PASSKEY_REQUIRED');

  // 5. Valid Passkey settles ONCE, then blocks replay
  const withPasskey = await settlePaymentIntent({
    workspaceId: 'WS-M4-SEC',
    walletOverride: { ...wallet },
    intentToken: evnPi.intent.intentToken,
    passkeyVerified: true,
    nowMs: 1_700_000_060_000,
  });
  assert.equal(withPasskey.settled, true);
  assert.equal(withPasskey.intent?.status, 'settled');

  const replay = await settlePaymentIntent({
    workspaceId: 'WS-M4-SEC',
    walletOverride: { ...wallet },
    intentToken: evnPi.intent.intentToken,
    passkeyVerified: true,
    nowMs: 1_700_000_070_000,
  });
  assert.equal(replay.settled, false);
  assert.equal(replay.code, 'TOKEN_ALREADY_USED');

  // 6. Expired token rejected
  const expPi = await prepareBillOrCheckout({
    workspaceId: 'WS-M4-SEC',
    walletOverride: { ...wallet },
    merchantCanonical: 'VNPT Internet',
    amountVnd: 265_000,
    expectedBaselineVnd: 220_000,
    nowMs: 1_700_000_000_000,
    ttlSeconds: 600,
  });
  assert(expPi.intent);
  assert.equal(expPi.intent.requiresPasskey, true); // >20% spike triggers Passkey too
  const expiredRes = await settlePaymentIntent({
    workspaceId: 'WS-M4-SEC',
    walletOverride: { ...wallet },
    intentToken: expPi.intent.intentToken,
    passkeyVerified: true,
    nowMs: 1_700_000_700_000, // > 10 minutes later
  });
  assert.equal(expiredRes.settled, false);
  assert.equal(expiredRes.code, 'TOKEN_EXPIRED');
});

test('GATE M4 VietQR & Bank Webhook (SePay/Casso): auto-reconciles FW-BILL-xxxx to PAID + Double-Entry', async () => {
  const wallet = defaultAgentWallet('WS-M4-WH', '2026-11');
  const pi = await prepareBillOrCheckout({
    workspaceId: 'WS-M4-WH',
    walletOverride: { ...wallet },
    merchantCanonical: 'VNPT Internet',
    amountVnd: 265_000,
    nowMs: 1_700_000_000_000,
  });
  assert(pi.intent);
  assert(pi.intent.vietQrPayload.startsWith('000201010212'));
  assert(pi.intent.vietQrPayload.includes(pi.intent.billCode));

  // Verify VietQR builder parity
  const built = buildVietQrEmvCoPayload({ amountVnd: 265_000, memo: pi.intent.billCode });
  assert.equal(built, pi.intent.vietQrPayload);

  const secret = 'momo-contest-webhook-secret';
  const rawBody = JSON.stringify({ content: `TT HD ${pi.intent.billCode}`, transferAmount: 265_000 });
  const sig = createHmac('sha256', secret).update(rawBody).digest('hex');

  assert.equal(verifyBankWebhookAuth({ authorization: `Apikey ${secret}` }, rawBody, secret), true);
  assert.equal(verifyBankWebhookAuth({ 'x-sepay-signature': sig }, rawBody, secret), true);
  assert.equal(verifyBankWebhookAuth({ authorization: 'Apikey wrong' }, rawBody, secret), false);

  // CON-L02: chưa có bản ghi đồng ý thì webhook bị bỏ qua; ở đây người dùng đã cho phép nguồn webhook.
  await updateDataConsents(null, 'WS-M4-WH', 'u1', ['source_webhook']);
  const beforeEvents = IN_MEMORY_LEDGER_EVENTS.length;
  const whRes = await processBankWebhook({
    payload: {
      content: `Chuyen khoan tu dong ${pi.intent.billCode}`,
      transferAmount: 265_000,
      transferType: 'in',
    },
    nowMs: 1_700_000_010_000,
  });
  assert.equal(whRes.matched, true);
  assert.equal(whRes.status, 'PAID');
  assert.equal(whRes.billCode, pi.intent.billCode);
  assert.equal(IN_MEMORY_LEDGER_EVENTS.length, beforeEvents + 1);

  // Duplicate webhook replay returns ALREADY_SETTLED and creates 0 extra ledger events
  const dupRes = await processBankWebhook({
    payload: {
      content: `Chuyen khoan tu dong ${pi.intent.billCode}`,
      transferAmount: 265_000,
    },
  });
  assert.equal(dupRes.code, 'ALREADY_SETTLED');
  assert.equal(IN_MEMORY_LEDGER_EVENTS.length, beforeEvents + 1);
});

test('GATE M4 Integration: Tools 12-13 registered, orchestrator dispatches radar & payment intent without regressions', async () => {
  assert(REACT_TOOL_DECLARATIONS.some((t) => t.name === 'forecast_financial_radar'));
  assert(REACT_TOOL_DECLARATIONS.some((t) => t.name === 'prepare_bill_or_checkout'));

  const facts = sampleM4Facts();
  const radarTurn = await runAiAgentOrchestrator({
    workspaceId: 'WS-M4',
    actorId: 'u1',
    factsPayload: facts,
    question: 'Dự báo dòng tiền, ngày cháy túi và hóa đơn sắp đến hạn',
    clockIso: '2026-11-25T18:00:00+07:00',
  });
  assert.equal(radarTurn.mode, 'forecast_radar');
  assert(radarTurn.forecastRadar);

  const payTurn = await runAiAgentOrchestrator({
    workspaceId: 'WS-M4',
    actorId: 'u1',
    factsPayload: facts,
    question: 'Thanh toán hóa đơn điện EVN sắp đến hạn bằng Ví Ủy Quyền AI',
    clockIso: '2026-11-25T18:00:00+07:00',
  });
  assert.equal(payTurn.mode, 'payment_intent');
  if (AGENT_PAYMENTS_ENABLED) {
    assert(payTurn.paymentIntent?.allowed);
    assert(payTurn.paymentIntent?.intent?.billCode.startsWith('FW-BILL-'));
  } else {
    // CON-L17: bản dự thi không phát hành lệnh thanh toán, Trợ lý giải thích và gợi ý ghi sổ sau khi tự trả.
    assert.equal(payTurn.paymentIntent?.allowed, false);
    assert.equal(payTurn.paymentIntent?.blockCode, 'PAYMENTS_OUT_OF_SCOPE');
    assert.equal(payTurn.paymentIntent?.intent, undefined);
  }

  // Raw-body exact HMAC verification check (whitespace difference in JSON breaks wrong rawBody)
  const rawFormatted = '{\n  "content": "FW-BILL-RAW1",\n  "transferAmount": 100000\n}';
  const compactBody = JSON.stringify(JSON.parse(rawFormatted));
  const hmacSig = createHmac('sha256', 'whsec_test').update(rawFormatted).digest('hex');
  assert.equal(verifyBankWebhookAuth({ 'x-sepay-signature': hmacSig }, rawFormatted, 'whsec_test'), true);
  assert.equal(verifyBankWebhookAuth({ 'x-sepay-signature': hmacSig }, compactBody, 'whsec_test'), false);
});
