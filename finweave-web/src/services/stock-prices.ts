import type { MarketQuote } from './market-sync';
import { DEFAULT_STOCK_UNIVERSE } from './live-market';

/**
 * FR-DASH-07: VNDIRECT không trả lời máy chủ ở nước ngoài, nên trình duyệt tự lấy giá (CSP chỉ mở đúng địa chỉ này).
 * Luôn hỏi cùng một danh sách mã, không gửi mã người dùng đang giữ, không gửi cookie hay địa chỉ trang.
 */
const SYMBOLS = DEFAULT_STOCK_UNIVERSE.map((s) => s.symbol).sort();
const PRICE_URL = 'https://api-finfo.vndirect.com.vn/v4/stock_prices?sort=date:desc,time:desc&size=200&q=' + encodeURIComponent('code:' + SYMBOLS.join(','));
const WAIT_MS = 8_000;
const WEEK_MS = 7 * 86_400_000;
export const BROWSER_STOCK_SOURCE = 'vndirect-client';

/** Dòng thiếu giá, sai định dạng, quá 7 ngày hoặc ở tương lai thì bỏ; không thay bằng mã khác hay số tự nghĩ. */
export function readStockPrices(payload: unknown, now = Date.now()): MarketQuote[] {
  const rows = (payload as { data?: unknown })?.data;
  const found = new Map<string, MarketQuote>();
  for (const r of Array.isArray(rows) ? rows : []) {
    const price = Math.round(Number(r?.close) * 1000), change = Number(r?.pctChange), at = Date.parse(`${r?.date}T${r?.time}+07:00`);
    if (!SYMBOLS.includes(r?.code) || found.has(r.code) || !Number.isSafeInteger(price) || price <= 0 || price > 1_000_000_000) continue;
    if (!Number.isFinite(change) || !Number.isFinite(at) || at > now + 60_000 || now - at > WEEK_MS) continue;
    found.set(r.code, {
      catalogId: 'stock-' + r.code.toLowerCase(), symbol: r.code, price: String(price), changePct: change, unit: 'share', currency: 'VND',
      at: new Date(at).toISOString(), collectedAt: new Date(now).toISOString(), source: 'VNDIRECT', sourceId: BROWSER_STOCK_SOURCE, url: 'https://dstock.vndirect.com.vn/',
    });
  }
  return [...found.values()].sort((a, b) => a.symbol!.localeCompare(b.symbol!));
}

export async function fetchStockPrices(): Promise<MarketQuote[]> {
  const res = await fetch(PRICE_URL, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(WAIT_MS) });
  if (!res.ok) throw Error('STOCK_PRICES_UNAVAILABLE');
  const quotes = readStockPrices(await res.json());
  if (!quotes.length) throw Error('STOCK_PRICES_MISSING');
  return quotes;
}
