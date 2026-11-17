export function normalizePnjGold(data:any,zone:string,now=Date.now()){
 const match=String(data.updateDate).match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})$/);
 if(!match)throw Error('GOLD_PRICE_INVALID');const [,d,m,y,h,min,s]=match;const at=new Date(y+'-'+m+'-'+d+'T'+h+':'+min+':'+s+'+07:00').toISOString();
 if(Date.parse(at)>now+60000||now-Date.parse(at)>7*86400000)throw Error('GOLD_PRICE_STALE');
 const row=data.data?.find((r:any)=>r.masp==='N24K'),price=Number(row?.giamua)*1000;
 if(!Number.isSafeInteger(price)||price<1000000||price>100000000)throw Error('GOLD_PRICE_INVALID');
 return {price:String(price),unit:'chi',currency:'VND',at,source:'PNJ · Nhẫn trơn 999.9 · giá mua vào',url:'https://www.pnj.com.vn/site/gia-vang',zone};
}
const cache=new Map<string,{at:number;data:any}>();
export async function getPnjGold(zone:string){if(!['00','07','11','13','14','21'].includes(zone))throw Error('GOLD_ZONE_INVALID');const cached=cache.get(zone);if(cached&&Date.now()-cached.at<60000)return cached.data;
 const r=await fetch('https://edge-cf-api.pnj.io/ecom-frontend/v1/get-gold-price?zone='+zone,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('GOLD_PRICE_UNAVAILABLE');const data=normalizePnjGold(await r.json(),zone);cache.set(zone,{at:Date.now(),data});return data;}
