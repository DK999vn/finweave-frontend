// R1 (UAT 25/12): VNDIRECT không trả lời máy chủ, nên trình duyệt tự lấy giá cổ phiếu (FR-DASH-07).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STOCK_SYMBOLS } from '../../finweave-backend/src/runtime/market-data';
import type { Store } from '../src/domain/model';

const ledger = vi.hoisted(() => ({ store: null as any, saved: [] as any[] }));
vi.mock('../src/services/presentation', () => ({
  readPresentation: async () => ledger.store, previewAction: async () => ({}), settleAction: () => {},
  executeAction: async (c: any) => { ledger.saved.push(c.data); },
}));
import { readMarketBoard, resetMarketBoard, syncMarketHoldings, type MarketBoard } from '../src/services/market-sync';
import { readStockPrices } from '../src/services/stock-prices';

const now = Date.parse('2026-12-25T10:20:00+07:00');
const row = (over: object = {}) => ({ code: 'VCB', date: '2026-12-25', time: '10:18:57', floor: 'HOSE', close: 44.35, pctChange: 0.681, ...over });
const pnj = { catalogId: 'gold-pnj-ring', price: '12600000', unit: 'chi', currency: 'VND', at: '2026-12-25T02:00:00.000Z', collectedAt: '2026-12-25T02:00:00.000Z', source: 'PNJ', sourceId: 'pnj-official-00', url: 'https://www.pnj.com.vn/' };
type Call = { url: string; init?: RequestInit };
let calls: Call[] = [];
function net(server: () => Response | Promise<Response>, vndirect: () => Response | Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => { calls.push({ url: String(url), init }); return String(url).includes('vndirect') ? vndirect() : server(); }));
}
const board = () => Response.json({ mode: 'real', collectedAt: null, gold: [pnj], stocks: [], errors: [] });
const down = () => { throw new TypeError('Failed to fetch'); };

beforeEach(() => { calls = []; ledger.saved = []; resetMarketBoard(); vi.useFakeTimers({ now, toFake: ['Date'] }); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('Đọc giá VNDIRECT', () => {
  it('đổi nghìn đồng sang đồng, giữ đúng thời điểm khớp lệnh', () => {
    expect(readStockPrices({ data: [row()] }, now)).toMatchObject([{ symbol: 'VCB', catalogId: 'stock-vcb', price: '44350', at: '2026-12-25T03:18:57.000Z', sourceId: 'vndirect-client', changePct: 0.681 }]);
  });
  it('bỏ dòng thiếu giá, giá lạ, sai ngày, quá 7 ngày, ở tương lai và mã ngoài danh sách; không thay bằng số khác', () => {
    const bad = [{ close: null }, { close: -1 }, { close: 'x' }, { close: 2_000_000 }, { time: 'abc' }, { date: '2026-12-10' }, { time: '23:00:00' }, { code: 'ZZZ' }];
    for (const over of bad) expect(readStockPrices({ data: [row(over)] }, now), JSON.stringify(over)).toEqual([]);
    for (const junk of [null, {}, { data: 'x' }, { data: [null, 1] }]) expect(readStockPrices(junk, now)).toEqual([]);
  });
});

describe('Bảng giá ghép hai nguồn', () => {
  it('hỏi cùng một danh sách mã, không gửi cookie hay địa chỉ trang', async () => {
    net(board, () => Response.json({ data: [row()] }));
    const got = await readMarketBoard();
    expect([got.gold.length, got.stocks.length, got.errors]).toEqual([1, 1, []]);
    const call = calls.find((c) => c.url.includes('vndirect'))!;
    expect(call.init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
    const asked = decodeURIComponent(new URL(call.url).searchParams.get('q')!).replace('code:', '').split(',');
    for (const symbol of STOCK_SYMBOLS) expect(asked).toContain(symbol);
  });
  it('VNDIRECT lỗi: vẫn có giá vàng, báo rõ; đã có giá trước đó thì giữ và nói giá lúc nào', async () => {
    net(board, down);
    expect((await readMarketBoard()).errors).toEqual(['VNDIRECT: chưa lấy được giá.']);
    net(board, () => Response.json({ data: [row()] }));
    await readMarketBoard();
    net(board, down);
    const later = await readMarketBoard();
    expect(later.stocks[0].price).toBe('44350');
    expect(later.errors[0]).toMatch(/^VNDIRECT: chưa lấy được giá mới, đang hiện giá lúc .*10:18.*25\/12\/2026/);
  });
  it('máy chủ ngủ: vẫn hiện giá cổ phiếu', async () => {
    net(() => new Response('{}', { status: 503 }), () => Response.json({ data: [row()] }));
    const got = await readMarketBoard();
    expect(got.stocks).toHaveLength(1);
    expect(got.errors).toEqual(['PNJ: chưa lấy được giá.']);
  });
  it('máy chủ bản cũ còn trả BTMC: không đưa vào bảng, không nhắc tới', async () => {
    const old = { mode: 'real', gold: [pnj, { ...pnj, catalogId: 'gold-btmc-ring', sourceId: 'btmc-official' }], stocks: [], errors: ['BTMC: chưa lấy được giá.', 'VNDIRECT: chưa lấy được giá.'] };
    net(() => Response.json(old), () => Response.json({ data: [row()] }));
    const got = await readMarketBoard();
    expect(got.gold.map((q) => q.catalogId)).toEqual(['gold-pnj-ring']);
    expect(got.errors).toEqual([]);
  });
});

describe('Ghi giá vào tài sản', () => {
  const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();
  const quote = (price: string, minutesAgo: number) => readStockPrices({ data: [row({ close: Number(price) / 1000, time: new Date(now - minutesAgo * 60_000 + 7 * 3_600_000).toISOString().slice(11, 19) })] }, now)[0];
  const market = (price: string, minutesAgo: number): MarketBoard => ({ mode: 'real', collectedAt: null, gold: [], stocks: [quote(price, minutesAgo)], errors: [] });
  const holding = (minutesAgo: number, source = 'vndirect-client') => ({ id: 'h', name: 'VCB', catalogId: 'stock-vcb', quotes: [{ price: '44000', currency: 'VND', unit: 'share', date: at(minutesAgo), source, compatible: true }] });
  const open = (h: object) => { ledger.store = { clock: new Date(now).toISOString(), version: 1, holdings: [h] } as unknown as Store; };

  it('tự cập nhật: giá cùng nguồn lưu chưa tới 1 giờ thì chưa ghi thêm; qua 1 giờ thì ghi', async () => {
    open(holding(30));
    expect((await syncMarketHoldings(market('44350', 1), true)).updated).toBe(0);
    open(holding(90));
    expect((await syncMarketHoldings(market('44350', 1), true)).updated).toBe(1);
    expect(ledger.saved).toMatchObject([{ id: 'h', price: '44350', sourceId: 'vndirect-client' }]);
  });
  it('sổ ghi lần cuối từ hôm trước: giá mới hơn giờ của sổ vẫn được lưu', async () => {
    // Máy chủ trả clock = lúc sổ được ghi lần cuối, không phải giờ hiện tại.
    open(holding(26 * 60));
    ledger.store = { ...ledger.store, clock: at(26 * 60) } as Store;
    expect((await syncMarketHoldings(market('44350', 1), true)).updated).toBe(1);
    expect(ledger.saved.at(-1)).toMatchObject({ price: '44350' });
  });
  it('giá ghi giờ ở tương lai hoặc cũ quá 7 ngày thì không lưu', async () => {
    for (const minutes of [-10, 8 * 24 * 60]) {
      open(holding(9 * 24 * 60));
      const board = market('44350', 1);
      board.stocks[0] = { ...board.stocks[0], at: at(minutes) };
      expect((await syncMarketHoldings(board)).updated, String(minutes)).toBe(0);
    }
  });
  it('sổ đã có giá cùng nguồn mới hơn hoặc y hệt thì bấm nút cũng không ghi thêm', async () => {
    open(holding(1));
    expect((await syncMarketHoldings(market('44350', 5))).updated).toBe(0);
    // Giá tự nhập sau đó không làm giá cũ của VNDIRECT bị ghi lại lần nữa.
    const own = { price: '50000', currency: 'VND', unit: 'share', date: at(1), source: 'manual-owner', compatible: true };
    open({ ...holding(5), quotes: [...holding(5).quotes, own] });
    expect((await syncMarketHoldings(market('44000', 5))).updated).toBe(0);
    expect(ledger.saved).toEqual([]);
  });
  it('bấm nút cập nhật thì ghi ngay; giá tự nhập trước đó không chặn lần tự cập nhật', async () => {
    open(holding(30));
    expect((await syncMarketHoldings(market('44350', 1))).updated).toBe(1);
    open(holding(30, 'manual-owner'));
    expect((await syncMarketHoldings(market('44350', 1), true)).updated).toBe(1);
  });
});
