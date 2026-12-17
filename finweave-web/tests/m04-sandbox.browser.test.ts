import { expect, test } from '@playwright/test';

test('FR-DEMO-01 & FR-DEMO-04: login enters /sandbox consent screen (sample notice + opt-in voice), then opens Assistant with 3 non-auto-submitting chips', async ({ page }) => {
  test.setTimeout(60000);
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto('/auth/login');
  const enterBtn = page.getByTestId('enter-sandbox-btn');
  await expect(enterBtn).toBeVisible();
  await expect(enterBtn).toBeEnabled();

  await enterBtn.click();
  await expect(page).toHaveURL(/\/sandbox/);

  const consentForm = page.getByTestId('sandbox-consent-form');
  await expect(consentForm).toBeVisible();
  await expect(page.getByTestId('sandbox-entry-page')).toContainText('Dữ liệu ở đây là dữ liệu mẫu');

  await expect(page.getByTestId('consent-transaction-analysis')).not.toBeChecked(); // S4 / CON-L02: không tích sẵn
  await expect(page.getByTestId('consent-ocr-receipts')).not.toBeChecked();
  await expect(page.getByTestId('consent-voice-recording')).not.toBeChecked();
  await expect(page.getByTestId('consent-age-18')).not.toBeChecked(); // CON-V03: không tích sẵn

  await page.getByTestId('consent-age-18').check();
  await page.getByTestId('consent-transaction-analysis').check();
  await page.getByTestId('consent-ocr-receipts').check();
  await page.getByTestId('sandbox-start-btn').click();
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

test('FR-DEMO-05: sandbox banner and register button appear on all main routes and registering exits to /auth/register', async ({ page }) => {
  test.setTimeout(60000);
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto('/auth/login');
  await page.getByTestId('enter-sandbox-btn').click();
  await page.getByTestId('consent-age-18').check();
  await page.getByTestId('sandbox-start-btn').click(); // màn đồng ý của M04-T02
  await expect(page).toHaveURL(/\/ai/);

  for (const route of ['/ai', '/home', '/transactions', '/plan', '/data', '/privacy-center']) {
    await page.goto(route);
    const banner = page.getByTestId('sandbox-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Dữ liệu mẫu · Đăng ký để lưu sổ thật');
    await expect(page.getByTestId('sandbox-register-btn')).toBeVisible();
  }

  await page.getByTestId('sandbox-register-btn').click();
  await expect(page).toHaveURL(/\/auth\/register/);
  await expect(page.getByTestId('sandbox-banner')).toHaveCount(0);

  expect(pageErrors).toEqual([]);
});

test('FR-DEMO-06: demo menu switches datasets and reset restores clean sample balance', async ({ page }) => {
  test.setTimeout(60000);
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto('/auth/login');
  await page.getByTestId('enter-sandbox-btn').click();
  await page.getByTestId('consent-age-18').check();
  await page.getByTestId('sandbox-start-btn').click(); // màn đồng ý của M04-T02
  await expect(page).toHaveURL(/\/ai/);

  await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: /Home|Tổng quan/ }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  const heroMoney = page.locator('.money-hero .hero-money');
  await expect(heroMoney).toBeVisible();
  const cashBefore = await heroMoney.textContent();

  await page.getByTestId('demo-scenario-select').selectOption('F-EMPTY');
  await page.getByTestId('demo-reset-btn').click();
  await expect(page.getByText('Bắt đầu từ số dư hiện có')).toBeVisible();

  await page.getByTestId('demo-scenario-select').selectOption('F-MOMO-DEMO');
  await page.getByTestId('demo-reset-btn').click();
  await expect(page.getByText('Bắt đầu từ số dư hiện có')).toHaveCount(0);
  await expect(heroMoney).toHaveText(cashBefore!);

  expect(pageErrors).toEqual([]);
});
