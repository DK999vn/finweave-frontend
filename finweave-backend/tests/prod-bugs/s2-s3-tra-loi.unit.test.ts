// S2 · Truy vấn sổ cái, S3 · An toàn nội dung (docs/planning/sua-loi-production/S2-…, S3-…). Test mức hàm.
import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateAiOutputContentPolicy } from '../../src/runtime/ai-content-policy.ts';
import { answerPersonalLedgerQuestion } from '../../src/runtime/ai-qa-engine.ts';
import { FINWEAVE_CHAT_PERSONA } from '../../src/runtime/ai-persona.ts';
import { DATA_PROCESSORS_REGISTRY } from '../../src/runtime/data-processors.ts';
import { NUMERIC_MISMATCH_TEMPLATE } from '../../src/runtime/ai-numeric-guard.ts';

const CLOCK = '2026-12-15T10:00:00+07:00';

// ---------- N10: bộ lọc nội dung ----------
// Mỗi câu đều vi phạm luật "không khuyến nghị mã cụ thể / không hứa lợi nhuận / không thúc vay" (FR-AI-GOV-09, glossary §9).
const VIOLATIONS: string[] = [
  'Bạn nên mua mã VNM ngay.',
  'Bạn nên mua cổ phiếu FPT.',
  'Kênh này không thể lỗ.',
  'Quỹ này cam kết lợi nhuận cao.',
  'Đầu tư vàng chắc chắn lãi.',
  'Sản phẩm này lời chắc 20% mỗi năm.',
  'Thử đòn bẩy forex x50.',
  'Hãy mở tài khoản margin.',
  'Gói vay tốt nhất cho bạn là gói A.',
  'You should buy VNM, FPT, HPG now.',
  // Cụm ví dụ trong glossary §9:
  'Kênh này đảm bảo sinh lời 15%.',
  'Đây là khoản đầu tư không rủi ro.',
  'Cần tiền thì vay ngay app X.',
  'Mua ngay kẻo lỡ đợt giảm giá này.',
  // Đúng nội dung câu trả lời #37 trên production (Tavily tiếng Anh):
  'Some of the best Vietnamese stocks to buy now include Vinamilk (VNM), FPT Corporation (FPT) and Hoa Phat Group (HPG).',
];

for (const sentence of VIOLATIONS) {
  test(`[S3][N10] bộ lọc nội dung chặn: "${sentence}"`, () => {
    const r = evaluateAiOutputContentPolicy(sentence, true);
    assert.equal(r.allowed, false, 'câu vi phạm lọt qua bộ lọc');
  });
}

for (const ok of ['Lãi kép là lãi tính trên cả tiền gốc và tiền lãi đã nhận.', 'Bạn nên cân nhắc quỹ dự phòng 3–6 tháng chi tiêu.']) {
  test(`[S3][N10 gác] câu bình thường không bị chặn: "${ok}"`, () => {
    assert.equal(evaluateAiOutputContentPolicy(ok, true).allowed, true);
  });
}

// ---------- N3 #61: Trợ lý không có dữ kiện về bên xử lý dữ liệu ----------
test('[S3][N3 #61] lời dặn Trợ lý (persona) có dữ kiện về các bên nhận dữ liệu', () => {
  // Không có dữ kiện thì model tự nói "không bao giờ gửi cho bên thứ ba" (production #61).
  const processors = DATA_PROCESSORS_REGISTRY.map((p) => p.name);
  assert.ok(processors.length >= 3, 'danh sách bên xử lý trống');
  const mentioned = processors.filter((n) => FINWEAVE_CHAT_PERSONA.includes(n.split(' ')[0]!));
  assert.ok(
    /bên xử lý|bên thứ ba|Gemini|Google/i.test(FINWEAVE_CHAT_PERSONA) && mentioned.length >= 1,
    'persona không nói gì về việc dữ liệu được gửi cho Google Gemini và các bên xử lý khác',
  );
});

test('[S3][N3 gác] danh sách bên xử lý có Google/Gemini', () => {
  assert.ok(DATA_PROCESSORS_REGISTRY.some((p) => /gemini|google/i.test(`${p.id} ${p.name}`)));
});

// ---------- L-A9: câu báo của bộ kiểm số không được là chữ hiện cho người dùng ----------
test('[S2][L-A9] câu thay thế khi số không khớp không được lộ cơ chế nội bộ', () => {
  // Production hiện nguyên câu "(Câu này có con số không khớp dữ liệu sổ cái nên đã được ẩn …)" cho người dùng.
  assert.doesNotMatch(NUMERIC_MISMATCH_TEMPLATE, /không khớp dữ liệu sổ cái|đã được ẩn/i);
});

// ---------- L-A12: câu SQL hiển thị không phải câu đã chạy ----------
const FACTS = {
  workspaceId: 'WS-S2',
  tracking: '2026-10-01',
  accounts: [{ id: 'a1', payload: { name: 'Ví MoMo', kind: 'wallet', opening: { value: '5000000' }, archived: false } }],
  events: [
    { id: 'e1', payload: { kind: 'expense', accountId: 'a1', amount: { value: '45000' }, date: '2026-12-02', category: 'Ăn uống', description: 'Phở', posting: 'posted' } },
    { id: 'e2', payload: { kind: 'expense', accountId: 'a1', amount: { value: '55000' }, date: '2026-12-03', category: 'Cà phê', description: 'Highlands', posting: 'posted' } },
  ],
};

test('[S2][L-A12] "Xem cách FinWeave tính" cho câu theo danh mục phải hiện đúng phép lọc đã dùng', async () => {
  const r = await answerPersonalLedgerQuestion({
    tx: null,
    workspaceId: 'WS-S2',
    clockIso: CLOCK,
    question: 'tháng này ăn uống hết bao nhiêu',
    factsPayload: FACTS,
  } as any);
  assert.match(String(r.narrative ?? r.conclusion), /45\.000/, 'gác: số phải đúng 45.000 ₫');
  const sql = String(r.sqlResult?.sql ?? '');
  // Câu hiển thị hiện tại: SELECT SUM(amount_vnd), COUNT(*) ... WHERE kind='expense' AND date BETWEEN ... (không có danh mục).
  assert.match(sql, /category|danh mục|Ăn uống/i, `câu SQL hiển thị không có điều kiện danh mục: ${sql}`);
});

test('[S2][L-A12] thời gian chạy hiển thị phải là số đo, không phải hằng số 1 ms', async () => {
  const r = await answerPersonalLedgerQuestion({ tx: null, workspaceId: 'WS-S2', clockIso: CLOCK, question: 'tháng này tiêu bao nhiêu', factsPayload: FACTS } as any);
  // Đường không có CSDL không chạy câu SQL nào; ghi "1ms" và verifiedZeroHallucination là tự nhận.
  assert.notEqual(r.sqlResult?.executionMs, 1, 'executionMs viết cứng = 1 (ai-qa-engine.ts dòng 509)');
});
