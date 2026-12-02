import { describe, expect, it } from 'vitest';
import { computeProactiveBriefing } from '../src/domain/ai-briefing';
import { fixture } from '../src/domain/fixtures';
import { CONSENT_PURPOSE_OPTIONS } from '../src/domain/data-governance';
import { CATEGORY_OPTIONS, EXPENSE_CATEGORY_OPTIONS, extractCounterparty } from '../src/domain/tag-rules';
import { pickFeaturedProduct } from '../src/domain/shopping-helpers';
import { operations } from '../src/contracts/operations';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MarkdownText } from '../src/components/MarkdownText';
import { parseReceiptLineItems } from '../src/domain/receipt-split';
import { generateSmartInsights } from '../src/services/ai-advisor';

describe('Handoff UX & domain fixes', () => {
  it('uses unified computeSafeToSpend formula without legacy emergency reserve clamp', () => {
    const store = fixture('F-MOMO-DEMO');
    const b = computeProactiveBriefing(store, store.clock);
    expect(b.emergencyReserveVnd).toBe(0);
    expect(b.suggestedPrompts.some((p) => p.includes('Safe-to-Spend'))).toBe(false);
    expect(CONSENT_PURPOSE_OPTIONS.some((o) => o.description.includes('Safe-to-Spend'))).toBe(false);
  });

  it('exports extended 16 categories and extracts retail brand from receipt headers cleanly', () => {
    expect(EXPENSE_CATEGORY_OPTIONS).toContain('Cà phê');
    expect(CATEGORY_OPTIONS).toContain('Cà phê');
    expect(CATEGORY_OPTIONS).toContain('Nhà ở');
    expect(CATEGORY_OPTIONS).toContain('Hóa đơn');
    expect(extractCounterparty('Siêu thị FujiMart (VnPay) · 6 món: COOL AIR KCS bạc hà')).toBe('FUJIMART');
  });

  it('allows optional context in previewMutation frontend schema', () => {
    const valid = operations.previewMutation.input.safeParse({
      operationId: 'createEvent',
      input: {},
      expectedWorkspaceVersion: 1,
      expectedObjectVersions: {},
      context: { period: { start: '2026-11-01', endExclusive: '2026-12-01', timezone: 'Asia/Ho_Chi_Minh' }, accountIds: ['bank'], snapshotVersion: 1 },
    });
    expect(valid.success).toBe(true);
  });

  it('prefers reviewed & imaged products when picking featured item', () => {
    const picked = pickFeaturedProduct([
      { id: 'a', title: 'A', category: 'Mua sắm', merchantName: 'M', priceVnd: 1_000_000, sourceUrl: 'https://tiki.vn/a', pros: [], cons: [], priceHistory90d: [1_000_000], ratingAverage: 0, reviewCount: 0, soldCount: 0, priceSignal: { verdict: 'fair_price', label: '', currentPriceVnd: 1_000_000, median90dVnd: 1_000_000, min90dVnd: 1_000_000, deltaVsMedianPct: 0, recommendation: '' }, bestPerk: { providerName: 'MoMo', title: '', estimatedSavingVnd: 0, netPriceVnd: 1_000_000 }, tier: 'tier1_retail' },
      { id: 'b', title: 'B', category: 'Mua sắm', merchantName: 'M', priceVnd: 1_200_000, sourceUrl: 'https://tiki.vn/b', imageUrl: 'https://salt.tikicdn.com/x.jpg', pros: [], cons: [], priceHistory90d: [1_200_000], ratingAverage: 4.8, reviewCount: 90, soldCount: 200, priceSignal: { verdict: 'great_deal_buy_now', label: '', currentPriceVnd: 1_200_000, median90dVnd: 1_200_000, min90dVnd: 1_200_000, deltaVsMedianPct: 0, recommendation: '' }, bestPerk: { providerName: 'MoMo', title: '', estimatedSavingVnd: 0, netPriceVnd: 1_200_000 }, tier: 'tier1_retail' },
    ], 1_500_000);
    expect(picked?.id).toBe('b');
  });

  it('MarkdownText renders headings, bold, lists, GFM table, https links & blocks javascript links', () => {
    const html = renderToStaticMarkup(
      createElement(MarkdownText, {
        text: [
          '### Kết quả phân tích',
          '',
          '- Mục **quan trọng** `code` [Tiki](https://tiki.vn) [Xss](javascript:alert(1))',
          '',
          '| Chỉ số | Giá trị |',
          '|---|---|',
          '| Chi tiêu | 152.000 ₫ |',
        ].join('\n'),
      }),
    );
    expect(html).toContain('<h4 class="md-subheading">Kết quả phân tích</h4>');
    expect(html).toContain('<strong>quan trọng</strong>');
    expect(html).toContain('href="https://tiki.vn/"');
    expect(html).not.toContain('href="javascript:');
    expect(html).toContain('<table class="md-table">');

    const plainHtml = renderToStaticMarkup(createElement(MarkdownText, { text: 'Câu trả lời đơn giản.' }));
    expect(plainHtml).toContain('Câu trả lời đơn giản.');
  });

  it('splits Gemini Vision 6-item FujiMart invoice to 106.500 đ, keeps FUJIMART counterparty & neutral insights', () => {
    expect(extractCounterparty('Siêu thị Fuji Mart (VnPay) · 6 món: COOL AIR KCS')).toBe('FUJIMART');
    const items = parseReceiptLineItems(
      [
        'Siêu thị FujiMart',
        '- 010001 | Lavie+Kiềm 5L | 1 | 22.000 | 22.000',
        '- 010002 | Vietcoco Nước dừa 330ml | 1 | 14.500 | 14.500',
        '- 010003 | FJM Trà thái | 1 | 18.000 | 18.000',
        '- 010004 | COOL AIR KCS | 1 | 12.000 | 12.000',
        '- 010005 | FJM Trà bí đao | 1 | 16.000 | 16.000',
        '- 010006 | Bánh quy socola | 1 | 24.000 | 24.000',
        'Tổng cộng: 106.500 VND',
      ].join('\n'),
      106_500,
    );
    expect(items).toHaveLength(6);
    expect(items.reduce((s, it) => s + it.lineTotalVnd, 0)).toBe(106_500);

    const store = fixture('F-MOMO-DEMO');
    const insights = generateSmartInsights(store, { start: '2026-11-01', end: '2026-11-30', label: '11/2026', scope: [] });
    const portfolio = insights.find((x) => x.id === 'INS-PORTFOLIO');
    expect(portfolio?.actionHint).not.toMatch(/DCA|VN30/i);
    expect(portfolio?.actionHint).toMatch(/Thông tin tham khảo/);
  });
});
