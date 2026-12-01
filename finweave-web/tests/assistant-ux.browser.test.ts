import {test,expect} from './authenticated-fixture';
import {confirmAction,logicalRead} from './ui-workflow';

test('assistant retains a selected transaction, renders a short answer and applies a category only after preview and confirmation',async({page})=>{
 test.setTimeout(90000);
 await page.getByRole('button',{name:'Thiết lập và demo',exact:true}).click();await page.getByRole('button',{name:'Reset demo',exact:true}).click();await page.locator('#field-scenario').selectOption('F-COMPLETE');await confirmAction(page);
 await page.evaluate(()=>{const original=window.fetch.bind(window);window.fetch=async(input,init)=>{const response=await original(input,init);if(!String(input).includes('/__mock/v1/logical/'))return response;
  const body=await response.clone().json();const enhance=(message:any)=>{if(!message?.result)return;message.result.mode='hosted_model';const metric={...message.result.metrics[0],label:'Số tiền giao dịch',value:{value:'150000',currency:'VND'},classification:'actual'};message.result.metrics=[metric];message.result.answer={narrative:'Mình thấy khoản ăn trưa này đã được ghi vào sổ. Bạn có thể xem đề xuất phân loại ở bên dưới.',model:'test-conversation-model',modelStatus:'available',topic:'transaction',conclusion:'Khoản ăn trưa đã được ghi nhận.',classification:'actual',details:['Ngày 05/10/2026.','Tài khoản: Tiền mặt.'],nextStep:'Kiểm tra đề xuất trước khi xác nhận.',clarification:null,choices:[],actions:[{kind:'categorize',label:'Xem đề xuất phân loại',objectId:'DEMO-04',fields:{category:'Mua sắm'}}],evidenceKind:'transactions'};};enhance(body.data);body.data?.items?.forEach(enhance);return new Response(JSON.stringify(body),{status:response.status,headers:response.headers});};});
 await page.getByRole('navigation',{name:'Điều hướng chính',exact:true}).getByRole('link',{name:/^Data/}).click();
 await page.getByRole('button',{name:/^Bữa trưa/}).first().click();await page.getByRole('button',{name:'Hỏi trợ lý',exact:true}).click();
 await expect(page.locator('.assistant-context')).toContainText('Bữa trưa');
 await page.getByRole('button',{name:'Mở hội thoại đầy đủ',exact:true}).click();await expect(page.locator('.assistant-context')).toContainText('Bữa trưa');
 await page.getByRole('button',{name:'Gửi câu hỏi',exact:true}).click();
 await expect(page.locator('.assistant-conclusion')).toHaveText('Mình thấy khoản ăn trưa này đã được ghi vào sổ. Bạn có thể xem đề xuất phân loại ở bên dưới.');
 await expect(page.locator('.assistant-message')).not.toContainText('DEMO-04');await expect(page.locator('.assistant-message')).not.toContainText('ToolResult');
 await expect(page.getByRole('link',{name:'ToolResult & bằng chứng'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Xem giao dịch liên quan',exact:true})).toBeVisible();
 await page.screenshot({path:'../.local/assistant-desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'../.local/assistant-mobile.png',fullPage:true});
 const before=await logicalRead(page,'getTransaction',{id:'DEMO-04'});
 await page.getByRole('button',{name:'Xem đề xuất phân loại',exact:true}).click();await expect(page.locator('#field-category')).toHaveValue('Mua sắm');
 expect((await logicalRead(page,'getTransaction',{id:'DEMO-04'})).category).toBe(before.category);
 await page.getByRole('button',{name:'Xem tác động',exact:true}).click();expect((await logicalRead(page,'getTransaction',{id:'DEMO-04'})).category).toBe(before.category);
 await page.getByRole('button',{name:'Xác nhận',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
 const after=await logicalRead(page,'getTransaction',{id:'DEMO-04'});expect(after.category).toBe('Mua sắm');expect(after.amount).toEqual(before.amount);
});

// Tạm bỏ qua: lối vào "Chuẩn bị kế hoạch hoặc mục tiêu" trên Trợ lý đã gỡ theo phản hồi ngày 01/12/2026.
test.skip('goal clarification asks one question per step and only creates a draft',async({page})=>{
 await page.getByRole('navigation',{name:'Điều hướng chính',exact:true}).getByRole('link',{name:/^Trợ lý/}).click();
 await page.getByText('Chuẩn bị kế hoạch hoặc mục tiêu',{exact:true}).click();await page.getByRole('button',{name:'Cùng trợ lý lập lịch góp',exact:true}).click();
 const run=page.locator('.op-run').last();await expect(run.getByText('Cần bạn xác nhận ràng buộc',{exact:true})).toBeVisible();
 for(let i=0;i<12&&await run.getByRole('button',{name:'Tiếp tục',exact:true}).count();i++){
  await expect(run.locator('.field')).toHaveCount(1);const field=run.locator('.field input,.field select').first(),id=await field.getAttribute('id');
  if(id?.endsWith('-name'))await field.fill('Quỹ dự phòng');else if(id?.endsWith('-target'))await field.fill('12000000');else if(id?.endsWith('-due'))await field.fill('2027-10-31');else if(id?.endsWith('-contribution'))await field.fill('1000000');else if(id?.endsWith('-account'))await field.selectOption('bank');else if(id?.endsWith('-income'))await field.fill('12000000');else if(id?.endsWith('-expense'))await field.fill('6000000');else if(id?.endsWith('-reserve'))await field.fill('18000000');
  await run.getByRole('button',{name:'Tiếp tục',exact:true}).click();
 }
 await expect(run.getByRole('heading',{name:'Kiểm tra thông tin trước khi tạo bản nháp'})).toBeVisible();
 const before=await logicalRead(page,'getPresentationSnapshot',{});await run.getByRole('button',{name:'Xác nhận ràng buộc & tạo bản nháp',exact:true}).click();
 await expect(run.getByText('Bản nháp đã sẵn sàng',{exact:true})).toBeVisible();const after=await logicalRead(page,'getPresentationSnapshot',{});expect(after.data.goals).toEqual(before.data.goals);expect(after.data.events).toEqual(before.data.events);
});
