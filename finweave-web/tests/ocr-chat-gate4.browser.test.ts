import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect } from './authenticated-fixture';
import { logicalRead, showEvidence } from './ui-workflow';

async function openAssistant(page: Page) {
  await page.getByRole('navigation', { name: 'Điều hướng chính', exact: true }).getByRole('link', { name: /^Trợ lý/ }).click();
  await expect(page).toHaveURL(/\/ai/);
  await expect(page.getByLabel('Câu hỏi cho trợ lý')).toBeVisible();
}

test('GATE 4: Chat Multimodal OCR inside timeline, Ctrl+V paste, bulk save & Reverse Duplicate Warning (#8)', async ({ page }) => {
  test.setTimeout(90000);
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await openAssistant(page);

  const initialSnap = await logicalRead(page, 'getPresentationSnapshot', {});
  const ocrDate = String(initialSnap.data.clock || '2026-10-31').slice(0, 10);

  await page.evaluate((dateValue: string) => {
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/__local/ocr')) {
        return new Response(
          JSON.stringify({
            id: 'scan-gate4-test',
            accountId: 'bank',
            engine: 'Windows OCR + Gemini Vision',
            language: 'vi-VN',
            imageDigest: 'sha256-gate4-fujimart',
            rawText: 'FUJIMART SUPERMARKET\nTong cong 106.500\nHIGHLANDS COFFEE 55.000',
            expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            rows: [
              {
                index: 0,
                date: dateValue,
                time: '12:30',
                amount: '106500',
                kind: 'expense',
                description: 'Siêu thị FujiMart (VnPay) · 6 món: Nước khoáng, Trà thái',
                reference: 'FJM-001',
                bankAccount: '',
                bank: 'VnPay',
                warnings: [],
              },
              {
                index: 1,
                date: dateValue,
                time: '14:00',
                amount: '55000',
                kind: 'expense',
                description: 'Highlands Coffee sáng',
                reference: 'HLC-002',
                bankAccount: '',
                bank: '',
                warnings: [],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return originalFetch(input, init);
    };
  }, ocrDate);

  // 1. Upload receipt with typed prompt -> renders inside chat timeline with 4-step CoT & multi-row bulk save
  const samplePath = resolve(process.cwd(), 'public/samples/fujimart-sample.jpg');
  expect(existsSync(samplePath)).toBe(true);
  await page.getByLabel('Câu hỏi cho trợ lý').fill('Đọc hóa đơn này giúp tôi');
  await page.locator('input[type="file"]').setInputFiles(samplePath);

  const ocrTurn = page.locator('article.message').first();
  await expect(ocrTurn).toContainText('Đọc hóa đơn này giúp tôi');
  await expect(ocrTurn).toContainText('106.500');
  await expect(ocrTurn).toContainText('55.000');

  await showEvidence(page, ocrTurn);
  const cotCard = ocrTurn.locator('.ai-cot-card');
  await expect(cotCard).toBeVisible();
  await cotCard.locator('.ai-cot-toggle').click();
  await expect(cotCard.locator('.ai-cot-step')).toHaveCount(4);

  // Override target account to cash & save all 2 rows sequentially
  await ocrTurn.getByLabel('Tài khoản lưu giao dịch OCR').selectOption('cash');
  await ocrTurn.getByRole('button', { name: 'Lưu tất cả (2 giao dịch)', exact: true }).click();
  await expect(ocrTurn.getByRole('button', { name: 'Đã lưu tất cả giao dịch OCR', exact: true })).toBeVisible();

  const afterBulk = await logicalRead(page, 'getPresentationSnapshot', {});
  expect(
    afterBulk.data.events.some(
      (ev: any) => ev.account === 'cash' && String(ev.amount) === '106500' && /FujiMart/i.test(String(ev.description || '')),
    ),
  ).toBe(true);
  expect(
    afterBulk.data.events.some(
      (ev: any) => ev.account === 'cash' && String(ev.amount) === '55000' && /Highlands/i.test(String(ev.description || '')),
    ),
  ).toBe(true);

  // 2. Paste image directly via Ctrl+V clipboard event into composer
  const b64 = readFileSync(samplePath).toString('base64');
  await page.getByLabel('Câu hỏi cho trợ lý').evaluate((el, imgBase64) => {
    const bin = atob(imgBase64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const file = new File([bytes], 'pasted-receipt.jpg', { type: 'image/jpeg' });
    const dt = new DataTransfer();
    dt.items.add(file);
    const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
  }, b64);

  const pastedTurn = page.locator('article.message').nth(1);
  await expect(pastedTurn).toContainText('pasted-receipt.jpg');
  await expect(pastedTurn.locator('.ai-tool-card')).toHaveCount(2);

  // 3. Reverse Duplicate Warning (#8): manual UC-06 entry matching saved OCR event displays warning before confirm
  await page.getByRole('navigation', { name: 'Điều hướng chính', exact: true }).getByRole('link',{name:/^Data/}).click();
  await expect(page).toHaveURL(/\/transactions/);
  await page.getByRole('button', { name: 'Ghi giao dịch', exact: true }).click();
  await page.locator('#field-account').selectOption('cash');
  await page.locator('#field-amount').fill('106500');
  await page.locator('#field-date').fill(ocrDate);
  await page.locator('#field-description').fill('Nhập tay trùng hóa đơn FujiMart');
  await page.getByRole('button', { name: 'Xem tác động', exact: true }).click();

  const dupWarning = page.getByRole('dialog').locator('.notice.warning');
  await expect(dupWarning).toBeVisible();
  await expect(dupWarning).toContainText('nghi trùng hóa đơn/ảnh OCR');
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  expect(pageErrors).toEqual([]);
});
