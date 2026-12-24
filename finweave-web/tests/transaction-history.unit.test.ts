import {it,expect} from 'vitest';
import {fixture} from '../src/domain/fixtures';
import {periodPreset,snapshot} from '../src/domain/selectors';
import {accountLedgerSummary,transactionHistoryUrl} from '../src/domain/transaction-history';
import type {Event} from '../src/domain/model';

it('opens all seven historical wallet entries even when the current month is empty',()=>{
 const store=fixture('F-BASE');
 store.clock='2026-11-17T18:00:00+07:00';
 store.tracking='2026-01-01';
 store.accounts=[{id:'wallet',name:'ZaloPay',kind:'wallet',opening:'0',date:store.tracking,archived:false,source:'manual'}];
 store.events=[['expense','1000000'],['expense','1000000'],['expense','100000'],['expense','17000'],['income','1000000'],['income','500000'],['income','30000']].map(([kind,amount],index)=>({id:String(index),kind,amount,date:'2026-10-'+(11+index),account:'wallet',category:'Khác',description:'OCR',posting:'posted',reconciliation:'clear',source:'Ảnh giao dịch',version:1,history:[]} as Event));
 const current=snapshot(store,periodPreset('month',store));
 expect(current.events).toHaveLength(0);
 expect(current.balances[0].balance).toBe('-587000');
 expect(accountLedgerSummary(store,'wallet')).toEqual({opening:'0',incoming:'1530000',outgoing:'2117000',balance:'-587000',count:7});
 const url=new URL(transactionHistoryUrl(store,'wallet'), 'https://finweave.pages.dev');
 expect(Object.fromEntries(url.searchParams)).toEqual({start:'2026-01-01',end:'2026-11-18',scope:'wallet',account:'wallet'});
 expect(url.hash).toBe('#transaction-history');
 expect(snapshot(store,{start:url.searchParams.get('start')!,end:url.searchParams.get('end')!,scope:['wallet'],label:'Lịch sử'}).events).toHaveLength(7);
});

it('uses the same transfer, reversal and posting rules as the account balance',()=>{
 const store=fixture();
 const transfer=store.events.find(event=>event.kind==='transfer'&&event.to==='wallet')!;
 // Như sổ thật: bút toán đảo luôn đi kèm bản gốc đã đánh dấu 'reversed'. Cặp này không phải tiền vào hay tiền ra.
 transfer.posting='reversed';
 store.events.push({...transfer,id:'reversal',reversal:true,posting:'posted'});
 store.events.push({...transfer,id:'draft',posting:'draft'});
 const ledger=accountLedgerSummary(store,'wallet');
 const balance=snapshot(store,periodPreset('month',store)).balances.find(account=>account.id==='wallet')!.balance;
 expect(ledger.balance).toBe(balance);
 expect(ledger.incoming).toBe('0');
 expect(ledger.outgoing).toBe('250000');
 expect(ledger.count).toBe(1);
});
