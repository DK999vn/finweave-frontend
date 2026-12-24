// UAT giai đoạn 2 và 3 (24/12/2026), phần chỉ thấy được trên trình duyệt: gõ "pho" ra "pphphopho", form chuyển tiền, cảnh báo âm.
import { expect, test } from '../authenticated-fixture';
import { openFilters } from '../ui-workflow';

const shot = (name: string) => `test-results/uat-2-3/${name}.png`;

test('E09: gõ nhanh vào ô tìm kiếm không bị lặp chữ, lọc đúng', async ({ page }) => {
  await page.goto('/transactions');
  await openFilters(page);
  const box = page.locator('#tx-search');
  await box.focus();
  // Bộ gõ tiếng Việt đọc giá trị hiện có rồi ghi lại cả từ ngay trong cùng một nhịp, không chờ React vẽ lại.
  const seen = await box.evaluate((el: HTMLInputElement) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const after: string[] = [];
    for (const key of ['b', 'ữ', 'a']) {
      set.call(el, el.value + key);
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: key, inputType: 'insertText' }));
      after.push(el.value);
    }
    return after;
  });
  expect(seen).toEqual(['b', 'bữ', 'bữa']);
  await expect(box).toHaveValue('bữa');
  await expect(page).toHaveURL(/search=/);
  await expect(box).toHaveValue('bữa');
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).first().click();
  await expect(box).toHaveValue('');
  // Gõ xong rời ô ngay, không chờ 300 ms: bộ lọc phải áp dụng trước khi mở Trợ lý hay làm việc khác.
  await box.fill('DEMO-04');
  await box.blur();
  expect(page.url()).toContain('search=DEMO-04');
  await box.fill('khac');
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).first().click();
  await expect(box).toHaveValue('');
  await expect(page).not.toHaveURL(/search=/);
});

for (const width of [360, 390, 1440]) {
  test(`form chuyển tiền và cảnh báo âm ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/transactions');
    await page.getByRole('button', { name: 'Ghi giao dịch', exact: true }).first().click();
    await page.locator('#field-kind').selectOption('transfer');
    await expect(page.locator('#field-category')).toHaveCount(0);
    expect(await page.locator('#field-to').inputValue()).not.toBe(await page.locator('#field-account').inputValue());
    // Đổi tài khoản chuyển đi thành đúng tài khoản nhận: ô nhận phải tự nhảy sang tài khoản khác.
    const to = await page.locator('#field-to').inputValue();
    await page.locator('#field-account').selectOption(to);
    await expect(page.locator('#field-to')).not.toHaveValue(to);
    await expect(page.locator('label[for="field-oneLeg"]')).toContainText('Tiền đã vào tài khoản nhận chưa?');
    await page.screenshot({ path: shot(`chuyen-tien-${width}`) });

    await page.locator('#field-kind').selectOption('expense');
    await page.locator('#field-amount').fill('900000000');
    await page.locator('#field-description').fill('Chi quá số dư');
    await page.locator('#field-date').fill('2030-01-01');
    await page.getByRole('button', { name: 'Xem tác động' }).click();
    await expect(page.getByText('Ngày không được ở tương lai.')).toBeVisible();
    await page.locator('#field-date').fill('2026-10-05');
    await page.getByRole('button', { name: 'Xem tác động' }).click();
    await expect(page.locator('.notice.warning')).toContainText(/sẽ âm/);
    await page.screenshot({ path: shot(`canh-bao-am-${width}`) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test(`sửa giao dịch chỉ còn một dòng ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/transactions');
    const list = page.locator(width < 700 ? '.mobile-transactions' : '.desktop-transactions');
    await list.getByRole('button', { name: /Bữa trưa/ }).first().click();
    await page.getByRole('button', { name: 'Sửa có lịch sử' }).click();
    await page.locator('#field-amount').fill('55000');
    await page.locator('#field-description').fill('Phở Thìn');
    await page.locator('#field-reason').fill('Thích thì check');
    await page.getByRole('button', { name: 'Xem tác động' }).click();
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(list.getByText('Phở Thìn')).toHaveCount(1);
    await expect(list.getByText('Thích thì check')).toHaveCount(0);
    await expect(list.getByText('Đã sửa')).toHaveCount(1);
    await page.locator('#transaction-history').scrollIntoViewIfNeeded();
    await page.screenshot({ path: shot(`sau-khi-sua-${width}`) });
  });
}
