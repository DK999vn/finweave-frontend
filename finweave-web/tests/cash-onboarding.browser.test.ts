import {test,expect} from './authenticated-fixture';
import {confirmAction} from './ui-workflow';

test('cash count explains missing accounts, creates cash and records a real income',async({page})=>{
 await page.getByRole('button',{name:'Thiết lập và demo',exact:true}).click();
 await page.getByRole('button',{name:'Reset demo',exact:true}).click();
 await page.locator('#field-scenario').selectOption('F-EMPTY');
 await confirmAction(page);
 await page.getByRole('link',{name:'Tài khoản & Tài sản',exact:true}).click();
 await page.getByRole('button',{name:'Kiểm đếm tiền mặt',exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText('Chưa có tài khoản tiền mặt');
 await expect(page.getByRole('button',{name:'Xem tác động',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Tạo tài khoản tiền mặt',exact:true}).click();
 await expect(page.locator('#field-kind')).toHaveValue('cash');
 await expect(page.locator('#field-opening')).toHaveValue('0');
 await confirmAction(page);
 await page.getByRole('button',{name:'Tiền mặt nhanh',exact:true}).click();
 await page.getByRole('button',{name:'Tiền vào (Thu nhập)',exact:true}).click();
 await page.locator('#qc-amount').fill('500000');
 await page.locator('#qc-desc').fill('Nhặt được 500K');
 await page.getByRole('button',{name:'Lưu thu tiền mặt',exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByRole('button',{name:'Kiểm đếm tiền mặt',exact:true}).click();
 await page.locator('#field-observed').fill('500000');
 await page.locator('#field-reason').fill('Đối chiếu tiền trong ví');
 await page.getByRole('button',{name:'Xem tác động',exact:true}).click();
 await expect(page.getByRole('button',{name:'Xác nhận',exact:true})).toBeVisible();
});
