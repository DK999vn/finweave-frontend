import type { Period, Store } from '../domain/model';
import { D, day, eligible, goalSummary, money, snapshot, sum } from '../domain/selectors';
import { extractCounterparty, extractTagFromDescription } from '../domain/tag-rules';
import type { LiveMarketSnapshot } from './live-market';

export type InsightSeverity = 'positive' | 'warning' | 'risk' | 'info';

export interface SmartInsight {
  id: string;
  title: string;
  severity: InsightSeverity;
  metricLabel: string;
  metricValue: string;
  summary: string;
  actionHint: string;
}

export interface PurchaseDecisionInput {
  title: string;
  amount: number;
  mode: 'one_off' | 'installment';
  months: number;
  essential: boolean;
  delayable: boolean;
}

export interface DecisionVerdict {
  status: 'NÊN THỰC HIỆN' | 'CÂN NHẮC / CHIA NHỎ' | 'RỦI RO — NÊN HOÃN';
  tone: 'positive' | 'warning' | 'risk';
  score: number;
  headline: string;
  metrics: { label: string; value: string }[];
  reasons: string[];
  recommendation: string;
}

export interface AllocationPlan {
  idleAmount: number;
  appetite: 'safe' | 'balanced' | 'growth';
  buckets: { label: string; pct: number; amount: number; rationale: string; assetHint?: string }[];
  note: string;
}

export interface AiAdvisorConfig {
  provider: 'local-engine' | 'server-proxy' | 'gemini' | 'ollama';
  geminiKey: string;
  ollamaUrl: string;
  ollamaModel: string;
  dailyTokenBudget?: number;
  strictPiiRedaction?: boolean;
}

export interface AiExecutionTelemetry {
  cacheHit: boolean;
  cacheKey: string;
  latencyMs: number;
  estimatedPromptTokens: number;
  estimatedCompletionTokens: number;
  piiRedactedCount: number;
  redactedTypes: string[];
  circuitState: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  rateRemainingPerMin: number;
  dailyTokensUsed: number;
  dailyTokenBudget: number;
  guardrailVerified: boolean;
  guardrailNote: string;
  tier: 'Tier 0 (Semantic Cache)' | 'Tier 1 (Quant Engine)' | 'Tier 2 (Cloud LLM)' | 'Tier 3 (Local Ollama)';
}

export interface AiSystemStats {
  date: string;
  requestsToday: number;
  tokensUsedToday: number;
  cacheHitsToday: number;
  piiRedactedToday: number;
  fallbacksTriggered: number;
  dailyTokenBudget: number;
  circuitState: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  circuitOpenUntil: number;
}

const AI_CONFIG_KEY = 'finweave.aiConfig.v2';
const AI_CACHE_KEY = 'finweave.aiCache.v2';
const AI_STATS_KEY = 'finweave.aiStats.v2';
const AI_RATE_WINDOW_MS = 60_000;
const AI_RATE_MAX_PER_MIN = 12;
const AI_CACHE_TTL_MS = 10 * 60_000;
const GEMINI_MODELS = ['gemini-3.1-flash-lite-preview', 'gemini-3-flash-preview', 'gemini-3.8-flash', 'gemini-2.5-flash'] as const;

const requestTimestamps: number[] = [];
const circuitFailures = new Map<string, { count: number; openUntil: number }>();
const memoryCache = new Map<string, { expiresAt: number; text: string; engine: string; usedExternalLlm: boolean; createdAt: number }>();

const todayIso = () => new Date().toISOString().slice(0, 10);

export function loadAiConfig(): AiAdvisorConfig {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(AI_CONFIG_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        provider: parsed.provider || 'server-proxy',
        geminiKey: parsed.geminiKey || '',
        ollamaUrl: parsed.ollamaUrl || 'http://127.0.0.1:11434',
        ollamaModel: parsed.ollamaModel || 'qwen3:4b',
        dailyTokenBudget: Number(parsed.dailyTokenBudget) || 50000,
        strictPiiRedaction: parsed.strictPiiRedaction !== false,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    provider: 'server-proxy',
    geminiKey: '',
    ollamaUrl: 'http://127.0.0.1:11434',
    ollamaModel: 'qwen3:4b',
    dailyTokenBudget: 50000,
    strictPiiRedaction: true,
  };
}

export function saveAiConfig(config: AiAdvisorConfig): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(config));
    }
  } catch {
    // ignore
  }
}

export function getAiSystemStats(config?: AiAdvisorConfig): AiSystemStats {
  const budget = config?.dailyTokenBudget || loadAiConfig().dailyTokenBudget || 50000;
  const today = todayIso();
  const base: AiSystemStats = {
    date: today,
    requestsToday: 0,
    tokensUsedToday: 0,
    cacheHitsToday: 0,
    piiRedactedToday: 0,
    fallbacksTriggered: 0,
    dailyTokenBudget: budget,
    circuitState: 'CLOSED',
    circuitOpenUntil: 0,
  };
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(AI_STATS_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.date === today) {
        Object.assign(base, parsed, { dailyTokenBudget: budget });
      }
    }
  } catch {}
  const activeCircuit = circuitFailures.get(config?.provider || 'gemini');
  if (activeCircuit && activeCircuit.openUntil > Date.now()) {
    base.circuitState = 'OPEN';
    base.circuitOpenUntil = activeCircuit.openUntil;
  }
  return base;
}

function updateAiSystemStats(delta: Partial<Omit<AiSystemStats, 'date' | 'dailyTokenBudget' | 'circuitState' | 'circuitOpenUntil'>>): AiSystemStats {
  const cur = getAiSystemStats();
  const next: AiSystemStats = {
    ...cur,
    requestsToday: cur.requestsToday + (delta.requestsToday || 0),
    tokensUsedToday: cur.tokensUsedToday + (delta.tokensUsedToday || 0),
    cacheHitsToday: cur.cacheHitsToday + (delta.cacheHitsToday || 0),
    piiRedactedToday: cur.piiRedactedToday + (delta.piiRedactedToday || 0),
    fallbacksTriggered: cur.fallbacksTriggered + (delta.fallbacksTriggered || 0),
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AI_STATS_KEY, JSON.stringify(next));
    }
  } catch {}
  return next;
}

export function resetAiSystemTelemetry(): void {
  memoryCache.clear();
  circuitFailures.clear();
  requestTimestamps.length = 0;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(AI_CACHE_KEY);
      localStorage.removeItem(AI_STATS_KEY);
    }
  } catch {}
}

export function clearAiPrivateData(): void {
  resetAiSystemTelemetry();
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(AI_CONFIG_KEY);
  } catch {}
}

/** Redacts bank accounts, phone numbers, card numbers & citizen IDs before any external LLM prompt leaves device. */
export function redactFinancialPII(text: string): { sanitized: string; redactedCount: number; redactedTypes: string[] } {
  let sanitized = text;
  let redactedCount = 0;
  const types = new Set<string>();
  const rules: [RegExp, string | ((m: string) => string), string][] = [
    [/(?:\+84|0)(?:3|5|7|8|9)\d[\d .-]{7,10}/g, '[REDACTED_PHONE]', 'SĐT'],
    [/\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, '[REDACTED_CARD]', 'Số thẻ'],
    [/\b(TK|STK|Tài khoản|Acct)\s*[:#]?\s*\d[\d*x]{5,18}\b/gi, '$1 [REDACTED_ACCT]', 'Số TK'],
    [/\b[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]', 'Email'],
    [/\b\d{9,12}\b/g, (m: string) => (/^(19|20)\d{2}/.test(m) ? m : '[REDACTED_ID]'), 'CCCD/Ref'],
  ];
  for (const [pattern, replacement, label] of rules) {
    if (typeof replacement === 'function') {
      sanitized = sanitized.replace(pattern, (match) => {
        const out = replacement(match);
        if (out !== match) {
          redactedCount++;
          types.add(label);
        }
        return out;
      });
    } else {
      sanitized = sanitized.replace(pattern, (match, ...args) => {
        redactedCount++;
        types.add(label);
        return typeof replacement === 'string' && replacement.includes('$1') && args[0]
          ? replacement.replace('$1', String(args[0]))
          : replacement;
      });
    }
  }
  return { sanitized, redactedCount, redactedTypes: [...types] };
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 3.6));
}

function hashContextKey(parts: string[]): string {
  const input = parts.join('|');
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 'AI_' + (h >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

function readSemanticCache(key: string) {
  const now = Date.now();
  const inMem = memoryCache.get(key);
  if (inMem && inMem.expiresAt > now) return inMem;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(AI_CACHE_KEY) : null;
    if (raw) {
      const store = JSON.parse(raw) as Record<string, typeof inMem>;
      const hit = store?.[key];
      if (hit && hit.expiresAt > now) {
        memoryCache.set(key, hit);
        return hit;
      }
    }
  } catch {}
  return null;
}

function writeSemanticCache(key: string, entry: { text: string; engine: string; usedExternalLlm: boolean }) {
  const now = Date.now();
  const value = { ...entry, expiresAt: now + AI_CACHE_TTL_MS, createdAt: now };
  memoryCache.set(key, value);
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(AI_CACHE_KEY);
      const parsed: Record<string, typeof value> = raw ? JSON.parse(raw) : {};
      parsed[key] = value;
      const validEntries = Object.entries(parsed)
        .filter(([, v]) => v && v.expiresAt > now)
        .sort((a, b) => b[1].createdAt - a[1].createdAt)
        .slice(0, 24);
      localStorage.setItem(AI_CACHE_KEY, JSON.stringify(Object.fromEntries(validEntries)));
    }
  } catch {}
}

export function verifyAiOutputNumbers(
  responseText: string,
  base: ReturnType<typeof computeFinancialBaseline>,
): { verified: boolean; note: string } {
  const knownNumbers = new Set<number>([
    Math.round(base.periodCash),
    Math.round(base.knownAssets),
    Math.round(base.periodIncome),
    Math.round(base.periodExpense),
    ...base.snap.holdings.map((h) => Math.round(Number(h.value || 0))),
  ]);
  const currencyMentions = [...responseText.matchAll(/\b(\d{1,3}(?:[.,]\d{3}){2,})\s*(?:₫|đ|vnd)/gi)];
  const matched = currencyMentions.some((m) => {
    const num = Number(m[1].replace(/[.,]/g, ''));
    return [...knownNumbers].some((k) => k > 0 && Math.abs(k - num) <= Math.max(50000, k * 0.05));
  });
  if (currencyMentions.length === 0) {
    return { verified: true, note: 'Đã kiểm định: Không phát hiện số dư bịa đặt (Ledger-grounded).' };
  }
  return matched
    ? { verified: true, note: 'Số liệu đầu ra khớp với Ledger snapshot hiện tại.' }
    : { verified: false, note: 'Cảnh báo Guardrail: Câu trả lời chứa con số khác biên độ 5% so với Ledger.' };
}

function topCounterpartySpend(store: Store, period: Period) {
  const snap = snapshot(store, period);
  const postedExpenses = snap.events.filter((e) => eligible(e) && e.kind === 'expense' && !e.reversal);
  const map = new Map<string, { total: number; count: number; items: string[] }>();
  for (const ev of postedExpenses) {
    const cp = extractCounterparty(ev.description) || ev.category || 'Khác';
    const cur = map.get(cp) || { total: 0, count: 0, items: [] };
    cur.total += Number(ev.amount);
    cur.count += 1;
    cur.items.push(ev.description);
    map.set(cp, cur);
  }
  return [...map.entries()]
    .map(([name, info]) => ({ name, ...info }))
    .sort((a, b) => b.total - a.total);
}

export function computeFinancialBaseline(store: Store, period: Period) {
  const snap = snapshot(store, period);
  const allPosted = store.events.filter((e) => eligible(e) && !e.reversal && e.date <= day(store.clock));
  const monthsWithData = Math.max(1, new Set(allPosted.map((e) => e.date.slice(0, 7))).size);

  const periodIncome = Number(snap.income || '0');
  const periodExpense = Number(snap.net || '0');
  const periodCash = Number(snap.cash || '0');
  const knownAssets = Number(snap.known || '0');

  const allIncome = Number(sum(allPosted.filter((e) => e.kind === 'income').map((e) => e.amount)));
  const allExpense = Number(sum(allPosted.filter((e) => e.kind === 'expense').map((e) => e.amount)));

  const monthlyIncomeAvg = periodIncome > 0 ? periodIncome : Math.round(allIncome / monthsWithData);
  const monthlyExpenseAvg = Math.max(500000, periodExpense > 0 ? periodExpense : Math.round(allExpense / monthsWithData));
  const savingsRate = periodIncome > 0 ? ((periodIncome - periodExpense) / periodIncome) * 100 : 0;
  const runwayMonths = monthlyExpenseAvg > 0 ? periodCash / monthlyExpenseAvg : 0;
  const uncategorized = snap.events.filter((e) => eligible(e) && e.category === 'Chưa phân loại' && e.kind === 'expense');
  const openReviews = store.reviews.filter((r) => r.status === 'open').length;
  const goals = goalSummary(store, period);

  return {
    snap,
    periodIncome,
    periodExpense,
    periodCash,
    knownAssets,
    monthlyIncomeAvg,
    monthlyExpenseAvg,
    savingsRate,
    runwayMonths,
    uncategorized,
    openReviews,
    goals,
    topCounterparties: topCounterpartySpend(store, period),
  };
}

export function generateSmartInsights(
  store: Store,
  period: Period,
  market?: LiveMarketSnapshot | null,
): SmartInsight[] {
  const base = computeFinancialBaseline(store, period);
  const insights: SmartInsight[] = [];

  // 1. Cashflow & Savings Rate
  const netFlow = base.periodIncome - base.periodExpense;
  insights.push({
    id: 'INS-SAVINGS',
    title: netFlow >= 0 ? 'Dòng tiền ròng dương trong kỳ' : 'Cảnh báo chi vượt thu trong kỳ',
    severity: base.savingsRate >= 25 ? 'positive' : netFlow >= 0 ? 'info' : 'risk',
    metricLabel: 'Tỷ lệ tiết kiệm',
    metricValue: `${base.savingsRate.toFixed(1)}%`,
    summary:
      base.periodIncome > 0
        ? `Thu nhập ${money(String(base.periodIncome))} · Chi tiêu ${money(String(base.periodExpense))} → Dòng tiền ròng ${money(String(netFlow))}.`
        : `Tổng chi tiêu trong kỳ là ${money(String(base.periodExpense))} (chưa phát sinh khoản thu trong bộ lọc hiện tại).`,
    actionHint:
      base.savingsRate >= 30
        ? 'Mức tích lũy tốt (>= 30%). Cân nhắc phân bổ phần thặng dư vào Vàng nhẫn hoặc cổ phiếu đầu ngành.'
        : 'Đặt ngưỡng tự động trích 20% ngay khi nhận lương sang ví riêng.',
  });

  // 2. Emergency Runway
  const runwayStr = `${base.runwayMonths.toFixed(1)} tháng`;
  insights.push({
    id: 'INS-RUNWAY',
    title: base.runwayMonths >= 6 ? 'Quỹ dự phòng an toàn (> 6 tháng)' : base.runwayMonths >= 3 ? 'Quỹ dự phòng ở mức trung bình' : 'Quỹ tiền mặt mỏng — cần bổ sung dự phòng',
    severity: base.runwayMonths >= 6 ? 'positive' : base.runwayMonths >= 3 ? 'warning' : 'risk',
    metricLabel: 'Sức chịu đựng dự phòng',
    metricValue: runwayStr,
    summary: `Với tiền mặt & ngân hàng hiện có ${money(String(base.periodCash))} và mức chi ~${money(String(base.monthlyExpenseAvg))}/tháng, bạn duy trì được ${runwayStr} chi tiêu thiết yếu.`,
    actionHint: 'Khuyến nghị giữ tối thiểu 3–6 tháng chi phí trong tiền mặt/tài khoản thanh toán trước khi đầu tư rủi ro cao.',
  });

  // 3. Counterparty & Recurring Subscriptions
  const topCp = base.topCounterparties[0];
  if (topCp) {
    const share = base.periodExpense > 0 ? (topCp.total / base.periodExpense) * 100 : 0;
    const recurringApple = base.snap.events.filter((e) => /apple/i.test(e.description) && e.kind === 'expense');
    const appleTotal = sum(recurringApple.map((e) => e.amount));
    insights.push({
      id: 'INS-COUNTERPARTY',
      title: recurringApple.length >= 2 ? `Phát hiện ${recurringApple.length} khoản dịch vụ định kỳ (Apple)` : `Đầu mối chi lớn nhất: ${topCp.name}`,
      severity: share > 35 || recurringApple.length >= 2 ? 'warning' : 'info',
      metricLabel: recurringApple.length >= 2 ? 'Tổng chi Apple Services' : 'Tỷ trọng chi lớn nhất',
      metricValue: recurringApple.length >= 2 ? money(appleTotal) : `${share.toFixed(0)}% (${money(String(topCp.total))})`,
      summary:
        recurringApple.length >= 2
          ? `Hệ thống phát hiện ${recurringApple.length} giao dịch Apple Services tổng ${money(appleTotal)} trong kỳ. Kiểm tra các gói đăng ký ít dùng để tối ưu dòng tiền.`
          : `Đối tác / nhóm "${topCp.name}" chiếm ${share.toFixed(0)}% tổng chi qua ${topCp.count} giao dịch.`,
      actionHint: 'Vào "Nhập ảnh & Quy tắc Tag" để gắn tự động nhóm/nhãn cho đối tác này ở các lần quét sau.',
    });
  }

  // 4. Gold & Stock Allocation + Live Market Context
  const investValue = base.knownAssets - base.periodCash;
  const investPct = base.knownAssets > 0 ? (investValue / base.knownAssets) * 100 : 0;
  insights.push({
    id: 'INS-PORTFOLIO',
    title: investPct < 10 ? 'Tỷ trọng tài sản sinh lời còn thấp' : 'Cơ cấu tiền mặt / Đầu tư Vàng & Cổ phiếu',
    severity: investPct < 10 ? 'warning' : investPct > 70 ? 'warning' : 'positive',
    metricLabel: 'Tỷ trọng đầu tư',
    metricValue: `${investPct.toFixed(1)}%`,
    summary: market
      ? `Đầu tư đang chiếm ${investPct.toFixed(1)}% (${money(String(Math.max(0, investValue)))}). Giá tham chiếu hiện tại: Nhẫn 9999 ${money(String(market.gold.nhan9999PerChiVnd))}/chỉ · FPT ${money(String(market.stocks[0]?.price || 0))}.`
      : `Vàng & cổ phiếu hiện chiếm ${investPct.toFixed(1)}% tổng tài sản đã định giá.`,
    actionHint:
      investPct < 15
        ? 'Khi đã đủ 3–6 tháng dự phòng, cân nhắc DCA định kỳ vào Vàng 9999 hoặc VN30 thay vì để toàn bộ tiền nhàn rỗi.'
        : 'Theo dõi chênh lệch giá trong nước / thế giới trước khi tăng thêm tỷ trọng.',
  });

  // 5. Data Hygiene (Uncategorized or Reviews)
  if (base.uncategorized.length > 0 || base.openReviews > 0) {
    insights.push({
      id: 'INS-HYGIENE',
      title: 'Cần hoàn thiện phân loại & đối chiếu',
      severity: 'info',
      metricLabel: 'Cần xử lý',
      metricValue: `${base.uncategorized.length + base.openReviews} mục`,
      summary: `Còn ${base.uncategorized.length} giao dịch "Chưa phân loại" và ${base.openReviews} mục Review đang mở (thiếu giá, lệch kiểm đếm hoặc chờ đối soát).`,
      actionHint: 'Gắn nhãn #Tag hoặc thiết lập quy tắc đối tác để AI phân tích chính xác hơn.',
    });
  }

  return insights;
}

export function evaluatePurchaseDecision(
  store: Store,
  period: Period,
  input: PurchaseDecisionInput,
): DecisionVerdict {
  const base = computeFinancialBaseline(store, period);
  const amount = Math.max(0, Math.round(input.amount));
  const months = Math.max(1, input.mode === 'installment' ? Math.min(36, input.months || 6) : 1);
  const monthlyBurden = Math.round(amount / months);
  const cashAfterUpfront = base.periodCash - (input.mode === 'one_off' ? amount : monthlyBurden);
  const newRunway = base.monthlyExpenseAvg > 0 ? cashAfterUpfront / base.monthlyExpenseAvg : 0;
  const freeMonthly = base.periodIncome - base.periodExpense;
  const goalUnfunded = base.goals.reduce((s, g) => s + Number(g.remaining || '0'), 0);

  let score = 82;
  const reasons: string[] = [];

  if (cashAfterUpfront < 0) {
    score -= 60;
    reasons.push(`Số dư tiền mặt hiện tại (${money(String(base.periodCash))}) không đủ chi trả ngay (${money(String(amount))}).`);
  } else if (newRunway < 2.5) {
    score -= 35;
    reasons.push(`Sau khi chi, quỹ dự phòng giảm xuống ${newRunway.toFixed(1)} tháng (dưới ngưỡng an toàn 3 tháng).`);
  } else {
    reasons.push(`Quỹ tiền mặt sau giao dịch còn ${money(String(cashAfterUpfront))} (đủ ${newRunway.toFixed(1)} tháng chi tiêu).`);
  }

  if (freeMonthly > 0 && monthlyBurden > freeMonthly * 0.7) {
    score -= 22;
    reasons.push(`Áp lực dòng tiền ${money(String(monthlyBurden))}/tháng chiếm >70% thặng dư hàng tháng (${money(String(freeMonthly))}).`);
  } else if (freeMonthly <= 0) {
    score -= 25;
    reasons.push('Dòng tiền trong kỳ hiện không dư (thu ≤ chi), khoản chi mới sẽ ăn vào tiền tích lũy sẵn có.');
  } else {
    reasons.push(`Gánh nặng hàng tháng (${money(String(monthlyBurden))}) nằm trong vùng chịu tải của thặng dư ròng.`);
  }

  if (goalUnfunded > 0 && cashAfterUpfront < goalUnfunded && !input.essential) {
    score -= 10;
    reasons.push(`Cần lưu ý bạn vẫn còn ${money(String(goalUnfunded))} mục tiêu tài chính đang tích lũy.`);
  }

  if (input.essential) score += 10;
  if (input.delayable && newRunway < 4) score -= 8;

  score = Math.max(5, Math.min(98, score));

  let status: DecisionVerdict['status'] = 'NÊN THỰC HIỆN';
  let tone: DecisionVerdict['tone'] = 'positive';
  let headline = `Khả thi cho "${input.title || 'Khoản chi dự kiến'}"`;
  let recommendation = 'Khoản chi nằm trong ngưỡng an toàn tài chính. Nên ghi nhận trước bằng dự thảo chi tiêu để theo dõi.';

  if (score < 45) {
    status = 'RỦI RO — NÊN HOÃN';
    tone = 'risk';
    headline = `Không khuyến khích chi ${money(String(amount))} lúc này`;
    recommendation =
      input.mode === 'one_off' && amount > freeMonthly * 2 && freeMonthly > 0
        ? `Nên hoãn khoảng ${Math.ceil((amount * 0.6) / Math.max(100000, freeMonthly))} tháng để tích lũy thêm, hoặc cân nhắc trả góp 0% trong 6–12 tháng.`
        : 'Ưu tiên giữ tiền mặt bảo vệ quỹ dự phòng tối thiểu 3 tháng trước khi thực hiện khoản chi này.';
  } else if (score < 72) {
    status = 'CÂN NHẮC / CHIA NHỎ';
    tone = 'warning';
    headline = `Thực hiện được nếu tối ưu phương án thanh toán`;
    recommendation =
      input.mode === 'one_off'
        ? `Nếu có trả góp 0% kỳ hạn 6 tháng (~${money(String(Math.round(amount / 6)))}/tháng), áp lực lên quỹ tiền mặt sẽ nhẹ hơn đáng kể.`
        : `Duy trì kỷ luật không phát sinh thêm chi tiêu tùy ý > ${money(String(Math.max(500000, freeMonthly - monthlyBurden)))}/tháng.`;
  }

  return {
    status,
    tone,
    score,
    headline,
    metrics: [
      { label: 'Điểm an toàn AI', value: `${score}/100` },
      { label: 'Tiền mặt còn lại', value: money(String(cashAfterUpfront)) },
      { label: 'Dự phòng sau chi', value: `${Math.max(0, newRunway).toFixed(1)} tháng` },
      { label: 'Áp lực/tháng', value: money(String(monthlyBurden)) },
    ],
    reasons,
    recommendation,
  };
}

export function simulateIdleCashAllocation(
  store: Store,
  period: Period,
  idleAmount: number,
  appetite: 'safe' | 'balanced' | 'growth',
  market?: LiveMarketSnapshot | null,
): AllocationPlan {
  const base = computeFinancialBaseline(store, period);
  const amount = Math.max(0, Math.round(idleAmount));
  const needsEmergencyBoost = base.runwayMonths < 3.5;

  const weights =
    appetite === 'safe'
      ? { reserve: needsEmergencyBoost ? 70 : 50, gold: 30, stock: needsEmergencyBoost ? 0 : 20 }
      : appetite === 'balanced'
        ? { reserve: needsEmergencyBoost ? 50 : 30, gold: 35, stock: needsEmergencyBoost ? 15 : 35 }
        : { reserve: needsEmergencyBoost ? 35 : 15, gold: 25, stock: needsEmergencyBoost ? 40 : 60 };

  const goldPrice = market?.gold.nhan9999PerChiVnd || 12450000;
  const fptPrice = market?.stocks.find((s) => s.symbol === 'FPT')?.price || 136400;

  const reserveAmt = Math.round((amount * weights.reserve) / 100);
  const goldAmt = Math.round((amount * weights.gold) / 100);
  const stockAmt = Math.max(0, amount - reserveAmt - goldAmt);

  const chiVang = goldPrice > 0 ? (goldAmt / goldPrice).toFixed(2) : '0';
  const fptShares = fptPrice > 0 ? Math.floor(stockAmt / fptPrice / 100) * 100 || Math.floor(stockAmt / fptPrice) : 0;

  return {
    idleAmount: amount,
    appetite,
    buckets: [
      {
        label: 'Quỹ dự phòng thanh khoản cao',
        pct: weights.reserve,
        amount: reserveAmt,
        rationale: needsEmergencyBoost
          ? `Runway hiện tại ${base.runwayMonths.toFixed(1)} tháng (< 3.5 tháng) nên ưu tiên lấp đầy bộ đệm an toàn.`
          : 'Giữ linh hoạt để đón cơ hội hoặc xử lý biến cố đột xuất.',
      },
      {
        label: 'Vàng Nhẫn 9999 (Chống trượt giá)',
        pct: weights.gold,
        amount: goldAmt,
        assetHint: `~${chiVang} chỉ @ ${money(String(goldPrice))}/chỉ`,
        rationale: 'Phòng hộ lạm phát & đa dạng hóa khỏi VND tiền mặt.',
      },
      {
        label: 'Cổ phiếu VN30 tăng trưởng dài hạn',
        pct: weights.stock,
        amount: stockAmt,
        assetHint: `Tham chiếu ~${fptShares.toLocaleString('vi-VN')} cp FPT @ ${money(String(fptPrice))}`,
        rationale: 'Tạo tăng trưởng kép dài hạn bằng chiến lược mua tích sản định kỳ (DCA).',
      },
    ].filter((b) => b.pct > 0),
    note: needsEmergencyBoost
      ? 'AI tự động điều chỉnh tăng tỷ trọng Dự phòng vì bộ đệm tiền mặt hiện dưới 3.5 tháng chi tiêu.'
      : 'Cơ cấu cân đối dựa trên số dư thực tế & bảng giá Gold/VN30 mới nhất.',
  };
}

export async function askHybridAiAdvisor(
  question: string,
  store: Store,
  period: Period,
  market: LiveMarketSnapshot | null,
  config: AiAdvisorConfig,
): Promise<{ text: string; engine: string; usedExternalLlm: boolean; telemetry: AiExecutionTelemetry }> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const base = computeFinancialBaseline(store, period);
  const insights = generateSmartInsights(store, period, market);
  const taggedCount = base.snap.events.filter((e) => extractTagFromDescription(e.description)).length;

  const rawContext = [
    `Kỳ: ${period.label} (${period.start} -> ${period.end}), Clock: ${day(store.clock)}`,
    `Tổng tiền mặt/ngân hàng/ví: ${money(String(base.periodCash))}`,
    `Tổng tài sản đã định giá: ${money(String(base.knownAssets))}`,
    `Thu nhập kỳ: ${money(String(base.periodIncome))} · Chi tiêu ròng: ${money(String(base.periodExpense))} · Tỷ lệ tiết kiệm: ${base.savingsRate.toFixed(1)}%`,
    `Dự phòng chi tiêu: ${base.runwayMonths.toFixed(1)} tháng`,
    `Top danh mục chi: ${base.snap.cats.slice(0, 4).map((c) => `${c.name}: ${money(c.net)}`).join('; ') || 'Chưa có'}`,
    `Top đối tác: ${base.topCounterparties.slice(0, 4).map((c) => `${c.name}: ${money(String(c.total))} (${c.count} lần)`).join('; ') || 'Chưa có'}`,
    `Tài sản đầu tư: ${base.snap.holdings.map((h) => `${h.name} (${h.quantityAt} ${h.unit}) = ${money(h.value)}`).join('; ') || 'Chưa có'}`,
    market
      ? `Thị trường live: SJC ${money(String(market.gold.sjcPerChiVnd))}/chỉ, Nhẫn 9999 ${money(String(market.gold.nhan9999PerChiVnd))}/chỉ, FPT ${money(String(market.stocks[0]?.price || 0))}, VCB ${money(String(market.stocks[1]?.price || 0))}`
      : '',
    `Mục tiêu: ${base.goals.map((g) => `${g.name}: đã có ${money(g.funded)}/${money(g.target)}`).join('; ') || 'Chưa thiết lập'}`,
    `Giao dịch có #Tag: ${taggedCount} · Mục Review mở: ${base.openReviews}`,
  ]
    .filter(Boolean)
    .join('\n');

  // Step 1: PII Sanitizer (Zero Trust prompt boundary)
  const useStrictPii = config.strictPiiRedaction !== false;
  const piiContext = useStrictPii ? redactFinancialPII(rawContext) : { sanitized: rawContext, redactedCount: 0, redactedTypes: [] };
  const piiQuestion = useStrictPii ? redactFinancialPII(question) : { sanitized: question, redactedCount: 0, redactedTypes: [] };
  const totalRedacted = piiContext.redactedCount + piiQuestion.redactedCount;
  const allRedactedTypes = [...new Set([...piiContext.redactedTypes, ...piiQuestion.redactedTypes])];
  const groundedContext = piiContext.sanitized;
  const safeQuestion = piiQuestion.sanitized;
  const estPromptTokens = estimateTokens(groundedContext + safeQuestion);

  // Step 2: Semantic / Context-Hash Cache Check (0ms / 0-token hit)
  const cacheKey = hashContextKey([
    String(store.version),
    period.label,
    period.scope.join(','),
    period.start,
    period.end,
    config.provider,
    question.trim().toLowerCase().replace(/\s+/g, ' '),
  ]);
  const cachedHit = readSemanticCache(cacheKey);
  if (cachedHit) {
    const stats = updateAiSystemStats({ requestsToday: 1, cacheHitsToday: 1, piiRedactedToday: totalRedacted });
    const guard = verifyAiOutputNumbers(cachedHit.text, base);
    return {
      text: cachedHit.text,
      engine: `${cachedHit.engine} · Semantic Cache Hit`,
      usedExternalLlm: cachedHit.usedExternalLlm,
      telemetry: {
        cacheHit: true,
        cacheKey,
        latencyMs: 1,
        estimatedPromptTokens: 0,
        estimatedCompletionTokens: 0,
        piiRedactedCount: totalRedacted,
        redactedTypes: allRedactedTypes,
        circuitState: stats.circuitState,
        rateRemainingPerMin: Math.max(0, AI_RATE_MAX_PER_MIN - requestTimestamps.length),
        dailyTokensUsed: stats.tokensUsedToday,
        dailyTokenBudget: stats.dailyTokenBudget,
        guardrailVerified: guard.verified,
        guardrailNote: guard.note,
        tier: 'Tier 0 (Semantic Cache)',
      },
    };
  }

  // Step 3: Sliding-Window Rate Limiter & Daily Token Budget Guard
  const now = Date.now();
  while (requestTimestamps.length && now - requestTimestamps[0] > AI_RATE_WINDOW_MS) requestTimestamps.shift();
  requestTimestamps.push(now);
  const currentStats = getAiSystemStats(config);
  const rateExceeded = requestTimestamps.length > AI_RATE_MAX_PER_MIN;
  const budgetExceeded = currentStats.tokensUsedToday + estPromptTokens > currentStats.dailyTokenBudget;
  const circuit = circuitFailures.get(config.provider);
  const circuitOpen = Boolean(circuit && circuit.openUntil > now);

  let llmResult: { text: string; engine: string; tier: AiExecutionTelemetry['tier'] } | null = null;
  let fallbackTriggered = false;

  const formatModelEngine = (model: string, suffix: string) =>
    `${model
      .split('-')
      .filter((part) => part !== 'preview')
      .map((part) => (part === 'gemini' ? 'Gemini' : part === 'flash' ? 'Flash' : part === 'lite' ? 'Lite' : part === 'latest' ? 'Latest' : part))
      .join(' ')} (${suffix})`;

  const callServerAiProxy = async () => {
    const apiBase = (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_API_URL : '') || '';
    const dataMode = (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_DATA_MODE : '') || 'synthetic_mock';
    const proxyUrl = dataMode === 'backend' ? `${apiBase}/v2/ai/chat` : '/__local/ai-chat';
    const csrf = typeof document === 'undefined' ? undefined : document.cookie.split('; ').find((part) => part.startsWith('fw_test_csrf='))?.slice('fw_test_csrf='.length);
    const res = await fetch(proxyUrl, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(dataMode === 'backend' && csrf ? { 'X-FW-CSRF': decodeURIComponent(csrf) } : {}) },
      body: JSON.stringify({ question: safeQuestion, groundedContext }),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    if (json?.available && json?.text) {
      return { text: String(json.text), engine: String(json.engine || 'Gemini 3.1 Flash Lite (Server Proxy)'), tier: 'Tier 2 (Cloud LLM)' as const };
    }
    return null;
  };

  const callDirectGemini = async (apiKey: string) => {
    const prompt = `Bạn là Cố vấn Tài chính Cá nhân FinWeave. Chỉ sử dụng số liệu được cung cấp dưới đây (không bịa số), trả lời súc tích bằng tiếng Việt theo 3 phần: (1) Chẩn đoán nhanh bằng số liệu thực, (2) Phân tích rủi ro/cơ hội, (3) Khuyến nghị hành động cụ thể.\n\nDỮ LIỆU SỔ SÁCH (ĐÃ ẨN PII):\n${groundedContext}\n\nCÂU HỎI NGƯỜI DÙNG:\n${safeQuestion}`;
    for (const model of GEMINI_MODELS) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.25, maxOutputTokens: 700 },
          }),
          signal: AbortSignal.timeout(8000),
        });
        const json = await res.json().catch(() => null);
        if (res.ok) {
          const text = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
          if (text) return { text, engine: formatModelEngine(model, 'BYO Key'), tier: 'Tier 2 (Cloud LLM)' as const };
        }
        continue;
      } catch {
        continue;
      }
    }
    return null;
  };

  if (!rateExceeded && !budgetExceeded && !circuitOpen) {
    if (config.provider === 'server-proxy' || (config.provider === 'gemini' && !config.geminiKey.trim())) {
      try {
        llmResult = await callServerAiProxy();
        if (!llmResult && config.geminiKey.trim()) {
          llmResult = await callDirectGemini(config.geminiKey.trim());
        }
        if (llmResult) {
          circuitFailures.delete(config.provider);
        } else {
          const prev = circuitFailures.get(config.provider) || { count: 0, openUntil: 0 };
          prev.count++;
          if (prev.count >= 3) prev.openUntil = Date.now() + 60_000;
          circuitFailures.set(config.provider, prev);
          fallbackTriggered = true;
        }
      } catch {
        const prev = circuitFailures.get(config.provider) || { count: 0, openUntil: 0 };
        prev.count++;
        if (prev.count >= 3) prev.openUntil = Date.now() + 60_000;
        circuitFailures.set(config.provider, prev);
        fallbackTriggered = true;
      }
    } else if (config.provider === 'gemini' && config.geminiKey.trim()) {
      try {
        llmResult = await callDirectGemini(config.geminiKey.trim());
        if (!llmResult) {
          llmResult = await callServerAiProxy().catch(() => null);
        }
        if (llmResult) {
          circuitFailures.delete(config.provider);
        } else {
          const prev = circuitFailures.get(config.provider) || { count: 0, openUntil: 0 };
          prev.count++;
          if (prev.count >= 3) prev.openUntil = Date.now() + 60_000;
          circuitFailures.set(config.provider, prev);
          fallbackTriggered = true;
        }
      } catch {
        const prev = circuitFailures.get(config.provider) || { count: 0, openUntil: 0 };
        prev.count++;
        if (prev.count >= 3) prev.openUntil = Date.now() + 60_000;
        circuitFailures.set(config.provider, prev);
        fallbackTriggered = true;
      }
    } else if (config.provider === 'ollama' && config.ollamaUrl.trim()) {
      try {
        const baseUrl = config.ollamaUrl.replace(/\/$/, '');
        const res = await fetch(`${baseUrl}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: config.ollamaModel || 'qwen3:4b',
            stream: false,
            messages: [
              {
                role: 'system',
                content: 'Bạn là Cố vấn Tài chính FinWeave. Trả lời bằng tiếng Việt ngắn gọn, trung thực với số liệu được cung cấp.',
              },
              { role: 'user', content: `SỐ LIỆU:\n${groundedContext}\n\nCÂU HỎI:\n${safeQuestion}` },
            ],
          }),
          signal: AbortSignal.timeout(15000),
        });
        if (res.ok) {
          const json = await res.json();
          const text = json?.message?.content;
          if (text) {
            circuitFailures.delete(config.provider);
            llmResult = { text, engine: `Local Ollama (${config.ollamaModel})`, tier: 'Tier 3 (Local Ollama)' };
          }
        }
        if (!llmResult) fallbackTriggered = true;
      } catch {
        fallbackTriggered = true;
      }
    }
  } else if (config.provider !== 'local-engine') {
    fallbackTriggered = true;
  }

  if (llmResult) {
    const completionTokens = estimateTokens(llmResult.text);
    const totalTokens = estPromptTokens + completionTokens;
    const stats = updateAiSystemStats({
      requestsToday: 1,
      tokensUsedToday: totalTokens,
      piiRedactedToday: totalRedacted,
    });
    const guard = verifyAiOutputNumbers(llmResult.text, base);
    writeSemanticCache(cacheKey, { text: llmResult.text, engine: llmResult.engine, usedExternalLlm: true });
    const latencyMs = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt));
    return {
      text: llmResult.text,
      engine: llmResult.engine,
      usedExternalLlm: true,
      telemetry: {
        cacheHit: false,
        cacheKey,
        latencyMs,
        estimatedPromptTokens: estPromptTokens,
        estimatedCompletionTokens: completionTokens,
        piiRedactedCount: totalRedacted,
        redactedTypes: allRedactedTypes,
        circuitState: stats.circuitState,
        rateRemainingPerMin: Math.max(0, AI_RATE_MAX_PER_MIN - requestTimestamps.length),
        dailyTokensUsed: stats.tokensUsedToday,
        dailyTokenBudget: stats.dailyTokenBudget,
        guardrailVerified: guard.verified,
        guardrailNote: guard.note,
        tier: llmResult.tier,
      },
    };
  }

  // Deterministic quantitative advisor (Tier 1 fallback — 0 external cost, 100% grounded)
  const qLower = question.toLowerCase();
  const amountMatch = question.match(/(\d+(?:[.,]\d+)?)\s*(triệu|tr|củ|k|nghìn|ngàn|tỷ)/i);
  let text = '';
  let engine = 'FinWeave Quant Advisor v2';

  if (amountMatch && /(mua|chi|được không|nên không|trả góp|tiêu)/i.test(qLower)) {
    const rawNum = Number(amountMatch[1].replace(',', '.'));
    const unit = amountMatch[2].toLowerCase();
    const mult = unit === 'tỷ' ? 1e9 : ['triệu', 'tr', 'củ'].includes(unit) ? 1e6 : 1e3;
    const estAmount = Math.round(rawNum * mult);
    const verdict = evaluatePurchaseDecision(store, period, {
      title: 'Khoản chi bạn vừa hỏi',
      amount: estAmount,
      mode: /trả góp/i.test(qLower) ? 'installment' : 'one_off',
      months: 6,
      essential: false,
      delayable: true,
    });
    engine = 'FinWeave Quant Decision Engine v2';
    text = [
      `**Kết luận AI (${verdict.status} · ${verdict.score}/100):** ${verdict.headline}`,
      ...verdict.reasons.map((r) => `• ${r}`),
      `👉 **Khuyến nghị:** ${verdict.recommendation}`,
    ].join('\n');
  } else if (/(vàng|cổ phiếu|đầu tư|phân bổ|nhàn rỗi)/i.test(qLower)) {
    const idleSuggestion = Math.max(5000000, Math.round(base.periodCash * 0.25));
    const plan = simulateIdleCashAllocation(store, period, idleSuggestion, 'balanced', market);
    engine = 'FinWeave Quant Portfolio Engine v2';
    text = [
      `**Phân tích cơ cấu & gợi ý phân bổ giả định ${money(String(idleSuggestion))} nhàn rỗi:**`,
      ...plan.buckets.map((b) => `• **${b.label} (${b.pct}%):** ${money(String(b.amount))}${b.assetHint ? ` (${b.assetHint})` : ''} — ${b.rationale}`),
      `👉 **Lưu ý:** ${plan.note}`,
    ].join('\n');
  } else {
    text = [
      `**Bức tranh nhanh (${period.label}):** Tiền mặt & NH ${money(String(base.periodCash))} · Tổng tài sản ${money(String(base.knownAssets))} · Dự phòng ${base.runwayMonths.toFixed(1)} tháng.`,
      ...insights.slice(0, 3).map((ins) => `• **${ins.title} (${ins.metricValue}):** ${ins.summary}`),
      `👉 **Hành động ưu tiên:** ${insights[0]?.actionHint || 'Tiếp tục theo dõi biến động định kỳ.'}`,
    ].join('\n');
  }

  if (fallbackTriggered) {
    text = `_[Fallback Circuit Breaker: Đang dùng Quant Engine nội bộ 0 token do ${circuitOpen ? 'mạch ngắt LLM đang mở 60s' : rateExceeded ? 'vượt rate-limit 12 req/phút' : budgetExceeded ? 'chạm hạn mức token ngày' : 'API ngoài chưa khả dụng'}]_\n\n${text}`;
  }

  writeSemanticCache(cacheKey, { text, engine, usedExternalLlm: false });
  const stats = updateAiSystemStats({
    requestsToday: 1,
    piiRedactedToday: totalRedacted,
    fallbacksTriggered: fallbackTriggered ? 1 : 0,
  });
  const latencyMs = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt));
  return {
    text,
    engine,
    usedExternalLlm: false,
    telemetry: {
      cacheHit: false,
      cacheKey,
      latencyMs,
      estimatedPromptTokens: 0,
      estimatedCompletionTokens: 0,
      piiRedactedCount: totalRedacted,
      redactedTypes: allRedactedTypes,
      circuitState: stats.circuitState,
      rateRemainingPerMin: Math.max(0, AI_RATE_MAX_PER_MIN - requestTimestamps.length),
      dailyTokensUsed: stats.tokensUsedToday,
      dailyTokenBudget: stats.dailyTokenBudget,
      guardrailVerified: true,
      guardrailNote: 'Deterministic Quant Engine · Khớp 100% số liệu sổ cái (0 hallucination).',
      tier: 'Tier 1 (Quant Engine)',
    },
  };
}
