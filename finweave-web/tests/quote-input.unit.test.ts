import {it,expect} from 'vitest';
import {commandOperation} from '../src/services/command-adapter';
import {fixture} from '../src/domain/fixtures';
it('the gold valuation UI sends the owner source accepted by production and preserves the quote timestamp',()=>{
 const store=fixture();
 const {operation,input}=commandOperation({kind:'quote',data:{id:'gold',price:'14460000',currency:'VND',unit:'chi',date:'2026-07-22',at:'2026-07-22T10:59:00+07:00',compatible:'true'},key:'gold-save',version:store.version},store);
 expect(operation).toBe('recordPriceQuote');
 expect(input.sourceId).toBe('manual-owner');
 expect(input.at).toBe('2026-07-22T10:59:00+07:00');
 expect(input.price).toEqual({value:'14460000',currency:'VND',per:'chi'});
});
