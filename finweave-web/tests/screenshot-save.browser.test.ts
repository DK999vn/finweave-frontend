import {test,expect} from './authenticated-fixture';

test('seven OCR rows show an inline date error, then save the four selected valid rows with visible success',async({page})=>{
 await page.evaluate(()=>{
  const originalFetch=window.fetch.bind(window);
  window.fetch=async(input,init)=>{
   if(input==='/__local/ocr'){
    const body=JSON.parse(init!.body as string);
    return new Response(JSON.stringify({id:'scan-date-test',accountId:body.accountId,engine:'test',language:'vi',imageDigest:'test',rawText:'test',expiresAt:'2027-01-01T00:00:00Z',rows:Array.from({length:7},(_,index)=>({index,amount:'10000',kind:'income',date:index<4?'2026-10-20':'2026-09-30',time:'12:00',description:'OCR kiểm thử '+index,reference:'OCR-DATE-'+index,bankAccount:'',bank:'',warnings:[]}))}),{headers:{'Content-Type':'application/json'}});
   }
   return originalFetch(input,init);
  };
 });
 await page.getByRole('navigation',{name:'Điều hướng chính',exact:true}).getByRole('link',{name:/^Data/}).click();await page.getByRole('link',{name:'Nguồn dữ liệu',exact:true}).click();
 // Trang Giao dịch cũng có nút TPBank: chờ trang Nguồn dữ liệu hiện ra, nếu không sẽ bấm trúng trang sắp đóng.
 await expect(page.getByRole('heading',{name:'Trạng thái nguồn'})).toBeVisible();
 await page.locator('.ocr-quick-presets').getByRole('button',{name:'TPBank',exact:true}).click();
 await expect(page.getByRole('heading',{name:'7 giao dịch tìm thấy'})).toBeVisible();
 await page.getByRole('button',{name:'Xác nhận và lưu 7 giao dịch',exact:true}).click();
 const feedback=page.getByRole('alert').filter({hasText:'trước ngày bắt đầu ghi nhận'});
 await expect(feedback).toBeVisible();await expect(feedback).toBeInViewport();
 for(const index of [5,6,7])await page.getByRole('checkbox',{name:'Chọn giao dịch '+index,exact:true}).uncheck();
 await page.getByRole('button',{name:'Xác nhận và lưu 4 giao dịch',exact:true}).click();
 await expect(page.locator('.screenshot-success')).toContainText('Đã lưu 4 giao dịch');
 await expect(page.locator('.screenshot-success')).toBeInViewport();
 const history=page.getByRole('link',{name:'Xem giao dịch đã ghi'});
 await expect(history).toBeVisible();
 await expect(history).toHaveAttribute('href',/start=2026-10-01&end=2026-11-01&scope=bank&account=bank#transaction-history$/);
 await history.click();
 await expect(page.locator('.transaction-list')).toContainText('OCR kiểm thử 0');
});
