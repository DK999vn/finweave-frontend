import type {Store} from './model';
import {isCurrentEvent} from './event-view';
import {addDays} from './planning';
import {D,day,eligible,movement,sum} from './selectors';

export function transactionHistoryUrl(store:Store,accountId?:string,asOf=day(store.clock),basePath='/transactions'){
  const account=store.accounts.find(item=>item.id===accountId);
  const query=new URLSearchParams({
    start:account?.date??store.tracking,
    end:addDays(asOf,1),
    scope:account?account.id:store.accounts.map(item=>item.id).join(','),
  });
  if(account)query.set('account',account.id);
  return basePath+'?'+query+'#transaction-history';
}

export function accountLedgerSummary(store:Store,accountId:string,asOf=day(store.clock)){
  const account=store.accounts.find(item=>item.id===accountId);
  const events=store.events.filter(event=>eligible(event)&&event.date>=(account?.date??store.tracking)&&event.date<=asOf&&(event.account===accountId||event.to===accountId));
  // Bản cũ và dòng đảo triệt tiêu nhau: tính vào số dư, nhưng không phải tiền vào, tiền ra hay giao dịch thật.
  const current=events.filter(isCurrentEvent);
  const movements=current.map(event=>movement(event,accountId));
  const incoming=sum(movements.filter(value=>value.gt(0)));
  const outgoing=sum(movements.filter(value=>value.lt(0)).map(value=>value.neg()));
  const opening=account&&account.date<=asOf?account.opening:'0';
  return {opening,incoming,outgoing,balance:D(opening).plus(sum(events.map(event=>movement(event,accountId)))).toFixed(0),count:current.length};
}
