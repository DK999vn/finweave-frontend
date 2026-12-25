// J04 (UAT 25/12): bảng giá hiện nguồn nào có, nói rõ nguồn thiếu, gắn nhãn giá cũ.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/app/context', () => ({ useApp: () => ({ store: { holdings: [] } }), MoneyValue: ({ value }: { value: string | null }) => value }));
vi.mock('../src/services/api', () => ({ dataMode: 'backend' }));
import { LiveMarketTicker } from '../src/components/LiveMarketTicker';
import { isOldPrice } from '../src/domain/price-label';
import { readMarketBoard, type MarketBoard } from '../src/services/market-sync';

afterEach(() => vi.unstubAllGlobals());
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const gold = (at: string) => ({ catalogId: 'gold-pnj-ring', price: '12600000', sell: '13050000', unit: 'chi' as const, currency: 'VND' as const, at, collectedAt: ago(0), source: 'PNJ', sourceId: 'pnj-official-00', url: 'https://www.pnj.com.vn/' });
function render(board: MarketBoard) {
  const client = new QueryClient();
  client.setQueryData(['market-real'], board);
  return renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(LiveMarketTicker, {})));
}

describe('Bảng giá', () => {
  it('chỉ PNJ có giá: vẫn hiện giá PNJ và nói rõ nguồn nào chưa lấy được', () => {
    const html = render({ mode: 'real', collectedAt: ago(0), gold: [gold(ago(1))], stocks: [], errors: ['BTMC: chưa lấy được giá.', 'VNDIRECT: chưa lấy được giá.'] });
    expect(html).toContain('12600000');
    expect(html).toContain('BTMC: chưa lấy được giá.');
    expect(html).toContain('Chưa có giá cổ phiếu.');
    expect(html).not.toContain('Giá cũ');
  });
  it('giá quá 24 giờ có nhãn "Giá cũ" (FR-DASH-07)', () => {
    expect(isOldPrice(ago(23))).toBe(false);
    expect(isOldPrice(ago(25))).toBe(true);
    expect(render({ mode: 'real', collectedAt: ago(0), gold: [gold(ago(30))], stocks: [], errors: [] })).toContain('Giá cũ');
  });
  it('lỗi cả bảng: câu báo nói việc cần làm', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })));
    await expect(readMarketBoard()).rejects.toThrow('Bấm Làm mới để thử lại');
  });
});
