import {describe,it,expect} from 'vitest';
import {fixture} from '../src/domain/fixtures';
import {applyCommand} from '../src/domain/commands';
import {planningBudget} from '../src/domain/planning';
import type {Store} from '../src/domain/model';

function run(s:Store,kind:string,data:Record<string,string>){
 return applyCommand(s,{kind,data,key:crypto.randomUUID(),version:s.version});
}
function setup(){
 let s=fixture('F-EMPTY');
 s=run(s,'account',{name:'Tiền',kind:'cash',opening:'5000000',date:'2026-10-01'});
 return s;
}
describe('money available before the next income',()=>{
 it('starts at zero for an empty workspace',()=>expect(planningBudget(fixture('F-EMPTY')).available).toBe('0'));
 it('reserves unpaid obligations without spending future salary',()=>{
  let s=setup();const account=s.accounts[0].id;
  s=run(s,'plan',{name:'Lương',kind:'income',amount:'10000000',account,date:'2026-11-05',end:'2026-11-05',recurrence:'once',day:'5',category:'Lương',reason:'Lịch thu'});
  s=run(s,'plan',{name:'Tiền nhà',kind:'expense',amount:'2000000',account,date:'2026-11-01',end:'2026-11-01',recurrence:'once',day:'1',category:'Nhà ở',reason:'Lịch chi'});
  expect(planningBudget(s,undefined,'500000')).toMatchObject({horizon:'2026-11-05',available:'2500000',committed:'2000000'});
  s={...s,clock:'2026-11-01T12:00:00+07:00'};
  s=run(s,'event',{kind:'expense',amount:'2000000',account,date:'2026-11-01',category:'Nhà ở',description:'Trả tiền nhà',posting:'posted'});
  s=run(s,'planLink',{event:s.events.at(-1)!.id,plan:s.plans.find(p=>p.kind==='expense')!.id,reason:'Đã trả'});
  expect(planningBudget(s,undefined,'500000')).toMatchObject({available:'2500000',committed:'0'});
 });
 it('shares money across goals and reports a shortfall instead of silently overspending',()=>{
  let s=setup();const account=s.accounts[0].id;
  for(const name of ['Laptop','Du lịch']){
   s=run(s,'goal',{name,target:'12000000',due:'2027-04-30',reason:'Tích lũy'});
   s=run(s,'allocate',{id:s.goals.at(-1)!.id,account,amount:'2000000',reason:'Dành tiền'});
  }
  expect(planningBudget(s,undefined,'1500000')).toMatchObject({available:'0',allocated:'4000000',shortage:'500000'});
 });
});
