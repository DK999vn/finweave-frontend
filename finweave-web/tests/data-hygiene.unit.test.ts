import { describe, expect, it } from 'vitest';
import {
  classifyNeedTier,
  detectOutlierAndQualityIssues,
  learnMerchantCorrection,
  normalizeMerchantName,
} from '../src/domain/data-hygiene';

describe('Sprint M0 data-hygiene domain mirror', () => {
  it('normalizes Vietnamese and bank-statement merchant variants', () => {
    expect(normalizeMerchantName('GRAB*A-123').canonical).toBe('Grab');
    expect(normalizeMerchantName('GRAB*A-123').changed).toBe(true);
    expect(normalizeMerchantName('GRABFOOD - Bun bo').canonical).toBe('Grab');
    expect(normalizeMerchantName('GRABFOOD - Bun bo').suggestedCategory).toBe('Ăn uống');
    expect(normalizeMerchantName('CONG TY TNHH GRAB').canonical).toBe('Grab');
    expect(normalizeMerchantName('FJM Trà thái').canonical).toBe('FujiMart');
    expect(normalizeMerchantName('HL COFFEE').canonical).toBe('Highlands Coffee');
    expect(normalizeMerchantName('Grab đi làm').changed).toBe(false);
  });

  it('learns user merchant corrections with priority over built-in defaults', () => {
    const { rule, rules } = learnMerchantCorrection([], {
      rawPattern: 'QUAN CO BA',
      canonicalName: 'Cơm Tấm Cô Ba',
      defaultCategory: 'Ăn uống',
      needTier: 'needs',
      nowIso: '2026-11-25T10:00:00Z',
    });
    expect(rule.learnedFromUser).toBe(true);
    const matched = normalizeMerchantName('THANH TOAN QUAN CO BA Q1', rules);
    expect(matched.canonical).toBe('Cơm Tấm Cô Ba');
    expect(matched.suggestedCategory).toBe('Ăn uống');
    expect(matched.learned).toBe(true);
  });

  it('classifies needs, wants, and unexpected spend tiers', () => {
    expect(classifyNeedTier('Hóa đơn', 'Tiền điện EVN')).toBe('needs');
    expect(classifyNeedTier('Ăn uống', 'Highlands Coffee')).toBe('wants');
    expect(classifyNeedTier('Khác', 'Sửa chữa xe máy đột xuất')).toBe('unexpected');
  });

  it('detects all 4 quality issues including OCR 50M typo and ±1 day duplicate', () => {
    const scan = detectOutlierAndQualityIssues(
      [
        { id: 'e1', date: '2026-11-01', kind: 'expense', amountVnd: 45_000, category: 'Ăn uống', description: 'Cơm trưa văn phòng', accountId: 'bank' },
        { id: 'e2', date: '2026-11-05', kind: 'expense', amountVnd: 55_000, category: 'Ăn uống', description: 'Phở sáng', accountId: 'bank' },
        { id: 'e3', date: '2026-11-10', kind: 'expense', amountVnd: 50_000_000, category: 'Ăn uống', description: 'Highlands Coffee nhầm số 0', accountId: 'bank' },
        { id: 'e4', date: '2026-11-12', kind: 'expense', amountVnd: 85_000, category: 'Đi lại', description: 'GRAB*A-123 đi họp', accountId: 'bank' },
        { id: 'e5', date: '2026-11-13', kind: 'expense', amountVnd: 85_000, category: 'Đi lại', description: 'GRAB*A-123 trùng nguồn', accountId: 'bank' },
        { id: 'e6', date: '2026-11-15', kind: 'expense', amountVnd: 120_000, category: 'Chưa phân loại', description: 'HL COFFEE mua nước', accountId: 'bank' },
      ],
      { monthlyIncomeVnd: 30_000_000, clockIso: '2026-11-25T10:00:00Z' },
    );
    expect(scan.summaryByType.ocr_outlier).toBe(1);
    expect(scan.summaryByType.possible_duplicate).toBe(1);
    expect(scan.summaryByType.dirty_merchant).toBeGreaterThanOrEqual(2);
    expect(scan.summaryByType.uncategorized).toBe(1);
    const outlier = scan.issues.find((i) => i.type === 'ocr_outlier');
    expect(outlier?.suggestedAmountVnd).toBe(50_000);
    expect(scan.healthScore).toBeLessThan(100);
  });
});
