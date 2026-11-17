import {it,expect} from 'vitest';
import {fixture} from '../src/domain/fixtures';
import {snapshot,periodPreset} from '../src/domain/selectors';
import {matchingMarketQuote} from '../src/services/market-sync';
it('keeps cost separate and values six chi using the verified brand quote, ahead of a newer manual quote',()=>{
 const s=fixture();s.clock='2026-11-17T12:00:00+07:00';s.holdings=[{...s.holdings[1],catalogId:'gold-btmc-ring',quantity:'6',date:'2026-11-17',quantities:[{date:'2026-11-17',quantity:'6',reason:'Owner declaration'}],cost:{amount:'88080000',date:'2026-11-17',quantity:'6',source:'manual-owner'},quotes:[{price:'8540000',currency:'VND',unit:'chi',date:'2026-11-17T11:30:00+07:00',source:'manual-owner',compatible:true},{price:'13350000',currency:'VND',unit:'chi',date:'2026-11-17T11:08:00+07:00',source:'btmc-official',compatible:true}]}];
 const h=snapshot(s,periodPreset('month',s)).holdings[0];expect(h.value).toBe('80100000');expect(h.cost!.amount).toBe('88080000');
 expect(matchingMarketQuote('gold-sjc-ring',{mode:'real',collectedAt:null,gold:[],stocks:[],errors:[]})).toBeUndefined();
});
