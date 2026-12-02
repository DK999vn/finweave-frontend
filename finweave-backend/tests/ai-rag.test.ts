import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeEffectiveInstallmentApr,
  computeVnPersonalIncomeTax,
  hybridRetrieveMemory,
  indexWorkspaceMemory,
  loadKnowledgeBaseChunks,
  searchKnowledgeBase,
  type ReceiptLineItemInput,
} from '../src/runtime/ai-rag.ts';
import { REACT_TOOL_DECLARATIONS, runAiAgentOrchestrator } from '../src/runtime/ai-function-calling.ts';

function sampleRagFacts() {
  return {
    workspaceId: 'WS-M3-RAG',
    accounts: [
      { id: 'bank', version: 1, payload: { name: 'TPBank Chính', kind: 'bank', openingBalance: { value: '50000000', currency: 'VND' }, archived: false } },
      { id: 'wallet', version: 1, payload: { name: 'Ví MoMo', kind: 'wallet', openingBalance: { value: '5000000', currency: 'VND' }, archived: false } },
    ],
    events: [
      { id: 'ev-inc', version: 0, family: 'ev-inc', payload: { kind: 'income', accountId: 'bank', amount: { value: '30000000', currency: 'VND' }, date: '2026-11-05', category: 'Thu nhập', description: 'Lương tháng 11', posting: 'posted' } },
      { id: 'ev-fjm', version: 0, family: 'ev-fjm', payload: { kind: 'expense', accountId: 'wallet', amount: { value: '106500', currency: 'VND' }, date: '2026-11-21', category: 'Ăn uống', description: 'Siêu thị FujiMart (VnPay) 6 món', posting: 'posted' } },
      { id: 'ev-hl', version: 0, family: 'ev-hl', payload: { kind: 'expense', accountId: 'wallet', amount: { value: '65000', currency: 'VND' }, date: '2026-11-12', category: 'Ăn uống', description: 'Highlands Coffee sáng', posting: 'posted' } },
      { id: 'ev-pl', version: 0, family: 'ev-pl', payload: { kind: 'expense', accountId: 'wallet', amount: { value: '55000', currency: 'VND' }, date: '2026-11-18', category: 'Ăn uống', description: 'Phúc Long trà sữa', posting: 'posted' } },
      { id: 'ev-rent', version: 0, family: 'ev-rent', payload: { kind: 'expense', accountId: 'bank', amount: { value: '6500000', currency: 'VND' }, date: '2026-11-06', category: 'Hóa đơn', description: 'Tiền nhà tháng 11', posting: 'posted' } },
      { id: 'ev-med', version: 0, family: 'ev-med', payload: { kind: 'expense', accountId: 'wallet', amount: { value: '280000', currency: 'VND' }, date: '2026-11-19', category: 'Sức khỏe', description: 'Nhà thuốc Long Châu mua vitamin & thuốc cảm', posting: 'posted' } },
    ],
    budgets: [],
    goals: [],
    plans: [],
    allocations: [],
    links: [],
  };
}

const sampleLineItems: ReceiptLineItemInput[] = [
  { id: 'li-1', eventId: 'ev-fjm', itemName: 'Lavie+Kiềm Nước khoáng chai 5L', normalizedItem: 'lavie nước khoáng', category: 'Ăn uống', lineTotalVnd: 22_000, date: '2026-11-21', merchantName: 'FujiMart' },
  { id: 'li-2', eventId: 'ev-fjm', itemName: 'Vietcoco Nước dừa tươi hộp 330ml', normalizedItem: 'vietcoco nước dừa tươi', category: 'Ăn uống', lineTotalVnd: 14_500, date: '2026-11-21', merchantName: 'FujiMart' },
  { id: 'li-3', eventId: 'ev-fjm', itemName: 'FJM Trà thái', normalizedItem: 'fjm trà thái', category: 'Ăn uống', lineTotalVnd: 18_000, date: '2026-11-21', merchantName: 'FujiMart' },
  { id: 'li-4', eventId: 'ev-fjm', itemName: 'COOL AIR KCS bạc hà khuynh diệp', normalizedItem: 'cool air bạc hà', category: 'Ăn uống', lineTotalVnd: 12_000, date: '2026-11-21', merchantName: 'FujiMart' },
  { id: 'li-5', eventId: 'ev-fjm', itemName: 'FJM Trà bí đao sương sáo hạt chia', normalizedItem: 'fjm trà bí đao', category: 'Ăn uống', lineTotalVnd: 16_000, date: '2026-11-21', merchantName: 'FujiMart' },
  { id: 'li-6', eventId: 'ev-fjm', itemName: 'Bánh quy nhân socola', normalizedItem: 'bánh quy socola', category: 'Ăn uống', lineTotalVnd: 24_000, date: '2026-11-21', merchantName: 'FujiMart' },
];

test('GATE M3 Eval 1: Semantic beverage discovery matches line-items & events with 0 VND aggregation error', async () => {
  const facts = sampleRagFacts();
  const res = await hybridRetrieveMemory({
    workspaceId: 'WS-M3-RAG',
    factsPayload: facts,
    query: 'Dạo này mình hay mua đồ uống giải khát gì nhất và tốn bao nhiêu?',
    receiptLineItems: sampleLineItems,
  });

  const labels = res.hits.map((h) => h.label);
  assert(labels.some((l) => l.includes('Trà thái')));
  assert(labels.some((l) => l.includes('Nước dừa')));
  assert(labels.some((l) => l.includes('Highlands Coffee')));
  assert(!labels.some((l) => l.includes('Bánh quy')));
  assert(!labels.some((l) => l.includes('Tiền nhà')));
  assert(!labels.some((l) => l.includes('FujiMart (VnPay) 6 món')), 'Parent receipt event must not double-count child line items');

  // Exact sum: 22,000 + 14,500 + 18,000 + 16,000 + 65,000 + 55,000 = 190,500 VND (0 VND error)
  assert.equal(res.aggregation.totalAmountVnd, 190_500);

  const healthRes = await hybridRetrieveMemory({
    workspaceId: 'WS-M3-RAG',
    factsPayload: facts,
    query: 'Các khoản chi chăm sóc sức khỏe gần đây?',
    receiptLineItems: sampleLineItems,
  });
  assert.equal(healthRes.aggregation.totalAmountVnd, 280_000);
});

test('GATE M3 Eval 2: Knowledge Base RAG cites official VN docs for APR trap & Personal Income Tax', async () => {
  const kbChunks = await loadKnowledgeBaseChunks();
  assert(kbChunks.length >= 10, 'Expected 5 VN knowledge docs parsed into chunks');

  assert.equal(computeEffectiveInstallmentApr(5, 6).effectiveAprPct, 17.14);
  const pit = computeVnPersonalIncomeTax(30_000_000, 1);
  assert.equal(pit.insuranceVnd, 3_150_000);
  assert.equal(pit.taxableIncomeVnd, 5_150_000);
  assert.equal(pit.taxPayableVnd, 257_500);
  // Spans three brackets (insurance capped at 46,8tr): 10tr x 5% + 20tr x 10% + 3,254tr x 20%.
  assert.equal(computeVnPersonalIncomeTax(60_000_000, 1).taxableIncomeVnd, 33_254_000);
  assert.equal(computeVnPersonalIncomeTax(60_000_000, 1).taxPayableVnd, 3_150_800);
  assert.equal(pit.netMonthlyVnd, 26_592_500);

  const facts = sampleRagFacts();
  const aprRes = await runAiAgentOrchestrator({
    workspaceId: 'WS-M3-RAG',
    actorId: 'u1',
    factsPayload: facts,
    question: 'Trả góp 0% nhưng thu phí chuyển đổi 5% trong 6 tháng thì lãi thực là bao nhiêu?',
    clockIso: '2026-11-25T18:00:00+07:00',
  });
  assert.equal(aprRes.mode, 'rag_knowledge');
  assert(aprRes.citations?.some((c) => c.sourceType === 'knowledge_base' && c.docId === 'installment-apr-trap'));
  assert(aprRes.narrative.includes('17,14%'));

  const taxRes = await runAiAgentOrchestrator({
    workspaceId: 'WS-M3-RAG',
    actorId: 'u1',
    factsPayload: facts,
    question: 'Thuế TNCN khi lương 30 triệu với 1 người phụ thuộc?',
    clockIso: '2026-11-25T18:00:00+07:00',
  });
  assert.equal(taxRes.mode, 'rag_knowledge');
  assert(taxRes.citations?.some((c) => c.sourceType === 'knowledge_base' && c.docId === 'vn-personal-income-tax'));
  assert(taxRes.narrative.includes('257.500'));
  assert(taxRes.narrative.includes('26.592.500'));

  const dec13Hits = await searchKnowledgeBase('Nghị định 13 bảo vệ dữ liệu cá nhân');
  assert(dec13Hits.some((h) => h.docId === 'data-privacy-decree-13'));
});

test('GATE M3 Eval 3: Zero PII stored in memory_chunks & Tools 10-11 registered without hijacking other modes', async () => {
  const dirtyFacts = sampleRagFacts();
  dirtyFacts.events.push({
    id: 'ev-pii',
    version: 0,
    family: 'ev-pii',
    payload: {
      kind: 'expense',
      accountId: 'wallet',
      amount: { value: '150000', currency: 'VND' },
      date: '2026-11-22',
      category: 'Khác',
      description: 'Chuyển cho Nguyen Van Minh 0912345678 email khachhang@example.com STK 012345678901 CCCD 001203004567',
      posting: 'posted',
    },
  });

  const indexed = await indexWorkspaceMemory({
    workspaceId: 'WS-M3-RAG',
    factsPayload: dirtyFacts,
    sensitiveNames: ['Nguyen Van Minh'],
  });
  assert(indexed.totalPiiRedacted >= 4);

  const serializedAll = indexed.chunks.map((c) => `${c.contentText} ${JSON.stringify(c.metadata)}`).join('\n');
  assert(!serializedAll.includes('0912345678'), 'Phone number must be redacted');
  assert(!serializedAll.includes('khachhang@example.com'), 'Email must be redacted');
  assert(!serializedAll.includes('012345678901'), 'Bank account number must be redacted');
  assert(!serializedAll.includes('001203004567'), 'Citizen ID must be redacted');
  assert(!serializedAll.includes('Nguyen Van Minh'), 'Personal name must be redacted');

  assert(REACT_TOOL_DECLARATIONS.some((t) => t.name === 'semantic_search_memory'));
  assert(REACT_TOOL_DECLARATIONS.some((t) => t.name === 'search_knowledge_base'));

  const goalRes = await runAiAgentOrchestrator({
    workspaceId: 'WS-M3-RAG',
    actorId: 'u1',
    factsPayload: sampleRagFacts(),
    question: 'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
    clockIso: '2026-11-25T18:00:00+07:00',
  });
  assert.equal(goalRes.mode, 'goal_planning');
});
