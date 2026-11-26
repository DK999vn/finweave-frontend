import { expect, test } from './authenticated-fixture';

test('GATE M5: 4-Pillar Privacy & Governance Center (/privacy-center), AI Cleanup + Undo, Revoke, Export, Forget, Privacy Mask & 390px mobile', async ({
  page,
}) => {
  test.setTimeout(90000);
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.getByRole('navigation', { name: 'Điều hướng chính', exact: true }).getByRole('link', { name: /^Trợ lý/ }).click();
  await expect(page).toHaveURL(/\/ai/);

  const hud = page.getByRole('region', { name: 'Live Financial HUD' });
  await hud.getByRole('button', { name: /Nạp Demo MoMo/i }).click();
  await expect(hud).toContainText('MoMo Contest Sandbox');

  // 1. Navigate to /privacy-center via HUD button
  await hud.getByRole('button', { name: /Quản trị & Bảo mật/i }).click();
  await expect(page).toHaveURL(/\/privacy-center/);
  await expect(page.getByRole('heading', { name: /Trung tâm Bảo mật & Quyền AI/i })).toBeVisible();
  await expect(page.getByRole('region', { name: /Trụ cột 1/ })).toBeVisible();
  await expect(page.getByRole('region', { name: /Trụ cột 2/ })).toBeVisible();
  await expect(page.getByRole('region', { name: /Trụ cột 3/ })).toBeVisible();
  await expect(page.getByRole('region', { name: /Trụ cột 4/ })).toBeVisible();

  // 2. Run 1-tap AI Dọn sạch sổ cái -> logs Audit Trail -> click Hoàn tác (Undo)
  const p3 = page.getByRole('region', { name: /Trụ cột 3/ });
  const p2 = page.getByRole('region', { name: /Trụ cột 2/ });
  await p3.getByRole('button', { name: /AI Dọn sạch sổ cái/i }).click();
  await expect(p2).toContainText('AI Dọn sạch');
  await p2.getByRole('button', { name: /Hoàn tác \(Undo\)/i }).first().click();
  await expect(p2).toContainText('Đã hoàn tác');

  // 3. One-tap Revoke AI Permission -> Read-Only & Agent Wallet paused
  const p4 = page.getByRole('region', { name: /Trụ cột 4/ });
  await p4.getByRole('button', { name: /Thu hồi quyền AI ngay/i }).click();
  await expect(page.locator('.privacy-center-page')).toContainText('Quyền AI: read_only');
  await expect(page.locator('.privacy-center-page')).toContainText('Đang tạm dừng');

  // 4. Export JSON & Export CSV
  await p4.getByRole('button', { name: /Export JSON/i }).click();
  await expect(p4).toContainText('Đã xuất JSON toàn bộ dữ liệu');
  await p4.getByRole('button', { name: /Export CSV/i }).click();
  await expect(p4).toContainText('Đã xuất CSV');

  // 5. Right to be Forgotten (2-step + typed confirmation phrase XOA DU LIEU)
  await p4.getByRole('button', { name: /Xóa bộ nhớ AI/i }).click();
  const confirmForgetBtn = p4.getByRole('button', { name: /Xác nhận xóa vĩnh viễn/i });
  await expect(confirmForgetBtn).toBeDisabled();
  await p4.getByLabel('Cụm từ xác nhận xóa dữ liệu').fill('XOA DU LIEU');
  await expect(confirmForgetBtn).toBeEnabled();
  await confirmForgetBtn.click();
  await expect(page.getByRole('region', { name: /Trụ cột 1/ })).toContainText('0/4 Đồng thuận');

  // 6. Privacy Mask hides money & disables controls
  await page.getByRole('button', { name: 'Ẩn thông tin tài chính', exact: true }).click();
  await expect(p2).toContainText('•••• ₫');
  await expect(p2).toContainText('Nhật ký AI đã ẩn');
  await expect(p3.getByRole('button', { name: /AI Dọn sạch sổ cái/i })).toBeDisabled();
  await page.getByRole('button', { name: 'Hiện thông tin tài chính', exact: true }).click();

  // 7. Mobile 390x844 responsive check
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(p4).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  expect(pageErrors).toEqual([]);
});
