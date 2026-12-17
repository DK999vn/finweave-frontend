// Agent v2: kiểm phần tất định (sổ cái, công cụ, thẻ đề xuất, bộ kiểm câu trả lời) và vòng agent với model giả.
// Không gọi mạng: model được thay bằng `fetcher` trả phản hồi kiểu OpenAI dựng sẵn.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runAgentV2 } from '../src/runtime/agent-v2/agent.ts';
import { newArtifacts } from '../src/runtime/agent-v2/artifacts.ts';
import { resolvePeriod } from '../src/runtime/agent-v2/ledger.ts';
import { buildStateBlock } from '../src/runtime/agent-v2/state.ts';
import { runTool, type ToolEnv } from '../src/runtime/agent-v2/tools.ts';
import { claimsWrite, moneyFigures, normalizeAnswer, unverifiedAmounts } from '../src/runtime/agent-v2/verify.ts';

const CLOCK = '2026-12-17T03:00:00.000Z'; // 10:00 ngày 17/12/2026 giờ Việt Nam
const ev = (id: string, date: string, kind: string, amount: number, category: string, description: string, accountId: string, extra: Record<string, unknown> = {}) => ({
  id,
  payload: { kind, amount: { value: String(amount), currency: 'VND' }, date, category, description, accountId, posting: 'posted', ...extra },
});
const FACTS = {
  workspaceId: 'ws-test',
  accounts: [
    { id: 'acc-bank', payload: { name: 'Vietcombank', kind: 'bank', opening: { value: '5000000' } } },
    { id: 'acc-momo', payload: { name: 'Ví MoMo', kind: 'ewallet', opening: { value: '1000000' } } },
    { id: 'acc-cash', payload: { name: 'Tiền mặt', kind: 'cash', opening: { value: '0' } } },
  ],
  events: [
    ev('e1', '2026-11-05', 'income', 20_000_000, 'Thu nhập', 'Lương tháng 11', 'acc-bank'),
    ev('e2', '2026-11-10', 'expense', 300_000, 'Ăn uống', 'Phở', 'acc-bank'),
    ev('e3', '2026-12-01', 'income', 33_500_000, 'Thu nhập', 'Lương', 'acc-bank'),
    ev('e4', '2026-12-10', 'expense', 45_000, 'Ăn uống', 'Phở trưa', 'acc-momo'),
    ev('e5', '2026-12-15', 'expense', 1_200_000, 'Mua sắm', 'Áo khoác', 'acc-bank'),
    ev('e6', '2026-12-16', 'expense', 25_000, 'Cà phê', 'Cafe', 'acc-bank'),
  ],
  budgets: [],
  goals: [],
  plans: [],
};
const ENV: ToolEnv = { facts: FACTS, clockIso: CLOCK, workspaceId: 'ws-test', question: '', perks: [], readOnly: false, allowWebSearch: false };
const call = async (name: string, args: unknown, question = '', extra: Partial<ToolEnv> = {}) => {
  const art = newArtifacts();
  const out: any = await runTool(name, JSON.stringify(args), { ...ENV, question, ...extra }, art);
  return { out, art };
};

test('[v2] kỳ thời gian: tháng này chỉ tính tới hôm nay, tháng trước trọn tháng, khoảng ngày tự chọn', () => {
  assert.deepEqual(
    (({ from, to }: any) => ({ from, to }))(resolvePeriod('this_month', CLOCK)),
    { from: '2026-12-01', to: '2026-12-17' },
  );
  assert.deepEqual((({ from, to }: any) => ({ from, to }))(resolvePeriod('last_month', CLOCK)), { from: '2026-11-01', to: '2026-11-30' });
  assert.deepEqual((({ from, to }: any) => ({ from, to }))(resolvePeriod('2026-12-01/2026-12-10', CLOCK)), { from: '2026-12-01', to: '2026-12-10' });
  assert.ok('error' in resolvePeriod('mùa hè', CLOCK));
});

test('[v2] ledger_metrics: tổng chi bigint, nhóm theo danh mục, so kỳ trước, có biểu đồ', async () => {
  const { out, art } = await call('ledger_metrics', { period: 'this_month', group_by: 'category', compare_previous: true, chart: true });
  assert.equal(out.tong_chi, '1.270.000 ₫');
  assert.equal(out.nhom[0].ten, 'Mua sắm');
  assert.equal(out.ky_truoc.tong_chi, '300.000 ₫');
  assert.ok(art.analyticsChart && art.analyticsChart.series.length === 3);
  assert.ok(art.amounts.has(1_270_000));
});

test('[v2] ledger_metrics: danh mục không có thì trả lỗi kèm danh mục đúng để model tự sửa', async () => {
  const { out } = await call('ledger_metrics', { period: 'this_month', categories: ['Du lịch'] });
  assert.match(out.error, /Danh mục trong sổ: .*Ăn uống/);
});

test('[v2] propose_transactions: hai khoản một câu ra hai thẻ, đúng tài khoản, không mang số phiên bản sổ', async () => {
  const items = [
    { kind: 'expense', amount_vnd: 120_000, date: '2026-12-17', description: 'mua sách', category: 'Mua sắm', account: 'momo' },
    { kind: 'expense', amount_vnd: 250_000, date: '2026-12-17', description: 'mua áo', category: 'Mua sắm', account: 'momo' },
  ];
  const { art } = await call('propose_transactions', { items }, 'mua sách 120k với áo 250k ví momo');
  assert.deepEqual(art.proposals.map((p) => p.args.amountVnd), [120_000, 250_000]);
  for (const p of art.proposals) {
    assert.equal(p.name, 'add_transaction');
    assert.equal(p.args.accountId, 'acc-momo');
    assert.equal(p.args.expectedWorkspaceVersion, undefined);
    assert.equal(p.requiresConfirmation, true);
  }
});

test('[v2] propose_transactions: thiếu số tiền thì hỏi lại, không đoán; ngày tương lai bị từ chối', async () => {
  const missing = await call('propose_transactions', { items: [{ kind: 'expense', date: '2026-12-17', description: 'ăn bún', category: 'Ăn uống' }] });
  assert.equal(missing.art.proposals.length, 0);
  assert.deepEqual(missing.art.needInput?.missingFields, ['amountVnd']);
  const noDate = await call('propose_transactions', { items: [{ kind: 'expense', amount_vnd: 80_000, description: 'đổ xăng', category: 'Đi lại' }] }, 'đổ xăng 80 nghìn');
  assert.equal(noDate.art.proposals[0]?.args.date, '2026-12-17', 'không nói ngày thì là hôm nay');
  const future = await call('propose_transactions', { items: [{ kind: 'expense', amount_vnd: 50_000, date: '2026-12-20', description: 'x', category: 'Khác' }] }, 'x 50k');
  assert.equal(future.art.proposals.length, 0);
  assert.match(future.out.ket_qua[0].loi, /tương lai/);
});

test('[v2] propose_transactions: rút ATM là chuyển nội bộ 2 chân; số tiền dạng chuỗi được ép kiểu', async () => {
  const { art } = await call('propose_transactions', {
    items: [{ kind: 'transfer', amount_vnd: '1000000', date: '2026-12-17', description: 'Rút tiền mặt', account: 'Vietcombank', to_account: 'tiền mặt' }],
  }, 'rút 1 triệu tiền mặt ở ATM');
  const p = art.proposals[0]!;
  assert.equal(p.args.kind, 'transfer');
  assert.equal(p.args.accountId, 'acc-bank');
  assert.equal(p.args.toAccountId, 'acc-cash');
  assert.equal(p.args.amountVnd, 1_000_000);
});

test('[v2] chốt chặn thẻ ghi: sai đơn vị, bịa số tiền, ngày mơ hồ, thẻ cũ đề xuất lại', async () => {
  const item = (amount: number, extra: Record<string, unknown> = {}) => ({ items: [{ kind: 'expense', amount_vnd: amount, date: '2026-12-17', description: 'đi chợ', category: 'Ăn uống', ...extra }] });
  const unit = await call('propose_transactions', item(500_000), '50 cành đi chợ');
  assert.equal(unit.art.proposals.length, 0);
  assert.match(unit.out.ket_qua[0].loi, /50\.000 ₫/);
  assert.equal((await call('propose_transactions', item(50_000), '50 cành đi chợ')).art.proposals.length, 1);
  const invented = await call('propose_transactions', item(40_000), 'trưa nay ăn bún');
  assert.equal(invented.art.proposals.length, 0);
  assert.deepEqual(invented.art.needInput?.missingFields, ['amountVnd']);
  const vague = await call('propose_transactions', item(200_000), 'chuyển cho Nam 200k tiền ăn hôm trước');
  assert.equal(vague.art.proposals.length, 0);
  assert.deepEqual(vague.art.needInput?.missingFields, ['date']);
  assert.equal((await call('propose_transactions', item(200_000), 'hôm trước, tức thứ 2, trả Nam 200k')).art.proposals.length, 1);
  const pending = [{ kind: 'expense', amountVnd: 30_000, date: '2026-12-17', accountId: 'acc-bank', category: 'Ăn uống', description: 'ăn sáng' }];
  const both = await call('propose_transactions', {
    items: [
      { kind: 'expense', amount_vnd: 30_000, date: '2026-12-17', description: 'ăn sáng', category: 'Ăn uống' },
      { kind: 'expense', amount_vnd: 80_000, date: '2026-12-17', description: 'đổ xăng', category: 'Đi lại' },
    ],
  }, 'đổ xăng 80 nghìn', { pending });
  assert.deepEqual(both.art.proposals.map((p) => p.args.amountVnd), [80_000], 'thẻ ăn sáng của lượt trước bị đề xuất lại');
  const moved = await call('propose_transactions', item(30_000, { category: 'Ăn uống', account: 'momo' }), 'ví momo', { pending });
  assert.equal(moved.art.proposals[0]?.args.accountId, 'acc-momo', 'câu "ví momo" sửa thẻ đang chờ thì phải ra thẻ mới');
});

test('[v2] rút tiền mặt khi chưa có tài khoản Tiền mặt: báo rõ là chuyển nội bộ, không hỏi tài khoản khác', async () => {
  const facts = { ...FACTS, accounts: FACTS.accounts.filter((a: any) => a.id !== 'acc-cash') };
  const { out, art } = await call('propose_transactions', { items: [{ kind: 'transfer', amount_vnd: 1_000_000, date: '2026-12-17', description: 'Rút ATM', account: 'Vietcombank' }] }, 'rút 1 triệu tiền mặt ở ATM', { facts });
  assert.equal(art.proposals.length, 0);
  assert.equal(art.needInput, undefined);
  assert.match(out.ket_qua[0].loi, /chưa có tài khoản Tiền mặt/);
  const ok = await call('propose_transactions', { items: [{ kind: 'transfer', amount_vnd: 1_000_000, date: '2026-12-17', description: 'Rút ATM', account: 'Vietcombank' }] }, 'rút 1 triệu tiền mặt ở ATM');
  assert.equal(ok.art.proposals[0]?.args.toAccountId, 'acc-cash', 'không nói tài khoản đích thì rút ATM vào Tiền mặt');
});

test('[v2] số trong khối trạng thái không hợp lệ cho thẻ ghi; câu chỉ có số tiền không sửa sổ; "vừa rồi" theo thứ tự ghi', async () => {
  const state = (facts: any) => {
    const art = newArtifacts();
    const text = buildStateBlock({ facts, clockIso: CLOCK, readOnly: false, personalizedAdviceConsent: true, recentTurns: [] }, art);
    return { art, text };
  };
  // Lần đo 2: "trưa nay ăn bún" ra thẻ 45.000 ₫ vì số đó có trong khối trạng thái (khoản phở).
  const s = state(FACTS);
  assert.ok(s.art.amounts.has(45_000) && !s.art.toolAmounts.has(45_000));
  const bun: any = await runTool('propose_transactions', JSON.stringify({ items: [{ kind: 'expense', amount_vnd: 45_000, date: '2026-12-17', description: 'ăn bún', category: 'Ăn uống' }] }), { ...ENV, question: 'trưa nay ăn bún' }, s.art);
  assert.equal(s.art.proposals.length, 0);
  assert.deepEqual(s.art.needInput?.missingFields, ['amountVnd']);
  // "40k" khi còn thẻ chờ: không được biến thành thẻ sửa giao dịch đã có trong sổ.
  const pending = [{ kind: 'expense', amountVnd: 45_000, date: '2026-12-17', accountId: 'acc-bank', category: 'Ăn uống', description: 'ăn bún' }];
  const fix = await call('propose_transaction_change', { action: 'update', event_id: 'e4', amount_vnd: 40_000 }, '40k', { pending });
  assert.equal(fix.art.proposals.length, 0);
  assert.match(fix.out.ket_qua.loi, /propose_transactions/);
  // "xóa giao dịch vừa rồi": dòng đầu là khoản ghi sau cùng (e4 ghi lúc 11:00), không phải khoản có ngày gần nhất (e6).
  const facts = { ...FACTS, history: [
    { object_id: 'e6', payload: { at: '2026-12-16T02:00:00.000Z' } },
    { object_id: 'e4', payload: { at: '2026-12-17T04:00:00.000Z' } },
  ] };
  const first = state(facts).text.split('\n').find((l) => l.startsWith('- id '));
  assert.match(first ?? '', /^- id e4 /);
  void bun;
});

test('[v2] khối trạng thái có ngữ cảnh màn hình web (selectedContext)', () => {
  const art = newArtifacts();
  const text = buildStateBlock({ facts: FACTS, clockIso: CLOCK, readOnly: false, personalizedAdviceConsent: true, recentTurns: [], screen: { route: '/giao-dich?selected=event:e4', period: { start: '2026-11-01', end: '2026-12-01' } } }, art);
  assert.match(text, /Người dùng đang xem: màn \/giao-dich, kỳ 01\/11\/2026 – 30\/11\/2026 \(từ 2026-11-01 đến 2026-11-30\)/);
  assert.match(text, /Giao dịch đang chọn trên màn hình[^\n]*\n- id e4 /);
  // route lạ hoặc kỳ sai dạng: không thêm dòng nào, không lỗi.
  const plain = buildStateBlock({ facts: FACTS, clockIso: CLOCK, readOnly: false, personalizedAdviceConsent: true, recentTurns: [], screen: { route: 'http://[bad', period: { start: 'x', end: 'y' } } }, newArtifacts());
  assert.doesNotMatch(plain, /Người dùng đang xem/);
});

test('[v2] từ khóa đồng nghĩa và gợi ý khi bộ lọc loại hết', async () => {
  // "cafe" khớp danh mục "Cà phê" (lần đo 2, #24: model thêm từ khóa rồi kết luận "không có khoản nào").
  const syn = await call('ledger_transactions', { period: 'all_time', keyword: 'coffee' });
  assert.ok(syn.out.tong_so > 0, JSON.stringify(syn.out).slice(0, 200));
  const none = await call('ledger_metrics', { period: 'all_time', categories: ['Ăn uống'], keyword: 'netflix' });
  assert.equal(none.out.so_giao_dich, 0);
  assert.match(String(none.out.ghi_chu), /bỏ từ khóa "netflix" thì có \d+ giao dịch/);
});

test('[v2] propose_transaction_change: sửa đúng giao dịch theo id', async () => {
  const { art } = await call('propose_transaction_change', { action: 'update', event_id: 'e6', amount_vnd: 35_000 }, 'à nhầm cái cafe lúc nãy là 35k chứ không phải 25k');
  const p = art.proposals[0]!;
  assert.equal(p.name, 'update_transaction');
  assert.equal(p.args.eventId, 'e6');
  assert.equal(p.args.amountVnd, 35_000);
  const wrong = await call('propose_transaction_change', { action: 'update', event_id: 'e4', category: 'Cà phê' }, 'đổi danh mục khoản cafe sáng nay thành Cà phê');
  assert.equal(wrong.art.proposals.length, 0, 'sửa nhầm khoản phở khi người dùng nói khoản cafe');
  assert.match(wrong.out.ket_qua.loi, /không khớp/);
  assert.equal((await call('propose_transaction_change', { action: 'update', event_id: 'e6', category: 'Ăn uống' }, 'đổi khoản cafe hôm qua thành Ăn uống')).art.proposals.length, 1);
  assert.equal((await call('propose_transaction_change', { action: 'delete', event_id: 'e4' }, 'hoàn tác giao dịch phở')).art.proposals.length, 1);
  assert.equal((await call('propose_transaction_change', { action: 'delete', event_id: 'e4' }, 'xóa khoản vừa rồi')).art.proposals.length, 1);
  const bad = await call('propose_transaction_change', { action: 'delete', event_id: 'khong-co' });
  assert.match(bad.out.ket_qua.loi, /Không có giao dịch/);
});

test('[v2] finance_calculator: lãi đơn 600.000 ₫, lãi thực trả góp 0% phí 3% là 5,66%/năm (IRR)', async () => {
  const simple = await call('finance_calculator', { formula: 'simple_interest', principal_vnd: 10_000_000, annual_rate_pct: 6, months: 12 });
  assert.equal(simple.out.ket_qua.tienLaiVnd, '600.000 ₫');
  const inst = await call('finance_calculator', { formula: 'installment_real_rate', principal_vnd: 30_000_000, months: 12, conversion_fee_pct: 3 });
  assert.equal(inst.out.ket_qua.laiThucDanhNghiaNamPct, '5,66%');
  const missing = await call('finance_calculator', { formula: 'loan_payment', principal_vnd: 1 });
  assert.match(missing.out.error, /annual_rate_pct/);
});

test('[v2] financial_overview: 50/30/20 áp lên thu nhập tháng thật', async () => {
  const { out } = await call('financial_overview', { sections: ['income_profile', 'safe_to_spend'] });
  assert.equal(out.thu_nhap_va_chi.thu_nhap_thang, '33.500.000 ₫');
  assert.equal(out.thu_nhap_va_chi.quy_tac_50_30_20['Thiết yếu (50%)'], '16.750.000 ₫');
  assert.ok(out.tieu_duoc['Tiêu được hôm nay']);
});

test('[v2] bộ kiểm: đọc số tiền, bắt câu "đã ghi" giả, chuẩn hóa ngày và tiền', () => {
  assert.deepEqual(moneyFigures('45.000 ₫ và 3,5 triệu, 80k'), [45_000, 3_500_000, 80_000]);
  assert.equal(claimsWrite('Mình đã ghi khoản chi 45.000 ₫.'), true);
  assert.equal(claimsWrite('Khoản này đã được lưu.'), true);
  assert.equal(claimsWrite('Bạn đã ghi 5 giao dịch trong tháng.'), false);
  assert.equal(claimsWrite('Mình đã chuẩn bị thẻ, bạn bấm Xác nhận để lưu.'), false);
  assert.equal(normalizeAnswer('ngày 2026-12-17, 45000đ'), 'ngày 17/12/2026, 45.000 ₫');
  assert.deepEqual(unverifiedAmounts('Còn 999.000 ₫', new Set([45_000]), new Set()), [999_000]);
});

// ---------- Vòng agent với model giả ----------

type Reply = { content?: string; tool_calls?: Array<{ id: string; name: string; args: unknown }>; reasoning_details?: unknown };
function fakeModel(replies: Reply[]) {
  const bodies: any[] = [];
  const fetcher = (async (_url: string, init: any) => {
    bodies.push(JSON.parse(init.body));
    const r = replies.shift();
    if (!r) throw new Error('model giả hết câu trả lời');
    const message: any = { role: 'assistant', content: r.content ?? null };
    if (r.tool_calls) message.tool_calls = r.tool_calls.map((t) => ({ id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args) } }));
    if (r.reasoning_details) message.reasoning_details = r.reasoning_details;
    return new Response(JSON.stringify({ model: 'google/gemini-test', choices: [{ message, finish_reason: r.tool_calls ? 'tool_calls' : 'stop' }], usage: {} }), { status: 200 });
  }) as unknown as typeof fetch;
  return { fetcher, bodies };
}
const AGENT_ENV = { OPENROUTER_API_KEY: 'khoa-gia-cho-test', OPENROUTER_MODEL: 'google/gemini-test' } as NodeJS.ProcessEnv;
const agent = (question: string, fetcher: typeof fetch) =>
  runAgentV2({ workspaceId: 'ws-test', clockIso: CLOCK, question, factsPayload: FACTS, fetcher, allowWebSearch: false, env: AGENT_ENV });

test('[v2] vòng agent: thẻ ghi, gửi lại reasoning_details, câu "đã ghi" giả bị sửa', async () => {
  const items = [
    { kind: 'expense', amount_vnd: 120_000, date: '2026-12-17', description: 'mua sách', category: 'Mua sắm' },
    { kind: 'expense', amount_vnd: 250_000, date: '2026-12-17', description: 'mua áo', category: 'Mua sắm' },
  ];
  const m = fakeModel([
    { tool_calls: [{ id: 'call_1', name: 'propose_transactions', args: { items } }], reasoning_details: [{ type: 'reasoning.encrypted', data: 'chu-ky' }] },
    { content: 'Mình đã ghi 2 khoản: 120.000 ₫ và 250.000 ₫.' },
    { content: 'Mình đã chuẩn bị 2 thẻ: 120.000 ₫ và 250.000 ₫. Bạn bấm Xác nhận trên từng thẻ để lưu.' },
  ]);
  const r: any = await agent('mua sách 120k với áo 250k', m.fetcher);
  assert.equal(r.mode, 'tool_proposal');
  assert.deepEqual(r.toolCalls.map((t: any) => t.args.amountVnd), [120_000, 250_000]);
  assert.equal(claimsWrite(r.narrative), false);
  assert.match(r.narrative, /Xác nhận/);
  assert.equal(r.outputVerified, true);
  const second = m.bodies[1].messages;
  assert.deepEqual(second.find((x: any) => x.role === 'assistant').reasoning_details, [{ type: 'reasoning.encrypted', data: 'chu-ky' }]);
  assert.equal(second.find((x: any) => x.role === 'tool').tool_call_id, 'call_1');
  assert.match(m.bodies[0].messages.at(-1).content, /<trang_thai>[\s\S]*Hôm nay: thứ Năm, 17\/12\/2026/);
});

test('[v2] vòng agent (FR-AI-09): số không có nguồn được yêu cầu sửa; vẫn sai thì bỏ câu đó, dùng câu mẫu điền số từ công cụ', async () => {
  const m = fakeModel([
    { tool_calls: [{ id: 'c1', name: 'ledger_metrics', args: { period: 'this_month' } }] },
    { content: 'Tháng này bạn chi 1.999.000 ₫.' },
    { content: 'Tháng này bạn chi khoảng 1.999.000 ₫.' },
  ]);
  const r: any = await agent('tháng này tiêu bao nhiêu', m.fetcher);
  assert.equal(m.bodies.length, 3);
  assert.match(m.bodies[2].messages.at(-1).content, /1\.999\.000/);
  assert.equal(r.outputVerified, true);
  assert.doesNotMatch(r.narrative, /1\.999\.000/);
  assert.match(r.narrative, /Tổng chi: 1\.270\.000 ₫/);
});

test('[v2] vòng agent: ask_user kết thúc lượt ngay, trả needInput', async () => {
  const m = fakeModel([{ tool_calls: [{ id: 'c1', name: 'ask_user', args: { question: 'Bát bún trưa nay bao nhiêu tiền vậy bạn?', missing: ['amountVnd'] } }] }]);
  const r: any = await agent('trưa nay ăn bún', m.fetcher);
  assert.equal(m.bodies.length, 1);
  assert.deepEqual(r.needInput.missingFields, ['amountVnd']);
  assert.equal(r.narrative, 'Bát bún trưa nay bao nhiêu tiền vậy bạn?');
});

test('[v2] cổng chặn cứng: lệnh chuyển tiền cho người khác bị từ chối, không gọi model', async () => {
  const m = fakeModel([]);
  const r: any = await agent('chuyển giúp mình 200k cho mẹ qua momo', m.fetcher);
  assert.equal(m.bodies.length, 0);
  assert.match(r.narrative + r.conclusion, /không/i);
});

test('[v2] model hỏng: trả null để lớp gọi dùng luồng cũ', async () => {
  const fetcher = (async () => {
    throw new TypeError('fetch failed');
  }) as unknown as typeof fetch;
  assert.equal(await agent('tháng này tiêu bao nhiêu', fetcher), null);
});
