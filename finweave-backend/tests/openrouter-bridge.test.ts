// Lớp chuyển tiếp Gemini -> OpenRouter (src/runtime/openrouter-bridge.ts). Không gọi mạng thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aiProviderKey,
  createOpenRouterFetch,
  geminiRequestToOpenAi,
  geminiSchemaToJsonSchema,
  newAiCallMeter,
  OPENROUTER_KEY_MARKER,
  openAiResponseToGemini,
  openRouterErrorDetail,
  withAiCallMeter,
} from '../src/runtime/openrouter-bridge.ts';

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

/** fetch giả: ghi lại yêu cầu và trả phản hồi định sẵn. */
function fakeBase(reply: (url: string, body: any) => { status?: number; json: unknown }) {
  const calls: Array<{ url: string; body: any; headers: Record<string, string> }> = [];
  const base = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, body, headers: (init?.headers ?? {}) as Record<string, string> });
    const r = reply(url, body);
    return new Response(JSON.stringify(r.json), { status: r.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  return { base, calls };
}

test('aiProviderKey: ưu tiên OpenRouter, không có thì dùng khóa Gemini, không có gì thì undefined', () => {
  assert.equal(aiProviderKey({ OPENROUTER_API_KEY: 'sk-or-x', GEMINI_API_KEY: 'g' }), OPENROUTER_KEY_MARKER);
  assert.equal(aiProviderKey({ GEMINI_API_KEY: ' g ' }), 'g');
  assert.equal(aiProviderKey({ OPENROUTER_API_KEY: '  ' }), undefined);
});

test('schema Gemini (OBJECT, nullable) đổi sang JSON Schema chữ thường', () => {
  const out = geminiSchemaToJsonSchema({
    type: 'OBJECT',
    properties: { intent: { type: 'STRING', enum: ['a', 'b'] }, so_tien: { type: 'NUMBER', nullable: true }, tags: { type: 'ARRAY', items: { type: 'STRING' } } },
    required: ['intent'],
  });
  assert.deepEqual(out, {
    type: 'object',
    properties: { intent: { type: 'string', enum: ['a', 'b'] }, so_tien: { type: ['number', 'null'] }, tags: { type: 'array', items: { type: 'string' } } },
    required: ['intent'],
    additionalProperties: false,
  });
});

test('dịch yêu cầu: system, lịch sử, gọi hàm và kết quả hàm ghép đúng id', () => {
  const out = geminiRequestToOpenAi('gemini-3.5-flash-lite', {
    systemInstruction: { parts: [{ text: 'Bạn là FinWeave' }] },
    contents: [
      { role: 'user', parts: [{ text: 'tháng này tiêu bao nhiêu' }] },
      { role: 'model', parts: [{ functionCall: { name: 'query_ledger', args: { month: '2026-12' } } }] },
      { role: 'user', parts: [{ functionResponse: { name: 'query_ledger', response: { total: 1000 } } }] },
    ],
    generationConfig: { temperature: 0.2, maxOutputTokens: 300 },
    tools: [{ functionDeclarations: [{ name: 'query_ledger', description: 'Đọc sổ', parameters: { type: 'OBJECT', properties: { month: { type: 'STRING' } } } }] }],
    toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['query_ledger'] } },
  });
  assert.equal(out.model, 'google/gemini-3.5-flash-lite');
  assert.deepEqual(out.provider, { data_collection: 'deny' });
  assert.equal(out.temperature, 0.2);
  assert.equal(out.max_tokens, 300);
  assert.deepEqual(out.messages[0], { role: 'system', content: 'Bạn là FinWeave' });
  assert.deepEqual(out.messages[1], { role: 'user', content: 'tháng này tiêu bao nhiêu' });
  const id = out.messages[2].tool_calls[0].id;
  assert.equal(out.messages[2].tool_calls[0].function.arguments, JSON.stringify({ month: '2026-12' }));
  assert.deepEqual(out.messages[3], { role: 'tool', tool_call_id: id, content: JSON.stringify({ total: 1000 }) });
  assert.equal(out.tools[0].function.parameters.type, 'object');
  assert.deepEqual(out.tool_choice, { type: 'function', function: { name: 'query_ledger' } });
});

test('dịch yêu cầu: responseSchema thành json_schema, ảnh thành image_url, ép model khi có chatModel', () => {
  const out = geminiRequestToOpenAi(
    'gemini-3.5-flash-lite',
    {
      contents: [{ role: 'user', parts: [{ text: 'đọc hóa đơn' }, { inlineData: { mimeType: 'image/png', data: 'QUJD' } }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: {} } },
    },
    'deepseek/deepseek-v4.1-flash',
  );
  assert.equal(out.model, 'deepseek/deepseek-v4.1-flash');
  assert.equal(out.response_format.type, 'json_schema');
  assert.deepEqual(out.messages[0].content[1], { type: 'image_url', image_url: { url: 'data:image/png;base64,QUJD' } });
});

test('google_search dịch sang công cụ tìm web của OpenRouter (plugins web), không gửi tools rỗng', () => {
  const out = geminiRequestToOpenAi('gemini-3.5-flash-lite', { contents: [{ role: 'user', parts: [{ text: 'tìm hoa' }] }], tools: [{ google_search: {} }] });
  assert.ok(out, 'không được trả null nữa');
  assert.deepEqual(out!.plugins, [{ id: 'web', max_results: 6 }]);
  // Gemini 3.x bắt buộc suy luận: tắt đi thì bị từ chối 400, phí một lượt 1,5 s và lượt gửi lại hết giờ (chạy thật 17/12).
  assert.deepEqual(out!.reasoning, { effort: 'low', exclude: true });
  assert.equal(out!.tools, undefined);
  assert.equal(out!.provider.data_collection, 'deny');
});

test('dịch phản hồi tìm web: annotations url_citation thành groundingMetadata.groundingChunks', () => {
  const g = openAiResponseToGemini({ choices: [{ message: { content: '[]', annotations: [
    { type: 'url_citation', url_citation: { url: 'https://flosa.vn/a', title: 'Bó hồng' } },
    { type: 'url_citation', url_citation: { url: 'http://khong-an-toan.vn/b', title: 'x' } },
  ] } }] }, 'm');
  assert.deepEqual(g.candidates[0].groundingMetadata.groundingChunks, [{ web: { uri: 'https://flosa.vn/a', title: 'Bó hồng' } }]);
});

test('dịch phản hồi: văn bản, gọi hàm và token về đúng dạng Gemini', () => {
  const g = openAiResponseToGemini(
    {
      choices: [{ finish_reason: 'tool_calls', message: { content: 'ok', tool_calls: [{ id: 'c1', function: { name: 'f', arguments: '{"a":1}' } }] } }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    },
    'gemini-3.5-flash-lite',
  );
  assert.deepEqual(g.candidates[0].content.parts, [{ text: 'ok' }, { functionCall: { name: 'f', args: { a: 1 } } }]);
  assert.equal(g.usageMetadata.totalTokenCount, 15);
});

test('lớp bọc: chỉ chặn địa chỉ Gemini, gửi tới OpenRouter với khóa Bearer, không gửi khóa giả cho Google', async () => {
  const { base, calls } = fakeBase((url) =>
    url.endsWith('/chat/completions')
      ? { json: { model: 'google/gemini-3.5-flash-lite', choices: [{ message: { content: 'xin chào' } }], usage: { prompt_tokens: 3, completion_tokens: 2, cost: 0.0001 } } }
      : { json: { ok: true } },
  );
  const f = createOpenRouterFetch(base, 'sk-or-test');
  const meter = newAiCallMeter();
  const res = await withAiCallMeter(meter, () =>
    f(GEMINI, { method: 'POST', headers: { 'x-goog-api-key': OPENROUTER_KEY_MARKER }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }] }) }),
  );
  assert.equal(res.status, 200);
  const json: any = await res.json();
  assert.equal(json.candidates[0].content.parts[0].text, 'xin chào');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(calls[0]!.headers.Authorization, 'Bearer sk-or-test');
  assert.equal(calls[0]!.body.usage.include, true);
  assert.deepEqual({ calls: meter.calls, failed: meter.failedCalls, p: meter.promptTokens, c: meter.completionTokens, cost: meter.costUsd }, { calls: 1, failed: 0, p: 3, c: 2, cost: 0.0001 });

  await f('https://example.com/x');
  assert.equal(calls[1]!.url, 'https://example.com/x', 'địa chỉ khác đi thẳng');
});

test('lớp bọc: hết tiền (402) báo như hết hạn mức (429), cả khi có google_search; lỗi được đếm', async () => {
  const { base } = fakeBase(() => ({ status: 402, json: { error: { message: 'Insufficient credits' } } }));
  const f = createOpenRouterFetch(base, 'sk-or-test');
  const meter = newAiCallMeter();
  const r1 = await withAiCallMeter(meter, () => f(GEMINI, { method: 'POST', body: JSON.stringify({ contents: [] }) }));
  assert.equal(r1.status, 429);
  const r2 = await f(GEMINI, { method: 'POST', body: JSON.stringify({ contents: [], tools: [{ google_search: {} }] }) });
  assert.equal(r2.status, 429);
  assert.equal(meter.failedCalls, 1, 'chỉ lượt trong meter được đếm');
});

test('lớp bọc: embedContent dùng /embeddings và trả { embedding: { values } }', async () => {
  const { base, calls } = fakeBase(() => ({ json: { data: [{ embedding: [0.1, 0.2] }], usage: { prompt_tokens: 4 } } }));
  const f = createOpenRouterFetch(base, 'sk-or-test');
  const res = await f('https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent', {
    method: 'POST',
    body: JSON.stringify({ content: { parts: [{ text: 'phở' }] }, outputDimensionality: 768 }),
  });
  assert.deepEqual(await res.json(), { embedding: { values: [0.1, 0.2] } });
  assert.deepEqual(calls[0]!.body, { model: 'google/gemini-embedding-2', input: 'phở', dimensions: 768 });
});

test('suy luận: tắt mặc định, chỉ bật theo thinkingBudget > 0 và không trả phần suy nghĩ', () => {
  const off = geminiRequestToOpenAi('gemini-3.5-flash-lite', { contents: [{ role: 'user', parts: [{ text: 'hi' }] }] });
  assert.deepEqual(off.reasoning, { enabled: false });
  const zero = geminiRequestToOpenAi('gemini-3.5-flash-lite', { contents: [], generationConfig: { thinkingConfig: { thinkingBudget: 0 } } });
  assert.deepEqual(zero.reasoning, { enabled: false });
  const on = geminiRequestToOpenAi('gemini-3.5-flash-lite', { contents: [], generationConfig: { thinkingConfig: { thinkingBudget: 1024, includeThoughts: true } } });
  assert.deepEqual(on.reasoning, { max_tokens: 1024, exclude: true });
});

test('model bắt buộc suy luận: gửi lại một lần với mức thấp, lần sau gửi mức thấp ngay', async () => {
  let n = 0;
  const { base, calls } = fakeBase((_url, body) => {
    n++;
    if (body.reasoning?.enabled === false) return { status: 400, json: { error: { message: 'Reasoning is mandatory for this endpoint and cannot be disabled.', code: 400 } } };
    return { json: { choices: [{ message: { content: 'ok' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } } };
  });
  const f = createOpenRouterFetch(base, 'sk-or-test', { chatModel: 'test/mandatory-reasoning' });
  const meter = newAiCallMeter();
  const r1 = await withAiCallMeter(meter, () => f(GEMINI, { method: 'POST', body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'a' }] }] }) }));
  assert.equal(r1.status, 200);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1]!.body.reasoning, { effort: 'low', exclude: true });
  await f(GEMINI, { method: 'POST', body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'b' }] }] }) });
  assert.equal(calls.length, 3, 'lần sau không gửi thử enabled:false nữa');
  assert.deepEqual(calls[2]!.body.reasoning, { effort: 'low', exclude: true });
  assert.deepEqual({ calls: meter.calls, failed: meter.failedCalls }, { calls: 1, failed: 0 });
});

test('bỏ tin nhắn rỗng (Claude từ chối) và rút lỗi thật của nhà cung cấp', () => {
  const out = geminiRequestToOpenAi('gemini-3.5-flash-lite', {
    contents: [
      { role: 'user', parts: [{ text: '' }] },
      { role: 'model', parts: [{ text: '' }] },
      { role: 'user', parts: [{ text: 'chào' }] },
    ],
  });
  assert.deepEqual(out.messages, [{ role: 'user', content: 'chào' }]);
  const raw = JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'additionalProperties must be false' } });
  const detail = openRouterErrorDetail(JSON.stringify({ error: { message: 'Provider returned error', code: 400, metadata: { raw } } }));
  assert.equal(detail, 'Provider returned error | additionalProperties must be false');
});

test('trường enum cho phép null thì enum có null (Claude); ngân sách suy luận nhỏ hơn max_tokens (Qwen)', () => {
  const sch = geminiSchemaToJsonSchema({ type: 'STRING', enum: ['expense', 'income'], nullable: true });
  assert.deepEqual(sch, { type: ['string', 'null'], enum: ['expense', 'income', null] });
  const out = geminiRequestToOpenAi('gemini-3.5-flash-lite', { contents: [], generationConfig: { maxOutputTokens: 1200, thinkingConfig: { thinkingBudget: 2048 } } });
  assert.deepEqual(out.reasoning, { max_tokens: 720, exclude: true });
});
