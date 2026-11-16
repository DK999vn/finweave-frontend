import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { RefreshCw, TrendingUp, TrendingDown, Coins, Activity, CheckCircle2, Plus, Search, X, LayoutGrid, Table2, ChevronDown, ChevronUp } from 'lucide-react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { useApp } from '../app/context';
import { day, money } from '../domain/selectors';
import {
  fetchLiveMarket,
  loadCustomWatchlist,
  saveCustomWatchlist,
  type LiveMarketSnapshot,
} from '../services/live-market';
import { Badge, Button } from './ui';

gsap.registerPlugin(useGSAP);

function buildSparklinePath(symbol: string, changePct: number, width = 76, height = 28) {
  let seed = 0;
  for (let i = 0; i < symbol.length; i++) seed = (seed * 31 + symbol.charCodeAt(i)) % 997;
  const pts: number[] = [];
  const count = 10;
  const trend = Math.max(-1, Math.min(1, changePct / 3));
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const wave = Math.sin(seed + i * 1.15) * 0.28 + Math.cos(seed * 0.5 + i * 2.1) * 0.14;
    const base = 0.5 - trend * (t - 0.35) * 0.42 + wave * (1 - t * 0.25);
    pts.push(Math.max(0.12, Math.min(0.88, base)));
  }
  // Ensure the final slope visually aligns with positive/negative changePct
  pts[count - 1] = changePct >= 0 ? Math.max(0.14, Math.min(pts[0] - 0.15, 0.24)) : Math.min(0.86, Math.max(pts[0] + 0.15, 0.76));
  const stepX = width / (count - 1);
  const coords = pts.map((p, idx) => [Number((idx * stepX).toFixed(1)), Number((p * (height - 4) + 2).toFixed(1))] as const);
  const line = coords.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
  const area = `${line} L${width} ${height} L0 ${height} Z`;
  return { line, area };
}

function MiniSparkline({
  symbol,
  changePct,
  tone,
  width = 76,
  height = 28,
}: {
  symbol: string;
  changePct: number;
  tone: 'up' | 'down' | 'gold';
  width?: number;
  height?: number;
}) {
  const safeId = `fw-sp-${symbol.replace(/[^A-Za-z0-9]/g, '')}-${tone}-${width}`;
  const stroke = tone === 'gold' ? '#d97706' : tone === 'up' ? '#059669' : '#dc2626';
  const { line, area } = useMemo(() => buildSparklinePath(symbol, changePct, width, height), [symbol, changePct, width, height]);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="market-sparkline" aria-hidden="true">
      <defs>
        <linearGradient id={safeId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${safeId})`} />
      <path d={line} fill="none" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LiveMarketTicker({ onMarketLoaded }: { onMarketLoaded?: (m: LiveMarketSnapshot) => void }) {
  const { store, perform, setToast } = useApp();
  const containerRef = useRef<HTMLElement>(null);
  const [market, setMarket] = useState<LiveMarketSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncDone, setSyncDone] = useState('');
  const [sector, setSector] = useState('Tất cả');
  const [search, setSearch] = useState('');
  const [customTicker, setCustomTicker] = useState('');
  const [watchlist, setWatchlist] = useState<string[]>(() => loadCustomWatchlist());
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [expanded, setExpanded] = useState(false);

  const load = useCallback(async (symbolsOverride?: string[]) => {
    setLoading(true);
    try {
      const syms = symbolsOverride ?? watchlist;
      const data = await fetchLiveMarket(undefined, syms);
      setMarket(data);
      onMarketLoaded?.(data);
    } finally {
      setLoading(false);
    }
  }, [onMarketLoaded, watchlist]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => void load(), 15000);
    return () => clearInterval(timer);
  }, [autoRefresh, load]);

  useGSAP(
    () => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const items = containerRef.current?.querySelectorAll('.market-stock-chip, .market-table tbody tr');
        if (items && items.length) {
          gsap.fromTo(
            items,
            { y: 8 },
            { y: 0, duration: 0.24, stagger: 0.014, ease: 'power2.out', clearProps: 'transform' },
          );
        }
      });
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [sector, viewMode, expanded, Boolean(market)] },
  );

  const sectorCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (!market) return counts;
    counts.set('Tất cả', market.stocks.length);
    for (const s of market.stocks) {
      if (s.sector) counts.set(s.sector, (counts.get(s.sector) || 0) + 1);
    }
    return counts;
  }, [market]);

  const sectors = useMemo(() => [...sectorCounts.keys()], [sectorCounts]);

  const visibleStocks = useMemo(() => {
    if (!market) return [];
    const q = search.trim().toLowerCase();
    return market.stocks.filter((s) => {
      const matchSector = sector === 'Tất cả' || s.sector === sector;
      const matchQuery = !q || s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q) || s.sector.toLowerCase().includes(q);
      return matchSector && matchQuery;
    });
  }, [market, sector, search]);

  const canCollapse = viewMode === 'grid' && sector === 'Tất cả' && !search.trim() && visibleStocks.length > 12;

  const displayedStocks = useMemo(() => {
    if (!canCollapse || expanded) return visibleStocks;
    const customSet = new Set(watchlist);
    const prioritized = visibleStocks.filter((s) => customSet.has(s.symbol));
    const rest = visibleStocks.filter((s) => !customSet.has(s.symbol));
    return [...prioritized, ...rest].slice(0, 12);
  }, [visibleStocks, canCollapse, expanded, watchlist]);

  const marketStats = useMemo(() => {
    if (!market) return null;
    const advancers = market.stocks.filter((s) => s.changePct > 0).length;
    const decliners = market.stocks.filter((s) => s.changePct < 0).length;
    const topGainer = market.stocks.reduce((best, cur) => (cur.changePct > best.changePct ? cur : best), market.stocks[0]);
    const sjcSpread = market.gold.sjcPerLuongVnd - market.gold.worldPerChiVnd * 10;
    const advPct = market.stocks.length ? Math.round((advancers / market.stocks.length) * 100) : 50;
    return { advancers, decliners, topGainer, sjcSpread, advPct };
  }, [market]);

  const addTicker = async (e: FormEvent) => {
    e.preventDefault();
    const sym = customTicker.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-Z0-9]{3,5}$/.test(sym)) return;
    const next = saveCustomWatchlist([...watchlist, sym]);
    setWatchlist(next);
    setCustomTicker('');
    setSector('Tất cả');
    setSearch('');
    await load(next);
    setToast(`Đã thêm mã ${sym} vào bảng theo dõi giá trực tiếp.`);
  };

  const removeCustomTicker = async (sym: string) => {
    const next = saveCustomWatchlist(watchlist.filter((x) => x !== sym));
    setWatchlist(next);
    await load(next);
  };

  const syncIntoHoldings = async () => {
    if (!store || !market || syncBusy) return;
    setSyncBusy(true);
    setSyncDone('');
    try {
      let currentStore = store;
      let count = 0;
      const quoteDate = day(currentStore.clock);
      for (const h of currentStore.holdings.filter((item) => !item.archived)) {
        let targetPrice: number | null = null;
        if (h.kind === 'gold') {
          const upper = `${h.name} ${h.product}`.toUpperCase();
          targetPrice = upper.includes('SJC') ? market.gold.sjcPerChiVnd : market.gold.nhan9999PerChiVnd;
          if (String(h.unit) === 'luong') targetPrice *= 10;
        } else if (h.kind === 'stock') {
          const upperName = `${h.name}`.toUpperCase();
          const matchedStock = market.stocks.find((s) => upperName.includes(s.symbol));
          targetPrice = matchedStock ? matchedStock.price : market.stocks[0]?.price || null;
        }
        if (targetPrice && targetPrice > 0) {
          currentStore = await perform({
            kind: 'quote',
            data: {
              id: h.id,
              price: String(targetPrice),
              currency: 'VND',
              unit: h.unit,
              date: quoteDate,
              compatible: 'true',
            },
            version: currentStore.version,
            key: crypto.randomUUID(),
          });
          count++;
        }
      }
      const msg = count
        ? `Đã đồng bộ giá trực tiếp vào ${count} tài sản Vàng & Cổ phiếu. Tổng tài sản đã cập nhật theo thị trường!`
        : 'Chưa có tài sản Vàng hoặc Cổ phiếu đang theo dõi để đồng bộ giá.';
      setSyncDone(msg);
      setToast(msg);
    } catch (e) {
      setSyncDone((e as Error).message);
    } finally {
      setSyncBusy(false);
    }
  };

  if (!market || !marketStats) return null;

  return (
    <section ref={containerRef} className="card stack market-ticker-card" id="live-market">
      <header className="market-terminal-banner">
        <div className="market-terminal-top">
          <div>
            <div className="market-terminal-eyebrow">
              <span className="market-live-dot" aria-hidden="true" />
              <span>FINWEAVE QUANT MARKET TERMINAL · REALTIME GOLD &amp; VN EQUITIES</span>
            </div>
            <h2>Bảng Giá Vàng SJC &amp; Cổ Phiếu Việt Nam (HOSE / HNX)</h2>
            <p className="market-terminal-meta">
              Nguồn: {market.source} · Cập nhật lúc {new Date(market.asOf).toLocaleTimeString('vi-VN')}
            </p>
          </div>
          <div className="market-terminal-actions">
            <span className="market-mode-pill">{market.mode === 'live-hybrid' ? 'Live Hybrid Feed' : 'Realtime Stream'}</span>
            <label className="market-auto-pill">
              <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} />
              <span>Tự cập nhật 15s</span>
            </label>
            <Button type="button" onClick={() => void load()} disabled={loading} className="market-action-ghost">
              <RefreshCw size={15} className={loading ? 'spin' : ''} /> Làm mới
            </Button>
            {store && (
              <Button type="button" variant="primary" onClick={() => void syncIntoHoldings()} disabled={syncBusy}>
                <Activity size={15} /> Đồng bộ vào Tài sản
              </Button>
            )}
          </div>
        </div>

        <div className="market-macro-bar">
          <div className="market-macro-cell">
            <span className="market-macro-label">Tỷ giá USD/VND</span>
            <strong>~{market.fxUsdVnd.toLocaleString('vi-VN')} ₫</strong>
          </div>
          <div className="market-macro-cell">
            <span className="market-macro-label">Độ rộng thị trường</span>
            <strong>
              <span className="market-up-text">{marketStats.advancers} Tăng ▲</span>
              {' · '}
              <span className="market-down-text">{marketStats.decliners} Giảm ▼</span>
            </strong>
            <div className="market-breadth-bar" aria-hidden="true">
              <span className="market-breadth-fill" style={{ width: `${marketStats.advPct}%` }} />
            </div>
          </div>
          <div className="market-macro-cell">
            <span className="market-macro-label">Chênh lệch SJC – Quốc tế</span>
            <strong>+{money(String(Math.max(0, marketStats.sjcSpread)))} / lượng</strong>
          </div>
          {marketStats.topGainer && (
            <div className="market-macro-cell">
              <span className="market-macro-label">Tâm điểm phiên</span>
              <strong>
                {marketStats.topGainer.symbol}{' '}
                <span className="market-up-text">
                  ({marketStats.topGainer.changePct >= 0 ? '+' : ''}{marketStats.topGainer.changePct}%)
                </span>
              </strong>
            </div>
          )}
        </div>
      </header>

      {syncDone && (
        <div className="notice info row" role="status">
          <CheckCircle2 size={16} />
          <span>{syncDone}</span>
        </div>
      )}

      <div className="market-gold-strip">
        <article className="market-gold-box fw-hover-lift">
          <div className="row between">
            <span className="small muted row" style={{ gap: 6 }}><Coins size={15} /> Vàng miếng SJC (1 Lượng)</span>
            <span className={`stock-delta-pill ${market.gold.changePct24h >= 0 ? 'up' : 'down'}`}>
              {market.gold.changePct24h >= 0 ? '+' : ''}{market.gold.changePct24h}%
            </span>
          </div>
          <div className="market-gold-main">
            <div>
              <strong className="market-price">{money(String(market.gold.sjcPerLuongVnd))}</strong>
              <span className="meta muted" style={{ display: 'block' }}>{money(String(market.gold.sjcPerChiVnd))} / chỉ</span>
            </div>
            <MiniSparkline symbol="SJC" changePct={market.gold.changePct24h || 0.45} tone="gold" width={92} height={32} />
          </div>
        </article>

        <article className="market-gold-box fw-hover-lift">
          <div className="row between">
            <span className="small muted row" style={{ gap: 6 }}><Coins size={15} /> Vàng Nhẫn Trơn 9999 (1 Chỉ)</span>
            <Badge>VN 9999</Badge>
          </div>
          <div className="market-gold-main">
            <div>
              <strong className="market-price">{money(String(market.gold.nhan9999PerChiVnd))}</strong>
              <span className="meta muted" style={{ display: 'block' }}>10 chỉ = {money(String(market.gold.nhan9999PerChiVnd * 10))}</span>
            </div>
            <MiniSparkline symbol="NHAN9999" changePct={0.35} tone="gold" width={92} height={32} />
          </div>
        </article>

        <article className="market-gold-box fw-hover-lift">
          <div className="row between">
            <span className="small muted">Vàng thế giới Spot (XAU/USD)</span>
            <Badge>Quốc tế</Badge>
          </div>
          <div className="market-gold-main">
            <div>
              <strong className="market-price">${market.gold.xauUsd.toLocaleString('en-US')} / oz</strong>
              <span className="meta muted" style={{ display: 'block' }}>Quy đổi thô ~{money(String(market.gold.worldPerChiVnd))} / chỉ</span>
            </div>
            <MiniSparkline symbol="XAUUSD" changePct={market.gold.changePct24h || 0.25} tone="gold" width={92} height={32} />
          </div>
        </article>
      </div>

      <div className="market-toolbar stack" style={{ gap: 12 }}>
        <div className="row between" style={{ gap: 10, flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {sectors.map((sec) => (
              <button
                key={sec}
                type="button"
                className={`chip ${sector === sec ? 'active' : ''}`}
                onClick={() => setSector(sec)}
              >
                <span>{sec}</span>
                <span className="sector-count">({sectorCounts.get(sec) || 0})</span>
              </button>
            ))}
          </div>

          <div className="segmented" role="group" aria-label="Chế độ hiển thị bảng giá">
            <button type="button" className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')}>
              <LayoutGrid size={14} /> Thẻ Sparkline
            </button>
            <button type="button" className={viewMode === 'table' ? 'active' : ''} onClick={() => setViewMode('table')}>
              <Table2 size={14} /> Bảng Điện Tử
            </button>
          </div>
        </div>

        <div className="row between" style={{ gap: 10, flexWrap: 'wrap' }}>
          <div className="market-search-box" style={{ flex: '1 1 220px', maxWidth: 320 }}>
            <Search size={14} aria-hidden="true" />
            <input
              aria-label="Lọc bảng giá thị trường"
              placeholder="Tìm mã FPT, VCB, HPG hoặc ngành..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <form onSubmit={(e) => void addTicker(e)} className="row" style={{ gap: 6 }}>
            <input
              aria-label="Thêm mã chứng khoán theo dõi"
              className="control"
              style={{ width: 128, minHeight: 38, textTransform: 'uppercase' }}
              placeholder="VD: DGC"
              maxLength={5}
              value={customTicker}
              onChange={(e) => setCustomTicker(e.target.value.toUpperCase())}
            />
            <Button type="submit" disabled={!customTicker.trim()}>
              <Plus size={14} /> Thêm mã
            </Button>
          </form>
        </div>
      </div>

      {viewMode === 'grid' ? (
        <>
          <div className="market-stock-grid">
            {displayedStocks.map((s) => {
              const up = s.changePct >= 0;
              const isCustom = watchlist.includes(s.symbol);
              return (
                <article className="market-stock-chip fw-hover-lift" key={s.symbol}>
                  <div className="row between" style={{ gap: 6, flexWrap: 'nowrap' }}>
                    <div className="row" style={{ gap: 8, flexWrap: 'nowrap', minWidth: 0 }}>
                      <span className={`stock-monogram ${up ? 'up' : 'down'}`} aria-hidden="true">{s.symbol.slice(0, 3)}</span>
                      <div style={{ minWidth: 0 }}>
                        <strong className="stock-symbol">{s.symbol}</strong>
                        {s.exchange && <span className="stock-exchange">{s.exchange}</span>}
                      </div>
                    </div>
                    <div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                      <span className={`stock-delta-pill ${up ? 'up' : 'down'}`}>
                        {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                        {up ? '+' : ''}{s.changePct}%
                      </span>
                      {isCustom && (
                        <button
                          type="button"
                          className="chip"
                          style={{ padding: '2px 5px', fontSize: 11 }}
                          aria-label={`Bỏ theo dõi ${s.symbol}`}
                          onClick={() => void removeCustomTicker(s.symbol)}
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="stock-mid-row">
                    <div className="stock-price">{money(String(s.price))}</div>
                    <MiniSparkline symbol={s.symbol} changePct={s.changePct} tone={up ? 'up' : 'down'} width={74} height={26} />
                  </div>

                  <div className="stock-foot-row">
                    <span className="stock-meta-name">{s.name}</span>
                    <span className="stock-sector-tag">{s.sector}</span>
                  </div>
                </article>
              );
            })}
          </div>

          {canCollapse && (
            <button type="button" className="market-expand-btn" onClick={() => setExpanded((v) => !v)}>
              {expanded ? (
                <>
                  <ChevronUp size={16} /> Thu gọn danh sách (12 mã tiêu biểu)
                </>
              ) : (
                <>
                  <ChevronDown size={16} /> Xem toàn bộ {visibleStocks.length} mã cổ phiếu trên sàn
                </>
              )}
            </button>
          )}
        </>
      ) : (
        <div className="table-wrap">
          <table className="market-table">
            <thead>
              <tr>
                <th>Mã CK</th>
                <th>Sàn</th>
                <th>Doanh nghiệp</th>
                <th>Ngành</th>
                <th className="num">Giá khớp</th>
                <th className="num">Biến động 24h</th>
                <th>Xu hướng</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visibleStocks.map((s) => {
                const up = s.changePct >= 0;
                const isCustom = watchlist.includes(s.symbol);
                return (
                  <tr key={s.symbol}>
                    <td><strong>{s.symbol}</strong></td>
                    <td className="meta muted">{s.exchange || 'HOSE'}</td>
                    <td>{s.name}</td>
                    <td><span className="stock-sector-tag">{s.sector}</span></td>
                    <td className="num"><strong>{money(String(s.price))}</strong></td>
                    <td className="num">
                      <span className={`stock-delta-pill ${up ? 'up' : 'down'}`}>
                        {up ? '+' : ''}{s.changePct}%
                      </span>
                    </td>
                    <td><MiniSparkline symbol={s.symbol} changePct={s.changePct} tone={up ? 'up' : 'down'} width={72} height={24} /></td>
                    <td className="num">
                      {isCustom && (
                        <Button type="button" variant="ghost" aria-label={`Bỏ theo dõi ${s.symbol}`} onClick={() => void removeCustomTicker(s.symbol)}>
                          <X size={13} />
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
