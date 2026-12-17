// Agent v2 chạy qua app thật (Postgres nhúng, /v2/ai/agent, /v2/ai/tool-execute) với model giả kiểu OpenAI.
// Kiểm: thẻ của v2 lưu được qua cổng Xác nhận; lượt sau thấy thẻ lượt trước (đọc theo conversationId) và biết thẻ nào
// đã vào sổ; câu tiếp nối "ví momo" ra lại đủ hai thẻ với đúng tài khoản. Không gọi mạng.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { canRunCluster, fold, startProdLikeApp, vnToday, writeProposals, type ProdApp } from './harness.ts';

if (!canRunCluster) {
  test('[v2][tích hợp] cần PostgreSQL', { skip: true }, () => {});
} else {
  let app: ProdApp;
  let conv: ReturnType<ProdApp['conversation']>;
  const original = globalThis.fetch;
  const saved = { agent: process.env.FW_AI_AGENT, key: process.env.OPENROUTER_API_KEY, gemini: process.env.GEMINI_API_KEY };
  const modelBodies: any[] = [];

  const reply = (message: Record<string, unknown>) =>
    new Response(JSON.stringify({ model: 'google/gemini-fake', choices: [{ message: { role: 'assistant', ...message }, finish_reason: 'stop' }], usage: {} }), { status: 200 });
  const toolCall = (name: string, args: unknown) => reply({ content: null, tool_calls: [{ id: `call_${modelBodies.length}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] });

  /** Model giả: đọc câu hỏi ở cuối tin nhắn người dùng và trả lời như một model gọi công cụ đúng cách. */
  function fakeModel(body: any): Response {
    modelBodies.push(body);
    const msgs: any[] = body.messages;
    if (msgs.at(-1).role === 'tool') return reply({ content: 'Mình đã chuẩn bị thẻ, bạn kiểm tra rồi bấm Xác nhận để lưu.' });
    const userText = String(msgs.at(-1).content);
    const q = fold(userText.split('</trang_thai>').pop() ?? '');
    const today = vnToday();
    if (q.includes('pho')) return toolCall('propose_transactions', { items: [{ kind: 'expense', amount_vnd: 45_000, date: today, description: 'phở trưa', category: 'Ăn uống' }] });
    const items = (account?: string) => [
      { kind: 'expense', amount_vnd: 120_000, date: today, description: 'mua sách', category: 'Mua sắm', ...(account ? { account } : {}) },
      { kind: 'expense', amount_vnd: 250_000, date: today, description: 'mua áo', category: 'Mua sắm', ...(account ? { account } : {}) },
    ];
    if (q.includes('mua sach')) return toolCall('propose_transactions', { items: items() });
    if (q.includes('vi momo')) {
      const accLine = userText.match(/Tài khoản \(cái đầu là tài khoản chính\): (.*)\./)?.[1] ?? '';
      const names = accLine.split(', ').map((s) => s.replace(/ \([^)]*\)$/, ''));
      return toolCall('propose_transactions', { items: items(names.find((n) => fold(n).includes('momo')) ?? names[1]) });
    }
    return reply({ content: 'Mình chuyên về tài chính cá nhân.' });
  }

  before(async () => {
    process.env.FW_AI_AGENT = 'v2';
    process.env.OPENROUTER_API_KEY = 'test-only-fake-openrouter-key';
    delete process.env.GEMINI_API_KEY;
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
      if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return original(input, init);
      if (url.hostname === 'openrouter.ai') return fakeModel(JSON.parse(String(init?.body ?? '{}')));
      throw new TypeError('fetch failed (network disabled in v2 integration test)');
    }) as typeof fetch;
    app = await startProdLikeApp('pb-v2');
    // Web luôn gửi selectedContext (Assistant.tsx); v2 phải chạy cả khi có nó.
    const month = vnToday().slice(0, 7);
    const next = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)).toISOString().slice(0, 10);
    conv = app.conversation({ selectedContext: { route: '/tong-quan', period: { start: month + '-01', end: next } } });
  }, { timeout: 300_000 });

  after(async () => {
    globalThis.fetch = original;
    for (const [k, v] of [['FW_AI_AGENT', saved.agent], ['OPENROUTER_API_KEY', saved.key], ['GEMINI_API_KEY', saved.gemini]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await app?.close();
  });

  test('[v2][tích hợp] thẻ ghi của v2 lưu được qua cổng Xác nhận, đúng 1 giao dịch', { timeout: 120_000 }, async () => {
    const before = await app.ledger.count();
    const res = await conv.say('trưa ăn phở bốn lăm nghìn');
    assert.equal(res.status, 200, res.raw.slice(0, 300));
    assert.match(String(res.body.model), /Agent v2/);
    const cards = writeProposals(res.body);
    assert.equal(cards.length, 1);
    assert.equal(await app.ledger.count(), before, 'chưa bấm Xác nhận mà sổ đã đổi');
    const ex = await app.confirm(cards[0]!);
    assert.equal(ex.statusCode, 200, ex.body.slice(0, 300));
    assert.equal(await app.ledger.count(), before + 1);
  });

  test('[v2][tích hợp] lượt sau thấy thẻ lượt trước đã vào sổ; một câu hai khoản ra hai thẻ', { timeout: 120_000 }, async () => {
    const res = await conv.say('mua sách 120k với áo 250k');
    assert.equal(res.status, 200, res.raw.slice(0, 300));
    const state = String(modelBodies.filter((b) => b.messages.at(-1).role === 'user').at(-1).messages.at(-1).content);
    assert.match(state, /Thẻ đề xuất ở lượt trước[\s\S]*45\.000 ₫[\s\S]*ĐÃ có trong sổ/);
    assert.match(state, /Người dùng đang xem: màn \/tong-quan, kỳ /);
    assert.deepEqual(writeProposals(res.body).map((t) => Number(t.args.amountVnd)), [120_000, 250_000]);
  });

  test('[v2][tích hợp] "ví momo" nối tiếp hai thẻ đang chờ, ra lại đủ hai thẻ với tài khoản mới', { timeout: 120_000 }, async () => {
    const pending = writeProposals((conv.turns.at(-1)!.answer));
    const res = await conv.say('ví momo');
    assert.equal(res.status, 200, res.raw.slice(0, 300));
    const state = String(modelBodies.filter((b) => b.messages.at(-1).role === 'user').at(-1).messages.at(-1).content);
    assert.match(state, /120\.000 ₫[^\n]*chưa thấy trong sổ/);
    assert.match(state, /250\.000 ₫[^\n]*chưa thấy trong sổ/);
    const cards = writeProposals(res.body);
    assert.deepEqual(cards.map((t) => Number(t.args.amountVnd)), [120_000, 250_000]);
    assert.notEqual(cards[0]!.args.accountId, pending[0]!.args.accountId, 'tài khoản không đổi theo câu "ví momo"');
  });
}
