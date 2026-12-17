import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyUserIntentWithGemini,
  INTENT_ROUTER_RESPONSE_SCHEMA,
  parseStructuredIntentJson,
  tryHandleTwoStepIntentRouting,
} from '../src/runtime/ai-intent-router.ts';
import { parseNaturalRecordUtterance } from '../src/runtime/ai-natural-record.ts';
import { resolveAiAgentTurn } from '../src/runtime/ai-agent-pipeline.ts';
import { tryHandleLedgerQa } from '../src/runtime/ai-qa-engine.ts';
import { runAiAgentOrchestrator } from '../src/runtime/ai-function-calling.ts';
import { isUnclearOrGibberishInput } from '../src/runtime/ai-smalltalk.ts';

const CLOCK = '2026-12-03T16:00:00+07:00';

const DEMO_FACTS = {
  workspaceId: 'WS-TWOSTEP',
  tracking: '2026-12-01',
  accounts: [
    { id: 'acc-1', payload: { name: 'TPBank Chính', kind: 'bank', opening: { value: '10000000' }, archived: false } },
  ],
  events: [
    { id: 'e-inc', payload: { kind: 'income', accountId: 'acc-1', amount: { value: '33500000' }, date: '2026-12-01', category: 'Thu nhập', description: 'Lương tháng 12', posting: 'posted' } },
    { id: 'e-f1', payload: { kind: 'expense', accountId: 'acc-1', amount: { value: '52000' }, date: '2026-12-02', category: 'Ăn uống', description: 'Cơm trưa', posting: 'posted' } },
    { id: 'e-f2', payload: { kind: 'expense', accountId: 'acc-1', amount: { value: '100000' }, date: '2026-12-03', category: 'Ăn uống', description: 'Phở & cà phê', posting: 'posted' } },
    { id: 'e-rent', payload: { kind: 'expense', accountId: 'acc-1', amount: { value: '6559000' }, date: '2026-12-02', category: 'Nhà ở', description: 'Tiền thuê nhà', posting: 'posted' } },
  ],
  budgets: [],
  goals: [],
  plans: [],
};

function mockGeminiJsonFetcher(payloadText: string): { fetcher: typeof fetch; calls: Array<{ url: string; body: any }> } {
  const calls: Array<{ url: string; body: any }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, body });
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: payloadText }] } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };
  return { fetcher, calls };
}

test('Tầng 1: classifyUserIntentWithGemini sends JSON Schema Structured Outputs to lightweight model', async () => {
  const { fetcher, calls } = mockGeminiJsonFetcher(
    JSON.stringify({
      intent: 'hoi_tong_chi',
      so_tien: null,
      danh_muc: null,
      thoi_gian: '2026-12',
      mo_ta: null,
      loai_giao_dich: null,
      confidence: 0.96,
    }),
  );

  const cls = await classifyUserIntentWithGemini({
    sanitizedQuestion: 'Tháng này tôi tiêu nhiêu tiền rồi bạn ơiiii',
    clockIso: CLOCK,
    fetcher,
  });

  assert.ok(cls);
  assert.equal(cls.intent, 'hoi_tong_chi');
  assert.equal(cls.so_tien, null);
  assert.equal(cls.thoi_gian, '2026-12');
  assert.equal(cls.confidence, 0.96);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.body.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual(calls[0]!.body.generationConfig.responseSchema, INTENT_ROUTER_RESPONSE_SCHEMA);
  assert.match(calls[0]!.url, /gemini-3\.5-flash-lite/);
});

test('Tầng 2 online: "Tháng này tôi tiêu nhiêu tiền rồi bạn ơiiii" routes to exact total expense & blocks hallucinated polish', async () => {
  const router = mockGeminiJsonFetcher(
    JSON.stringify({
      intent: 'hoi_tong_chi',
      so_tien: null,
      danh_muc: null,
      thoi_gian: '2026-12',
      confidence: 0.97,
    }),
  );
  // First verify natural Gemini polish when numbers match
  const goodReply = mockGeminiJsonFetcher('Tháng 12/2026 bạn đã chi tổng cộng 6.711.000 ₫ qua 3 giao dịch rồi nhé!');
  const res = await tryHandleTwoStepIntentRouting({
    workspaceId: 'WS-TWOSTEP',
    workspaceVersion: 1,
    clockIso: CLOCK,
    question: 'Tháng này tôi tiêu nhiêu tiền rồi bạn ơiiii',
    factsPayload: DEMO_FACTS,
    routerFetcher: router.fetcher,
    replyFetcher: goodReply.fetcher,
  });

  assert.ok(res);
  assert.equal(res.mode, 'text_to_sql');
  assert.equal(res.toolCalls.length, 0);
  assert.ok(res.narrative.includes('6.711.000 ₫'), `Expected exact total 6.711.000 ₫, got: ${res.narrative}`);
  assert.equal(res.narrative.includes('Bạn muốn ghi số tiền'), false);

  // If Gemini hallucinates a different number in polish, numeric guard falls back to exact ledger text
  const hallucinatedReply = mockGeminiJsonFetcher('Tháng này bạn tiêu 99.000.000 ₫ rồi nha!');
  const resSafe = await tryHandleTwoStepIntentRouting({
    workspaceId: 'WS-TWOSTEP',
    workspaceVersion: 1,
    clockIso: CLOCK,
    question: 'Tháng này tôi tiêu nhiêu tiền rồi bạn ơiiii',
    factsPayload: DEMO_FACTS,
    routerFetcher: router.fetcher,
    replyFetcher: hallucinatedReply.fetcher,
  });
  assert.ok(resSafe);
  assert.ok(resSafe.narrative.includes('6.711.000 ₫'));
  assert.equal(resSafe.narrative.includes('99.000.000'), false);
});

test('Tầng 2 online: "Tháng này mình tiêu ăn uống bao nhiêu?" returns exact 152.000 ₫ (2 giao dịch)', async () => {
  const router = mockGeminiJsonFetcher(
    JSON.stringify({
      intent: 'hoi_theo_danh_muc',
      so_tien: null,
      danh_muc: 'Ăn uống',
      thoi_gian: '2026-12',
      confidence: 0.99,
    }),
  );
  const reply = mockGeminiJsonFetcher('Trong tháng 12/2026, khoản Ăn uống của bạn đang là 152.000 ₫ (2 giao dịch).');
  const res = await tryHandleTwoStepIntentRouting({
    workspaceId: 'WS-TWOSTEP',
    workspaceVersion: 1,
    clockIso: CLOCK,
    question: 'Tháng này mình tiêu ăn uống bao nhiêu?',
    factsPayload: DEMO_FACTS,
    routerFetcher: router.fetcher,
    replyFetcher: reply.fetcher,
  });

  assert.ok(res);
  assert.equal(res.mode, 'text_to_sql');
  assert.ok(res.narrative.includes('152.000 ₫'));
  assert.ok(res.narrative.includes('2 giao dịch'));
});

test('Tầng 2 online & offline: "?" and "khuodtkmhgnfzghgrnae không hiểu tao nói gì à?" NEVER dump cashflow report', async () => {
  assert.equal(isUnclearOrGibberishInput('?'), true);
  assert.equal(isUnclearOrGibberishInput('???'), true);
  assert.equal(isUnclearOrGibberishInput('khuodtkmhgnfzghgrnae không hiểu tao nói gì à?'), true);
  assert.equal(isUnclearOrGibberishInput('Tháng này tôi tiêu nhiêu tiền rồi bạn ơiiii'), false);
  assert.equal(isUnclearOrGibberishInput('trưa ăn phở 45k'), false);

  for (const input of ['?', 'khuodtkmhgnfzghgrnae không hiểu tao nói gì à?']) {
    // 1. Online with Gemini friendly reply
    const friendlyReply = mockGeminiJsonFetcher('Úi, đoạn vừa rồi hơi xoắn não nên mình chưa bắt được ý 😅 Bạn muốn xem chi tiêu tháng này hay ghi khoản nào cứ nhắn rõ giúp mình nhé!');
    const resOnline = await tryHandleTwoStepIntentRouting({
      workspaceId: 'WS-TWOSTEP',
      workspaceVersion: 1,
      clockIso: CLOCK,
      question: input,
      factsPayload: DEMO_FACTS,
      replyFetcher: friendlyReply.fetcher,
    });
    assert.ok(resOnline);
    assert.equal(resOnline.mode, 'qa_general');
    assert.equal(resOnline.sqlResult, undefined);
    assert.equal(resOnline.narrative.includes('Dòng tiền ròng'), false);
    assert.equal(resOnline.narrative.includes('33.500.000'), false);

    // 2. Offline orchestrator fallback (allowGemini: false)
    const resOffline = await runAiAgentOrchestrator({
      workspaceId: 'WS-TWOSTEP',
      actorId: 'u1',
      clockIso: CLOCK,
      question: input,
      factsPayload: DEMO_FACTS,
      allowGemini: false,
    });
    assert.equal(resOffline.mode, 'qa_general');
    assert.equal(resOffline.sqlResult, undefined);
    assert.equal(resOffline.narrative.includes('Dòng tiền ròng'), false);
    assert.equal(resOffline.narrative.includes('33.500.000'), false);
  }
});

test('Tầng 2 low confidence (< 0.8) or khong_ro_y_dinh skips SQL calculation and clarifies warmly', async () => {
  const lowConfRouter = mockGeminiJsonFetcher(
    JSON.stringify({
      intent: 'hoi_dong_tien',
      so_tien: null,
      danh_muc: null,
      thoi_gian: null,
      confidence: 0.45,
    }),
  );
  const clarifyReply = mockGeminiJsonFetcher('Mình chưa chắc bạn đang muốn hỏi mục nào. Bạn muốn xem tổng chi hay ghi giao dịch mới nhỉ?');

  const res = await tryHandleTwoStepIntentRouting({
    workspaceId: 'WS-TWOSTEP',
    workspaceVersion: 1,
    clockIso: CLOCK,
    question: 'mà thôi kệ đi nhé',
    factsPayload: DEMO_FACTS,
    routerFetcher: lowConfRouter.fetcher,
    replyFetcher: clarifyReply.fetcher,
  });

  assert.ok(res);
  assert.equal(res.mode, 'qa_general');
  assert.equal(res.sqlResult, undefined);
  assert.equal(res.narrative.includes('Dòng tiền ròng'), false);
});

test('Tầng 2: them_chi_tieu routes to natural-record preview; chuc_nang_khac hands off to specialists', async () => {
  const addRouter = mockGeminiJsonFetcher(
    JSON.stringify({
      intent: 'them_chi_tieu',
      so_tien: 45000,
      danh_muc: 'Ăn uống',
      thoi_gian: null,
      mo_ta: 'trưa ăn phở',
      loai_giao_dich: 'expense',
      confidence: 0.98,
    }),
  );
  const addRes = await tryHandleTwoStepIntentRouting({
    workspaceId: 'WS-TWOSTEP',
    workspaceVersion: 1,
    clockIso: CLOCK,
    question: 'trưa ăn phở 45k',
    factsPayload: DEMO_FACTS,
    routerFetcher: addRouter.fetcher,
  });
  assert.ok(addRes);
  assert.equal(addRes.mode, 'tool_proposal');
  assert.equal(addRes.toolCalls.length, 1);
  assert.equal(addRes.toolCalls[0]!.name, 'add_transaction');
  assert.equal(addRes.toolCalls[0]!.args.amountVnd, 45_000);

  const otherRouter = mockGeminiJsonFetcher(
    JSON.stringify({
      intent: 'chuc_nang_khac',
      so_tien: null,
      danh_muc: null,
      thoi_gian: null,
      confidence: 0.95,
    }),
  );
  const otherRes = await tryHandleTwoStepIntentRouting({
    workspaceId: 'WS-TWOSTEP',
    workspaceVersion: 1,
    clockIso: CLOCK,
    question: 'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
    factsPayload: DEMO_FACTS,
    routerFetcher: otherRouter.fetcher,
  });
  assert.equal(otherRes, null);
});

test('Offline regression: "Tháng này tôi tiêu nhiêu tiền rồi bạn ơiiii" never triggers natural-record and answers exact total via QA', async () => {
  const nat = parseNaturalRecordUtterance({
    text: 'Tháng này tôi tiêu nhiêu tiền rồi bạn ơiiii',
    clockIso: CLOCK,
    factsPayload: DEMO_FACTS,
    workspaceVersion: 1,
  });
  assert.equal(nat, null, 'Colloquial spending question must NOT trigger natural recording');

  // Ensure "mua nhiều đồ 200k" (with huyền tone + amount) STILL records cleanly
  const validMany = parseNaturalRecordUtterance({
    text: 'mua nhiều đồ 200k',
    clockIso: CLOCK,
    factsPayload: DEMO_FACTS,
    workspaceVersion: 1,
  });
  assert.ok(validMany && validMany.kind === 'proposals');
  assert.equal(validMany.proposals[0]!.args.amountVnd, 200_000);

  const qa = await tryHandleLedgerQa({
    tx: null,
    workspaceId: 'WS-TWOSTEP',
    clockIso: CLOCK,
    question: 'Tháng này tôi tiêu nhiêu tiền rồi bạn ơiiii',
    factsPayload: DEMO_FACTS,
  });
  assert.ok(qa, 'Ledger QA should handle colloquial "tiêu nhiêu tiền"');
  assert.ok(qa.narrative.includes('6.711.000 ₫'), `Expected 6.711.000 ₫, got: ${qa.narrative}`);
});

test('parseStructuredIntentJson handles fenced JSON and rejects invalid intent labels', () => {
  const fenced = parseStructuredIntentJson(
    '```json\n{"intent":"khong_ro_y_dinh","so_tien":null,"danh_muc":null,"thoi_gian":null,"confidence":0.92}\n```',
    'gemini-3.5-flash-lite',
  );
  assert.ok(fenced);
  assert.equal(fenced.intent, 'khong_ro_y_dinh');
  assert.equal(fenced.confidence, 0.92);

  const bad = parseStructuredIntentJson('{"intent":"unknown_label","confidence":0.9}', 'gemini-3.5-flash-lite');
  assert.equal(bad, null);
});

test('S1 regression: "đặt ngân sách ăn uống tháng này 3 triệu" never yields add_transaction even when Gemini returns 503', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = 'fake-s1-503-key';
  globalThis.fetch = (async () => new Response('overloaded', { status: 503 })) as typeof fetch;
  try {
    const res = await resolveAiAgentTurn({
      tx: null,
      workspaceId: 'WS-TWOSTEP',
      workspaceVersion: 1,
      actorId: 'u1',
      clockIso: CLOCK,
      question: 'đặt ngân sách ăn uống tháng này 3 triệu',
      effectiveQuestion: 'đặt ngân sách ăn uống tháng này 3 triệu',
      factsPayload: DEMO_FACTS,
      isReadOnly: false,
    });
    assert.equal(res.toolCalls.some((t) => t.name === 'add_transaction'), false);
    const budget = res.toolCalls.find((t) => t.name === 'create_budget');
    assert.ok(budget, `Expected create_budget, got mode=${res.mode}`);
    assert.equal(budget.args.amountVnd, 3_000_000);
    assert.equal(budget.args.category, 'Ăn uống');
  } finally {
    globalThis.fetch = prevFetch;
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGemini;
  }
});

test('S1 regression: short account follow-up "ví momo" continues pending multi-item record proposal', async () => {
  const twoAccountFacts = {
    ...DEMO_FACTS,
    accounts: [
      ...DEMO_FACTS.accounts,
      { id: 'acc-momo', payload: { name: 'Ví MoMo', kind: 'wallet', opening: { value: '2000000' }, archived: false } },
    ],
  };
  const first = await resolveAiAgentTurn({
    tx: null,
    workspaceId: 'WS-TWOSTEP',
    workspaceVersion: 1,
    actorId: 'u1',
    clockIso: CLOCK,
    question: 'mua sách 120k với áo 250k',
    effectiveQuestion: 'mua sách 120k với áo 250k',
    factsPayload: twoAccountFacts,
    allowGemini: false,
  });
  assert.ok(first.needInput?.missingFields.includes('accountId'));
  assert.match(first.needInput!.prompt, /120\.000/);
  assert.match(first.needInput!.prompt, /250\.000/);

  const second = await resolveAiAgentTurn({
    tx: null,
    workspaceId: 'WS-TWOSTEP',
    workspaceVersion: 1,
    actorId: 'u1',
    clockIso: CLOCK,
    question: 'ví momo',
    effectiveQuestion: 'ví momo',
    factsPayload: twoAccountFacts,
    history: [
      { role: 'user', content: 'mua sách 120k với áo 250k' },
      { role: 'assistant', content: first.narrative },
    ],
    allowGemini: false,
  });
  const amounts = second.toolCalls.filter((t) => t.name === 'add_transaction').map((t) => Number(t.args.amountVnd)).sort((a, b) => a - b);
  assert.deepEqual(amounts, [120_000, 250_000]);
  assert.ok(second.toolCalls.every((t) => t.args.accountId === 'acc-momo'));
});
