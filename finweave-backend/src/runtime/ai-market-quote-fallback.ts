// Trả lời giá cổ phiếu / giá vàng trực tiếp từ nguồn thị trường (VNDIRECT, PNJ, BTMC) khi Google Search hết hạn mức.
import { STOCK_SYMBOLS, type MarketQuote } from './market-data.ts';
import type { AiCitation, LiveMarketQuoteSummary } from './ai-function-calling.ts';

const fmtVnd = (n: number) => `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;

export function extractRequestedStockSymbols(question: string): string[] {
  const tokens = question.toUpperCase().match(/\b[A-Z]{3,4}\b/g) ?? [];
  const known = new Set<string>(STOCK_SYMBOLS as readonly string[]);
  const matched: string[] = [];
  for (const t of tokens) {
    if (known.has(t) && !matched.includes(t)) matched.push(t);
  }
  return matched.slice(0, 4);
}

export async function buildLiveMarketFallbackLines(params: {
  question: string;
  wantsGold: boolean;
  stockSymbols: string[];
  collectLiveMarket: (
    wantsGold: boolean,
    stockSymbols: string[],
  ) => Promise<{ quotes: MarketQuote[]; summaries: LiveMarketQuoteSummary[]; warnings: string[] }>;
}): Promise<{
  goldLine: string;
  stockLine: string;
  quotes: LiveMarketQuoteSummary[];
  citations: AiCitation[];
}> {
  if (!params.wantsGold && !params.stockSymbols.length) {
    return { goldLine: '', stockLine: '', quotes: [], citations: [] };
  }
  const market = await params.collectLiveMarket(params.wantsGold, params.stockSymbols);
  const citations: AiCitation[] = [];
  const seenUrl = new Set<string>();
  const addCite = (title: string, url?: string) => {
    if (!url || seenUrl.has(url)) return;
    seenUrl.add(url);
    citations.push({ title, url });
  };

  let goldLine = '';
  const g = market.summaries.find((m) => m.unit === 'chi');
  if (g) {
    const at = new Date(g.at).toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
    goldLine = `Giá vàng ${g.label}: mua vào ${fmtVnd(Number(g.price))}/chỉ${g.sell ? `, bán ra ${fmtVnd(Number(g.sell))}/chỉ` : ''} (cập nhật ${at}).`;
    addCite(g.label, g.url);
  }

  let stockLine = '';
  const stocks = market.summaries.filter((m) => m.unit === 'share');
  if (stocks.length) {
    const lines = stocks.map((s) => {
      const at = new Date(s.at).toLocaleString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
      });
      addCite(s.label, s.url);
      return `• ${s.label}: ${fmtVnd(Number(s.price))}/cổ phiếu (cập nhật ${at}).`;
    });
    stockLine = `Giá cổ phiếu tham khảo (VNDIRECT):\n${lines.join('\n')}\nLưu ý: Thông tin giá tham khảo từ VNDIRECT, không phải khuyến nghị mua/bán.`;
  }

  return { goldLine, stockLine, quotes: market.summaries, citations };
}
