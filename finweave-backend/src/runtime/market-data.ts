export const STOCK_SYMBOLS='FPT,CMG,CTR,VCB,TCB,MBB,ACB,BID,CTG,VPB,STB,HDB,TPB,VIB,SHB,SSI,VND,VCI,HCM,HPG,HSG,DGC,VNM,MSN,MWG,PNJ,FRT,SAB,VHM,VIC,VRE,KDH,NLG,GAS,PLX,POW,REE,PVD,PVS,GMD,VJC,HVN'.split(',');
export type MarketQuote={catalogId:string;price:string;sell?:string;unit:'chi'|'share';currency:'VND';at:string;collectedAt:string;source:string;sourceId:string;url:string;symbol?:string;changePct?:number;zone?:string};
export function providerTime(value:string,now=Date.now()){const m=value.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})(?::(\d{2}))?$/);if(!m)throw Error('PRICE_TIMESTAMP_INVALID');const [,d,mo,y,h,min,s='00']=m;const at=new Date(y+'-'+mo+'-'+d+'T'+h+':'+min+':'+s+'+07:00').toISOString();if(Date.parse(at)>now+60000||now-Date.parse(at)>7*86400000)throw Error('PRICE_TIMESTAMP_STALE');return at;}
export function wholePrice(n:number){if(!Number.isSafeInteger(n)||n<=0||n>1000000000)throw Error('PRICE_INVALID');return String(n);}
export function normalizePnj(data:any,zone:string,now=Date.now()):MarketQuote{const row=data.data?.find((r:any)=>r.masp==='N24K');return {catalogId:'gold-pnj-ring',price:wholePrice(Number(row?.giamua)*1000),sell:wholePrice(Number(row?.giaban)*1000),unit:'chi',currency:'VND',at:providerTime(String(data.updateDate),now),collectedAt:new Date(now).toISOString(),source:'PNJ · '+({'00':'Hồ Chí Minh','07':'Cần Thơ','11':'Hà Nội','13':'Đà Nẵng','14':'Tây Nguyên','21':'Đông Nam Bộ'} as Record<string,string>)[zone]+' · Nhẫn trơn 999.9 · mua vào',sourceId:'pnj-official-'+zone,url:'https://www.pnj.com.vn/site/gia-vang',zone};}
export function normalizeStocks(payload:any,symbols:string[],now=Date.now()):MarketQuote[]{const result=new Map<string,MarketQuote>();for(const r of payload.data??[]){if(!symbols.includes(r.code)||result.has(r.code)||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!/^\d{2}:\d{2}:\d{2}$/.test(r.time)||!Number.isFinite(Number(r.close))||Number(r.close)<=0)continue;const at=new Date(r.date+'T'+r.time+'+07:00').toISOString();if(Date.parse(at)>now+60000||now-Date.parse(at)>7*86400000)continue;const change=Number(r.pctChange);if(!Number.isFinite(change))continue;result.set(r.code,{catalogId:'stock-'+r.code.toLowerCase(),symbol:r.code,price:wholePrice(Math.round(Number(r.close)*1000)),changePct:change,unit:'share',currency:'VND',at,collectedAt:new Date(now).toISOString(),source:'VNDIRECT fInfo · '+r.floor,sourceId:'vndirect-official',url:'https://dstock.vndirect.com.vn/'});}return [...result.values()];}
/** Máy chủ (Render) chỉ đọc được PNJ. VNDIRECT không trả lời máy chủ, nên trình duyệt tự lấy: finweave-web/src/services/stock-prices.ts. */
const PNJ_URL = 'https://edge-cf-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=';
const stockUrl = (ids: string[]) => 'https://api-finfo.vndirect.com.vn/v4/stock_prices?sort=date:desc,time:desc&size=' + Math.max(200, ids.length * 3) + '&q=' + encodeURIComponent('code:' + ids.join(','));
const stockIds = (symbols: string[]) => [...new Set(symbols)].filter(s => /^[A-Z0-9]{3,5}$/.test(s)).sort().slice(0, 60);

const SOURCE_TIMEOUT_MS = 3_000; // cổng chỉ chờ cả bảng 5 giây
const FRESH_MS = 30_000;
const KEEP_MS = 86_400_000;
const KEEP_PER_ITEM = 60;

const fresh = new Map<string, { time: number; quotes: MarketQuote[] }>();
const flights = new Map<string, Promise<MarketQuote[]>>();
/** Giá máy chủ đã tự đọc từ nguồn trong 24 giờ, mới trước cũ sau: để giữ giá cũ và để đối chiếu lúc lưu. */
const seen = new Map<string, MarketQuote[]>();
const seenKey = (catalogId: string, sourceId: string) => catalogId + '|' + sourceId;

export function resetMarketMemory() { fresh.clear(); flights.clear(); seen.clear(); }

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

async function collect(key: string, url: string, parse: (raw: string) => MarketQuote[], freshMs = FRESH_MS): Promise<MarketQuote[]> {
  const hit = fresh.get(key);
  if (hit && Date.now() - hit.time < freshMs) return hit.quotes;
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

const parseStocks = (ids: string[]) => (raw: string) => {
  const quotes = normalizeStocks(JSON.parse(raw), ids);
  if (!quotes.length) throw Error('STOCK_PRICES_MISSING');
  return quotes;
};
const pnjQuotes = (zone: string, freshMs?: number) => collect('PNJ-' + zone, PNJ_URL + zone, raw => [normalizePnj(JSON.parse(raw), zone)], freshMs);
const vndirectQuotes = (ids: string[], freshMs?: number) => collect('STOCK-' + ids.join(','), stockUrl(ids), parseStocks(ids), freshMs);

/** Giá vàng PNJ; nguồn đang lỗi thì trả giá thật gần nhất trong 24 giờ (thời điểm nằm ở "at"). Thương hiệu khác: người dùng tự nhập giá. */
export async function goldQuote(brand = 'PNJ', product = 'ring', zone = '00'): Promise<MarketQuote> {
  if (brand !== 'PNJ' || product !== 'ring') throw Error('GOLD_SOURCE_NOT_CONNECTED');
  if (!['00', '07', '11', '13', '14', '21'].includes(zone)) throw Error('GOLD_ZONE_INVALID');
  try { return (await pnjQuotes(zone))[0]!; } catch { /* dùng giá thật gần nhất bên dưới */ }
  const last = lastSeen('gold-pnj-ring', 'pnj-official-' + zone);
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
  if (catalogId !== 'gold-pnj-ring' || !sourceId.startsWith('pnj-official-')) throw Error('PRICE_PROFILE_MISMATCH');
  return goldQuote('PNJ', 'ring', sourceId.slice(13));
}

/** Nguồn giá cổ phiếu do trình duyệt của người dùng tự lấy từ VNDIRECT. */
export const BROWSER_STOCK_SOURCE = 'vndirect-client';
/**
 * Máy chủ không đọc được VNDIRECT nên không đối chiếu được giá này; nó đáng tin ngang giá người dùng tự nhập và chỉ ảnh hưởng sổ của họ.
 * Vẫn chặn giá sai loại, sai đơn vị, quá cũ hoặc ở tương lai.
 */
export function browserStockQuote(catalogId: string, price: { value: string; per: string; currency: string }, at: string, now = Date.now()) {
  const time = Date.parse(at);
  if (!/^stock-[a-z0-9]{3,5}$/.test(catalogId) || price.per !== 'share' || price.currency !== 'VND' || !/^[1-9]\d*$/.test(price.value)) throw Error('PRICE_INVALID');
  if (!Number.isFinite(time) || time > now + 60_000 || now - time > 7 * 86_400_000) throw Error('PRICE_TIMESTAMP_STALE');
  return { price: wholePrice(Number(price.value)), at, unit: 'share' as const, url: 'https://dstock.vndirect.com.vn/', collectedAt: new Date(now).toISOString() };
}

export type MarketBoard = { mode: 'real'; collectedAt: string | null; gold: MarketQuote[]; stocks: MarketQuote[]; errors: string[] };

function shortTime(at: string) {
  const s = new Date(Date.parse(at) + 7 * 3_600_000).toISOString();
  return s.slice(11, 16) + ' ' + s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4);
}

/** Bảng giá của máy chủ chỉ có vàng PNJ; trình duyệt ghép thêm cổ phiếu. Nguồn lỗi thì giữ giá cũ, kèm thời điểm. */
export function marketCollector(options: { freshMs?: number } = {}) {
  let held: MarketQuote[] = [], active: Promise<MarketBoard> | null = null;
  const read = async (): Promise<MarketBoard> => {
    let errors: string[] = [];
    try { held = await pnjQuotes('00', options.freshMs); } catch {
      errors = ['PNJ: ' + (held[0] ? 'chưa lấy được giá mới, đang hiện giá lúc ' + shortTime(held[0].at) + '.' : 'chưa lấy được giá.')];
    }
    return { mode: 'real', collectedAt: new Date().toISOString(), gold: held, stocks: [], errors };
  };
  return { refresh: () => active ??= read().finally(() => { active = null; }) };
}
