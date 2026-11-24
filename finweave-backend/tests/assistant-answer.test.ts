import {test} from 'node:test';
import assert from 'node:assert/strict';
import {overview} from '../src/engine/business.ts';
import {buildShortAnswer,questionAmount} from '../src/runtime/assistant-answer.ts';
const now=Date.parse('2026-11-17T12:00:00+07:00');
function fixture(){
 const row=(id:string,accountId:string,date:string,amount:string,category:string,description:string)=>({id,family:id,version:0,payload:{kind:'expense',accountId,date,amount:{value:amount,currency:'VND'},category,description,posting:'posted',reconciliation:'clear'}});
 const f:any={accounts:[{id:'cash',version:0,payload:{name:'Tiền mặt',kind:'cash',opening:{value:'1000000',currency:'VND'},openingDate:'2026-10-01',archived:false}},{id:'bank',version:0,payload:{name:'Ngân hàng',kind:'bank',opening:{value:'0',currency:'VND'},openingDate:'2026-10-01',archived:false}}],lines:[{ledger_id:'asset:cash',signed_amount:'1000000',business_date:'2026-10-01'},{ledger_id:'asset:cash',signed_amount:'-220000',business_date:'2026-11-01'}],events:[row('OLD_PRIVATE','cash','2026-10-20','100000','Khác','Chi tháng trước'),row('MEAL_PRIVATE','cash','2026-11-12','50000','Chưa phân loại','Ăn sáng'),row('COFFEE_PRIVATE','cash','2026-11-15','70000','Ăn uống','Cà phê'),row('BANK_PRIVATE','bank','2026-11-15','9000000','Mua sắm','Khoản ngoài phạm vi')],holdings:[],movements:[],quotes:[],quoteBasis:[],sources:[],plans:[],goals:[],links:[],allocations:[],history:[],coverage:[]};
 const ctx:any={route:'/home',navigation:'home',query:{period:{start:'2026-11-01',endExclusive:'2026-12-01',timezone:'Asia/Ho_Chi_Minh'},accountIds:['cash'],snapshotVersion:1},transactionFilter:null,selected:null};
 return {f,ctx,snap:overview(f,'w',1,ctx.query,now)};
}
test('spending answers and evidence honor account, date, category and search filters',()=>{
 const {f,ctx,snap}=fixture();ctx.route='/transactions?category='+encodeURIComponent('Ăn uống');ctx.navigation='transactions';ctx.transactionFilter={category:'Ăn uống',search:'Cà phê'};
 const r=buildShortAnswer('Nhóm chi nào lớn nhất?',f,snap,ctx,now);
 assert.equal(r.metrics[0].value.value,'70000');assert.deepEqual(r.relatedTransactions.map((e:any)=>e.id),['COFFEE_PRIVATE']);assert.match(r.answer.conclusion,/Ăn uống/);assert(!r.answer.conclusion.includes('PRIVATE'));
});
test('a selected event proposes a category without writing any facts',()=>{
 const {f,ctx,snap}=fixture(),before=JSON.stringify(f);ctx.selected={type:'event',id:'MEAL_PRIVATE'};
 const r=buildShortAnswer('Giải thích giao dịch đang chọn',f,snap,ctx,now);
 assert.equal(r.metrics[0].value.value,'50000');assert.equal(r.answer.actions[0].kind,'categorize');assert.equal(r.answer.actions[0].fields.category,'Ăn uống');assert.equal(JSON.stringify(f),before);
});
test('an explicit period-wide question does not accidentally sum only the selected transaction',()=>{
 const {f,ctx,snap}=fixture();ctx.selected={type:'event',id:'MEAL_PRIVATE'};
 const r=buildShortAnswer('Nhóm chi nào lớn nhất tháng này?',f,snap,ctx,now);
 assert.equal(r.metrics[0].value.value,'120000');assert.equal(r.relatedTotal,2);assert.match(r.answer.conclusion,/Ăn uống/);
});
test('balance evidence includes prior-month movements and never equates balance with spending capacity',()=>{
 const {f,ctx,snap}=fixture();ctx.selected={type:'account',id:'cash'};ctx.transactionFilter={category:'Ăn uống',search:'Cà phê'};
 const r=buildShortAnswer('Giải thích số dư',f,snap,ctx,now);
 assert.equal(r.metrics[0].value.value,'780000');assert.equal(r.relatedTotal,3);assert(r.relatedTransactions.some((e:any)=>e.id==='OLD_PRIVATE'));assert(!r.relatedTransactions.some((e:any)=>e.id==='BANK_PRIVATE'));assert(r.answer.details.some(s=>s.includes('dự phòng')));
 const decision=buildShortAnswer('Có nên mua laptop 15 triệu?',f,snap,ctx,now);assert.equal(decision.answer.classification,'unknown');assert.equal(decision.answer.choices.length,2);
});
test('missing budget amount asks one question and prepares the existing plan',()=>{
 const {f,ctx,snap}=fixture();f.budgets=[{id:'p',version:0,payload:{month:'2026-11',accountIds:['cash'],income:'3000000',reserve:'0',categories:[{category:'Ăn uống',amount:'2000000'}]}}];
 const r=buildShortAnswer('Điều chỉnh ngân sách ăn uống',f,snap,ctx,now);assert.equal(r.answer.clarification,'Bạn muốn đặt ngân sách Ăn uống là bao nhiêu cho cả tháng?');assert.equal(r.answer.actions[0].objectId,'p');
 const adjusted=buildShortAnswer('Điều chỉnh ngân sách 1,5 triệu',f,snap,ctx,now);assert.equal(adjusted.answer.actions[0].fields.amount,'1500000');assert.equal(f.budgets[0].payload.categories[0].amount,'2000000');
});
test('plan from this transaction inherits facts while staying a proposal',()=>{
 const {f,ctx,snap}=fixture();ctx.selected={type:'event',id:'MEAL_PRIVATE'};
 const r=buildShortAnswer('Lập kế hoạch khoản này mỗi tháng',f,snap,ctx,now);assert.equal(r.answer.classification,'planned');assert.equal(r.answer.actions[0].fields.amount,'50000');assert.equal(r.answer.actions[0].fields.account,'cash');assert.equal(r.answer.actions[0].fields.recurrence,'monthly');assert.equal(f.plans.length,0);
});
test('money parsing accepts explicit amounts and refuses ambiguity',()=>{
 assert.equal(questionAmount('2.000.000 đồng mỗi tháng'),'2000000');assert.equal(questionAmount('1,5 triệu'),'1500000');assert.equal(questionAmount('500k'),'500000');assert.equal(questionAmount('giảm 5 triệu xuống 3 triệu'),null);assert.equal(questionAmount('0,1 đồng'),null);
});
test('external stock and gold evaluation questions do not get hijacked by portfolio valuation while personal portfolio still works',()=>{
 const {f,ctx,snap}=fixture();
 const nvidia=buildShortAnswer('Hôm nay cổ phiếu Nvidia như thế nào?',f,snap,ctx,now);
 assert.equal(nvidia.answer.topic,'market_analysis');
 assert.equal(nvidia.tool,'insights');
 assert(!nvidia.answer.conclusion.includes('Tổng tài sản đã được định giá'));

 const gold=buildShortAnswer('Đầu tư vàng là tốt hay xấu?',f,snap,ctx,now);
 assert.equal(gold.answer.topic,'market_analysis');
 assert.equal(gold.tool,'insights');
 assert.match(gold.answer.conclusion,/trú ẩn|chênh lệch/i);
 assert(gold.answer.details.some(d=>/Rủi ro|Hạn chế/i.test(d)));
 assert(!gold.answer.conclusion.includes('Tổng tài sản đã được định giá'));

 const personal=buildShortAnswer('Tổng tài sản của tôi đang là bao nhiêu?',f,snap,ctx,now);
 assert.equal(personal.answer.topic,'portfolio');
 assert.equal(personal.tool,'portfolio');
});
