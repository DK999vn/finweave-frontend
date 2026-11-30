import { expect, test } from './authenticated-fixture';
import { logicalRead } from './ui-workflow';

test('FR-REC-01 & FR-REC-02 & FR-REC-03: natural recording asks when missing amount, previews self-corrected 45.000 đ without writing, then writes on confirm', async ({ page }) => {
  test.setTimeout(90000);
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.getByRole('navigation', { name: 'Điều hướng chính', exact: true }).getByRole('link', { name: /^Trợ lý/ }).click();
  await expect(page).toHaveURL(/\/ai/);
  await expect(page.getByLabel('Câu hỏi cho trợ lý')).toBeVisible();

  const beforeSnap = await logicalRead(page, 'getPresentationSnapshot', {});
  const countBefore = beforeSnap.data.events.length;

  // FR-REC-02: missing amount asks back without creating a proposal card
  await page.getByLabel('Câu hỏi cho trợ lý').fill('trưa ăn phở');
  await page.getByRole('button', { name: 'Gửi' }).click();
  const askTurn = page.locator('article.message').first();
  await expect(askTurn).toContainText('bao nhiêu');
  await expect(page.getByRole('button', { name: 'Xác nhận thực thi hàm hệ thống' })).toHaveCount(0);

  // FR-REC-01 + FR-REC-03: self-correction renders preview card for 45.000 đ, ledger remains unchanged until confirm
  await page.getByLabel('Câu hỏi cho trợ lý').fill('trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn');
  await page.getByRole('button', { name: 'Gửi' }).click();

  const confirmBtn = page.getByRole('button', { name: 'Xác nhận thực thi hàm hệ thống' }).first();
  await expect(confirmBtn).toBeVisible();
  const previewTurn = page.locator('article.message').nth(1);
  await expect(previewTurn).toContainText('45.000');

  const previewSnap = await logicalRead(page, 'getPresentationSnapshot', {});
  expect(previewSnap.data.events.length).toBe(countBefore);

  // Confirm execution -> writes once and records exact 45000 đ in category Ăn uống
  await confirmBtn.click();
  await expect(previewTurn).toContainText('Đã ghi vào Cơ sở dữ liệu');

  const afterSnap = await logicalRead(page, 'getPresentationSnapshot', {});
  expect(afterSnap.data.events.length).toBe(countBefore + 1);
  expect(
    afterSnap.data.events.some(
      (ev: any) => ev.kind === 'expense' && String(ev.amount) === '45000' && ev.category === 'Ăn uống',
    ),
  ).toBe(true);
  expect(pageErrors).toEqual([]);
});
