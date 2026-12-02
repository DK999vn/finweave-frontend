import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSandboxSeedEvents } from '../src/runtime/sandbox.ts';

// 01/12/2026 08:00 giờ Việt Nam = 01:00 UTC.
const DEC_1 = Date.UTC(2026, 11, 1, 1, 0, 0);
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
