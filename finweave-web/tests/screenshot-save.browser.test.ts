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

test('receipt with a mismatched item stays in review, then splits into one transaction per item on a 360 px phone',async({page})=>{
 await page.setViewportSize({width:360,height:780});
 await page.evaluate(()=>{
  const originalFetch=window.fetch.bind(window);
  const item=(lineNo:number,name:string,amount:string,category:string)=>({lineNo,sku:'',name,quantity:1,unitPrice:amount,amount,category});
  window.fetch=async(input,init)=>input==='/__local/ocr'?new Response(JSON.stringify({id:'scan-receipt',accountId:JSON.parse(init!.body as string).accountId,engine:'test',language:'vi',imageDigest:'test',rawText:'',expiresAt:'2027-01-01T00:00:00Z',notes:[],
   rows:[{index:0,amount:'50000',kind:'expense',date:'2026-10-21',time:'20:15',description:'Siêu thị FujiMart · 3 món',reference:'HD-360',bankAccount:'',bank:'',warnings:['Các món cộng lại 48.000 ₫, hóa đơn ghi 50.000 ₫.']}],
   items:[item(1,'Nước khoáng Lavie 5L','31000','Ăn uống'),item(2,'Nước rửa chén','10000','Mua sắm'),item(3,'Khẩu trang','7000','Sức khỏe')]}),{headers:{'Content-Type':'application/json'}}):originalFetch(input,init);
 });
 await page.evaluate(()=>{history.pushState({},'','/data');dispatchEvent(new PopStateEvent('popstate'));});
 await expect(page.getByRole('heading',{name:'Trạng thái nguồn'})).toBeVisible();
 await page.locator('.ocr-quick-presets').getByRole('button',{name:'Hóa đơn FujiMart',exact:true}).click();
 await expect(page.getByRole('heading',{name:'1 giao dịch tìm thấy'})).toBeVisible();
 const split=page.getByRole('checkbox',{name:/Tách thành 3 giao dịch/});
 await expect(split).toBeDisabled();await expect(page.locator('.receipt-items')).toContainText('ít hơn hóa đơn 2.000 ₫');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
 await page.getByLabel('Thành tiền món 2').fill('12000');
 await expect(split).toBeEnabled();await split.check();
 await page.getByRole('button',{name:'Xác nhận và lưu 3 giao dịch',exact:true}).click();
 await expect(page.locator('.screenshot-success')).toContainText('Đã lưu 3 giao dịch');
 await expect(page.locator('.screenshot-saved li')).toHaveText([/21\/10\/2026 · Nước khoáng Lavie 5L.*31\.000/,/Nước rửa chén.*12\.000/,/Khẩu trang.*7\.000/]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('an unreadable photo offers a retry and a way to record by hand',async({page})=>{
 await page.evaluate(()=>{const originalFetch=window.fetch.bind(window);window.fetch=async(input,init)=>input==='/__local/ocr'?new Response(JSON.stringify({code:'OCR_UNAVAILABLE',message:'x'}),{status:503,headers:{'Content-Type':'application/json'}}):originalFetch(input,init);});
 await page.getByRole('navigation',{name:'Điều hướng chính',exact:true}).getByRole('link',{name:/^Data/}).click();await page.getByRole('link',{name:'Nguồn dữ liệu',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Trạng thái nguồn'})).toBeVisible();
 await page.locator('.ocr-quick-presets').getByRole('button',{name:'TPBank',exact:true}).click();
 const alert=page.getByRole('alert').filter({hasText:'Chưa đọc được ảnh lúc này'});
 await expect(alert.getByRole('button',{name:'Thử lại ảnh này'})).toBeVisible();
 await alert.getByRole('button',{name:'Ghi bằng tay'}).click();
 await expect(page.getByRole('dialog')).toBeVisible();
});
