import type { PurchaseTier, ShoppingProductOption } from './shopping-decision';

const foldText = (s: string): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

export function classifyPurchaseTier(priceVnd: number, query = ''): PurchaseTier {
  if (priceVnd >= 50_000_000) return 'tier3_major_asset';
  if (priceVnd >= 5_000_000) return 'tier2_lifestyle_travel';
  if (priceVnd > 0) return 'tier1_retail';
  const q = foldText(query);
  if (/\b(?:o\s*to|xe\s*hoi|xe\s*may|vinfast|mazda|toyota|honda\s*cr|sh\s*350|lan\s*banh)\b/.test(q)) {
    return 'tier3_major_asset';
  }
  if (
    /\b(?:ve\s*may\s*bay|du\s*lich|khach\s*san|laptop|macbook|iphone|ipad|dien\s*thoai|tai\s*nghe|may\s*anh|sony|bose|marshall)\b/.test(
      q,
    )
  ) {
    return 'tier2_lifestyle_travel';
  }
  return 'tier1_retail';
}

export function pickFeaturedProduct(
  products: readonly ShoppingProductOption[],
  budgetCapVnd?: number | null,
): ShoppingProductOption | undefined {
  if (!products.length) return undefined;
  const within = budgetCapVnd && budgetCapVnd > 0 ? products.filter((p) => p.priceVnd <= budgetCapVnd) : [];
  const pool = within.length ? within : products;
  const score = (p: ShoppingProductOption): number => {
    const rating = p.ratingAverage ?? 0;
    const reviews = p.reviewCount ?? 0;
    const sold = p.soldCount ?? 0;
    const reviewScore = reviews > 0 ? Math.max(0, rating - 3) * 1.8 + Math.log10(1 + reviews) : -0.8;
    const soldScore = sold > 0 ? Math.min(2, Math.log10(1 + sold) * 0.6) : 0;
    const dealScore =
      p.priceSignal.verdict === 'great_deal_buy_now' ? 1.4 : p.priceSignal.verdict === 'overpriced_wait' ? -1.4 : 0;
    const imageBonus = p.imageUrl ? 0.5 : 0;
    const discountBonus = (p.discountRatePct ?? 0) >= 5 ? 0.4 : 0;
    return reviewScore + soldScore + dealScore + imageBonus + discountBonus;
  };
  return [...pool].sort((a, b) => score(b) - score(a))[0];
}
