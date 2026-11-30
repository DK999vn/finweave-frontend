import assert from 'node:assert/strict';
import test from 'node:test';
import {
  callGeminiWithWebSearch,
  extractGroundingSearchSuggestions,
  runAiAgentOrchestrator,
  searchShoppingProductsGroundedWithSuggestions,
} from '../src/runtime/ai-function-calling.ts';

function sampleFacts() {
  return {
    workspaceId: 'WS-GROUNDING',
    accounts: [
      { id: 'bank', version: 1, payload: { name: 'TPBank Chính', kind: 'bank', openingBalance: { value: '50000000', currency: 'VND' }, archived: false } },
    ],
    events: [
      { id: 'e1', version: 0, family: 'e1', payload: { kind: 'income', accountId: 'bank', amount: { value: '30000000', currency: 'VND' }, date: '2026-11-05', category: 'Thu nhập', description: 'Lương', posting: 'posted' } },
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

test('P0-10 extractGroundingSearchSuggestions parses renderedContent and webSearchQueries, and returns undefined without grounding', () => {
  assert.equal(extractGroundingSearchSuggestions({}, '2026-11-29T10:00:00Z'), undefined);
  assert.equal(extractGroundingSearchSuggestions({ groundingMetadata: {} }, '2026-11-29T10:00:00Z'), undefined);

  const parsed = extractGroundingSearchSuggestions(
    {
      groundingMetadata: {
        searchEntryPoint: {
          renderedContent: '<div class="container"><a href="https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc">Lãi suất ngân hàng</a></div>',
        },
        webSearchQueries: ['lãi suất gửi tiết kiệm vietcombank', 'lãi suất gửi tiết kiệm vietcombank', 'lãi suất bidv'],
      },
    },
    '2026-11-29T10:00:00Z',
  );
  assert(parsed);
  assert(parsed.renderedContent?.includes('vertexaisearch.cloud.google.com'));
  assert.deepEqual(parsed.queries, ['lãi suất gửi tiết kiệm vietcombank', 'lãi suất bidv']);
  assert.equal(parsed.retrievedAt, '2026-11-29T10:00:00Z');
});

test('P0-10 direct web_search and ReAct search_financial_web propagate groundingSearchSuggestions', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = ['AIza', 'SyTestGroundingSuggestions1234'].join('');

  const groundedFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        candidates: [
          {
            content: { parts: [{ text: 'Lãi suất tiết kiệm kỳ hạn 12 tháng dao động 4.6% - 5.5%/năm.' }] },
            groundingMetadata: {
              searchEntryPoint: {
                renderedContent: '<a href="https://vertexaisearch.cloud.google.com/grounding-api-redirect/xyz">Lãi suất tiết kiệm mới nhất</a>',
              },
              webSearchQueries: ['lãi suất tiết kiệm 12 tháng 2026', 'lãi suất ngân hàng hôm nay'],
              groundingChunks: [
                { web: { title: 'Vietcombank Lãi suất', uri: 'https://www.vietcombank.com.vn/lai-suat' } },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );

  try {
    const directWeb = await callGeminiWithWebSearch({
      sanitizedQuestion: 'Lãi suất gửi tiết kiệm hiện nay bao nhiêu?',
      clockIso: '2026-11-29T10:00:00Z',
      personalContextSummary: 'Thu nhập 30tr',
      fetcher: groundedFetch,
    });
    assert(directWeb);
    assert(directWeb.searchSuggestions);
    assert(directWeb.searchSuggestions.renderedContent?.includes('vertexaisearch.cloud.google.com'));
    assert.deepEqual(directWeb.searchSuggestions.queries, ['lãi suất tiết kiệm 12 tháng 2026', 'lãi suất ngân hàng hôm nay']);

    const orchestratorRes = await runAiAgentOrchestrator({
      tx: null,
      workspaceId: 'WS-GROUNDING',
      actorId: 'u1',
      clockIso: '2026-11-29T10:00:00Z',
      question: 'Lãi suất ngân hàng hiện nay mới nhất là bao nhiêu?',
      factsPayload: sampleFacts(),
      webSearchFetcher: groundedFetch,
    });
    assert.equal(orchestratorRes.mode, 'web_search');
    assert(orchestratorRes.groundingSearchSuggestions);
    assert.equal(orchestratorRes.groundingSearchSuggestions.queries.length, 2);

    let reactStep = 0;
    const reactRes = await runAiAgentOrchestrator({
      tx: null,
      workspaceId: 'WS-GROUNDING',
      actorId: 'u1',
      clockIso: '2026-11-29T10:00:00Z',
      question: 'So sánh lãi suất gửi tiết kiệm với chi tiêu của mình',
      factsPayload: sampleFacts(),
      history: [{ role: 'user', content: 'Xem sổ của tôi' }],
      webSearchFetcher: groundedFetch,
      reactFetcher: async () => {
        reactStep += 1;
        if (reactStep === 1) {
          return new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ functionCall: { name: 'search_financial_web', args: { query: 'lãi suất gửi tiết kiệm' } } }] } }],
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: 'Đã đối chiếu lãi suất với dòng tiền cá nhân.' }] } }],
          }),
          { status: 200 },
        );
      },
    });
    assert(reactRes.groundingSearchSuggestions);
    assert(reactRes.groundingSearchSuggestions.renderedContent?.includes('Lãi suất tiết kiệm mới nhất'));

    const shopGrounded = await searchShoppingProductsGroundedWithSuggestions('tai nghe chống ồn', 4_000_000, {
      fetcher: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify([
                        { title: 'Sony WH-1000XM5', priceVnd: 6500000, merchantName: 'CellphoneS', url: 'https://cellphones.com.vn/xm5', pros: ['Chống ồn tốt'], cons: ['Giá cao'] },
                        { title: 'Soundcore Space One', priceVnd: 2200000, merchantName: 'Tiki', url: 'https://tiki.vn/space-one', pros: ['Pin lâu'], cons: ['Nhựa'] },
                      ]),
                    },
                  ],
                },
                groundingMetadata: {
                  webSearchQueries: ['tai nghe chống ồn chính hãng'],
                  groundingChunks: [{ web: { title: 'CellphoneS', uri: 'https://cellphones.com.vn/xm5' } }],
                },
              },
            ],
          }),
          { status: 200 },
        ),
    });
    assert(shopGrounded);
    assert(shopGrounded.searchSuggestions);
    assert.deepEqual(shopGrounded.searchSuggestions.queries, ['tai nghe chống ồn chính hãng']);
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});
