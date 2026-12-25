import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeStocks,marketCollector} from '../src/runtime/market-data.ts';
const now=Date.parse('2026-11-17T11:40:00+07:00');
test('stock data converts the quoted unit, keeps the source timestamp and never substitutes another symbol',()=>{
 const rows=[{code:'FPT',date:'2026-11-17',time:'11:30:06',close:49.4,pctChange:0,floor:'HOSE'}, {code:'VCB',date:'2026-11-17',time:'11:30:06',close:null,pctChange:0,floor:'HOSE'}];
 const result=normalizeStocks({data:rows},['FPT','VCB','UNKNOWN'],now);
 assert.equal(result.length,1);assert.equal(result[0].price,'49400');assert.equal(result[0].symbol,'FPT');assert.equal(result[0].at,'2026-11-17T04:30:06.000Z');
});
test('an unavailable market produces explicit missing data with no simulated prices',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>{throw Error('offline');};
 try{const board=await marketCollector().refresh();assert.equal(board.mode,'real');assert.deepEqual(board.gold,[]);assert.deepEqual(board.stocks,[]);assert.deepEqual(board.errors,['PNJ: chưa lấy được giá.']);}finally{globalThis.fetch=original;}
});
