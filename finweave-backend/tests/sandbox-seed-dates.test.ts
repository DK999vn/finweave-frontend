import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSandboxSeedEvents } from '../src/runtime/sandbox.ts';
import { computeProactiveBriefing } from '../src/runtime/ai-briefing.ts';

// 01/12/2026 08:00 giờ Việt Nam = 01:00 UTC.
const DEC_1 = Date.UTC(2026, 11, 1, 1, 0, 0);
const DEC_2 = Date.UTC(2026, 11, 2, 1, 0, 0);
const DEC_20 = Date.UTC(2026, 11, 20, 1, 0, 0);

function monthSum(events: ReturnType<typeof buildSandboxSeedEvents>, month: string, category: string) {
  return events.filter((e) => e.date.startsWith(month) && e.category === category && e.kind === 'expense').reduce((s, e) => s + Number(e.amount), 0);
}

test('sandbox seed: the current month has food, coffee and salary even on the 1st, and nothing in the future', () => {
  const events = buildSandboxSeedEvents(DEC_1, 'bank', 'wallet');
  assert.equal(new Set(events.map((e) => e.id)).size, events.length, 'event ids must be unique');
  assert(events.every((e) => e.date <= '2026-12-01'), 'no future-dated transactions');
  assert(monthSum(events, '2026-12', 'Ăn uống') > 0);
  assert(monthSum(events, '2026-12', 'Cà phê') > 0);
  assert(events.some((e) => e.date.startsWith('2026-12') && e.category === 'Thu nhập'));
  assert(events.some((e) => e.id === 'MM-FJM-01' && e.date.startsWith('2026-12')), 'receipt lines point at MM-FJM-01');
  // Hai tháng trước có đủ một tháng chi tiêu để so sánh tăng/giảm.
  assert(monthSum(events, '2026-11', 'Ăn uống') > monthSum(events, '2026-12', 'Ăn uống'));
  assert(monthSum(events, '2026-10', 'Cà phê') > 0);
  assert.equal(events.filter((e) => e.date.startsWith('2026-11') && e.desc.includes('EVN')).length, 1);
});

test('sandbox seed: mid-month includes everything up to today', () => {
  const events = buildSandboxSeedEvents(DEC_20, 'bank', 'wallet');
  assert(events.every((e) => e.date <= '2026-12-20'));
  const dec = events.filter((e) => e.date.startsWith('2026-12'));
  assert(dec.some((e) => e.desc.includes('Netflix')));
  assert(!dec.some((e) => e.desc.includes('Bún chả')), 'day-22 item is not created before day 22');
  // Tổng chi ví điện tử không vượt số dư mở ví (8,5 triệu) trong 3 tháng.
  const walletOut = events.filter((e) => e.accountId === 'wallet').reduce((s, e) => s + Number(e.amount), 0);
  assert(walletOut < 8_500_000);
});

test('sandbox seed on Dec 2 keeps daily spend healthy and triggers VNPT +13.6% Radar alert', () => {
  const events = buildSandboxSeedEvents(DEC_2, 'bank', 'wallet');
  const dec2Spend = events.filter((e) => e.date === '2026-12-02' && e.kind === 'expense').reduce((s, e) => s + Number(e.amount), 0);
  assert.equal(dec2Spend, 211_000);
  assert.equal(monthSum(events, '2026-12', 'Ăn uống'), 152_000);
  assert.equal(monthSum(events, '2026-11', 'Ăn uống'), 1_085_000);
  assert.equal(monthSum(events, '2026-10', 'Ăn uống'), 1_150_000);

  const facts = {
    accounts: [
      { id: 'bank', payload: { kind: 'bank', opening: { value: '35000000' }, archived: false } },
      { id: 'wallet', payload: { kind: 'wallet', opening: { value: '8500000' }, archived: false } },
    ],
    events: events.map((e) => ({
      id: e.id,
      payload: { kind: e.kind, accountId: e.accountId, amount: { value: e.amount }, date: e.date, category: e.category, description: e.desc, posting: 'posted' },
    })),
    budgets: [],
    goals: [],
    plans: [],
  };
  const b = computeProactiveBriefing(facts, '2026-12-02T10:00:00+07:00');
  assert(b.priceCreepAlerts.some((a) => /vnpt/i.test(a.merchant) && Math.round(a.increasePct) >= 13), 'VNPT +13.6% alert must fire on Dec 2');
  assert(b.upcomingBills30d.some((u) => /evn/i.test(u.merchant)), 'EVN upcoming bill must appear on Dec 2');
});
