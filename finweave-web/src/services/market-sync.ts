import type {Store} from '../domain/model';
import {readPresentation,previewAction,executeAction,settleAction} from './presentation';
import {fetchStockPrices} from './stock-prices';
const marketBase=()=>((typeof import.meta!=='undefined'?(import.meta as any).env?.VITE_API_URL:'')||'').replace(/\/$/,'');
export type MarketQuote={catalogId:string;price:string;sell?:string;unit:'chi'|'share';currency:'VND';at:string;collectedAt:string;source:string;sourceId:string;url:string;symbol?:string;changePct?:number;zone?:string};
export type MarketBoard={mode:'real';collectedAt:string|null;gold:MarketQuote[];stocks:MarketQuote[];errors:string[]};
async function readServerBoard():Promise<MarketBoard>{
 const r=await fetch(`${marketBase()}/v2/market/live`);if(!r.ok)throw Error('MARKET_UNAVAILABLE');
 const b=await r.json();if(b.mode!=='real'||!Array.isArray(b.gold)||!Array.isArray(b.stocks))throw Error('MARKET_INVALID');return b;
}
/** Bảng giá đọc được gần nhất trong lần mở app này, để một nguồn lỗi không làm mất giá đã có. */
let lastServer:MarketBoard|null=null,lastStocks:MarketQuote[]=[];
export function resetMarketBoard(){lastServer=null;lastStocks=[];}
const clock=(at:string)=>new Date(at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'});
const missing=(source:string,held:MarketQuote[])=>source+(held.length?': chưa lấy được giá mới, đang hiện giá lúc '+clock(held.map(q=>q.at).sort().at(-1)!)+'.':': chưa lấy được giá.');
/** Vàng PNJ qua máy chủ, cổ phiếu do trình duyệt lấy từ VNDIRECT. Chỉ báo lỗi cả bảng khi không có giá nào. */
export async function readMarketBoard():Promise<MarketBoard>{
 const [server,stocks]=await Promise.allSettled([readServerBoard(),fetchStockPrices()]);
 if(server.status==='fulfilled')lastServer=server.value;
 if(stocks.status==='fulfilled')lastStocks=stocks.value;
 if(!lastServer&&!lastStocks.length)throw Error('Chưa lấy được giá lúc này. Bấm Làm mới để thử lại.');
 const gold=(lastServer?.gold??[]).filter(q=>q.sourceId.startsWith('pnj-official-'));
 const errors=[...(server.status==='fulfilled'?server.value.errors.filter(e=>e.startsWith('PNJ')):[missing('PNJ',gold)]),...(stocks.status==='fulfilled'?[]:[missing('VNDIRECT',lastStocks)])];
 return {mode:'real',collectedAt:new Date().toISOString(),gold,stocks:lastStocks,errors};
}
export function matchingMarketQuote(catalogId:string|undefined,board:MarketBoard){return [...board.gold,...board.stocks].find(q=>q.catalogId===catalogId);}
/** Máy chủ miễn phí ngủ khi vắng khách, lần gọi đầu có thể lỗi: tự thử lại hai lần rồi mới báo. */
export const marketRetry={retry:2,retryDelay:4000} as const;
let running:Promise<{updated:number;errors:string[]}>|null=null;
/** Tự cập nhật thì mỗi tài sản lưu tối đa một giá mỗi giờ, để sổ không có thêm hàng chục bản ghi trong một phiên giao dịch. */
const AUTO_SYNC_GAP_MS=3_600_000;
export async function syncMarketHoldings(board:MarketBoard,auto=false){if(running)return running;running=(async()=>{let current:Store=await readPresentation();let updated=0;const errors:string[]=[];
 for(const h of current.holdings.filter(h=>!h.archived)){
  let q=matchingMarketQuote(h.catalogId,board);if(!q)continue;
  const regional=h.quotes.filter(x=>x.compatible&&/^pnj-official-/.test(x.source)).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))[0]?.source.slice(13);if(h.catalogId==='gold-pnj-ring'&&regional&&regional!=='00'){const response=await fetch(`${marketBase()}/v2/market/gold?brand=PNJ&product=ring&zone=`+regional);if(!response.ok)continue;q=await response.json() as MarketQuote;}
  // Chỉ so với giá cùng nguồn: giá chính thức vẫn được lưu dù người dùng vừa tự nhập giá khác.
  const last=h.quotes.filter(x=>x.compatible&&x.source===q!.sourceId).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))[0],newer=last?Date.parse(q.at)-Date.parse(last.date):Infinity;
  if(newer<0||newer===0&&last.price===q.price)continue;
  if(auto&&newer<AUTO_SYNC_GAP_MS)continue;
  // current.clock là lúc sổ được ghi lần cuối, không phải bây giờ: so với nó thì giá mới luôn bị bỏ qua. Máy chủ kiểm lại lần nữa khi lưu.
  const now=Math.max(Date.now(),Date.parse(current.clock));if(Date.parse(q.at)>now+60_000||now-Date.parse(q.at)>7*86400000)continue;
  const command={kind:'quote',data:{id:h.id,price:q.price,currency:'VND',unit:q.unit,date:q.at.slice(0,10),at:q.at,sourceId:q.sourceId,compatible:'true'},key:crypto.randomUUID(),version:current.version};
  try{await previewAction(command,current);await executeAction(command,current);settleAction(command.key);updated++;current=await readPresentation();}catch{errors.push('Chưa lưu được báo giá cho '+h.name+'. Hệ thống sẽ thử lại ở kỳ thu thập tiếp theo.');break;}
 }
 return {updated,errors};})().finally(()=>{running=null;});return running;}
