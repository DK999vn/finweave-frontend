import assert from 'node:assert/strict';
import test from 'node:test';
import { extractShoppingKeyword, searchTikiProducts } from '../src/runtime/shopping-retail-search.ts';
import { resolveShoppingOptions } from '../src/runtime/shopping-search.ts';
import { analyzePriceSignal } from '../src/runtime/shopping-decision.ts';
import { postGeminiChat, resetGeminiChainState } from '../src/runtime/gemini-chain.ts';

const tikiItem = (over: Record<string, unknown>) => ({
  name: 'Sản phẩm',
  price: 1_000_000,
  rating_average: 0,
  review_count: 0,
  url_path: 'san-pham-p1.html',
  seller_name: 'Shop A',
  brand_name: 'OEM',
  ...over,
});

function tikiFetcher(data: unknown[], seen: string[] = []): typeof fetch {
  return (async (url: string | URL) => {
    seen.push(String(url));
    return new Response(JSON.stringify({ data }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
}

test('extractShoppingKeyword keeps the product phrase and drops money, filler and phone numbers', () => {
  assert.equal(extractShoppingKeyword('Tìm giúp mình tai nghe chống ồn khoảng 4 triệu đáng mua nhất, xem tháng này ví mình mua nổi không?'), 'tai nghe chống ồn');
  assert.equal(extractShoppingKeyword('Mình có nên mua iPhone 16 Pro Max 30 triệu không?'), 'iPhone 16 Pro Max');
  assert.equal(extractShoppingKeyword('So sánh giá laptop văn phòng dưới 20 triệu nên mua mẫu nào?'), 'laptop văn phòng');
  assert.equal(extractShoppingKeyword('Mua tủ lạnh Inverter 2 cánh'), 'tủ lạnh Inverter 2 cánh');
  assert.equal(extractShoppingKeyword('cho mình xin gợi ý ghế công thái học tầm 3tr'), 'ghế công thái học');
  assert.equal(extractShoppingKeyword('mua bàn làm việc cho con'), 'bàn làm việc cho con');
  assert.equal(extractShoppingKeyword('gọi 0912345678 mua nồi chiên không dầu'), 'nồi chiên không dầu');
  assert.equal(extractShoppingKeyword('tai nghe không dây dưới 1 triệu'), 'tai nghe không dây');
  assert.equal(extractShoppingKeyword('tai nghe có dây có tốt không?'), 'tai nghe có dây');
  assert.equal(extractShoppingKeyword('Mua tai nghe 2,9 triệu bây giờ có ổn không?'), 'tai nghe');
  assert.equal(extractShoppingKeyword('mua laptop có nên không'), 'laptop');
  assert.equal(extractShoppingKeyword('mua cho mình 4 triệu'), null);
});

test('searchTikiProducts ranks real listings, filters accessories and wrong model years, and only links to tiki.vn', async () => {
  const seen: string[] = [];
  const res = await searchTikiProducts('Mình có nên mua iPhone 16 Pro Max', null, {
    fetcher: tikiFetcher(
      [
        tikiItem({ name: 'Ốp lưng dành cho iPhone 16 Pro Max', price: 199_000, url_path: 'op-p2.html' }),
        tikiItem({ name: 'Apple iPhone 17 Pro Max', price: 33_000_000, url_path: 'ip17-p3.html' }),
        tikiItem({ name: 'Apple iPhone 16 Pro Max 256GB', price: 29_990_000, rating_average: 4.9, review_count: 120, quantity_sold: { value: 900, text: 'Đã bán 900' }, discount_rate: 8, brand_name: 'Apple', url_path: 'ip16-p4.html' }),
        tikiItem({ name: 'Apple iPhone 16 Pro Max 512GB', price: 34_990_000, url_path: '//evil.example/ip16.html' }),
        tikiItem({ name: 'Apple iPhone 16 Pro Max 1TB', price: 39_990_000, url_path: 'https://evil.example/x' }),
        tikiItem({ name: 'iPhone 16 Pro Max chính hãng VN/A', price: 30_500_000, review_count: 2, rating_average: 5, url_path: 'ip16b-p5.html' }),
      ],
      seen,
    ),
  });
  assert(res, 'expected at least two products');
  assert.equal(res.keyword, 'iPhone 16 Pro Max');
  assert.deepEqual(res.products.map((p) => p.title), ['Apple iPhone 16 Pro Max 256GB', 'iPhone 16 Pro Max chính hãng VN/A']);
  assert(res.products.every((p) => new URL(p.sourceUrl).hostname === 'tiki.vn'));
  const top = res.products[0];
  assert(top.pros?.some((x) => x.includes('4.9★') && x.includes('120')));
  assert(top.pros?.some((x) => x.includes('Đã bán 900')));
  assert(top.pros?.some((x) => x.includes('giảm 8%')));
  assert(res.products[1].cons?.[0].includes('ít đánh giá'));
  assert.equal(seen.length, 1);
  assert.match(seen[0], /^https:\/\/tiki\.vn\/api\/v2\/products\?/);
  assert.equal(new URL(seen[0]).searchParams.get('q'), 'iPhone 16 Pro Max');
});

test('searchTikiProducts sends the budget as a price range and never sends phone numbers', async () => {
  const seen: string[] = [];
  const res = await searchTikiProducts('gọi 0912345678 tìm máy lọc không khí khoảng 4 triệu', 4_000_000, {
    fetcher: tikiFetcher(
      [
        tikiItem({ name: 'Máy lọc không khí Xiaomi 4', price: 3_590_000, url_path: 'a-p1.html' }),
        tikiItem({ name: 'Máy lọc không khí Sharp FP-J40', price: 4_150_000, url_path: 'b-p2.html' }),
      ],
      seen,
    ),
  });
  assert(res);
  const url = new URL(seen[0]);
  assert.equal(url.searchParams.get('q'), 'máy lọc không khí');
  assert.equal(url.searchParams.get('price'), '2600000,4600000');
  assert(!seen[0].includes('0912345678'));
  assert(res.products.find((p) => p.priceVnd === 4_150_000)?.cons?.[0].startsWith('Vượt ngân sách'));

  const seenMax: string[] = [];
  await searchTikiProducts('tìm máy lọc không khí dưới 4 triệu', 4_000_000, {
    fetcher: tikiFetcher(
      [
        tikiItem({ name: 'Máy lọc không khí Xiaomi 4', price: 3_590_000, url_path: 'a-p1.html' }),
        tikiItem({ name: 'Máy lọc không khí Sharp FP-J40', price: 3_890_000, url_path: 'b-p2.html' }),
      ],
      seenMax,
    ),
  });
  assert.equal(new URL(seenMax[0]).searchParams.get('price'), '1200000,4200000');
});

test('resolveShoppingOptions falls back Google Search -> Tiki -> curated catalog', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY; // không có Google Search grounding
  try {
    const tiki = await resolveShoppingOptions('nồi chiên không dầu Philips', null, [], true, {
      retailFetcher: tikiFetcher([
        tikiItem({ name: 'Nồi chiên không dầu Philips HD9200', price: 1_990_000, url_path: 'n1-p1.html' }),
        tikiItem({ name: 'Nồi chiên không dầu Philips HD9252', price: 2_490_000, url_path: 'n2-p2.html' }),
      ]),
    });
    assert.equal(tiki.source, 'tiki');
    assert.equal(tiki.grounded, false);
    assert.equal(tiki.products.length, 2);
    assert.equal(tiki.products[0].priceSignal.label, 'Chưa có lịch sử giá');

    const curated = await resolveShoppingOptions('nồi chiên không dầu Philips', null, [], true);
    assert.equal(curated.source, 'curated');
    assert(curated.products.length >= 2);
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test('analyzePriceSignal does not call a single price point a great deal', () => {
  const single = analyzePriceSignal(3_890_000, [3_890_000]);
  assert.equal(single.verdict, 'fair_price');
  assert.equal(single.label, 'Chưa có lịch sử giá');
  assert.equal(analyzePriceSignal(3_890_000, [4_490_000, 4_550_000, 4_400_000]).verdict, 'great_deal_buy_now');
});

test('postGeminiChat: Google Search out of quota does not block chat on the same model', async () => {
  const realFetch = globalThis.fetch;
  const calls: { model: string; kind: string }[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const model = decodeURIComponent(String(url).split('/models/')[1].split(':')[0]);
    const kind = String(init?.body ?? '').includes('google_search') ? 'search' : 'chat';
    calls.push({ model, kind });
    if (kind === 'search') return new Response('{"error":{"message":"quota"}}', { status: 429 });
    return new Response('{"candidates":[]}', { status: 200 });
  }) as typeof fetch;
  resetGeminiChainState();
  try {
    const deadline = () => Date.now() + 10_000;
    const search = await postGeminiChat({ key: 'k', kind: 'search', body: () => ({ tools: [{ google_search: {} }] }), attemptTimeoutMs: 2000, deadline: deadline() });
    assert.equal(search, null);
    const searchCalls = calls.length;
    assert(searchCalls >= 1);
    // Mọi model đang hết hạn mức Search: lần sau bỏ qua ngay, không gọi mạng.
    assert.equal(await postGeminiChat({ key: 'k', kind: 'search', body: () => ({ tools: [{ google_search: {} }] }), attemptTimeoutMs: 2000, deadline: deadline() }), null);
    assert.equal(calls.length, searchCalls);
    // Trò chuyện vẫn gọi model chính bình thường.
    const chat = await postGeminiChat({ key: 'k', kind: 'chat', body: () => ({}), attemptTimeoutMs: 2000, deadline: deadline() });
    assert(chat);
    assert.equal(calls.at(-1)?.kind, 'chat');
  } finally {
    globalThis.fetch = realFetch;
    resetGeminiChainState();
  }
});

test('[B5] tìm hoa trên Tiki không trả về sách có chữ "hoa" trong tên; hỏi mua sách thì vẫn lấy sách', async () => {
  const items = [
    tikiItem({ name: 'Sách - Người yêu tôi tựa như hoa anh đào', price: 193_500, review_count: 40, rating_average: 4.8, url_path: 'sach1-p1.html' }),
    tikiItem({ name: 'Sách Người Yêu Tôi Tựa Như Hoa Anh Đào - Bản đặc biệt kèm postcard', price: 161_250, review_count: 30, rating_average: 4.7, url_path: 'sach2-p2.html' }),
    tikiItem({ name: 'Bó hoa hồng sáp thơm tặng người yêu', price: 250_000, review_count: 12, rating_average: 4.6, url_path: 'hoa1-p3.html' }),
    tikiItem({ name: 'Hộp hoa hồng sáp tặng người yêu kèm thiệp', price: 279_000, review_count: 8, rating_average: 4.5, url_path: 'hoa2-p4.html' }),
  ];
  const flowers = await searchTikiProducts('tìm hoa tặng người yêu tầm 300k', 300_000, { fetcher: tikiFetcher(items) });
  assert.ok(flowers, 'vẫn còn 2 sản phẩm hoa');
  assert.ok(flowers!.products.every((p) => !/^sách/i.test(p.title)), flowers!.products.map((p) => p.title).join(' | '));
  const books = await searchTikiProducts('mua sách người yêu tôi tựa như hoa anh đào', null, { fetcher: tikiFetcher(items) });
  assert.ok(books && books.products.some((p) => /^sách/i.test(p.title)));
});
