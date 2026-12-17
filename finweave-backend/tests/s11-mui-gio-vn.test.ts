import assert from 'node:assert/strict';
import test from 'node:test';
import { computeProactiveBriefing } from '../src/runtime/ai-briefing.ts';
import { runAiAgentOrchestrator } from '../src/runtime/ai-function-calling.ts';
import { detectOutlierAndQualityIssues } from '../src/runtime/data-hygiene.ts';
import { vnTodayIso } from '../src/runtime/vn-date.ts';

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

// #52: "hoàn tác giao dịch phở hôm nay" lúc 02:30 sáng. Ngày "hôm nay" từng cắt từ giờ UTC nên ra 16/12 và báo không có giao dịch.
test('#52: "hoàn tác giao dịch phở hôm nay" lúc 02:30 sáng đề xuất hoàn tác đúng khoản phở', async () => {
  const full = { ...facts, allocations: [], links: [], holdings: [], movements: [], quotes: [], quoteBasis: [], sources: [], history: [], lines: [] };
  const r = await runAiAgentOrchestrator({
    tx: null as any,
    workspaceId: 'WS-TZ',
    actorId: 'U1',
    clockIso: NIGHT_UTC,
    question: 'hoàn tác giao dịch phở hôm nay',
    factsPayload: full,
    allowGemini: false,
  } as any);
  const del = (r.toolCalls ?? []).find((t: any) => t.name === 'delete_transaction');
  assert.ok(del, `Không có thẻ hoàn tác (mode=${r.mode}): ${String(r.narrative).slice(0, 160)}`);
  assert.equal(del.args.eventId, 'pho');
});

test('Quét chất lượng sổ lúc 02:30 sáng không coi khoản ghi hôm nay là "ở tương lai"', () => {
  const pho = { id: 'pho', date: '2026-12-17', kind: 'expense', amountVnd: 45_000, category: 'Ăn uống', description: 'Phở', posting: 'posted' };
  const res = detectOutlierAndQualityIssues([pho], { clockIso: NIGHT_UTC });
  assert.equal(res.issues.filter((i) => i.id === 'iss_future_pho').length, 0);
  // Khoản thật sự ở ngày mai (18/12) vẫn bị gắn cờ.
  const later = detectOutlierAndQualityIssues([{ ...pho, id: 'later', date: '2026-12-18' }], { clockIso: NIGHT_UTC });
  assert.equal(later.issues.filter((i) => i.id === 'iss_future_later').length, 1);
});

test('Ngày Việt Nam: 23:59 và 00:00 giờ Việt Nam ở hai ngày khác nhau', () => {
  assert.equal(vnTodayIso('2026-12-16T16:59:59.000Z'), '2026-12-16');
  assert.equal(vnTodayIso('2026-12-16T17:00:00.000Z'), '2026-12-17');
  assert.equal(vnTodayIso('2026-12-17T00:00:00+07:00'), '2026-12-17');
});
