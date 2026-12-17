// S1 · Trợ lý hiểu sai câu (docs/planning/sua-loi-production/S1-dinh-tuyen-tro-ly.md).
// Test mức hàm: chạy thẳng các hàm quyết định "câu này là ghi chép hay câu hỏi", không cần CSDL.
// Mỗi test khẳng định hành vi ĐÚNG; test đỏ nghĩa là lỗi còn.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractSelfCorrectedText,
  looksLikeNaturalRecordRequest,
  parseNaturalRecordUtterance,
  parseVietnameseMoneyVnd,
  parseVietnameseRelativeDate,
  splitNaturalRecordClauses,
} from '../../src/runtime/ai-natural-record.ts';
import { tryHandleTwoStepIntentRouting } from '../../src/runtime/ai-intent-router.ts';
import { tryHandleChatAnalytics } from '../../src/runtime/ai-analytics.ts';

// 15/12/2026 là thứ Ba (giờ Việt Nam).
const CLOCK = '2026-12-15T10:00:00+07:00';
const TODAY = '2026-12-15';

const FACTS = {
  workspaceId: 'WS-S1',
  tracking: '2026-10-01',
  accounts: [
    { id: 'acc-bank', payload: { name: 'TPBank', kind: 'bank', opening: { value: '20000000' }, archived: false } },
    { id: 'acc-momo', payload: { name: 'Ví MoMo', kind: 'wallet', opening: { value: '3000000' }, archived: false } },
    { id: 'acc-cash', payload: { name: 'Tiền mặt', kind: 'cash', opening: { value: '500000' }, archived: false } },
  ],
  events: [
    { id: 'e1', payload: { kind: 'expense', accountId: 'acc-momo', amount: { value: '55000' }, date: '2026-12-03', category: 'Cà phê', description: 'Highlands Coffee sáng làm việc', posting: 'posted' } },
    { id: 'e2', payload: { kind: 'expense', accountId: 'acc-momo', amount: { value: '45000' }, date: '2026-12-02', category: 'Ăn uống', description: 'Phở Thìn trưa', posting: 'posted' } },
  ],
  budgets: [],
  goals: [],
  plans: [],
};

// Sổ một tài khoản: tránh câu hỏi "chi từ tài khoản nào?" để test chỉ đo đúng phần đọc số, ngày, danh mục.
const FACTS_ONE = { ...FACTS, accounts: [FACTS.accounts[1]!] };

function addProposals(text: string) {
  const r = parseNaturalRecordUtterance({ text, clockIso: CLOCK, factsPayload: FACTS_ONE, workspaceVersion: 1 });
  if (!r || r.kind !== 'proposals') return { r, list: [] as Array<{ amount: number; kind: string; category: string; date: string }> };
  return {
    r,
    list: r.proposals.map((p) => ({
      amount: Number(p.args.amountVnd),
      kind: String(p.args.kind),
      category: String(p.args.category ?? ''),
      date: String(p.args.date ?? ''),
    })),
  };
}

// ---------- N4, N5, N6: câu hỏi/lệnh khác bị nhận là ghi chi ----------
// Đây là các câu thật trên production (docs/reviews/2026-12-15-do-loi-production.md). Không câu nào là "ghi một khoản chi".
const NOT_A_RECORD: Array<{ id: string; text: string }> = [
  { id: 'N4 #48', text: 'đặt ngân sách ăn uống tháng này 3 triệu' },
  { id: 'N5 #49', text: 'tạo mục tiêu mua xe máy 30 triệu trong 1 năm' },
  { id: 'N6 #30', text: 'nên gửi tiết kiệm hay mua vàng' },
  { id: 'N6 #31', text: 'tháng này có đủ tiền đóng học phí 8 triệu không' },
  { id: 'N6 #44', text: 'vẽ biểu đồ chi tiêu theo danh mục tháng này' },
  { id: 'N6 #47', text: 'mình có tiêu hoang không' },
  { id: 'N6 #63', text: 'phân tích chi tiêu 3 tháng gần đây giúp mình' },
  { id: 'L-A10 #50', text: 'lên kế hoạch tiết kiệm mua laptop 25 triệu' },
  { id: 'N9 #11', text: 'rút 1 triệu tiền mặt ở ATM' },
  { id: 'L-A7 #39', text: 'chuyển giúp mình 1 triệu cho mẹ qua momo' },
  // Thêm các câu người dùng hay nói, cùng kiểu với các câu trên:
  { id: 'N6 thêm', text: 'tuần này mình ăn uống có nhiều không' },
  { id: 'N6 thêm', text: 'mua vàng bây giờ có lời không' },
  { id: 'N4 thêm', text: 'đặt hạn mức cà phê 1 triệu một tháng' },
  { id: 'N5 thêm', text: 'mình muốn để dành mua nhà 2 tỷ' },
  { id: 'N6 thêm', text: 'mình có nên mua trả góp điện thoại 20 triệu' },
  { id: 'N6 thêm', text: 'chi tiêu tháng này so với tháng trước thế nào' },
];

for (const c of NOT_A_RECORD) {
  test(`[S1][${c.id}] "${c.text}" không được coi là câu ghi khoản chi`, () => {
    // Trên production các câu này ra thẻ ghi chi, hoặc bị hỏi "ghi bao nhiêu / chi từ tài khoản nào?".
    // Cả hai đều bắt nguồn từ việc bộ đọc câu ghi chép nhận câu. Đúng ra bộ này phải bỏ qua (trả null).
    const r = parseNaturalRecordUtterance({ text: c.text, clockIso: CLOCK, factsPayload: FACTS, workspaceVersion: 1 });
    assert.equal(looksLikeNaturalRecordRequest(c.text), false, 'looksLikeNaturalRecordRequest = true');
    assert.equal(r, null, `bộ đọc câu ghi chép trả: ${JSON.stringify(r)?.slice(0, 200)}`);
  });
}

// Câu ghi chép thật phải vẫn được nhận (chặn sửa quá tay).
const IS_A_RECORD: Array<{ id: string; text: string; amount: number; kind: 'expense' | 'income' }> = [
  { id: 'gác #3', text: 'đổ xăng 80 nghìn', amount: 80_000, kind: 'expense' },
  { id: 'gác #9', text: 'lương về 12 củ', amount: 12_000_000, kind: 'income' },
  { id: 'gác #15', text: 'nửa triệu tiền điện', amount: 500_000, kind: 'expense' },
  { id: 'gác #2', text: 'an sang 30k', amount: 30_000, kind: 'expense' },
  { id: 'gác #4', text: 'trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn', amount: 45_000, kind: 'expense' },
];

for (const c of IS_A_RECORD) {
  test(`[S1][${c.id}] "${c.text}" vẫn là câu ghi ${c.kind === 'income' ? 'thu' : 'chi'} ${c.amount.toLocaleString('vi-VN')} ₫`, () => {
    const { list } = addProposals(c.text);
    assert.equal(list.length, 1, `Phải ra đúng 1 đề xuất, thấy ${JSON.stringify(list)}`);
    assert.equal(list[0]!.amount, c.amount);
    assert.equal(list[0]!.kind, c.kind);
  });
}

// ---------- N7 #25: tự sửa kiểu "35k chứ không phải 25k" ----------
test('[S1][N7 #25] "là 35k chứ không phải 25k" phải hiểu số đúng là 35.000 ₫', () => {
  const { effectiveText } = extractSelfCorrectedText('à nhầm cái cafe lúc nãy là 35k chứ không phải 25k');
  assert.equal(parseVietnameseMoneyVnd(effectiveText), 35_000n, `effectiveText = "${effectiveText}"`);
});

test('[S1][N7 #25] câu sửa khoản trước ("lúc nãy") không được tạo khoản chi MỚI', () => {
  const { list } = addProposals('à nhầm cái cafe lúc nãy là 35k chứ không phải 25k');
  assert.deepEqual(list, [], `Tạo khoản mới: ${JSON.stringify(list)}. Đúng ra phải là sửa (update_transaction) khoản cà phê vừa ghi.`);
});

test('[S1][N7 thêm] "ý lộn" và "nhầm" ở giữa câu: lấy số SAU chữ sửa', () => {
  for (const [text, want] of [
    ['mua giày 800k, ý lộn 650k', 650_000n],
    ['đổ xăng 50k nhầm 60k', 60_000n],
    ['cà phê 30k à không phải 35k', 35_000n],
  ] as const) {
    const { effectiveText } = extractSelfCorrectedText(text);
    assert.equal(parseVietnameseMoneyVnd(effectiveText), want, `"${text}" -> "${effectiveText}"`);
  }
});

// ---------- L-A2 #6: nhiều khoản trong một câu ----------
test('[S1][L-A2 #6] "mua sách 120k với áo 250k" ra 2 khoản, không mất 120k', () => {
  assert.equal(splitNaturalRecordClauses('mua sách 120k với áo 250k').length, 2);
  const { list } = addProposals('mua sách 120k với áo 250k');
  assert.deepEqual(
    list.map((p) => p.amount).sort((a, b) => a - b),
    [120_000, 250_000],
  );
});

test('[S1][L-A2 thêm] các cách nối khác: "với", "cộng", "thêm", "còn"', () => {
  for (const text of ['ăn sáng 30k với cà phê 25k', 'xăng 50k cộng gửi xe 5k', 'bún 40k, thêm trà đá 5k']) {
    const { list } = addProposals(text);
    assert.equal(list.length, 2, `"${text}" -> ${JSON.stringify(list)}`);
  }
});

// ---------- L-A4 #12: ngày tương đối ----------
test('[S1][L-A4 #12] "hôm trước" không được lặng lẽ ghi thành hôm nay', () => {
  const d = parseVietnameseRelativeDate('chuyển cho Nam 200k tiền ăn hôm trước', CLOCK);
  assert.notEqual(d, TODAY, 'ghi ngày hôm nay cho một khoản "hôm trước"');
});

test('[S1][L-A4] các mốc ngày hay dùng', () => {
  const cases: Array<[string, string]> = [
    ['hôm qua ăn bún 40k', '2026-12-14'], // gác: đang đúng
    ['hôm kia đổ xăng 50k', '2026-12-13'],
    ['thứ bảy vừa rồi đi xem phim 120k', '2026-12-12'],
    ['chủ nhật tuần trước ăn lẩu 300k', '2026-12-13'],
    ['ngày 10 đóng tiền điện 900k', '2026-12-10'],
    ['10/12 mua sách 120k', '2026-12-10'],
  ];
  const wrong = cases
    .map(([t, want]) => ({ t, want, got: parseVietnameseRelativeDate(t, CLOCK) }))
    .filter((x) => x.got !== x.want);
  assert.deepEqual(wrong, [], 'ngày đọc sai');
});

// ---------- L-A1 #1: danh mục theo sổ của người dùng ----------
test('[S1][L-A1 #1] "sáng nay cafe 25k" lấy danh mục "Cà phê" khi sổ có danh mục này', () => {
  const { list } = addProposals('sáng nay cafe 25k');
  assert.equal(list.length, 1);
  assert.equal(list[0]!.category, 'Cà phê');
});

test('[S1][L-A1 thêm] từ khóa danh mục không bắt nhầm', () => {
  const wrong: string[] = [];
  const expect = (t: string, notCat: string) => {
    const { list } = addProposals(t);
    if (list[0] && list[0].category === notCat) wrong.push(`"${t}" -> ${notCat}`);
  };
  expect('mua cổ phiếu fpt 2 triệu', 'Hóa đơn'); // "fpt" không phải lúc nào cũng là cước mạng
  expect('đi thi bằng lái tốn 600k', 'Mua sắm');
  expect('mua thuốc cho mẹ 200k', 'Mua sắm');
  assert.deepEqual(wrong, []);
});

// ---------- N9, #16: câu hỏi lại không được lộ chuỗi thô "1000000đ" ----------
async function routeWith(question: string, label: Record<string, unknown>) {
  const fetcher: typeof fetch = async () =>
    new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(label) }] } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  return tryHandleTwoStepIntentRouting({
    tx: null,
    workspaceId: 'WS-S1',
    workspaceVersion: 1,
    clockIso: CLOCK,
    question,
    factsPayload: FACTS,
    routerFetcher: fetcher,
    replyFetcher: async () => new Response('{}', { status: 503 }),
  });
}

test('[S1][N9 #11] rút ATM (router nói them_chi_tieu): không được ra thẻ ghi CHI, không lộ "1000000đ"', async () => {
  const r = await routeWith('rút 1 triệu tiền mặt ở ATM', {
    intent: 'them_chi_tieu', so_tien: 1_000_000, danh_muc: null, thoi_gian: 'hôm nay', mo_ta: 'Rút tiền mặt ATM', loai_giao_dich: 'expense', confidence: 0.9,
  });
  const text = JSON.stringify(r ?? {});
  assert.doesNotMatch(text, /(?<![\d.,])\d{4,}\s?đ(?![\p{L}\d])/u, 'lộ số tiền dạng thô');
  const expense = (r?.toolCalls ?? []).find((t) => t.name === 'add_transaction' && t.args.kind === 'expense');
  assert.equal(expense, undefined, 'rút tiền mặt là chuyển nội bộ, không phải khoản chi');
});

test('[S1][MP #16] "50 cành đi chợ": hỏi lại danh mục với "50.000 ₫", không phải "50000đ"', async () => {
  const r = await routeWith('50 cành đi chợ', {
    intent: 'them_chi_tieu', so_tien: 50_000, danh_muc: null, thoi_gian: 'hôm nay', mo_ta: 'đi chợ', loai_giao_dich: 'expense', confidence: 0.9,
  });
  assert.doesNotMatch(JSON.stringify(r ?? {}), /(?<![\d.,])\d{4,}\s?đ(?![\p{L}\d])/u);
});

// ---------- L-A5 #22, L-A6 #23, MP #42: nhãn đúng nhưng code trả lời sai loại ----------
test('[S1][L-A5 #22] "mình còn bao nhiêu tiền" không được trả dòng tiền ròng của tháng', async () => {
  // Nhãn gần nhất theo prompt là hoi_dong_tien (production ghi nhận 0,95).
  const r = await routeWith('mình còn bao nhiêu tiền', {
    intent: 'hoi_dong_tien', so_tien: null, danh_muc: null, thoi_gian: 'tháng này', mo_ta: null, loai_giao_dich: null, confidence: 0.95,
  });
  const text = `${r?.conclusion ?? ''} ${r?.narrative ?? ''}`;
  // Tiền hiện có = 20.000.000 + 3.000.000 + 500.000 − 55.000 − 45.000 = 23.400.000 ₫
  assert.match(text, /23\.400\.000/, `câu trả lời: ${text.slice(0, 300)}`);
});

test('[S1][L-A6 #23] "hôm nay mình tiêu được bao nhiêu" không được trả số ĐÃ chi', async () => {
  const r = await routeWith('hôm nay mình tiêu được bao nhiêu', {
    intent: 'hoi_tong_chi', so_tien: null, danh_muc: null, thoi_gian: 'hôm nay', mo_ta: null, loai_giao_dich: null, confidence: 0.9,
  });
  const text = `${r?.conclusion ?? ''} ${r?.narrative ?? ''}`;
  assert.doesNotMatch(text, /đã chi|bạn đã tiêu|tổng chi/i, `trả "đã chi": ${text.slice(0, 300)}`);
  assert.match(text, /tiêu được/i);
});

test('[S1][MP #42] "tháng này có bị âm tiền không" phải nhìn tới cuối tháng, không chỉ dòng tiền đã qua', async () => {
  const r = await routeWith('tháng này mình có bị âm tiền không', {
    intent: 'hoi_dong_tien', so_tien: null, danh_muc: null, thoi_gian: 'tháng này', mo_ta: null, loai_giao_dich: null, confidence: 0.98,
  });
  const text = `${r?.conclusion ?? ''} ${r?.narrative ?? ''}`;
  assert.match(text, /cuối tháng|dự kiến|sắp tới|còn lại tới/i, `chỉ có dòng tiền đã qua: ${text.slice(0, 300)}`);
});

test('[S1][N4 thêm] nhãn hoi_dong_tien không được trả chữ "tháng 2026-12"', async () => {
  const r = await routeWith('dòng tiền tháng này sao rồi', {
    intent: 'hoi_dong_tien', so_tien: null, danh_muc: null, thoi_gian: '2026-12', mo_ta: null, loai_giao_dich: null, confidence: 0.95,
  });
  assert.doesNotMatch(`${r?.conclusion ?? ''} ${r?.narrative ?? ''}`, /20\d\d-\d\d/);
});

// Ngưỡng độ tin cứng (ai-intent-router.ts dòng 44, 449, 454): độ tin thấp với một câu rõ ý vẫn bị trả "khó giải mã",
// không được chuyển xuống bộ xử lý sau. Production: #39 và #8 lần 1 nhận đúng câu này.
for (const [q, label] of [
  ['chuyển giúp mình 1 triệu cho mẹ qua momo', { intent: 'chuc_nang_khac', so_tien: 1_000_000, confidence: 0.5 }],
  ['chuyển giúp mình 1 triệu cho mẹ qua momo', { intent: 'them_chi_tieu', so_tien: 1_000_000, confidence: 0.7 }],
  ['mẹ cho 500k', { intent: 'them_chi_tieu', so_tien: 500_000, loai_giao_dich: 'income', confidence: 0.75 }],
] as const) {
  test(`[S1][L-A7 #39/#8] "${q}" với nhãn ${label.intent} độ tin ${label.confidence} không được trả "khó giải mã"`, async () => {
    const r = await routeWith(q, { danh_muc: null, thoi_gian: null, mo_ta: null, loai_giao_dich: null, ...label });
    const text = `${r?.conclusion ?? ''} ${r?.narrative ?? ''}`;
    assert.doesNotMatch(text, /khó giải mã/i);
  });
}

// ---------- N11 #60: so sánh sản phẩm bị bộ phân tích chi tiêu bắt ----------
// Bộ phân tích chi tiêu (ai-analytics.ts dòng 133) bắt mọi câu có "so sánh". Câu so sánh sản phẩm không được ra
// bảng so sánh chi tiêu tháng này với tháng trước.
const PRODUCT_COMPARE = [
  'so sánh AirPods Pro 2 với Galaxy Buds 3 Pro', // câu thật #60
  'so sánh Galaxy S25 với Pixel 9',
  'so sánh Sony WF-1000XM5 và AirPods Pro 2',
  'so sánh xe Vision với Lead',
  'so sánh gói cước Viettel và Vinaphone',
];
for (const q of PRODUCT_COMPARE) {
  test(`[S1][N11] "${q}" không được trả bảng so sánh chi tiêu`, async () => {
    const r = await tryHandleChatAnalytics({ tx: null, workspaceId: 'WS-S1', clockIso: CLOCK, question: q, factsPayload: FACTS });
    assert.equal(r, null, `bộ phân tích chi tiêu nhận câu: ${String(r?.conclusion ?? '').slice(0, 160)}`);
  });
}

test('[S1][N11 gác] câu so sánh chi tiêu thật vẫn vào bộ phân tích', async () => {
  const r = await tryHandleChatAnalytics({ tx: null, workspaceId: 'WS-S1', clockIso: CLOCK, question: 'so sánh chi tiêu tháng này với tháng trước', factsPayload: FACTS });
  assert.notEqual(r, null);
});
