import type { Page } from '@playwright/test';
import { test, expect } from './authenticated-fixture';
import { showEvidence } from './ui-workflow';

async function openAssistant(page: Page) {
  await page.getByRole('navigation', { name: 'Điều hướng chính', exact: true }).getByRole('link', { name: /^Trợ lý/ }).click();
  await expect(page).toHaveURL(/\/ai/);
  await expect(page.getByLabel('Câu hỏi cho trợ lý')).toBeVisible();
}

async function sendPrompt(page: Page, text: string) {
  const input = page.getByLabel('Câu hỏi cho trợ lý');
  const sendBtn = page.getByRole('button', { name: 'Gửi câu hỏi', exact: true });
  await input.fill(text);
  await expect(sendBtn).toBeEnabled();
  await sendBtn.click();
}

test('GATE 3: Interactive CoT accordion, 2-way step editing, Privacy Mask & mobile responsive', async ({ page }) => {
  test.setTimeout(90000);
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await openAssistant(page);

  // 1. Goal planning displays collapsible 4-step CoT above conclusion
  await sendPrompt(page, 'Lập kế hoạch mua nhà 2 tỷ trong 5 năm');
  await showEvidence(page);
  const firstCotCard = page.locator('.ai-cot-card').first();
  await expect(firstCotCard).toBeVisible();
  await firstCotCard.locator('.ai-cot-toggle').click();
  await expect(firstCotCard.locator('.ai-cot-step')).toHaveCount(4);
  await expect(firstCotCard).toContainText('60 tháng');

  // 2. Edit Step 3 via "Chỉnh bước này" button and recompute -> keeps 2 tỷ, changes to 36 tháng + 50 triệu/tháng
  const step3Card = firstCotCard.locator('.ai-cot-step').nth(2);
  await step3Card.getByRole('button', { name: 'Chỉnh bước này', exact: true }).click();
  const editInput = firstCotCard.locator('.ai-cot-edit-form input, .ai-cot-edit-form textarea').first();
  await expect(editInput).toBeVisible();
  await editInput.fill('Đổi thành 3 năm với thu nhập 50 triệu/tháng');
  await firstCotCard.getByRole('button', { name: 'Tính lại từ bước này', exact: true }).click();

  const secondMessage = page.locator('article.message').nth(1);
  await expect(secondMessage).toContainText('Đã tính lại từ Bước 3');
  await expect(secondMessage).toContainText('36 tháng');
  await expect(secondMessage).toContainText('2.000.000.000');

  // 3. Edit Step 2 via chat prompt ("Sửa bước 2 so sánh chi tiêu ăn uống tháng 10 thay vì tháng 11")
  await sendPrompt(page, 'Sửa bước 2 so sánh chi tiêu ăn uống tháng 10 thay vì tháng 11');
  const thirdMessage = page.locator('article.message').nth(2);
  await expect(thirdMessage).toContainText('Đã tính lại từ Bước 2');
  await expect(thirdMessage).toContainText('2026-10');

  // 4. Privacy Mask redacts money inside CoT & disables edit buttons
  await page.getByRole('button', { name: 'Ẩn thông tin tài chính', exact: true }).click();
  await expect(firstCotCard).toContainText('•••••• ₫');
  await expect(firstCotCard).not.toContainText('2.000.000.000');
  await expect(step3Card.getByRole('button', { name: 'Chỉnh bước này', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Hiện thông tin tài chính', exact: true }).click();
  await expect(step3Card.getByRole('button', { name: 'Chỉnh bước này', exact: true })).toBeEnabled();

  // 5. Mobile viewport (390x844) has zero horizontal overflow
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(firstCotCard).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  expect(pageErrors).toEqual([]);
});
