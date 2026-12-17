import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzePriceSignal,
  classifyPurchaseTier,
  extractBudgetCapVnd,
  isShoppingDecisionQuery,
  pickBestPaymentPerk,
  simulatePurchaseDecision,
} from '../src/runtime/shopping-decision.ts';
import { runAiAgentOrchestrator } from '../src/runtime/ai-function-calling.ts';

function sampleShoppingFacts() {
  return {
    workspaceId: 'WS-M2',
    accounts: [
      { id: 'bank', version: 1, payload: { name: 'TPBank Chính', kind: 'bank', openingBalance: { value: '60000000', currency: 'VND' }, archived: false } },
      { id: 'wallet', version: 1, payload: { name: 'Ví MoMo', kind: 'wallet', openingBalance: { value: '8000000', currency: 'VND' }, archived: false } },
    ],
    events: [
      { id: 'inc1', version: 0, family: 'inc1', payload: { kind: 'income', accountId: 'bank', amount: { value: '38000000', currency: 'VND' }, date: '2026-11-05', category: 'Thu nhập', description: 'Lương tháng 11', posting: 'posted' } },
      { id: 'exp1', version: 0, family: 'exp1', payload: { kind: 'expense', accountId: 'bank', amount: { value: '7500000', currency: 'VND' }, date: '2026-11-10', category: 'Hóa đơn', description: 'Tiền nhà tháng 11', posting: 'posted' } },
      { id: 'exp2', version: 0, family: 'exp2', payload: { kind: 'expense', accountId: 'wallet', amount: { value: '1200000', currency: 'VND' }, date: '2026-11-18', category: 'Ăn uống', description: 'Siêu thị tuần 3', posting: 'posted' } },
    ],
    budgets: [
      { id: 'B_11', payload: { month: '2026-11', accountIds: ['bank', 'wallet'], income: '38000000', reserve: '10000000', categories: [{ category: 'Mua sắm', amount: '6000000' }] } },
    ],
    goals: [
      { id: 'G1', payload: { name: 'Mua nhà 2 tỷ', status: 'active', target: '2000000000', due: '2031-11-01', contributionSchedule: { amount: '12000000', account: 'bank', start: '2026-12-05', day: 5 } } },
    ],
    plans: [],
    allocations: [],
    links: [],
  };
}

test('M2 Unit: 3-tier classification, Sale-Ao price signal & payment perk selection', () => {
  assert.equal(classifyPurchaseTier(850_000, 'Mua bàn phím cơ 850k'), 'tier1_retail');
  assert.equal(classifyPurchaseTier(4_200_000, 'Tai nghe chống ồn Sony'), 'tier1_retail');
  assert.equal(classifyPurchaseTier(6_200_000, 'Tai nghe chống ồn Sony'), 'tier2_lifestyle_travel');
  assert.equal(classifyPurchaseTier(720_000_000, 'Mua xe ô tô Mazda CX-5'), 'tier3_major_asset');

  const goodDeal = analyzePriceSignal(3_890_000, [4_490_000, 4_550_000, 4_400_000, 4_350_000, 3_950_000]);
  assert.equal(goodDeal.verdict, 'great_deal_buy_now');

  const overpriced = analyzePriceSignal(5_200_000, [4_300_000, 4_400_000, 4_250_000, 4_350_000]);
  assert.equal(overpriced.verdict, 'overpriced_wait');

  // S10 (L-C8b): không có ưu đãi mặc định; chỉ tính ưu đãi của phương tiện người dùng đang có.
  const noPerk = pickBestPaymentPerk(4_000_000, 'Công nghệ & Âm thanh');
  assert.equal(noPerk.estimatedSavingVnd, 0);
  assert.equal(noPerk.netPriceVnd, 4_000_000);
  const ownCard = { id: 'own-card', providerName: 'Thẻ của bạn', title: 'Hoàn 5% điện tử (tối đa 300k)', categoryScope: 'Mua sắm', cashbackRate: 0.05, maxDiscountVnd: 300_000, minSpendVnd: 500_000 };
  const perk = pickBestPaymentPerk(4_000_000, 'Mua sắm điện tử', [ownCard]);
  assert.equal(perk.estimatedSavingVnd, 200_000);
  assert.equal(perk.netPriceVnd, 4_000_000 - perk.estimatedSavingVnd);
});

test('M2 Unit: simulatePurchaseDecision covers Tier 1, Tier 2 matrix + APR, Tier 3 rolling price & DTI', () => {
  const facts = sampleShoppingFacts();
  const clockIso = '2026-11-25T18:00:00+07:00';

  const t1 = simulatePurchaseDecision(facts, { title: 'Bàn phím cơ Keychron', priceVnd: 1_850_000, category: 'Mua sắm' }, { clockIso });
  assert.equal(t1.tier, 'tier1_retail');
  assert.equal(t1.options.length, 3);
  assert(t1.affordabilityScore >= 0 && t1.affordabilityScore <= 100);

  const t2 = simulatePurchaseDecision(
    facts,
    { title: 'Tai nghe Sony WH-1000XM5', priceVnd: 5_800_000, category: 'Công nghệ' },
    { clockIso, installmentMonths: 12, conversionFeePct: 3.5 },
  );
  assert.equal(t2.tier, 'tier2_lifestyle_travel');
  const inst = t2.options.find((o) => o.id === 'installment_0pct');
  assert(inst);
  assert.equal(inst.months, 12);
  assert(inst.effectiveAprPct > 0);
  assert(t2.goalDelayDays >= 0);

  const t3 = simulatePurchaseDecision(
    facts,
    { title: 'Ô tô Mazda CX-5 Deluxe', priceVnd: 749_000_000, category: 'Ô tô', query: 'Mua ô tô Mazda 749 triệu' },
    { clockIso, installmentMonths: 48, downPaymentPct: 30 },
  );
  assert.equal(t3.tier, 'tier3_major_asset');
  assert(t3.tco);
  assert(t3.tco.rollingPriceVnd > t3.priceVnd);
  assert(t3.tco.estimatedMonthlyTcoVnd > 0);
  assert(t3.tco.projectedDtiPct > 0);
});

test('M2 Integration: runAiAgentOrchestrator shopping flow, CoT Step 3 filter & goal regression check', async () => {
  const facts = sampleShoppingFacts();

  const res = await runAiAgentOrchestrator({
    workspaceId: 'WS-M2',
    factsPayload: facts,
    question: 'Tìm giúp mình tai nghe chống ồn khoảng 4 triệu đáng mua nhất, xem tháng này ví mình mua nổi không?',
    clockIso: '2026-11-25T18:00:00+07:00',
    actorId: 'u1',
  });
  assert.equal(res.mode, 'shopping_decision');
  assert(res.shoppingDecision);
  // FR-SHOP-03: tối đa 10 thẻ sản phẩm, ít nhất 2 để so sánh (trước đây cắt cứng còn 3).
  assert(res.shoppingDecision.products.length >= 2 && res.shoppingDecision.products.length <= 10);
  assert(res.toolsUsed?.includes('search_shopping_products'));
  assert(res.toolsUsed?.includes('evaluate_purchase_affordability'));

  // Step 3 edit caps price under 2.5M
  const edited = await runAiAgentOrchestrator({
    workspaceId: 'WS-M2',
    factsPayload: facts,
    question: 'Sửa bước 3: Chỉ tìm dưới 2,5 triệu',
    clockIso: '2026-11-25T18:00:00+07:00',
    actorId: 'u1',
    editStep: {
      stepNo: 3,
      instruction: 'Chỉ tìm dưới 2,5 triệu',
      baseQuestion: 'Tìm giúp mình tai nghe chống ồn khoảng 4 triệu đáng mua nhất, xem tháng này ví mình mua nổi không?',
    },
  });
  assert.equal(edited.mode, 'shopping_decision');
  assert.equal(extractBudgetCapVnd('Chỉ tìm dưới 2,5 triệu'), 2_500_000);
  assert(edited.shoppingDecision);
  assert(edited.shoppingDecision.products.every((p) => p.priceVnd <= 2_500_000));
  assert.equal(edited.thinkingMeta?.recomputedFromStep, 3);

  // Goal planning must NOT be hijacked
  assert.equal(isShoppingDecisionQuery('Lập kế hoạch mua nhà 2 tỷ trong 5 năm'), false);
  const goalRes = await runAiAgentOrchestrator({
    workspaceId: 'WS-M2',
    factsPayload: facts,
    question: 'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
    clockIso: '2026-11-25T18:00:00+07:00',
    actorId: 'u1',
  });
  assert.equal(goalRes.mode, 'goal_planning');
});
