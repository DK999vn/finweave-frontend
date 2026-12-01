// Tạm bỏ qua: khối "Tiêu được hôm nay" ở Tổng quan đã gỡ theo phản hồi của chủ dự án ngày 01/12/2026.
// FR-DASH-01 trên bản mock: /home chuyển sang /dashboard, ba con số trên cùng, "Cách tính", hỏi ngày lương một lần,
// ghi một khoản 45.000 ₫ thì "Tiêu được hôm nay" đổi trong ≤ 1 giây ở tab hiện tại. Kiểm bằng số và data-testid, không kiểm câu chữ.
import { test, expect } from './authenticated-fixture';
import type { Page } from '@playwright/test';
import { confirmAction } from './ui-workflow';

async function amount(page: Page, testId: string): Promise<bigint> {
  const text = (await page.getByTestId(testId).innerText()).replace(/\s/g, '');
  const match = /^(-?)([\d.]+)₫$/.exec(text);
  if (!match) throw Error(`${testId}: không đọc được số tiền "${text}"`);
  return BigInt(match[1] + match[2].replaceAll('.', ''));
}

async function resetTo(page: Page, scenario: string) {
  await page.getByRole('button', { name: 'Thiết lập và demo', exact: true }).click();
  await page.getByRole('button', { name: 'Reset demo', exact: true }).click();
  await page.getByLabel('Chế độ khởi tạo').selectOption(scenario);
  await confirmAction(page);
}

async function openExplain(page: Page) {
  if ((await page.getByTestId('safe-today').getAttribute('aria-expanded')) !== 'true') await page.getByTestId('safe-today').click();
  await expect(page.getByTestId('safe-explain')).toBeVisible();
}

test.skip('FR-DASH-01 /home chuyển sang /dashboard; ba con số nằm trên cùng Tổng quan', async ({ page }) => {
  await page.goto('/home?period=month');
  await expect(page).toHaveURL(/\/dashboard\?period=month$/);
  for (const id of ['safe-today', 'after-bills', 'free-money']) await expect(page.getByTestId(id + '-value')).toBeVisible();
  await expect(page.getByTestId('safe-to-spend')).toHaveAttribute('data-tone', /^(red|yellow|green)$/);
  const hero = await page.getByTestId('safe-to-spend').boundingBox();
  const summary = await page.locator('.financial-summary').first().boundingBox();
  expect(hero && summary && hero.y < summary.y, 'ba con số nằm trên phần tổng hợp').toBe(true);
  await page.goto('/home/assets');
  await expect(page).toHaveURL(/\/dashboard\/assets$/);
  await expect(page.getByTestId('safe-to-spend')).toHaveCount(0);
});

test.skip('FR-DASH-01 bấm vào số mở "Cách tính"; các dòng cộng trừ khớp ba con số', async ({ page }) => {
  await page.goto('/dashboard');
  await openExplain(page);
  const v = async (id: string) => amount(page, id);
  const [B, O, T1, S, G, STS, E, free] = await Promise.all(['explain-spendable', 'explain-obligations', 'explain-after-bills', 'explain-sinking', 'explain-goals', 'explain-safe', 'explain-essential', 'explain-free'].map(v));
  expect(T1).toBe(B - O);
  expect(STS).toBe(T1 - S - G);
  expect(free).toBe(STS - E);
  expect(await v('after-bills-value')).toBe(T1);
  expect(await v('free-money-value')).toBe(free);
  const days = BigInt(Number(await page.getByTestId('safe-to-spend').getAttribute('data-days-left')));
  const spent = await v('explain-spent-today');
  const start = STS + spent; // chia đều từ đầu ngày, khoản chi hôm nay trừ thẳng
  const floor = start >= 0n || start % days === 0n ? start / days : start / days - 1n;
  expect(await v('safe-today-value')).toBe(floor - spent);
});

test.skip('FR-DASH-01 chưa biết ngày nhận tiền: 30 ngày cuốn chiếu, hỏi ngày lương một lần', async ({ page }) => {
  await page.goto('/dashboard');
  await resetTo(page, 'F-BASE');
  const hero = page.getByTestId('safe-to-spend');
  await expect(hero).toHaveAttribute('data-rolling', 'true');
  await expect(hero).toHaveAttribute('data-days-left', '30');
  await page.getByTestId('payday-question').locator('select').selectOption('5');
  await page.getByTestId('payday-question').getByRole('button').first().click();
  await expect(hero).toHaveAttribute('data-rolling', 'false');
  await expect(hero).toHaveAttribute('data-period-end', /-05$/);
  await expect(page.getByTestId('payday-question')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('safe-to-spend')).toHaveAttribute('data-period-end', /-05$/);
  await expect(page.getByTestId('payday-question')).toHaveCount(0);
});

test.skip('FR-DASH-01 ghi một khoản 45.000 ₫: Tiêu được giảm đúng 45.000 ₫ và số hôm nay đổi trong ≤ 1 giây', async ({ page }) => {
  await page.goto('/dashboard');
  await openExplain(page);
  const safeBefore = await amount(page, 'explain-safe');
  const todayBefore = await page.getByTestId('safe-today-value').innerText();
  const todayBeforeAmount = await amount(page, 'safe-today-value');
  await page.getByRole('button', { name: 'Ghi giao dịch', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await page.locator('#field-kind').selectOption('expense');
  await page.locator('#field-amount').fill('45000');
  await page.locator('#field-description').fill('Phở trưa');
  await dialog.getByRole('button', { name: /^Xem (tác động|dự tính)$/ }).click();
  const confirm = dialog.getByRole('button', { name: /^Xác nhận$/ });
  await expect(confirm).toBeVisible();
  const started = Date.now();
  await confirm.click();
  await expect(page.getByTestId('safe-today-value')).not.toHaveText(todayBefore, { timeout: 1000 });
  const elapsed = Date.now() - started;
  expect(elapsed, `cập nhật sau ${elapsed} ms`).toBeLessThanOrEqual(1000);
  await openExplain(page);
  expect(await amount(page, 'explain-safe')).toBe(safeBefore - 45_000n);
  expect(await amount(page, 'safe-today-value')).toBe(todayBeforeAmount - 45_000n);
});
