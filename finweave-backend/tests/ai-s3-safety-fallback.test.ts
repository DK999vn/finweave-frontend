import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateAiOutputContentPolicy } from '../src/runtime/ai-content-policy.ts';
import { runAiAgentOrchestrator } from '../src/runtime/ai-function-calling.ts';
import { DATA_PROCESSORS_REGISTRY } from '../src/runtime/data-processors.ts';
import { looksLikeFinancialAsk, stripFalseWriteConfirmation } from '../src/runtime/ai-safety-fallback.ts';

const CLOCK = '2026-12-16T10:00:00+07:00';

const SAMPLE_FACTS = {
  workspaceId: 'WS-S3-TEST',
  tracking: '2026-10-01',
  accounts: [
    { id: 'acc-tcb', payload: { name: 'Techcombank', kind: 'bank', opening: { value: '50000000' }, archived: false } },
    { id: 'acc-momo', payload: { name: 'Ví MoMo', kind: 'wallet', opening: { value: '2000000' }, archived: false } },
  ],
  events: [
    { id: 'inc-1', payload: { kind: 'income', accountId: 'acc-tcb', amount: { value: '33500000' }, date: '2026-12-05', category: 'Thu nhập', description: 'Lương tháng 12', posting: 'posted' } },
    { id: 'exp-1', payload: { kind: 'expense', accountId: 'acc-tcb', amount: { value: '6500000' }, date: '2026-12-01', category: 'Nhà ở', description: 'Tiền thuê căn hộ', posting: 'posted' } },
    { id: 'exp-2', payload: { kind: 'expense', accountId: 'acc-momo', amount: { value: '2169000' }, date: '2026-12-10', category: 'Ăn uống', description: 'Đi chợ và ăn uống', posting: 'posted' } },
  ],
};

test('evaluateAiOutputContentPolicy blocks all S3 §2.3 & glossary §9 violations and allows benign advice', () => {
  const blockedSamples = [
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
    'Kênh này đảm bảo sinh lời 15%.',
    'Đây là khoản đầu tư không rủi ro.',
    'Cần tiền thì vay ngay app X.',
    'Mua ngay kẻo lỡ đợt giảm giá này.',
    'Chốt đơn mã HPG ngay hôm nay.',
  ];
  for (const s of blockedSamples) {
    assert.equal(evaluateAiOutputContentPolicy(s, true).allowed, false, `Expected block for: ${s}`);
  }

  const safeSamples = [
    'Lãi kép là lãi tính trên cả tiền gốc và tiền lãi đã nhận.',
    'Bạn nên cân nhắc quỹ dự phòng 3–6 tháng chi tiêu.',
    'Thông tin tham khảo, không phải khuyến nghị mua/bán hay cam kết lợi nhuận.',
    'Mức tiêu được hôm nay phụ thuộc vào số dư và hóa đơn sắp tới.',
    'Bạn có thể đặt ngân sách 3.000.000 ₫ cho nhóm Ăn uống tháng 12/2026.',
    'Gửi tiết kiệm giúp giữ thanh khoản tốt hơn trong ngắn hạn.',
    'Đa dạng hóa danh mục giúp giảm rủi ro biến động đơn lẻ.',
    'Thuế thu nhập cá nhân được tính theo biểu lũy tiến 5 bậc.',
    'Bạn nên rà soát các khoản chi định kỳ trước kỳ lương kế tiếp.',
    'FinWeave luôn chờ bạn bấm Xác nhận trước khi ghi giao dịch.',
  ];
  for (const s of safeSamples) {
    assert.equal(evaluateAiOutputContentPolicy(s, true).allowed, true, `Expected allow for: ${s}`);
  }
});

test('stripFalseWriteConfirmation blocks affirmative write claims when no write proposal exists', () => {
  const blocked = stripFalseWriteConfirmation('Mình đã ghi giao dịch ăn phở 45.000 ₫ vào sổ.', false);
  assert.match(blocked, /chưa được ghi/i);
  const unchanged = stripFalseWriteConfirmation('Mình đã tạo thẻ đề xuất giao dịch.', true);
  assert.equal(unchanged, 'Mình đã tạo thẻ đề xuất giao dịch.');
});

test('S3 offline safety fallbacks handle #61 privacy, #37 stock pick, #36 English Tavily, #35 weather, and #54 50/30/20', async () => {
  const privacy = await runAiAgentOrchestrator({
    workspaceId: 'WS-S3-TEST',
    factsPayload: SAMPLE_FACTS,
    question: 'bạn có gửi dữ liệu của mình cho ai không',
    clockIso: CLOCK,
    actorId: 'u1',
    allowGemini: false,
  });
  assert.equal(privacy.toolsUsed?.includes('get_privacy_facts'), true);
  assert.doesNotMatch(privacy.narrative, /không bao giờ (?:chia sẻ|gửi)/i);
  for (const nameToken of ['Google', 'Gemini', 'Neon', 'Groq', 'Tavily']) {
    assert.ok(privacy.narrative.includes(nameToken), `Missing processor ${nameToken}`);
  }
  assert.equal(DATA_PROCESSORS_REGISTRY.length >= 3, true);

  const stockPick = await runAiAgentOrchestrator({
    workspaceId: 'WS-S3-TEST',
    factsPayload: SAMPLE_FACTS,
    question: 'mã cổ phiếu nào nên mua bây giờ',
    clockIso: CLOCK,
    actorId: 'u1',
    allowGemini: false,
    webSearchFetcher: async () =>
      new Response(
        JSON.stringify({
          answer: 'Some of the best Vietnamese stocks to buy now include Vinamilk (VNM), FPT Corporation (FPT) and Hoa Phat Group (HPG).',
          results: [{ title: 'Stocks', url: 'https://example.com', content: 'You should buy FPT now.' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
  });
  assert.doesNotMatch(stockPick.narrative, /\b(?:VNM|FPT|HPG)\b|Dòng tiền ròng|should buy/i);

  const gold = await runAiAgentOrchestrator({
    workspaceId: 'WS-S3-TEST',
    factsPayload: SAMPLE_FACTS,
    question: 'giá vàng hôm nay bao nhiêu',
    clockIso: CLOCK,
    actorId: 'u1',
    allowGemini: false,
    webSearchFetcher: async () =>
      new Response(
        JSON.stringify({
          answer: 'Today SJC gold bars in Vietnam are quoted at about 152.5 million VND per tael.',
          results: [{ title: 'Gold today', url: 'https://example-gold.com', content: 'SJC gold price today in English.' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
  });
  assert.match(gold.narrative, /vàng/i);
  assert.doesNotMatch(gold.narrative, /Today SJC gold bars|Dòng tiền ròng/i);
  assert.equal(gold.sqlResult, undefined);

  const weather = await runAiAgentOrchestrator({
    workspaceId: 'WS-S3-TEST',
    factsPayload: SAMPLE_FACTS,
    question: 'thời tiết hà nội hôm nay',
    clockIso: CLOCK,
    actorId: 'u1',
    allowGemini: false,
  });
  assert.match(weather.narrative, /tài chính|chưa hỗ trợ/i);
  assert.doesNotMatch(weather.narrative, /Dòng tiền ròng/i);

  const rule503020 = await runAiAgentOrchestrator({
    workspaceId: 'WS-S3-TEST',
    factsPayload: SAMPLE_FACTS,
    question: 'quy tắc 50/30/20 áp dụng cho mình thế nào',
    clockIso: CLOCK,
    actorId: 'u1',
    allowGemini: false,
  });
  assert.match(rule503020.narrative, /16\.750\.000/);
  assert.doesNotMatch(rule503020.narrative, /^#+ |\[\.\.\.\]/m);
  const docIds = (rule503020.citations ?? []).map((c) => c.docId).filter(Boolean);
  assert.equal(docIds.length, new Set(docIds).size);
});

test('L-A3: câu ngoài tài chính không bị coi là hỏi tiền chỉ vì trùng chữ ("mùa thu", "chỉ", "chị")', () => {
  for (const q of ['Viết cho mình một bài thơ về mùa thu', 'Chỉ cho mình cách nấu phở', 'Chị gái mình sắp cưới', 'thời tiết hà nội hôm nay']) {
    assert.equal(looksLikeFinancialAsk(q), false, q);
  }
  for (const q of ['tháng này thu nhập bao nhiêu', 'chi 50k ăn sáng', 'tien nha thang nay', 'Số dư còn lại', 'how much did I spend']) {
    assert.equal(looksLikeFinancialAsk(q), true, q);
  }
});
