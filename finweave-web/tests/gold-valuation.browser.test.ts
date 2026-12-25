import {test,expect} from './authenticated-fixture';
test('gold valuation offers product, brand and region, then shows buy-price value and profit',async({page})=>{
 await page.getByRole('link',{name:'Tài khoản & Tài sản',exact:true}).click();
 await page.locator('.holding-tile').filter({hasText:'Vàng nhẫn'}).click();
 await page.getByRole('button',{name:'Chọn thương hiệu & định giá vàng',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Định giá vàng',exact:true})).toBeVisible();
 await page.locator('#gv-brand').selectOption('DOJI');
 await expect(page.getByText(/Lựa chọn này chưa có giá tự động/)).toBeVisible();
 await page.locator('#gv-brand').selectOption('PNJ');
 await expect(page.locator('#gv-zone')).toBeVisible();
 await page.evaluate(()=>{const original=window.fetch.bind(window);window.fetch=async(input,init)=>String(input).startsWith('/v2/market/gold?')?new Response(JSON.stringify({price:'13240000',at:'2026-10-31T02:46:33.000Z',source:'PNJ · Nhẫn trơn 999.9 · giá mua vào'}),{headers:{'Content-Type':'application/json'}}):original(input,init);});
 await page.getByRole('button',{name:'Lấy giá mua vào PNJ',exact:true}).click();
 await expect(page.locator('#gv-price')).toHaveValue('13.240.000');
 await expect(page.getByRole('dialog')).toContainText('66.200.000');
 await expect(page.getByRole('dialog')).toContainText('Lãi/lỗ so với giá vốn');
 await expect(page.getByRole('button',{name:'Lưu định giá vàng',exact:true})).toBeEnabled();
});
