// Lỗi tìm thấy trước bước 5 (17/12/2026): "tiết kiệm được bao nhiêu tháng này" và kế hoạch tiết kiệm ngắn hạn.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newArtifacts } from '../src/runtime/agent-v2/artifacts.ts';
import { runTool, type ToolEnv } from '../src/runtime/agent-v2/tools.ts';
import { AGENT_SYSTEM_PROMPT } from '../src/runtime/agent-v2/prompt.ts';
import { runAgentV2 } from '../src/runtime/agent-v2/agent.ts';
import { asksToFindProducts } from '../src/runtime/agent-v2/guards.ts';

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

// ---------- Tìm shop: model tự liệt kê tên shop từ trí nhớ, không gọi search_products (chạy thật 17/12, 1 câu) ----------
function scriptedModel(replies: any[]) {
  return (async () => {
    const r = replies.shift();
    if (!r) throw new Error('model giả hết câu trả lời');
    const message: any = { role: 'assistant', content: r.content ?? null };
    if (r.tool_calls) message.tool_calls = r.tool_calls.map((t: any) => ({ id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args) } }));
    return new Response(JSON.stringify({ model: 'google/gemini-test', choices: [{ message, finish_reason: r.tool_calls ? 'tool_calls' : 'stop' }], usage: {} }), { status: 200 });
  }) as unknown as typeof fetch;
}
const AGENT_ENV = { OPENROUTER_API_KEY: 'khoa-gia-cho-test', OPENROUTER_MODEL: 'google/gemini-test' } as NodeJS.ProcessEnv;
const ask = (question: string, replies: any[]) =>
  runAgentV2({ workspaceId: 'ws-test', clockIso: CLOCK, question, factsPayload: FACTS, fetcher: scriptedModel(replies), allowWebSearch: false, env: AGENT_ENV }) as Promise<any>;


const HOA = 'tìm giúp t 10 shop bán hoa tăng người yêu, mấy cái hoa tầm 200-300k ế tháng này t hơii kẹt';
const BIA = 'Dưới đây là các shop hoa tươi bạn có thể tham khảo:\n- 9x Flower\n- Hoa Yêu Thương\n- Flower Box\n- Dalat Hasfarm';

test('[v2][tìm shop] trả lời danh sách shop mà chưa gọi search_products: nhắc model gọi công cụ một lần', async () => {
  const bodies: any[] = [];
  const base = scriptedModel([{ content: BIA }, { content: 'Mình chưa tìm được.' }]);
  const fetcher = (async (url: string, init: any) => { bodies.push(JSON.parse(init.body)); return base(url, init); }) as unknown as typeof fetch;
  await runAgentV2({ workspaceId: 'ws-test', clockIso: CLOCK, question: HOA, factsPayload: FACTS, fetcher, allowWebSearch: false, env: AGENT_ENV });
  assert.equal(bodies.length, 2, 'phải gọi model lần hai sau khi nhắc');
  assert.match(JSON.stringify(bodies[1].messages.at(-1)), /search_products/);
});

test('[v2][tìm shop] model vẫn không gọi công cụ: bỏ danh sách tự bịa, nói thật là chưa tìm được', async () => {
  const r: any = await runAgentV2({ workspaceId: 'ws-test', clockIso: CLOCK, question: HOA, factsPayload: FACTS, fetcher: scriptedModel([{ content: BIA }, { content: BIA }]), allowWebSearch: false, env: AGENT_ENV });
  assert.doesNotMatch(r.narrative, /9x Flower|Dalat Hasfarm/, r.narrative);
  assert.match(r.narrative, /chưa tìm được/i);
});

test('[v2][tìm shop] câu hỏi khả năng chi trả (không xin tìm shop) không bị nhắc gọi search_products', async () => {
  const bodies: any[] = [];
  const base = scriptedModel([{ content: 'Bạn cần khoảng 2 tháng.' }]);
  const fetcher = (async (url: string, init: any) => { bodies.push(JSON.parse(init.body)); return base(url, init); }) as unknown as typeof fetch;
  await runAgentV2({ workspaceId: 'ws-test', clockIso: CLOCK, question: 't muốn mua con xe máy 40tr thì bao lâu mới đủ tiền', factsPayload: FACTS, fetcher, allowWebSearch: false, env: AGENT_ENV });
  assert.equal(bodies.length, 1);
});

test('[v2][tìm shop] chỉ câu xin tìm sản phẩm mới bị bắt gọi search_products', () => {
  for (const q of [HOA, 'chỗ nào bán tai nghe sony rẻ', 'tìm giúp mình tai nghe chống ồn khoảng 4 triệu']) assert.equal(asksToFindProducts(q), true, q);
  for (const q of ['tìm giao dịch cà phê tuần trước', 'tìm khoản chi lớn nhất tháng này', 'tháng này t đốt bao nhiêu tiền cafe rồi', 't muốn mua con xe máy 40tr thì bao lâu mới đủ tiền', 'tiet kiem dc bao nhieu roi thang nay']) assert.equal(asksToFindProducts(q), false, q);
});
