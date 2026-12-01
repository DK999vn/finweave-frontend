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

test('GATE M3: 3-Way Hybrid Memory RAG (0 VND error), VN Knowledge RAG citations, Privacy Mask & 390px mobile', async ({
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

  // 1. Semantic Personal Memory query -> finds beverages across receipt line-items & events without keyword match
  await sendPrompt(page, 'Dạo này mình hay mua đồ uống giải khát gì nhất và tốn bao nhiêu?');
  const firstMsg = page.locator('article.message').first();
  await showEvidence(page, firstMsg);
  const memCard = firstMsg.locator('.ai-rag-card');
  await expect(memCard).toBeVisible();
  await expect(memCard).toContainText('610.500');
  await expect(memCard).toContainText('Trà thái');
  await expect(memCard).toContainText('Highlands Coffee');
  await expect(memCard).not.toContainText('Bánh quy');

  // 2. Knowledge RAG query -> calculates 17,14% effective APR & renders [Tri thức FinWeave] citation
  await sendPrompt(page, 'Trả góp 0% nhưng thu phí chuyển đổi 5% trong 6 tháng thì lãi thực là bao nhiêu?');
  const secondMsg = page.locator('article.message').nth(1);
  await expect(secondMsg).toContainText('17,14%');
  await expect(secondMsg).toContainText('[Tri thức FinWeave]');
  await expect(secondMsg).toContainText('installment-apr-trap');

  // 3. Privacy Mask redacts monetary values inside .ai-rag-card
  await page.getByRole('button', { name: 'Ẩn thông tin tài chính', exact: true }).click();
  await expect(memCard).toContainText('•••••• ₫');
  await expect(memCard).not.toContainText('610.500');
  await page.getByRole('button', { name: 'Hiện thông tin tài chính', exact: true }).click();
  await expect(memCard).toContainText('610.500');

  // 4. Mobile 390x844 viewport check
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(memCard).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  expect(pageErrors).toEqual([]);
});
