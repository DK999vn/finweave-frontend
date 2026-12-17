// Test giao diện tái hiện lỗi production (S4, S5, S6, S7, S8, MP), chạy trên bản giả lập (dist-mock).
// ĐỎ khi lỗi còn, XANH khi đã sửa; test có chữ "gác" là hành vi đang đúng.
// Giới hạn: bản giả lập không chạy backend thật, nên chữ do backend sinh (câu trả lời Trợ lý, nguồn giá…) có thể khác production.
import { test as base, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '../authenticated-fixture';
import { injectFault } from '../fault-harness';
import { glossaryBannedTerms, wordRegex, WEB } from './ui-scan';

const MONEY = /\d{1,3}(?:\.\d{3})+\s?₫/g;

async function mainText(page: Page): Promise<string> {
  await page.waitForLoadState('networkidle').catch(() => {});
  return page.locator('body').innerText();
}

/** Ô nhập chat có thể nằm ở trang /ai hoặc khung Trợ lý; lấy cái đang hiện. */
async function askAssistant(page: Page, question: string) {
  await page.goto('/ai');
  const box = page.locator('textarea').first();
  await expect(box).toBeVisible();
  await box.fill(question);
  await page.getByRole('button', { name: 'Gửi câu hỏi' }).click();
  // Chờ có trả lời: nút Dừng biến mất và câu hỏi đã hiện trong khung chat.
  await expect(page.getByRole('button', { name: 'Dừng trả lời' })).toHaveCount(0, { timeout: 20000 });
  await page.waitForTimeout(500);
}

const maskButton = (page: Page) => page.getByRole('button', { name: /thông tin tài chính/ }).first();

// ---------------- S8 · Landing (không cần máy chủ) ----------------

const landingHtml = readFileSync(join(WEB, 'landing/index.html'), 'utf8')
  .replace(/<script[\s\S]*?<\/script>/g, '')
  .replace(/<link rel="stylesheet"[^>]*>/g, '');
const landingCss = readFileSync(join(WEB, 'landing/landing.css'), 'utf8');

for (const width of [360, 390, 768, 1440]) {
  base(`[S8][L-B5]${width >= 768 ? '[gác]' : ''} landing rộng ${width}px có nút Đăng nhập nhìn thấy được`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.setContent(landingHtml);
    await page.addStyleTag({ content: landingCss });
    // Chỉ đếm nút có chữ "Đăng nhập": chân trang có "Điều khoản sử dụng" cũng trỏ /auth/login (lỗi L-B1).
    const visible = await page.locator('a[href="/auth/login"]', { hasText: 'Đăng nhập' }).evaluateAll(els =>
      els.filter(e => {
        const r = e.getBoundingClientRect();
        const s = getComputedStyle(e);
        return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
      }).length,
    );
    expect(visible, `Ở ${width}px mọi nút Đăng nhập đều bị CSS ẩn (landing.css: .fw-hero-copy .cta-row .ghost, .fw-nav-actions .ghost)`).toBeGreaterThan(0);
  });
}

// ---------------- S4 · Đồng ý ----------------

base('[S4][N1] /sandbox trên trình duyệt: 3 ô đồng ý xử lý dữ liệu chưa tích khi mở', async ({ page }) => {
  await page.goto('/sandbox');
  await expect(page.getByTestId('sandbox-consent-form')).toBeVisible();
  const ticked: string[] = [];
  for (const id of ['consent-transaction-analysis', 'consent-ocr-receipts', 'consent-personalized-advice']) {
    if (await page.getByTestId(id).isChecked()) ticked.push(id);
  }
  expect(ticked, 'Ô tích sẵn không được tính là đồng ý (CON-L02)').toEqual([]);
});

// Quyết định 16/12/2026: đồng ý theo mục đích hỏi ở ConsentGate (lần đầu vào app); FR-AUTH-01 đã sửa theo.
// Phần ConsentGate kiểm ở tests/prod-bugs/s4-dong-y.prod-bug.test.ts. Ở đây kiểm trang đăng ký không tích sẵn ô nào.
base('[S4][L-B7] Trang đăng ký không tích sẵn ô nào; đồng ý theo mục đích hỏi ở ConsentGate (FR-AUTH-01)', async ({ page }) => {
  await page.goto('/auth/register');
  await expect(page.locator('form').first()).toBeVisible();
  const boxes = page.locator('form input[type=checkbox]');
  const n = await boxes.count();
  expect(n, 'Trang đăng ký phải có ô xác nhận').toBeGreaterThan(0);
  const ticked: string[] = [];
  for (let i = 0; i < n; i++) if (await boxes.nth(i).isChecked()) ticked.push((await boxes.nth(i).getAttribute('id')) ?? `#${i}`);
  expect(ticked, 'Ô tích sẵn không được tính là đồng ý (CON-L02)').toEqual([]);
});

// ---------------- S5 · Con số và Ẩn số ----------------

test('[S5][L-C1] Tổng quan có "Tiêu được hôm nay" (glossary: con số lớn trên Tổng quan, FR-DASH-01)', async ({ page }) => {
  await page.goto('/dashboard');
  await mainText(page);
  // Chỉ đọc vùng nội dung: thanh bên có sẵn chữ "Tổng quan · Tiêu được hôm nay" nên đọc cả trang sẽ xanh nhầm.
  const text = await page.locator('#main').innerText();
  expect(text, 'Thân trang Tổng quan không có con số "Tiêu được hôm nay"').toContain('Tiêu được hôm nay');
});

test('[S5][L-C11] 360 px: màn đầu Tổng quan có một con số tiền', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/dashboard');
  await mainText(page);
  const inView = await page.evaluate(() => {
    const re = /\d{1,3}(?:\.\d{3})+\s?₫/;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const hits: string[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!re.test(n.textContent ?? '')) continue;
      const el = n.parentElement!;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.top >= 0 && r.bottom <= innerHeight && r.width > 0 && s.visibility !== 'hidden' && s.opacity !== '0') hits.push((n.textContent ?? '').trim());
    }
    return hits;
  });
  expect(inView, 'Màn đầu ở 360×740 không có số tiền nào').not.toEqual([]);
});

test('[S5][L-C5] Bật Ẩn số tiền: khung Trợ lý không còn số tiền (kể cả thẻ đề xuất)', async ({ page }) => {
  await askAssistant(page, 'hôm nay ăn phở 45k');
  const before = (await mainText(page)).match(MONEY) ?? [];
  expect(before.length, 'điều kiện đầu: chưa có số tiền nào trong khung chat để kiểm').toBeGreaterThan(0);
  await maskButton(page).click();
  await expect(page.getByRole('button', { name: 'Hiện thông tin tài chính' }).first()).toBeVisible();
  const after = (await mainText(page)).match(MONEY) ?? [];
  expect(after, `Đã bật Ẩn số tiền nhưng còn ${after.length} số tiền: ${after.slice(0, 6).join(', ')}`).toEqual([]);
});

test('[S5][L-C5][gác] Bật Ẩn số tiền: Tổng quan che số', async ({ page }) => {
  await page.goto('/dashboard');
  await mainText(page);
  await maskButton(page).click();
  const after = (await page.locator('#main').innerText()).match(MONEY) ?? [];
  expect(after).toEqual([]);
});

test('[S5][L-C6] Tải lại trang thì Ẩn số tiền vẫn bật', async ({ page }) => {
  await page.goto('/dashboard');
  await mainText(page);
  await maskButton(page).click();
  await expect(page.getByRole('button', { name: 'Hiện thông tin tài chính' }).first()).toBeVisible();
  await page.reload();
  await expect(page.locator('#main h1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hiện thông tin tài chính' }).first(), 'Tải lại trang thì Ẩn số tự tắt').toBeVisible({ timeout: 5000 });
});

// ---------------- S7 · Thao tác trong chat ----------------

test('[S7][L-A16] Bấm Xác nhận trên thẻ ghi giao dịch: thấy nút Hoàn tác ngay, không có chữ kỹ thuật', async ({ page }) => {
  await askAssistant(page, 'hôm nay ăn phở 45k');
  const confirm = page.getByRole('button', { name: /^Xác nhận/ }).last();
  await expect(confirm, 'điều kiện đầu: Trợ lý không ra thẻ có nút Xác nhận').toBeVisible();
  await confirm.click();
  await page.waitForTimeout(1500);
  const text = await mainText(page);
  expect.soft(text, 'Thẻ còn chữ kỹ thuật').not.toContain('Xác nhận thực thi hàm hệ thống');
  expect.soft(text, 'Thẻ ghi "Đã ghi vào Cơ sở dữ liệu"').not.toContain('Cơ sở dữ liệu');
  await expect.soft(page.getByRole('button', { name: /Hoàn tác/ }).first(), 'Sau khi xác nhận không thấy nút Hoàn tác trên màn chat').toBeVisible({ timeout: 5000 });
});

// ---------------- S6 · Chữ trên màn đã dựng ----------------

const SCREENS = [
  ['/dashboard', 'Tổng quan'],
  ['/transactions', 'Giao dịch'],
  ['/data', 'Data'],
  ['/plan', 'Kế hoạch'],
  ['/ai', 'Trợ lý'],
  ['/me/privacy', 'Quyền riêng tư'],
] as const;
const BANNED = glossaryBannedTerms();
const EXTRA: [string, RegExp][] = [
  ['mã nội bộ "manual-owner" (L-C3)', /manual-owner/],
  ['mã quyền AI thô (L-C7)', /\b(co_pilot|auto_envelope|read_only|propose_with_confirm)\b/],
  ['phần trăm dấu chấm (L-C4)', /\d+\.\d+\s?%/],
  ['ngày ISO (L-A8)', /\b20\d\d-\d\d-\d\d\b/],
  ['thuật ngữ tiếng Anh (L-C7)', /Open Banking|AES-256|FORCE RLS|Health Score|PersonalDataPort|Crypto-shredding|Data Lineage/],
];

for (const [path, name] of SCREENS) {
  test(`[S6] màn ${name} (${path}) không có từ cấm glossary §8 và mã nội bộ`, async ({ page }) => {
    await page.goto(path);
    const text = await mainText(page);
    const problems: string[] = [];
    for (const { term, standaloneOnly } of BANNED) {
      const lines = text.split('\n').filter(l => wordRegex(term).test(l) && !(standaloneOnly && /vân tay|khuôn mặt/i.test(l)));
      if (lines.length) problems.push(`"${term}": ${lines.slice(0, 2).map(l => l.trim().slice(0, 80)).join(' | ')}`);
    }
    for (const [label, re] of EXTRA) {
      const m = text.match(re);
      if (m) problems.push(`${label}: "${m[0]}"`);
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
}

test('[S6][L-B6] trang đăng nhập không có "passkey" hay "OTP"', async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto('/auth/login');
  await expect(page.locator('form').first()).toBeVisible();
  const text = await page.locator('body').innerText();
  expect(text.match(/passkey|\bOTP\b/gi) ?? []).toEqual([]);
  await page.close();
});

// ---------------- Lỗi nhỏ (MP) ----------------

test('[MP][L-C12] Máy tính: có nút "Ghi nhanh" trên thanh điều hướng (PRD QĐ-8)', async ({ page }) => {
  await page.goto('/dashboard');
  await mainText(page);
  const quick = page.getByRole('button', { name: /Ghi nhanh/ }).or(page.getByRole('link', { name: /Ghi nhanh/ }));
  await expect(quick.first(), 'Ở 1440px không có "Ghi nhanh"').toBeVisible();
});

test('[MP][L-C12][gác] Điện thoại: có "Ghi nhanh"', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard');
  await mainText(page);
  await expect(page.getByRole('button', { name: /Ghi nhanh/ }).first()).toBeVisible();
});

// ---------------- S7 · Dừng trả lời ----------------

// Trên bản giả lập chạy tự động, ô nhập chỉ xóa sau khi máy chủ nhận câu hỏi, nên test này chỉ canh giữ luồng đó.
// L-A17 (ô nhập đã xóa rồi mới Dừng) kiểm ở tests/prod-bugs/s7-dung-tra-loi.prod-bug.test.ts và trên bản có backend.
test('[S7][gác] Bấm "Dừng trả lời" trên bản giả lập: nút Dừng hiện khi chờ, câu hỏi còn trong ô nhập', async ({ page }) => {
  await page.goto('/ai');
  const box = page.locator('textarea').first();
  await expect(box).toBeVisible();
  // Bản giả lập trả lời gần như ngay. Giữ lượt đang chờ bằng cách làm chậm đúng yêu cầu tạo hội thoại
  // (như S6-E09), thay cho làm chậm CPU: cách cũ phụ thuộc tải máy nên test hay bị bỏ qua hoặc quá giờ.
  await injectFault(page, 'createConversation', 'delay', 500, 'SERVICE_UNAVAILABLE', 4000);
  const question = 'phân tích giúp mình chi tiêu ba tháng gần đây và gợi ý chỗ cắt giảm hợp lý';
  await box.fill(question);
  await page.getByRole('button', { name: 'Gửi câu hỏi' }).click();
  const stop = page.getByRole('button', { name: 'Dừng trả lời', exact: true });
  await expect(stop, 'Nút Dừng ở ô nhập phải hiện khi đang chờ trả lời').toBeVisible({ timeout: 3000 });
  await stop.click();
  await page.waitForTimeout(1500);
  const inBox = await box.inputValue();
  const inChat = (await page.locator('#main').innerText()).includes(question);
  expect(inBox === question || inChat, `Sau khi Dừng: ô nhập = "${inBox}", câu hỏi ${inChat ? 'còn' : 'không còn'} trong khung chat`).toBe(true);
  expect(inBox, 'Câu hỏi phải được trả lại ô nhập để sửa và gửi lại').toBe(question);
});
