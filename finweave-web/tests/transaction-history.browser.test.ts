import {test,expect} from './authenticated-fixture';
import {confirmAction} from './ui-workflow';

test('account history and the empty-state action reveal transactions outside the selected month',async({page})=>{
 await page.getByRole('button',{name:'Thiết lập và demo',exact:true}).click();
 await page.getByRole('button',{name:'Reset demo',exact:true}).click();
 await page.locator('#field-scenario').selectOption('F-COMPLETE');
 await confirmAction(page);
 await page.getByLabel('Kỳ báo cáo').selectOption('prev');
 await page.getByRole('link',{name:'Tài khoản & Tài sản',exact:true}).click();
 await page.locator('.account-tile').filter({hasText:'Ví điện tử'}).click();
 await expect(page.getByRole('dialog')).toContainText('Tiền vào đã ghi');
 await page.getByRole('button',{name:'Lịch sử giao dịch',exact:true}).click();
 await expect(page).toHaveURL(/start=2026-10-01&end=2026-11-01&scope=wallet&account=wallet#transaction-history$/);
 await expect(page.locator('.transaction-list tbody tr')).toHaveCount(2);
 await page.getByLabel('Kỳ báo cáo').selectOption('prev');
 await expect(page.getByRole('heading',{name:'Không có giao dịch phù hợp'})).toBeVisible();
 await page.getByRole('button',{name:'Xem toàn bộ lịch sử',exact:true}).click();
 await expect(page.locator('.transaction-list tbody tr')).toHaveCount(2);
 await expect(page.locator('#transaction-history')).toBeInViewport();
});
