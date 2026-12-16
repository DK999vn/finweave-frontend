import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { computeProactiveBriefing, unwrapMoneyVnd } from './ai-briefing.ts';
import { fail } from './errors.ts';
import { unitOfWork, type Tx } from './uow.ts';

export type RadarModelId =
  | 'cashflow_safe_to_spend'
  | 'runway_days'
  | 'recurring_hidden_fee'
  | 'repurchase_cycle'
  | 'seasonal_spend'
  | 'wishlist_price_watch'
  | 'goal_on_track';

export type ProactiveAlertType =
  | 'security_alert'
  | 'budget_100'
  | 'low_runway'
  | 'upcoming_bill'
  | 'price_creep'
  | 'budget_80'
  | 'goal_slip'
  | 'seasonal_spike';

export interface RadarSignal {
  modelId: RadarModelId;
  title: string;
  rangeText: string;
  summary: string;
  actionLabel: string;
  actionPrompt: string;
  confidencePct: number;
}

export interface ActionSuggestionChip {
  id: string;
  label: string;
  prompt: string;
  requiresPreview: boolean;
}

export interface ProactiveAlertItem {
  id: string;
  type: ProactiveAlertType;
  priority: number;
  title: string;
  detail: string;
  actionLabel: string;
  actionPrompt: string;
  canMute: boolean;
  muted: boolean;
  heldForQuietHours: boolean;
  periodKey: string;
}

export interface AssistantHomeSummary {
  asOfDate: string;
  periodKey: string;
  collapsedHeadline: '3 điều cần biết';
  quietHoursActive: boolean;
  threeThingsToKnow: string[];
  weeklyRecap: {
    insufficientData: boolean;
    dataSpanDays: number;
    thisWeekExpenseVnd: number;
    avg4WeekExpenseVnd: number;
    deltaPct: number | null;
    topCategory: string | null;
    summaryText: string;
  };
  radarSignals: RadarSignal[];
  alerts: ProactiveAlertItem[];
  noAlertsNotice: string | null;
  actionSuggestions: ActionSuggestionChip[];
  mutedAlertTypes: ProactiveAlertType[];
  irregularIncomeRangeText: string | null;
  lastTickAt: string | null;
}

const ALERT_PRIORITY: Record<ProactiveAlertType, number> = {
  security_alert: 100,
  budget_100: 90,
  low_runway: 80,
  upcoming_bill: 70,
  price_creep: 65,
  budget_80: 60,
  goal_slip: 50,
  seasonal_spike: 40,
};

const mutedPrefsByWs = new Map<string, Set<ProactiveAlertType>>();
const budgetThresholdSentByWs = new Map<string, Set<string>>();
const radarFeedbackByWs = new Map<string, { modelId: string; note: string; atIso: string }[]>();
const cachedHomeByWs = new Map<string, AssistantHomeSummary>();
let lastProactiveTickIso: string | null = null;

function foldVi(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function formatMillionRangeVnd(minVnd: number, maxVnd: number): string {
  const lo = Math.max(0, Math.min(minVnd, maxVnd));
  const hi = Math.max(lo, Math.max(minVnd, maxVnd));
  if (hi < 1_000_000) {
    const kLo = Math.max(10, Math.round(lo / 10_000) * 10);
    const kHi = Math.max(kLo, Math.round(hi / 10_000) * 10);
    return kLo === kHi ? `khoảng ${kLo.toLocaleString('vi-VN')}k ₫` : `khoảng ${kLo.toLocaleString('vi-VN')}–${kHi.toLocaleString('vi-VN')}k ₫`;
  }
  const mLo = (Math.round((lo / 1_000_000) * 10) / 10).toString().replace('.', ',');
  const mHi = (Math.round((hi / 1_000_000) * 10) / 10).toString().replace('.', ',');
  return mLo === mHi ? `khoảng ${mLo} triệu ₫` : `khoảng ${mLo}–${mHi} triệu ₫`;
}

export function isQuietHoursVn(clockIso: string): boolean {
  const d = new Date(clockIso);
  if (Number.isNaN(d.getTime())) return false;
  const vnHour = (d.getUTCHours() + 7) % 24;
  return vnHour >= 22 || vnHour < 7;
}

function getWorkspaceMutedSet(workspaceId: string): Set<ProactiveAlertType> {
  return mutedPrefsByWs.get(workspaceId) ?? new Set<ProactiveAlertType>();
}

function medianNumber(nums: number[]): number {
  const s = [...nums].sort((a, b) => a - b);
  if (!s.length) return 0;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function detectStrictHiddenFees(payload: Record<string, unknown>) {
  const events = Array.isArray(payload.events) ? (payload.events as Record<string, unknown>[]) : [];
  const groups = new Map<string, { label: string; items: { date: string; ms: number; amount: number }[] }>();
  for (const rawEv of events) {
    const ev = (rawEv as any)?.payload ?? rawEv;
    if (!ev || ev.kind !== 'expense' || ev.posting === 'reversed' || ev.reversal) continue;
    const desc = String(ev.description ?? ev.merchant ?? '').trim();
    const date = String(ev.date ?? '').slice(0, 10);
    const amount = Math.abs(unwrapMoneyVnd(ev.amount));
    if (!desc || !date || amount <= 0) continue;
    const ms = Date.parse(`${date}T00:00:00Z`);
    if (!Number.isFinite(ms)) continue;
    const key = foldVi(desc).replace(/\d+/g, '').replace(/\s+/g, ' ').trim();
    if (!key) continue;
    const bucket = groups.get(key) ?? { label: desc, items: [] };
    bucket.items.push({ date, ms, amount });
    groups.set(key, bucket);
  }
  const alerts: { merchant: string; medianVnd: number; latestVnd: number; increasePct: number }[] = [];
  for (const g of groups.values()) {
    if (g.items.length < 3) continue;
    const sorted = [...g.items].sort((a, b) => a.ms - b.ms);
    let periodicOk = true;
    for (let i = 1; i < sorted.length; i++) {
      const gap = (sorted[i].ms - sorted[i - 1].ms) / 86_400_000;
      if (gap < 25 || gap > 38) {
        periodicOk = false;
        break;
      }
    }
    if (!periodicOk) continue;
    const baseline = sorted.slice(0, -1).map((x) => x.amount);
    const med = medianNumber(baseline);
    const latest = sorted[sorted.length - 1].amount;
    if (med > 0 && latest > med * 1.1) {
      alerts.push({
        merchant: g.label,
        medianVnd: Math.round(med),
        latestVnd: Math.round(latest),
        increasePct: Math.round(((latest - med) / med) * 100),
      });
    }
  }
  return alerts;
}

export function computeProactiveHomeSummary(params: {
  workspaceId: string;
  factsPayload: Record<string, unknown>;
  clockIso: string;
  securityAlertCount?: number;
  markDedup?: boolean;
}): AssistantHomeSummary {
  const briefing = computeProactiveBriefing(params.factsPayload, params.clockIso, params.factsPayload?.__profile as any);
  const asOfDate = briefing.asOfDate;
  const periodKey = asOfDate.slice(0, 7);
  const events = Array.isArray(params.factsPayload.events)
    ? (params.factsPayload.events as Record<string, unknown>[])
    : [];
  const validDates = events
    .filter((e) => e && !e.reversal && e.posting !== 'reversed' && typeof e.date === 'string')
    .map((e) => Date.parse(`${String(e.date).slice(0, 10)}T00:00:00Z`))
    .filter((ms) => Number.isFinite(ms));
  const minMs = validDates.length ? Math.min(...validDates) : Date.now();
  const maxMs = validDates.length ? Math.max(...validDates) : minMs;
  const dataSpanDays = validDates.length ? Math.max(1, Math.round((maxMs - minMs) / 86_400_000) + 1) : 0;
  const insufficientData = dataSpanDays < 14;
  const weeklyRecapText = insufficientData ? 'Cần thêm dữ liệu để so sánh' : briefing.weeklyRecap.summaryText;

  // Rolling 30d irregular income range
  const cutoff30 = Date.parse(`${asOfDate}T00:00:00Z`) - 30 * 86_400_000;
  const recentIncomes = events
    .filter((e) => e && e.kind === 'income' && !e.reversal && e.posting !== 'reversed')
    .filter((e) => Date.parse(`${String(e.date ?? '').slice(0, 10)}T00:00:00Z`) >= cutoff30)
    .map((e) => Math.abs(unwrapMoneyVnd(e.amount)))
    .filter((v) => v > 0);
  const irregularIncomeTotal = recentIncomes.reduce((s, v) => s + v, 0);
  const irregularIncomeRangeText =
    recentIncomes.length >= 2
      ? `Thu nhập 30 ngày cuốn chiếu: ${formatMillionRangeVnd(Math.round(irregularIncomeTotal * 0.85), Math.round(irregularIncomeTotal * 1.15))}`
      : null;

  const hiddenFees = detectStrictHiddenFees(params.factsPayload);
  const feeNames = new Set(hiddenFees.map((f) => foldVi(f.merchant)));
  for (const pc of briefing.priceCreepAlerts) {
    if (!feeNames.has(foldVi(pc.merchant))) {
      hiddenFees.push({
        merchant: pc.merchant,
        medianVnd: pc.previousMedianVnd,
        latestVnd: pc.latestAmountVnd,
        increasePct: pc.increasePct,
      });
    }
  }

  const radarSignals: RadarSignal[] = [];
  const safeLo = Math.max(0, Math.round(briefing.safeToSpendVnd * 0.9));
  const safeHi = Math.max(safeLo, Math.round(briefing.safeToSpendVnd * 1.1));
  if (briefing.safeToSpendVnd < 3_000_000 || briefing.upcomingBills7dTotalVnd > 0) {
    radarSignals.push({
      modelId: 'cashflow_safe_to_spend',
      title: 'Dòng tiền & Tiêu được',
      rangeText: formatMillionRangeVnd(safeLo, safeHi),
      summary: `Số tiền Tiêu được ước tính ${formatMillionRangeVnd(safeLo, safeHi)} sau khi trừ hóa đơn sắp tới.`,
      actionLabel: 'Giữ mức chi ngày',
      actionPrompt: 'Tôi còn tiêu được bao nhiêu tuần này và cần giảm nhóm chi nào?',
      confidencePct: 86,
    });
  }
  if (briefing.runwayDays < 90) {
    const rLo = Math.max(1, Math.floor(briefing.runwayDays * 0.85));
    const rHi = Math.max(rLo + 2, Math.ceil(briefing.runwayDays * 1.15));
    radarSignals.push({
      modelId: 'runway_days',
      title: 'Còn đủ tiêu theo tốc độ hiện tại',
      rangeText: `khoảng ${rLo}–${rHi} ngày`,
      summary: `Theo tốc độ chi 30 ngày qua, quỹ khả dụng đủ dùng khoảng ${rLo}–${rHi} ngày.`,
      actionLabel: 'Xem kế hoạch dòng tiền',
      actionPrompt: 'Cách kéo dài thời gian đủ tiêu thêm 15 ngày mà không chạm quỹ dự phòng',
      confidencePct: 82,
    });
  }
  if (hiddenFees.length > 0) {
    const top = hiddenFees[0];
    radarSignals.push({
      modelId: 'recurring_hidden_fee',
      title: `Khoản định kỳ & tăng phí: ${top.merchant}`,
      rangeText: `+${top.increasePct}% (${formatMillionRangeVnd(top.medianVnd, top.latestVnd)})`,
      summary: `${top.merchant} tăng từ ${top.medianVnd.toLocaleString('vi-VN')} ₫ lên ${top.latestVnd.toLocaleString('vi-VN')} ₫ (+${top.increasePct}%).`,
      actionLabel: 'Kiểm tra & dời/hủy gói',
      actionPrompt: `Kiểm tra lịch sử thanh toán ${top.merchant} và tạo nhắc rà soát gói định kỳ`,
      confidencePct: 92,
    });
  }
  const goals = Array.isArray(params.factsPayload.goals) ? (params.factsPayload.goals as Record<string, unknown>[]) : [];
  if (goals.length > 0) {
    const g = goals[0];
    const target = Math.max(1, unwrapMoneyVnd(g.target));
    const current = Math.max(0, unwrapMoneyVnd(g.current));
    if (current < target) {
      const needMonthly = Math.round((target - current) / 6);
      radarSignals.push({
        modelId: 'goal_on_track',
        title: `Tiến độ mục tiêu: ${String(g.name ?? 'Mục tiêu chính')}`,
        rangeText: formatMillionRangeVnd(Math.round(needMonthly * 0.9), Math.round(needMonthly * 1.1)),
        summary: `Cần góp đều ${formatMillionRangeVnd(Math.round(needMonthly * 0.9), Math.round(needMonthly * 1.1))}/tháng để kịp tiến độ.`,
        actionLabel: 'Điều chỉnh lịch góp',
        actionPrompt: `Tăng mức góp hàng tháng cho mục tiêu ${String(g.name ?? 'chính')}`,
        confidencePct: 80,
      });
    }
  }

  const quietHoursActive = isQuietHoursVn(clockIsoOrNow(params.clockIso));
  const mutedSet = getWorkspaceMutedSet(params.workspaceId);
  const sentSet = budgetThresholdSentByWs.get(params.workspaceId) ?? new Set<string>();
  const rawAlerts: ProactiveAlertItem[] = [];

  if ((params.securityAlertCount ?? 0) > 0) {
    rawAlerts.push({
      id: `sec:${periodKey}`,
      type: 'security_alert',
      priority: ALERT_PRIORITY.security_alert,
      title: 'Cảnh báo bảo mật tài khoản',
      detail: `Có ${params.securityAlertCount} hoạt động đăng nhập/thiết bị mới cần xác minh.`,
      actionLabel: 'Kiểm tra thiết bị',
      actionPrompt: 'Kiểm tra nhật ký đăng nhập và phiên thiết bị gần đây',
      canMute: false,
      muted: false,
      heldForQuietHours: false,
      periodKey,
    });
  }

  for (const b of briefing.budgetAlerts) {
    const alertType: ProactiveAlertType = b.usedPct >= 100 ? 'budget_100' : 'budget_80';
    const dedupKey = `${periodKey}:${alertType}:${foldVi(b.category)}`;
    if (sentSet.has(dedupKey)) continue;
    if (params.markDedup) {
      sentSet.add(dedupKey);
      budgetThresholdSentByWs.set(params.workspaceId, sentSet);
    }
    rawAlerts.push({
      id: dedupKey, type: alertType, priority: ALERT_PRIORITY[alertType], title: `${b.category}: đã dùng ${b.usedPct}% ngân sách`,
      detail: `Đã chi ${b.spentVnd.toLocaleString('vi-VN')} ₫ trên hạn mức ${b.allocatedVnd.toLocaleString('vi-VN')} ₫.`,
      actionLabel: 'Điều chỉnh ngân sách', actionPrompt: `Tạo đề xuất điều chỉnh ngân sách ${b.category} tháng này`,
      canMute: true, muted: mutedSet.has(alertType), heldForQuietHours: quietHoursActive, periodKey,
    });
  }
  if (briefing.upcomingBills7d[0]) {
    const bill = briefing.upcomingBills7d[0];
    rawAlerts.push({
      id: `bill:${periodKey}:${bill.id}`, type: 'upcoming_bill', priority: ALERT_PRIORITY.upcoming_bill,
      title: `Hóa đơn sắp tới: ${bill.merchant} (${bill.dueDate.split('-').reverse().join('/')})`,
      detail: `Dự kiến trừ khoảng ${bill.expectedAmountVnd.toLocaleString('vi-VN')} ₫ trong ${bill.daysUntilDue} ngày tới.`,
      actionLabel: 'Chuẩn bị nạp ví', actionPrompt: `Kiểm tra số dư và chuẩn bị thanh toán ${bill.merchant}`,
      canMute: true, muted: mutedSet.has('upcoming_bill'), heldForQuietHours: quietHoursActive, periodKey,
    });
  }
  for (const fee of hiddenFees.slice(0, 1)) {
    rawAlerts.push({
      id: `creep:${periodKey}:${foldVi(fee.merchant)}`, type: 'price_creep', priority: ALERT_PRIORITY.price_creep,
      title: `Phát hiện tăng phí ẩn: ${fee.merchant} (+${fee.increasePct}%)`,
      detail: `Trung vị trước đây ${fee.medianVnd.toLocaleString('vi-VN')} ₫ → kỳ mới ${fee.latestVnd.toLocaleString('vi-VN')} ₫.`,
      actionLabel: 'Rà soát gói định kỳ', actionPrompt: `Rà soát khoản tăng phí ${fee.merchant} và xem giao dịch liên quan`,
      canMute: true, muted: mutedSet.has('price_creep'), heldForQuietHours: quietHoursActive, periodKey,
    });
  }

  const visibleAlerts = rawAlerts.filter((a) => (!a.canMute || !a.muted) && (!a.heldForQuietHours || a.type === 'security_alert')).sort((a, b) => b.priority - a.priority).slice(0, 3);
  const actionSuggestions: ActionSuggestionChip[] = [
    ...visibleAlerts.map((a) => ({ id: `act-${a.type}`, label: a.actionLabel, prompt: a.actionPrompt, requiresPreview: true })),
    ...radarSignals.map((r) => ({ id: `rad-${r.modelId}`, label: r.actionLabel, prompt: r.actionPrompt, requiresPreview: true })),
  ].filter((x, i, arr) => arr.findIndex((y) => y.label === x.label) === i).slice(0, 3);
  const threeThingsToKnow = [weeklyRecapText, ...radarSignals.slice(0, 2).map((r) => `${r.title}: ${r.rangeText}`)].slice(0, 3);

  const summary: AssistantHomeSummary = {
    asOfDate, periodKey, collapsedHeadline: '3 điều cần biết', quietHoursActive, threeThingsToKnow,
    weeklyRecap: { insufficientData, dataSpanDays, thisWeekExpenseVnd: briefing.weeklyRecap.thisWeekExpenseVnd, avg4WeekExpenseVnd: briefing.weeklyRecap.avg4WeekExpenseVnd, deltaPct: insufficientData ? null : briefing.weeklyRecap.deltaPct, topCategory: insufficientData ? null : briefing.weeklyRecap.topCategoryThisWeek, summaryText: weeklyRecapText },
    radarSignals, alerts: visibleAlerts,
    noAlertsNotice: visibleAlerts.length === 0 ? (quietHoursActive ? 'Đang trong giờ yên lặng (22:00–07:00), các cảnh báo thông thường tạm giữ tới sáng.' : 'Không có cảnh báo khẩn lúc này.') : null,
    actionSuggestions, mutedAlertTypes: [...mutedSet], irregularIncomeRangeText, lastTickAt: lastProactiveTickIso,
  };
  cachedHomeByWs.set(params.workspaceId, summary);
  return summary;
}

function clockIsoOrNow(clockIso: string): string {
  return clockIso && !Number.isNaN(Date.parse(clockIso)) ? clockIso : new Date().toISOString();
}

export function tryHandleProactiveRadarFastpath(params: {
  workspaceId: string;
  question: string;
  factsPayload: Record<string, unknown>;
  clockIso: string;
}) {
  const q = foldVi(params.question);
  const asksGoldOrStockForecast =
    /(du bao|du doan|co nen mua|tang hay giam|gia ngay mai)/.test(q) &&
    /(gia vang|vang sjc|vang nhan|co phieu|chung khoan|vnindex|vn-index)/.test(q);
  if (asksGoldOrStockForecast) {
    return {
      mode: 'guardrail_blocked' as const,
      turnId: `radar-refuse-${Date.now()}`,
      conclusion: 'FinWeave không dự báo giá vàng hay giá cổ phiếu.',
      narrative:
        'Hệ thống chỉ chạy dự báo dòng tiền, số ngày đủ tiêu và khoản định kỳ từ dữ liệu sổ của bạn — không dự báo giá vàng, chứng khoán hay forex.',
      model: 'finweave-proactive-radar-v1',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      guardrail: { allowed: false, code: 'RISKY_INVESTMENT_BLOCKED' as const, reason: 'NO_GOLD_OR_STOCK_FORECAST' },
      outputVerified: true,
      toolCalls: [],
      suggestedFollowUps: ['Xem 3 điều cần biết tuần này', 'Kiểm tra tăng phí ẩn định kỳ', 'Tôi còn tiêu được bao nhiêu?'].slice(0, 3),
    };
  }
  const asksProactive =
    /(radar du bao|3 dieu can biet|ban tin tuan|hoa don.{0,24}(?:sap den han|tang phi)|sap den han|bi tang phi|tang phi an|canh bao chu dong|du bao dong tien|con du tieu)/.test(q);
  if (!asksProactive) return null;

  const home = computeProactiveHomeSummary({
    workspaceId: params.workspaceId,
    factsPayload: params.factsPayload,
    clockIso: params.clockIso,
  });
  const lines = [
    `**Bản tin tuần:** ${home.weeklyRecap.summaryText}`,
    ...home.radarSignals.map((r) => `- **${r.title}** (${r.rangeText}): ${r.summary} → *${r.actionLabel}*`),
  ];
  if (home.irregularIncomeRangeText) lines.push(`- ${home.irregularIncomeRangeText}`);
  return {
    mode: 'forecast_radar' as const,
    turnId: `radar-${Date.now()}`,
    conclusion: home.threeThingsToKnow[0] ?? 'Đã tổng hợp Radar dự báo và bản tin tuần.',
    narrative: lines.join('\n'),
    model: 'finweave-proactive-radar-v1',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: ['compute_proactive_home'],
    toolCalls: [],
    actionSuggestions: home.actionSuggestions.slice(0, 3),
    suggestedFollowUps: home.actionSuggestions.map((a) => a.prompt).slice(0, 3),
  };
}

export async function runProactiveTick(pool: Pool): Promise<boolean> {
  lastProactiveTickIso = new Date().toISOString();
  try {
    const res = await pool.query<{ workspace_id: string; payload: Record<string, unknown> }>(
      `SELECT DISTINCT ON (workspace_id) workspace_id, payload FROM fw_business.facts ORDER BY workspace_id, version DESC LIMIT 20`,
    );
    for (const row of res.rows) {
      computeProactiveHomeSummary({ workspaceId: row.workspace_id, factsPayload: row.payload ?? {}, clockIso: lastProactiveTickIso, markDedup: true });
    }
    return true;
  } catch {
    return false;
  }
}

export function registerAiProactiveRoutes(
  app: FastifyInstance,
  deps: {
    config: { profile: string; origin: string };
    pool: Pool;
    identity: { actor: (tx: Tx, env: any, http: FastifyRequest) => Promise<any> };
    authorizeWorkspace: (tx: Tx, actor: any, req: any) => Promise<any>;
    loadWorkspaceFacts: (tx: Tx, w: any) => Promise<any>;
    ownedWorkspaceIds: (tx: Tx, identityId: string) => Promise<string[]>;
  },
): void {
  const env = (mutate: boolean) => ({ mutate, actorRequired: true });
  const withWs = async <T>(http: FastifyRequest, wsInput: string | undefined, fn: (w: { id: string; version: number }, tx: Tx, now: number) => Promise<T>) => {
    if (deps.config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== deps.config.origin)) fail('FORBIDDEN', 403);
    return unitOfWork(deps.pool, async (tx) => {
      const actor = await deps.identity.actor(tx, env(false), http);
      const wsId = (wsInput ?? '').trim() || (await deps.ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await deps.authorizeWorkspace(tx, actor, { ...env(false), workspaceId: wsId });
      await tx.context(actor.identity.id, String(w.id));
      return fn({ id: String(w.id), version: Number(w.version ?? 1) }, tx, actor.now);
    });
  };
  app.get('/v2/ai/home', async (http) => {
    const q = (http.query ?? {}) as { workspaceId?: string };
    return withWs(http, q.workspaceId, async (w, tx, now) => {
      const factRow = await deps.loadWorkspaceFacts(tx, w);
      return computeProactiveHomeSummary({ workspaceId: w.id, factsPayload: (factRow?.payload ?? {}) as Record<string, unknown>, clockIso: new Date(now).toISOString() });
    });
  });
  app.post('/v2/ai/radar-feedback', async (http) => {
    const body = (http.body ?? {}) as { workspaceId?: string; modelId?: string; note?: string };
    return withWs(http, body.workspaceId, async (w, _tx, now) => {
      const list = radarFeedbackByWs.get(w.id) ?? [];
      list.unshift({ modelId: String(body.modelId ?? 'unknown').slice(0, 60), note: String(body.note ?? 'Không đúng').slice(0, 240), atIso: new Date(now).toISOString() });
      radarFeedbackByWs.set(w.id, list.slice(0, 50));
      return { recorded: true, feedbackCount: list.length };
    });
  });
  app.put('/v2/ai/alert-preferences', async (http) => {
    const body = (http.body ?? {}) as { workspaceId?: string; mutedTypes?: ProactiveAlertType[] };
    return withWs(http, body.workspaceId, async (w) => {
      const next = new Set<ProactiveAlertType>((Array.isArray(body.mutedTypes) ? body.mutedTypes : []).filter((t) => t !== 'security_alert'));
      mutedPrefsByWs.set(w.id, next);
      return { workspaceId: w.id, mutedAlertTypes: [...next], securityAlertAlwaysActive: true };
    });
  });
}
