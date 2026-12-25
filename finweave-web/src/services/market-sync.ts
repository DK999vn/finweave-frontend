import type {Store} from '../domain/model';
import {readPresentation,previewAction,executeAction,settleAction} from './presentation';
const marketBase=()=>((typeof import.meta!=='undefined'?(import.meta as any).env?.VITE_API_URL:'')||'').replace(/\/$/,'');
export type MarketQuote={catalogId:string;price:string;sell?:string;unit:'chi'|'share';currency:'VND';at:string;collectedAt:string;source:string;sourceId:string;url:string;symbol?:string;changePct?:number;zone?:string};
export type MarketBoard={mode:'real';collectedAt:string|null;gold:MarketQuote[];stocks:MarketQuote[];errors:string[]};
export async function readMarketBoard():Promise<MarketBoard>{const r=await fetch(`${marketBase()}/v2/market/live`);if(!r.ok)throw Error('Chưa lấy được giá lúc này. Bấm Làm mới để thử lại.');const b=await r.json();if(b.mode!=='real'||!Array.isArray(b.gold)||!Array.isArray(b.stocks))throw Error('Nguồn bảng giá không hợp lệ.');return b;}
export function matchingMarketQuote(catalogId:string|undefined,board:MarketBoard){return [...board.gold,...board.stocks].find(q=>q.catalogId===catalogId);}
/** Máy chủ miễn phí ngủ khi vắng khách, lần gọi đầu có thể lỗi: tự thử lại hai lần rồi mới báo. */
export const marketRetry={retry:2,retryDelay:4000} as const;
let running:Promise<{updated:number;errors:string[]}>|null=null;
export async function syncMarketHoldings(board:MarketBoard){if(running)return running;running=(async()=>{let current:Store=await readPresentation();let updated=0;const errors:string[]=[];
 for(const h of current.holdings.filter(h=>!h.archived)){
  let q=matchingMarketQuote(h.catalogId,board);if(!q)continue;
  const regional=h.quotes.filter(x=>x.compatible&&/^pnj-official-/.test(x.source)).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))[0]?.source.slice(13);if(h.catalogId==='gold-pnj-ring'&&regional&&regional!=='00'){const response=await fetch(`${marketBase()}/v2/market/gold?brand=PNJ&product=ring&zone=`+regional);if(!response.ok)continue;q=await response.json() as MarketQuote;}
  const last=h.quotes.filter(x=>x.compatible).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))[0];if(last&&Date.parse(last.date)===Date.parse(q.at)&&last.price===q.price&&last.source===q.sourceId)continue;
  if(Date.parse(q.at)>Date.parse(current.clock)||Date.parse(current.clock)-Date.parse(q.at)>7*86400000)continue;
  const command={kind:'quote',data:{id:h.id,price:q.price,currency:'VND',unit:q.unit,date:q.at.slice(0,10),at:q.at,sourceId:q.sourceId,compatible:'true'},key:crypto.randomUUID(),version:current.version};
  try{await previewAction(command,current);await executeAction(command,current);settleAction(command.key);updated++;current=await readPresentation();}catch{errors.push('Chưa lưu được báo giá cho '+h.name+'. Hệ thống sẽ thử lại ở kỳ thu thập tiếp theo.');break;}
 }
 return {updated,errors};})().finally(()=>{running=null;});return running;}
