export const STOCK_SYMBOLS='FPT,CMG,CTR,VCB,TCB,MBB,ACB,BID,CTG,VPB,STB,HDB,TPB,VIB,SHB,SSI,VND,VCI,HCM,HPG,HSG,DGC,VNM,MSN,MWG,PNJ,FRT,SAB,VHM,VIC,VRE,KDH,NLG,GAS,PLX,POW,REE,PVD,PVS,GMD,VJC,HVN'.split(',');
export type MarketQuote={catalogId:string;price:string;sell?:string;unit:'chi'|'share';currency:'VND';at:string;collectedAt:string;source:string;sourceId:string;url:string;symbol?:string;changePct?:number;zone?:string};
export function providerTime(value:string,now=Date.now()){const m=value.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})(?::(\d{2}))?$/);if(!m)throw Error('PRICE_TIMESTAMP_INVALID');const [,d,mo,y,h,min,s='00']=m;const at=new Date(y+'-'+mo+'-'+d+'T'+h+':'+min+':'+s+'+07:00').toISOString();if(Date.parse(at)>now+60000||now-Date.parse(at)>7*86400000)throw Error('PRICE_TIMESTAMP_STALE');return at;}
export function wholePrice(n:number){if(!Number.isSafeInteger(n)||n<=0||n>1000000000)throw Error('PRICE_INVALID');return String(n);}
export function normalizePnj(data:any,zone:string,now=Date.now()):MarketQuote{const row=data.data?.find((r:any)=>r.masp==='N24K');return {catalogId:'gold-pnj-ring',price:wholePrice(Number(row?.giamua)*1000),sell:wholePrice(Number(row?.giaban)*1000),unit:'chi',currency:'VND',at:providerTime(String(data.updateDate),now),collectedAt:new Date(now).toISOString(),source:'PNJ · '+({'00':'Hồ Chí Minh','07':'Cần Thơ','11':'Hà Nội','13':'Đà Nẵng','14':'Tây Nguyên','21':'Đông Nam Bộ'} as Record<string,string>)[zone]+' · Nhẫn trơn 999.9 · mua vào',sourceId:'pnj-official-'+zone,url:'https://www.pnj.com.vn/site/gia-vang',zone};}
export function normalizeBtmc(html:string,product:'ring'|'bar',now=Date.now()):MarketQuote{const time=html.match(/Cập nhật lúc\s*(\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}(?::\d{2})?)/)?.[1];const row=[...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>m[1]).find(r=>(product==='ring'?/NHẪN TRÒN TRƠN BẢO TÍN/:/VÀNG MIẾNG VRTL BẢO TÍN/).test(r));if(!row||!time)throw Error('BTMC_PRODUCT_MISSING');const numbers=[...row.matchAll(/<b>\s*(\d+(?:\.\d+)?)\s*<\/b>/g)].map(m=>Number(m[1]));const [buy,sell]=numbers.slice(-2);return {catalogId:'gold-btmc-'+product,price:wholePrice(buy*1000),sell:wholePrice(sell*1000),unit:'chi',currency:'VND',at:providerTime(time,now),collectedAt:new Date(now).toISOString(),source:'BTMC · '+(product==='ring'?'Nhẫn tròn trơn':'Vàng miếng VRTL')+' · mua vào',sourceId:'btmc-official',url:'https://btmc.vn/'};}
export function normalizeStocks(payload:any,symbols:string[],now=Date.now()):MarketQuote[]{const result=new Map<string,MarketQuote>();for(const r of payload.data??[]){if(!symbols.includes(r.code)||result.has(r.code)||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!/^\d{2}:\d{2}:\d{2}$/.test(r.time)||!Number.isFinite(Number(r.close))||Number(r.close)<=0)continue;const at=new Date(r.date+'T'+r.time+'+07:00').toISOString();if(Date.parse(at)>now+60000||now-Date.parse(at)>7*86400000)continue;const change=Number(r.pctChange);if(!Number.isFinite(change))continue;result.set(r.code,{catalogId:'stock-'+r.code.toLowerCase(),symbol:r.code,price:wholePrice(Math.round(Number(r.close)*1000)),changePct:change,unit:'share',currency:'VND',at,collectedAt:new Date(now).toISOString(),source:'VNDIRECT fInfo · '+r.floor,sourceId:'vndirect-official',url:'https://dstock.vndirect.com.vn/'});}return [...result.values()];}
/** Ba nguồn giá. Địa chỉ ở đây và ở infra/cloudflare/market-sources.ts phải giống nhau (có test). */
export type MarketSource = 'pnj' | 'btmc' | 'vndirect';
const stockUrl = (ids: string[]) => 'https://api-finfo.vndirect.com.vn/v4/stock_prices?sort=date:desc,time:desc&size=' + Math.max(200, ids.length * 3) + '&q=' + encodeURIComponent('code:' + ids.join(','));
const stockIds = (symbols: string[]) => [...new Set(symbols)].filter(s => /^[A-Z0-9]{3,5}$/.test(s)).sort().slice(0, 60);
export const MARKET_SOURCES = {
  pnj: 'https://edge-cf-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=',
  btmc: 'https://btmc.vn/Home/BGiaVang',
  vndirect: stockUrl(stockIds(STOCK_SYMBOLS)),
} as const;
const SOURCE_NAME: Record<MarketSource, string> = { pnj: 'PNJ', btmc: 'BTMC', vndirect: 'VNDIRECT' };

const SOURCE_TIMEOUT_MS = 3_000; // cổng chỉ chờ cả bảng 5 giây
const FRESH_MS = 30_000;
const VIA_EDGE_MS = 10 * 60_000; // nguồn vừa phải nhờ cổng lấy thì khoảng này không tự hỏi lại
const KEEP_MS = 86_400_000;
const KEEP_PER_ITEM = 60;

const fresh = new Map<string, { time: number; quotes: MarketQuote[] }>();
const flights = new Map<string, Promise<MarketQuote[]>>();
const viaEdge = new Map<MarketSource, number>();
/** Giá máy chủ đã tự đọc từ nguồn trong 24 giờ, mới trước cũ sau: để giữ giá cũ và để đối chiếu lúc lưu. */
const seen = new Map<string, MarketQuote[]>();
const seenKey = (catalogId: string, sourceId: string) => catalogId + '|' + sourceId;

export function resetMarketMemory() { fresh.clear(); flights.clear(); viaEdge.clear(); seen.clear(); }

function remember(key: string, quotes: MarketQuote[]) {
  fresh.set(key, { time: Date.now(), quotes });
  for (const q of quotes) {
    const id = seenKey(q.catalogId, q.sourceId), same = (x: MarketQuote) => x.at === q.at && x.price === q.price;
    seen.set(id, [q, ...(seen.get(id) ?? []).filter(x => !same(x))].slice(0, KEEP_PER_ITEM));
  }
  return quotes;
}
function lastSeen(catalogId: string, sourceId: string, match: (q: MarketQuote) => boolean = () => true) {
  return (seen.get(seenKey(catalogId, sourceId)) ?? []).find(q => Date.now() - Date.parse(q.collectedAt) < KEEP_MS && match(q));
}

async function collect(source: MarketSource, key: string, url: string, parse: (raw: string) => MarketQuote[], freshMs = FRESH_MS): Promise<MarketQuote[]> {
  const hit = fresh.get(key);
  if (hit && Date.now() - hit.time < freshMs) return hit.quotes;
  if (Date.now() - (viaEdge.get(source) ?? -Infinity) < VIA_EDGE_MS) throw Error('MARKET_SOURCE_VIA_EDGE');
  const running = flights.get(key);
  if (running) return running;
  const promise = (async () => {
    const r = await fetch(url, { signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS) });
    if (!r.ok) throw Error('MARKET_SOURCE_UNAVAILABLE');
    return remember(key, parse(await r.text()));
  })();
  flights.set(key, promise);
  try { return await promise; } finally { flights.delete(key); }
}

function parseBtmc(html: string): MarketQuote[] {
  const quotes = (['ring', 'bar'] as const).flatMap(product => { try { return [normalizeBtmc(html, product)]; } catch { return []; } });
  if (!quotes.length) throw Error('BTMC_PRODUCT_MISSING');
  return quotes;
}
const parseStocks = (ids: string[]) => (raw: string) => {
  const quotes = normalizeStocks(JSON.parse(raw), ids);
  if (!quotes.length) throw Error('STOCK_PRICES_MISSING');
  return quotes;
};
const pnjQuotes = (zone: string, freshMs?: number) => collect('pnj', 'PNJ-' + zone, MARKET_SOURCES.pnj + zone, raw => [normalizePnj(JSON.parse(raw), zone)], freshMs);
const btmcQuotes = (freshMs?: number) => collect('btmc', 'BTMC', MARKET_SOURCES.btmc, parseBtmc, freshMs);
const stockKey = (ids: string[]) => 'STOCK-' + ids.join(',');
const vndirectQuotes = (ids: string[], freshMs?: number) => collect('vndirect', stockKey(ids), stockUrl(ids), parseStocks(ids), freshMs);

/** Giá vàng của một thương hiệu; nguồn đang lỗi thì trả giá thật gần nhất trong 24 giờ (thời điểm nằm ở "at"). */
export async function goldQuote(brand = 'PNJ', product = 'ring', zone = '00'): Promise<MarketQuote> {
  const pnj = brand === 'PNJ' && product === 'ring';
  if (!pnj && !(brand === 'BTMC' && ['ring', 'bar'].includes(product))) throw Error('GOLD_SOURCE_NOT_CONNECTED');
  if (pnj && !['00', '07', '11', '13', '14', '21'].includes(zone)) throw Error('GOLD_ZONE_INVALID');
  const catalogId = 'gold-' + brand.toLowerCase() + '-' + product, sourceId = pnj ? 'pnj-official-' + zone : 'btmc-official';
  try {
    const quote = (await (pnj ? pnjQuotes(zone) : btmcQuotes())).find(q => q.catalogId === catalogId);
    if (quote) return quote;
  } catch { /* dùng giá thật gần nhất bên dưới */ }
  const last = lastSeen(catalogId, sourceId);
  if (!last) throw Error('MARKET_SOURCE_UNAVAILABLE');
  return last;
}

/** Giá cổ phiếu; nguồn đang lỗi thì trả giá thật gần nhất trong 24 giờ của các mã đã có. */
export async function stockQuotes(symbols = STOCK_SYMBOLS): Promise<MarketQuote[]> {
  const ids = stockIds(symbols);
  if (!ids.length) return [];
  try { return await vndirectQuotes(ids); } catch (error) {
    const last = ids.flatMap(id => lastSeen('stock-' + id.toLowerCase(), 'vndirect-official') ?? []);
    if (!last.length) throw error;
    return last;
  }
}

/**
 * Giá để đối chiếu trước khi lưu vào sổ. Giá người dùng gửi lên chỉ được nhận khi chính máy chủ đã đọc đúng giá đó
 * từ nguồn trong 24 giờ qua; không có thì lấy giá hiện tại để nơi gọi so và từ chối nếu lệch.
 */
export async function verifiedQuote(catalogId: string, sourceId: string, expected?: { price: string; at: string }) {
  if (expected) {
    const known = lastSeen(catalogId, sourceId, q => q.price === expected.price && Date.parse(q.at) === Date.parse(expected.at));
    if (known) return known;
  }
  if (catalogId.startsWith('stock-') && sourceId === 'vndirect-official') {
    const symbol = catalogId.slice(6).toUpperCase();
    const q = (await stockQuotes(STOCK_SYMBOLS.includes(symbol) ? STOCK_SYMBOLS : [symbol])).find(q => q.symbol === symbol);
    if (!q) throw Error('STOCK_PRICE_MISSING');
    return q;
  }
  const m = catalogId.match(/^gold-(pnj|btmc)-(ring|bar)$/);
  if (!m) throw Error('PRICE_PROFILE_MISMATCH');
  const zone = sourceId.startsWith('pnj-official-') ? sourceId.slice(13) : '00';
  const q = await goldQuote(m[1]!.toUpperCase(), m[2], zone);
  if (q.sourceId !== sourceId) throw Error('PRICE_SOURCE_MISMATCH');
  return q;
}

export type MarketBoard = { mode: 'real'; collectedAt: string | null; gold: MarketQuote[]; stocks: MarketQuote[]; errors: string[]; missing: MarketSource[] };

function shortTime(at: string) {
  const s = new Date(Date.parse(at) + 7 * 3_600_000).toISOString();
  return s.slice(11, 16) + ' ' + s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4);
}

/** Bảng giá chung: nguồn nào có thì hiện; nguồn lỗi thì giữ giá cũ của riêng nó, kèm thời điểm. */
export function marketCollector(options: { freshMs?: number } = {}) {
  let collectedAt: string | null = null, missing: MarketSource[] = [];
  let active: Promise<MarketBoard> | null = null;
  const held: Record<MarketSource, MarketQuote[]> = { pnj: [], btmc: [], vndirect: [] };
  const board = (): MarketBoard => ({
    mode: 'real', collectedAt, gold: [...held.pnj, ...held.btmc], stocks: held.vndirect, missing: [...missing],
    errors: missing.map(source => {
      const newest = held[source].map(q => q.at).sort().at(-1);
      return SOURCE_NAME[source] + (newest ? ': chưa lấy được giá mới, đang hiện giá lúc ' + shortTime(newest) + '.' : ': chưa lấy được giá.');
    }),
  });
  const keep = (source: MarketSource, quotes: MarketQuote[]) => {
    const ids = new Set(quotes.map(q => q.catalogId));
    held[source] = [...quotes, ...held[source].filter(q => !ids.has(q.catalogId))];
  };
  const refresh = () => {
    if (active) return active;
    active = (async () => {
      const jobs: [MarketSource, Promise<MarketQuote[]>][] = [
        ['pnj', pnjQuotes('00', options.freshMs)], ['btmc', btmcQuotes(options.freshMs)], ['vndirect', vndirectQuotes(stockIds(STOCK_SYMBOLS), options.freshMs)],
      ];
      const results = await Promise.allSettled(jobs.map(([, job]) => job));
      missing = [];
      results.forEach((r, i) => { const source = jobs[i]![0]; if (r.status === 'fulfilled') keep(source, r.value); else missing.push(source); });
      collectedAt = new Date().toISOString();
      return board();
    })().finally(() => { active = null; });
    return active;
  };
  /** Nhận dữ liệu gốc do cổng Cloudflare lấy hộ. Máy chủ tự đọc giá bằng đúng bộ đọc và bộ kiểm của mình; đọc không được thì bỏ. */
  const ingest = (raw: { btmc?: unknown; vndirect?: unknown }): MarketBoard => {
    const ids = stockIds(STOCK_SYMBOLS);
    const readers = [['btmc', 'BTMC', parseBtmc], ['vndirect', stockKey(ids), parseStocks(ids)]] as const;
    for (const [source, key, parse] of readers) {
      const text = raw[source];
      if (typeof text !== 'string' || !text) continue;
      try {
        keep(source, remember(key, parse(text)));
        viaEdge.set(source, Date.now());
        missing = missing.filter(s => s !== source);
        collectedAt = new Date().toISOString();
      } catch { /* dữ liệu không đọc được thì coi như nguồn vẫn lỗi */ }
    }
    return board();
  };
  return { refresh, ingest, get: board };
}
