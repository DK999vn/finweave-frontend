import type { Page } from '@playwright/test';
import { expect, test } from './authenticated-fixture';

async function sendPrompt(page: Page, text: string) {
  const input = page.getByLabel('Câu hỏi cho trợ lý');
  const sendBtn = page.getByRole('button', { name: 'Gửi câu hỏi', exact: true });
  await input.fill(text);
  await expect(sendBtn).toBeEnabled();
  await sendBtn.click();
}

test('GATE M4: 7 Forecasting Models ECharts Radar, Agent Wallet 5-Layer Policy + Passkey + VietQR Sandbox Settlement, Privacy Mask & 390px mobile', async ({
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

  // 1. Forecast Radar shows all 7 models + ECharts SVG confidence chart
  await sendPrompt(page, 'Dự báo dòng tiền, ngày cháy túi, hóa đơn sắp đến hạn và nhắc mua lại đồ tiêu dùng');
  const firstMsg = page.locator('article.message').first();
  const forecastCard = firstMsg.locator('.ai-forecast-card');
  await expect(forecastCard).toBeVisible();
  await expect(forecastCard).toContainText('Runway:');
  await expect(forecastCard).toContainText('EVN Điện lực');
  await expect(forecastCard).toContainText('VNPT Internet');
  await expect(forecastCard).toContainText('Nước khoáng');
  await expect(forecastCard.locator('.ai-forecast-chart svg')).toBeVisible();

  // 2. Click "Chuẩn bị thanh toán VietQR" -> spawns AiPaymentIntentCard requiring Passkey Step-Up
  await forecastCard.getByRole('button', { name: /Chuẩn bị thanh toán VietQR/i }).first().click();
  const secondMsg = page.locator('article.message').nth(1);
  const payCard = secondMsg.locator('.ai-payment-card');
  await expect(payCard).toBeVisible();
  await expect(payCard).toContainText('FW-BILL-');
  await expect(payCard).toContainText('Yêu cầu xác thực Passkey');

  const settleBtn = payCard.getByRole('button', { name: /Thanh toán Sandbox & Ghi sổ kép/i });
  await expect(settleBtn).toBeDisabled();

  // 3. Complete Passkey verification -> settle Sandbox payment & record Double-Entry expense
  await payCard.getByRole('button', { name: /Xác thực Passkey \(AP2\)/i }).click();
  await expect(settleBtn).toBeEnabled();
  await settleBtn.click();
  await expect(payCard).toContainText('PAID · Đã hạch toán Double-Entry');

  // 4. Privacy Mask hides chart & redacts VietQR / amounts
  await page.getByRole('button', { name: 'Ẩn thông tin tài chính', exact: true }).click();
  await expect(forecastCard).toContainText('Biểu đồ dự báo đã ẩn cùng số tiền');
  await expect(payCard).toContainText('•••••• ₫');
  await page.getByRole('button', { name: 'Hiện thông tin tài chính', exact: true }).click();

  // 5. Mobile 390x844 responsive check
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(payCard).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  expect(pageErrors).toEqual([]);
});
