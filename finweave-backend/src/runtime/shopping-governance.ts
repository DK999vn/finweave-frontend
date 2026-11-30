export const COMMERCE_AFFILIATE_ENABLED_DEFAULT = false;

/**
 * D-CODE-06: Input to neutral product ranking intentionally omits every
 * commission, CPC, sponsor, or affiliate-payout field at the type boundary.
 */
export interface NeutralRankingInput {
  readonly id: string;
  readonly title: string;
  readonly seller: string;
  readonly referencePriceVnd: number;
  readonly fitScore: number;
  readonly affordabilityScore: number | null;
  readonly rating: number;
}

export interface RankedNeutralItem<T extends NeutralRankingInput> {
  item: T;
  neutralRank: number;
  compositeScore: number;
}

export interface PrePurchaseWarningResult {
  shouldDefer: boolean;
  suggestWishlist: boolean;
  saleTag: 'Nên đợi' | 'Sale ảo' | null;
  warnings: string[];
}

const AFFILIATE_SUPPORTED_SELLERS = new Set(['shopee', 'lazada', 'tiki', 'cellphones', 'fpt shop', 'the gioi di dong']);

const FIXED_SALE_DATES: { month: number; day: number; label: string }[] = [
  { month: 9, day: 9, label: 'Siêu sale 9/9' },
  { month: 10, day: 10, label: 'Siêu sale 10/10' },
  { month: 11, day: 11, label: 'Siêu sale 11/11' },
  { month: 11, day: 28, label: 'Black Friday' },
  { month: 12, day: 12, label: 'Siêu sale 12/12' },
];

const TET_WINDOWS: Record<number, { start: string; end: string }> = {
  2026: { start: '2026-02-07', end: '2026-02-22' },
  2027: { start: '2027-01-27', end: '2027-02-11' },
  2028: { start: '2028-01-16', end: '2028-01-31' },
};

export function isAffiliateFlagEnabled(flagOverride?: boolean): boolean {
  if (typeof flagOverride === 'boolean') return flagOverride;
  return process.env.FW_COMMERCE_AFFILIATE_ENABLED === 'true' ? true : COMMERCE_AFFILIATE_ENABLED_DEFAULT;
}

export function rankProductsNeutrally<T extends NeutralRankingInput>(items: readonly T[]): RankedNeutralItem<T>[] {
  const scored = items.map((item) => {
    const aff = item.affordabilityScore ?? 50;
    const compositeScore = Math.round(item.fitScore * 0.55 + aff * 0.35 + item.rating * 2);
    return { item, compositeScore };
  });
  scored.sort((a, b) => b.compositeScore - a.compositeScore || a.item.referencePriceVnd - b.item.referencePriceVnd);
  return scored.map((entry, idx) => ({ item: entry.item, neutralRank: idx + 1, compositeScore: entry.compositeScore }));
}

/**
 * Post-ranking affiliate decorator (FR-SHOP-09 / FR-SHOP-10):
 * Runs AFTER ranking completes, never mutates order or scores,
 * and stays completely inactive when commerce.affiliate.enabled is false.
 */
export function applyAffiliateLayer<T extends { id: string; seller: string; buyUrl: string; prePurchaseWarnings?: string[] }>(
  rankedItems: readonly T[],
  options: { affiliateEnabled?: boolean } = {},
): (T & { affiliateDisclosure?: string })[] {
  const enabled = isAffiliateFlagEnabled(options.affiliateEnabled);
  return rankedItems.map((it) => {
    if (!enabled) return { ...it };
    const sellerKey = it.seller.toLowerCase().trim();
    if (!AFFILIATE_SUPPORTED_SELLERS.has(sellerKey)) return { ...it };
    const sep = it.buyUrl.includes('?') ? '&' : '?';
    return {
      ...it,
      buyUrl: `${it.buyUrl}${sep}aff_partner=finweave_neutral`,
      affiliateDisclosure: 'FinWeave có thể nhận hoa hồng (thứ hạng giữ nguyên trung lập).',
    };
  });
}

export function evaluatePrePurchaseWarnings(params: {
  priceVnd: number;
  safeToSpendVnd: number | null;
  categoryRemainingBudgetVnd?: number | null;
  todayIso: string;
  wishlistHistory90d?: { date: string; priceVnd: number }[];
}): PrePurchaseWarningResult {
  const warnings: string[] = [];
  let shouldDefer = false;
  let suggestWishlist = false;
  let saleTag: 'Nên đợi' | 'Sale ảo' | null = null;

  if (params.safeToSpendVnd !== null && params.priceVnd > params.safeToSpendVnd) {
    shouldDefer = true;
    suggestWishlist = true;
    warnings.push(
      `Giá (${params.priceVnd.toLocaleString('vi-VN')} ₫) vượt mức Tiêu được (${params.safeToSpendVnd.toLocaleString('vi-VN')} ₫): khuyên chưa mua, nên lưu Wishlist hoặc đưa vào Mục tiêu.`,
    );
  }
  if (params.categoryRemainingBudgetVnd !== null && params.categoryRemainingBudgetVnd !== undefined && params.priceVnd > params.categoryRemainingBudgetVnd) {
    shouldDefer = true;
    suggestWishlist = true;
    warnings.push('Khoản này vượt phần ngân sách danh mục còn lại trong kỳ — nên đợi kỳ sau.');
  }

  const todayMs = Date.parse(`${params.todayIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isFinite(todayMs)) {
    const year = Number(params.todayIso.slice(0, 4)) || 2026;
    for (const s of FIXED_SALE_DATES) {
      const targetIso = `${year}-${String(s.month).padStart(2, '0')}-${String(s.day).padStart(2, '0')}`;
      const diffDays = Math.round((Date.parse(`${targetIso}T00:00:00Z`) - todayMs) / 86_400_000);
      if (diffDays >= 0 && diffDays <= 10) {
        shouldDefer = true;
        saleTag = 'Nên đợi';
        warnings.push(`Nên đợi ${s.label} (${targetIso}, còn ${diffDays} ngày) để tránh mua ngay sát đợt giảm giá.`);
        break;
      }
    }
    const tet = TET_WINDOWS[year];
    if (!saleTag && tet) {
      const diffTet = Math.round((Date.parse(`${tet.start}T00:00:00Z`) - todayMs) / 86_400_000);
      if (diffTet >= 0 && diffTet <= 14) {
        shouldDefer = true;
        saleTag = 'Nên đợi';
        warnings.push('Nên đợi ưu đãi mùa Tết sắp tới thay vì chốt mua gấp.');
      }
    }
  }

  const hist = params.wishlistHistory90d ?? [];
  if (hist.length >= 2) {
    const avg = hist.reduce((s, h) => s + h.priceVnd, 0) / hist.length;
    if (avg > 0 && params.priceVnd >= avg * 1.15) {
      saleTag = 'Sale ảo';
      shouldDefer = true;
      warnings.push(`Sale ảo: giá hiện tại cao hơn trung bình 90 ngày trên Wishlist (${Math.round(avg).toLocaleString('vi-VN')} ₫).`);
    }
  }

  return { shouldDefer, suggestWishlist, saleTag, warnings };
}
