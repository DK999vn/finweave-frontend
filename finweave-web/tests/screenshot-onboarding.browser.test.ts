import {test,expect} from './authenticated-fixture';
import {confirmAction} from './ui-workflow';

test('OCR explains an empty workspace and creates a zero-balance account in place',async({page})=>{
 await page.getByRole('button',{name:'Thiết lập và demo',exact:true}).click();
 await page.getByRole('button',{name:'Reset demo',exact:true}).click();
 await page.locator('#field-scenario').selectOption('F-EMPTY');
 await confirmAction(page);
 await page.getByRole('navigation',{name:'Điều hướng chính',exact:true}).getByRole('link',{name:/^Data/}).click();await page.getByRole('link',{name:'Nguồn dữ liệu',exact:true}).click();
 await expect(page.getByText('Thêm tài khoản tiền để bắt đầu quét ảnh',{exact:true})).toBeVisible();
 await expect(page.locator('#screenshot-account')).toBeDisabled();
 await expect(page.getByRole('button',{name:'Chọn ảnh giao dịch',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'Thêm tài khoản tiền',exact:true}).click();
 await page.locator('#field-name').fill('TPBank OCR');
 await expect(page.locator('#field-opening')).toHaveValue('0');
 await confirmAction(page);
 await expect(page).toHaveURL(/\/data$/);
 await expect(page.locator('#screenshot-account')).toBeEnabled();
 await expect(page.locator('#screenshot-account option:checked')).toContainText('TPBank OCR');
 await expect(page.getByRole('button',{name:'Chọn ảnh giao dịch',exact:true})).toBeEnabled();
 await expect(page.getByText('Thêm tài khoản tiền để bắt đầu quét ảnh',{exact:true})).toHaveCount(0);
});
