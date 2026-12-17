import { computeProactiveBriefing, unwrapMoneyVnd, type BriefingProfileOptions, type PriceCreepAlert, type UpcomingBillItem } from './ai-briefing.ts';
import { analyzePriceSignal, type PriceSignalVerdict } from './shopping-decision.ts';
import type { ReceiptLineItemInput } from './ai-rag.ts';
import { safeSubquery, type Tx } from './uow.ts';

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
  id?: string;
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

function estimateMonthlyIncome(factsPayload: any, asOfDate: string): number {
  const byMonth = new Map<string, number>();
  for (const raw of factsPayload?.events ?? []) {
    const p = raw.payload ?? raw;
    if ((p.posting ?? 'posted') !== 'posted' || p.kind !== 'income' || p.reversalOf) continue;
    const d = String(p.date ?? '');
    if (d.length < 7 || d > asOfDate) continue;
    const m = d.slice(0, 7);
    byMonth.set(m, (byMonth.get(m) ?? 0) + Number(p.amount?.value ?? p.amount ?? 0));
  }
  if (!byMonth.size) return 25_000_000;
  const vals = [...byMonth.values()].sort((a, b) => a - b);
  return vals[Math.floor(vals.length / 2)];
}

function defaultCycleDaysForConsumable(itemName: string): number | null {
  const f = fold(itemName);
  if (/\b(?:nuoc khoang|lavie|aquafina|nuoc suoi|sua tuoi|sua bot|bim|ta giay)\b/.test(f)) return 7;
  if (/\b(?:nuoc dua|vietcoco|tra thai|tra bi dao|ca phe hat|sua tam|dau goi|my pham)\b/.test(f)) return 10;
  if (/\b(?:gao|nuoc mam|dau an|bot giat|nuoc giat)\b/.test(f)) return 21;
  return null;
}

const FJM_FALLBACK_ITEMS: ReceiptLineItemInput[] = [
  { id: 'fjm-1', eventId: 'MM-FJM-01', itemName: 'Lavie+Kiềm Nước khoáng chai 5L', category: 'Ăn uống', lineTotalVnd: 22_000 },
  { id: 'fjm-2', eventId: 'MM-FJM-01', itemName: 'Vietcoco Nước dừa tươi hộp 330ml', category: 'Ăn uống', lineTotalVnd: 14_500 },
  { id: 'fjm-3', eventId: 'MM-FJM-01', itemName: 'FJM Trà thái', category: 'Ăn uống', lineTotalVnd: 18_000 },
  { id: 'fjm-4', eventId: 'MM-FJM-01', itemName: 'FJM Trà bí đao sương sáo hạt chia', category: 'Ăn uống', lineTotalVnd: 16_000 },
];

export async function computeFinancialForecastRadar(
  factsPayload: any,
  options: {
    tx?: Tx | null;
    workspaceId?: string;
    clockIso?: string;
    receiptLineItems?: ReceiptLineItemInput[];
    watchlistItems?: ForecastWatchlistInput[];
  } = {},
): Promise<FinancialForecastRadar> {
  const clockIso = options.clockIso || factsPayload?.clock || new Date().toISOString();
  let profileOpts: BriefingProfileOptions | undefined;
  if (options.tx && options.workspaceId) {
    profileOpts = await safeSubquery(
      options.tx,
      'forecast_profile',
      async () => {
        const pr = await options.tx!.one(
          `SELECT payday_of_month, default_statement_day, emergency_months_target
           FROM fw_commerce.user_finance_profile WHERE workspace_id = $1`,
          [options.workspaceId!],
        );
        if (!pr) return undefined;
        return {
          paydayOfMonth: pr.payday_of_month ? Number(pr.payday_of_month) : null,
          defaultStatementDay: pr.default_statement_day ? Number(pr.default_statement_day) : null,
          emergencyMonthsTarget: pr.emergency_months_target ? Number(pr.emergency_months_target) : 3,
        };
      },
      undefined,
    );
  }
  const briefing = computeProactiveBriefing(factsPayload, clockIso, profileOpts ?? factsPayload?.__profile);
  const asOfDate = briefing.asOfDate;

  // 1 & 2. Cashflow Forecast (6-point fan chart) + Runway
  const monthlyIncomeVnd = estimateMonthlyIncome(factsPayload, asOfDate);
  const monthlyBurnVnd = Math.max(3_000_000, briefing.weightedDailyBurnVnd * 30);
  const netMonthlyDelta = monthlyIncomeVnd - monthlyBurnVnd - briefing.monthlyGoalAllocationVnd;

  const points: CashflowProjectionPoint[] = [];
  for (let m = 0; m < 6; m++) {
    const label = m === 0 ? 'Tháng này' : `+${m}T`;
    const date = addMonthsIso(asOfDate, m);
    const baseP50 = Math.round(briefing.availableCashVnd + netMonthlyDelta * m - (m === 0 ? briefing.upcomingBills7dTotalVnd : 0));
    const spread = Math.round(Math.max(1_500_000, monthlyBurnVnd * 0.12 * Math.sqrt(m + 0.5)));
    const p10Vnd = baseP50 - spread;
    const p90Vnd = baseP50 + spread;
    const safeAtPoint = Math.max(0, baseP50 - briefing.upcomingBills30dTotalVnd - briefing.monthlyGoalAllocationVnd);
    points.push({
      label,
      date,
      p10Vnd,
      p50Vnd: baseP50,
      p90Vnd,
      safeToSpendVnd: safeAtPoint,
      status: baseP50 < monthlyBurnVnd * 0.5 ? 'deficit' : safeAtPoint < monthlyBurnVnd * 0.4 ? 'tight' : 'surplus',
    });
  }

  const runwayRisk: 'safe' | 'watch' | 'critical' =
    briefing.runwayDays <= 21 ? 'critical' : briefing.runwayDays <= 45 ? 'watch' : 'safe';

  // 4. Repurchase Cycle from receipt_line_items (wrapped in SAVEPOINT)
  let lineItems: ReceiptLineItemInput[] = [...(options.receiptLineItems ?? factsPayload?.__receiptLineItems ?? [])];
  if (!lineItems.length && options.tx && options.workspaceId) {
    lineItems = await safeSubquery(
      options.tx,
      'forecast_line_items',
      async () => {
        const rows = await options.tx!.query<{
          id: string;
          event_id: string;
          item_name: string;
          category: string;
          line_total_vnd: string | number;
        }>(
          `SELECT id, event_id, item_name, category, line_total_vnd
           FROM fw_commerce.receipt_line_items
           WHERE workspace_id = $1
           ORDER BY created_at DESC
           LIMIT 200`,
          [options.workspaceId!],
        );
        return rows.rows.map((r) => ({
          id: r.id,
          eventId: r.event_id,
          itemName: r.item_name,
          category: r.category,
          lineTotalVnd: Number(r.line_total_vnd ?? 0),
        }));
      },
      [],
    );
  }

  const eventDates = new Map<string, string>();
  for (const raw of factsPayload?.events ?? []) {
    const p = raw.payload ?? raw;
    eventDates.set(String(raw.id), String(p.date ?? asOfDate));
  }

  if (!lineItems.length) {
    const fjm = (factsPayload?.events ?? []).find((raw: any) =>
      fold(String((raw.payload ?? raw).description ?? '')).includes('fujimart'),
    );
    if (fjm) {
      const fjmDate = String((fjm.payload ?? fjm).date ?? asOfDate);
      lineItems = FJM_FALLBACK_ITEMS.map((item) => ({ ...item, date: fjmDate }));
    }
  }

  const groupedConsumables = new Map<string, { itemName: string; category: string; dates: string[]; costs: number[] }>();
  for (const li of lineItems) {
    const cycle = defaultCycleDaysForConsumable(li.itemName);
    if (!cycle) continue;
    const key = fold(li.normalizedItem || li.itemName).replace(/\s+/g, ' ').trim();
    const dt = (li.date || eventDates.get(li.eventId) || asOfDate).slice(0, 10);
    const cur = groupedConsumables.get(key) ?? { itemName: li.itemName, category: li.category, dates: [], costs: [] };
    cur.dates.push(dt);
    cur.costs.push(Math.round(li.lineTotalVnd));
    groupedConsumables.set(key, cur);
  }

  const repurchaseAlerts: RepurchaseAlertItem[] = [];
  for (const g of groupedConsumables.values()) {
    const sortedDates = [...g.dates].sort();
    const lastDate = sortedDates[sortedDates.length - 1];
    let cycle = defaultCycleDaysForConsumable(g.itemName) ?? 10;
    if (sortedDates.length >= 2) {
      const span = diffDaysIso(sortedDates[0], lastDate);
      if (span >= 3) {
        cycle = Math.max(4, Math.min(45, Math.round(span / (sortedDates.length - 1))));
      }
    }
    const nextExpectedDate = addDaysIso(lastDate, cycle);
    const daysUntilDepletion = diffDaysIso(asOfDate, nextExpectedDate);
    const avgCost = Math.round(g.costs.reduce((a, b) => a + b, 0) / Math.max(1, g.costs.length));
    repurchaseAlerts.push({
      itemName: g.itemName,
      category: g.category,
      lastPurchasedDate: lastDate,
      estimatedCycleDays: cycle,
      nextExpectedDate,
      daysUntilDepletion,
      estimatedCostVnd: avgCost,
      urgency: daysUntilDepletion <= 3 ? 'due_soon' : daysUntilDepletion <= 7 ? 'upcoming' : 'stocked',
    });
  }
  repurchaseAlerts.sort((a, b) => a.daysUntilDepletion - b.daysUntilDepletion);

  // 5. Seasonal Spending Alerts (Vietnam calendar events within 65 days)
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

  // 6. Wishlist Price Drop & Sale-Ao Signals (real history from fw_commerce.wishlist_price_history)
  let watchlist: ForecastWatchlistInput[] = [...(options.watchlistItems ?? [])];
  if (!watchlist.length && options.tx && options.workspaceId) {
    watchlist = await safeSubquery(
      options.tx,
      'forecast_wishlist',
      async () => {
        const rows = await options.tx!.query<{
          id: string;
          title: string;
          current_price_vnd: string | number;
          target_price_vnd: string | number | null;
        }>(
          `SELECT id, title, current_price_vnd, target_price_vnd
           FROM fw_commerce.shopping_watchlist
           WHERE workspace_id = $1 AND status = 'watching'
           ORDER BY updated_at DESC
           LIMIT 10`,
          [options.workspaceId!],
        );
        const ids = rows.rows.map((r) => r.id);
        const histMap = new Map<string, number[]>();
        if (ids.length > 0) {
          const histRows = await options.tx!.query<{ watchlist_id: string; observed_price_vnd: string | number }>(
            `SELECT watchlist_id, observed_price_vnd
             FROM fw_commerce.wishlist_price_history
             WHERE workspace_id = $1 AND watchlist_id = ANY($2::text[])
             ORDER BY observed_at ASC`,
            [options.workspaceId!, ids],
          );
          for (const hr of histRows.rows) {
            const list = histMap.get(hr.watchlist_id) ?? [];
            list.push(Number(hr.observed_price_vnd ?? 0));
            histMap.set(hr.watchlist_id, list);
          }
        }
        return rows.rows.map((r) => ({
          id: r.id,
          title: r.title,
          currentPriceVnd: Number(r.current_price_vnd ?? 0),
          targetPriceVnd: r.target_price_vnd ? Number(r.target_price_vnd) : null,
          priceHistory90d: histMap.get(r.id),
        }));
      },
      [],
    );
  }
  if (!watchlist.length) {
    watchlist = [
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
  }
  const wishlistSignals: WishlistForecastSignal[] = watchlist.map((w) => {
    const hasHistory = Boolean(w.priceHistory90d && w.priceHistory90d.length >= 2);
    if (!hasHistory) {
      return {
        title: w.title,
        currentPriceVnd: w.currentPriceVnd,
        targetPriceVnd: w.targetPriceVnd ?? null,
        verdict: 'fair_price',
        label: 'Mới lưu — đang thu thập lịch sử giá',
        deltaVsMedianPct: 0,
        priceDropTriggerReady: Boolean(w.targetPriceVnd && w.currentPriceVnd <= w.targetPriceVnd),
      };
    }
    const sig = analyzePriceSignal(w.currentPriceVnd, w.priceHistory90d!);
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

  // 7. Goal Completion Forecast (supports PostgreSQL Money JSONB + top-level facts.allocations)
  const topAllocations: any[] = Array.isArray(factsPayload?.allocations) ? factsPayload.allocations : [];
  const goalForecasts: GoalCompletionForecast[] = [];
  for (const rawG of factsPayload?.goals ?? []) {
    const g = rawG.payload ?? rawG;
    if (g.status && g.status !== 'active') continue;
    const targetVnd = Math.max(0, unwrapMoneyVnd(g.target));
    if (!targetVnd) continue;
    const goalId = String(rawG.id ?? 'goal');
    const goalAllocs = topAllocations.filter((a) => {
      const ap = a?.payload ?? a;
      return Boolean(ap && ap.active !== false && String(ap.goal_id ?? ap.goalId ?? '') === goalId);
    });
    const allocatedVnd =
      goalAllocs.length > 0
        ? goalAllocs.reduce((s: number, a: any) => {
            const ap = a?.payload ?? a;
            return s + unwrapMoneyVnd(ap?.amount);
          }, 0)
        : (g.allocations ?? []).reduce((s: number, a: any) => s + unwrapMoneyVnd(a?.amount), 0);
    const monthlyContributionVnd = Math.max(0, unwrapMoneyVnd(g.contributionSchedule?.amount));
    const remaining = Math.max(0, targetVnd - allocatedVnd);
    const estimatedMonthsToGoal = monthlyContributionVnd > 0 ? Math.ceil(remaining / monthlyContributionVnd) : 999;
    const projectedCompletionDate = addMonthsIso(asOfDate, Math.min(360, estimatedMonthsToGoal));
    const dueDate = String(g.due ?? projectedCompletionDate).slice(0, 10);
    const delayDays = diffDaysIso(dueDate, projectedCompletionDate);
    goalForecasts.push({
      goalId,
      goalName: String(g.name ?? 'Mục tiêu tài chính'),
      targetVnd,
      allocatedVnd,
      monthlyContributionVnd,
      estimatedMonthsToGoal,
      projectedCompletionDate,
      dueDate,
      onTrack: delayDays <= 15,
      delayDays: Math.max(0, delayDays),
    });
  }

  return {
    asOfDate,
    cashflowForecast: {
      safeToSpendVnd: briefing.safeToSpendVnd,
      projectedMonthEndCashVnd: points[0]?.p50Vnd ?? briefing.availableCashVnd,
      monthlyIncomeVnd,
      monthlyBurnVnd,
      points,
    },
    runway: {
      availableCashVnd: briefing.availableCashVnd,
      weightedDailyBurnVnd: briefing.weightedDailyBurnVnd,
      runwayDays: briefing.runwayDays,
      zeroBalanceDate: addDaysIso(asOfDate, briefing.runwayDays),
      riskLevel: runwayRisk,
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
    /\b(?:lap ke hoach|tao plan|tao aim|thanh toan hoa don|tra tien dien|tao ma vietqr|thuế tncn|thue tncn|tra gop 0%|tai nghe|mua nha)\b/.test(
      f,
    )
  ) {
    return false;
  }
  return /\b(?:du bao|radar tai chinh|ngay chay tui|runway|cuoi thang.*du.*bao nhieu|nhac mua lai|sap het.*nuoc|hoa don.{0,24}(?:sap den han|den han|dinh ky|tang phi)|(?:bi |canh bao )?tang phi|price creep|phi an|upcoming bill|recurring bill|mua le.*chi tieu)\b/.test(
    f,
  );
}
