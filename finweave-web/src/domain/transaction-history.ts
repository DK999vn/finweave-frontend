import type {Store} from './model';
import {addDays} from './planning';
import {D,day,eligible,movement,sum} from './selectors';

/** Ngày cuối của toàn bộ lịch sử: hôm nay, hoặc xa hơn khi có khoản ghi nhầm ngày tương lai. */
export const historyEnd=(store:Store,accountId?:string)=>store.events.filter(e=>!accountId||e.account===accountId||e.to===accountId).reduce((end,e)=>e.date>end?e.date:end,day(store.clock));

export function transactionHistoryUrl(store:Store,accountId?:string,asOf=historyEnd(store,accountId),basePath='/transactions'){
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
  const movements=events.map(event=>movement(event,accountId));
  const incoming=sum(movements.filter(value=>value.gt(0)));
  const outgoing=sum(movements.filter(value=>value.lt(0)).map(value=>value.neg()));
  const opening=account&&account.date<=asOf?account.opening:'0';
  return {opening,incoming,outgoing,balance:D(opening).plus(sum(movements)).toFixed(0),count:events.length};
}
