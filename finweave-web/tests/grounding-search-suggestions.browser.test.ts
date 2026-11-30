import { expect, test } from './authenticated-fixture';

test('P0-10 E2E: grounded answer displays Google Search Suggestions without click tracking', async ({ page }) => {
  test.setTimeout(90000);
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.getByRole('navigation', { name: 'Điều hướng chính', exact: true }).getByRole('link', { name: /^Trợ lý/ }).click();
  await expect(page).toHaveURL(/\/ai/);

  await page.evaluate(() => {
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      if (String(input).includes('/__mock/v1/ai/grounded-search')) {
        return new Response(
          JSON.stringify({
            grounded: true,
            model: 'gemini-3.8-flash + Google Search',
            narrative: 'Lãi suất tiết kiệm kỳ hạn 12 tháng tại các ngân hàng lớn đang quanh 4,7%–5,5%/năm. Thông tin chỉ mang tính tham khảo.',
            citations: [
              { title: 'Vietcombank Lãi suất', url: 'https://www.vietcombank.com.vn/lai-suat', sourceType: 'web' },
            ],
            groundingSearchSuggestions: {
              renderedContent:
                '<div class="chips"><a href="https://vertexaisearch.cloud.google.com/grounding-api-redirect/vcb-2026?utm_source=bad">Lãi suất gửi tiết kiệm Vietcombank</a>' +
                '<a href="https://www.google.com/search?q=lai+suat+ngan+hang+hom+nay">Lãi suất ngân hàng hôm nay</a></div>',
              queries: ['lãi suất gửi tiết kiệm vietcombank', 'lãi suất ngân hàng hôm nay'],
              retrievedAt: '2026-11-29T10:00:00Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return originalFetch(input, init);
    };
  });

  const input = page.getByLabel('Câu hỏi cho trợ lý');
  const sendBtn = page.getByRole('button', { name: 'Gửi câu hỏi', exact: true });
  await input.fill('Lãi suất gửi tiết kiệm ngân hàng hiện nay mới nhất là bao nhiêu?');
  await expect(sendBtn).toBeEnabled();
  await sendBtn.click();

  const suggestionsBox = page.getByTestId('grounding-search-suggestions');
  await expect(suggestionsBox).toBeVisible();
  await expect(suggestionsBox).toContainText('Gợi ý tìm kiếm từ Google');

  const chips = suggestionsBox.getByTestId('grounding-suggestion-chip');
  await expect(chips).toHaveCount(2);
  await expect(chips.nth(0)).toContainText('Lãi suất gửi tiết kiệm Vietcombank');
  await expect(chips.nth(0)).toHaveAttribute('href', 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/vcb-2026');
  await expect(chips.nth(0)).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(chips.nth(0)).toHaveAttribute('target', '_blank');
  await expect(chips.nth(1)).toHaveAttribute('href', 'https://www.google.com/search?q=lai+suat+ngan+hang+hom+nay');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(suggestionsBox).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  expect(pageErrors).toEqual([]);
});
