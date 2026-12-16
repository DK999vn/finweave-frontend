import assert from 'node:assert/strict';
import test from 'node:test';
import { findMatchingEventDetailed } from '../src/runtime/ai-ledger-lookup.ts';
import { NUMERIC_MISMATCH_TEMPLATE } from '../src/runtime/ai-numeric-guard.ts';
import { computeGoalRoadmapAndWorkbook } from '../src/runtime/ai-planning-engine.ts';
import { answerPersonalLedgerQuestion } from '../src/runtime/ai-qa-engine.ts';
import { compileStructuredQuery } from '../src/runtime/ai-text-to-sql.ts';

const CLOCK = '2026-12-15T10:00:00+07:00';

const SAMPLE_FACTS = {
  workspaceId: 'WS-S2-UNIT',
  tracking: '2026-10-01',
  accounts: [{ id: 'a1', payload: { name: 'Ví MoMo', kind: 'wallet', opening: { value: '5000000' }, archived: false } }],
  events: [
    { id: 'e-inc', payload: { kind: 'income', accountId: 'a1', amount: { value: '33500000' }, date: '2026-11-05', category: 'Thu nhập', description: 'Lương', posting: 'posted' } },
    { id: 'e-old-cafe', payload: { kind: 'expense', accountId: 'a1', amount: { value: '55000' }, date: '2026-12-03', category: 'Cà phê', description: 'Highlands Coffee sáng làm việc', posting: 'posted' } },
    { id: 'e-phuc', payload: { kind: 'expense', accountId: 'a1', amount: { value: '69000' }, date: '2026-12-08', category: 'Cà phê', description: 'Phúc Long trà sữa', posting: 'posted' } },
    { id: 'e-pho', payload: { kind: 'expense', accountId: 'a1', amount: { value: '45000' }, date: '2026-12-15', category: 'Ăn uống', description: 'Ăn trưa phở bò', posting: 'posted' } },
  ],
};

test('findMatchingEventDetailed enforces date, amount penalty, category check, and no blind fallback', () => {
  const wrongMorningCafe = findMatchingEventDetailed(SAMPLE_FACTS, 'đổi danh mục khoản cafe sáng nay thành Cà phê', {
    targetCategory: 'Cà phê',
    clockIso: CLOCK,
    action: 'update',
  });
  assert.notEqual(wrongMorningCafe.status, 'matched');

  const wrongAmountDel = findMatchingEventDetailed(SAMPLE_FACTS, 'xóa khoản cà phê 25k', {
    amountVnd: 25_000,
    clockIso: CLOCK,
    action: 'delete',
  });
  assert.notEqual(wrongAmountDel.status, 'matched');

  const recentToday = findMatchingEventDetailed(SAMPLE_FACTS, 'xóa giao dịch vừa rồi', {
    clockIso: CLOCK,
    action: 'delete',
  });
  assert.equal(recentToday.status, 'matched');
  if (recentToday.status === 'matched') assert.equal(recentToday.event.id, 'e-pho');
});

test('compileStructuredQuery distinguishes recent tx listing and largest expense', () => {
  assert.equal(compileStructuredQuery('Danh sách 5 giao dịch gần đây nhất', CLOCK).intent, 'search_transactions');
  assert.equal(compileStructuredQuery('khoản nào tốn nhất tháng này', CLOCK).intent, 'largest_expense');
});

test('L-A9, L-A12, and 3-month roadmap labels match S2 contract', async () => {
  assert.doesNotMatch(NUMERIC_MISMATCH_TEMPLATE, /không khớp dữ liệu sổ cái|đã được ẩn/i);

  const qa = await answerPersonalLedgerQuestion({
    tx: null,
    workspaceId: 'WS-S2-UNIT',
    clockIso: CLOCK,
    question: 'tháng này ăn uống hết bao nhiêu',
    factsPayload: SAMPLE_FACTS,
  });
  assert.match(qa.sqlResult?.sql ?? '', /category|Ăn uống/i);
  assert.notEqual(qa.sqlResult?.executionMs, 1);

  const sim = computeGoalRoadmapAndWorkbook('làm sao tiết kiệm 5 triệu trong 3 tháng', SAMPLE_FACTS, CLOCK);
  const labels = sim.roadmap.milestones.map((m) => m.label).join('\n');
  assert.match(labels, /Tháng 1/);
  assert.match(labels, /Tháng 2/);
  assert.match(labels, /Tháng 3/);
});
