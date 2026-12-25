// J04 (UAT 25/12): từ Render, BTMC và VNDIRECT không trả lời nên cả bảng giá mất, dù PNJ có giá sau 0,2 giây.
import { beforeEach, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { goldQuote, marketCollector, resetMarketMemory, verifiedQuote } from '../src/runtime/market-data.ts';
import { registerMarketIngest } from '../src/runtime/market-routes.ts';

const SECRET = 'edge-test-value-0123456789abcdef0123456789';
const stamp = (offsetMs = 0) => new Date(Date.now() + 7 * 3_600_000 - offsetMs).toISOString();
const vnTime = (offsetMs = 0) => { const s = stamp(offsetMs); return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 19)}`; };
const pnj = (buy = 12600) => ({ updateDate: vnTime(60_000), data: [{ masp: 'N24K', giamua: buy, giaban: buy + 450 }] });
const btmc = (buy = 12500) => ['NHẪN TRÒN TRƠN BẢO TÍN', 'VÀNG MIẾNG VRTL BẢO TÍN']
  .map(name => `<tr><td>${name}<br/> MINH CHÂU</td><td><b>999.9</b></td><td><b>${buy}</b></td><td><b>${buy + 400}</b></td></tr>`).join('') + `Cập nhật lúc ${vnTime(60_000)}`;
const stocks = (close = 25.1) => { const s = stamp(60_000); return { data: [{ code: 'HPG', date: s.slice(0, 10), time: s.slice(11, 19), close, pctChange: 0.4, floor: 'HOSE' }] }; };

const original = globalThis.fetch;
type Answer = () => Promise<Response> | Response;
let calls: string[] = [];
/** Giả nguồn ngoài: mỗi nguồn trả lời theo ý muốn; "treo" thì chỉ dừng khi bị hủy, đúng như lúc bị chặn. */
function sources(answers: { pnj?: Answer; btmc?: Answer; vndirect?: Answer }) {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input), name = url.includes('pnj') ? 'pnj' : url.includes('btmc') ? 'btmc' : 'vndirect';
    calls.push(name);
    const answer = answers[name as 'pnj' | 'btmc' | 'vndirect'];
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

test('hai nguồn treo: vẫn trả giá PNJ trong khoảng 3 giây, kịp trước hạn 5 giây của cổng', async () => {
  sources({ pnj: () => Response.json(pnj()) });
  const started = Date.now();
  const board = await marketCollector().refresh();
  assert.ok(Date.now() - started < 4_000, `mất ${Date.now() - started} ms`);
  assert.deepEqual(board.gold.map((q: any) => q.catalogId), ['gold-pnj-ring']);
  assert.deepEqual(board.missing, ['btmc', 'vndirect']);
  assert.ok(board.errors.every((e: string) => e.includes('chưa lấy được')));
});

test('nguồn lỗi sau khi đã có giá: giữ giá cũ kèm đúng thời điểm của nó và nói rõ', async () => {
  const collector = marketCollector({ freshMs: 0 });
  sources({ pnj: () => Response.json(pnj()), btmc: () => new Response(btmc()), vndirect: () => Response.json(stocks()) });
  const first = await collector.refresh();
  assert.deepEqual(first.missing, []);
  sources({ pnj: () => Response.json(pnj()), btmc: refused, vndirect: refused });
  const later = await collector.refresh();
  const ring = (b: any) => b.gold.find((q: any) => q.catalogId === 'gold-btmc-ring');
  assert.deepEqual(ring(later), ring(first));
  assert.deepEqual(later.stocks, first.stocks);
  assert.ok(later.errors.some((e: string) => e.startsWith('BTMC') && e.includes('đang hiện giá')));
});

test('cổng gửi dữ liệu gốc của nguồn bị chặn: máy chủ tự đọc giá, ghép vào bảng và không hỏi lại nguồn đó ngay', async () => {
  const collector = marketCollector();
  sources({ pnj: () => Response.json(pnj()), btmc: refused, vndirect: refused });
  await collector.refresh();
  const board = collector.ingest({ btmc: btmc(12500), vndirect: JSON.stringify(stocks(25.1)) });
  assert.deepEqual(board.missing, []);
  assert.deepEqual(board.errors, []);
  assert.equal(board.gold.find((q: any) => q.catalogId === 'gold-btmc-ring')!.price, '12500000');
  assert.equal(board.stocks[0]!.price, '25100');
  calls = [];
  const again = await collector.refresh();
  assert.deepEqual(again.missing, []);
  assert.ok(!calls.includes('btmc') && !calls.includes('vndirect'), 'không chờ lại nguồn đã biết là bị chặn');
});

test('dữ liệu cổng gửi sai định dạng hoặc quá cũ: bỏ qua, không thành giá', async () => {
  const collector = marketCollector();
  sources({ pnj: () => Response.json(pnj()), btmc: refused, vndirect: refused });
  await collector.refresh();
  const old = { data: [{ code: 'HPG', date: '2020-01-02', time: '10:00:00', close: 25, pctChange: 0, floor: 'HOSE' }] };
  const board = collector.ingest({ btmc: '<html>Just a moment...</html>', vndirect: JSON.stringify(old) });
  assert.deepEqual(board.missing, ['btmc', 'vndirect']);
  assert.deepEqual(board.stocks, []);
});

test('lưu giá vào tài sản: nhận đúng giá máy chủ đã đọc, kể cả khi nguồn đang bị chặn; giá khác thì từ chối', async () => {
  sources({ pnj: refused, btmc: refused, vndirect: refused });
  const board = marketCollector().ingest({ vndirect: JSON.stringify(stocks(25.1)), btmc: btmc() });
  const hpg = board.stocks[0]!;
  assert.deepEqual(await verifiedQuote('stock-hpg', 'vndirect-official', { price: hpg.price, at: hpg.at }), hpg);
  assert.equal((await goldQuote('BTMC', 'ring')).price, '12500000');
  const other = await verifiedQuote('stock-hpg', 'vndirect-official', { price: '99999', at: hpg.at });
  assert.notEqual(other.price, '99999');
});

test('giá đổi giữa lúc xem và lúc bấm lưu: vẫn nhận giá người dùng đã thấy', async () => {
  const collector = marketCollector({ freshMs: 0 });
  sources({ pnj: refused, btmc: refused, vndirect: () => Response.json(stocks(25.1)) });
  const seen = (await collector.refresh()).stocks[0]!;
  sources({ pnj: refused, btmc: refused, vndirect: () => Response.json(stocks(25.3)) });
  await collector.refresh();
  assert.equal((await verifiedQuote('stock-hpg', 'vndirect-official', { price: seen.price, at: seen.at })).price, '25100');
});

test('đường nhận dữ liệu của cổng: thiếu khóa cổng thì 404, máy chủ không đặt khóa thì không mở', async () => {
  for (const secrets of [undefined, [SECRET]]) {
    const app = Fastify(); registerMarketIngest(app, marketCollector(), secrets);
    const send = (headers: Record<string, string>) => app.inject({ method: 'POST', url: '/internal/market/sources', headers, payload: { btmc: btmc() } });
    assert.equal((await send({})).statusCode, 404);
    assert.equal((await send({ 'x-fw-edge-auth': 'x'.repeat(SECRET.length) })).statusCode, 404);
    const right = await send({ 'x-fw-edge-auth': SECRET });
    assert.equal(right.statusCode, secrets ? 200 : 404);
    if (secrets) assert.equal(right.json().gold.length, 2);
    await app.close();
  }
});
