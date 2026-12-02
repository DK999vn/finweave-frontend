export interface PurchasePlanOption {
  id: 'pay_now' | 'installment' | 'wait';
  label: string;
  summary: string;
  safeToSpendTodayAfterVnd: number | null;
  monthlyPaymentVnd?: number;
  effectiveAprPct?: number;
  targetDateText?: string;
}

export interface CatalogProductItem {
  id: string;
  title: string;
  seller: string;
  referencePriceVnd: number;
  priceNote: string;
  fetchedAt: string;
  ratingText: string;
  pros: [string, string];
  caveat: string;
  badge: 'Phù hợp nhất' | 'Nên đợi' | 'Sale ảo' | 'Tham khảo';
  buyUrl: string;
  searchUrl: string;
  fitScore: number;
  affordabilityScore: number | null;
  verdict: 'Nên mua' | 'Nên đợi' | 'Cân nhắc kỹ' | null;
  goalDelayDays: number;
  options: PurchasePlanOption[];
  sourcedSpecs: Record<string, string>;
}

const fold = (s: string): string =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const TRACKING_PARAMS = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'fbclid', 'gclid', 'gbraid', 'wbraid', 'aff_id', 'aff_sid', 'affiliate',
  'ref', 'referer', 'tag', 'click_id', 'sp_atk', 'xptdk',
]);

/** CON-V04: strip tracking/affiliate query params from grounding product URLs. */
export function sanitizeGroundingProductUrl(rawUrl: string, fallbackSearchQuery: string, seller: string): {
  buyUrl: string;
  searchUrl: string;
} {
  const q = encodeURIComponent(fallbackSearchQuery);
  const searchBase =
    /shopee/i.test(seller) ? `https://shopee.vn/search?keyword=${q}` :
    /lazada/i.test(seller) ? `https://www.lazada.vn/catalog/?q=${q}` :
    /tiki/i.test(seller) ? `https://tiki.vn/search?q=${q}` :
    `https://www.google.com/search?q=${q}`;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return { buyUrl: searchBase, searchUrl: searchBase };
    for (const k of [...u.searchParams.keys()]) {
      if (TRACKING_PARAMS.has(k.toLowerCase())) u.searchParams.delete(k);
    }
    return { buyUrl: u.toString(), searchUrl: searchBase };
  } catch {
    return { buyUrl: searchBase, searchUrl: searchBase };
  }
}

export function buildTenProductCards(query: string, clockIso: string): CatalogProductItem[] {
  const f = fold(query);
  const budgetM = f.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|trieu|cu)/u);
  const targetBudget = budgetM ? Math.round(Number(budgetM[1]!.replace(',', '.')) * 1_000_000) : 3_000_000;
  const nowMs = Date.parse(clockIso || '') || Date.now();
  const vnTime = new Date(nowMs + 7 * 3600_000);
  const fetchedAt = `${String(vnTime.getUTCHours()).padStart(2, '0')}:${String(vnTime.getUTCMinutes()).padStart(2, '0')} ${String(vnTime.getUTCDate()).padStart(2, '0')}/${String(vnTime.getUTCMonth() + 1).padStart(2, '0')}/${vnTime.getUTCFullYear()}`;

  const kind =
    /\blaptop|macbook\b/.test(f) ? 'Laptop' :
    /\bdien thoai|iphone|samsung|xiaomi\b/.test(f) ? 'Điện thoại' :
    /\btu lanh|may giat|noi chien\b/.test(f) ? 'Gia dụng' : 'Tai nghe';

  const sellers = ['CellphoneS', 'Tiki Trading', 'Shopee Mall', 'Lazada Mall', 'Hoàng Hà Mobile'];
  const pricesRatio = [0.65, 0.78, 0.88, 0.95, 1.0, 1.06, 1.15, 0.55, 1.25, 1.38];

  return pricesRatio.map((ratio, idx) => {
    const seller = sellers[idx % sellers.length]!;
    const rawPrice = Math.max(250_000, Math.round((targetBudget * ratio) / 10_000) * 10_000);
    const title = `${kind} mẫu tham khảo #${idx + 1} (${idx < 3 ? 'Tối ưu giá' : idx < 7 ? 'Cân bằng' : 'Cao cấp'})`;
    const urls = sanitizeGroundingProductUrl(
      `https://${seller.toLowerCase().replace(/\s+/g, '')}.vn/search?q=${encodeURIComponent(title)}&utm_source=grounding`,
      title,
      seller,
    );
    return {
      id: `item-${idx + 1}`,
      title,
      seller,
      referencePriceVnd: rawPrice,
      priceNote: 'Giá tham khảo',
      fetchedAt,
      ratingText: `${(4.3 + (idx % 6) * 0.1).toFixed(1)}/5`,
      pros: ['Phù hợp ngân sách đã nêu', 'Nhà bán chính hãng có bảo hành'],
      caveat: ratio > 1.1 ? 'Vượt nhẹ ngân sách mục tiêu' : 'Kiểm tra lại tồn kho khi mở trang bán',
      badge: idx === 2 ? 'Phù hợp nhất' : ratio > 1.2 ? 'Nên đợi' : 'Tham khảo',
      buyUrl: urls.buyUrl,
      searchUrl: urls.searchUrl,
      fitScore: Math.max(55, Math.min(96, 94 - idx * 3)),
      affordabilityScore: null,
      verdict: null,
      goalDelayDays: 0,
      options: [],
      sourcedSpecs: {
        'Nhà bán': seller,
        'Đánh giá': `${(4.3 + (idx % 6) * 0.1).toFixed(1)}/5`,
        'Độ phù hợp': `${Math.max(55, Math.min(96, 94 - idx * 3))}/100`,
      },
    };
  });
}

export function rankAndAttachOptions(
  items: CatalogProductItem[],
  ctx: {
    consentGranted: boolean;
    todayIso: string;
    freeCashVnd: bigint | null;
    safeToSpendVnd: bigint | null;
    safeToSpendTodayVnd?: bigint | null;
    monthlySurplusVnd: bigint | null;
  },
): CatalogProductItem[] {
  const fmtVnd = (n: bigint | number) => `${new Intl.NumberFormat('vi-VN').format(typeof n === 'bigint' ? n : Math.round(n))} ₫`;
  const curMonth = ctx.todayIso.slice(0, 7);
  const y = Number(curMonth.slice(0, 4));
  const m = Number(curMonth.slice(5, 7));
  const nextM = m === 12 ? 1 : m + 1;
  const nextPayText = `05/${String(nextM).padStart(2, '0')}`;
  const saleHint = m === 12 ? '12/12' : `${m}/${m}`;

  const enriched: CatalogProductItem[] = items.map((it): CatalogProductItem => {
    const p = BigInt(it.referencePriceVnd);
    const fee = (p * 3n) / 100n;
    const totalInst = p + fee;
    const monthly = Number((totalInst + 5n) / 6n);
    const instOpt: PurchasePlanOption = {
      id: 'installment',
      label: 'Trả góp 0% (6 tháng)',
      summary: `Góp ${fmtVnd(monthly)}/tháng · phí chuyển đổi 3% (${fmtVnd(fee)}), lãi thực ~10,3%/năm`,
      safeToSpendTodayAfterVnd: null,
      monthlyPaymentVnd: monthly,
      effectiveAprPct: 10.3,
    };
    const waitOpt: PurchasePlanOption = {
      id: 'wait',
      label: 'Đợi dịp an toàn',
      summary: `Mua sau lương ngày ${nextPayText} hoặc đợt giảm giá ${saleHint} để không hụt ngân sách.`,
      safeToSpendTodayAfterVnd: null,
      targetDateText: nextPayText,
    };

    if (!ctx.consentGranted || ctx.safeToSpendVnd === null || ctx.freeCashVnd === null) {
      return {
        ...it,
        options: [
          { id: 'pay_now' as const, label: 'Trả thẳng', summary: `Trả ngay ${fmtVnd(p)} (cần bật cá nhân hóa để tính Tiêu được).`, safeToSpendTodayAfterVnd: null },
          instOpt,
          waitOpt,
        ],
      };
    }

    const freeNum = Math.max(0, Number(ctx.freeCashVnd));
    const safeNum = Number(ctx.safeToSpendVnd);
    const ratio = freeNum > 0 ? it.referencePriceVnd / freeNum : 2;
    // Monotonic score 0..100: decreasing in price, non-decreasing in freeCash
    const rawScore = Math.max(0, Math.min(100, Math.round(100 - ratio * 55)));
    const surp = ctx.monthlySurplusVnd && ctx.monthlySurplusVnd > 0n ? Number(ctx.monthlySurplusVnd) : 1_000_000;
    const goalDelayDays = Math.max(0, Math.round((it.referencePriceVnd / surp) * 30));
    const afterSafe = ctx.safeToSpendVnd - p;
    const afterToday =
      ctx.safeToSpendTodayVnd !== undefined && ctx.safeToSpendTodayVnd !== null
        ? Number(ctx.safeToSpendTodayVnd - p)
        : Number(afterSafe >= 0n ? afterSafe / 30n : (afterSafe - 29n) / 30n);
    const verdict: 'Nên mua' | 'Nên đợi' | 'Cân nhắc kỹ' =
      afterSafe < 0n ? 'Cân nhắc kỹ' : goalDelayDays > 30 || it.referencePriceVnd > safeNum ? 'Nên đợi' : rawScore >= 65 ? 'Nên mua' : 'Nên đợi';

    return {
      ...it,
      affordabilityScore: rawScore,
      verdict,
      goalDelayDays,
      options: [
        {
          id: 'pay_now',
          label: 'Trả thẳng',
          summary: `Tiêu được hôm nay nếu mua: ${fmtVnd(afterToday)}/ngày · mục tiêu chậm ~${goalDelayDays} ngày`,
          safeToSpendTodayAfterVnd: afterToday,
        },
        instOpt,
        waitOpt,
      ],
    };
  });

  enriched.sort((a, b) => ((b.affordabilityScore ?? 70) * 0.55 + b.fitScore * 0.45) - ((a.affordabilityScore ?? 70) * 0.55 + a.fitScore * 0.45));
  return enriched.map((it, idx) => ({ ...it, badge: idx === 0 ? 'Phù hợp nhất' : it.verdict === 'Nên đợi' ? 'Nên đợi' : it.badge }));
}
