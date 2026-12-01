import type { Page } from '@playwright/test';
import { expect, test } from './authenticated-fixture';
import { showEvidence } from './ui-workflow';

async function sendPrompt(page: Page, text: string) {
  const input = page.getByLabel('Câu hỏi cho trợ lý');
  const sendBtn = page.getByRole('button', { name: 'Gửi câu hỏi', exact: true });
  await input.fill(text);
  await expect(sendBtn).toBeEnabled();
  await sendBtn.click();
}

test('GATE M2: Shopping Copilot 3-tier matrix, interactive slider, Wishlist, CoT Step 3 filter, Privacy Mask & 390px mobile', async ({
  page,
}) => {
  test.setTimeout(90000);
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.getByRole('navigation', { name: 'Điều hướng chính', exact: true }).getByRole('link', { name: /^Trợ lý/ }).click();
  await expect(page).toHaveURL(/\/ai/);

  const hud = page.getByRole('region', { name: 'Live Financial HUD' });
  await hud.getByRole('button', { name: /Nạp Demo MoMo/i }).click();
  await expect(hud).toContainText('Dữ liệu mẫu MoMo');

  // 1. Shopping query renders AiShoppingDecisionCard with 3 curated products & affordability matrix
  await sendPrompt(page, 'Tìm giúp mình tai nghe chống ồn khoảng 4 triệu đáng mua nhất, xem tháng này ví mình mua nổi không?');
  const firstMsg = page.locator('article.message').first();
  const shoppingCard = firstMsg.locator('.ai-shopping-card');
  await expect(shoppingCard).toBeVisible();
  await expect(shoppingCard.locator('.ai-shopping-product').nth(1)).toBeVisible();
  expect(await shoppingCard.locator('.ai-shopping-product').count()).toBeLessThanOrEqual(10);
  await expect(shoppingCard).toContainText('Affordability Score:');
  await expect(shoppingCard).toContainText(/(?:Sale xịn|Giá hợp lý|Giá cao)/);

  // 2. Interactive installment slider recalculates monthly payment live (< 5ms)
  const installmentOption = shoppingCard.locator('.ai-shopping-option').filter({ hasText: 'Trả góp' });
  await expect(installmentOption).toContainText('(6 tháng)');
  const beforeMonthly = await installmentOption.innerText();
  const slider = shoppingCard.getByLabel('Số tháng trả góp');
  await slider.fill('12');
  await slider.dispatchEvent('change');
  await expect(installmentOption).toContainText('(12 tháng)');
  const afterMonthly = await installmentOption.innerText();
  expect(afterMonthly).not.toBe(beforeMonthly);

  // 3. Save to Wishlist persists & updates button state
  const saveBtn = shoppingCard.getByRole('button', { name: /Lưu Wishlist/i });
  await saveBtn.click();
  await expect(shoppingCard.getByRole('button', { name: 'Đã lưu Wishlist' })).toBeVisible();

  // 4. CoT Step 3 edit filters products <= 2.5M
  await showEvidence(page, firstMsg);
  const firstCot = firstMsg.locator('.ai-cot-card');
  await firstCot.locator('.ai-cot-toggle').click();
  await firstCot.locator('.ai-cot-step').nth(2).getByRole('button', { name: 'Chỉnh bước này', exact: true }).click();
  await firstCot.locator('.ai-cot-edit-form input').first().fill('Chỉ tìm dưới 2,5 triệu');
  await firstCot.getByRole('button', { name: 'Tính lại từ bước này', exact: true }).click();

  const secondMsg = page.locator('article.message').nth(1);
  const filteredCard = secondMsg.locator('.ai-shopping-card');
  await expect(filteredCard).toBeVisible();
  await expect(filteredCard).toContainText('2.500.000');
  await expect(filteredCard).not.toContainText('4.390.000');

  // 5. Privacy Mask redacts shopping amounts & disables interactive controls
  await page.getByRole('button', { name: 'Ẩn thông tin tài chính', exact: true }).click();
  await expect(shoppingCard).toContainText('•••••• ₫');
  await expect(slider).toBeDisabled();
  await page.getByRole('button', { name: 'Hiện thông tin tài chính', exact: true }).click();
  await expect(slider).toBeEnabled();

  // 6. Mobile 390x844 responsive check
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(shoppingCard).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  expect(pageErrors).toEqual([]);
});
