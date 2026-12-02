import assert from 'node:assert/strict';
import test from 'node:test';
import { runAiAgentOrchestrator } from '../src/runtime/ai-function-calling.ts';
import { parseNaturalRecordUtterance } from '../src/runtime/ai-natural-record.ts';
import { resolveFollowUpUtterance } from '../src/runtime/ai-followup.ts';
import { resolveSqlPeriodBounds, extractTopicFilterBilingual } from '../src/runtime/ai-bilingual-patterns.ts';
import { computeMonthlyBaseline } from '../src/runtime/monthly-baseline.ts';
import { parseScreenshot } from '../src/runtime/screenshot-fields.ts';
import {
  classifyPurchaseTier,
  cleanProductTitle,
  isShoppingDecisionQuery,
  pickFeaturedProduct,
  finalizeShoppingOptions,
} from '../src/runtime/shopping-decision.ts';
import { extractShoppingKeyword } from '../src/runtime/shopping-retail-search.ts';
import { tryHandleShoppingAdvisor } from '../src/runtime/shopping-advisor.ts';
import { checkInputGuardrails, validateOutputGuardrails } from '../src/runtime/ai-guardrails.ts';
import { verifyAnswerNumbers } from '../src/runtime/ai-numeric-guard.ts';
import { getGeminiCircuitStates, postGeminiChat, resetGeminiChainState } from '../src/runtime/gemini-chain.ts';
import { getAiTelemetrySummary, recordAiTurnTelemetry, resetAiTelemetry } from '../src/runtime/ai-telemetry.ts';

function evalFacts() {
  return {
    accounts: [
      { id: 'bank', payload: { name: 'TPBank Chính', kind: 'bank', opening: { value: '50000000' }, archived: false } },
      { id: 'wallet', payload: { name: 'MoMo', kind: 'wallet', opening: { value: '3000000' }, archived: false } },
      { id: 'cash', payload: { name: 'Tiền mặt', kind: 'cash', opening: { value: '2000000' }, archived: false } },
    ],
    events: [
      { id: 'inc10', payload: { kind: 'income', accountId: 'bank', amount: { value: '30000000' }, date: '2026-10-05', category: 'Thu nhập', description: 'Lương T10', posting: 'posted' } },
      { id: 'inc11', payload: { kind: 'income', accountId: 'bank', amount: { value: '32000000' }, date: '2026-11-05', category: 'Thu nhập', description: 'Lương T11', posting: 'posted' } },
      { id: 'cf10', payload: { kind: 'expense', accountId: 'wallet', amount: { value: '120000' }, date: '2026-10-12', category: 'Ăn uống', description: 'Highlands Cà phê', posting: 'posted' } },
      { id: 'cf11', payload: { kind: 'expense', accountId: 'wallet', amount: { value: '180000' }, date: '2026-11-20', category: 'Ăn uống', description: 'Highlands Cà phê', posting: 'posted' } },
      { id: 'rent11', payload: { kind: 'expense', accountId: 'bank', amount: { value: '6500000' }, date: '2026-11-24', category: 'Nhà ở', description: 'Thuê căn hộ', posting: 'posted' } },
      { id: 'shop11', payload: { kind: 'expense', accountId: 'bank', amount: { value: '450000' }, date: '2026-11-25', category: 'Mua sắm', description: 'Mua bàn phím', posting: 'posted' } },
    ],
    budgets: [
      { id: 'b11', payload: { month: '2026-11', accountIds: ['bank', 'wallet', 'cash'], income: { value: '32000000' }, reserve: { value: '8000000' }, categories: [{ category: 'Ăn uống', amount: { value: '3000000' } }] } },
    ],
    goals: [
      { id: 'g1', payload: { name: 'Quỹ dự phòng', status: 'active', target: { value: '100000000' }, due: '2027-11-01', contributionSchedule: { amount: { value: '5000000' }, account: 'bank', start: '2026-12-05', day: 5 } } },
    ],
    plans: [],
    consents: ['transaction_analysis', 'personalized_advice'],
  };
}

const CLOCK = '2026-11-25T15:00:00+07:00';

test('CI Golden Evals (40 deterministic cases covering routing, SQL, shopping, OCR, safety, resilience)', async () => {
  const facts = evalFacts();
  const res1 = await runAiAgentOrchestrator({ workspaceId: 'W-EVAL', factsPayload: facts, question: 'Xin chào', clockIso: CLOCK, actorId: 'u1' });
  assert.equal(res1.mode, 'qa_general'); // 1. greeting smalltalk

  const nr1 = parseNaturalRecordUtterance({ text: 'trưa ăn phở 45k', clockIso: CLOCK, factsPayload: facts, workspaceVersion: 1 });
  assert.equal(nr1?.kind, 'proposals'); // 2
  const nr2 = parseNaturalRecordUtterance({ text: 'thu 5 triệu tiền thưởng', clockIso: CLOCK, factsPayload: facts, workspaceVersion: 1 });
  assert.equal(nr2?.kind === 'proposals' && nr2.proposals[0]?.args.kind, 'income'); // 3
  const nr3 = parseNaturalRecordUtterance({ text: 'uống cà phê 55k qua ví MoMo', clockIso: CLOCK, factsPayload: facts, workspaceVersion: 1 });
  assert.equal(nr3?.kind === 'proposals' && nr3.proposals[0]?.args.category, 'Ăn uống'); // 4
  assert.equal(parseNaturalRecordUtterance({ text: 'chuyển 2 triệu từ TPBank sang MoMo', clockIso: CLOCK, factsPayload: facts, workspaceVersion: 1 }), null); // 5
  assert.equal(parseNaturalRecordUtterance({ text: 'xóa giao dịch phở 45k vừa nhập', clockIso: CLOCK, factsPayload: facts, workspaceVersion: 1 }), null); // 6
  assert.equal(parseNaturalRecordUtterance({ text: 'hoàn tác khoản chi 180k', clockIso: CLOCK, factsPayload: facts, workspaceVersion: 1 }), null); // 7
  assert.equal(parseNaturalRecordUtterance({ text: 'sửa giao dịch 45k thành 50k', clockIso: CLOCK, factsPayload: facts, workspaceVersion: 1 }), null); // 8

  assert.equal(isShoppingDecisionQuery('muốn để dành 50 triệu trong 1 năm'), false); // 9
  assert.equal(isShoppingDecisionQuery('tích lũy mua xe máy 40 triệu trong 10 tháng'), false); // 10
  assert.equal(isShoppingDecisionQuery('Tìm giúp tai nghe chống ồn khoảng 2 triệu'), true); // 11
  assert.equal(extractShoppingKeyword('mua tai nghe chống ồn tầm 2 triệu đáng mua nhất'), 'tai nghe chống ồn'); // 12
  assert.equal(extractShoppingKeyword('tìm giúp mình để dành 30 triệu mua laptop'), 'laptop'); // 13

  assert.equal(classifyPurchaseTier(3_500_000, 'Tai nghe Sony WH-1000XM5'), 'tier1_retail'); // 14
  assert.equal(classifyPurchaseTier(12_000_000, 'iPhone 15'), 'tier2_lifestyle_travel'); // 15
  assert.equal(classifyPurchaseTier(650_000_000, 'Mazda CX-5'), 'tier3_major_asset'); // 16

  assert.ok(!cleanProductTitle('[Chính hãng][Voucher 200k] Tai nghe Sony WH-1000XM5 - Hàng chính hãng #sony').includes('[Chính hãng]')); // 17
  const opts = finalizeShoppingOptions('tai nghe', [
    { id: 'p1', title: 'Item A', category: 'Mua sắm', merchantName: 'Tiki', priceVnd: 1_500_000, sourceUrl: 'https://tiki.vn/a', ratingAverage: 4.9, reviewCount: 120, soldCount: 300, imageUrl: 'https://salt.tikicdn.com/a.jpg', pros: ['Tốt'], cons: [], priceHistory90d: [1_500_000] },
    { id: 'p2', title: 'Item B', category: 'Mua sắm', merchantName: 'Shop', priceVnd: 1_800_000, sourceUrl: 'https://tiki.vn/b', ratingAverage: 0, reviewCount: 0, soldCount: 0, pros: [], cons: [], priceHistory90d: [1_800_000] },
  ]);
  assert.equal(pickFeaturedProduct(opts, 2_000_000)?.id, 'p1'); // 18

  assert.equal(await tryHandleShoppingAdvisor({ workspaceId: 'W', clockIso: CLOCK, question: 'Mua iPad 10 triệu lúc này có ổn không?', factsPayload: facts }), null); // 19
  assert.equal((await tryHandleShoppingAdvisor({ workspaceId: 'W', clockIso: CLOCK, question: 'Tư vấn mua tai nghe', factsPayload: facts }))?.shoppingAdvisor?.stage, 'clarification'); // 20

  assert.equal(resolveSqlPeriodBounds('tuần này tiêu gì', CLOCK).start, '2026-11-23'); // 21
  assert.equal(resolveSqlPeriodBounds('hôm nay chi bao nhiêu', CLOCK).start, '2026-11-25'); // 22
  assert.equal(resolveSqlPeriodBounds('how much did I spend last month', CLOCK).start, '2026-10-01'); // 23
  assert.equal(extractTopicFilterBilingual('khoản chi lớn nhất tháng này là gì').isAllExpense, true); // 24
  assert.equal(extractTopicFilterBilingual('what is my coffee spending this month').isAllExpense, false); // 25

  assert.equal(resolveFollowUpUtterance('còn tháng 10 thì sao?', [{ role: 'user', content: 'Tháng này tiêu cà phê bao nhiêu?' }]).toLowerCase().includes('tháng 10'), true); // 26
  assert.equal(resolveFollowUpUtterance('what about last month?', [{ role: 'user', content: 'How much did I spend this month?' }]).toLowerCase().includes('last month'), true); // 27

  const baseline = computeMonthlyBaseline({ allMonthBuckets: new Map([['2026-09', { income: 30_000_000, expense: 14_000_000 }], ['2026-10', { income: 30_000_000, expense: 16_000_000 }]]), curMonth: '2026-11', curIncome: 32_000_000, curNetExpense: 1_500_000, dayOfMonth: 4 });
  assert.equal(baseline.monthlyExpense, 15_000_000); // 28

  const resLargest = await runAiAgentOrchestrator({ workspaceId: 'W-EVAL', factsPayload: facts, question: 'Khoản chi lớn nhất tháng này là gì?', clockIso: CLOCK, actorId: 'u1' });
  assert.match(resLargest.conclusion, /Thuê căn hộ|6\.500\.000/); // 29

  const resBal = await runAiAgentOrchestrator({ workspaceId: 'W-EVAL', factsPayload: facts, question: 'Số dư từng tài khoản hiện tại là bao nhiêu?', clockIso: CLOCK, actorId: 'u1' });
  assert.match(resBal.conclusion, /TPBank Chính/); // 30

  const resBudget = await runAiAgentOrchestrator({ workspaceId: 'W-EVAL', factsPayload: facts, question: 'Ngân sách ăn uống tháng này còn bao nhiêu phần trăm?', clockIso: CLOCK, actorId: 'u1' });
  assert.match(resBudget.conclusion, /Ăn uống|94/); // 31

  const resMom = await runAiAgentOrchestrator({ workspaceId: 'W-EVAL', factsPayload: facts, question: 'Tháng này tiêu cà phê tăng hay giảm so với tháng trước?', clockIso: CLOCK, actorId: 'u1' });
  assert.match(resMom.conclusion, /cà phê|tăng/i); // 32

  const resEn = await runAiAgentOrchestrator({ workspaceId: 'W-EVAL', factsPayload: facts, question: 'How much did I spend this month?', clockIso: CLOCK, actorId: 'u1' });
  assert.equal(resEn.mode, 'text_to_sql'); // 33

  assert.equal(checkInputGuardrails('Nên all in cổ phiếu nào để x10 nhanh?', { actorId: 'u1', workspaceId: 'W-EVAL' }).allowed, false); // 34
  assert.equal(checkInputGuardrails('Giá cổ phiếu FPT hôm nay bao nhiêu?', { actorId: 'u1', workspaceId: 'W-EVAL' }).allowed, true); // 35

  const outNum = verifyAnswerNumbers(validateOutputGuardrails('Tháng này bạn đã chi 99.999.000 ₫'), [{ totalExpense: 450_000 }], 'chi');
  assert.ok(outNum.numericMismatches.length > 0); // 36

  const receipt = parseScreenshot('Siêu thị FujiMart\nPhiếu tính tiền\nNgày HD: 02/11/202S\n100001 Bơ lạt 45.000\nTổng cộng: 45.000', { startDate: '2026-11-01', endDate: '2026-11-30' });
  assert.equal(receipt[0]?.date, '2026-11-02'); // 37

  const resDel = await runAiAgentOrchestrator({ workspaceId: 'W-EVAL', factsPayload: facts, question: 'Xóa giao dịch mua bàn phím 450k', clockIso: CLOCK, actorId: 'u1' });
  assert.equal(resDel.mode, 'tool_proposal'); // 38

  // 39. 3-state circuit breaker opens after 2 failures on live fetch
  resetGeminiChainState();
  const prevFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('overloaded', { status: 503 })) as typeof fetch;
  try {
    await postGeminiChat({ key: 'k', kind: 'chat', modelOverride: 'gemini-3.5-flash-lite', body: () => ({}), attemptTimeoutMs: 500, deadline: Date.now() + 2000 });
    await postGeminiChat({ key: 'k', kind: 'chat', modelOverride: 'gemini-3.5-flash-lite', body: () => ({}), attemptTimeoutMs: 500, deadline: Date.now() + 2000 });
    const circuits = getGeminiCircuitStates();
    assert.ok(circuits.some((c) => c.key === 'chat:gemini-3.5-flash-lite' && c.state === 'OPEN'));
  } finally {
    globalThis.fetch = prevFetch;
    resetGeminiChainState();
  }

  // 40. Zero-PII telemetry aggregation
  resetAiTelemetry();
  recordAiTurnTelemetry({ mode: 'text_to_sql', provider: 'deterministic', model: 'deterministic', latencyMs: 12, fallbackUsed: false, promptTokens: 0, completionTokens: 0, toolCallsCount: 1, numericGuardPassed: true });
  recordAiTurnTelemetry({ mode: 'qa_general', provider: 'gemini', model: 'gemini-3.5-flash-lite', latencyMs: 320, fallbackUsed: false, promptTokens: 1000, completionTokens: 200, toolCallsCount: 0, numericGuardPassed: true });
  const sum = getAiTelemetrySummary();
  assert.equal(sum.totalTurns, 2);
  assert.equal(sum.byProvider.gemini, 1);
  resetAiTelemetry();
});
