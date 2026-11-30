import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  GEMINI_FUNCTION_DECLARATIONS,
  REACT_TOOL_DECLARATIONS,
  executeConfirmedToolCall,
  isNeedInput,
  runAiAgentOrchestrator,
  runGeminiReActLoop,
} from '../src/runtime/ai-function-calling.ts';
import { ApiError } from '../src/runtime/errors.ts';

function sampleFacts() {
  return {
    workspaceId: 'WS-NODEF',
    accounts: [
      { id: 'acc-1', version: 1, payload: { name: 'TPBank Chính', kind: 'bank', openingBalance: { value: '15000000', currency: 'VND' }, archived: false } },
    ],
    events: [
      { id: 'ev-1', version: 1, family: 'ev-1', payload: { kind: 'income', accountId: 'acc-1', amount: { value: '20000000', currency: 'VND' }, date: '2026-11-01', category: 'Thu nhập', description: 'Lương', posting: 'posted' } },
    ],
    budgets: [],
    goals: [],
    plans: [],
    allocations: [],
    links: [],
    holdings: [],
    movements: [],
    quotes: [],
    quoteBasis: [],
    sources: [],
    history: [],
    lines: [],
  };
}

test('P0-08 static check: tool schemas and handlers contain zero default amounts, dates, or categories', async () => {
  const allDeclarations = [...GEMINI_FUNCTION_DECLARATIONS, ...REACT_TOOL_DECLARATIONS];
  for (const decl of allDeclarations) {
    const props = (decl.parameters as { properties?: Record<string, Record<string, unknown>> })?.properties ?? {};
    for (const [propName, schema] of Object.entries(props)) {
      assert.equal('default' in schema, false, `${decl.name}.${propName} must not declare a default value`);
    }
    const req = (decl.parameters as { required?: readonly string[] })?.required ?? [];
    assert.equal(req.includes('category'), false, `${decl.name} must not require category (otherwise Gemini hallucinates it)`);
    assert.equal(req.includes('date'), false, `${decl.name} must not require date (otherwise Gemini hallucinates it)`);
  }

  const addTxDecl = GEMINI_FUNCTION_DECLARATIONS.find((d) => d.name === 'add_transaction');
  assert(addTxDecl);
  assert.deepEqual([...addTxDecl.parameters.required], ['kind', 'amountVnd', 'description']);

  const createBudgetDecl = GEMINI_FUNCTION_DECLARATIONS.find((d) => d.name === 'create_budget');
  assert(createBudgetDecl);
  assert.deepEqual([...createBudgetDecl.parameters.required], ['month', 'amountVnd']);

  const billDecl = REACT_TOOL_DECLARATIONS.find((d) => d.name === 'prepare_bill_or_checkout');
  assert(billDecl);
  assert.deepEqual([...billDecl.parameters.required], ['merchantCanonical', 'amountVnd']);

  const sourcePath = fileURLToPath(new URL('../src/runtime/ai-function-calling.ts', import.meta.url));
  const source = await readFile(sourcePath, 'utf8');
  const bannedFallbackTokens = [
    '50_000',
    '4_000_000',
    '2_000_000',
    '865_000',
    '3_000_000',
    '25_000_000',
    '5_000_000',
    "'500000000'",
    "'5000000'",
    '100_000',
    "'2030-12-31'",
    '265_000',
    '220_000',
    "'Bạn bè'",
  ];
  for (const token of bannedFallbackTokens) {
    assert.equal(source.includes(token), false, `Found banned hardcoded fallback ${token} in ai-function-calling.ts`);
  }
});

test('P0-08 orchestrator returns NEED_INPUT instead of fabricating missing amounts, categories, or counterparties', async () => {
  const facts = sampleFacts();

  const missingTxAmt = await runAiAgentOrchestrator({
    tx: null,
    workspaceId: 'WS-NODEF',
    actorId: 'u1',
    clockIso: '2026-11-25T10:00:00+07:00',
    question: 'Thêm giao dịch chi uống cà phê hôm nay',
    factsPayload: facts,
    allowGemini: false,
  });
  assert.equal(missingTxAmt.toolCalls.length, 0);
  assert.equal(isNeedInput(missingTxAmt.needInput), true);
  assert(missingTxAmt.needInput!.missingFields.includes('amountVnd'));

  const missingTxCat = await runAiAgentOrchestrator({
    tx: null,
    workspaceId: 'WS-NODEF',
    actorId: 'u1',
    clockIso: '2026-11-25T10:00:00+07:00',
    question: 'Thêm giao dịch chi 50k hôm nay',
    factsPayload: facts,
    allowGemini: false,
  });
  assert.equal(missingTxCat.toolCalls.length, 0);
  assert.equal(isNeedInput(missingTxCat.needInput), true);
  assert(missingTxCat.needInput!.missingFields.includes('category'));

  const missingBudget = await runAiAgentOrchestrator({
    tx: null,
    workspaceId: 'WS-NODEF',
    actorId: 'u1',
    clockIso: '2026-11-25T10:00:00+07:00',
    question: 'Tạo ngân sách tháng 11',
    factsPayload: facts,
    allowGemini: false,
  });
  assert.equal(missingBudget.toolCalls.length, 0);
  assert.equal(isNeedInput(missingBudget.needInput), true);
  assert(missingBudget.needInput!.missingFields.includes('amountVnd'));
  assert(missingBudget.needInput!.missingFields.includes('category'));

  const missingBillAmt = await runAiAgentOrchestrator({
    tx: null,
    workspaceId: 'WS-NODEF',
    actorId: 'u1',
    clockIso: '2026-11-25T10:00:00+07:00',
    question: 'Thanh toán hóa đơn điện EVN bằng Ví Ủy Quyền AI',
    factsPayload: facts,
    allowGemini: false,
  });
  assert.equal(missingBillAmt.toolCalls.length, 0);
  assert.equal(isNeedInput(missingBillAmt.needInput), true);
  assert(missingBillAmt.needInput!.missingFields.includes('amountVnd'));

  const missingDebtParty = await runAiAgentOrchestrator({
    tx: null,
    workspaceId: 'WS-NODEF',
    actorId: 'u1',
    clockIso: '2026-11-25T10:00:00+07:00',
    question: 'Ghi sổ nợ 200k',
    factsPayload: facts,
    allowGemini: false,
  });
  assert.equal(missingDebtParty.toolCalls.length, 0);
  assert.equal(isNeedInput(missingDebtParty.needInput), true);
  assert(missingDebtParty.needInput!.missingFields.includes('counterparty'));

  const missingRulePct = await runAiAgentOrchestrator({
    tx: null,
    workspaceId: 'WS-NODEF',
    actorId: 'u1',
    clockIso: '2026-11-25T10:00:00+07:00',
    question: 'Tạo quy tắc tự động khi lương về trích tiết kiệm',
    factsPayload: facts,
    allowGemini: false,
  });
  assert.equal(missingRulePct.toolCalls.length, 0);
  assert.equal(isNeedInput(missingRulePct.needInput), true);
  assert(missingRulePct.needInput!.missingFields.includes('percentOrAmount'));
});

test('P0-08 ReAct loop returns NEED_INPUT payloads when tool calls omit required money/category fields', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'fake-p0-08-key';
  const capturedToolResponses: any[] = [];
  let round = 0;

  const mockFetch: typeof fetch = async (_url, init) => {
    round += 1;
    const body = JSON.parse(String(init?.body ?? '{}'));
    if (round === 1) {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: 'model',
                parts: [
                  { functionCall: { name: 'propose_ledger_action', args: { action: 'add_transaction', kind: 'expense', description: 'Ăn trưa' } } },
                  { functionCall: { name: 'evaluate_purchase_affordability', args: { title: 'Tai nghe' } } },
                  { functionCall: { name: 'prepare_bill_or_checkout', args: { merchantCanonical: 'EVN Điện lực' } } },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    capturedToolResponses.push(body.contents.at(-1));
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              role: 'model',
              parts: [{ text: 'Mình cần bạn bổ sung số tiền và danh mục trước khi tạo đề xuất.' }],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    const res = await runGeminiReActLoop({
      workspaceId: 'WS-NODEF',
      turnId: 'turn-p0-08',
      clockIso: '2026-11-25T10:00:00+07:00',
      question: 'Ghi giúp khoản ăn trưa',
      sanitizedQuestion: 'Ghi giúp khoản ăn trưa',
      factsPayload: sampleFacts(),
      sensitiveList: [],
      pii: { redactedCount: 0, redactedTypes: [] },
      history: [],
      marketProvider: { goldQuote: async () => null as any, stockQuotes: async () => [] },
      reactFetcher: mockFetch,
    });
    assert(res !== null);
    assert.equal(res.toolCalls.length, 0);
    assert.equal(capturedToolResponses.length, 1);
    const fnResps = capturedToolResponses[0].parts.map((p: any) => p.functionResponse.response);
    assert.equal(fnResps.length, 3);
    for (const r of fnResps) {
      assert.equal(r.code, 'NEED_INPUT');
      assert(Array.isArray(r.missingFields) && r.missingFields.length > 0);
    }
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test('P0-08 executeConfirmedToolCall rejects missing required args with NEED_INPUT', async () => {
  const facts = sampleFacts();
  const fakeTx: any = {
    async query(sql: string) {
      if (sql.includes('FROM fw_ai.workspace_ai_settings')) return { rows: [], rowCount: 0 };
      if (sql.includes('FROM fw_business.facts')) return { rows: [{ payload: facts, recorded_at: new Date().toISOString() }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    },
    async one(sql: string) {
      if (sql.includes('FROM fw_business.facts')) return { payload: facts, recorded_at: new Date().toISOString() };
      return null;
    },
  };
  const fakeParams = {
    tx: fakeTx,
    config: {} as any,
    actor: { now: Date.parse('2026-11-25T10:00:00Z'), identity: { id: 'u1', name: 'Tester' } } as any,
    workspace: { id: 'WS-NODEF', version: 1, tracking_start: '2026-01-01' },
    runtimeStateDir: '.',
  };

  await assert.rejects(
    () => executeConfirmedToolCall({ ...fakeParams, toolName: 'add_transaction', args: { kind: 'expense', category: 'Ăn uống', date: '2026-11-25' } }),
    (err: unknown) => err instanceof ApiError && err.code === 'NEED_INPUT' && err.status === 400,
  );
  await assert.rejects(
    () => executeConfirmedToolCall({ ...fakeParams, toolName: 'add_transaction', args: { kind: 'expense', amountVnd: 50000, date: '2026-11-25' } }),
    (err: unknown) => err instanceof ApiError && err.code === 'NEED_INPUT' && err.status === 400,
  );
  await assert.rejects(
    () => executeConfirmedToolCall({ ...fakeParams, toolName: 'add_transaction', args: { kind: 'expense', amountVnd: 50000, category: 'Ăn uống' } }),
    (err: unknown) => err instanceof ApiError && err.code === 'NEED_INPUT' && err.status === 400,
  );
  await assert.rejects(
    () => executeConfirmedToolCall({ ...fakeParams, toolName: 'create_budget', args: { month: '2026-11', category: 'Ăn uống' } }),
    (err: unknown) => err instanceof ApiError && err.code === 'NEED_INPUT' && err.status === 400,
  );
  await assert.rejects(
    () => executeConfirmedToolCall({ ...fakeParams, toolName: 'create_plan_and_aim', args: { goalInput: { name: 'Mua xe' }, planItemInput: {} } }),
    (err: unknown) => err instanceof ApiError && err.code === 'NEED_INPUT' && err.status === 400,
  );
  await assert.rejects(
    () => executeConfirmedToolCall({ ...fakeParams, toolName: 'manage_debts_shared_funds', args: { action: 'create', amountVnd: 100000 } }),
    (err: unknown) => err instanceof ApiError && err.code === 'NEED_INPUT' && err.status === 400,
  );
  await assert.rejects(
    () => executeConfirmedToolCall({ ...fakeParams, toolName: 'manage_automation_rules', args: { action: 'create', name: 'Rule' } }),
    (err: unknown) => err instanceof ApiError && err.code === 'NEED_INPUT' && err.status === 400,
  );
});
