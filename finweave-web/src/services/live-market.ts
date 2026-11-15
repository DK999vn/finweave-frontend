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
  { symbol: 'FPT', name: 'FPT Corp', base: 136400, changePct: 1.42, sector: 'Công nghệ', exchange: 'HOSE' },
  { symbol: 'CMG', name: 'CMC Corp', base: 52400, changePct: 0.78, sector: 'Công nghệ', exchange: 'HOSE' },
  { symbol: 'CTR', name: 'Viettel Construction', base: 129500, changePct: 1.15, sector: 'Công nghệ', exchange: 'HOSE' },
  { symbol: 'VCB', name: 'Vietcombank', base: 92800, changePct: 0.65, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'TCB', name: 'Techcombank', base: 23900, changePct: 1.05, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'MBB', name: 'MB Bank', base: 25100, changePct: 0.80, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'ACB', name: 'Ngân hàng Á Châu', base: 25450, changePct: 0.95, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'BID', name: 'BIDV', base: 46800, changePct: 0.42, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'CTG', name: 'VietinBank', base: 36200, changePct: 0.85, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'VPB', name: 'VPBank', base: 19450, changePct: -0.25, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'STB', name: 'Sacombank', base: 33900, changePct: 1.35, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'HDB', name: 'HDBank', base: 26800, changePct: 0.72, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'VIB', name: 'Ngân hàng VIB', base: 19200, changePct: 0.50, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'TPB', name: 'TPBank', base: 16900, changePct: 0.60, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'LPB', name: 'LPBank', base: 32500, changePct: 1.10, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'SHB', name: 'Ngân hàng SHB', base: 10650, changePct: -0.45, sector: 'Ngân hàng', exchange: 'HOSE' },
  { symbol: 'SSI', name: 'Chứng khoán SSI', base: 26300, changePct: 1.92, sector: 'Chứng khoán', exchange: 'HOSE' },
  { symbol: 'VND', name: 'VNDirect', base: 14800, changePct: 0.68, sector: 'Chứng khoán', exchange: 'HOSE' },
  { symbol: 'VCI', name: 'Vietcap Securities', base: 34200, changePct: 1.45, sector: 'Chứng khoán', exchange: 'HOSE' },
  { symbol: 'HCM', name: 'Chứng khoán HSC', base: 29100, changePct: 1.12, sector: 'Chứng khoán', exchange: 'HOSE' },
  { symbol: 'HPG', name: 'Hòa Phát', base: 27150, changePct: -0.55, sector: 'Vật liệu & Thép', exchange: 'HOSE' },
  { symbol: 'HSG', name: 'Hoa Sen Group', base: 19800, changePct: 0.35, sector: 'Vật liệu & Thép', exchange: 'HOSE' },
  { symbol: 'DGC', name: 'Hóa chất Đức Giang', base: 112500, changePct: 1.64, sector: 'Vật liệu & Thép', exchange: 'HOSE' },
  { symbol: 'VNM', name: 'Vinamilk', base: 66200, changePct: -0.30, sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'MSN', name: 'Masan Group', base: 74500, changePct: 0.90, sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'MWG', name: 'Thế Giới Di Động', base: 61800, changePct: 1.15, sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'PNJ', name: 'Vàng bạc Phú Nhuận', base: 96400, changePct: 0.85, sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'FRT', name: 'FPT Retail', base: 174000, changePct: 2.10, sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'SAB', name: 'Sabeco', base: 56900, changePct: -0.20, sector: 'Tiêu dùng & Bán lẻ', exchange: 'HOSE' },
  { symbol: 'VHM', name: 'Vinhomes', base: 42100, changePct: 0.48, sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'VIC', name: 'Vingroup', base: 41600, changePct: 0.24, sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'VRE', name: 'Vincom Retail', base: 18500, changePct: -0.54, sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'KDH', name: 'Khang Điền', base: 33600, changePct: 0.75, sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'NLG', name: 'Nam Long', base: 39400, changePct: 1.02, sector: 'Bất động sản', exchange: 'HOSE' },
  { symbol: 'GAS', name: 'PV Gas', base: 70400, changePct: 0.42, sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'PLX', name: 'Petrolimex', base: 41200, changePct: 0.65, sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'POW', name: 'PV Power', base: 12150, changePct: 0.83, sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'REE', name: 'Cơ điện lạnh REE', base: 65800, changePct: 1.24, sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'PVD', name: 'PV Drilling', base: 25400, changePct: 1.55, sector: 'Năng lượng & Hạ tầng', exchange: 'HOSE' },
  { symbol: 'PVS', name: 'PTSC Services', base: 37800, changePct: 1.07, sector: 'Năng lượng & Hạ tầng', exchange: 'HNX' },
  { symbol: 'GMD', name: 'Gemadept Logistics', base: 68200, changePct: 1.32, sector: 'Vận tải & Logistics', exchange: 'HOSE' },
  { symbol: 'VJC', name: 'Vietjet Air', base: 102400, changePct: 0.59, sector: 'Vận tải & Logistics', exchange: 'HOSE' },
  { symbol: 'HVN', name: 'Vietnam Airlines', base: 26700, changePct: 1.75, sector: 'Vận tải & Logistics', exchange: 'HOSE' },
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

export function buildFallbackMarketSnapshot(extraSymbols: string[] = []): LiveMarketSnapshot {
  const now = Date.now();
  const wave = Math.sin(now / 12000);
  const fxUsdVnd = 25420;
  const xauUsd = Number((2668.5 + wave * 3.8).toFixed(2));
  const worldPerChiVnd = Math.round((xauUsd * fxUsdVnd) / 8.29426);
  const nhan9999PerChiVnd = Math.round((worldPerChiVnd * 1.045) / 10000) * 10000;
  const sjcPerChiVnd = Math.round((worldPerChiVnd * 1.062) / 10000) * 10000;
  const known = new Set(DEFAULT_STOCK_UNIVERSE.map((s) => s.symbol));
  const merged = [
    ...DEFAULT_STOCK_UNIVERSE,
    ...extraSymbols
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[A-Z0-9]{3,5}$/.test(s) && !known.has(s))
      .map((symbol, idx) => ({
        symbol,
        name: `Cổ phiếu ${symbol}`,
        base: 24000 + ((symbol.charCodeAt(0) * 1300 + idx * 700) % 45000),
        changePct: 0.45,
        sector: 'Theo dõi riêng',
        exchange: 'HOSE',
      })),
  ];
  return {
    asOf: new Date(now).toISOString(),
    mode: 'realtime-simulated',
    source: `Spot XAU + SJC/Nhẫn 9999 VN · HOSE/HNX Feed (${merged.length} mã)`,
    fxUsdVnd,
    gold: {
      xauUsd,
      worldPerChiVnd,
      nhan9999PerChiVnd,
      sjcPerChiVnd,
      sjcPerLuongVnd: sjcPerChiVnd * 10,
      changePct24h: Number((0.48 + wave * 0.14).toFixed(2)),
    },
    stocks: merged.map((s, idx) => ({
      symbol: s.symbol,
      name: s.name,
      sector: s.sector,
      exchange: s.exchange,
      price: Math.round((s.base + Math.sin(now / 15000 + idx) * (s.base * 0.002)) / 50) * 50,
      changePct: Number((s.changePct + Math.sin(now / 20000 + idx) * 0.12).toFixed(2)),
      unit: 'share',
      currency: 'VND',
    })),
  };
}

export async function fetchLiveMarket(signal?: AbortSignal, extraSymbols?: string[]): Promise<LiveMarketSnapshot> {
  const custom = extraSymbols ?? loadCustomWatchlist();
  const baseEndpoint = dataMode === 'backend' ? '/v2/market/live' : '/__local/market';
  const endpoint = custom.length ? `${baseEndpoint}?symbols=${encodeURIComponent(custom.join(','))}` : baseEndpoint;
  try {
    const res = await fetch(endpoint, { signal, headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      if (data?.gold && Array.isArray(data?.stocks)) return data as LiveMarketSnapshot;
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
  }
  return buildFallbackMarketSnapshot(custom);
}
