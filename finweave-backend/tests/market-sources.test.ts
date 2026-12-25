// J04, R1 (UAT 25/12): từ Render, VNDIRECT và BTMC không trả lời nên bảng giá mất 6 giây mỗi lần mà vẫn thiếu.
// Máy chủ giờ chỉ đọc PNJ; cổ phiếu do trình duyệt lấy (finweave-web/tests/gia-co-phieu.unit.test.ts).
import { beforeEach, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { browserStockQuote, goldQuote, marketCollector, resetMarketMemory, stockQuotes, verifiedQuote } from '../src/runtime/market-data.ts';

const stamp = (offsetMs = 0) => new Date(Date.now() + 7 * 3_600_000 - offsetMs).toISOString();
const vnTime = (offsetMs = 0) => { const s = stamp(offsetMs); return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 19)}`; };
const pnj = (buy = 12600) => ({ updateDate: vnTime(60_000), data: [{ masp: 'N24K', giamua: buy, giaban: buy + 450 }] });
const stocks = (close = 25.1) => { const s = stamp(60_000); return { data: [{ code: 'HPG', date: s.slice(0, 10), time: s.slice(11, 19), close, pctChange: 0.4, floor: 'HOSE' }] }; };

const original = globalThis.fetch;
type Answer = () => Promise<Response> | Response;
let calls: string[] = [];
/** Giả nguồn ngoài; nguồn không khai báo thì "treo" tới khi bị hủy, đúng như lúc bị chặn. */
function sources(answers: { pnj?: Answer; vndirect?: Answer }) {
  globalThis.fetch = (async (input: any, init?: any) => {
    const name = String(input).includes('pnj') ? 'pnj' : 'vndirect';
    calls.push(name);
    const answer = answers[name];
    if (answer) return answer();
    return await new Promise((_, reject) => {
      const keep = setTimeout(() => reject(Error('test timeout')), 20_000);
      init?.signal?.addEventListener('abort', () => { clearTimeout(keep); reject(Error('aborted')); });
    });
  }) as typeof fetch;
}
const refused: Answer = () => new Response('Forbidden', { status: 403 });
beforeEach(() => { calls = []; resetMarketMemory(); });
afterEach(() => { globalThis.fetch = original; });

test('bảng giá của máy chủ chỉ hỏi PNJ, không chờ nguồn bị chặn', async () => {
  sources({ pnj: () => Response.json(pnj()) });
  const started = Date.now();
  const board = await marketCollector().refresh();
  assert.ok(Date.now() - started < 1_000, `mất ${Date.now() - started} ms`);
  assert.deepEqual(calls, ['pnj']);
  assert.deepEqual(board.gold.map(q => q.catalogId), ['gold-pnj-ring']);
  assert.deepEqual(board.stocks, []);
  assert.deepEqual(board.errors, []);
});

test('PNJ lỗi sau khi đã có giá: giữ giá cũ kèm đúng thời điểm của nó và nói rõ', async () => {
  const collector = marketCollector({ freshMs: 0 });
  sources({ pnj: () => Response.json(pnj()) });
  const first = await collector.refresh();
  sources({ pnj: refused });
  const later = await collector.refresh();
  assert.deepEqual(later.gold, first.gold);
  assert.ok(later.errors[0]!.startsWith('PNJ') && later.errors[0]!.includes('đang hiện giá'));
});

test('chỉ có giá vàng PNJ; thương hiệu khác thì báo chưa kết nối để người dùng tự nhập', async () => {
  sources({ pnj: () => Response.json(pnj()) });
  assert.equal((await goldQuote('PNJ', 'ring')).price, '12600000');
  for (const [brand, product] of [['BTMC', 'ring'], ['BTMC', 'bar'], ['PNJ', 'bar'], ['SJC', 'bar']]) await assert.rejects(goldQuote(brand, product), /GOLD_SOURCE_NOT_CONNECTED/);
});

test('giá đổi giữa lúc xem và lúc bấm lưu: vẫn nhận giá người dùng đã thấy, giá lạ thì không', async () => {
  sources({ pnj: () => Response.json(pnj(12600)) });
  const seen = (await marketCollector({ freshMs: 0 }).refresh()).gold[0]!;
  sources({ pnj: () => Response.json(pnj(12700)) });
  await marketCollector({ freshMs: 0 }).refresh();
  assert.equal((await verifiedQuote('gold-pnj-ring', 'pnj-official-00', { price: seen.price, at: seen.at })).price, '12600000');
  assert.notEqual((await verifiedQuote('gold-pnj-ring', 'pnj-official-00', { price: '99999', at: seen.at })).price, '99999');
  await assert.rejects(verifiedQuote('gold-btmc-ring', 'btmc-official', { price: '1', at: seen.at }));
});

test('AI hỏi giá cổ phiếu khi nguồn lỗi: dùng giá đã đọc gần nhất, không có thì báo lỗi', async () => {
  sources({ vndirect: refused });
  await assert.rejects(stockQuotes(['HPG']));
  sources({ vndirect: () => Response.json(stocks()) });
  assert.equal((await stockQuotes(['HPG']))[0]!.price, '25100');
});

test('giá cổ phiếu do trình duyệt gửi: nhận giá hợp lệ, chặn sai loại, sai đơn vị, quá cũ, ở tương lai', () => {
  const now = Date.parse('2026-12-25T10:20:00+07:00'), at = '2026-12-25T03:18:57.000Z';
  const price = { value: '44350', per: 'share', currency: 'VND' };
  assert.equal(browserStockQuote('stock-vcb', price, at, now).price, '44350');
  const bad: [string, typeof price, string][] = [
    ['gold-pnj-ring', price, at], ['manual-stock', price, at],
    ['stock-vcb', { ...price, per: 'chi' }, at], ['stock-vcb', { ...price, currency: 'USD' }, at],
    ['stock-vcb', { ...price, value: '0' }, at], ['stock-vcb', { ...price, value: '44350.5' }, at], ['stock-vcb', { ...price, value: '9999999999' }, at],
    ['stock-vcb', price, '2026-12-10T03:00:00.000Z'], ['stock-vcb', price, '2026-12-25T05:00:00.000Z'], ['stock-vcb', price, 'hôm nay'],
  ];
  for (const [id, p, time] of bad) assert.throws(() => browserStockQuote(id, p, time, now), `${id} ${p.value} ${p.per} ${p.currency} ${time}`);
});
