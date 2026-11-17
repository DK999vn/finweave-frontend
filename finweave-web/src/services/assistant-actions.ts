import type {Store} from '../domain/model';
import type {DTO} from '../contracts/schemas';
import {action} from '../app/actions';
type ProposedAction=NonNullable<DTO<'AIResult'>['answer']>['actions'][number];
export function assistantActionSpec(store:Store,proposal:ProposedAction){let kind='';
 if(proposal.kind==='categorize'){const event=store.events.find(e=>e.id===proposal.objectId);if(!event)throw Error('Giao dịch đã thay đổi. Hãy mở lại giao dịch hiện tại để phân loại.');if(event.reversal||event.posting==='reversed'||['transfer','investment'].includes(event.kind))throw Error('Giao dịch này cần được kiểm tra trong màn hình giao dịch.');kind='category';}
 else if(proposal.kind==='edit_plan'){if(!store.plans.some(p=>p.id===proposal.objectId&&!p.archived))throw Error('Kế hoạch không còn hoạt động. Hãy chọn kế hoạch hiện tại.');kind='plan';}
 else if(proposal.kind==='create_plan')kind='plan';else if(proposal.kind==='create_goal')kind='goal';else throw Error('Thao tác này cần mở danh sách giao dịch.');
 if(!store.accounts.some(a=>!a.archived))throw Error('Hãy thêm tài khoản trước khi chuẩn bị thay đổi.');
 const spec=action(store,kind,proposal.objectId??undefined,proposal.fields.kind||'expense');spec.description='Đề xuất chưa được áp dụng. Kiểm tra thông tin và xem tác động trước khi xác nhận.';
 spec.fields=spec.fields.map(field=>{const value=proposal.fields[field.key];if(value===undefined)return field;if(field.type==='select'&&!field.options?.some(o=>o.value===value)&&field.key!=='category')return field;return {...field,initial:value,...(field.key==='category'&&field.options&&!field.options.some(o=>o.value===value)?{options:[...field.options,{value,label:value}]}:{})};});
 spec.fields=spec.fields.map(f=>f.key==='reason'?{...f,initial:'Xác nhận đề xuất của trợ lý'}:f);return spec;
}
