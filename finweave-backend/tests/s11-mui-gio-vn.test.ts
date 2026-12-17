import assert from 'node:assert/strict';
import test from 'node:test';
import { computeProactiveBriefing } from '../src/runtime/ai-briefing.ts';

// 02:30 ngày 17/12 giờ Việt Nam là 19:30 ngày 16/12 giờ UTC. Khoản ghi lúc đó mang ngày 17/12 (ngày Việt Nam).
const NIGHT_UTC = '2026-12-16T19:30:00.000Z';

const facts = {
  workspaceId: 'WS-TZ',
  accounts: [
    { id: 'bank', version: 1, payload: { name: 'Ngân hàng', kind: 'bank', openingBalance: { value: '1000000', currency: 'VND' }, archived: false } },
  ],
  events: [
    { id: 'pho', version: 0, family: 'pho', payload: { kind: 'expense', accountId: 'bank', amount: { value: '45000', currency: 'VND' }, date: '2026-12-17', category: 'Ăn uống', description: 'Phở', posting: 'posted' } },
  ],
  budgets: [],
  goals: [],
  plans: [],
};

test('Tiền hiện có trừ khoản vừa ghi trong khoảng 0–7 giờ sáng giờ Việt Nam (FR-REC-03 chạy ban đêm)', () => {
  const b = computeProactiveBriefing(facts, NIGHT_UTC);
  assert.equal(b.asOfDate, '2026-12-17');
  assert.equal(Number(b.availableCashVnd), 955_000);
});

test('Đồng hồ có múi giờ +07:00 cho cùng kết quả', () => {
  const b = computeProactiveBriefing(facts, '2026-12-17T02:30:00+07:00');
  assert.equal(b.asOfDate, '2026-12-17');
  assert.equal(Number(b.availableCashVnd), 955_000);
});
