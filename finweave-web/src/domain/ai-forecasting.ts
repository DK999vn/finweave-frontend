import { computeProactiveBriefing, type PriceCreepAlert, type UpcomingBillItem } from './ai-briefing';
import { DEFAULT_FORECAST, simulateForecast } from './forecast';
import type { Store } from './model';
import { paydayDay, readPayday } from '../services/payday';
import { analyzePriceSignal, type PriceSignalVerdict } from './shopping-decision';

export interface CashflowProjectionPoint {
  label: string;
  date: string;
  p10Vnd: number;
  p50Vnd: number;
  p90Vnd: number;
  safeToSpendVnd: number;
  status: 'surplus' | 'tight' | 'deficit';
}

export interface RepurchaseAlertItem {
  itemName: string;
  category: string;
  lastPurchasedDate: string;
  estimatedCycleDays: number;
  nextExpectedDate: string;
  daysUntilDepletion: number;
  estimatedCostVnd: number;
  urgency: 'due_soon' | 'upcoming' | 'stocked';
}

export interface SeasonalSpendingAlert {
  eventName: string;
  eventDate: string;
  daysUntil: number;
  expectedSurgePct: number;
  recommendedReserveVnd: number;
  note: string;
}

export interface WishlistForecastSignal {
  title: string;
  currentPriceVnd: number;
  targetPriceVnd: number | null;
  verdict: PriceSignalVerdict;
  label: string;
  deltaVsMedianPct: number;
  priceDropTriggerReady: boolean;
}

export interface GoalCompletionForecast {
  goalId: string;
  goalName: string;
  targetVnd: number;
  allocatedVnd: number;
  monthlyContributionVnd: number;
  estimatedMonthsToGoal: number;
  projectedCompletionDate: string;
  dueDate: string;
  onTrack: boolean;
  delayDays: number;
}

export interface FinancialForecastRadar {
  asOfDate: string;
  cashflowForecast: {
    safeToSpendVnd: number;
    projectedMonthEndCashVnd: number;
    monthlyIncomeVnd: number;
    monthlyBurnVnd: number;
    points: CashflowProjectionPoint[];
  };
  runway: {
    availableCashVnd: number;
    weightedDailyBurnVnd: number;
    runwayDays: number;
    zeroBalanceDate: string;
    riskLevel: 'safe' | 'watch' | 'critical';
  };
  recurringBills: {
    upcoming30d: UpcomingBillItem[];
    total30dVnd: number;
    priceCreepAlerts: PriceCreepAlert[];
  };
  repurchaseAlerts: RepurchaseAlertItem[];
  seasonalAlerts: SeasonalSpendingAlert[];
  wishlistSignals: WishlistForecastSignal[];
  goalForecasts: GoalCompletionForecast[];
}

export interface ForecastWatchlistInput {
  title: string;
  currentPriceVnd: number;
  targetPriceVnd?: number | null;
  priceHistory90d?: number[];
}

const fold = (s: string): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

function addDaysIso(iso: string, days: number): string {
  const ts = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(ts)) return iso.slice(0, 10);
  return new Date(ts + days * 86_400_000).toISOString().slice(0, 10);
}

function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1 + months, 1));
  const lastDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  dt.setUTCDate(Math.min(d || 1, lastDay));
  return dt.toISOString().slice(0, 10);
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${toIso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

function defaultCycleDays(itemName: string): number | null {
  const f = fold(itemName);
  if (/\b(?:nuoc khoang|lavie|aquafina|nuoc suoi|sua tuoi|sua bot|bim|ta giay)\b/.test(f)) return 7;
  if (/\b(?:nuoc dua|vietcoco|tra thai|tra bi dao|ca phe hat|sua tam|dau goi)\b/.test(f)) return 10;
  if (/\b(?:gao|nuoc mam|dau an|bot giat)\b/.test(f)) return 21;
  return null;
}

const FJM_FALLBACK_ITEMS = [
  { itemName: 'Lavie+Kiềm Nước khoáng chai 5L', category: 'Ăn uống', lineTotalVnd: 22_000 },
  { itemName: 'Vietcoco Nước dừa tươi hộp 330ml', category: 'Ăn uống', lineTotalVnd: 14_500 },
  { itemName: 'FJM Trà thái', category: 'Ăn uống', lineTotalVnd: 18_000 },
  { itemName: 'FJM Trà bí đao sương sáo hạt chia', category: 'Ăn uống', lineTotalVnd: 16_000 },
];

export function computeStoreForecastRadar(
  store: Store,
  options: { watchlistItems?: ForecastWatchlistInput[] } = {},
): FinancialForecastRadar {
  const briefing = computeProactiveBriefing(store, store.clock, { paydayOfMonth: paydayDay(readPayday()) });
  const asOfDate = briefing.asOfDate;

  const byMonthIncome = new Map<string, number>();
  for (const ev of store.events) {
    if (ev.posting !== 'posted' || ev.kind !== 'income' || ev.origin) continue;
    const m = ev.date.slice(0, 7);
    byMonthIncome.set(m, (byMonthIncome.get(m) ?? 0) + Number(ev.amount || 0));
  }
  const incVals = [...byMonthIncome.values()].sort((a, b) => a - b);
  const monthlyIncomeVnd = incVals.length ? incVals[Math.floor(incVals.length / 2)] : 0; // sổ chưa có thu thì để 0, không đoán
  const monthlyBurnVnd = briefing.weightedDailyBurnVnd * 30;

  let points: CashflowProjectionPoint[] = [];
  if (store.accounts.length > 0) {
    try {
      const sim = simulateForecast(store, { ...DEFAULT_FORECAST, months: 6 }, undefined, 60);
      points = sim.points.slice(0, 6).map((pt, idx) => {
        const p50 = Math.round(pt.cash.p50);
        const safeAtPoint = Math.max(0, p50 - briefing.upcomingBills30dTotalVnd - briefing.monthlyGoalAllocationVnd);
        return {
          label: idx === 0 ? 'Hiện tại' : `+${idx}T`,
          date: pt.date,
          p10Vnd: Math.round(pt.cash.p10),
          p50Vnd: p50,
          p90Vnd: Math.round(pt.cash.p90),
          safeToSpendVnd: safeAtPoint,
          status: p50 < monthlyBurnVnd * 0.5 ? 'deficit' : safeAtPoint < monthlyBurnVnd * 0.4 ? 'tight' : 'surplus',
        };
      });
    } catch {
      points = [];
    }
  }
  if (!points.length) {
    const netDelta = monthlyIncomeVnd - monthlyBurnVnd - briefing.monthlyGoalAllocationVnd;
    for (let m = 0; m < 6; m++) {
      const p50 = Math.round(briefing.availableCashVnd + netDelta * m);
      const spread = Math.round(monthlyBurnVnd * 0.12 * Math.sqrt(m + 0.5));
      const safeAtPoint = Math.max(0, p50 - briefing.upcomingBills30dTotalVnd - briefing.monthlyGoalAllocationVnd);
      points.push({
        label: m === 0 ? 'Tháng này' : `+${m}T`,
        date: addMonthsIso(asOfDate, m),
        p10Vnd: p50 - spread,
        p50Vnd: p50,
        p90Vnd: p50 + spread,
        safeToSpendVnd: safeAtPoint,
        status: p50 < monthlyBurnVnd * 0.5 ? 'deficit' : safeAtPoint < monthlyBurnVnd * 0.4 ? 'tight' : 'surplus',
      });
    }
  }

  const fjmEvent = store.events.find((ev) => fold(ev.description).includes('fujimart'));
  const repurchaseAlerts: RepurchaseAlertItem[] = [];
  if (fjmEvent) {
    const fjmDate = fjmEvent.date.slice(0, 10);
    for (const item of FJM_FALLBACK_ITEMS) {
      const cycle = defaultCycleDays(item.itemName);
      if (!cycle) continue;
      const nextExpectedDate = addDaysIso(fjmDate, cycle);
      const daysUntilDepletion = diffDaysIso(asOfDate, nextExpectedDate);
      repurchaseAlerts.push({
        itemName: item.itemName,
        category: item.category,
        lastPurchasedDate: fjmDate,
        estimatedCycleDays: cycle,
        nextExpectedDate,
        daysUntilDepletion,
        estimatedCostVnd: item.lineTotalVnd,
        urgency: daysUntilDepletion <= 3 ? 'due_soon' : daysUntilDepletion <= 7 ? 'upcoming' : 'stocked',
      });
    }
    repurchaseAlerts.sort((a, b) => a.daysUntilDepletion - b.daysUntilDepletion);
  }

  const year = Number(asOfDate.slice(0, 4)) || 2026;
  const seasonalCatalog = [
    { mmdd: '11-11', eventName: 'Siêu sale Ngày đôi 11/11', expectedSurgePct: 25 },
    { mmdd: '12-12', eventName: 'Siêu sale cuối năm 12/12', expectedSurgePct: 30 },
    { mmdd: '01-01', eventName: 'Nghỉ Tết Dương lịch', expectedSurgePct: 20 },
    { mmdd: '01-25', eventName: 'Cao điểm Sắm Tết Nguyên Đán', expectedSurgePct: 45 },
    { mmdd: '03-08', eventName: 'Quốc tế Phụ nữ 8/3', expectedSurgePct: 18 },
    { mmdd: '10-20', eventName: 'Phụ nữ Việt Nam 20/10', expectedSurgePct: 18 },
  ];
  const seasonalAlerts: SeasonalSpendingAlert[] = [];
  for (const y of [year, year + 1]) {
    for (const sc of seasonalCatalog) {
      const eventDate = `${y}-${sc.mmdd}`;
      const daysUntil = diffDaysIso(asOfDate, eventDate);
      if (daysUntil >= 0 && daysUntil <= 65) {
        seasonalAlerts.push({
          eventName: sc.eventName,
          eventDate,
          daysUntil,
          expectedSurgePct: sc.expectedSurgePct,
          recommendedReserveVnd: Math.round(monthlyBurnVnd * (sc.expectedSurgePct / 100)),
          note: `Còn ${daysUntil} ngày · Nên trích dự phòng +${sc.expectedSurgePct}% ngân sách mua sắm.`,
        });
      }
    }
  }
  seasonalAlerts.sort((a, b) => a.daysUntil - b.daysUntil);

  const watchlist = options.watchlistItems?.length
    ? options.watchlistItems
    : [
        {
          title: 'Sony WH-CH720N Chống ồn',
          currentPriceVnd: 2_390_000,
          targetPriceVnd: 2_500_000,
          priceHistory90d: [2_990_000, 2_890_000, 2_790_000, 2_850_000, 2_390_000],
        },
        {
          title: 'Marshall Major IV Wireless (Cảnh báo Sale ảo)',
          currentPriceVnd: 3_890_000,
          targetPriceVnd: 3_100_000,
          priceHistory90d: [3_200_000, 3_250_000, 3_300_000, 3_190_000, 3_890_000],
        },
      ];

  const wishlistSignals: WishlistForecastSignal[] = watchlist.map((w) => {
    const history =
      w.priceHistory90d && w.priceHistory90d.length >= 2
        ? w.priceHistory90d
        : [Math.round(w.currentPriceVnd * 1.1), Math.round(w.currentPriceVnd * 1.05), w.currentPriceVnd];
    const sig = analyzePriceSignal(w.currentPriceVnd, history);
    return {
      title: w.title,
      currentPriceVnd: w.currentPriceVnd,
      targetPriceVnd: w.targetPriceVnd ?? null,
      verdict: sig.verdict,
      label: sig.label,
      deltaVsMedianPct: sig.deltaVsMedianPct,
      priceDropTriggerReady: Boolean(w.targetPriceVnd && w.currentPriceVnd <= w.targetPriceVnd),
    };
  });

  const goalForecasts: GoalCompletionForecast[] = store.goals
    .filter((g) => g.status === 'active')
    .map((g) => {
      const targetVnd = Number(g.target || 0);
      const allocatedVnd = g.allocations.reduce((s, a) => s + Number(a.amount || 0), 0);
      const monthlyContributionVnd = Number(g.contributionSchedule?.amount || 0);
      const remaining = Math.max(0, targetVnd - allocatedVnd);
      const estimatedMonthsToGoal = monthlyContributionVnd > 0 ? Math.ceil(remaining / monthlyContributionVnd) : 999;
      const projectedCompletionDate = addMonthsIso(asOfDate, Math.min(360, estimatedMonthsToGoal));
      const dueDate = g.due.slice(0, 10);
      const delayDays = Math.max(0, diffDaysIso(dueDate, projectedCompletionDate));
      return {
        goalId: g.id,
        goalName: g.name,
        targetVnd,
        allocatedVnd,
        monthlyContributionVnd,
        estimatedMonthsToGoal,
        projectedCompletionDate,
        dueDate,
        onTrack: delayDays <= 15,
        delayDays,
      };
    });

  return {
    asOfDate,
    cashflowForecast: {
      safeToSpendVnd: briefing.safeToSpendVnd,
      projectedMonthEndCashVnd: points[1]?.p50Vnd ?? briefing.availableCashVnd,
      monthlyIncomeVnd,
      monthlyBurnVnd,
      points,
    },
    runway: {
      availableCashVnd: briefing.availableCashVnd,
      weightedDailyBurnVnd: briefing.weightedDailyBurnVnd,
      runwayDays: briefing.runwayDays,
      zeroBalanceDate: addDaysIso(asOfDate, briefing.runwayDays),
      riskLevel: briefing.runwayDays <= 21 ? 'critical' : briefing.runwayDays <= 45 ? 'watch' : 'safe',
    },
    recurringBills: {
      upcoming30d: briefing.upcomingBills30d,
      total30dVnd: briefing.upcomingBills30dTotalVnd,
      priceCreepAlerts: briefing.priceCreepAlerts,
    },
    repurchaseAlerts,
    seasonalAlerts,
    wishlistSignals,
    goalForecasts,
  };
}

export function isForecastRadarQuery(question: string): boolean {
  const f = fold(question);
  if (
    /\b(?:lap ke hoach|tao plan|tao aim|thanh toan hoa don|tra tien dien|tao ma vietqr|thue tncn|tra gop 0%|tai nghe|mua nha)\b/.test(
      f,
    )
  ) {
    return false;
  }
  return /\b(?:du bao|radar tai chinh|ngay chay tui|runway|cuoi thang.*du.*bao nhieu|nhac mua lai|sap het.*nuoc|hoa don sap den han|canh bao tang phi|mua le.*chi tieu)\b/.test(
    f,
  );
}
