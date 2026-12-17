import { normalizeMerchantName, type NeedTier } from './data-hygiene.ts';
import { computeSafeToSpend } from '../../../packages/domain/src/safe-to-spend.ts';

/** Danh mục thiết yếu để ước lượng E, giống finweave-web/src/domain/safe-to-spend.ts (glossary §3). */
const ESSENTIAL_CATEGORIES = ['ăn uống', 'đi lại', 'di chuyển'];

export interface UpcomingBillItem {
  id: string;
  merchant: string;
  category: string;
  expectedAmountVnd: number;
  lastPaidAmountVnd: number;
  lastPaidDate: string;
  dueDate: string;
  daysUntilDue: number;
  source: 'detected' | 'planned';
}

export interface PriceCreepAlert {
  merchant: string;
  category: string;
  previousMedianVnd: number;
  latestAmountVnd: number;
  increasePct: number;
  latestDate: string;
  summary: string;
}

export interface WeeklyRecapSummary {
  weekStart: string;
  weekEnd: string;
  thisWeekExpenseVnd: number;
  avg4WeekExpenseVnd: number;
  deltaPct: number | null;
  topCategoryThisWeek: string | null;
  topCategoryAmountVnd: number;
  summaryText: string;
}

export interface BudgetAlertItem {
  category: string;
  allocatedVnd: number;
  spentVnd: number;
  usedPct: number;
}

export interface FinanceCycleInsights {
  paydayOfMonth: number | null;
  defaultStatementDay: number | null;
  emergencyMonthsTarget: number;
  daysUntilPayday: number | null;
  statementDayAlert: string | null;
}

export interface ProactiveBriefingData {
  asOfDate: string;
  availableCashVnd: number;
  /** "Tiêu được" tới ngày nhận tiền (ADR-0021), có thể âm. */
  safeToSpendVnd: number;
  /** "Tiêu được hôm nay", "Còn sau hóa đơn", "Tiền rảnh": cùng hàm với Tổng quan. */
  safeToSpendTodayVnd: number;
  afterBillsVnd: number;
  freeMoneyVnd: number;
  /** Đã bỏ (ADR-0021: quỹ dự phòng là một mục tiêu); luôn 0, giữ để không vỡ client cũ. */
  emergencyReserveVnd: number;
  monthlyGoalAllocationVnd: number;
  upcomingBills7dTotalVnd: number;
  upcomingBills30dTotalVnd: number;
  weightedDailyBurnVnd: number;
  runwayDays: number;
  upcomingBills7d: UpcomingBillItem[];
  upcomingBills30d: UpcomingBillItem[];
  priceCreepAlerts: PriceCreepAlert[];
  weeklyRecap: WeeklyRecapSummary;
  budgetAlerts: BudgetAlertItem[];
  needTierBreakdown: Record<NeedTier, number>;
  suggestedPrompts: string[];
  cycleInsights?: FinanceCycleInsights;
}

/**
 * Unwraps FinWeave canonical Money JSONB (`{ value: "30000000", currency: "VND" }`)
 * as well as scalar numbers or strings into a finite number (defaults to 0).
 */
export function unwrapMoneyVnd(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const n = Number(val.trim());
    return Number.isFinite(n) ? n : 0;
  }
  if (val && typeof val === 'object' && 'value' in (val as Record<string, unknown>)) {
    return unwrapMoneyVnd((val as Record<string, unknown>).value);
  }
  return 0;
}

interface NormalizedEvent {
  id: string;
  date: string;
  kind: string;
  amountVnd: number;
  signedAmountVnd: number;
  accountId: string;
  toAccountId?: string;
  category: string;
  description: string;
}

function addDaysIso(iso: string, days: number): string {
  const ts = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(ts)) return iso.slice(0, 10);
  return new Date(ts + days * 86_400_000).toISOString().slice(0, 10);
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${toIso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 9999;
  return Math.round((b - a) / 86_400_000);
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function fmtVnd(n: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;
}

function normalizeLedgerShape(factsOrStore: any): {
  accounts: { id: string; openingVnd: number; archived: boolean }[];
  events: NormalizedEvent[];
  budgets: any[];
  goals: any[];
  plans: any[];
} {
  const accounts = (factsOrStore?.accounts ?? []).map((a: any) => {
    const p = a.payload ?? a;
    return {
      id: String(a.id),
      openingVnd: Number(p.openingBalance?.value ?? p.opening?.value ?? p.opening ?? 0),
      archived: Boolean(p.archived),
    };
  });

  const events: NormalizedEvent[] = [];
  for (const raw of factsOrStore?.events ?? []) {
    const p = raw.payload ?? raw;
    const posting = p.posting ?? 'posted';
    const isReversal = Boolean(p.reversalOf || raw.reversal);
    const desc = String(p.description ?? '');
    if (posting !== 'posted' || isReversal || p.kind === 'opening' || /^\[ĐÃ (?:XÓA|HỦY)\]/i.test(desc)) {
      continue;
    }
    const amtVnd = unwrapMoneyVnd(p.amount);
    const signedVnd =
      p.signed !== undefined && p.signed !== null ? unwrapMoneyVnd(p.signed) : amtVnd;
    events.push({
      id: String(raw.id),
      date: String(p.date ?? ''),
      kind: String(p.kind ?? 'expense'),
      amountVnd: amtVnd,
      signedAmountVnd: signedVnd,
      accountId: String(p.accountId ?? p.account ?? ''),
      toAccountId: p.toAccountId ?? p.to ?? undefined,
      category: String(p.category ?? 'Chưa phân loại'),
      description: desc,
    });
  }

  const budgets = factsOrStore?.budgets ?? factsOrStore?.monthlyBudgets ?? [];
  const goals = factsOrStore?.goals ?? [];
  const plans = factsOrStore?.plans ?? [];
  return { accounts, events, budgets, goals, plans };
}

export interface BriefingProfileOptions {
  paydayOfMonth?: number | null;
  defaultStatementDay?: number | null;
  emergencyMonthsTarget?: number | null;
}

function computeDaysUntilDom(asOfDate: string, dom: number): number {
  const [yy, mm, dd] = asOfDate.split('-').map(Number);
  const clamped = Math.min(28, Math.max(1, Math.round(dom)));
  if (clamped >= dd) {
    return clamped - dd;
  }
  const nextMonth = new Date(Date.UTC(yy, mm, clamped));
  return diffDaysIso(asOfDate, nextMonth.toISOString().slice(0, 10));
}

/** Ngày lịch theo giờ Việt Nam. Cắt chuỗi giờ UTC thì 0–7 giờ sáng ra ngày hôm trước, làm khoản vừa ghi bị coi là ngày tương lai. */
function vnCalendarDate(clockIso: string): string {
  const ms = Date.parse(clockIso || '');
  return new Date((Number.isFinite(ms) ? ms : Date.now()) + 7 * 3600_000).toISOString().slice(0, 10);
}

/**
 * Computes Safe-to-Spend, Runway, Recurring Bills, Subscription Price Creep alerts,
 * and AI Weekly Recap directly from canonical ledger facts/Store (Zero-Hallucination).
 */
export function computeProactiveBriefing(
  factsOrStore: any,
  clockIso: string,
  profileOpts?: BriefingProfileOptions,
): ProactiveBriefingData {
  const asOfDate = vnCalendarDate(clockIso);
  const currentMonth = asOfDate.slice(0, 7);
  const { accounts, events, budgets, goals, plans } = normalizeLedgerShape(factsOrStore);

  // 1. Exact available cash across non-archived accounts up to asOfDate
  const activeAccountIds = new Set(accounts.filter((a) => !a.archived).map((a) => a.id));
  let availableCashVnd = accounts.filter((a) => !a.archived).reduce((sum, a) => sum + a.openingVnd, 0);
  for (const e of events) {
    if (e.date > asOfDate) continue;
    const srcActive = activeAccountIds.has(e.accountId);
    const dstActive = e.toAccountId ? activeAccountIds.has(e.toAccountId) : false;
    if (e.kind === 'income' || e.kind === 'refund') {
      if (srcActive) availableCashVnd += e.amountVnd;
    } else if (e.kind === 'adjustment') {
      if (srcActive) availableCashVnd += e.signedAmountVnd;
    } else if (e.kind === 'expense' || e.kind === 'investment') {
      if (srcActive) availableCashVnd -= e.amountVnd;
    } else if (e.kind === 'transfer') {
      if (srcActive && !dstActive) availableCashVnd -= e.amountVnd;
      if (!srcActive && dstActive) availableCashVnd += e.amountVnd;
    }
  }
  availableCashVnd = Math.max(0, Math.round(availableCashVnd));

  // 2. Group expenses by canonical merchant to detect recurring bills & price creep
  const expenses = events
    .filter((e) => e.kind === 'expense' && e.amountVnd > 0 && e.date <= asOfDate)
    .sort((a, b) => a.date.localeCompare(b.date));

  const byMerchant = new Map<string, { items: NormalizedEvent[]; needTier: NeedTier }>();
  const needTierBreakdown: Record<NeedTier, number> = { needs: 0, wants: 0, unexpected: 0 };

  for (const e of expenses) {
    const norm = normalizeMerchantName(e.description);
    if (e.date.startsWith(currentMonth)) {
      needTierBreakdown[norm.needTier] += e.amountVnd;
    }
    const merchantKey = norm.matchedPattern ? norm.canonical : e.description.replace(/^\[#[^\]]+\]\s*/g, '').split('·')[0].trim();
    if (!merchantKey || merchantKey.length < 2) continue;
    const entry = byMerchant.get(merchantKey) ?? { items: [], needTier: norm.needTier };
    entry.items.push(e);
    byMerchant.set(merchantKey, entry);
  }

  const upcomingBills30d: UpcomingBillItem[] = [];
  const priceCreepAlerts: PriceCreepAlert[] = [];

  const foldBriefing = (s: string) =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  const BILL_OR_SUB_RE =
    /\b(?:hoa\s*don|nha\s*o|dich\s*vu\s*so|tien\s*dien|tien\s*nuoc|tien\s*nha|thue\s*nha|thue\s*can\s*ho|evn|dien\s*luc|vnpt|fpt|viettel|internet|wifi|netflix|spotify|icloud|youtube|google\s*one|apple|bao\s*hiem|tra\s*gop|hoc\s*phi|phi\s*quan\s*ly|gui\s*xe)\b/i;
  for (const [merchant, group] of byMerchant.entries()) {
    const list = group.items;
    if (list.length < 2) continue;
    const latest = list[list.length - 1];
    const sampleFold = foldBriefing(`${latest.category} ${latest.description} ${merchant}`);
    if (!BILL_OR_SUB_RE.test(sampleFold)) continue;
    const intervals: number[] = [];
    for (let i = 1; i < list.length; i++) {
      const gap = diffDaysIso(list[i - 1].date, list[i].date);
      if (gap > 0) intervals.push(gap);
    }
    const monthlyGaps = intervals.filter((g) => g >= 24 && g <= 36);
    if (monthlyGaps.length === 0) continue;

    const cycleDays = median(monthlyGaps);
    const last = list[list.length - 1];
    let predictedDue = addDaysIso(last.date, cycleDays);
    // Advance due date if a slightly delayed recurring cycle still falls ahead
    while (diffDaysIso(asOfDate, predictedDue) < -5) {
      predictedDue = addDaysIso(predictedDue, cycleDays);
    }
    const daysUntilDue = diffDaysIso(asOfDate, predictedDue);
    const recentAmounts = list.slice(-3).map((x) => x.amountVnd);
    const expectedAmountVnd = median(recentAmounts);

    if (daysUntilDue >= 0 && daysUntilDue <= 30) {
      upcomingBills30d.push({
        id: `bill_${merchant.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        merchant,
        category: last.category,
        expectedAmountVnd,
        lastPaidAmountVnd: last.amountVnd,
        lastPaidDate: last.date,
        dueDate: predictedDue,
        daysUntilDue,
        source: 'detected',
      });
    }

    // Detect Subscription Price Creep (>10% jump vs median of earlier occurrences)
    const earlier = list.slice(0, -1).map((x) => x.amountVnd);
    const priorMed = median(earlier);
    if (priorMed > 0 && last.amountVnd > priorMed * 1.1) {
      const increasePct = Math.round(((last.amountVnd - priorMed) / priorMed) * 1000) / 10;
      priceCreepAlerts.push({
        merchant,
        category: last.category,
        previousMedianVnd: priorMed,
        latestAmountVnd: last.amountVnd,
        increasePct,
        latestDate: last.date,
        summary: `${merchant} tăng ${String(increasePct).replace('.', ',')}% (từ ${fmtVnd(priorMed)} lên ${fmtVnd(last.amountVnd)} ngày ${last.date.split('-').reverse().join('/')}).`,
      });
    }
  }

  // Merge monthly expense PlanItems falling inside next 30 days
  for (const rawPlan of plans) {
    const p = rawPlan.payload ?? rawPlan;
    if (p.archived || p.kind !== 'expense' || p.recurrence !== 'monthly') continue;
    const planName = String(p.name ?? p.title ?? p.description ?? 'Khoản chi định kỳ');
    const alreadyDetected = upcomingBills30d.some(
      (b) => b.merchant.toLowerCase().includes(planName.toLowerCase()) || planName.toLowerCase().includes(b.merchant.toLowerCase()),
    );
    if (alreadyDetected) continue;
    const dayNum = Math.min(28, Math.max(1, Number(p.dayOfMonth ?? p.day ?? 1)));
    let candidateDue = `${currentMonth}-${String(dayNum).padStart(2, '0')}`;
    if (candidateDue < asOfDate) {
      const [yy, mm] = currentMonth.split('-').map(Number);
      const nextMon = new Date(Date.UTC(yy, mm, 1)).toISOString().slice(0, 7);
      candidateDue = `${nextMon}-${String(dayNum).padStart(2, '0')}`;
    }
    const daysUntilDue = diffDaysIso(asOfDate, candidateDue);
    if (daysUntilDue >= 0 && daysUntilDue <= 30) {
      const amt = unwrapMoneyVnd(p.amount);
      if (amt > 0) {
        upcomingBills30d.push({
          id: `plan_${rawPlan.id}`,
          merchant: planName,
          category: String(p.category ?? 'Hóa đơn'),
          expectedAmountVnd: amt,
          lastPaidAmountVnd: amt,
          lastPaidDate: String(p.date ?? asOfDate),
          dueDate: candidateDue,
          daysUntilDue,
          source: 'planned',
        });
      }
    }
  }

  upcomingBills30d.sort((a, b) => a.daysUntilDue - b.daysUntilDue || b.expectedAmountVnd - a.expectedAmountVnd);
  const upcomingBills7d = upcomingBills30d.filter((b) => b.daysUntilDue <= 7);
  const upcomingBills7dTotalVnd = upcomingBills7d.reduce((s, b) => s + b.expectedAmountVnd, 0);
  const upcomingBills30dTotalVnd = upcomingBills30d.reduce((s, b) => s + b.expectedAmountVnd, 0);

  // 3. Monthly goal allocation & Safe-to-Spend
  let monthlyGoalAllocationVnd = 0;
  for (const rawGoal of goals) {
    const g = rawGoal.payload ?? rawGoal;
    if (g.status !== 'active') continue;
    const sched = unwrapMoneyVnd(g.contributionSchedule?.amount);
    if (sched > 0) monthlyGoalAllocationVnd += sched;
  }
  const activeBudget = budgets.find((b: any) => (b.payload?.month ?? b.month) === currentMonth);
  const budgetPayload = activeBudget?.payload ?? activeBudget;
  if (monthlyGoalAllocationVnd === 0 && budgetPayload) {
    monthlyGoalAllocationVnd = unwrapMoneyVnd(budgetPayload.reserve);
  }


  // 4. Weighted daily burn & Runway days (filtering non-housing one-off outlier spikes >5x median)
  const expenseMedian = median(expenses.map((e) => e.amountVnd));
  const normalExpenses = expenses.filter(
    (e) =>
      expenseMedian === 0 ||
      e.amountVnd <= Math.max(5_000_000, expenseMedian * 5) ||
      /nhà ở|thuê/i.test(e.category) ||
      /thuê\s*nhà|thuê\s*căn\s*hộ/i.test(e.description),
  );
  const start7d = addDaysIso(asOfDate, -6);
  const start30d = addDaysIso(asOfDate, -29);
  const spend7d = normalExpenses.filter((e) => e.date >= start7d && e.date <= asOfDate).reduce((s, e) => s + e.amountVnd, 0);
  const spend30d = normalExpenses.filter((e) => e.date >= start30d && e.date <= asOfDate).reduce((s, e) => s + e.amountVnd, 0);
  const burn7d = spend7d / 7;
  const burn30d = spend30d / 30;
  const weightedDailyBurnVnd = Math.round(burn7d > 0 || burn30d > 0 ? 0.6 * burn7d + 0.4 * burn30d : 0);
  // G17, ADR-0021: cùng công thức "thác tiền 3 tầng" với Tổng quan (packages/domain): không trừ quỹ dự phòng
  // 3 tháng (quỹ dự phòng là một mục tiêu có khoản góp, đã nằm trong G), kỳ tới ngày nhận tiền, không chặn ở 0.
  const payday = (profileOpts ?? factsOrStore?.__profile)?.paydayOfMonth ? Number((profileOpts ?? factsOrStore?.__profile).paydayOfMonth) : 0;
  const daysToPay = payday ? computeDaysUntilDom(asOfDate, payday) : 0;
  const startEssential = addDaysIso(asOfDate, -55);
  const essentialSpend = expenses
    .filter((e) => e.date >= startEssential && ESSENTIAL_CATEGORIES.includes(e.category.toLowerCase()))
    .reduce((s, e) => s + e.amountVnd, 0);
  const sts = computeSafeToSpend({
    today: asOfDate,
    nextIncomeDate: daysToPay > 0 ? addDaysIso(asOfDate, daysToPay) : null,
    spendableBalances: [BigInt(Math.round(availableCashVnd))],
    creditCardDebt: 0n,
    obligations: upcomingBills30d.map((b) => ({ amount: BigInt(Math.round(b.expectedAmountVnd)), due: b.dueDate })),
    sinkingUnfunded: 0n,
    goalUnfunded: BigInt(Math.round(monthlyGoalAllocationVnd)),
    essentialPerDay: BigInt(Math.round(essentialSpend / 56)),
    spentToday: BigInt(expenses.filter((e) => e.date === asOfDate).reduce((s, e) => s + e.amountVnd, 0)),
  });
  const emergencyReserveVnd = 0;
  const safeToSpendVnd = Number(sts.safeToSpend);
  const runwayDays = weightedDailyBurnVnd > 0 ? Math.max(0, Math.floor(availableCashVnd / weightedDailyBurnVnd)) : 999;

  // 5. AI Weekly Recap (this week 7d vs prior 4 weeks average)
  const thisWeekTx = expenses.filter((e) => e.date >= start7d && e.date <= asOfDate);
  const thisWeekExpenseVnd = thisWeekTx.reduce((s, e) => s + e.amountVnd, 0);
  const prior28Start = addDaysIso(asOfDate, -34);
  const prior28End = addDaysIso(asOfDate, -7);
  const prior28ExpenseVnd = expenses
    .filter((e) => e.date >= prior28Start && e.date <= prior28End)
    .reduce((s, e) => s + e.amountVnd, 0);
  const avg4WeekExpenseVnd = Math.round(prior28ExpenseVnd / 4);
  const deltaPct =
    avg4WeekExpenseVnd > 0 ? Math.round(((thisWeekExpenseVnd - avg4WeekExpenseVnd) / avg4WeekExpenseVnd) * 1000) / 10 : null;

  const catTotals = new Map<string, number>();
  for (const e of thisWeekTx) {
    catTotals.set(e.category, (catTotals.get(e.category) ?? 0) + e.amountVnd);
  }
  const topCat = [...catTotals.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  const deltaNote =
    deltaPct === null
      ? 'Chưa đủ dữ liệu 4 tuần trước để so sánh.'
      : deltaPct > 0
        ? `tăng ${String(deltaPct).replace('.', ',')}% so với TB 4 tuần (${fmtVnd(avg4WeekExpenseVnd)})`
        : deltaPct < 0
          ? `giảm ${String(Math.abs(deltaPct)).replace('.', ',')}% so với TB 4 tuần (${fmtVnd(avg4WeekExpenseVnd)})`
          : `ngang bằng TB 4 tuần (${fmtVnd(avg4WeekExpenseVnd)})`;
  const summaryText = `7 ngày qua bạn chi ${fmtVnd(thisWeekExpenseVnd)}, ${deltaNote}${topCat ? ` · Nhiều nhất: ${topCat[0]} (${fmtVnd(topCat[1])})` : ''}.`;

  // 6. Budget Alerts (>= 85% used in currentMonth)
  const budgetAlerts: BudgetAlertItem[] = [];
  if (budgetPayload && Array.isArray(budgetPayload.categories)) {
    const monthExpByCat = new Map<string, number>();
    for (const e of expenses) {
      if (e.date.startsWith(currentMonth)) {
        monthExpByCat.set(e.category, (monthExpByCat.get(e.category) ?? 0) + e.amountVnd);
      }
    }
    for (const c of budgetPayload.categories) {
      if (!c?.category || c.category === '__DELETED__') continue;
      const allocatedVnd = unwrapMoneyVnd(c.amount);
      if (allocatedVnd <= 0) continue;
      const spentVnd = monthExpByCat.get(c.category) ?? 0;
      const usedPct = Math.round((spentVnd / allocatedVnd) * 1000) / 10;
      if (usedPct >= 85) {
        budgetAlerts.push({ category: c.category, allocatedVnd, spentVnd, usedPct });
      }
    }
  }

  // 7. Contextual suggested prompts
  const suggestedPrompts: string[] = [];
  if (priceCreepAlerts.length > 0) {
    const topCreep = priceCreepAlerts[0];
    suggestedPrompts.push(`Kiểm tra hóa đơn ${topCreep.merchant} tăng ${topCreep.increasePct}% gần đây`);
  }
  if (upcomingBills7d.length > 0) {
    suggestedPrompts.push(`Hóa đơn ${upcomingBills7d[0].merchant} sắp tới ảnh hưởng Tiêu được thế nào?`);
  }
  suggestedPrompts.push('Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?');
  if (suggestedPrompts.length < 3) {
    suggestedPrompts.push('Lập kế hoạch mua nhà 2 tỷ trong 5 năm');
  }

  const paydayOfMonth = profileOpts?.paydayOfMonth ? Number(profileOpts.paydayOfMonth) : null;
  const defaultStatementDay = profileOpts?.defaultStatementDay ? Number(profileOpts.defaultStatementDay) : null;
  const emergencyMonthsTarget = profileOpts?.emergencyMonthsTarget ? Number(profileOpts.emergencyMonthsTarget) : 3;
  const daysUntilPayday = paydayOfMonth ? computeDaysUntilDom(asOfDate, paydayOfMonth) : null;
  let statementDayAlert: string | null = null;
  if (defaultStatementDay) {
    const daysToStmt = computeDaysUntilDom(asOfDate, defaultStatementDay);
    if (daysToStmt <= 5) {
      statementDayAlert = `Còn ${daysToStmt} ngày tới ngày chốt sao kê thẻ (${defaultStatementDay} hằng tháng).`;
    }
  }

  return {
    asOfDate,
    availableCashVnd,
    safeToSpendVnd,
    safeToSpendTodayVnd: Number(sts.safeToSpendToday),
    afterBillsVnd: Number(sts.tier1AfterBills),
    freeMoneyVnd: Number(sts.tier3Free),
    emergencyReserveVnd,
    monthlyGoalAllocationVnd,
    upcomingBills7dTotalVnd,
    upcomingBills30dTotalVnd,
    weightedDailyBurnVnd,
    runwayDays,
    upcomingBills7d,
    upcomingBills30d,
    priceCreepAlerts,
    weeklyRecap: {
      weekStart: start7d,
      weekEnd: asOfDate,
      thisWeekExpenseVnd,
      avg4WeekExpenseVnd,
      deltaPct,
      topCategoryThisWeek: topCat ? topCat[0] : null,
      topCategoryAmountVnd: topCat ? topCat[1] : 0,
      summaryText,
    },
    budgetAlerts,
    needTierBreakdown,
    suggestedPrompts: suggestedPrompts.slice(0, 3),
    ...(profileOpts
      ? {
          cycleInsights: {
            paydayOfMonth,
            defaultStatementDay,
            emergencyMonthsTarget,
            daysUntilPayday,
            statementDayAlert,
          },
        }
      : {}),
  };
}
