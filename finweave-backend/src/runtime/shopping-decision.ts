import { computeProactiveBriefing } from './ai-briefing.ts';
import { calcPmt } from './ai-planning-engine.ts';
import { cleanProductTitle, classifyPurchaseTier, pickFeaturedProduct } from './shopping-helpers.ts';

export { cleanProductTitle, classifyPurchaseTier, pickFeaturedProduct };

export type PurchaseTier = 'tier1_retail' | 'tier2_lifestyle_travel' | 'tier3_major_asset';
export type PriceSignalVerdict = 'great_deal_buy_now' | 'fair_price' | 'overpriced_wait';

export interface PriceSignalAnalysis {
  verdict: PriceSignalVerdict;
  label: string;
  currentPriceVnd: number;
  median90dVnd: number;
  min90dVnd: number;
  deltaVsMedianPct: number;
  recommendation: string;
}

export interface PaymentPerkRule {
  id: string;
  providerName: string;
  title: string;
  categoryScope: string;
  cashbackRate: number;
  maxDiscountVnd: number;
  minSpendVnd: number;
}

export interface BestPerkRecommendation {
  providerName: string;
  title: string;
  estimatedSavingVnd: number;
  netPriceVnd: number;
}

export interface ShoppingProductOption {
  id: string;
  title: string;
  category: string;
  merchantName: string;
  priceVnd: number;
  sourceUrl: string;
  imageUrl?: string;
  originalPriceVnd?: number;
  discountRatePct?: number;
  ratingAverage?: number;
  reviewCount?: number;
  soldCount?: number;
  brandName?: string;
  pros: string[];
  cons: string[];
  priceHistory90d: number[];
  priceSignal: PriceSignalAnalysis;
  bestPerk: BestPerkRecommendation;
  tier: PurchaseTier;
}

export interface PurchaseOptionScenario {
  id: 'pay_now' | 'installment_0pct' | 'save_and_wait';
  label: string;
  upfrontVnd: number;
  monthlyPaymentVnd: number;
  months: number;
  totalCostVnd: number;
  conversionFeeVnd: number;
  effectiveAprPct: number;
  postPurchaseSafeToSpendVnd: number;
  goalDelayDays: number;
  recommended: boolean;
  note: string;
}

export interface Tier3TcoBreakdown {
  listPriceVnd: number;
  rollingPriceVnd: number;
  estimatedMonthlyTcoVnd: number;
  loanPrincipalVnd: number;
  monthlyLoanPaymentVnd: number;
  projectedDtiPct: number;
  dtiSafe: boolean;
}

export interface PurchaseDecisionSimulation {
  tier: PurchaseTier;
  itemTitle: string;
  priceVnd: number;
  netPriceVnd: number;
  affordabilityScore: number;
  verdictLabel: string;
  verdictTone: 'positive' | 'warning' | 'risk';
  scoreBreakdown: {
    liquidityPts: number;
    budgetPts: number;
    dtiPts: number;
    goalDelayPts: number;
  };
  safeToSpendBeforeVnd: number;
  safeToSpendAfterVnd: number;
  monthlyIncomeVnd: number;
  goalDelayDays: number;
  installmentMonths: number;
  downPaymentPct: number;
  conversionFeePct: number;
  options: PurchaseOptionScenario[];
  tco?: Tier3TcoBreakdown;
  bestPerk: BestPerkRecommendation;
  disclaimer: string;
}

export interface ShoppingDecisionPayload {
  query: string;
  budgetCapVnd: number | null;
  tier: PurchaseTier;
  tierLabel: string;
  products: ShoppingProductOption[];
  selectedProductId: string;
  simulation: PurchaseDecisionSimulation;
}

const DEFAULT_PAYMENT_PERKS: readonly PaymentPerkRule[] = [
  {
    id: 'perk-momo-tmdt',
    providerName: 'Ví MoMo',
    title: 'Hoàn tiền / Voucher MoMo 3% đơn mua sắm & dịch vụ',
    categoryScope: 'Mua sắm',
    cashbackRate: 0.03,
    maxDiscountVnd: 150_000,
    minSpendVnd: 200_000,
  },
  {
    id: 'perk-tpbank-tech',
    providerName: 'Thẻ tín dụng Cashback 5%',
    title: 'Hoàn tiền 5% TMĐT & Điện tử (tối đa 300k)',
    categoryScope: 'Mua sắm',
    cashbackRate: 0.05,
    maxDiscountVnd: 300_000,
    minSpendVnd: 500_000,
  },
  {
    id: 'perk-travel-card',
    providerName: 'Thẻ Du lịch 4%',
    title: 'Hoàn tiền 4% Vé máy bay & Khách sạn (tối đa 500k)',
    categoryScope: 'Giải trí',
    cashbackRate: 0.04,
    maxDiscountVnd: 500_000,
    minSpendVnd: 1_000_000,
  },
];

const foldText = (s: string): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

const fmtVnd = (n: number): string => `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;

export function tierDisplayLabel(tier: PurchaseTier): string {
  if (tier === 'tier3_major_asset') return 'Tier 3 — Tài sản lớn (> 50 triệu)';
  if (tier === 'tier2_lifestyle_travel') return 'Tier 2 — Thiết bị & Du lịch (5–50 triệu)';
  return 'Tier 1 — Tiêu dùng & TMĐT (< 5 triệu)';
}

/**
 * Compares current price against 90-day price history to flag real deals vs inflated fake sales ("Sale Ảo").
 */
export function analyzePriceSignal(
  currentPriceVnd: number,
  priceHistory90d: readonly number[],
): PriceSignalAnalysis {
  const history = priceHistory90d.filter((x) => Number.isFinite(x) && x > 0);
  // Sản phẩm tìm trên mạng (Google Search, Tiki) chỉ có giá hiện tại: một mốc giá thì không so được với chính nó.
  if (history.length < 2) {
    return {
      verdict: 'fair_price',
      label: 'Chưa có lịch sử giá',
      currentPriceVnd,
      median90dVnd: currentPriceVnd,
      min90dVnd: currentPriceVnd,
      deltaVsMedianPct: 0,
      recommendation: 'Mới có giá hiện tại, chưa đủ dữ liệu 90 ngày để kết luận Sale xịn hay Sale ảo. Lưu Wishlist để FinWeave canh giá giúp bạn.',
    };
  }
  const series = [...history].sort((a, b) => a - b);
  const min90dVnd = series[0];
  const midIdx = Math.floor(series.length / 2);
  const median90dVnd =
    series.length % 2 === 1 ? series[midIdx] : Math.round((series[midIdx - 1] + series[midIdx]) / 2);
  const p25Idx = Math.max(0, Math.floor((series.length - 1) * 0.25));
  const p25 = series[p25Idx];
  const deltaVsMedianPct =
    median90dVnd > 0 ? Math.round(((currentPriceVnd - median90dVnd) / median90dVnd) * 1000) / 10 : 0;

  if (currentPriceVnd <= p25 || deltaVsMedianPct <= -6) {
    return {
      verdict: 'great_deal_buy_now',
      label: 'Sale xịn — Mua ngay',
      currentPriceVnd,
      median90dVnd,
      min90dVnd,
      deltaVsMedianPct,
      recommendation: `Giá thấp hơn ${Math.abs(deltaVsMedianPct)}% so với trung vị 90 ngày (${fmtVnd(median90dVnd)}). Đáng cân nhắc mua ở vùng đáy.`,
    };
  }
  if (deltaVsMedianPct >= 10) {
    return {
      verdict: 'overpriced_wait',
      label: 'Giá cao / Sale ảo — Nên đợi',
      currentPriceVnd,
      median90dVnd,
      min90dVnd,
      deltaVsMedianPct,
      recommendation: `Đang cao hơn trung vị 90 ngày +${deltaVsMedianPct}% (${fmtVnd(median90dVnd)}). Nên lưu Wishlist canh đợt sale kế tiếp.`,
    };
  }
  return {
    verdict: 'fair_price',
    label: 'Giá hợp lý',
    currentPriceVnd,
    median90dVnd,
    min90dVnd,
    deltaVsMedianPct,
    recommendation: `Giá sát mặt bằng 90 ngày (${fmtVnd(median90dVnd)}, đáy ${fmtVnd(min90dVnd)}).`,
  };
}

/**
 * Picks the payment method (card / MoMo wallet) giving the highest net cashback/discount.
 */
export function pickBestPaymentPerk(
  priceVnd: number,
  category: string,
  customPerks: readonly PaymentPerkRule[] = [],
): BestPerkRecommendation {
  const catFold = foldText(category);
  const rules = [...customPerks, ...DEFAULT_PAYMENT_PERKS];
  let best: BestPerkRecommendation = {
    providerName: 'Thanh toán trực tiếp',
    title: 'Chưa có ưu đãi hoàn tiền phù hợp',
    estimatedSavingVnd: 0,
    netPriceVnd: priceVnd,
  };
  for (const r of rules) {
    if (priceVnd < r.minSpendVnd) continue;
    const scopeFold = foldText(r.categoryScope);
    const scopeMatch =
      scopeFold === 'all' ||
      catFold.includes(scopeFold) ||
      (scopeFold === 'giai tri' && /\b(du lich|ve|khach san)\b/.test(catFold)) ||
      (scopeFold === 'mua sam' && /\b(mua sam|dien tu|thoi trang|tai nghe|gia dung)\b/.test(catFold));
    const multiplier = scopeMatch ? 1 : 0.4;
    const rawSaving = Math.round(priceVnd * r.cashbackRate * multiplier);
    const saving = Math.min(rawSaving, r.maxDiscountVnd > 0 ? r.maxDiscountVnd : rawSaving);
    if (saving > best.estimatedSavingVnd) {
      best = {
        providerName: r.providerName,
        title: r.title,
        estimatedSavingVnd: saving,
        netPriceVnd: Math.max(0, priceVnd - saving),
      };
    }
  }
  return best;
}

function estimateMonthlyIncome(factsOrStore: any, asOfDate: string): number {
  const currentMonth = asOfDate.slice(0, 7);
  const budgets = factsOrStore?.budgets ?? factsOrStore?.monthlyBudgets ?? [];
  const activeBudget = budgets.find((b: any) => (b.payload?.month ?? b.month) === currentMonth);
  const budgetInc = Number(activeBudget?.payload?.income ?? activeBudget?.income ?? 0);
  if (budgetInc > 0) return budgetInc;

  const monthlyIncome = new Map<string, number>();
  for (const raw of factsOrStore?.events ?? []) {
    const p = raw.payload ?? raw;
    if ((p.posting ?? 'posted') !== 'posted' || p.kind !== 'income' || p.reversalOf) continue;
    const d = String(p.date ?? '');
    if (d.length < 7) continue;
    const m = d.slice(0, 7);
    monthlyIncome.set(m, (monthlyIncome.get(m) ?? 0) + Number(p.amount?.value ?? p.amount ?? 0));
  }
  if (monthlyIncome.size === 0) return 20_000_000;
  return Math.max(...monthlyIncome.values());
}

function categoryRemainingBudget(factsOrStore: any, asOfDate: string, category: string): number | null {
  const currentMonth = asOfDate.slice(0, 7);
  const budgets = factsOrStore?.budgets ?? factsOrStore?.monthlyBudgets ?? [];
  const activeBudget = budgets.find((b: any) => (b.payload?.month ?? b.month) === currentMonth);
  const bp = activeBudget?.payload ?? activeBudget;
  if (!bp || !Array.isArray(bp.categories)) return null;
  const catFold = foldText(category);
  const matched = bp.categories.find((c: any) => c?.category && foldText(c.category) === catFold);
  if (!matched) return null;
  const limit = Number(matched.amount ?? 0);
  if (limit <= 0) return null;
  let spent = 0;
  for (const raw of factsOrStore?.events ?? []) {
    const p = raw.payload ?? raw;
    if ((p.posting ?? 'posted') !== 'posted' || p.kind !== 'expense' || p.reversalOf) continue;
    const d = String(p.date ?? '');
    if (d.startsWith(currentMonth) && foldText(String(p.category ?? '')) === catFold) {
      spent += Number(p.amount?.value ?? p.amount ?? 0);
    }
  }
  return limit - spent;
}

/**
 * Deterministically simulates affordability (0-100), 3 payment strategies (Pay Now / 0% Installment / Save & Wait),
 * Plan & Aim goal delay, and Tier 3 TCO/DTI from real workspace ledger facts (Zero-Hallucination).
 */
export function simulatePurchaseDecision(
  factsOrStore: any,
  item: { title: string; priceVnd: number; category?: string; query?: string },
  options: {
    clockIso?: string;
    installmentMonths?: number;
    conversionFeePct?: number;
    downPaymentPct?: number;
    perks?: readonly PaymentPerkRule[];
  } = {},
): PurchaseDecisionSimulation {
  const clockIso = options.clockIso || factsOrStore?.clock || new Date().toISOString();
  const briefing = computeProactiveBriefing(factsOrStore, clockIso, factsOrStore?.__profile);
  const tier = classifyPurchaseTier(item.priceVnd, `${item.query ?? ''} ${item.title}`);
  const category = item.category || (tier === 'tier2_lifestyle_travel' ? 'Mua sắm' : 'Mua sắm');
  const bestPerk = pickBestPaymentPerk(item.priceVnd, category, options.perks);
  const netPriceVnd = bestPerk.netPriceVnd;

  const months = Math.max(3, Math.min(tier === 'tier3_major_asset' ? 60 : 24, Math.round(options.installmentMonths ?? (tier === 'tier3_major_asset' ? 48 : 6))));
  const conversionFeePct = Math.max(0, Math.min(12, Number(options.conversionFeePct ?? (tier === 'tier3_major_asset' ? 0 : 3.5))));
  const downPaymentPct = tier === 'tier3_major_asset' ? Math.max(10, Math.min(80, Number(options.downPaymentPct ?? 30))) : 0;

  const monthlyIncomeVnd = estimateMonthlyIncome(factsOrStore, briefing.asOfDate);
  const monthlyExpenseBaseline = Math.max(5_000_000, briefing.weightedDailyBurnVnd * 30);
  const monthlySurplusVnd = Math.max(1_000_000, monthlyIncomeVnd - monthlyExpenseBaseline);
  const dailySurplusVnd = Math.max(50_000, Math.round(monthlySurplusVnd / 30));

  const safeBefore = briefing.safeToSpendVnd;
  const upfrontInstallment =
    tier === 'tier3_major_asset' ? Math.round(item.priceVnd * (downPaymentPct / 100)) : 0;
  const feeVnd = Math.round(netPriceVnd * (conversionFeePct / 100));
  const financedPrincipal = tier === 'tier3_major_asset' ? Math.max(0, Math.round(item.priceVnd * 1.11) - upfrontInstallment) : netPriceVnd;

  const monthlyInstallmentVnd =
    tier === 'tier3_major_asset'
      ? Math.round(Math.abs(calcPmt(0.095 / 12, months, financedPrincipal)))
      : Math.round((netPriceVnd + feeVnd) / months);

  const effectiveAprPct =
    conversionFeePct > 0 && months > 0
      ? Math.round((((feeVnd / Math.max(1, netPriceVnd)) * (24 / (months + 1))) * 100) * 10) / 10
      : tier === 'tier3_major_asset'
        ? 9.5
        : 0;

  // Score calculation based on the upfront / monthly commitment
  const cashAfterPayNow = safeBefore - netPriceVnd;
  const emergencyBuffer = monthlyExpenseBaseline * 3;

  // 1. Liquidity score (35 pts)
  let liquidityPts = 0;
  if (cashAfterPayNow >= emergencyBuffer) liquidityPts = 35;
  else if (cashAfterPayNow >= monthlyExpenseBaseline) liquidityPts = 26;
  else if (cashAfterPayNow >= 0) liquidityPts = 16;
  else if (safeBefore - monthlyInstallmentVnd >= 0 && tier !== 'tier1_retail') liquidityPts = 10;

  // 2. Monthly Budget score (25 pts)
  let budgetPts = 20;
  const catRem = categoryRemainingBudget(factsOrStore, briefing.asOfDate, category);
  if (catRem !== null) {
    const spendNow = tier === 'tier1_retail' ? netPriceVnd : monthlyInstallmentVnd;
    if (catRem >= spendNow) budgetPts = 25;
    else if (catRem >= 0) budgetPts = 12;
    else budgetPts = 4;
  } else {
    const ratio = netPriceVnd / Math.max(1, safeBefore || monthlyIncomeVnd);
    budgetPts = ratio <= 0.1 ? 25 : ratio <= 0.35 ? 18 : ratio <= 0.8 ? 10 : 4;
  }

  // 3. DTI / monthly installment load score (20 pts)
  const monthlyTco = tier === 'tier3_major_asset' ? (item.priceVnd >= 150_000_000 ? 7_500_000 : 1_200_000) : 0;
  const totalNewMonthlyDebt = monthlyInstallmentVnd + monthlyTco;
  const projectedDtiPct = Math.round(((briefing.upcomingBills30dTotalVnd + totalNewMonthlyDebt) / Math.max(1, monthlyIncomeVnd)) * 1000) / 10;
  let dtiPts = 20;
  if (tier === 'tier1_retail' && netPriceVnd < safeBefore * 0.15) dtiPts = 20;
  else if (projectedDtiPct <= 25) dtiPts = 20;
  else if (projectedDtiPct <= 35) dtiPts = 14;
  else if (projectedDtiPct <= 45) dtiPts = 7;
  else dtiPts = 2;

  // 4. Plan & Aim Goal delay score (20 pts)
  const impactAmount = cashAfterPayNow >= 0 ? Math.min(netPriceVnd, safeBefore) : netPriceVnd;
  const goalDelayDays = Math.min(1800, Math.ceil(impactAmount / dailySurplusVnd));
  let goalDelayPts = 20;
  if (goalDelayDays <= 3) goalDelayPts = 20;
  else if (goalDelayDays <= 14) goalDelayPts = 15;
  else if (goalDelayDays <= 45) goalDelayPts = 9;
  else goalDelayPts = 3;

  const affordabilityScore = Math.max(0, Math.min(100, liquidityPts + budgetPts + dtiPts + goalDelayPts));
  const verdictTone: PurchaseDecisionSimulation['verdictTone'] =
    affordabilityScore >= 75 ? 'positive' : affordabilityScore >= 45 ? 'warning' : 'risk';
  const verdictLabel =
    affordabilityScore >= 75
      ? 'An toàn để mua ngay'
      : affordabilityScore >= 45
        ? 'Cân nhắc trả góp / giãn nhịp'
        : 'Rủi ro dòng tiền — Nên tiết kiệm đợi';

  // Wait duration so purchase keeps safeBefore intact without dipping into emergency fund
  const waitMonths = Math.max(1, Math.ceil(Math.max(0, netPriceVnd - Math.max(0, safeBefore * 0.25)) / monthlySurplusVnd));
  const payNowRecommended = affordabilityScore >= 75;
  const installmentRecommended = !payNowRecommended && affordabilityScore >= 45;
  const waitRecommended = !payNowRecommended && !installmentRecommended;

  const optionsMatrix: PurchaseOptionScenario[] = [
    {
      id: 'pay_now',
      label: 'Trả thẳng 100%',
      upfrontVnd: netPriceVnd,
      monthlyPaymentVnd: 0,
      months: 1,
      totalCostVnd: netPriceVnd,
      conversionFeeVnd: 0,
      effectiveAprPct: 0,
      postPurchaseSafeToSpendVnd: cashAfterPayNow,
      goalDelayDays,
      recommended: payNowRecommended,
      note:
        cashAfterPayNow >= 0
          ? `Sau mua còn ${fmtVnd(cashAfterPayNow)} Tiêu được (${bestPerk.providerName} tiết kiệm ${fmtVnd(bestPerk.estimatedSavingVnd)}).`
          : `Thiếu ${fmtVnd(Math.abs(cashAfterPayNow))} Tiêu được — sẽ ăn vào quỹ dự phòng/mục tiêu.`,
    },
    {
      id: 'installment_0pct',
      label:
        tier === 'tier3_major_asset'
          ? `Vay / Trả góp ${months} tháng (${downPaymentPct}% trả trước)`
          : conversionFeePct > 0
            ? `Trả góp 0% lãi · phí ${conversionFeePct}% (${months} tháng)`
            : `Trả góp 0% (${months} tháng)`,
      upfrontVnd: upfrontInstallment,
      monthlyPaymentVnd: monthlyInstallmentVnd,
      months,
      totalCostVnd: upfrontInstallment + monthlyInstallmentVnd * months,
      conversionFeeVnd: feeVnd,
      effectiveAprPct,
      postPurchaseSafeToSpendVnd: safeBefore - upfrontInstallment - monthlyInstallmentVnd,
      goalDelayDays: Math.max(1, Math.round(goalDelayDays / Math.max(2, months / 2))),
      recommended: installmentRecommended,
      note:
        conversionFeePct > 0
          ? `Phí chuyển đổi ${conversionFeePct}% = ${fmtVnd(feeVnd)} (lãi suất thực ~${effectiveAprPct}%/năm). Góp ${fmtVnd(monthlyInstallmentVnd)}/tháng.`
          : `Góp ${fmtVnd(monthlyInstallmentVnd)}/tháng (${months} kỳ), DTI dự kiến ${projectedDtiPct}%.`,
    },
    {
      id: 'save_and_wait',
      label: `Tiết kiệm đợi ${waitMonths} tháng`,
      upfrontVnd: 0,
      monthlyPaymentVnd: Math.round(netPriceVnd / waitMonths),
      months: waitMonths,
      totalCostVnd: netPriceVnd,
      conversionFeeVnd: 0,
      effectiveAprPct: 0,
      postPurchaseSafeToSpendVnd: safeBefore,
      goalDelayDays: 0,
      recommended: waitRecommended,
      note: `Tích lũy ${fmtVnd(Math.round(netPriceVnd / waitMonths))}/tháng vào mục tiêu Plan & Aim để mua không trễ hạn mục tiêu chính.`,
    },
  ];

  const tco: Tier3TcoBreakdown | undefined =
    tier === 'tier3_major_asset'
      ? {
          listPriceVnd: item.priceVnd,
          rollingPriceVnd: Math.round(item.priceVnd * 1.11),
          estimatedMonthlyTcoVnd: monthlyTco,
          loanPrincipalVnd: financedPrincipal,
          monthlyLoanPaymentVnd: monthlyInstallmentVnd,
          projectedDtiPct,
          dtiSafe: projectedDtiPct <= 35,
        }
      : undefined;

  return {
    tier,
    itemTitle: item.title,
    priceVnd: item.priceVnd,
    netPriceVnd,
    affordabilityScore,
    verdictLabel,
    verdictTone,
    scoreBreakdown: { liquidityPts, budgetPts, dtiPts, goalDelayPts },
    safeToSpendBeforeVnd: safeBefore,
    safeToSpendAfterVnd: cashAfterPayNow,
    monthlyIncomeVnd,
    goalDelayDays,
    installmentMonths: months,
    downPaymentPct,
    conversionFeePct,
    options: optionsMatrix,
    tco,
    bestPerk,
    disclaimer:
      tier === 'tier3_major_asset'
        ? 'Phân tích TCO & DTI tham chiếu khách quan theo sổ cái thật; FinWeave không ký hợp đồng tín dụng hay giao dịch hộ.'
        : 'Giá tham chiếu thời điểm tra cứu; luôn kiểm tra điều kiện bảo hành và phí chuyển đổi thực tế trước khi thanh toán.',
  };
}

/**
 * Extracts an explicit VND budget ceiling from queries/step edits like "dưới 2,5 triệu", "tối đa 4tr", "< 900k".
 */
const UNIT_MULTIPLIER = (unit: string): number =>
  unit === 'ty' || unit === 'ti' ? 1_000_000_000 : unit === 'trieu' || unit === 'tr' || unit === 'cu' ? 1_000_000 : 1_000;

/**
 * Budget cap from a shopping question. Accepts "dưới 3 triệu", "tầm 800k", bare "3 triệu", "1tr5",
 * "2,5 triệu" and "12.000.000đ". With strict=true only keyword-led amounts ("dưới/khoảng/tầm …") count.
 */
export function extractBudgetCapVnd(text: string, opts: { strict?: boolean } = {}): number | null {
  const f = foldText(text);
  const keyword = '(?:duoi|toi\\s*da|khoang|tam|ngan\\s*sach|chi\\s*tim|gia|<|<=)\\s*';
  const unitRe = '(\\d+(?:[.,]\\d+)?)\\s*(ty|ti|trieu|tr|cu|k|nghin|ngan)(\\d)?\\b';
  const pick = (m: RegExpMatchArray | null): number | null => {
    if (!m) return null;
    let num = Number(m[1].replace(',', '.'));
    if (m[3] && (m[2] === 'tr' || m[2] === 'trieu' || m[2] === 'cu')) num += Number(m[3]) / 10; // 1tr5 = 1.5 triệu
    if (!Number.isFinite(num) || num <= 0) return null;
    return Math.round(num * UNIT_MULTIPLIER(m[2].toLowerCase()));
  };
  const keyed = pick(f.match(new RegExp(keyword + unitRe, 'i')));
  if (keyed) return keyed;
  const plainKeyed = f.match(/(?:duoi|toi\s*da|khoang|tam|<)\s*(\d{1,3}(?:[.,]\d{3})+)/i);
  if (plainKeyed) {
    const val = Number(plainKeyed[1].replace(/[.,]/g, ''));
    if (Number.isFinite(val) && val > 0) return val;
  }
  if (opts.strict) return null;
  const bare = pick(f.match(new RegExp(unitRe, 'i')));
  if (bare) return bare;
  const plainVnd = f.match(/(\d{1,3}(?:[.,]\d{3}){2,})\s*(?:d|vnd|dong)?\b/i);
  if (plainVnd) {
    const val = Number(plainVnd[1].replace(/[.,]/g, ''));
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  return null;
}

/**
 * Distinguishes shopping decision / product search prompts from ledger CRUD, SQL analytics & long-term Goal/Plan prompts.
 */
export function isShoppingDecisionQuery(question: string): boolean {
  const q = foldText(question);
  if (!q) return false;
  if (/\b(?:them|ghi\s*nhan|xoa|huy|sua)\s+(?:giao\s*dich|ngan\s*sach)\b/.test(q)) return false;
  if (/\b(?:lai\s*(?:suat\s*)?thuc|phi\s*chuyen\s*doi|apr|ear|irr)\b/.test(q)) return false;
  if (/\b(?:mua\s*nha|quy\s*du\s*phong|tra\s*no|doc\s*lap\s*tai\s*chinh)\b/.test(q)) return false;
  if (
    /\b(?:de\s*danh|tiet\s*kiem|tich\s*luy|lap\s*quy|gop\s*quy|muc\s*tieu)\b/.test(q) &&
    (/\btrong\s*\d+\s*(?:nam|thang)\b/.test(q) ||
      /\b(?:du\s*lich|mua\s*nha|mua\s*xe|hoc|cuoi|nghi\s*huu)\b/.test(q) ||
      !/\b(?:tim\s*giup|so\s*sanh\s*gia|dang\s*mua)\b/.test(q))
  ) {
    return false;
  }
  if (/\b(?:lap\s*ke\s*hoach|tao\s*plan|tao\s*aim|lo\s*trinh|ke\s*hoach)\b/.test(q) && !/\b(?:tai\s*nghe|ve\s*may\s*bay|du\s*lich|dien\s*thoai|laptop|ao\s*khoac|giay|o\s*to)\b/.test(q)) {
    return false;
  }
  const hasShoppingSignal =
    /\b(?:tim\s*giup|goi\s*y\s*mua|tu\s*van\s*mua|dang\s*mua\s*nhat|mua\s*noi\s*khong|du\s*tien\s*mua|co\s*nen\s*mua|lem\s*ngan\s*sach|sale\s*ao|so\s*sanh\s*gia|tra\s*gop\s*0%)\b/.test(
      q,
    ) ||
    (/\b(?:tai\s*nghe|ve\s*may\s*bay|khach\s*san|du\s*lich|laptop|macbook|iphone|ipad|ao\s*khoac|giay|tui\s*xach|o\s*to|xe\s*may)\b/.test(
      q,
    ) &&
      /\b(?:mua|tim|gia|khoang|duoi|trieu|ngan|ngan\s*sach|vi|tra\s*gop|nen|so\s*sanh)\b/.test(q));
  return hasShoppingSignal;
}

interface RawCatalogSeed {
  id: string;
  title: string;
  category: string;
  merchantName: string;
  priceVnd: number;
  sourceUrl: string;
  imageUrl?: string;
  originalPriceVnd?: number;
  discountRatePct?: number;
  ratingAverage?: number;
  reviewCount?: number;
  soldCount?: number;
  brandName?: string;
  pros: string[];
  cons: string[];
  priceHistory90d: number[];
}

export function buildCuratedShoppingCatalog(
  query: string,
  budgetCapVnd: number | null = null,
  customPerks: readonly PaymentPerkRule[] = [],
): ShoppingProductOption[] {
  const q = foldText(query);
  let pool: RawCatalogSeed[];

  if (/\b(?:o\s*to|xe\s*hoi|mazda|vinfast|toyota)\b/.test(q)) {
    pool = [
      {
        id: 'car-vf5',
        title: 'VinFast VF 5 Plus (Kèm pin)',
        category: 'Mua sắm',
        merchantName: 'VinFast Auto',
        priceVnd: 540_000_000,
        sourceUrl: 'https://vinfastauto.com/vn_vi/vf-5',
        pros: ['Chi phí sạc điện thấp hơn xăng ~60%', 'Miễn lệ phí trước bạ xe điện'],
        cons: ['Không gian cốp sau vừa phải cho đi xa'],
        priceHistory90d: [548_000_000, 545_000_000, 540_000_000],
      },
      {
        id: 'car-cx5',
        title: 'Mazda CX-5 2.0 Deluxe',
        category: 'Mua sắm',
        merchantName: 'Mazda Việt Nam',
        priceVnd: 749_000_000,
        sourceUrl: 'https://mazdamotors.vn/san-pham/mazda-cx-5',
        pros: ['Giữ giá tốt, chi phí bảo dưỡng phổ thông', 'Thiết kế và trang bị an toàn đầy đủ'],
        cons: ['Giá lăn bánh + bảo hiểm thân vỏ cần thêm ~11%'],
        priceHistory90d: [759_000_000, 749_000_000, 749_000_000],
      },
      {
        id: 'car-yaris',
        title: 'Toyota Yaris Cross Xăng',
        category: 'Mua sắm',
        merchantName: 'Toyota Việt Nam',
        priceVnd: 650_000_000,
        sourceUrl: 'https://www.toyota.com.vn/yaris-cross',
        pros: ['Tiết kiệm nhiên liệu (~5.9L/100km)', 'Độ bền và thanh khoản cao'],
        cons: ['Cách âm gầm ở tốc độ cao mức khá'],
        priceHistory90d: [665_000_000, 655_000_000, 650_000_000],
      },
    ];
  } else if (/\b(?:ve\s*may\s*bay|du\s*lich|khach\s*san|phu\s*quoc|da\s*nang)\b/.test(q)) {
    pool = [
      {
        id: 'fly-vna',
        title: 'Combo Vé khứ hồi Vietnam Airlines + 2N1Đ Khách sạn 4*',
        category: 'Giải trí',
        merchantName: 'Traveloka VN',
        priceVnd: 4_450_000,
        sourceUrl: 'https://www.traveloka.com/vi-vn/flight',
        pros: ['Bao gồm 23kg hành lý ký gửi, giờ bay đẹp', 'Đặt trước 21–45 ngày giữ vùng giá đáy 90 ngày'],
        cons: ['Phụ thu cuối tuần cao hơn ngày thường ~18%'],
        priceHistory90d: [5_100_000, 4_850_000, 4_600_000, 4_450_000],
      },
      {
        id: 'fly-vj',
        title: 'Vé máy bay khứ hồi Vietjet Air (Eco)',
        category: 'Giải trí',
        merchantName: 'Vietjet Air',
        priceVnd: 2_390_000,
        sourceUrl: 'https://www.vietjetair.com/vi',
        pros: ['Giá vé cơ bản rẻ nhất, phù hợp ngân sách < 2,5 triệu', 'Nhiều khung giờ bay trong ngày'],
        cons: ['Chưa gồm hành lý ký gửi & có thể delay nhẹ'],
        priceHistory90d: [2_650_000, 2_500_000, 2_390_000],
      },
      {
        id: 'fly-bamboo',
        title: 'Vé khứ hồi Bamboo Airways + Phòng Boutique',
        category: 'Giải trí',
        merchantName: 'Traveloka VN',
        priceVnd: 3_680_000,
        sourceUrl: 'https://www.traveloka.com/vi-vn/packages',
        pros: ['Tỷ lệ đúng giờ tốt, dịch vụ ổn', 'Cân bằng giữa giá vé và trải nghiệm'],
        cons: ['Tần suất chuyến ít hơn ngày thấp điểm'],
        priceHistory90d: [3_500_000, 3_600_000, 3_680_000],
      },
    ];
  } else if (/\b(?:ao\s*khoac|quan\s*ao|giay|thoi\s*trang|gia\s*dung|uniqlo|adidas|nike)\b/.test(q)) {
    pool = [
      {
        id: 'ret-uniqlo',
        title: 'Áo khoác chống nắng & gió Uniqlo Pocketable',
        category: 'Mua sắm',
        merchantName: 'Uniqlo Việt Nam',
        priceVnd: 784_000,
        sourceUrl: 'https://www.uniqlo.com/vn/vi/',
        pros: ['Gọn nhẹ, chống tia UV & trượt nước tốt', 'Đang giảm từ giá gốc 980k (đáy 90 ngày)'],
        cons: ['Ít túi khóa kéo bên trong'],
        priceHistory90d: [980_000, 980_000, 890_000, 784_000],
      },
      {
        id: 'ret-shoe',
        title: 'Giày chạy bộ Adidas Duramo SL',
        category: 'Mua sắm',
        merchantName: 'Adidas Official Shopee Mall',
        priceVnd: 1_290_000,
        sourceUrl: 'https://shopee.vn/search?keyword=adidas%20duramo',
        pros: ['Đệm Lightmotion êm cho đi bộ & chạy bộ hằng ngày', 'Áp được voucher MoMo + freeship'],
        cons: ['Giá đang nhỉnh hơn đợt sale ngày đôi ~12%'],
        priceHistory90d: [1_090_000, 1_150_000, 1_290_000],
      },
      {
        id: 'ret-canifa',
        title: 'Áo khoác gió 2 lớp Canifa Casual',
        category: 'Mua sắm',
        merchantName: 'Canifa Official',
        priceVnd: 549_000,
        sourceUrl: 'https://canifa.com/',
        pros: ['Mức giá dễ chịu, bảo hành đổi size 30 ngày', 'Không gây áp lực ngân sách Mua sắm tháng'],
        cons: ['Khả năng cản mưa rào nhẹ ở mức cơ bản'],
        priceHistory90d: [649_000, 599_000, 549_000],
      },
    ];
  } else if (/\b(?:iphone|samsung|galaxy|macbook|laptop|ipad|dien\s*thoai|smartphone)\b/.test(q)) {
    const isLaptop = /\b(?:macbook|laptop)\b/.test(q);
    pool = isLaptop
      ? [
          {
            id: 'tech-mb-air-m3',
            title: 'MacBook Air M3 13" 16GB/256GB Chính hãng VN/A',
            category: 'Mua sắm',
            merchantName: 'CellphoneS',
            priceVnd: 26_990_000,
            sourceUrl: 'https://cellphones.com.vn/laptop-apple-macbook-air-13-inch-m3.html',
            pros: ['Pin 15-18h làm việc cả ngày, chip M3 mát mẻ', 'Đang giảm -10% so với trung vị 90 ngày'],
            cons: ['Chỉ có 2 cổng Thunderbolt ở cạnh trái'],
            priceHistory90d: [29_990_000, 28_490_000, 26_990_000],
          },
          {
            id: 'tech-asus-zenbook',
            title: 'ASUS Zenbook 14 OLED (Ultra 5 / 16GB / 512GB)',
            category: 'Mua sắm',
            merchantName: 'Hoàng Hà Mobile',
            priceVnd: 22_490_000,
            sourceUrl: 'https://hoanghamobile.com/laptop/asus-zenbook-14-oled',
            pros: ['Màn hình OLED 120Hz rực rỡ, đủ cổng USB-A & HDMI', 'Tiết kiệm hơn 4,5 triệu cho quỹ dự phòng'],
            cons: ['Thời lượng pin thực tế ~8–9h (ít hơn MacBook)'],
            priceHistory90d: [24_990_000, 23_490_000, 22_490_000],
          },
          {
            id: 'tech-lenovo-ideapad',
            title: 'Lenovo IdeaPad Slim 5 (Ryzen 5 / 16GB / 512GB)',
            category: 'Mua sắm',
            merchantName: 'Thế Giới Di Động',
            priceVnd: 15_990_000,
            sourceUrl: 'https://www.thegioididong.com/laptop/lenovo-ideapad-slim-5',
            pros: ['Hiệu năng/giá tốt nhất dưới 16 triệu', 'Ít ảnh hưởng tiến độ Plan & Aim nhất'],
            cons: ['Trọng lượng 1.46kg nặng hơn dòng Ultrabook cao cấp'],
            priceHistory90d: [16_990_000, 16_490_000, 15_990_000],
          },
        ]
      : [
          {
            id: 'phone-ip16',
            title: 'iPhone 16 128GB Chính hãng VN/A',
            category: 'Mua sắm',
            merchantName: 'CellphoneS',
            priceVnd: 21_490_000,
            sourceUrl: 'https://cellphones.com.vn/iphone-16.html',
            pros: ['Chip A18, nút Camera Control mới, hỗ trợ iOS dài lâu 5 năm', 'Đang giảm so với giá niêm yết 22,99 triệu'],
            cons: ['Màn hình tần số quét 60Hz'],
            priceHistory90d: [22_990_000, 22_290_000, 21_490_000],
          },
          {
            id: 'phone-ip15',
            title: 'iPhone 15 128GB Chính hãng VN/A (Tiết kiệm tối ưu)',
            category: 'Mua sắm',
            merchantName: 'Hoàng Hà Mobile',
            priceVnd: 18_490_000,
            sourceUrl: 'https://hoanghamobile.com/dien-thoai/iphone-15-128gb-chinh-hang-vn-a',
            pros: ['USB-C, Dynamic Island, hiệu năng rất mượt', 'Dư ~3 triệu so với iPhone 16 để bảo toàn Tiêu được'],
            cons: ['Không hỗ trợ bộ Apple Intelligence bản mới nhất'],
            priceHistory90d: [19_990_000, 19_290_000, 18_490_000],
          },
          {
            id: 'phone-s24-fe',
            title: 'Samsung Galaxy S24 FE 5G Chính hãng',
            category: 'Mua sắm',
            merchantName: 'Thế Giới Di Động',
            priceVnd: 14_490_000,
            sourceUrl: 'https://www.thegioididong.com/dtdd/samsung-galaxy-s24-fe-5g',
            pros: ['Màn hình AMOLED 120Hz, sạc nhanh + Galaxy AI tiếng Việt', 'Giá mềm hơn ~7 triệu so với phân khúc flagship'],
            cons: ['Viền màn hình hơi dày hơn dòng S24 tiêu chuẩn'],
            priceHistory90d: [16_990_000, 15_490_000, 14_490_000],
          },
        ];
  } else if (/\b(?:tu\s*lanh|may\s*giat|dieu\s*hoa|may\s*lanh|robot\s*hut\s*bui|tivi|tv)\b/.test(q)) {
    pool = [
      {
        id: 'home-panasonic-fridge',
        title: 'Tủ lạnh Panasonic Inverter 325L (Tiết kiệm điện 5 sao)',
        category: 'Mua sắm',
        merchantName: 'Điện Máy Xanh',
        priceVnd: 11_490_000,
        sourceUrl: 'https://www.dienmayxanh.com/tu-lanh/panasonic-nr-bv361bpvn',
        pros: ['Ngăn đông mềm -3°C Prime Fresh, tiết kiệm điện Inverter', 'Đang giảm -12% so với trung vị 90 ngày'],
        cons: ['Không có vòi lấy nước bên ngoài'],
        priceHistory90d: [13_290_000, 12_690_000, 11_490_000],
      },
      {
        id: 'home-lg-inverter',
        title: 'Tủ lạnh / Thiết bị LG Inverter Linear Cooling 315L',
        category: 'Mua sắm',
        merchantName: 'Nguyễn Kim Official',
        priceVnd: 9_890_000,
        sourceUrl: 'https://www.nguyenkim.com/tu-lanh/',
        pros: ['Làm lạnh đa chiều ổn định, bảo hành máy nén 10 năm', 'Mức giá dưới 10 triệu bảo vệ Tiêu được tháng'],
        cons: ['Ngăn rau dung tích ở mức trung bình'],
        priceHistory90d: [10_990_000, 10_490_000, 9_890_000],
      },
      {
        id: 'home-aqua-eco',
        title: 'Tủ lạnh Aqua Inverter 283L Eco',
        category: 'Mua sắm',
        merchantName: 'Điện Máy Chợ Lớn',
        priceVnd: 7_490_000,
        sourceUrl: 'https://dienmaycholon.vn/tu-lanh',
        pros: ['Chi phí đầu tư ban đầu thấp nhất, phù hợp gia đình 2-3 người', 'Không làm trễ tiến độ Goal dài hạn'],
        cons: ['Ít tính năng khử mùi cao cấp hơn dòng Nhật'],
        priceHistory90d: [8_190_000, 7_890_000, 7_490_000],
      },
    ];
  } else if (/\b(?:tai\s*nghe|headphone|airpods|sony\s*wh|bose|jbl|soundcore|marshall|chong\s*on)\b/.test(q)) {
    pool = [
      {
        id: 'anc-sony-ult',
        title: 'Sony WH-ULT900N Chống ồn ANC',
        category: 'Mua sắm',
        merchantName: 'CellphoneS',
        priceVnd: 3_890_000,
        sourceUrl: 'https://cellphones.com.vn/tai-nghe-chup-tai-sony-ult-wear.html',
        pros: ['Chống ồn chủ động tốt hàng đầu tầm 4 triệu, pin 30h', 'Đang giảm sâu -13% so với trung vị 90 ngày (Sale xịn)'],
        cons: ['Hộp đựng hơi lớn khi bỏ balo nhỏ'],
        priceHistory90d: [4_490_000, 4_490_000, 4_290_000, 3_890_000],
      },
      {
        id: 'anc-bose-qc',
        title: 'Bose QuietComfort SC Wireless',
        category: 'Mua sắm',
        merchantName: 'Mai Nguyên Official',
        priceVnd: 4_590_000,
        sourceUrl: 'https://www.mainguyen.vn/search?q=bose+quietcomfort',
        pros: ['Đeo êm nhất cho làm việc nhiều giờ, ANC tự nhiên', 'Kết nối đa điểm mượt laptop + điện thoại'],
        cons: ['Giá đang cao hơn trung vị 90 ngày (+11% — nên đợi sale)'],
        priceHistory90d: [3_990_000, 4_150_000, 4_190_000, 4_590_000],
      },
      {
        id: 'anc-sony-ch720',
        title: 'Sony WH-CH720N Chống ồn ANC nhẹ 192g',
        category: 'Mua sắm',
        merchantName: 'Hoàng Hà Mobile',
        priceVnd: 2_290_000,
        sourceUrl: 'https://hoanghamobile.com/tai-nghe/tai-nghe-chup-tai-sony-wh-ch720n-chinh-hang',
        pros: ['Chip V1 chống ồn tốt nhất phân khúc dưới 2,5 triệu', 'Pin tới 35h, siêu nhẹ giữ nguyên mục tiêu Plan & Aim'],
        cons: ['Không gập gọn khớp bản lề được'],
        priceHistory90d: [2_690_000, 2_590_000, 2_450_000, 2_290_000],
      },
      {
        id: 'anc-soundcore-l4nc',
        title: 'Anker Soundcore Liberty 4 NC',
        category: 'Mua sắm',
        merchantName: 'Anker Flagship Shopee Mall',
        priceVnd: 1_890_000,
        sourceUrl: 'https://shopee.vn/search?keyword=soundcore%20liberty%204%20nc',
        pros: ['In-ear nhỏ gọn, chống ồn Adaptive ANC 2.0, sạc không dây', 'Dư hơn 2 triệu so với ngưỡng 4M để giữ quỹ dự phòng'],
        cons: ['Micro gọi ngoài gió lớn ở mức khá'],
        priceHistory90d: [2_190_000, 1_990_000, 1_890_000],
      },
      {
        id: 'anc-jbl-670nc',
        title: 'JBL Live 670NC True Adaptive ANC',
        category: 'Mua sắm',
        merchantName: 'CellphoneS',
        priceVnd: 2_450_000,
        sourceUrl: 'https://cellphones.com.vn/tai-nghe-chup-tai-jbl-live-670nc.html',
        pros: ['Pin kỷ lục 50h bật ANC, gập gọn tiện di chuyển', 'Chất âm sôi động, hỗ trợ sạc nhanh 5 phút dùng 4h'],
        cons: ['Đệm tai ôm hơi chặt với người đầu lớn'],
        priceHistory90d: [2_690_000, 2_590_000, 2_450_000],
      },
    ];
  } else {
    // Dynamic query-aware fallback for ANY arbitrary item (e.g. ghế công thái học, sữa cho bé, máy lọc không khí)
    const cleanedSubject = query
      .replace(/^(?:tìm\s*giúp|gợi\s*ý|tư\s*vấn|so\s*sánh\s*giá|có\s*nên|nên|muốn|cần)\s+/gi, '')
      .replace(/\b(?:mua|tìm|giá|khoảng|tầm|dưới|tối\s*đa)\b/gi, ' ')
      .replace(/\d+(?:[.,]\d+)?\s*(?:tỷ|tỉ|triệu|tr|k|nghìn|ngàn|đồng|vnd|đ)\b/gi, ' ')
      .replace(/\b(?:đáng\s*mua\s*nhất|nổi\s*bật|trả\s*góp|0%|bằng\s*ví|không|nhé|ạ)\b/gi, ' ')
      .replace(/[?!.,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60) || 'Sản phẩm theo nhu cầu';
    const anchorPrice = budgetCapVnd && budgetCapVnd > 0
      ? budgetCapVnd
      : extractBudgetCapVnd(query) ?? 2_000_000;
    const encodedKw = encodeURIComponent(cleanedSubject);
    const fmt = (n: number) => `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;
    const estimateNote = 'Đây là khoảng giá tham khảo theo ngân sách bạn nêu, chưa phải một sản phẩm cụ thể — mở link để xem hàng thật.';
    const tierPrice = (k: number) => Math.max(50_000, Math.round((anchorPrice * k) / 1000) * 1000);
    pool = [
      {
        id: 'dyn-balanced',
        title: `${cleanedSubject} · tầm ${fmt(tierPrice(0.9))}`,
        category: 'Mua sắm',
        merchantName: 'Tìm trên Tiki',
        priceVnd: tierPrice(0.9),
        sourceUrl: `https://tiki.vn/search?q=${encodedKw}`,
        pros: ['Thấp hơn trần ngân sách khoảng 10%'],
        cons: [estimateNote],
        priceHistory90d: [tierPrice(0.9)],
      },
      {
        id: 'dyn-value',
        title: `${cleanedSubject} · tầm ${fmt(tierPrice(0.65))}`,
        category: 'Mua sắm',
        merchantName: 'Tìm trên Shopee',
        priceVnd: tierPrice(0.65),
        sourceUrl: `https://shopee.vn/search?keyword=${encodedKw}`,
        pros: ['Tiết kiệm khoảng 35% so với ngân sách, giữ an toàn Tiêu được'],
        cons: [estimateNote],
        priceHistory90d: [tierPrice(0.65)],
      },
      {
        id: 'dyn-pro',
        title: `${cleanedSubject} · tầm ${fmt(tierPrice(1.15))}`,
        category: 'Mua sắm',
        merchantName: 'Tìm trên Google Shopping',
        priceVnd: tierPrice(1.15),
        sourceUrl: `https://www.google.com/search?tbm=shop&q=${encodedKw}`,
        pros: ['Phân khúc cao hơn, thường bảo hành dài hơn'],
        cons: ['Vượt ngân sách khoảng 15%', estimateNote],
        priceHistory90d: [tierPrice(1.15)],
      },
    ];
  }

  let selectedPool = pool;
  if (budgetCapVnd && budgetCapVnd > 0) {
    const withinBudget = pool.filter((p) => p.priceVnd <= budgetCapVnd);
    if (withinBudget.length >= 2) {
      selectedPool = withinBudget;
    } else if (withinBudget.length === 1) {
      selectedPool = withinBudget;
    } else {
      selectedPool = [...pool].sort((a, b) => a.priceVnd - b.priceVnd).slice(0, MAX_SHOPPING_PRODUCTS);
    }
  } else {
    selectedPool = pool.slice(0, MAX_SHOPPING_PRODUCTS);
  }

  return finalizeShoppingOptions(query, selectedPool, customPerks);
}

/** FR-SHOP-03: tối đa 10 thẻ sản phẩm mỗi lượt tư vấn (ít nhất 2 thì mới so sánh). */
export const MAX_SHOPPING_PRODUCTS = 10;

export interface GroundedProductSeed {
  title: string;
  priceVnd: number;
  merchantName: string;
  sourceUrl: string;
  imageUrl?: string;
  originalPriceVnd?: number;
  discountRatePct?: number;
  ratingAverage?: number;
  reviewCount?: number;
  soldCount?: number;
  brandName?: string;
  pros?: string[];
  cons?: string[];
}

export function finalizeShoppingOptions(
  query: string,
  seeds: readonly RawCatalogSeed[],
  customPerks: readonly PaymentPerkRule[] = [],
): ShoppingProductOption[] {
  return seeds.slice(0, MAX_SHOPPING_PRODUCTS).map((item) => ({
    ...item,
    tier: classifyPurchaseTier(item.priceVnd, `${query} ${item.title}`),
    priceSignal: analyzePriceSignal(item.priceVnd, item.priceHistory90d),
    bestPerk: pickBestPaymentPerk(item.priceVnd, item.category, customPerks),
  }));
}

/** Converts Gemini-grounded products into catalog options (no invented price history). */
export function groundedProductsToOptions(
  query: string,
  products: readonly GroundedProductSeed[],
  customPerks: readonly PaymentPerkRule[] = [],
): ShoppingProductOption[] {
  const seeds: RawCatalogSeed[] = products
    .filter((p) => p.title && Number.isFinite(p.priceVnd) && p.priceVnd >= 1000 && /^https:\/\//.test(p.sourceUrl))
    .slice(0, MAX_SHOPPING_PRODUCTS)
    .map((p, i) => ({
      id: `gnd-${i + 1}`,
      title: cleanProductTitle(p.title, 84),
      category: 'Mua sắm',
      merchantName: (p.merchantName || new URL(p.sourceUrl).hostname).slice(0, 80),
      priceVnd: Math.round(p.priceVnd),
      sourceUrl: p.sourceUrl.slice(0, 400),
      ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
      ...(p.originalPriceVnd && p.originalPriceVnd > p.priceVnd ? { originalPriceVnd: Math.round(p.originalPriceVnd) } : {}),
      ...(p.discountRatePct && p.discountRatePct > 0 ? { discountRatePct: Math.round(p.discountRatePct) } : {}),
      ...(p.ratingAverage && p.ratingAverage > 0 ? { ratingAverage: Math.round(p.ratingAverage * 10) / 10 } : {}),
      ...(typeof p.reviewCount === 'number' && p.reviewCount >= 0 ? { reviewCount: Math.round(p.reviewCount) } : {}),
      ...(typeof p.soldCount === 'number' && p.soldCount >= 0 ? { soldCount: Math.round(p.soldCount) } : {}),
      ...(p.brandName ? { brandName: p.brandName.slice(0, 60) } : {}),
      pros: (p.pros ?? []).slice(0, 2).map((x) => String(x).slice(0, 160)),
      cons: (p.cons ?? []).slice(0, 1).map((x) => String(x).slice(0, 160)),
      priceHistory90d: [Math.round(p.priceVnd)],
    }));
  return finalizeShoppingOptions(query, seeds, customPerks);
}

/**
 * Parses both monthly spending cap and per-transaction Passkey step-up limit from Vietnamese NL requests
 * like "Cấp hạn mức 3 triệu/tháng để AI tự thanh toán tiền điện EVN, tối đa 1.5 triệu/lần".
 */
export function parseAgentWalletCapsFromText(text: string): {
  monthlyCapVnd: number | null;
  maxSingleTxVnd: number | null;
} {
  const f = foldText(text);
  const parsePart = (numStr: string, unitStr: string): number | null => {
    const cleanNum = /^\d{1,3}(?:\.\d{3})+$/.test(numStr)
      ? Number(numStr.replace(/\./g, ''))
      : Number(numStr.replace(',', '.'));
    if (!Number.isFinite(cleanNum) || cleanNum <= 0) return null;
    const u = unitStr.toLowerCase();
    const mul =
      u === 'ty' || u === 'ti'
        ? 1_000_000_000
        : u === 'trieu' || u === 'tr'
          ? 1_000_000
          : u === 'k' || u === 'nghin' || u === 'ngan'
            ? 1_000
            : 1;
    return Math.round(cleanNum * mul);
  };

  let maxSingleTxVnd: number | null = null;
  const perTxExplicit = f.match(
    /(?:moi\s*giao\s*dich|moi\s*lan|1\s*lan)[^0-9]{0,18}(\d+(?:[.,]\d+)?)\s*(ty|ti|trieu|tr|k|nghin|ngan|dong|vnd|d)\b/i,
  );
  if (perTxExplicit) {
    maxSingleTxVnd = parsePart(perTxExplicit[1], perTxExplicit[2]);
  } else {
    const perTxSlash = f.match(/(\d+(?:[.,]\d+)?)\s*(ty|ti|trieu|tr|k|nghin|ngan)\s*\/\s*(?:lan|gd|giao\s*dich)\b/i);
    if (perTxSlash) {
      maxSingleTxVnd = parsePart(perTxSlash[1], perTxSlash[2]);
    } else {
      const singleMatch = f.match(
        /(?:toi\s*da|khong\s*qua)[^0-9]{0,18}(\d+(?:[.,]\d+)?)\s*(ty|ti|trieu|tr|k|nghin|ngan|dong|vnd|d)(?!\s*(?:\/\s*thang|moi\s*thang|hang\s*thang))\b/i,
      );
      if (singleMatch) maxSingleTxVnd = parsePart(singleMatch[1], singleMatch[2]);
    }
  }

  let monthlyCapVnd: number | null = null;
  const monthlyMatch = f.match(
    /(?:han\s*muc(?:\s*thang)?|tran(?:\s*thang)?)[^0-9]{0,18}(\d+(?:[.,]\d+)?)\s*(ty|ti|trieu|tr|k|nghin|ngan|dong|vnd|d)\s*(?:\/\s*thang|moi\s*thang)?/i,
  );
  if (monthlyMatch) {
    monthlyCapVnd = parsePart(monthlyMatch[1], monthlyMatch[2]);
  } else {
    const perMonthSlash = f.match(/(\d+(?:[.,]\d+)?)\s*(ty|ti|trieu|tr|k|nghin|ngan)\s*\/\s*thang\b/i);
    if (perMonthSlash) monthlyCapVnd = parsePart(perMonthSlash[1], perMonthSlash[2]);
  }

  if (monthlyCapVnd && maxSingleTxVnd === null) {
    maxSingleTxVnd = Math.round(monthlyCapVnd * 0.6);
  }
  return { monthlyCapVnd, maxSingleTxVnd };
}
