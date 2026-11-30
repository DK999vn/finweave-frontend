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

const TRACKING = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'fbclid', 'gclid', 'gbraid', 'wbraid', 'aff_id', 'affiliate', 'ref', 'tag',
]);

export function sanitizeGroundingProductUrl(rawUrl: string, query: string, seller: string) {
  const q = encodeURIComponent(query);
  const searchBase =
    /shopee/i.test(seller) ? `https://shopee.vn/search?keyword=${q}` :
    /lazada/i.test(seller) ? `https://www.lazada.vn/catalog/?q=${q}` :
    /tiki/i.test(seller) ? `https://tiki.vn/search?q=${q}` :
    `https://www.google.com/search?q=${q}`;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return { buyUrl: searchBase, searchUrl: searchBase };
    for (const k of [...u.searchParams.keys()]) {
      if (TRACKING.has(k.toLowerCase())) u.searchParams.delete(k);
    }
    return { buyUrl: u.toString(), searchUrl: searchBase };
  } catch {
    return { buyUrl: searchBase, searchUrl: searchBase };
  }
}

export function buildTenProductCards(query: string, clockIso: string): CatalogProductItem[] {
  const f = fold(query);
  const bm = f.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|trieu|cu)/u);
  const budget = bm ? Math.round(Number(bm[1]!.replace(',', '.')) * 1_000_000) : 3_000_000;
  const ms = Date.parse(clockIso || '') || Date.now();
  const vn = new Date(ms + 7 * 3600_000);
  const fetchedAt = `${String(vn.getUTCHours()).padStart(2, '0')}:${String(vn.getUTCMinutes()).padStart(2, '0')} ${String(vn.getUTCDate()).padStart(2, '0')}/${String(vn.getUTCMonth() + 1).padStart(2, '0')}/${vn.getUTCFullYear()}`;
  const kind = /\blaptop|macbook\b/.test(f) ? 'Laptop' : /\bdien thoai|iphone|samsung\b/.test(f) ? 'Điện thoại' : /\btu lanh|may giat\b/.test(f) ? 'Gia dụng' : 'Tai nghe';
  const sellers = ['CellphoneS', 'Tiki Trading', 'Shopee Mall', 'Lazada Mall', 'Hoàng Hà Mobile'];
  const ratios = [0.65, 0.78, 0.88, 0.95, 1.0, 1.06, 1.15, 0.55, 1.25, 1.38];

  return ratios.map((r, i) => {
    const seller = sellers[i % sellers.length]!;
    const price = Math.max(250_000, Math.round((budget * r) / 10_000) * 10_000);
    const title = `${kind} mẫu tham khảo #${i + 1} (${i < 3 ? 'Tối ưu giá' : i < 7 ? 'Cân bằng' : 'Cao cấp'})`;
    const urls = sanitizeGroundingProductUrl(`https://${seller.toLowerCase().replace(/\s+/g, '')}.vn/search?q=${encodeURIComponent(title)}&utm_source=grounding`, title, seller);
    const fit = Math.max(55, Math.min(96, 94 - i * 3));
    return {
      id: `item-${i + 1}`,
      title,
      seller,
      referencePriceVnd: price,
      priceNote: 'Giá tham khảo',
      fetchedAt,
      ratingText: `${(4.3 + (i % 6) * 0.1).toFixed(1)}/5`,
      pros: ['Phù hợp ngân sách đã nêu', 'Nhà bán chính hãng có bảo hành'],
      caveat: r > 1.1 ? 'Vượt nhẹ ngân sách mục tiêu' : 'Kiểm tra lại giá thực tế tại sàn',
      badge: i === 2 ? 'Phù hợp nhất' : r > 1.2 ? 'Nên đợi' : 'Tham khảo',
      buyUrl: urls.buyUrl,
      searchUrl: urls.searchUrl,
      fitScore: fit,
      affordabilityScore: null,
      verdict: null,
      goalDelayDays: 0,
      options: [],
      sourcedSpecs: { 'Nhà bán': seller, 'Đánh giá': `${(4.3 + (i % 6) * 0.1).toFixed(1)}/5`, 'Độ phù hợp': `${fit}/100` },
    };
  });
}

export function rankAndAttachOptions(
  items: CatalogProductItem[],
  ctx: {
    consentGranted: boolean;
    todayIso: string;
    freeCashVnd: number | null;
    safeToSpendVnd: number | null;
    monthlySurplusVnd: number | null;
    calcSafeToSpendTodayAfter: (priceVnd: bigint) => bigint | null;
  },
): CatalogProductItem[] {
  const fmtVnd = (n: number) => `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;
  const m = Number(ctx.todayIso.slice(5, 7)) || 11;
  const nextPayText = `05/${String(m === 12 ? 1 : m + 1).padStart(2, '0')}`;
  const saleHint = m === 12 ? '12/12' : `${m}/${m}`;

  const enriched: CatalogProductItem[] = items.map((it): CatalogProductItem => {
    const fee = Math.round(it.referencePriceVnd * 0.03);
    const totalInst = it.referencePriceVnd + fee;
    const monthly = Math.round(totalInst / 6);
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
      summary: `Mua sau lương ngày ${nextPayText} hoặc đợt giảm giá ${saleHint} để giữ an toàn ngân sách.`,
      safeToSpendTodayAfterVnd: null,
      targetDateText: nextPayText,
    };

    if (!ctx.consentGranted || ctx.safeToSpendVnd === null || ctx.freeCashVnd === null) {
      return {
        ...it,
        options: [
          { id: 'pay_now' as const, label: 'Trả thẳng', summary: `Trả ngay ${fmtVnd(it.referencePriceVnd)} (cần bật cá nhân hóa để tính Tiêu được).`, safeToSpendTodayAfterVnd: null },
          instOpt,
          waitOpt,
        ],
      };
    }
    const free = Math.max(0, ctx.freeCashVnd);
    const rawScore = Math.max(0, Math.min(100, Math.round(100 - (free > 0 ? it.referencePriceVnd / free : 2) * 55)));
    const surp = ctx.monthlySurplusVnd && ctx.monthlySurplusVnd > 0 ? ctx.monthlySurplusVnd : 1_000_000;
    const goalDelayDays = Math.max(0, Math.round((it.referencePriceVnd / surp) * 30));
    const afterTodayBig = ctx.calcSafeToSpendTodayAfter(BigInt(it.referencePriceVnd));
    const afterToday = afterTodayBig !== null ? Number(afterTodayBig) : null;
    const verdict: 'Nên mua' | 'Nên đợi' | 'Cân nhắc kỹ' =
      ctx.safeToSpendVnd - it.referencePriceVnd < 0 ? 'Cân nhắc kỹ' : goalDelayDays > 30 || it.referencePriceVnd > ctx.safeToSpendVnd ? 'Nên đợi' : rawScore >= 65 ? 'Nên mua' : 'Nên đợi';

    return {
      ...it,
      affordabilityScore: rawScore,
      verdict,
      goalDelayDays,
      options: [
        {
          id: 'pay_now',
          label: 'Trả thẳng',
          summary: `Tiêu được hôm nay nếu mua: ${afterToday !== null ? fmtVnd(afterToday) + '/ngày' : '—'} · mục tiêu chậm ~${goalDelayDays} ngày`,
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
