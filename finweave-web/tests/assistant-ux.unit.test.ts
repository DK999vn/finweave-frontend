import {it,expect} from 'vitest';
import {fixture} from '../src/domain/fixtures';
import {assistantScope,contextLabels} from '../src/services/assistant-context';
import {assistantActionSpec} from '../src/services/assistant-actions';
import {applyCommand} from '../src/domain/commands';
it('context names the selected event and scopes an explicit account without expanding a restricted view',()=>{
 const s=fixture(),period={start:'2026-10-01',end:'2026-11-01',label:'Tháng 10',scope:['cash','bank']};
 expect(assistantScope('/transactions?account=cash',period)).toEqual(['cash']);
 expect(()=>assistantScope('/transactions?account=wallet',period)).toThrow('ngoài phạm vi');
 expect(contextLabels({route:'/transactions?selected=event:DEMO-04',period},s).selected).toBe('Bữa trưa · Tiền mặt');
});
it('a category proposal opens an editable form and leaves ledger values unchanged',()=>{
 const s=fixture(),before=JSON.stringify(s);const spec=assistantActionSpec(s,{kind:'categorize',objectId:'DEMO-04',label:'Phân loại',fields:{category:'Hóa đơn'}});
 expect(spec.kind).toBe('category');expect(spec.data?.id).toBe('DEMO-04');expect(spec.fields.find(f=>f.key==='category')?.initial).toBe('Hóa đơn');expect(JSON.stringify(s)).toBe(before);
});
it('editing an existing budget retains its identity and requires preview instead of creating a second plan',()=>{
 const s=applyCommand(fixture(),{kind:'plan',data:{name:'Ăn uống',kind:'expense',amount:'2000000',account:'cash',date:'2026-11-01',end:'2026-11-30',recurrence:'monthly',day:'1',category:'Ăn uống',reason:'Kiểm thử kế hoạch'},key:'create',version:1});const id=s.plans[0].id;
 const spec=assistantActionSpec(s,{kind:'edit_plan',objectId:id,label:'Sửa',fields:{amount:'1500000'}});expect(spec.data?.id).toBe(id);expect(spec.fields.find(f=>f.key==='amount')?.initial).toBe('1500000');expect(s.plans[0].amount).toBe('2000000');
});
