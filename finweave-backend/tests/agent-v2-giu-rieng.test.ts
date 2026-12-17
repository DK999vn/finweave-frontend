// Agent v2: lỗi tìm thấy khi đo bộ 30 câu giữ riêng trên model thật (17/12/2026, finweave-handoff/reports/M4/bao-cao.md).
// Mỗi test tái hiện đúng đầu vào model đã đưa ra trong lần đo; viết trước khi sửa và đỏ trên 3942c05.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runAgentV2 } from '../src/runtime/agent-v2/agent.ts';
import { newArtifacts, pctOf } from '../src/runtime/agent-v2/artifacts.ts';
import { runTool, type ToolEnv } from '../src/runtime/agent-v2/tools.ts';
import { fmtVnd } from '../src/runtime/ai-routing-helpers.ts';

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
const item = (amount: number, description: string, category = 'Ăn uống') => ({ kind: 'expense', amount_vnd: amount, date: '2026-12-17', description, category });

const XOI = 'Sáng nay tôi ăn 10 nghìn xôiii xong đá thêm cốc trà đá 5k, nói chung là tổng thiệt hại 15 k à quên tôi còn mmua ủng hộ cô bán hàng rong bao thuốc lá nữa';

test('[v2][giữ riêng #2] kể từng khoản rồi nói "tổng": thẻ gộp số tổng bị trả lại để model tách từng khoản', async () => {
  const one = await call('propose_transactions', { items: [item(15_000, 'Xôi và trà đá sáng nay')] }, XOI);
  assert.deepEqual(one.cards, [], 'không được ra thẻ 15k gộp');
  assert.match(JSON.stringify(one.out), /10\.000 ₫[\s\S]*5\.000 ₫|5\.000 ₫[\s\S]*10\.000 ₫/, 'lỗi phải chỉ ra từng khoản để model gọi lại');
  const split = await call('propose_transactions', { items: [item(10_000, 'Xôi'), item(5_000, 'Trà đá', 'Cà phê')] }, XOI);
  assert.deepEqual(split.cards, [10_000, 5_000]);
});

test('[v2][giữ riêng #2] hai thẻ giống hệt trong một lượt chỉ giữ một, trừ khi người dùng nói số đó hai lần', async () => {
  const dup = await call('propose_transactions', { items: [item(15_000, 'Ăn sáng xôi và trà đá'), item(15_000, 'Ăn xôi và trà đá sáng nay')] }, XOI);
  assert.ok(dup.cards.length <= 1, `ra ${dup.cards.length} thẻ 15k trùng nhau`);
  const twice = await call('propose_transactions', { items: [item(5_000, 'Trà đá'), item(5_000, 'Bánh mì')] }, 'trà đá 5k với bánh mì 5k');
  assert.deepEqual(twice.cards, [5_000, 5_000], 'hai món cùng giá vẫn là hai thẻ');
});

test('[v2][giữ riêng #2] không chữ "tổng" thì một khoản bằng tổng hai khoản khác vẫn hợp lệ', async () => {
  const q = 'đổ xăng 50k, gửi xe 5k, ăn sáng 45k';
  const r = await call('propose_transactions', { items: [item(50_000, 'Đổ xăng', 'Đi lại'), item(5_000, 'Gửi xe', 'Đi lại'), item(45_000, 'Ăn sáng')] }, q);
  assert.deepEqual(r.cards, [50_000, 5_000, 45_000]);
});

test('[v2][giữ riêng #4] "10% lương": hồ sơ thu nhập có lương gần nhất, máy tính có phép lấy phần trăm', async () => {
  const p = await call('financial_overview', { sections: ['income_profile'] });
  assert.equal(p.out.thu_nhap_va_chi.luong_gan_nhat?.so_tien, '33.500.000 ₫');
  const c = await call('finance_calculator', { formula: 'percent_of', base_vnd: 33_500_000, pct: 10 });
  assert.equal(c.out.ket_qua?.ketQuaVnd, '3.350.000 ₫');
});

test('[v2][giữ riêng #18] phần trăm tăng giảm làm tròn, không cắt: 1.086.000 / 9.885.000 = 11,0%', async () => {
  assert.equal(pctOf(1_086_000n, 9_885_000n), 11);
  assert.equal(pctOf(1, 3), 33.3);
  const r = await call('ledger_metrics', { period: 'this_month', kinds: ['expense'], compare_previous: true });
  assert.match(JSON.stringify(r.out), /giảm 11%/);
});

test('[v2][giữ riêng #5] thuế TNCN nhắc giả định: khoản lương về tài khoản thường là lương thực nhận', async () => {
  const r = await call('finance_calculator', { formula: 'personal_income_tax', gross_income_vnd: 33_500_000 });
  assert.match(String(r.out.gia_dinh ?? ''), /thực nhận/);
  assert.match(String(r.out.gia_dinh ?? ''), /người phụ thuộc/);
});

test('[v2][giữ riêng #7] gợi ý mua sắm luôn nhắc "Tiêu được" của người dùng', async () => {
  const replies: any[] = [
    { tool_calls: [{ id: 'c1', name: 'search_products', args: { query: 'bó hoa tươi tặng người yêu', max_price_vnd: 300_000 } }] },
    { content: 'Mình gợi ý vài mẫu hoa tươi trên các sàn để bạn tham khảo.' },
  ];
  const fetcher = (async () => {
    const r = replies.shift();
    const message: any = { role: 'assistant', content: r.content ?? null };
    if (r.tool_calls) message.tool_calls = r.tool_calls.map((t: any) => ({ id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args) } }));
    return new Response(JSON.stringify({ model: 'google/gemini-test', choices: [{ message, finish_reason: r.tool_calls ? 'tool_calls' : 'stop' }], usage: {} }), { status: 200 });
  }) as unknown as typeof fetch;
  const env = { OPENROUTER_API_KEY: 'khoa-gia-cho-test', OPENROUTER_MODEL: 'google/gemini-test' } as NodeJS.ProcessEnv;
  const r: any = await runAgentV2({ workspaceId: 'ws-test', clockIso: CLOCK, question: 'tìm giúp t 10 shop bán hoa tầm 200-300k', factsPayload: FACTS, fetcher, allowWebSearch: false, env });
  assert.ok(r?.shoppingDecision, 'có kết quả tìm sản phẩm');
  const safe = Number(r.shoppingDecision.simulation.safeToSpendBeforeVnd);
  assert.match(r.narrative, /Tiêu được/);
  assert.ok(r.narrative.includes(fmtVnd(safe)), `không nêu Tiêu được ${fmtVnd(safe)}: ${r.narrative}`);
});
