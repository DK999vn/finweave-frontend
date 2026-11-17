import { dataMode } from './api';

export interface LiveStockQuote {
  symbol: string;
  name: string;
  sector: string;
  exchange?: string;
  price: number;
  changePct: number;
  unit: 'share';
  currency: 'VND';
}

export interface LiveMarketSnapshot {
  asOf: string;
  mode: string;
  source: string;
  fxUsdVnd: number;
  gold: {
    xauUsd: number;
    worldPerChiVnd: number;
    nhan9999PerChiVnd: number;
    sjcPerChiVnd: number;
    sjcPerLuongVnd: number;
    changePct24h: number;
  };
  stocks: LiveStockQuote[];
}

const WATCHLIST_KEY = 'finweave.watchlist.v1';

export const DEFAULT_STOCK_UNIVERSE = [
  { symbol: 'FPT', name: 'FPT Corp', sector: 'Công nghệ', exchange: 'HOSE' },
  { symbol: 'CMG', name: 'CMC Corp', sector: 'Công nghệ', exchange: 'HOSE' },
  { symbol: 'CTR', name: 'Viettel Construction', sector: 'Công nghệ', exchange: 'HOSE' },
  { symbol: 'VCB', name: 'Vietcombank', sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'TCB', name: 'Techcombank', sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'MBB', name: 'MB Bank', sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'ACB', name: 'Ngân hàng Á Châu', sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'BID', name: 'BIDV', sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'CTG', name: 'VietinBank', sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'VPB', name: 'VPBank', sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'STB', name: 'Sacombank', sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'HDB', name: 'HDBank', sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'VIB', name: 'Ngân hàng VIB', sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'TPB', name: 'TPBank', sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'LPB', name: 'LPBank', sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'SHB', name: 'Ngân hàng SHB', sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'SSI', name: 'Chứng khoán SSI', sector: 'Chứng khoán', exchange: 'HOSE' },
  { symbol: 'VND', name: 'VNDirect', sector: 'Chứng khoán', exchange: 'HOSE' },
  { symbol: 'VCI', name: 'Vietcap Securities', sector: 'Chứng khoán', exchange: 'HOSE' },
  { symbol: 'HCM', name: 'Chứng khoán HSC', sector: 'Chứng khoán', exchange: 'HOSE' },
  { symbol: 'HPG', name: 'Hòa Phát', sector: 'Vật liệu & Thép', exchange: 'HOSE' },
  { symbol: 'HSG', name: 'Hoa Sen Group', sector: 'Vật liệu & Thép', exchange: 'HOSE' },
  { symbol: 'DGC', name: 'Hóa chất Đức Giang', sector: 'Vật liệu & Thép', exchange: 'HOSE' },
  { symbol: 'VNM', name: 'Vinamilk', sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'MSN', name: 'Masan Group', sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'MWG', name: 'Thế Giới Di Động', sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'PNJ', name: 'Vàng bạc Phú Nhuận', sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'FRT', name: 'FPT Retail', sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'SAB', name: 'Sabeco', sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'VHM', name: 'Vinhomes', sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'VIC', name: 'Vingroup', sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'VRE', name: 'Vincom Retail', sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'KDH', name: 'Khang Điền', sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'NLG', name: 'Nam Long', sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'GAS', name: 'PV Gas', sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'PLX', name: 'Petrolimex', sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'POW', name: 'PV Power', sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'REE', name: 'Cơ điện lạnh REE', sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'PVD', name: 'PV Drilling', sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'PVS', name: 'PTSC Services', sector: 'Năng lượng & Hạ tầng', exchange: 'HNX' },
  { symbol: 'GMD', name: 'Gemadept Logistics', sector: 'Vận tải & Logistics', exchange: 'HOSE' },
  { symbol: 'VJC', name: 'Vietjet Air', sector: 'Vận tải & Logistics', exchange: 'HOSE' },
  { symbol: 'HVN', name: 'Vietnam Airlines', sector: 'Vận tải & Logistics', exchange: 'HOSE' },
];

export function loadCustomWatchlist(): string[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(WATCHLIST_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return [...new Set(parsed.map((s) => String(s).trim().toUpperCase()).filter((s) => /^[A-Z0-9]{3,5}$/.test(s)))];
      }
    }
  } catch {}
  return [];
}

export function saveCustomWatchlist(symbols: string[]): string[] {
  const clean = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z0-9]{3,5}$/.test(s)))].slice(0, 30);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(WATCHLIST_KEY, JSON.stringify(clean));
  } catch {}
  return clean;
}

export async function fetchLiveMarket(signal?: AbortSignal, extraSymbols?: string[]): Promise<LiveMarketSnapshot> {
  const custom = extraSymbols ?? loadCustomWatchlist();
  const baseEndpoint = dataMode === 'backend' ? '/v2/market/live' : '/__local/market';
  const endpoint = custom.length ? `${baseEndpoint}?symbols=${encodeURIComponent(custom.join(','))}` : baseEndpoint;
  try {
    const res = await fetch(endpoint, { signal, headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      if (data?.gold && !Array.isArray(data.gold) && data.mode==='verified' && Array.isArray(data?.stocks)) return data as LiveMarketSnapshot;
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
  }
  throw Error('Chưa có bảng giá đã xác thực. Không dùng dữ liệu mô phỏng.');
}
