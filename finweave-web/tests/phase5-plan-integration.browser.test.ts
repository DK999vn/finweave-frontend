import { test, expect } from './authenticated-fixture';

test('GATE 5: Auto-Match #5, Live-Sync PlanAimSheet #6, and #Tag Breakdown Home/Budget -> Transactions #9', async ({ page }) => {
  test.setTimeout(120000);
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  // 1. #5 on /plan/items: create an upcoming plan starting after current clock (2026-11-01)
  await page.getByRole('navigation', { name: 'Điều hướng chính', exact: true }).getByRole('link', { name: /^(Plan|Kế hoạch)/ }).click();
  await page.getByRole('link', { name: 'Lịch thu & thanh toán', exact: true }).click();
  await expect(page).toHaveURL(/\/plan\/items/);

  await page.getByRole('button', { name: 'Thêm kế hoạch', exact: true }).first().click();
  await page.locator('#field-name').fill('Đi chợ FujiMart kế hoạch');
  await page.locator('#field-kind').selectOption('expense');
  await page.locator('#field-amount').fill('250000');
  await page.locator('#field-account').selectOption('bank');
  await page.locator('#field-recurrence').selectOption('once');
  await page.locator('#field-date').fill('2026-11-01');
  await page.getByRole('button', { name: 'Xem dự tính', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu kế hoạch', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // 2. Advance business clock to 2026-11-30 so we can record posted expense inside November plan window
  await page.getByRole('button', { name: 'Thiết lập và demo', exact: true }).click();
  await page.getByRole('button', { name: 'Clock → 30/11/2026', exact: true }).click();
  await page.getByRole('button', { name: 'Xem tác động', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // 3. Record tagged posted expense (#Siêu thị) on bank at 2026-11-01 via UC-06 on /home
  await page.getByRole('navigation', { name: 'Điều hướng chính', exact: true }).getByRole('link', { name: /^(Home|Tổng quan)/ }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.getByRole('button', { name: 'Ghi giao dịch', exact: true }).click();
  await page.locator('#field-kind').selectOption('expense');
  await page.locator('#field-account').selectOption('bank');
  await page.locator('#field-amount').fill('250000');
  await page.locator('#field-date').fill('2026-11-01');
  await page.locator('#field-description').fill('[#Siêu thị] Đi chợ FujiMart cuối tuần');
  await page.locator('#field-category').selectOption('Mua sắm');
  await page.getByRole('button', { name: 'Xem tác động', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // 4. #9 on Home: #Siêu thị breakdown appears and drills down to /transactions?tag=...
  const homeTagChip = page.getByRole('button', { name: /#Siêu thị/ }).first();
  await expect(homeTagChip).toBeVisible();
  await homeTagChip.click();
  await expect(page).toHaveURL(/\/transactions/);
  await expect(page).toHaveURL(/tag=Si/);
  await expect(page.locator('#transaction-history')).toContainText('Đi chợ FujiMart cuối tuần');

  // 5. #5 Auto-Match on /plan/items -> 1-click "Liên kết ngay" opens planLink preview modal and links
  await page.getByRole('navigation', { name: 'Điều hướng chính', exact: true }).getByRole('link', { name: /^(Plan|Kế hoạch)/ }).click();
  await page.getByRole('link', { name: 'Lịch thu & thanh toán', exact: true }).click();
  const planCard = page.locator('article.card', { hasText: 'Đi chợ FujiMart kế hoạch' });
  await expect(planCard).toBeVisible();
  await expect(planCard).toContainText('giao dịch phù hợp');
  await planCard.getByRole('button', { name: 'Liên kết ngay', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Liên kết giao dịch với kế hoạch');
  await page.getByRole('button', { name: 'Xem dự tính', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(planCard).toContainText('250.000');

  // 6. #6 on /plan/sheet: Live-Sync Actual badge + toggle + Apply Sheet 1 to Monthly Budget
  await page.getByRole('link', { name: 'Bảng tính Plan & Aim', exact: true }).click();
  await expect(page).toHaveURL(/\/plan\/sheet/);
  await expect(page.getByText(/Actual đồng bộ trực tiếp sổ cái v\d+/)).toBeVisible();

  await page.getByRole('button', { name: 'Đóng băng Actual', exact: true }).click();
  await expect(page.getByText('Đã đóng băng snapshot Actual', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Bật Live-Sync Actual', exact: true }).click();
  await expect(page.getByText(/Actual đồng bộ trực tiếp sổ cái v\d+/).first()).toBeVisible();

  await page.getByRole('button', { name: 'Áp dụng sang Ngân sách tháng', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Áp dụng Sheet 1 sang Ngân sách tháng');
  await page.getByRole('button', { name: 'Xác nhận áp dụng ngân sách', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // 7. #9 on /plan (Ngân sách tháng): monthly budget saved & #Siêu thị tag breakdown drills down cleanly
  await page.getByRole('link', { name: 'Ngân sách tháng', exact: true }).click();
  await expect(page.locator('.monthly-budget-page')).toContainText('Tiền dành cho từng khoản');
  const budgetTagBtn = page.locator('.monthly-budget-page').getByRole('button', { name: /#Siêu thị/ }).first();
  await expect(budgetTagBtn).toBeVisible();
  await budgetTagBtn.click();
  await expect(page).toHaveURL(/\/transactions/);
  await expect(page.locator('#transaction-history')).toContainText('Đi chợ FujiMart cuối tuần');

  expect(pageErrors).toEqual([]);
});
