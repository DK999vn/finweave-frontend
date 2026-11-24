import type {Store,MonthlyBudget} from './model';
import {D,day,eligible,occurrences,plannedRows,snapshot,sum,goalSummary} from './selectors';
import {extractTagFromDescription} from './tag-rules';
export function monthBounds(month:string){const [y,m]=month.split('-').map(Number);return {start:month+'-01',end:new Date(Date.UTC(y,m,1)).toISOString().slice(0,10)};}
export const budgetCategoryOf=(s:Store,e:Store['events'][number])=>e.kind==='refund'?s.events.find(x=>x.id===e.origin)?.category??e.category:e.category;
export function tagExpenseBreakdown(events:Store['events']):{tag:string;amount:string;count:number}[]{
 const map=new Map<string,{total:ReturnType<typeof D>;count:number}>();
 for(const e of events){
  if(!eligible(e)||e.reversal||e.kind!=='expense'||e.description.startsWith('[ĐÃ XÓA]'))continue;
  const tag=extractTagFromDescription(e.description);
  if(!tag)continue;
  const prev=map.get(tag);
  map.set(tag,{total:prev?prev.total.plus(e.amount):D(e.amount),count:(prev?.count??0)+1});
 }
 return [...map.entries()].map(([tag,v])=>({tag,amount:v.total.toFixed(0),count:v.count})).sort((a,b)=>D(b.amount).cmp(a.amount));
}
const positive=(n:string)=>D(n).gt(0)?n:'0';
/** One category envelope across the saved account scope; schedules are covered, never added twice. */
export function monthlyBudget(s:Store,b:MonthlyBudget){
 const bounds=monthBounds(b.month),p={...bounds,label:b.month,scope:b.accountIds},today=day(s.clock);
 const events=s.events.filter(e=>eligible(e)&&e.date>=bounds.start&&e.date<bounds.end&&e.date<=today&&b.accountIds.includes(e.account));
 const signed=(e:typeof events[number])=>D(e.amount).mul(e.reversal?-1:1);
 const expenseEvents=events.filter(e=>e.kind==='expense'||e.kind==='refund'&&e.origin);
 const categoryOf=(e:typeof events[number])=>budgetCategoryOf(s,e);
 const plans=s.plans.filter(x=>!x.archived&&b.accountIds.includes(x.account)).map(x=>({...x,rows:plannedRows(s,x).filter(r=>r.date>=bounds.start&&r.date<bounds.end)})).filter(x=>x.rows.length);
 const categories=[...new Set([...b.categories.map(x=>x.category),...expenseEvents.map(categoryOf),...plans.filter(x=>x.kind==='expense').map(x=>x.category)])];
 const rows=categories.map(category=>{const limit=b.categories.find(x=>x.category===category)?.amount??'0',related=expenseEvents.filter(e=>categoryOf(e)===category),spent=sum(related.map(e=>signed(e).mul(e.kind==='refund'?-1:1))),scheduled=sum(plans.filter(x=>x.kind==='expense'&&x.category===category).flatMap(x=>x.rows.map(r=>r.amount))),remaining=D(limit).minus(spent).toFixed(0);return {category,limit,spent,remaining,scheduled,ids:related.map(e=>e.id),unbudgeted:!b.categories.some(x=>x.category===category),underplanned:D(scheduled).gt(limit)};});
 const income=sum(events.filter(e=>e.kind==='income').map(signed)),spent=sum(rows.map(r=>r.spent));
 const investmentActual=sum(events.filter(e=>e.kind==='investment').map(signed));
 // Unlinked purchases still count against the month's investment envelope.
 const investmentScheduled=sum(plans.filter(x=>x.kind==='investment').flatMap(x=>x.rows.map(r=>r.amount)));const investmentPlanned=D(investmentScheduled).gte(investmentActual)?investmentScheduled:investmentActual;
 const investmentRemaining=positive(D(investmentPlanned).minus(investmentActual).toFixed(0));
 const goalRows=s.goals.filter(g=>g.status!=='archived'&&(g.contributionSchedule&&b.accountIds.includes(g.contributionSchedule.account)||g.allocations.some(a=>b.accountIds.includes(a.account)))).map(g=>{const c=g.contributionSchedule,planned=c?sum(occurrences({id:g.id,name:g.name,kind:'expense',amount:c.amount,account:c.account,date:c.start,end:g.due,recurrence:'monthly',day:c.day,category:'Mục tiêu',archived:false,version:0,baselineCash:null,baselineAssets:null,history:[]}).filter(r=>r.date>=bounds.start&&r.date<bounds.end&&!c.skipMonths?.includes(r.date.slice(0,7))).map(r=>r.amount)):'0',allocated=sum(g.allocations.filter(a=>a.date&&a.date>=bounds.start&&a.date<bounds.end&&a.date<=today&&b.accountIds.includes(a.account)).map(a=>a.amount));return {id:g.id,name:g.name,planned,allocated,remaining:positive(D(planned).minus(allocated).toFixed(0))};});
 const goalPlanned=sum(goalRows.map(g=>D(g.planned).gte(g.allocated)?g.planned:g.allocated)),goalRemaining=sum(goalRows.map(g=>g.remaining));
 const expensePlanned=sum(rows.map(r=>[r.limit,r.scheduled,r.spent].reduce((a,b)=>D(a).gte(b)?a:b)));
 const unassigned=D(b.income).minus(expensePlanned).minus(investmentPlanned).minus(goalPlanned).minus(b.reserve).toFixed(0);
 const expenseRemaining=sum(rows.map(r=>positive(D(D(r.limit).gt(r.scheduled)?r.limit:r.scheduled).minus(r.spent).toFixed(0))));
 const snap=snapshot(s,p),reserved=sum(s.goals.filter(g=>g.status!=='archived').flatMap(g=>g.allocations.filter(a=>b.accountIds.includes(a.account)).map(a=>a.amount)));
 const cashAfter=snap.cash===null?null:D(snap.cash).minus(reserved).minus(expenseRemaining).minus(investmentRemaining).minus(goalRemaining).minus(b.reserve).toFixed(0);
 const lastDay=new Date(Date.parse(bounds.end+'T00:00:00Z')-86400000).toISOString().slice(0,10),daysLeft=today<bounds.start?Number(lastDay.slice(-2)):today>=bounds.end?0:Math.max(1,Number(lastDay.slice(-2))-Number(today.slice(-2))+1);
 const remaining=positive(D(sum(b.categories.map(x=>x.amount))).minus(spent).toFixed(0));
 return {rows,tags:tagExpenseBreakdown(expenseEvents),income,spent,remaining,unassigned,investmentActual,investmentScheduled,investmentPlanned,investmentRemaining,goalRows,goalPlanned,goalRemaining,expensePlanned,expenseRemaining,reserved,cash:snap.cash,cashAfter,daysLeft,daily:daysLeft?D(remaining).div(daysLeft).floor().toFixed(0):null,unclassified:sum(rows.filter(r=>r.category==='Chưa phân loại').map(r=>r.spent)),future:b.month>today.slice(0,7)};
}
export function goalMonthlyNeed(s:Store,g:Store['goals'][number]){
 const funded=goalSummary(s,{...monthBounds(day(s.clock).slice(0,7)),label:'',scope:s.accounts.map(a=>a.id)}).find(x=>x.id===g.id)?.funded??'0';
 const now=day(s.clock),months=Math.max(0,(Number(g.due.slice(0,4))-Number(now.slice(0,4)))*12+Number(g.due.slice(5,7))-Number(now.slice(5,7))+1),gap=positive(D(g.target).minus(funded).toFixed(0));
 return {funded,gap,months,required:months?D(gap).div(months).ceil().toFixed(0):null};
}
