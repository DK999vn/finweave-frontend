import assert from 'node:assert/strict';
import test from 'node:test';
import { postGeminiChat, resetGeminiChainState } from '../src/runtime/gemini-chain.ts';

// Lỗi cũ: bước lọc đánh dấu model "đang thăm dò" dù vòng lặp dừng trước khi gọi tới,
// nên model dự phòng bị kẹt HALF_OPEN và không bao giờ được gọi lại cho tới khi khởi động lại backend.
test('circuit: a recovered fallback model is still tried after the primary starts failing', async () => {
  const realFetch = globalThis.fetch;
  const realNow = Date.now;
  let now = 5_000_000;
  Date.now = () => now;
  const failing = new Set<string>();
  const calls: string[] = [];
  globalThis.fetch = (async (url: string | URL) => {
    const model = decodeURIComponent(String(url).split('/models/')[1].split(':')[0]);
    calls.push(model);
    return new Response('{}', { status: failing.has(model) || failing.has('*') ? 429 : 200 });
  }) as typeof fetch;
  resetGeminiChainState();
  const ask = () => postGeminiChat({ key: 'k', kind: 'search', body: () => ({}), attemptTimeoutMs: 2000, deadline: now + 60_000 });
  try {
    failing.add('*');
    assert.equal(await ask(), null); // mọi model hết hạn mức: circuit mở
    failing.clear();
    now += 31 * 60_000; // hết thời gian chờ
    const first = await ask();
    assert(first, 'primary answers after cooldown');
    // Model chính (đứng đầu manifest) trả lời trước nên các model sau không được gọi ở lượt này.
    const primary = first.model;
    // Giờ model chính hỏng: model dự phòng phải được gọi tới, không bị kẹt.
    failing.add(primary);
    calls.length = 0;
    const second = await ask();
    assert(second, 'a fallback model answers');
    assert.notEqual(second.model, primary);
    assert(calls.includes(second.model));
  } finally {
    globalThis.fetch = realFetch;
    Date.now = realNow;
    resetGeminiChainState();
  }
});
