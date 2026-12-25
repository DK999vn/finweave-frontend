import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeBtmc,normalizeStocks,marketCollector} from '../src/runtime/market-data.ts';
const now=Date.parse('2026-11-17T11:40:00+07:00');
test('BTMC uses the exact ring row, thousand VND per chi and publisher time',()=>{
 const html='<tr><td>NHẪN TRÒN TRƠN BẢO TÍN<br/> MINH CHÂU</td><td><b>999.9</b></td><td><b>13350</b></td><td><b>13750</b></td></tr>Cập nhật lúc 17/11/2026 11:08';
 const q=normalizeBtmc(html,'ring',now);
 assert.equal(q.price,'13350000');assert.equal(q.sell,'13750000');
 assert.equal(q.at,'2026-11-17T04:08:00.000Z');assert.equal(q.sourceId,'btmc-official');
 assert.throws(()=>normalizeBtmc(html,'bar',now));
});
test('stock data converts the quoted unit, keeps the source timestamp and never substitutes another symbol',()=>{
 const rows=[{code:'FPT',date:'2026-11-17',time:'11:30:06',close:49.4,pctChange:0,floor:'HOSE'}, {code:'VCB',date:'2026-11-17',time:'11:30:06',close:null,pctChange:0,floor:'HOSE'}];
 const result=normalizeStocks({data:rows},['FPT','VCB','UNKNOWN'],now);
 assert.equal(result.length,1);assert.equal(result[0].price,'49400');assert.equal(result[0].symbol,'FPT');assert.equal(result[0].at,'2026-11-17T04:30:06.000Z');
});
test('an unavailable market produces explicit missing data with no simulated prices',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>{throw Error('offline');};
 try{const board=await marketCollector().refresh();assert.equal(board.mode,'real');assert.deepEqual(board.gold,[]);assert.deepEqual(board.stocks,[]);assert.deepEqual(board.missing,['pnj','btmc','vndirect']);assert.equal(board.errors.length,3);}finally{globalThis.fetch=original;}
});
