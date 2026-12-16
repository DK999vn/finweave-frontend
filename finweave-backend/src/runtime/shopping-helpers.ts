import type { PurchaseTier, ShoppingProductOption } from './shopping-decision.ts';

const foldText = (s: string): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

export function cleanProductTitle(raw: string, maxLen = 84): string {
  const cleaned = String(raw ?? '')
    .replace(/\[(?:chính\s*hãng|voucher[^[\]]*|trả\s*góp[^[\]]*|freeship[^[\]]*|hàng\s*nhập\s*khẩu[^[\]]*|quà\s*tặng[^[\]]*)\]/gi, ' ')
    .replace(/#[^\s]+/g, ' ')
    .replace(/\s*[-–|]\s*(?:hàng\s*chính\s*hãng|nhập\s*khẩu\s*chính\s*hãng|bảo\s*hành[^-–|]*)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  const slice = cleaned.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  return `${(lastSpace > 24 ? slice.slice(0, lastSpace) : slice).trimEnd()}…`;
}

/**
 * Classifies a product or query into one of 3 risk/value tiers.
 */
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

/** Extracts shopping budget and whether user wants "around" a target price or strictly "under/max". */
export function extractShoppingBudget(text: string): { amountVnd: number; mode: 'around' | 'max' } | null {
  const f = foldText(text);
  const aroundRe =
    /(?:khoang|tam|quanh|loanh\s*quanh|co)\s*(\d+(?:[.,]\d+)?)\s*(ty|ti|trieu|tr|cu|k|nghin|ngan)(\d)?\b|(\d{1,3}(?:[.,]\d{3})+)\s*(?:d|vnd|dong)?\b/i;
  const maxRe = /(?:duoi|toi\s*da|khong\s*qua|<=|<)\s*(\d+(?:[.,]\d+)?)\s*(ty|ti|trieu|tr|cu|k|nghin|ngan)(\d)?\b/i;
  const unitMul = (u: string) =>
    u === 'ty' || u === 'ti' ? 1_000_000_000 : u === 'trieu' || u === 'tr' || u === 'cu' ? 1_000_000 : 1_000;
  const parseMatch = (m: RegExpMatchArray | null): number | null => {
    if (!m) return null;
    if (m[4]) {
      const plain = Number(m[4].replace(/[.,]/g, ''));
      return Number.isFinite(plain) && plain > 0 ? plain : null;
    }
    let num = Number(m[1].replace(',', '.'));
    if (m[3] && (m[2] === 'tr' || m[2] === 'trieu' || m[2] === 'cu')) num += Number(m[3]) / 10;
    return Number.isFinite(num) && num > 0 ? Math.round(num * unitMul(m[2])) : null;
  };
  const mMax = parseMatch(f.match(maxRe));
  if (mMax) return { amountVnd: mMax, mode: 'max' };
  const mAround = parseMatch(f.match(/(?:khoang|tam|quanh|loanh\s*quanh|co)\s*(\d+(?:[.,]\d+)?)\s*(ty|ti|trieu|tr|cu|k|nghin|ngan)(\d)?\b/i));
  if (mAround) return { amountVnd: mAround, mode: 'around' };
  const plain = f.match(/(\d+(?:[.,]\d+)?)\s*(ty|ti|trieu|tr|cu|k|nghin|ngan)(\d)?\b/i);
  const mBare = parseMatch(plain);
  if (mBare) return { amountVnd: mBare, mode: aroundRe.test(f) ? 'around' : 'max' };
  return null;
}

export function isDirectAffordabilityQuery(query: string, budgetCapVnd?: number | null): boolean {
  if (!budgetCapVnd || budgetCapVnd <= 0) return false;
  const f = foldText(query);
  return /\b(?:co on khong|co on|co nen|mua noi|du tien|bay gio|luc nay|hien tai|kha thi)\b/.test(f) &&
    !/\b(?:tim giup|goi y|top|liet ke|so sanh nhieu)\b/.test(f);
}

export function scoreHeadphoneIntentFit(title: string, query: string): number {
  const q = foldText(query);
  const t = foldText(title);
  if (!q) return 0;
  let score = 0;
  const asksHeadphone = /\b(?:tai nghe|headphone|earphone|earbud)\b/.test(q);
  const asksStudio = /\b(?:kiem am|studio|phong thu|bo chia|chia cong|mixer|soundcard|dac|amp)\b/.test(q);
  if (asksHeadphone && !asksStudio) {
    if (/\b(?:bo chia|chia cong|4 cong|8 cong|kiem am|phong thu|studio|mixer|soundcard|ha400|ma400|mh400)\b/.test(t)) {
      score -= 8.0;
    }
    if (/\b(?:chup tai|over ear|true wireless|tws|nhet tai|bluetooth|khong day)\b/.test(t)) {
      score += 1.5;
    }
  }
  const asksAnc = /\b(?:chong on|anc|noise cancel)\b/.test(q);
  const asksWiredOrOffice = /\b(?:co day|usb|3\.5mm|tong dai|call center|van phong|mic chong on)\b/.test(q);
  if (asksAnc && !asksWiredOrOffice) {
    const hasTrueAnc = /\b(?:anc|chong on chu dong|active noise|hybrid anc)\b/.test(t);
    const hasWireless = /\b(?:bluetooth|khong day|wireless|true wireless|tws|chup tai khong day)\b/.test(t);
    const isWiredMicOffice =
      /\b(?:co day|usb|3\.5mm|tong dai|call center|mic chong on|micro chong on|h570e|h390|h340|h111|logitech h)\b/.test(t) &&
      !hasTrueAnc &&
      !hasWireless;
    if (hasTrueAnc) score += 2.6;
    if (hasWireless) score += 1.2;
    if (isWiredMicOffice) score -= 5.0;
  }
  return score;
}

/** Picks the best overall featured product balancing query relevance, budget fit, reviews, and price signal. */
export function pickFeaturedProduct(
  products: readonly ShoppingProductOption[],
  budgetCapVnd?: number | null,
  opts?: { query?: string; budgetMode?: 'around' | 'max' },
): ShoppingProductOption | undefined {
  if (!products.length) return undefined;
  const budgetMode = opts?.budgetMode ?? (opts?.query ? extractShoppingBudget(opts.query)?.mode : undefined) ?? 'max';
  const upper = budgetCapVnd && budgetCapVnd > 0 ? (budgetMode === 'around' ? budgetCapVnd * 1.12 : budgetCapVnd) : 0;
  const within = upper > 0 ? products.filter((p) => p.priceVnd <= upper) : [];
  const pool = within.length ? within : products;
  const score = (p: ShoppingProductOption): number => {
    const rating = p.ratingAverage ?? 0;
    const reviews = p.reviewCount ?? 0;
    const sold = p.soldCount ?? 0;
    const trustPos = reviews > 0 ? Math.min(2.6, Math.max(0, rating - 3.5) * 1.1 + Math.log10(1 + reviews) * 0.45 + Math.log10(1 + sold) * 0.2) : -0.8;
    const dealScore =
      p.priceSignal.verdict === 'great_deal_buy_now' ? 1.2 : p.priceSignal.verdict === 'overpriced_wait' ? -1.4 : 0;
    const imageBonus = p.imageUrl ? 0.35 : 0;
    const discountBonus = (p.discountRatePct ?? 0) >= 5 ? 0.25 : 0;
    const intentScore = opts?.query ? scoreHeadphoneIntentFit(p.title, opts.query) : 0;
    let priceFitScore = 0;
    if (budgetCapVnd && budgetCapVnd > 0) {
      const ratio = p.priceVnd / budgetCapVnd;
      if (budgetMode === 'around') {
        if (ratio >= 0.72 && ratio <= 1.1) priceFitScore = 2.4 - Math.abs(1 - ratio) * 1.5;
        else if (ratio < 0.6) priceFitScore = -2.8 * (0.65 - ratio);
        else priceFitScore = 0.6;
      } else if (ratio >= 0.5 && ratio <= 1.0) {
        priceFitScore = 0.8;
      }
    }
    return intentScore + priceFitScore + trustPos + dealScore + imageBonus + discountBonus;
  };
  return [...pool].sort((a, b) => score(b) - score(a))[0];
}
