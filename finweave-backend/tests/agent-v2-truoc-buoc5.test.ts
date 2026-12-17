// Lỗi tìm thấy trước bước 5 (17/12/2026): "tiết kiệm được bao nhiêu tháng này" và kế hoạch tiết kiệm ngắn hạn.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newArtifacts } from '../src/runtime/agent-v2/artifacts.ts';
import { runTool, type ToolEnv } from '../src/runtime/agent-v2/tools.ts';
import { AGENT_SYSTEM_PROMPT } from '../src/runtime/agent-v2/prompt.ts';

const CLOCK = '2026-12-17T03:00:00.000Z'; // 10:00 ngày 17/12/2026 giờ Việt Nam
const ev = (id: string, date: string, kind: string, amount: number, category: string, description: string, accountId = 'acc-bank') => ({
  id,
  payload: { kind, amount: { value: String(amount), currency: 'VND' }, date, category, description, accountId, posting: 'posted' },
});
const FACTS = {
  workspaceId: 'ws-test',
  accounts: [
    { id: 'acc-bank', payload: { name: 'Techcombank Chính', kind: 'bank', opening: { value: '50000000' } } },
    { id: 'acc-momo', payload: { name: 'Ví MoMo Demo', kind: 'ewallet', opening: { value: '1000000' } } },
  ],
  events: [
    ev('s1', '2026-11-05', 'income', 32_000_000, 'Thu nhập', 'Lương · Công ty TechCorp'),
    ev('t1', '2026-11-08', 'income', 15_000, 'Thu nhập', 'Hoàn tiền ví'),
    ev('n1', '2026-11-10', 'expense', 9_885_000, 'Nhà ở', 'Tiền thuê và sinh hoạt tháng 11'),
    ev('s2', '2026-12-05', 'income', 33_500_000, 'Thu nhập', 'Lương · Công ty TechCorp'),
    ev('t2', '2026-12-06', 'income', 15_000, 'Thu nhập', 'Hoàn tiền ví'),
    ev('d1', '2026-12-10', 'expense', 8_799_000, 'Nhà ở', 'Tiền thuê và sinh hoạt tháng 12'),
  ],
  budgets: [],
  goals: [],
  plans: [],
};
const ENV: ToolEnv = { facts: FACTS, clockIso: CLOCK, workspaceId: 'ws-test', question: '', perks: [], readOnly: false, allowWebSearch: false };
const call = async (name: string, args: unknown, question = '') => {
  const art = newArtifacts();
  const out: any = await runTool(name, JSON.stringify(args), { ...ENV, question }, art);
  return { out, art, cards: art.proposals.map((p: any) => Number(p.args.amountVnd)) };
};

test('[v2][#20] hồ sơ thu chi có sẵn số tiết kiệm được tháng này = thu − chi (không để model tự trừ)', async () => {
  const p = await call('financial_overview', { sections: ['income_profile'] });
  const t = p.out.thu_nhap_va_chi.tiet_kiem_duoc_thang_nay;
  assert.ok(t, 'thiếu tiet_kiem_duoc_thang_nay');
  assert.equal(t.thu, '33.515.000 ₫');
  assert.equal(t.chi, '8.799.000 ₫');
  assert.equal(t.con_lai, '24.716.000 ₫');
});

test('[v2][#20] lời nhắc nói rõ "tiết kiệm được" là thu − chi, không phải danh mục hay mục tiêu', () => {
  assert.match(AGENT_SYSTEM_PROMPT, /tiết kiệm được[^\n]*tiet_kiem_duoc_thang_nay/);
});

test('[v2][#6] mục tiêu ngắn hạn (≤ 12 tháng): thẻ góp mỗi tháng = máy tính (không tự giả định lãi 6%/năm)', async () => {
  const calc = await call('finance_calculator', { formula: 'monthly_savings_target', target_vnd: 25_000_000, months: 3 });
  const plan = await call('propose_plan_change', { action: 'create_goal', goal_name: 'Tiết kiệm ăn Tết', target_vnd: 25_000_000, months: 3 });
  const monthly = calc.out.ket_qua.canDeDanhMoiThangVnd;
  assert.equal(monthly, '8.333.333 ₫');
  const card = JSON.stringify(plan.art.proposals[0]);
  assert.ok(card.includes('8.333.333'), 'thẻ kế hoạch phải góp 8.333.333 ₫/tháng như máy tính: ' + card.slice(0, 300));
  assert.ok(!card.includes('8.291.805'));
});
