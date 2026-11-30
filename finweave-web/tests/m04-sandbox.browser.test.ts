import { expect, test } from '@playwright/test';

test('FR-DEMO-01: clicking sandbox button on login opens Assistant with 3 non-auto-submitting suggestion chips', async ({ page }) => {
  test.setTimeout(60000);
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto('/auth/login');
  const enterBtn = page.getByTestId('enter-sandbox-btn');
  await expect(enterBtn).toBeVisible();
  await expect(enterBtn).toBeEnabled();

  await enterBtn.click();
  await expect(page).toHaveURL(/\/ai/);

  const suggestions = page.getByTestId('sandbox-suggestions');
  await expect(suggestions).toBeVisible();

  const chips = page.getByTestId('sandbox-suggestion-chip');
  await expect(chips).toHaveCount(3);
  await expect(chips.nth(0)).toContainText('Trưa ăn phở 45k');
  await expect(chips.nth(1)).toContainText('Tháng này mình tiêu ăn uống bao nhiêu?');
  await expect(chips.nth(2)).toContainText('Mua tai nghe 2,9 triệu bây giờ có ổn không?');

  await chips.nth(0).click();
  const input = page.getByLabel('Câu hỏi cho trợ lý');
  await expect(input).toHaveValue('Trưa ăn phở 45k');
  await expect(page.locator('.user-message')).toHaveCount(0);

  expect(pageErrors).toEqual([]);
});
