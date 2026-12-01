import type { Page } from '@playwright/test';
import { test, expect } from './authenticated-fixture';

async function installMockSpeechRecognition(page: Page, spokenText: string) {
  await page.evaluate((phrase) => {
    (window as any).SpeechRecognition = class MockSpeechRecognition {
      lang = 'vi-VN';
      interimResults = true;
      continuous = false;
      onresult: ((ev: any) => void) | null = null;
      onerror: ((ev: any) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        setTimeout(() => {
          this.onresult?.({
            results: [{ 0: { transcript: phrase }, isFinal: true }],
          });
          this.onend?.();
        }, 40);
      }
      stop() {
        this.onend?.();
      }
    };
  }, spokenText);
}

test('GATE M1: AI-First Live HUD, Safe-to-Spend, Weekly Recap, Dual-Path Voice, Privacy Mask & mobile 390px', async ({ page }) => {
  test.setTimeout(90000);
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await installMockSpeechRecognition(page, 'Chi hai triệu rưỡi mua tai nghe');

  // 1. Open AI Copilot workspace & load 1-tap MoMo Contest 3-month Sandbox preset
  await page.getByRole('navigation', { name: 'Điều hướng chính', exact: true }).getByRole('link', { name: /^Trợ lý/ }).click();
  await expect(page).toHaveURL(/\/ai/);

  const hud = page.getByRole('region', { name: 'Live Financial HUD' });
  await expect(hud).toBeVisible();
  await hud.getByRole('button', { name: /Nạp Demo MoMo/i }).click();

  await expect(hud).toContainText('Dữ liệu mẫu MoMo');
  await expect(hud).toContainText('Tiêu được');
  await expect(hud).toContainText('EVN Điện lực');

  const briefing = page.getByRole('region', { name: 'Tóm tắt chủ động và Bản tin tuần' });
  await expect(briefing).toBeVisible();
  await expect(briefing).toContainText('VNPT Internet');
  await expect(briefing).toContainText('+20.5%');

  // 2. Dual-path Voice (SpeechRecognition vi-VN) populates Vietnamese currency into composer
  page.on('dialog', (d) => void d.accept());
  const voiceBtn = page.getByRole('button', { name: 'Bấm để nói tiếng Việt', exact: true });
  await expect(voiceBtn).toBeVisible();
  await voiceBtn.click();
  await expect(page.getByLabel('Câu hỏi cho trợ lý')).toHaveValue('Chi 2.500.000 đ mua tai nghe');

  // 3. Privacy Mask redacts HUD, Weekly Recap, and disables Voice & prompt chips
  await page.getByRole('button', { name: 'Ẩn thông tin tài chính', exact: true }).click();
  await expect(hud).toContainText('•••••• ₫');
  await expect(hud).not.toContainText('865.000');
  await expect(briefing).not.toContainText('VNPT Internet');
  await expect(voiceBtn).toBeDisabled();
  await page.getByRole('button', { name: 'Hiện thông tin tài chính', exact: true }).click();
  await expect(voiceBtn).toBeEnabled();

  // 4. Mobile responsive check at 390x844
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(hud).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  expect(pageErrors).toEqual([]);
});
