import {test,expect} from './authenticated-fixture';
import {confirmAction,confirmPreview} from './ui-workflow';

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
 await page.getByRole('button',{name:'Ghi chép nhanh',exact:true}).click();
 await page.getByRole('button',{name:'Tiền vào (Thu nhập)',exact:true}).click();
 await page.locator('#qc-amount').fill('500000');
 await page.locator('#qc-desc').fill('Nhặt được 500K');
 await page.getByRole('button',{name:'Lưu khoản thu',exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByRole('button',{name:'Kiểm đếm tiền mặt',exact:true}).click();
 await page.locator('#field-observed').fill('500000');
 await page.locator('#field-reason').fill('Đối chiếu tiền trong ví');
 await page.getByRole('button',{name:'Xem tác động',exact:true}).click();
 await expect(page.getByRole('button',{name:'Xác nhận',exact:true})).toBeVisible();
});

test('ghi chép nhanh dùng được cho tài khoản ngân hàng, không gài sẵn chữ "tiền mặt"',async({page})=>{
 await page.getByTestId('quick-add-desktop').click();
 await page.getByRole('menuitem',{name:'Ghi chép nhanh',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Ghi chép nhanh'});
 await expect(dialog.locator('#qc-desc')).toHaveValue('');
 await expect(dialog.locator('#qc-tag')).toHaveValue('');
 await dialog.locator('#qc-account').selectOption('bank');
 await dialog.locator('#qc-amount').fill('45000');
 await dialog.getByRole('button',{name:'Lưu khoản chi',exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await expect(page.locator('.toast')).toContainText('Đã ghi khoản chi 45.000 ₫ từ ');
 await expect(page.locator('.toast')).not.toContainText('iền mặt');
});

test('đếm lệch: mở ngay việc cần xử lý, ghi khoản chi quên rồi hàng chờ bớt một việc',async({page})=>{
 const badge=page.getByTestId('review-badge'),before=Number((await badge.textContent())!.match(/\d+/)![0]);
 await page.getByTestId('quick-add-desktop').click();
 await page.getByRole('menuitem',{name:'Ghi chép nhanh',exact:true}).click();
 await page.getByRole('tab',{name:'Đếm tiền mặt',exact:true}).click();
 await page.locator('#qc-observed').fill('2800000');
 await expect(page.getByRole('dialog')).toContainText('Thiếu 50.000 ₫');
 await page.getByRole('button',{name:'Lưu số đếm được',exact:true}).click();
 const task=page.getByRole('dialog',{name:'Ví Tiền mặt thiếu 50.000 ₫ so với sổ'});
 await expect(task.getByRole('button',{name:/^(Ghi khoản chi quên|Chỉnh số dư cho khớp|Để sau)$/})).toHaveCount(3);
 await expect(badge).toContainText(`${before+1} việc cần bạn xem`);
 await task.getByRole('button',{name:'Ghi khoản chi quên',exact:true}).click();
 await page.locator('#field-reason').fill('Gửi xe quên ghi');
 await page.locator('#field-category').selectOption('Đi lại');
 await confirmAction(page);
 await expect(badge).toContainText(`${before} việc cần bạn xem`);
});

test('điện thoại: "N việc cần bạn xem" ở đầu trang tới thẳng danh sách, còn mục Data luôn mở Giao dịch',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 const link=page.getByTestId('review-badge-mobile');
 await expect(link).toHaveText(/^\d+ việc cần bạn xem$/);
 await expect(page.getByTestId('review-badge')).toBeHidden();
 await link.click();
 await expect(page).toHaveURL(/\/data\/review/);
 await expect(page.locator('.review-card').first()).toBeVisible();
 await page.getByRole('navigation',{name:'Điều hướng chính mobile'}).getByRole('link',{name:/Data/}).click();
 await expect(page).toHaveURL(/\/transactions/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});

test('nút trên thẻ đối soát vào thẳng bước xem trước, "Để sau" giữ nguyên mục',async({page})=>{
 await page.getByTestId('review-badge').click();
 const card=page.locator('.review-card').first(),title=await card.getByRole('heading').textContent();
 await card.getByRole('button',{name:'Để sau',exact:true}).click();
 const same=page.getByRole('region',{name:'Để sau (1)'}).locator('.review-card').filter({hasText:title!});
 await expect(same.getByText('Để sau',{exact:true}).first()).toBeVisible();
 await same.getByRole('button',{name:'Chọn danh mục',exact:true}).click();
 await page.locator('#field-category').selectOption('Mua sắm');
 await page.getByRole('button',{name:'Xem tác động',exact:true}).click();
 await confirmPreview(page);
 await expect(page.locator('.review-card').filter({hasText:title!})).toHaveCount(0);
});
