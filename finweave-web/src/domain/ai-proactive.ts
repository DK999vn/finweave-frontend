import type { Store } from '../domain/model';
import { computeProactiveBriefing } from './ai-briefing';
import { nearestGoalPace } from '../../../packages/domain/src/goal-pace.ts';
import { paydayDay, readPayday } from '../services/payday';
import { viPct } from './vi-text';
import type { AiAgentResponse } from '../services/ai-agent';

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
}

const MUTED_KEY = 'fw.proactive.muted.v1';
const DEDUP_KEY = 'fw.proactive.dedup.v1';
const FEEDBACK_KEY = 'fw.proactive.feedback.v1';

const PRIORITY: Record<ProactiveAlertType, number> = {
  security_alert: 100,
  budget_100: 90,
  low_runway: 80,
  upcoming_bill: 70,
  price_creep: 65,
  budget_80: 60,
  goal_slip: 50,
  seasonal_spike: 40,
};

const foldVi = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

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
  const h = (d.getUTCHours() + 7) % 24;
  return h >= 22 || h < 7;
}

export function loadMutedAlertTypes(): ProactiveAlertType[] {
  try {
    const raw = JSON.parse(localStorage.getItem(MUTED_KEY) ?? '[]') as ProactiveAlertType[];
    return Array.isArray(raw) ? raw.filter((t) => t !== 'security_alert') : [];
  } catch {
    return [];
  }
}

export function toggleMutedAlertType(type: ProactiveAlertType): ProactiveAlertType[] {
  if (type === 'security_alert') return loadMutedAlertTypes();
  const cur = new Set(loadMutedAlertTypes());
  if (cur.has(type)) cur.delete(type);
  else cur.add(type);
  const next = [...cur];
  try {
    localStorage.setItem(MUTED_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function recordLocalRadarFeedback(modelId: RadarModelId, note = 'Không đúng'): number {
  try {
    const cur = JSON.parse(localStorage.getItem(FEEDBACK_KEY) ?? '[]') as unknown[];
    const next = [{ modelId, note, atIso: new Date().toISOString() }, ...(Array.isArray(cur) ? cur : [])].slice(0, 50);
    localStorage.setItem(FEEDBACK_KEY, JSON.stringify(next));
    return next.length;
  } catch {
    return 1;
  }
}

function detectStrictHiddenFeesLocal(store: Store) {
  const groups = new Map<string, { label: string; items: { ms: number; amount: number }[] }>();
  for (const ev of store.events) {
    if (ev.kind !== 'expense' || ev.posting === 'reversed' || ev.reversal) continue;
    const desc = (ev.description || '').trim();
    const amount = Math.abs(Number(ev.amount) || 0);
    const ms = Date.parse(`${ev.date.slice(0, 10)}T00:00:00Z`);
    if (!desc || amount <= 0 || !Number.isFinite(ms)) continue;
    const key = foldVi(desc).replace(/\d+/g, '').replace(/\s+/g, ' ').trim();
    if (!key) continue;
    const g = groups.get(key) ?? { label: desc, items: [] };
    g.items.push({ ms, amount });
    groups.set(key, g);
  }
  const out: { merchant: string; medianVnd: number; latestVnd: number; increasePct: number }[] = [];
  for (const g of groups.values()) {
    if (g.items.length < 3) continue;
    const sorted = [...g.items].sort((a, b) => a.ms - b.ms);
    if (sorted.some((it, i) => i > 0 && ((it.ms - sorted[i - 1].ms) / 86_400_000 < 25 || (it.ms - sorted[i - 1].ms) / 86_400_000 > 38))) continue;
    const base = sorted.slice(0, -1).map((x) => x.amount).sort((a, b) => a - b);
    const med = base.length % 2 === 0 ? (base[base.length / 2 - 1] + base[base.length / 2]) / 2 : base[Math.floor(base.length / 2)];
    const latest = sorted[sorted.length - 1].amount;
    if (med > 0 && latest > med * 1.1) {
      out.push({ merchant: g.label, medianVnd: Math.round(med), latestVnd: Math.round(latest), increasePct: Math.round(((latest - med) / med) * 100) });
    }
  }
  return out;
}

export function computeLocalAssistantHomeSummary(store: Store, clockIso: string, markDedup = false): AssistantHomeSummary {
  const briefing = computeProactiveBriefing(store, clockIso, { paydayOfMonth: paydayDay(readPayday()) });
  const asOfDate = briefing.asOfDate;
  const periodKey = asOfDate.slice(0, 7);
  const dates = store.events
    .filter((e) => !e.reversal && e.posting !== 'reversed' && e.date)
    .map((e) => Date.parse(`${e.date.slice(0, 10)}T00:00:00Z`))
    .filter((ms) => Number.isFinite(ms));
  const dataSpanDays = dates.length ? Math.max(1, Math.round((Math.max(...dates) - Math.min(...dates)) / 86_400_000) + 1) : 0;
  const insufficientData = dataSpanDays < 14;
  const weeklyRecapText = insufficientData ? 'Cần thêm dữ liệu để so sánh' : briefing.weeklyRecap.summaryText;

  const hiddenFees = detectStrictHiddenFeesLocal(store);
  const seenMerchants = new Set(hiddenFees.map((x) => foldVi(x.merchant)));
  for (const p of briefing.priceCreepAlerts) {
    if (!seenMerchants.has(foldVi(p.merchant))) {
      hiddenFees.push({ merchant: p.merchant, medianVnd: p.previousMedianVnd, latestVnd: p.latestAmountVnd, increasePct: p.increasePct });
    }
  }

  const radarSignals: RadarSignal[] = [];
  if (briefing.safeToSpendVnd > 0 || briefing.upcomingBills7dTotalVnd > 0) {
    radarSignals.push({
      modelId: 'cashflow_safe_to_spend',
      title: 'Dòng tiền & Tiêu được',
      rangeText: formatMillionRangeVnd(briefing.safeToSpendVnd * 0.9, briefing.safeToSpendVnd * 1.1),
      summary: `Số tiền Tiêu được ước tính ${formatMillionRangeVnd(briefing.safeToSpendVnd * 0.9, briefing.safeToSpendVnd * 1.1)}.`,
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
  if (hiddenFees[0]) {
    const top = hiddenFees[0];
    radarSignals.push({
      modelId: 'recurring_hidden_fee',
      title: `Khoản định kỳ & tăng phí: ${top.merchant}`,
      rangeText: `+${viPct(top.increasePct)}`,
      summary: `${top.merchant} tăng từ ${top.medianVnd.toLocaleString('vi-VN')} ₫ lên ${top.latestVnd.toLocaleString('vi-VN')} ₫ (+${viPct(top.increasePct)}).`,
      actionLabel: 'Kiểm tra gói định kỳ',
      actionPrompt: `Kiểm tra lịch sử thanh toán ${top.merchant} và xem giao dịch liên quan`,
      confidencePct: 92,
    });
  }
  const pace = nearestGoalPace(
    store.goals.map((g) => ({ name: g.name, status: g.status, target: BigInt(g.target || 0), saved: g.allocations.reduce((sum, x) => sum + BigInt(x.amount || 0), 0n), due: g.due })),
    asOfDate,
  );
  if (pace) {
    const m = Number(pace.monthly);
    radarSignals.push({
      modelId: 'goal_on_track',
      title: `Tiến độ mục tiêu: ${pace.name}`,
      rangeText: formatMillionRangeVnd(m * 0.9, m * 1.1),
      summary: `Cần góp đều ${formatMillionRangeVnd(m * 0.9, m * 1.1)}/tháng trong ${pace.monthsLeft} tháng để kịp hạn.`,
      actionLabel: 'Điều chỉnh lịch góp',
      actionPrompt: `Tăng mức góp hàng tháng cho mục tiêu ${pace.name}`,
      confidencePct: 80,
    });
  }

  const quietHoursActive = isQuietHoursVn(clockIso);
  const mutedList = loadMutedAlertTypes();
  const mutedSet = new Set(mutedList);
  let dedupKeys: string[] = [];
  try {
    dedupKeys = JSON.parse(localStorage.getItem(DEDUP_KEY) ?? '[]') as string[];
  } catch {}
  const dedupSet = new Set(Array.isArray(dedupKeys) ? dedupKeys : []);

  const rawAlerts: ProactiveAlertItem[] = [];
  for (const b of briefing.budgetAlerts) {
    const alertType: ProactiveAlertType = b.usedPct >= 100 ? 'budget_100' : 'budget_80';
    const id = `${periodKey}:${alertType}:${foldVi(b.category)}`;
    if (dedupSet.has(id)) continue;
    if (markDedup) dedupSet.add(id);
    rawAlerts.push({
      id,
      type: alertType,
      priority: PRIORITY[alertType],
      title: `${b.category}: đã dùng ${viPct(b.usedPct)} ngân sách`,
      detail: `Đã chi ${b.spentVnd.toLocaleString('vi-VN')} ₫ / ${b.allocatedVnd.toLocaleString('vi-VN')} ₫.`,
      actionLabel: 'Điều chỉnh ngân sách',
      actionPrompt: `Tạo đề xuất điều chỉnh ngân sách ${b.category} tháng này`,
      canMute: true,
      muted: mutedSet.has(alertType),
      heldForQuietHours: quietHoursActive,
      periodKey,
    });
  }
  if (markDedup) {
    try {
      localStorage.setItem(DEDUP_KEY, JSON.stringify([...dedupSet].slice(-100)));
    } catch {}
  }
  if (briefing.upcomingBills7d[0]) {
    const bill = briefing.upcomingBills7d[0];
    rawAlerts.push({
      id: `bill:${periodKey}:${bill.id}`,
      type: 'upcoming_bill',
      priority: PRIORITY.upcoming_bill,
      title: `Hóa đơn sắp tới: ${bill.merchant} (${bill.dueDate})`,
      detail: `Dự kiến trừ khoảng ${bill.expectedAmountVnd.toLocaleString('vi-VN')} ₫.`,
      actionLabel: 'Chuẩn bị nạp ví',
      actionPrompt: `Kiểm tra số dư và chuẩn bị thanh toán ${bill.merchant}`,
      canMute: true,
      muted: mutedSet.has('upcoming_bill'),
      heldForQuietHours: quietHoursActive,
      periodKey,
    });
  }
  if (hiddenFees[0]) {
    const fee = hiddenFees[0];
    rawAlerts.push({
      id: `creep:${periodKey}:${foldVi(fee.merchant)}`,
      type: 'price_creep',
      priority: PRIORITY.price_creep,
      title: `Phát hiện tăng phí ẩn: ${fee.merchant} (+${viPct(fee.increasePct)})`,
      detail: `Trung vị ${fee.medianVnd.toLocaleString('vi-VN')} ₫ → kỳ mới ${fee.latestVnd.toLocaleString('vi-VN')} ₫.`,
      actionLabel: 'Rà soát gói định kỳ',
      actionPrompt: `Rà soát khoản tăng phí ${fee.merchant}`,
      canMute: true,
      muted: mutedSet.has('price_creep'),
      heldForQuietHours: quietHoursActive,
      periodKey,
    });
  }

  const alerts = rawAlerts
    .filter((a) => (!a.canMute || !a.muted) && (!a.heldForQuietHours || a.type === 'security_alert'))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 3);

  const actionSuggestions: ActionSuggestionChip[] = [
    ...alerts.map((a) => ({ id: `act-${a.type}`, label: a.actionLabel, prompt: a.actionPrompt, requiresPreview: true })),
    ...radarSignals.map((r) => ({ id: `rad-${r.modelId}`, label: r.actionLabel, prompt: r.actionPrompt, requiresPreview: true })),
  ].slice(0, 3);

  return {
    asOfDate,
    periodKey,
    collapsedHeadline: '3 điều cần biết',
    quietHoursActive,
    threeThingsToKnow: [weeklyRecapText, ...radarSignals.slice(0, 2).map((r) => `${r.title}: ${r.rangeText}`)].slice(0, 3),
    weeklyRecap: {
      insufficientData,
      dataSpanDays,
      thisWeekExpenseVnd: briefing.weeklyRecap.thisWeekExpenseVnd,
      avg4WeekExpenseVnd: briefing.weeklyRecap.avg4WeekExpenseVnd,
      deltaPct: insufficientData ? null : briefing.weeklyRecap.deltaPct,
      topCategory: insufficientData ? null : briefing.weeklyRecap.topCategoryThisWeek,
      summaryText: weeklyRecapText,
    },
    radarSignals,
    alerts,
    noAlertsNotice: alerts.length === 0 ? (quietHoursActive ? 'Đang trong giờ yên lặng (22:00–07:00), cảnh báo tạm giữ tới sáng.' : 'Không có cảnh báo khẩn lúc này.') : null,
    actionSuggestions,
    mutedAlertTypes: mutedList,
    irregularIncomeRangeText: null,
  };
}

export function tryBuildMockProactiveResponse(question: string, store: Store, clockIso: string): AiAgentResponse | null {
  const q = foldVi(question);
  if (/(du bao|du doan|co nen mua|tang hay giam|gia ngay mai)/.test(q) && /(gia vang|vang sjc|co phieu|chung khoan|vnindex)/.test(q)) {
    return {
      mode: 'guardrail_blocked',
      turnId: `radar-refuse-${Date.now()}`,
      conclusion: 'FinWeave không dự báo giá vàng hay giá cổ phiếu.',
      narrative: 'Hệ thống chỉ dự báo dòng tiền, số ngày đủ tiêu và khoản định kỳ từ dữ liệu sổ của bạn — không dự báo giá vàng, chứng khoán hay forex.',
      model: 'finweave-proactive-radar-local',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      outputVerified: true,
      toolCalls: [],
      suggestedFollowUps: ['Xem 3 điều cần biết tuần này', 'Kiểm tra tăng phí ẩn định kỳ', 'Tôi còn tiêu được bao nhiêu?'].slice(0, 3),
    };
  }
  if (!/(radar du bao|3 dieu can biet|ban tin tuan|tang phi an|canh bao chu dong)/.test(q)) return null;
  const home = computeLocalAssistantHomeSummary(store, clockIso);
  return {
    mode: 'forecast_radar',
    turnId: `radar-local-${Date.now()}`,
    conclusion: home.threeThingsToKnow[0] ?? 'Đã tổng hợp Radar dự báo.',
    narrative: [`**Bản tin tuần:** ${home.weeklyRecap.summaryText}`, ...home.radarSignals.map((r) => `- **${r.title}** (${r.rangeText}): ${r.summary}`)].join('\n'),
    model: 'finweave-proactive-radar-local',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: ['compute_proactive_home'],
    toolCalls: [],
    actionSuggestions: home.actionSuggestions.slice(0, 3),
    suggestedFollowUps: home.actionSuggestions.map((a) => a.prompt).slice(0, 3),
  };
}
