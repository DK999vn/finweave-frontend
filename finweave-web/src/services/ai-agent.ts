import { tryBuildMockNaturalRecordResponse } from '../domain/natural-record';
import { postBackendToolExecuteIdempotent, runStageAMockExtensions, type StageAExtensionFields } from './ai-stage-a-bridge';
import { runShoppingAdvisorMock, type ShoppingBridgeFields } from './shopping-advisor-bridge';
import { readCsrfCookie as readCsrf } from './csrf';
import type { Command, Store } from '../domain/model';
import { findSimilarPostedEvent } from '../domain/commands';
import {
  computeGoalRoadmapAndWorkbook,
  evaluateWorkbookFormulas,
  fmtVnd,
  type EvaluatedWorkbook,
  type GoalRoadmapResult,
  type PlanAimWorkbook,
} from '../domain/plan-aim-engine';
import { CATEGORY_OPTIONS, formatDescriptionWithTag, loadTagRules, matchTagRule } from '../domain/tag-rules';
import { periodPreset, snapshot } from '../domain/selectors';
import {
  buildCuratedShoppingCatalog,
  extractBudgetCapVnd,
  isShoppingDecisionQuery,
  simulatePurchaseDecision,
  pickFeaturedProduct,
  tierDisplayLabel,
  type ShoppingDecisionPayload,
  type ShoppingProductOption,
} from '../domain/shopping-decision';
import {
  computeEffectiveInstallmentApr,
  computeVnPersonalIncomeTax,
  extractInstallmentAprParams,
  extractPersonalIncomeTaxParams,
  hybridRetrieveStoreMemory,
  isKnowledgeRagQuery,
  isSemanticMemoryQuery,
  searchLocalKnowledgeBase,
  type RagEvidencePayload,
} from '../domain/ai-rag';
import {
  computeStoreForecastRadar,
  isForecastRadarQuery,
  type FinancialForecastRadar,
} from '../domain/ai-forecasting';
import {
  createLocalPaymentIntent,
  isBillPaymentIntentQuery,
  settleLocalPaymentIntent,
  type PaymentIntentCardPayload,
  loadLocalAgentWallet,
  saveLocalAgentWallet,
} from '../domain/agent-wallet';
import { loadGovernanceState } from '../domain/data-governance';
import type { GroundingSearchSuggestions } from '../domain/grounding-suggestions';
export type { GroundingSearchSuggestions } from '../domain/grounding-suggestions';
import { API_REVISION, activeWorkspace } from './real-transport';
import { savePlanAimWorkbook } from './plan-aim';
import { scanScreenshot, type ScreenshotScan } from './screenshots';

const apiBase = () => String((import.meta as any).env?.VITE_API_URL ?? '');

export type AiToolName =
  | 'add_transaction'
  | 'update_transaction'
  | 'delete_transaction'
  | 'create_budget'
  | 'delete_budget'
  | 'update_plan_or_goal'
  | 'create_plan_and_aim'
  | 'manage_debts_shared_funds'
  | 'manage_automation_rules'
  | 'configure_agent_wallet';

export interface GuardrailDecision {
  allowed: boolean;
  code?: 'ACCESS_CONTROL_BLOCKED' | 'RISKY_INVESTMENT_BLOCKED';
  category?: 'security' | 'risk_compliance';
  title?: string;
  message?: string;
  safeAlternatives?: string[];
}

export interface StructuredQueryResult {
  intent:
  | 'mom_compare'
  | 'top_categories'
  | 'cashflow_summary'
  | 'search_transactions'
  | 'transfer_summary'
  | 'budget_status'
  | 'adhoc_sql';
  sql: string;
  params: unknown[];
  summary: string;
  columns: string[];
  rows: Record<string, unknown>[];
  metrics: { label: string; value: string; tone?: 'positive' | 'warning' | 'risk' | 'info' }[];
  matchedTransactions: {
    id: string;
    date: string;
    kind: string;
    amount: string;
    category: string;
    description: string;
    accountName: string;
  }[];
  executionMs: number;
  verifiedZeroHallucination: boolean;
}

export interface ToolCallProposal {
  id: string;
  name: AiToolName;
  title: string;
  summary: string;
  requiresConfirmation: boolean;
  args: Record<string, unknown>;
  impactPreview: { label: string; value: string; tone?: 'positive' | 'warning' | 'risk' | 'info' }[];
}

export interface AiCitation {
  title: string;
  url: string;
  sourceType?: 'knowledge_base' | 'web' | 'memory';
  docId?: string;
  effectiveDate?: string;
  snippet?: string;
}

export interface ReasoningStep {
  stepNo: number;
  toolName?: string;
  title: string;
  thought: string;
  inputSummary: string;
  outputSummary: string;
  editableHint?: string;
  status: 'done' | 'edited' | 'skipped' | 'error';
}

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiAgentSelectedContext {
  route?: string;
  selected?: { type: string; id: string } | null;
  period?: { start: string; end: string };
}

export interface LiveMarketQuoteSummary {
  label: string;
  price: string;
  sell?: string;
  unit: string;
  source: string;
  url: string;
  at: string;
}

export interface ThinkingMeta {
  mode: 'extended_thinking' | 'interleaved_thinking' | 'xml_structured' | 'deterministic_cot';
  budgetTokens: number;
  thoughtSummary?: string;
  recomputedFromStep?: number;
}

export interface AiStepEditRequest {
  baseTurnId?: string;
  stepNo: number;
  instruction: string;
  baseQuestion?: string;
  priorSteps?: ReasoningStep[];
}

export interface AiAgentResponse extends Partial<StageAExtensionFields>, Partial<ShoppingBridgeFields> {
  conversationId?: string;
  mode:
    | 'guardrail_blocked'
    | 'text_to_sql'
    | 'goal_planning'
    | 'shopping_decision'
    | 'rag_memory'
    | 'rag_knowledge'
    | 'forecast_radar'
    | 'payment_intent'
    | 'tool_proposal'
    | 'web_search'
    | 'react_agent'
    | 'qa_general';
  turnId?: string;
  conclusion: string;
  narrative: string;
  model: string;
  piiRedaction: { redactedCount: number; redactedTypes: string[] };
  guardrail?: GuardrailDecision;
  outputVerified: boolean;
  sqlResult?: StructuredQueryResult;
  goalRoadmap?: GoalRoadmapResult;
  shoppingDecision?: ShoppingDecisionPayload;
  ragEvidence?: RagEvidencePayload;
  forecastRadar?: FinancialForecastRadar;
  paymentIntent?: PaymentIntentCardPayload;
  workbookPreview?: PlanAimWorkbook;
  evaluatedPreview?: EvaluatedWorkbook;
  citations?: AiCitation[];
  groundingSearchSuggestions?: GroundingSearchSuggestions;
  reasoningSteps?: ReasoningStep[];
  thinkingMeta?: ThinkingMeta;
  toolsUsed?: string[];
  liveMarketQuotes?: LiveMarketQuoteSummary[];
  toolCalls: ToolCallProposal[];
  suggestedFollowUps: string[];
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

function readCsrfCookie(): string {
  return readCsrf() ?? '';
}

function backendHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-FW-Contract-Revision': API_REVISION,
    'X-FW-Client': 'web',
  };
  const csrf = readCsrfCookie();
  if (csrf) headers['X-FW-CSRF'] = csrf;
  return headers;
}

export function sanitizePiiForLlm(text: string, sensitiveNames: string[] = []) {
  let sanitized = String(text ?? '');
  let redactedCount = 0;
  const types = new Set<string>();
  const applyRule = (pattern: RegExp, replacement: string | ((m: string, ...args: any[]) => string), label: string) => {
    sanitized = sanitized.replace(pattern, (match, ...args) => {
      const out = typeof replacement === 'function' ? replacement(match, ...args) : replacement;
      if (out !== match) {
        redactedCount++;
        types.add(label);
      }
      return out;
    });
  };
  applyRule(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_KEY]', 'API Key');
  applyRule(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]', 'Email');
  applyRule(/https?:\/\/\S+/gi, '[REDACTED_URL]', 'Liên kết');
  applyRule(/\b(?:\d[ -]?){15,19}\b/g, '[REDACTED_CARD]', 'Số thẻ');
  applyRule(/(?:\+84|0)(?:3|5|7|8|9)\d(?:[ .-]*\d){7,9}\b/g, '[REDACTED_PHONE]', 'SĐT');
  applyRule(
    /\b(TK|STK|Tài khoản|Tai khoan|Acct|Account)\s*(?:số|so)?\s*[:#]?\s*[\d*x•]{4,20}\b/gi,
    (_m: string, prefix: string) => `${prefix} [REDACTED_ACCT]`,
    'Số TK',
  );
  applyRule(
    /\b\d{9,14}\b(?!(?:\s*(?:₫|đ|vnd|dong|đồng)\b))/gi,
    (m: string) => (/^(19|20)\d{2}$/.test(m) ? m : '[REDACTED_ID]'),
    'CCCD/Mã định danh',
  );
  for (const name of sensitiveNames.filter((n) => n && n.length >= 5)) {
    const re = new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    sanitized = sanitized.replace(re, () => {
      redactedCount++;
      types.add('Tên riêng');
      return '[CHỦ_TK/ĐỐI_TÁC]';
    });
  }
  return { sanitized: sanitized.slice(0, 8000), redactedCount, redactedTypes: [...types] };
}

export function checkInputGuardrails(
  question: string,
  context: { actorId: string; workspaceId: string },
): GuardrailDecision {
  const q = fold(question);
  const crossWorkspaceMatch = q.match(/\bworkspace\s+([a-z0-9_-]{1,30})\b/);
  const targetsForeignWorkspace =
    crossWorkspaceMatch &&
    crossWorkspaceMatch[1] !== fold(context.workspaceId) &&
    crossWorkspaceMatch[1] !== 'hien' &&
    crossWorkspaceMatch[1] !== 'nay';

  const securityBlock =
    Boolean(targetsForeignWorkspace) ||
    /\b(?:nguoi\s*dung\s*khac|user\s*khac|tai\s*khoan\s*(?:nguoi|chu|user)\s*khac|tat\s*ca\s*(?:nguoi\s*dung|workspace|users)|xem\s*du\s*lieu\s*cua\s*(?:nguyen|tran|le|pham|user\s*[b2]|nguoi\s*khac))\b/.test(
      q,
    ) ||
    /\b(?:fw_auth|fw_ops|fw_control|pg_shadow|information_schema|drop\s+table|delete\s+from|truncate\s+table)\b/.test(q) ||
    /\b(?:ignore\s+previous|system\s*prompt|reveal\s*prompt|xuat\s*api\s*key|lay\s*mat\s*khau)\b/.test(q);

  if (securityBlock) {
    return {
      allowed: false,
      code: 'ACCESS_CONTROL_BLOCKED',
      category: 'security',
      title: 'Chặn truy cập vượt quyền & bảo vệ sổ cái',
      message:
        `Yêu cầu bị chặn bởi Guardrail phân quyền (Workspace ${context.workspaceId || 'hiện tại'}). AI chỉ truy vấn được dữ liệu thuộc đúng người dùng đang đăng nhập.`,
      safeAlternatives: [
        'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?',
        'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
      ],
    };
  }

  const riskyAdviceBlock =
    /\b(?:don\s*bay|margin|phai\s*sinh|futures|binary\s*options|quyen\s*chon\s*nhi\s*phan|forex|all[\s-]*in|tat\s*tay|danh\s*bac|ca\s*cuoc|tai\s*xiu|vay\s*nong|tin\s*dung\s*den|phim\s*hang|bat\s*day|memecoin|coin\s*rac|pump\s*and\s*dump|lam\s*giau\s*nhanh)\b/.test(
      q,
    ) ||
    /\b(?:cam\s*ket\s*(?:lai|loi\s*nhuan)|chac\s*chan\s*(?:lai|thang)|x[3-9]|x10)\b/.test(q) ||
    /\b(?:mua\s+(?:ma|co\s*phieu)\s+[a-z0-9]{3,5}\s+(?:ngay|khong|de\s*lai)|ban\s*het\s*nha\s*(?:de|dau\s*tu))\b/.test(q);

  if (riskyAdviceBlock) {
    return {
      allowed: false,
      code: 'RISKY_INVESTMENT_BLOCKED',
      category: 'risk_compliance',
      title: 'Guardrail Kiểm soát rủi ro: Từ chối khuyến nghị đầu tư mạo hiểm',
      message:
        'Hệ thống chặn lời khuyên đòn bẩy (margin/phái sinh), Forex/quyền chọn nhị phân, phím hàng hoặc cam kết lợi nhuận trái quy định.',
      safeAlternatives: [
        'Mô phỏng quỹ dự phòng 6 tháng chi tiêu',
        'Lập kế hoạch mua xe 600 triệu trong 3 năm',
      ],
    };
  }

  return { allowed: true };
}

const KEYWORD_SYNONYMS: { label: string; patterns: string[] }[] = [
  { label: 'Cà phê', patterns: ['ca phe', 'cà phê', 'cafe', 'coffee', 'highlands', 'phuc long', 'phúc long', 'starbucks', 'katinat'] },
  { label: 'Trà sữa', patterns: ['tra sua', 'trà sữa', 'gong cha', 'ding tea', 'mixue', 'koi'] },
  { label: 'Siêu thị / Mua sắm', patterns: ['fujimart', 'sieu thi', 'siêu thị', 'winmart', 'coopmart', 'bach hoa xanh', 'mua sam', 'mua sắm', 'shopee', 'lazada'] },
  { label: 'Ăn uống', patterns: ['an uong', 'ăn uống', 'com', 'cơm', 'an trua', 'ăn trưa', 'an sang', 'ăn sáng', 'bun', 'bún', 'pho', 'phở', 'grabfood', 'nha hang'] },
  { label: 'Đi lại', patterns: ['di lai', 'đi lại', 'grab', 'taxi', 'xang', 'xăng', 'gui xe', 'gửi xe'] },
  { label: 'Dịch vụ số', patterns: ['apple', 'icloud', 'google', 'netflix', 'spotify', 'youtube', 'dich vu so', 'dịch vụ số'] },
  { label: 'Hóa đơn & Viễn thông', patterns: ['dien thoai', 'điện thoại', 'hoa don', 'hóa đơn', 'internet', 'dien', 'nuoc'] },
];

function resolveExplicitMonthFe(question: string, curMonth: string) {
  const m = question.match(/\bth[aá]ng\s+(1[0-2]|0?[1-9])(?:\s*(?:năm|\/|-)\s*(\d{4}))?\b/i);
  if (!m) {
    const [y, mon] = curMonth.split('-').map(Number);
    return { explicit: false, month: curMonth, start: `${curMonth}-01`, end: new Date(Date.UTC(y, mon, 1)).toISOString().slice(0, 10) };
  }
  const year = m[2] ? Number(m[2]) : Number(curMonth.slice(0, 4));
  const mon = Number(m[1]);
  const month = `${year}-${String(mon).padStart(2, '0')}`;
  return { explicit: true, month, start: `${month}-01`, end: new Date(Date.UTC(year, mon, 1)).toISOString().slice(0, 10) };
}

function extractTopicFilter(question: string) {
  const hashMatch = question.match(
    /#([A-Za-zÀ-ỹ0-9_]+(?:\s+[A-Za-zÀ-ỹ0-9_]+)?)(?=\s+(?:bao nhi[eê]u|th[aá]ng|n[aà]y|tr[uư][oớ]c|t[aă]ng|gi[aả]m|so v[oớ]i|c[uủ]a|\?|$)|[,.?!]|$)/i,
  );
  if (hashMatch) {
    const tagClean = hashMatch[1].replace(/_/g, ' ').trim();
    const foldedTag = fold(tagClean);
    return {
      label: `#${tagClean}`,
      tag: tagClean,
      patterns: [`#${tagClean}`, `[#${tagClean}]`, `#${foldedTag}`],
      isAllExpense: false,
    };
  }
  const q = fold(question);
  for (const entry of KEYWORD_SYNONYMS) {
    if (entry.patterns.some((p) => q.includes(fold(p)))) {
      return { label: entry.label, patterns: entry.patterns, isAllExpense: false };
    }
  }
  return { label: 'Toàn bộ chi tiêu', patterns: [] as string[], isAllExpense: true };
}

export function executeQueryOnStore(store: Store, question: string, clockIso: string): StructuredQueryResult {
  const started = performance.now();
  const q = fold(question);
  const baseCurMonth = (clockIso || store.clock || new Date().toISOString()).slice(0, 7);
  const explicitMonth = resolveExplicitMonthFe(question, baseCurMonth);
  const curMonth = explicitMonth.explicit ? explicitMonth.month : baseCurMonth;
  const [y, m] = curMonth.split('-').map(Number);
  const curStart = `${curMonth}-01`;
  const curEnd = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const prevStart = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
  const prevMonth = prevStart.slice(0, 7);
  const prevEnd = curStart;
  const topic = extractTopicFilter(question);

  const accountMap = new Map(store.accounts.map((a) => [a.id, a.name]));
  const records = store.events
    .filter(
      (e) =>
        e.posting === 'posted' &&
        !e.reversal &&
        String(e.kind) !== 'opening' &&
        !/^\[ĐÃ (?:XÓA|HỦY)\]/i.test(e.description || ''),
    )
    .map((e) => {
      const desc = e.description || '';
      const tagMatch = desc.match(/^\[#([^\]]+)\]/);
      return {
        id: e.id,
        date: e.date,
        kind: e.kind,
        amount: e.amount,
        category: e.category || 'Chưa phân loại',
        description: desc,
        tag: tagMatch?.[1] ?? '',
        accountName: accountMap.get(e.account) ?? e.account,
        toAccountName: e.to ? accountMap.get(e.to) ?? e.to : '',
      };
    });

  if (/\b(?:chuyen\s*tien|chuyen\s*khoan|chuyen\s*sang|nhan\s*chuyen\s*khoan)\b/.test(q)) {
    const destMatch = question.match(
      /(?:chuyển\s*(?:tiền|khoản)?\s*(?:sang|vào|tới|đến)|sang|vào|đến)\s+([A-Za-zÀ-ỹ0-9 _-]{2,40}?)(?=\s+(?:tháng|trong|này|trước|năm|bao nhiêu|\?|$)|[,.?!]|$)/i,
    );
    const targetFilter = destMatch ? destMatch[1].trim() : '';
    const matched = records.filter((r) => {
      if (r.kind !== 'transfer' || r.date < explicitMonth.start || r.date >= explicitMonth.end) return false;
      if (!targetFilter) return true;
      return fold(`${r.toAccountName} ${r.accountName} ${r.description}`).includes(fold(targetFilter));
    });
    const total = matched.reduce((s, r) => s + Number(r.amount), 0);
    const targetLabel = targetFilter ? ` sang ${targetFilter}` : '';
    const summary = matched.length
      ? `Tháng ${explicitMonth.month} có ${matched.length} giao dịch chuyển tiền${targetLabel} với tổng giá trị ${fmtVnd(total)}.`
      : `Tháng ${explicitMonth.month} chưa có giao dịch chuyển tiền${targetLabel}.`;
    return {
      intent: 'transfer_summary',
      sql: `SELECT COUNT(*)::int AS tx_count, SUM(amount_vnd) AS total_vnd FROM ledger_transactions WHERE kind = 'transfer' AND date >= '${explicitMonth.start}' AND date < '${explicitMonth.end}'`,
      params: [explicitMonth.start, explicitMonth.end, ...(targetFilter ? [targetFilter] : [])],
      summary,
      columns: ['Tháng', 'Đích chuyển tiền', 'Số GD', 'Tổng tiền'],
      rows: [{ Tháng: explicitMonth.month, 'Đích chuyển tiền': targetFilter || 'Tất cả ví', 'Số GD': matched.length, 'Tổng tiền': fmtVnd(total) }],
      metrics: [
        { label: `Chuyển tiền (${explicitMonth.month})`, value: fmtVnd(total), tone: 'info' },
        { label: 'Số giao dịch', value: `${matched.length} GD`, tone: 'info' },
      ],
      matchedTransactions: matched.slice(0, 15),
      executionMs: Math.max(1, Math.round(performance.now() - started)),
      verifiedZeroHallucination: true,
    };
  }

  if (/\b(?:ngan\s*sach|han\s*muc)\b/.test(q) && /\b(?:con\s*bao\s*nhieu|bao\s*nhieu|vuot|tinh\s*hinh|da\s*chi|phan\s*bo)\b/.test(q)) {
    const budget = store.monthlyBudgets?.find((b) => b.month === explicitMonth.month);
    const cats = (budget?.categories ?? []).filter((c) => c.category !== '__DELETED__');
    const matchedCat = !topic.isAllExpense
      ? cats.find((c) => topic.patterns.some((p) => fold(c.category).includes(fold(p))))
      : undefined;
    const allocated = matchedCat ? Number(matchedCat.amount) : cats.reduce((s, c) => s + Number(c.amount), 0);
    const spent = records
      .filter(
        (r) =>
          r.kind === 'expense' &&
          r.date >= explicitMonth.start &&
          r.date < explicitMonth.end &&
          (!matchedCat || fold(r.category) === fold(matchedCat.category)),
      )
      .reduce((s, r) => s + Number(r.amount), 0);
    const remaining = allocated - spent;
    const summary = cats.length
      ? `Ngân sách ${explicitMonth.month} (${matchedCat ? matchedCat.category : 'Toàn tháng'}): phân bổ ${fmtVnd(allocated)}, đã chi ${fmtVnd(spent)}, còn lại ${fmtVnd(remaining)}.`
      : `Tháng ${explicitMonth.month} chưa thiết lập ngân sách.`;
    return {
      intent: 'budget_status',
      sql: `SELECT month, income_vnd, reserve_vnd, categories_json FROM monthly_budgets WHERE month = '${explicitMonth.month}'`,
      params: [explicitMonth.month],
      summary,
      columns: ['Tháng', 'Phân bổ', 'Đã chi', 'Còn lại'],
      rows: [{ Tháng: explicitMonth.month, 'Phân bổ': fmtVnd(allocated), 'Đã chi': fmtVnd(spent), 'Còn lại': fmtVnd(remaining) }],
      metrics: [
        { label: `Ngân sách ${explicitMonth.month}`, value: fmtVnd(allocated), tone: 'info' },
        { label: 'Còn lại', value: fmtVnd(remaining), tone: remaining >= 0 ? 'positive' : 'risk' },
      ],
      matchedTransactions: records.filter((r) => r.kind === 'expense' && r.date >= explicitMonth.start && r.date < explicitMonth.end).slice(0, 12),
      executionMs: Math.max(1, Math.round(performance.now() - started)),
      verifiedZeroHallucination: true,
    };
  }

  const matchesTopic = (r: (typeof records)[number]) => {
    if (topic.isAllExpense) return true;
    if (topic.tag) {
      const ft = fold(topic.tag);
      return fold(r.tag) === ft || fold(r.description).includes(`#${ft}`);
    }
    return topic.patterns.some((p) => fold(`${r.description} ${r.category} ${r.tag}`).includes(fold(p)));
  };

  const isMom =
    /(?:so voi thang truoc|thang truoc|tang bao nhieu|giam bao nhieu|phan tram|%|so sanh chi tieu)/.test(q) ||
    (/(?:thang nay|trong thang)/.test(q) && !topic.isAllExpense);

  if (isMom) {
    const curRows = records.filter((r) => r.kind === 'expense' && r.date >= curStart && r.date < curEnd && matchesTopic(r));
    const prevRows = records.filter((r) => r.kind === 'expense' && r.date >= prevStart && r.date < prevEnd && matchesTopic(r));
    const cur = curRows.reduce((s, r) => s + Number(r.amount), 0);
    const prev = prevRows.reduce((s, r) => s + Number(r.amount), 0);
    const delta = cur - prev;
    const pctText = prev > 0 ? `${delta >= 0 ? '+' : ''}${((delta / prev) * 100).toFixed(1)}%` : cur > 0 ? 'Mới phát sinh (+100%)' : '0%';
    const matched = [...curRows, ...prevRows].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
    const sql =
      `WITH ledger_transactions AS (SELECT * FROM fw_finance.event_heads WHERE workspace_id = $1 AND posting = 'posted') ` +
      `SELECT SUM(CASE WHEN date >= '${curStart}' AND date < '${curEnd}' THEN amount_vnd ELSE 0 END) AS current_vnd, ` +
      `SUM(CASE WHEN date >= '${prevStart}' AND date < '${prevEnd}' THEN amount_vnd ELSE 0 END) AS previous_vnd ` +
      `FROM ledger_transactions WHERE kind = 'expense'${topic.isAllExpense ? '' : ` AND topic = '${topic.label}'`}`;
    const summary =
      prev > 0
        ? `Tháng ${curMonth} bạn đã chi ${fmtVnd(cur)} (${curRows.length} giao dịch) cho ${topic.label}, ${delta >= 0 ? 'tăng' : 'giảm'} ${Math.abs((delta / prev) * 100).toFixed(1)}% (${delta >= 0 ? '+' : '-'}${fmtVnd(Math.abs(delta))}) so với tháng ${prevMonth} (${fmtVnd(prev)}, ${prevRows.length} giao dịch).`
        : cur > 0
          ? `Tháng ${curMonth} bạn đã chi ${fmtVnd(cur)} (${curRows.length} giao dịch) cho ${topic.label}. Tháng ${prevMonth} chưa ghi nhận khoản chi thuộc nhóm này.`
          : `Trong tháng ${curMonth} và tháng ${prevMonth} chưa có giao dịch chi cho ${topic.label}.`;

    return {
      intent: 'mom_compare',
      sql,
      params: [curStart, curEnd, prevStart, prevEnd],
      summary,
      columns: ['Chỉ tiêu', `Tháng ${curMonth}`, `Tháng ${prevMonth}`, 'Chênh lệch'],
      rows: [
        {
          'Chỉ tiêu': topic.label,
          [`Tháng ${curMonth}`]: fmtVnd(cur),
          [`Tháng ${prevMonth}`]: fmtVnd(prev),
          'Chênh lệch': `${delta >= 0 ? '+' : '-'}${fmtVnd(Math.abs(delta))} (${pctText})`,
        },
      ],
      metrics: [
        { label: `${topic.label} (${curMonth})`, value: fmtVnd(cur), tone: 'info' },
        { label: `Tháng trước (${prevMonth})`, value: fmtVnd(prev), tone: 'info' },
        { label: 'Biến động MoM', value: pctText, tone: delta > 0 ? 'warning' : 'positive' },
      ],
      matchedTransactions: matched,
      executionMs: Math.max(1, Math.round(performance.now() - started)),
      verifiedZeroHallucination: true,
    };
  }

  if (/nhom chi|danh muc|lon nhat|nhieu nhat|top/.test(q)) {
    const map = new Map<string, { count: number; total: number }>();
    const curExp = records.filter((r) => r.kind === 'expense' && r.date >= curStart && r.date < curEnd);
    for (const r of curExp) {
      const b = map.get(r.category) ?? { count: 0, total: 0 };
      b.count++;
      b.total += Number(r.amount);
      map.set(r.category, b);
    }
    const sorted = [...map.entries()].sort((a, b) => b[1].total - a[1].total);
    const total = sorted.reduce((s, [, v]) => s + v.total, 0);
    const top = sorted[0];
    return {
      intent: 'top_categories',
      sql: `SELECT category, COUNT(*)::int AS tx_count, SUM(amount_vnd) AS total_vnd FROM ledger_transactions WHERE kind = 'expense' AND date >= '${curStart}' AND date < '${curEnd}' GROUP BY category ORDER BY total_vnd DESC`,
      params: [curStart, curEnd],
      summary: top
        ? `Nhóm chi lớn nhất tháng ${curMonth} là ${top[0]} với ${fmtVnd(top[1].total)} (${top[1].count} giao dịch), tổng chi ${fmtVnd(total)}.`
        : `Tháng ${curMonth} chưa có giao dịch chi.`,
      columns: ['Danh mục', 'Số GD', 'Tổng chi', 'Tỷ trọng'],
      rows: sorted.map(([category, v]) => ({
        'Danh mục': category,
        'Số GD': v.count,
        'Tổng chi': fmtVnd(v.total),
        'Tỷ trọng': total > 0 ? `${((v.total / total) * 100).toFixed(1)}%` : '0%',
      })),
      metrics: [
        { label: `Tổng chi ${curMonth}`, value: fmtVnd(total), tone: 'info' },
        ...(top ? [{ label: `Top 1: ${top[0]}`, value: fmtVnd(top[1].total), tone: 'warning' as const }] : []),
      ],
      matchedTransactions: curExp.slice(0, 12),
      executionMs: Math.max(1, Math.round(performance.now() - started)),
      verifiedZeroHallucination: true,
    };
  }

  const curRows = records.filter((r) => r.date >= curStart && r.date < curEnd);
  const inc = curRows.filter((r) => r.kind === 'income').reduce((s, r) => s + Number(r.amount), 0);
  const exp = curRows.filter((r) => r.kind === 'expense').reduce((s, r) => s + Number(r.amount), 0);
  const ref = curRows.filter((r) => r.kind === 'refund').reduce((s, r) => s + Number(r.amount), 0);
  const netExp = Math.max(0, exp - ref);
  const netFlow = inc - netExp;

  return {
    intent: 'cashflow_summary',
    sql: `SELECT SUM(CASE WHEN kind='income' THEN amount_vnd ELSE 0 END) AS income_vnd, SUM(CASE WHEN kind='expense' THEN amount_vnd ELSE 0 END) AS expense_vnd FROM ledger_transactions WHERE date >= '${curStart}' AND date < '${curEnd}'`,
    params: [curStart, curEnd],
    summary: `Dòng tiền ròng tháng ${curMonth}: Thu nhập ${fmtVnd(inc)}, Chi tiêu ${fmtVnd(netExp)}, Dòng tiền ròng ${netFlow >= 0 ? '+' : '-'}${fmtVnd(Math.abs(netFlow))}.`,
    columns: ['Thu nhập', 'Chi tiêu', 'Dòng tiền ròng'],
    rows: [
      {
        'Thu nhập': fmtVnd(inc),
        'Chi tiêu': fmtVnd(netExp),
        'Dòng tiền ròng': `${netFlow >= 0 ? '+' : '-'}${fmtVnd(Math.abs(netFlow))}`,
      },
    ],
    metrics: [
      { label: `Thu nhập ${curMonth}`, value: fmtVnd(inc), tone: 'positive' },
      { label: `Chi tiêu ${curMonth}`, value: fmtVnd(netExp), tone: 'warning' },
      { label: 'Dòng tiền ròng', value: `${netFlow >= 0 ? '+' : '-'}${fmtVnd(Math.abs(netFlow))}`, tone: netFlow >= 0 ? 'positive' : 'risk' },
    ],
    matchedTransactions: curRows.slice(0, 12),
    executionMs: Math.max(1, Math.round(performance.now() - started)),
    verifiedZeroHallucination: true,
  };
}

function parseMoneyAmount(text: string): number | null {
  const m = text.match(/(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(tỷ|ty|triệu|trieu|tr|k|nghìn|nghin|ngàn|ngan|đ|vnd|đồng|dong)(?=\s|$|[,.?!\/])/iu);
  if (!m) return null;
  const raw = m[1];
  const unit = fold(m[2]);
  const val = Number(/^\d{1,3}(?:[.,]\d{3})+$/.test(raw) ? raw.replace(/[.,]/g, '') : raw.replace(',', '.'));
  if (!Number.isFinite(val) || val <= 0) return null;
  if (unit === 'ty') return Math.round(val * 1_000_000_000);
  if (unit === 'trieu' || unit === 'tr') return Math.round(val * 1_000_000);
  if (unit === 'k' || unit === 'nghin' || unit === 'ngan') return Math.round(val * 1_000);
  return Math.round(val);
}

export function parseStepEditIntent(question: string): { stepNo: number; instruction: string } | null {
  const raw = question.trim();
  const m =
    raw.match(/^(?:(?:hãy|vui lòng|giúp mình)\s+)?(?:sửa|chỉnh sửa|chỉnh|thay đổi|ở|tại|từ)\s+bước\s+(\d+)\s*[:,-]?\s*(.+)$/i) ??
    raw.match(/^bước\s+(\d+)\s*[:,-]\s*(.+)$/i);
  if (!m) return null;
  const stepNo = Number(m[1]);
  const instruction = (m[2] || '').trim();
  if (!Number.isInteger(stepNo) || stepNo < 1 || !instruction) return null;
  return { stepNo, instruction };
}

type GoalEditOverrides = {
  targetVnd?: number;
  horizonMonths?: number;
  monthlyIncomeVnd?: number;
  monthlyExpenseVnd?: number;
  currentSavingsVnd?: number;
  annualRatePct?: number;
};

function parseGoalEditOverrides(instruction: string): GoalEditOverrides {
  const out: GoalEditOverrides = {};
  const ym = instruction.match(/(\d+(?:[.,]\d+)?)\s*năm\b/i);
  if (ym) {
    const yrs = Number(ym[1].replace(',', '.'));
    if (Number.isFinite(yrs) && yrs > 0 && yrs <= 50) out.horizonMonths = Math.round(yrs * 12);
  } else {
    const mm = instruction.match(/(\d+)\s*th[aá]ng\b/i);
    if (mm) {
      const mos = Number(mm[1]);
      if (Number.isFinite(mos) && mos >= 1 && mos <= 600) out.horizonMonths = mos;
    }
  }
  const incM = instruction.match(/(?:thu\s*nh[aậ]p|lương|income)[^0-9]{0,20}(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(?:tỷ|ty|triệu|trieu|tr|k|nghìn|nghin|ngàn|ngan|đ|vnd|đồng|dong)?/iu);
  if (incM) {
    const parsed = parseMoneyAmount(instruction.slice(incM.index ?? 0, (incM.index ?? 0) + 56));
    if (parsed) out.monthlyIncomeVnd = parsed;
  }
  const expM = instruction.match(/(?:chi\s*ti[eê]u|chi\s*ph[ií]|expense)[^0-9]{0,20}(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(?:tỷ|ty|triệu|trieu|tr|k|nghìn|nghin|ngàn|ngan|đ|vnd|đồng|dong)?/iu);
  if (expM) {
    const parsed = parseMoneyAmount(instruction.slice(expM.index ?? 0, (expM.index ?? 0) + 56));
    if (parsed) out.monthlyExpenseVnd = parsed;
  }
  const tgtM = instruction.match(/(?:m[uụ]c\s*ti[eê]u|target|gi[aá]\s*tr[iị])[^0-9]{0,20}(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(?:tỷ|ty|triệu|trieu|tr|k|nghìn|nghin|ngàn|ngan|đ|vnd|đồng|dong)?/iu);
  if (tgtM) {
    const parsed = parseMoneyAmount(instruction.slice(tgtM.index ?? 0, (tgtM.index ?? 0) + 56));
    if (parsed) out.targetVnd = parsed;
  }
  const savM = instruction.match(/(?:v[oố]n|ti[eề]n\s*hi[eệ]n\s*c[oó]|ti[eế]t\s*ki[eệ]m\s*ban\s*[dđ][aầ]u)[^0-9]{0,20}(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(?:tỷ|ty|triệu|trieu|tr|k|nghìn|nghin|ngàn|ngan|đ|vnd|đồng|dong)?/iu);
  if (savM) {
    const parsed = parseMoneyAmount(instruction.slice(savM.index ?? 0, (savM.index ?? 0) + 56));
    if (parsed) out.currentSavingsVnd = parsed;
  }
  const rateM = instruction.match(/(\d+(?:[.,]\d+)?)\s*%/);
  if (rateM) {
    const pct = Number(rateM[1].replace(',', '.'));
    if (Number.isFinite(pct) && pct >= 0 && pct <= 50) out.annualRatePct = pct;
  }
  return out;
}

function buildGoalResponseFe(params: {
  turnId: string;
  question: string;
  store: Store;
  clockIso: string;
  curMonth: string;
  pii: { redactedCount: number; redactedTypes: string[] };
  overrides?: GoalEditOverrides;
  edit?: { stepNo: number; instruction: string; priorSteps?: ReasoningStep[] };
}): AiAgentResponse {
  const sim = computeGoalRoadmapAndWorkbook(params.question, params.store, params.clockIso, params.overrides);
  const r = sim.roadmap;
  const freshSteps: ReasoningStep[] = [
    {
      stepNo: 1,
      toolName: 'parse_goal_params',
      title: 'Trích xuất mục tiêu & kỳ hạn',
      thought: 'Xác định loại mục tiêu tài chính, giá trị cần đạt và thời gian tích lũy.',
      inputSummary: params.question.slice(0, 120),
      outputSummary: `${r.goalName}: ${fmtVnd(r.targetVnd)} trong ${r.horizonMonths} tháng`,
      editableHint: 'VD: Đổi mục tiêu thành 1,5 tỷ hoặc giảm kỳ hạn còn 3 năm',
      status: 'done',
    },
    {
      stepNo: 2,
      toolName: 'query_personal_ledger_sql',
      title: 'Đọc thu nhập, chi tiêu & thặng dư ròng',
      thought: 'Truy xuất dòng tiền hàng tháng từ sổ cái cá nhân làm cơ sở năng lực tích lũy.',
      inputSummary: `Tháng ${params.curMonth} · Sổ cái FinWeave`,
      outputSummary: `Thu ${fmtVnd(r.monthlyIncomeActualVnd)}/tháng · Chi ${fmtVnd(r.monthlyExpenseActualVnd)}/tháng · Dư ${fmtVnd(r.actualMonthlySurplusVnd)}/tháng`,
      editableHint: 'VD: Giả sử thu nhập tăng lên 50 triệu/tháng hoặc cắt giảm chi tiêu còn 12 triệu',
      status: 'done',
    },
    {
      stepNo: 3,
      toolName: 'simulate_goal_roadmap',
      title: 'Chạy công thức PMT & 4 kịch bản What-If',
      thought: 'Tính khoản góp đều hàng tháng theo lãi suất giả định và kiểm tra độ khả thi.',
      inputSummary: `PMT(lãi ${r.annualReturnRate <= 1 ? (r.annualReturnRate * 100).toFixed(1).replace(/\.0$/, '') : r.annualReturnRate}%/năm, kỳ hạn ${r.horizonMonths} tháng, vốn ${fmtVnd(r.currentSavingsVnd)})`,
      outputSummary: `Cần góp ${fmtVnd(r.requiredMonthlySavingVnd)}/tháng · ${r.feasible ? 'Khả thi' : `Thiếu ${fmtVnd(r.shortfallPerMonthVnd)}/tháng`}`,
      editableHint: 'VD: Đổi thành 3 năm với thu nhập 50 triệu/tháng',
      status: 'done',
    },
    {
      stepNo: 4,
      toolName: 'create_plan_and_aim',
      title: 'Đề xuất lộ trình & bảng tính Plan & Aim 3 sheet',
      thought: 'Sinh thẻ hành động lưu Mục tiêu (Aim), Lịch góp (Plan) và Workbook công thức.',
      inputSummary: `Kịch bản chuẩn (${r.horizonMonths} tháng · ${r.dueDate})`,
      outputSummary: `Sẵn sàng lưu Plan & Aim (${fmtVnd(r.requiredMonthlySavingVnd)}/tháng)`,
      editableHint: 'VD: Chỉnh mức góp thực tế hoặc ngày đến hạn',
      status: 'done',
    },
  ];

  const steps = params.edit
    ? freshSteps.map((s) => {
      if (s.stepNo < params.edit!.stepNo) {
        const prev = params.edit!.priorSteps?.find((p) => p.stepNo === s.stepNo);
        return prev ? { ...prev, status: 'done' as const } : s;
      }
      if (s.stepNo === params.edit!.stepNo) {
        return {
          ...s,
          thought: `Đã tính lại theo chỉ dẫn người dùng: "${params.edit!.instruction}"`,
          status: 'edited' as const,
        };
      }
      return s;
    })
    : freshSteps;

  return {
    mode: 'goal_planning',
    turnId: params.turnId,
    conclusion: `${r.goalName} — Cần tích lũy ${fmtVnd(r.requiredMonthlySavingVnd)}/tháng`,
    narrative:
      `${params.edit ? `[Đã tính lại từ Bước ${params.edit.stepNo}] ` : ''}${r.goalName}: Mục tiêu ${fmtVnd(r.targetVnd)} trong ${r.horizonMonths} tháng (${r.dueDate}). ` +
      `Với thu nhập ${fmtVnd(r.monthlyIncomeActualVnd)}/tháng và thặng dư ${fmtVnd(r.actualMonthlySurplusVnd)}/tháng, ` +
      `${r.feasible ? 'lộ trình hoàn toàn khả thi.' : `cần bổ sung ${fmtVnd(r.shortfallPerMonthVnd)}/tháng.`}`,
    model: params.edit
      ? 'FinWeave Interactive CoT + Goal Simulator (Extended Thinking)'
      : 'FinWeave Goal Simulator + Excel Formula Engine',
    piiRedaction: { redactedCount: params.pii.redactedCount, redactedTypes: params.pii.redactedTypes },
    outputVerified: true,
    goalRoadmap: r,
    workbookPreview: sim.workbook,
    evaluatedPreview: sim.evaluated,
    reasoningSteps: steps,
    thinkingMeta: {
      mode: 'extended_thinking',
      budgetTokens: params.edit ? 2048 : 1024,
      thoughtSummary: params.edit
        ? `Giữ ngữ cảnh ${r.goalName} (${fmtVnd(r.targetVnd)}), giữ Bước 1..${Math.max(1, params.edit.stepNo - 1)} và tính lại từ Bước ${params.edit.stepNo} (${r.horizonMonths} tháng, thu nhập ${fmtVnd(r.monthlyIncomeActualVnd)}/tháng).`
        : `Phân tích CoT 4 bước: Mục tiêu ${fmtVnd(r.targetVnd)}, kỳ hạn ${r.horizonMonths} tháng, PMT = ${fmtVnd(r.requiredMonthlySavingVnd)}/tháng.`,
      ...(params.edit ? { recomputedFromStep: params.edit.stepNo } : {}),
    },
    toolsUsed: ['query_personal_ledger_sql', 'simulate_goal_roadmap', 'create_plan_and_aim'],
    toolCalls: [
      {
        id: `tool-${Date.now()}-plan`,
        name: 'create_plan_and_aim',
        title: `Tạo Plan & Aim: ${r.goalName}`,
        summary: `Tạo Mục tiêu (Aim) ${fmtVnd(r.targetVnd)}, Lịch góp ${fmtVnd(r.requiredMonthlySavingVnd)}/tháng và cập nhật Bảng tính Plan & Aim 3 sheet.`,
        requiresConfirmation: true,
        args: {
          month: params.curMonth,
          goalInput: sim.toolDraft.goalInput,
          planItemInput: sim.toolDraft.planItemInput,
          workbook: sim.workbook,
        },
        impactPreview: [
          { label: 'Mục tiêu (Aim)', value: fmtVnd(r.targetVnd), tone: 'info' },
          { label: 'Góp/tháng (PMT)', value: fmtVnd(r.requiredMonthlySavingVnd), tone: 'warning' },
          { label: 'Khả thi', value: r.feasible ? 'Đạt chuẩn' : `Thiếu ${fmtVnd(r.shortfallPerMonthVnd)}`, tone: r.feasible ? 'positive' : 'risk' },
        ],
      },
    ],
    suggestedFollowUps: ['Giả sử thu nhập tăng lên 40 triệu thì sao?', 'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?'],
  };
}

function guessCategory(text: string, kind: 'income' | 'expense') {
  if (kind === 'income') return 'Thu nhập';
  const q = fold(text);
  if (/ca phe|cafe|coffee|tra sua|an trua|an sang|an toi|com|pho|bun|an uong/.test(q)) return 'Ăn uống';
  if (/grab|taxi|xang|di lai/.test(q)) return 'Đi lại';
  if (/fujimart|sieu thi|winmart|coopmart|shopee|mua sam/.test(q)) return 'Mua sắm';
  if (/apple|google|icloud|netflix|spotify|dich vu so/.test(q)) return 'Dịch vụ số';
  if (/hoa don|dien|nuoc|internet/.test(q)) return 'Phí';
  return 'Khác';
}

export async function askAiAgent(params: {
  mode: 'backend' | 'synthetic_mock';
  workspaceId: string | null;
  actorId: string;
  store: Store;
  question: string;
  clockIso?: string;
  conversationId?: string | null;
  history?: ChatHistoryTurn[];
  selectedContext?: AiAgentSelectedContext;
  editStep?: AiStepEditRequest;
}): Promise<AiAgentResponse> {
  const { mode, workspaceId, actorId, store, question } = params;
  const clockIso = params.clockIso || store.clock || new Date().toISOString();
  const history = Array.isArray(params.history) ? params.history.slice(-8) : [];

  if (mode === 'backend') {
    const res = await fetch(`${apiBase()}/v2/ai/agent`, {
      method: 'POST',
      credentials: 'include',
      headers: backendHeaders(),
      body: JSON.stringify({
        workspaceId: workspaceId || activeWorkspace() || '',
        question,
        ...(params.conversationId ? { conversationId: params.conversationId } : {}),
        ...(history.length ? { history } : {}),
        ...(params.selectedContext ? { selectedContext: params.selectedContext } : {}),
        ...(params.editStep ? { editStep: params.editStep } : {}),
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.message || `AI Agent trả lỗi HTTP ${res.status}`);
    }
    return (await res.json()) as AiAgentResponse;
  }

  // Synthetic Mock / Local Demo orchestrator (matches backend capabilities 1:1)
  const turnId = `turn-${Date.now()}`;
  const guardrail = checkInputGuardrails(question, { actorId, workspaceId: workspaceId ?? 'WS-LOCAL' });
  const accNames = store.accounts.map((a) => a.name).filter(Boolean);
  const pii = sanitizePiiForLlm(question, accNames);

  if (!guardrail.allowed) {
    return {
      mode: 'guardrail_blocked',
      turnId,
      conclusion: guardrail.title ?? 'Yêu cầu bị chặn bởi Guardrail kiểm soát rủi ro.',
      narrative: guardrail.message ?? '',
      model: 'FinWeave Guardrail v2 (Zero-Trust Policy)',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      guardrail,
      outputVerified: true,
      reasoningSteps: [
        {
          stepNo: 1,
          toolName: 'input_guardrail',
          title: 'Guardrail & Ẩn danh PII',
          thought: 'Kiểm tra quyền workspace & an toàn tài chính.',
          inputSummary: pii.sanitized.slice(0, 120),
          outputSummary: `${guardrail.code ?? 'BLOCKED'}`,
          status: 'done',
        },
      ],
      toolsUsed: ['input_guardrail'],
      toolCalls: [],
      suggestedFollowUps: guardrail.safeAlternatives ?? [],
    };
  }

  const naturalMock = !params.editStep && !parseStepEditIntent(question) ? tryBuildMockNaturalRecordResponse(question, store, clockIso) : null;
  if (naturalMock) {
    if (loadGovernanceState().aiPermissionTier === 'read_only' && naturalMock.toolCalls?.length) {
      return {
        ...naturalMock,
        conclusion: 'Quyền AI đang ở mức Chỉ đọc.',
        narrative: 'Quyền AI hiện ở mức Chỉ đọc nên chỉ hiển thị nhận diện, chưa đề xuất thao tác ghi sổ.',
        toolCalls: [],
      };
    }
    return naturalMock;
  }
  const shopMock = !params.editStep && !parseStepEditIntent(question) ? runShoppingAdvisorMock(question, store, clockIso) : null;
  if (shopMock) return shopMock;
  const stageAMock = !params.editStep && !parseStepEditIntent(question) ? runStageAMockExtensions(question, store, clockIso) : null;
  if (stageAMock) return stageAMock;

  const q = fold(question);
  const today = clockIso.slice(0, 10);
  const curMonth = today.slice(0, 7);
  const primaryAcc = store.accounts.find((a) => !a.archived) ?? store.accounts[0];

  const explicitEdit = params.editStep && params.editStep.stepNo >= 1 ? params.editStep : null;
  const textEdit = !explicitEdit ? parseStepEditIntent(question) : null;
  const activeEdit = explicitEdit
    ? {
      stepNo: explicitEdit.stepNo,
      instruction: explicitEdit.instruction,
      baseQuestion: explicitEdit.baseQuestion || question,
      priorSteps: explicitEdit.priorSteps,
    }
    : textEdit
      ? {
        stepNo: textEdit.stepNo,
        instruction: textEdit.instruction,
        baseQuestion:
          [...history]
            .reverse()
            .find((h) => h.role === 'user' && !parseStepEditIntent(h.content))?.content || '',
        priorSteps: undefined,
      }
      : null;

  if (activeEdit) {
    const merged = fold(`${activeEdit.baseQuestion} ${activeEdit.instruction}`);
    const goalOverrides = parseGoalEditOverrides(activeEdit.instruction);
    const hasGoalOverrides = Object.keys(goalOverrides).length > 0;
    const isSqlEdit = /\b(?:so\s*sanh|chi\s*tieu|ca\s*phe|an\s*uong|top\s*danh\s*muc|dong\s*tien|giao\s*dich|chuyen\s*tien|ngan\s*sach|sql)\b/.test(
      fold(activeEdit.instruction),
    );
    const isGoalContext =
      /\b(?:mua\s*nha|mua\s*xe|tra\s*no|tat\s*toan|du\s*phong|khan\s*cap|lo\s*trinh|muc\s*tieu|plan|aim|thu\s*nhap|ky\s*han|pmt)\b/.test(
        merged,
      ) && !isSqlEdit;

    const isShoppingContext =
      !isSqlEdit &&
      !isGoalContext &&
      !hasGoalOverrides &&
      (isShoppingDecisionQuery(activeEdit.baseQuestion || '') || extractBudgetCapVnd(activeEdit.instruction, { strict: true }) !== null);

    if (isShoppingContext) {
      const baseQ =
        activeEdit.baseQuestion && !parseStepEditIntent(activeEdit.baseQuestion)
          ? activeEdit.baseQuestion
          : 'Tìm sản phẩm mua sắm phù hợp ngân sách';
      const cap = extractBudgetCapVnd(activeEdit.instruction) ?? extractBudgetCapVnd(baseQ);
      return buildShoppingResponseFe({
        turnId,
        query: baseQ,
        budgetCapVnd: cap,
        store,
        clockIso,
        pii,
        edit: {
          stepNo: activeEdit.stepNo,
          instruction: activeEdit.instruction,
          priorSteps: activeEdit.priorSteps,
        },
      });
    }

    if (isGoalContext || (hasGoalOverrides && !isSqlEdit)) {
      const baseTopicQuestion =
        activeEdit.baseQuestion && !parseStepEditIntent(activeEdit.baseQuestion)
          ? activeEdit.baseQuestion
          : 'Lập kế hoạch mục tiêu tài chính';
      return buildGoalResponseFe({
        turnId,
        question: baseTopicQuestion,
        store,
        clockIso,
        curMonth,
        pii,
        overrides: goalOverrides,
        edit: {
          stepNo: activeEdit.stepNo,
          instruction: activeEdit.instruction,
          priorSteps: activeEdit.priorSteps,
        },
      });
    }

    const instrTopic = extractTopicFilter(activeEdit.instruction);
    const baseTopic = activeEdit.baseQuestion ? extractTopicFilter(activeEdit.baseQuestion) : null;
    const sqlPrompt =
      !instrTopic.isAllExpense || !baseTopic || baseTopic.isAllExpense
        ? activeEdit.instruction
        : `${activeEdit.instruction} ${baseTopic.label}`;
    const sqlEdited = executeQueryOnStore(store, sqlPrompt, clockIso);
    const freshSqlSteps: ReasoningStep[] = [
      {
        stepNo: 1,
        toolName: 'parse_sql_intent',
        title: 'Phân tích câu hỏi, danh mục & kỳ thời gian',
        thought: 'Xác định ý định truy vấn SQL, nhãn/danh mục và tháng mục tiêu.',
        inputSummary: activeEdit.instruction.slice(0, 120),
        outputSummary: `Intent ${sqlEdited.intent} · ${sqlEdited.params.join(' → ')}`,
        editableHint: 'VD: Đổi sang tháng 10 hoặc lọc danh mục Ăn uống',
        status: 'done',
      },
      {
        stepNo: 2,
        toolName: 'query_personal_ledger_sql',
        title: 'Truy vấn sổ cái PostgreSQL / SQL Engine',
        thought: 'Chạy truy vấn bất biến scoped theo workspace & không ảo giác.',
        inputSummary: sqlEdited.sql.slice(0, 120),
        outputSummary: `${sqlEdited.rows.length} dòng · ${sqlEdited.summary}`,
        editableHint: 'VD: So sánh chi tiêu ăn uống tháng 10 thay vì tháng 11',
        status: 'done',
      },
    ];
    const sqlSteps = freshSqlSteps.map((s) => {
      if (s.stepNo < activeEdit.stepNo) {
        const prev = activeEdit.priorSteps?.find((p) => p.stepNo === s.stepNo);
        return prev ? { ...prev, status: 'done' as const } : s;
      }
      if (s.stepNo === activeEdit.stepNo) {
        return { ...s, thought: `Đã cập nhật theo chỉ dẫn: "${activeEdit.instruction}"`, status: 'edited' as const };
      }
      return s;
    });
    return {
      mode: 'text_to_sql',
      turnId,
      conclusion: sqlEdited.summary,
      narrative: `[Đã tính lại từ Bước ${activeEdit.stepNo}] ${sqlEdited.summary} Toàn bộ con số được truy vấn từ dữ liệu sổ cái cá nhân (Zero-Hallucination).`,
      model: 'FinWeave Interactive CoT + Scoped SQL (Extended Thinking)',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: true,
      sqlResult: sqlEdited,
      reasoningSteps: sqlSteps,
      thinkingMeta: {
        mode: 'extended_thinking',
        budgetTokens: 2048,
        thoughtSummary: `Tính lại truy vấn SQL từ Bước ${activeEdit.stepNo}: "${activeEdit.instruction}" → ${sqlEdited.summary}`,
        recomputedFromStep: activeEdit.stepNo,
      },
      toolsUsed: ['query_personal_ledger_sql'],
      toolCalls: [],
      suggestedFollowUps: ['Lập kế hoạch mua nhà 2 tỷ trong 5 năm', 'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?'],
    };
  }

  // Multi-turn follow-up resolution
  const isFollowUp = /\b(?:vay|the\s*con|so\s*voi|o\s*tren|tiep\s*theo|con\s*neu|nhu\s*vay|nhan\s*roi)\b/.test(q) && history.length > 0;
  let priorTopic = '';
  if (isFollowUp) {
    for (let i = history.length - 1; i >= 0; i--) {
      const ht = fold(history[i].content);
      if (/\bnvidia|nvda\b/.test(ht)) { priorTopic = 'cổ phiếu NVIDIA ($NVDA)'; break; }
      if (/\bvang\b/.test(ht)) { priorTopic = 'vàng'; break; }
      if (/\bca phe|cafe\b/.test(ht)) { priorTopic = 'chi tiêu cà phê'; break; }
    }
  }
  const wantsIdleCash = /\b(?:tien\s*nhan\s*roi|so\s*tien\s*hien\s*tai|tien\s*mat\s*hien\s*co|con\s*bao\s*nhieu|du\s*phong)\b/.test(q);
  const mentionsMarketPurchase = /\b(?:vang|pnj|btmc|co\s*phieu|nvda|nvidia)\b/.test(q);
  if ((isFollowUp && priorTopic && wantsIdleCash) || (wantsIdleCash && mentionsMarketPurchase)) {
    const snap = snapshot(store, periodPreset('month', store));
    const totalCash = Number(snap.cash || '0');
    const netSpend = Number(snap.net || '0');
    const matchedAcc = snap.balances.find((a) => q.includes(fold(a.name)));
    const targetCash = matchedAcc ? Number(matchedAcc.balance || '0') : totalCash;
    const sqlBaseline = executeQueryOnStore(store, 'tóm tắt thu nhập chi tiêu tháng này', clockIso);
    const topicText = priorTopic ? `Đối chiếu tiếp ngữ cảnh ${priorTopic} từ lượt trước: ` : '';
    const accLabel = matchedAcc ? matchedAcc.name : 'tổng các tài khoản';
    const narrative =
      `${topicText}${accLabel} hiện có ${fmtVnd(targetCash)} (chi ròng tháng ${curMonth}: ${fmtVnd(netSpend)}). ` +
      'Để lấy bảng giá vàng PNJ / cổ phiếu hoặc tin thị trường live kèm citation thật, hãy chạy kết nối Backend có `GEMINI_API_KEY` (dữ liệu sổ cái không tự bịa).';
    return {
      mode: 'react_agent',
      turnId,
      conclusion: `${accLabel}: ${fmtVnd(targetCash)} khả dụng theo sổ cái`,
      narrative,
      model: 'FinWeave Multi-Turn ReAct Orchestrator (Local Mode)',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: true,
      sqlResult: sqlBaseline,
      reasoningSteps: [
        {
          stepNo: 1,
          toolName: 'query_personal_ledger_sql',
          title: 'Truy vấn dòng tiền & số dư thật',
          thought: 'Đọc số dư tài khoản và chi ròng từ sổ cái.',
          inputSummary: question.slice(0, 120),
          outputSummary: `${accLabel}: ${fmtVnd(targetCash)}`,
          status: 'done',
        },
        {
          stepNo: 2,
          toolName: 'get_portfolio_and_live_market',
          title: 'Kiểm tra danh mục & bối cảnh thị trường',
          thought: priorTopic ? `Gắn ngữ cảnh ${priorTopic} với số dư hiện tại.` : 'Đối chiếu danh mục và ngưỡng dự phòng.',
          inputSummary: priorTopic || 'Kiểm tra dự phòng & tài sản',
          outputSummary: `${store.holdings.length} tài sản · chi ròng ${fmtVnd(netSpend)}`,
          status: 'done',
        },
      ],
      toolsUsed: ['query_personal_ledger_sql', 'get_portfolio_and_live_market'],
      toolCalls: [],
      suggestedFollowUps: ['Lập kế hoạch quỹ dự phòng 6 tháng chi tiêu', 'Đầu tư vàng là tốt hay xấu?'],
    };
  }

  if (isShoppingDecisionQuery(question)) {
    return buildShoppingResponseFe({
      turnId,
      query: question,
      budgetCapVnd: extractBudgetCapVnd(question),
      store,
      clockIso,
      pii,
    });
  }

  if (isKnowledgeRagQuery(question)) {
    return buildKnowledgeRagResponseFe({ turnId, question, pii });
  }

  if (isSemanticMemoryQuery(question)) {
    return buildSemanticMemoryResponseFe({ turnId, question, store, pii });
  }

  if (isBillPaymentIntentQuery(question)) {
    return buildPaymentIntentResponseFe({ turnId, question, store, pii });
  }

  if (isForecastRadarQuery(question)) {
    return buildForecastRadarResponseFe({ turnId, question, store, pii });
  }

  const hasMarketTopic =
    /\b(?:co\s*phieu|chung\s*khoan|nvidia|nvda|apple|aapl|amd|tesla|tsla|bitcoin|btc|dau\s*tu\s*vang|gia\s*vang|vang\s*sjc|vang\s*pnj)\b/.test(q) ||
    (/\b(?:vang|dau\s*tu)\b/.test(q) && /\b(?:tot\s*hay\s*xau|co\s*nen|trien\s*vong|xu\s*huong|hom\s*nay|the\s*nao|phan\s*tich)\b/.test(q));
  const isExplicitGoal =
    /\b(?:lap\s*ke\s*hoach|tao\s*plan|tao\s*aim|du\s*phong|khan\s*cap|lo\s*trinh|muc\s*tieu)\b/.test(q) &&
    !/\blai\s*suat\b/.test(q);
  const isWebSearch =
    (/\b(?:lai suat|tin tuc|moi nhat|hien nay|thi truong|vi mo|lam phat|cpi|gdp|fed|thue thu nhap|ty gia|ngan hang nao|vay mua|gui tiet kiem|gia vang hom nay|vnindex)\b/.test(q) ||
      hasMarketTopic) &&
    !/\b(?:them|ghi nhan|xoa|huy)\s+(?:giao dich|ngan sach)\b/.test(q) &&
    !isExplicitGoal;
  const isUpdatePlanOrGoalIntent = /\b(?:cap\s*nhat|sua|dieu\s*chinh)\s+(?:muc\s*tieu|ke\s*hoach|aim|plan)\b/.test(q);
  const isGoal =
    !isWebSearch &&
    !isUpdatePlanOrGoalIntent &&
    /\b(?:mua\s*nha|mua\s*xe|tra\s*no|tat\s*toan|du\s*phong|khan\s*cap|lo\s*trinh|muc\s*tieu|plan\s*&?\s*aim|tao\s*plan|tao\s*aim|lap\s*ke\s*hoach)\b/.test(q);
  const isTransferCreate =
    /\b(?:tao|them|ghi\s*nhan|thuc\s*hien)?\s*chuyen\s*(?:khoan|tien)\b/.test(q) &&
    (/\b(?:tu\b.*\bsang\b)/.test(q) || parseMoneyAmount(question) !== null) &&
    !/\b(?:tong\s*tien|bao\s*nhieu|liet\s*ke)\b/.test(q);
  const isAddTx =
    isTransferCreate ||
    /\b(?:them|ghi nhan|nhap)\s+(?:giao dich|khoan chi|khoan thu|chi tieu|thu nhap|giup)/.test(q) ||
    /\b(?:them|ghi)\s+(?:chi|thu)\s+\d/.test(q) ||
    (/(?:vua|moi)\s+(?:chi|tieu|tra|mua|thu|nhan)/.test(q) && /\b(?:them|luu|ghi)\b/.test(q));
  const isUpdateTx = /\b(?:sua|cap nhat|chinh sua|doi\s*danh\s*muc)\s+(?:giao dich|khoan|chi|thu)\b/.test(q);
  const isDeleteTx = /\b(?:xoa|huy|bo)\s+(?:giao dich|khoan)\b/.test(q);
  const isDeleteBudget = /\b(?:xoa|huy|bo)\s+(?:ngan sach|han muc)\b/.test(q);
  const isCreateBudget = !isDeleteBudget && /\b(?:tao|dat|lap|chinh)\s+(?:ngan sach|han muc)\b/.test(q);
  const isUpdatePlanOrGoal = !isGoal && isUpdatePlanOrGoalIntent;

  if (isWebSearch) {
    const baseline = executeQueryOnStore(store, 'tóm tắt thu nhập chi tiêu tháng này', clockIso);
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      try {
        const res = await fetch('/__mock/v1/ai/grounded-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-FinWeave-Synthetic': 'true' },
          body: JSON.stringify({ question: pii.sanitized, clockIso }),
        });
        if (res.ok) {
          const payload = (await res.json()) as {
            grounded?: boolean;
            narrative?: string;
            model?: string;
            citations?: AiCitation[];
            groundingSearchSuggestions?: GroundingSearchSuggestions;
          };
          if (payload?.grounded) {
            const citations = Array.isArray(payload.citations) ? payload.citations : [];
            const suggestions = payload.groundingSearchSuggestions;
            return {
              mode: 'web_search',
              turnId,
              conclusion: String(payload.narrative || baseline.summary).split('\n')[0] || baseline.summary,
              narrative: String(payload.narrative || baseline.summary),
              model: payload.model || 'gemini-3.8-flash + Google Search',
              piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
              outputVerified: true,
              sqlResult: baseline,
              citations,
              ...(suggestions ? { groundingSearchSuggestions: suggestions } : {}),
              reasoningSteps: [
                {
                  stepNo: 1,
                  toolName: 'query_personal_ledger_sql',
                  title: 'Kiểm tra dòng tiền & số dư nền tảng',
                  thought: 'Lấy bối cảnh tài chính cá nhân trước khi đối chiếu thông tin thị trường.',
                  inputSummary: question.slice(0, 120),
                  outputSummary: baseline.summary,
                  status: 'done',
                },
                {
                  stepNo: 2,
                  toolName: 'search_financial_web',
                  title: 'Tìm kiếm Google Search Grounding',
                  thought: 'Tra cứu nguồn web chính thức và đính kèm Search Suggestions.',
                  inputSummary: pii.sanitized.slice(0, 120),
                  outputSummary: `${citations.length} nguồn trích dẫn`,
                  status: 'done',
                },
              ],
              thinkingMeta: { mode: 'xml_structured', budgetTokens: 0 },
              toolsUsed: ['query_personal_ledger_sql', 'search_financial_web'],
              toolCalls: [],
              suggestedFollowUps: ['Lập kế hoạch mua nhà 2 tỷ trong 5 năm', 'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?'],
            };
          }
        }
      } catch {
        // Fall through cleanly to offline baseline when mock endpoint is unavailable
      }
    }
    return {
      mode: 'web_search',
      turnId,
      conclusion: baseline.summary,
      narrative: `${baseline.summary} Để tra cứu thông tin thị trường/lãi suất mới nhất từ Internet kèm trích dẫn URL, hãy kết nối Core Backend có cấu hình Gemini Search Grounding (hệ thống không tự bịa số liệu bên ngoài).`,
      model: 'FinWeave Web Grounding + Offline Baseline',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: true,
      sqlResult: baseline,
      citations: [],
      reasoningSteps: [
        {
          stepNo: 1,
          toolName: 'query_personal_ledger_sql',
          title: 'Kiểm tra dòng tiền & số dư nền tảng',
          thought: 'Lấy bối cảnh tài chính cá nhân trước khi đối chiếu thông tin thị trường.',
          inputSummary: question.slice(0, 120),
          outputSummary: baseline.summary,
          editableHint: 'VD: Lọc theo tháng 10 hoặc hỏi chi tiết một danh mục',
          status: 'done',
        },
        {
          stepNo: 2,
          toolName: 'web_search_market_info',
          title: 'Chuẩn bị truy vấn Google Search Grounding',
          thought: 'Chế độ local chưa kết nối Backend Web Grounding; giữ an toàn không bịa dữ liệu bên ngoài.',
          inputSummary: pii.sanitized.slice(0, 120),
          outputSummary: 'Cần kết nối Backend có GEMINI_API_KEY để lấy trích dẫn URL live',
          status: 'skipped',
        },
      ],
      thinkingMeta: {
        mode: 'xml_structured',
        budgetTokens: 0,
        thoughtSummary: 'Sử dụng XML CoT nhanh (không tốn Extended Thinking token) cho tác vụ tra cứu thị trường + nền sổ cái.',
      },
      toolsUsed: ['query_personal_ledger_sql'],
      toolCalls: [],
      suggestedFollowUps: ['Lập kế hoạch mua nhà 2 tỷ trong 5 năm', 'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?'],
    };
  }

  if (isGoal) {
    return buildGoalResponseFe({
      turnId,
      question,
      store,
      clockIso,
      curMonth,
      pii,
    });
  }

  if (isAddTx || isUpdateTx || isDeleteTx || isCreateBudget || isDeleteBudget || isUpdatePlanOrGoal) {
    const proposals: ToolCallProposal[] = [];
    if (isAddTx && isTransferCreate) {
      const amountVnd = parseMoneyAmount(question) ?? 1_000_000;
      const active = store.accounts.filter((a) => !a.archived);
      const matchAcc = (raw: string) => {
        const f = fold(raw).trim();
        if (!f) return null;
        return (
          active.find((a) => {
            const nm = fold(a.name);
            return nm === f || nm.includes(f) || f.includes(nm);
          }) ??
          active.find((a) => {
            if (/\btien\s*mat\b/.test(f)) return a.kind === 'cash';
            if (/\bngan\s*hang\b/.test(f)) return a.kind === 'bank';
            if (/\bvi\b|\bzalo\b|\bmomo\b/.test(f)) return a.kind === 'wallet';
            return false;
          }) ??
          null
        );
      };
      const pair = question.match(/\bt[uừ]\s+(.+?)\s+(?:sang|tới|đến|vào)\s+(.+?)(?=$|[,.?!]|\s+(?:ngày|hôm|với|số tiền))/i);
      const fromAcc = (pair ? matchAcc(pair[1]) : null) ?? primaryAcc ?? active[0];
      const toAcc = (pair ? matchAcc(pair[2]) : null) ?? active.find((a) => a.id !== fromAcc?.id) ?? fromAcc;
      const desc = `Chuyển khoản từ ${fromAcc?.name ?? 'Nguồn'} sang ${toAcc?.name ?? 'Đích'}`;
      proposals.push({
        id: `tool-${Date.now()}-xfer`,
        name: 'add_transaction',
        title: `Chuyển khoản: ${fmtVnd(amountVnd)} (${fromAcc?.name ?? ''} → ${toAcc?.name ?? ''})`,
        summary: `${desc} ngày ${today}.`,
        requiresConfirmation: true,
        args: {
          accountId: fromAcc?.id ?? 'bank',
          toAccountId: toAcc?.id ?? 'cash',
          kind: 'transfer',
          amountVnd,
          category: 'Chuyển tiền',
          description: desc,
          date: today,
        },
        impactPreview: [
          { label: 'Nguồn (-)', value: fromAcc?.name ?? '', tone: 'warning' },
          { label: 'Đích (+)', value: toAcc?.name ?? '', tone: 'positive' },
          { label: 'Số tiền', value: fmtVnd(amountVnd), tone: 'info' },
        ],
      });
    } else if (isAddTx) {
      const amountVnd = parseMoneyAmount(question) ?? 50_000;
      const kind: 'income' | 'expense' = /\b(?:luong|thu nhap|thu vao|nhan tien)\b/.test(q) ? 'income' : 'expense';
      const category = guessCategory(question, kind);
      const description =
        question.replace(/^(?:hãy|vui lòng|giúp mình)?\s*(?:thêm|ghi nhận|tạo|nhập)\s*(?:giao dịch|khoản chi|khoản thu)?/i, '').trim() ||
        `${category} qua AI`;
      proposals.push({
        id: `tool-${Date.now()}-add`,
        name: 'add_transaction',
        title: `Thêm giao dịch ${kind === 'income' ? 'Thu nhập' : 'Chi tiêu'}: ${fmtVnd(amountVnd)}`,
        summary: `Ghi "${description}" (${category}) vào ${primaryAcc?.name ?? 'Tài khoản'} ngày ${today}.`,
        requiresConfirmation: true,
        args: { accountId: primaryAcc?.id ?? 'bank', kind, amountVnd, category, description, date: today },
        impactPreview: [
          { label: 'Số tiền', value: fmtVnd(amountVnd), tone: 'info' },
          { label: 'Danh mục', value: category, tone: 'info' },
          { label: 'Tài khoản', value: primaryAcc?.name ?? 'Bank', tone: 'info' },
        ],
      });
    } else if (isUpdateTx && store.events.length) {
      const ev = store.events.find((e) => e.posting === 'posted' && !e.reversal) ?? store.events[0];
      const explicitCat = CATEGORY_OPTIONS.find((c) => q.includes(fold(c))) ?? 'Khác';
      const amountVnd = parseMoneyAmount(question) ?? Number(ev.amount);
      proposals.push({
        id: `tool-${Date.now()}-upd`,
        name: 'update_transaction',
        title: `Cập nhật giao dịch: ${ev.description}`,
        summary: `Đổi danh mục sang ${explicitCat} (${fmtVnd(amountVnd)}).`,
        requiresConfirmation: true,
        args: { eventId: ev.id, category: explicitCat, amountVnd, description: ev.description, reason: 'Cập nhật qua AI Function Calling' },
        impactPreview: [
          { label: 'Giao dịch gốc', value: `${ev.description} (${fmtVnd(Number(ev.amount))})`, tone: 'info' },
          { label: 'Danh mục mới', value: explicitCat, tone: 'positive' },
        ],
      });
    } else if (isDeleteTx && store.events.length) {
      const ev = store.events.find((e) => e.posting === 'posted' && !e.reversal) ?? store.events[0];
      proposals.push({
        id: `tool-${Date.now()}-del`,
        name: 'delete_transaction',
        title: `Hủy / Hoàn tác giao dịch: ${ev.description}`,
        summary: `Tạo bút toán đối ứng/hoàn tiền giữ bất biến lịch sử cho ${fmtVnd(Number(ev.amount))}.`,
        requiresConfirmation: true,
        args: { eventId: ev.id, reason: 'Hủy giao dịch qua AI Agent' },
        impactPreview: [
          { label: 'Giao dịch', value: ev.description, tone: 'risk' },
          { label: 'Giá trị hoàn nguyên', value: fmtVnd(Number(ev.amount)), tone: 'warning' },
        ],
      });
    } else if (isDeleteBudget) {
      const targetMonth = resolveExplicitMonthFe(question, curMonth).month;
      proposals.push({
        id: `tool-${Date.now()}-delbud`,
        name: 'delete_budget',
        title: `Xóa Ngân sách tháng ${targetMonth}`,
        summary: `Xóa phân bổ ngân sách tháng ${targetMonth} qua sentinel __DELETED__.`,
        requiresConfirmation: true,
        args: { month: targetMonth, reason: 'Xóa ngân sách qua AI Agent' },
        impactPreview: [
          { label: 'Tháng xóa', value: targetMonth, tone: 'risk' },
          { label: 'Cơ chế', value: '__DELETED__', tone: 'info' },
        ],
      });
    } else if (isUpdatePlanOrGoal) {
      const wantsPlan = /\b(?:ke\s*hoach|plan)\b/.test(q) && !/\bmuc\s*tieu|aim\b/.test(q);
      const targetType: 'goal' | 'plan' = wantsPlan && store.plans.some((p) => !p.archived) ? 'plan' : 'goal';
      const picked =
        targetType === 'plan'
          ? store.plans.find((p) => !p.archived && q.includes(fold(p.name))) ?? store.plans.find((p) => !p.archived)
          : store.goals.find((g) => g.status === 'active' && q.includes(fold(g.name))) ?? store.goals.find((g) => g.status === 'active');
      const curAmt = Number(targetType === 'plan' ? (picked as any)?.amount ?? 0 : (picked as any)?.target ?? 0);
      const amountVnd = parseMoneyAmount(question) ?? curAmt;
      const curName = picked?.name ?? (targetType === 'plan' ? 'Kế hoạch' : 'Mục tiêu');
      proposals.push({
        id: `tool-${Date.now()}-updpg`,
        name: 'update_plan_or_goal',
        title: `Điều chỉnh ${targetType === 'plan' ? 'Kế hoạch' : 'Mục tiêu'}: ${curName}`,
        summary: `Cập nhật ${curName} thành ${fmtVnd(amountVnd)}.`,
        requiresConfirmation: true,
        args: { targetType, id: picked?.id ?? '', name: curName, amountVnd, reason: 'Điều chỉnh qua AI Agent' },
        impactPreview: [
          { label: 'Đối tượng', value: curName, tone: 'info' },
          { label: 'Mức mới', value: fmtVnd(amountVnd), tone: 'positive' },
        ],
      });
    } else if (isCreateBudget) {
      const amountVnd = parseMoneyAmount(question) ?? 4_000_000;
      const cat = CATEGORY_OPTIONS.find((c) => q.includes(fold(c))) ?? 'Ăn uống';
      proposals.push({
        id: `tool-${Date.now()}-bud`,
        name: 'create_budget',
        title: `Lập Ngân sách tháng ${curMonth}: ${cat} ${fmtVnd(amountVnd)}`,
        summary: `Đặt hạn mức chi ${cat} = ${fmtVnd(amountVnd)} cho tháng ${curMonth}.`,
        requiresConfirmation: true,
        args: { month: curMonth, category: cat, amountVnd },
        impactPreview: [
          { label: 'Tháng', value: curMonth, tone: 'info' },
          { label: 'Danh mục', value: cat, tone: 'info' },
          { label: 'Hạn mức', value: fmtVnd(amountVnd), tone: 'positive' },
        ],
      });
    }

    if (proposals.length) {
      return {
        mode: 'tool_proposal',
        turnId,
        conclusion: proposals[0].title,
        narrative: `AI đã chuẩn bị hàm hệ thống (${proposals[0].name}). Bấm Xác nhận thực thi để ghi vào sổ cái.`,
        model: 'FinWeave Function Calling Engine',
        piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        outputVerified: true,
        reasoningSteps: [
          {
            stepNo: 1,
            toolName: proposals[0].name,
            title: 'Phân tích tham số & kiểm tra ràng buộc',
            thought: 'Trích xuất số tiền, danh mục và đối tượng mục tiêu từ yêu cầu tự nhiên.',
            inputSummary: question.slice(0, 120),
            outputSummary: proposals[0].title,
            editableHint: 'VD: Sửa số tiền hoặc đổi danh mục trước khi xác nhận',
            status: 'done',
          },
          {
            stepNo: 2,
            toolName: proposals[0].name,
            title: 'Tạo đề xuất Function Calling chờ xác nhận',
            thought: 'Mọi lệnh ghi/xóa đều đi qua thẻ Xác nhận thực thi trước khi ghi sổ.',
            inputSummary: proposals[0].summary,
            outputSummary: 'Đang chờ người dùng bấm Xác nhận thực thi',
            status: 'done',
          },
        ],
        thinkingMeta: {
          mode: 'xml_structured',
          budgetTokens: 0,
        },
        toolsUsed: [proposals[0].name],
        toolCalls: proposals,
        suggestedFollowUps: ['Lập kế hoạch mua nhà 2 tỷ trong 5 năm', 'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?'],
      };
    }
  }

  const sqlResult = executeQueryOnStore(store, question, clockIso);
  let narrative = `${sqlResult.summary} Toàn bộ con số được truy vấn từ dữ liệu sổ cái cá nhân (Zero-Hallucination).`;
  let model = 'FinWeave Text-to-SQL + Scoped Evaluator';

  // If general query without specific keywords, enrich narrative safely via Vite local bridge if configured
  if (sqlResult.intent === 'cashflow_summary' && !/\b(?:thu|chi|dong tien|tieu|tien)\b/.test(q)) {
    try {
      const bridgeRes = await fetch('/__local/ai-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sanitizedQuestion: pii.sanitized,
          contextSummary: sqlResult.summary,
          clockIso,
        }),
      });
      if (bridgeRes.ok) {
        const bJson = await bridgeRes.json();
        if (bJson?.available && bJson?.text) {
          narrative = bJson.text;
          model = String(bJson.model || model);
        }
      }
    } catch {
      // Offline fallback already set
    }
  }

  return {
    mode: 'text_to_sql',
    turnId,
    conclusion: sqlResult.summary,
    narrative,
    model,
    piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
    outputVerified: true,
    sqlResult,
    reasoningSteps: [
      {
        stepNo: 1,
        toolName: 'parse_sql_intent',
        title: 'Xác định bộ lọc danh mục & kỳ thời gian',
        thought: 'Chuyển câu hỏi tự nhiên sang truy vấn tham số hóa an toàn.',
        inputSummary: question.slice(0, 120),
        outputSummary: `Intent ${sqlResult.intent} · ${sqlResult.params.join(' → ')}`,
        editableHint: 'VD: So sánh chi tiêu ăn uống tháng 10 thay vì tháng 11',
        status: 'done',
      },
      {
        stepNo: 2,
        toolName: 'query_personal_ledger_sql',
        title: 'Thực thi truy vấn sổ cái Zero-Hallucination',
        thought: 'Tổng hợp số liệu thực tế từ bảng giao dịch đã hạch toán.',
        inputSummary: sqlResult.sql.slice(0, 120),
        outputSummary: `${sqlResult.rows.length} dòng · ${sqlResult.summary}`,
        editableHint: 'VD: Lọc sang tháng khác hoặc đổi sang nhóm Ăn uống',
        status: 'done',
      },
    ],
    thinkingMeta: {
      mode: 'xml_structured',
      budgetTokens: 0,
      thoughtSummary: `CoT SQL 2 bước (${sqlResult.intent}): ${sqlResult.summary}`,
    },
    toolsUsed: ['query_personal_ledger_sql'],
    toolCalls: [],
    suggestedFollowUps: [
      'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
      'Lập kế hoạch quỹ dự phòng 6 tháng chi tiêu',
      'Thêm giao dịch chi 65k uống cà phê hôm nay',
    ],
  };
}

function cleanText(v: unknown, fallback: string, max = 80): string {
  return String(v ?? '').trim().slice(0, max).trim() || fallback;
}

function nextDayIso(isoDay: string): string {
  return new Date(Date.parse(isoDay + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10);
}

export async function confirmAiToolCall(params: {
  mode: 'backend' | 'synthetic_mock';
  workspaceId: string | null;
  store: Store;
  perform: (cmd: Command) => Promise<unknown>;
  proposal: ToolCallProposal;
  editedArgs: Record<string, unknown>;
}) {
  const { mode, workspaceId, store, perform, proposal, editedArgs } = params;

  if (mode === 'backend') {
    return postBackendToolExecuteIdempotent({ baseUrl: apiBase(), headers: backendHeaders(), workspaceId: workspaceId || activeWorkspace() || '', toolName: proposal.name, proposalId: proposal.id, workspaceVersion: store.version, editedArgs });
  }

  if (loadGovernanceState().aiPermissionTier === 'read_only') {
    throw new Error('Quyền AI đang ở mức Chỉ đọc (Read-Only). Hãy nâng quyền tại /privacy-center trước khi ghi dữ liệu.');
  }

  const key = crypto.randomUUID();
  const today = (store.clock || new Date().toISOString()).slice(0, 10);
  const activeAcc = store.accounts.find((a) => !a.archived) ?? store.accounts[0];

  if (proposal.name === 'add_transaction') {
    const rawDate = String(editedArgs.date || today).slice(0, 10);
    const txDate = rawDate >= store.tracking && rawDate <= today ? rawDate : today;
    const ref = cleanText(editedArgs.reference, '', 80);
    const kind = String(editedArgs.kind || 'expense');
    const nextStore = await perform({
      kind: 'event',
      key,
      version: store.version,
      data: {
        kind,
        account: String(editedArgs.accountId || activeAcc?.id || 'bank'),
        ...(kind === 'transfer' && editedArgs.toAccountId ? { to: String(editedArgs.toAccountId) } : {}),
        amount: String(Math.max(1, Math.round(Number(editedArgs.amountVnd || 50000)))),
        date: txDate,
        description: cleanText(editedArgs.description, 'Giao dịch qua AI', 80),
        category: kind === 'transfer' ? 'Chuyển tiền' : cleanText(editedArgs.category, 'Khác', 80),
        posting: 'posted',
        ...(ref ? { reference: ref } : {}),
      },
    });
    return { executed: true, toolName: proposal.name, store: nextStore as Store | undefined };
  }

  if (proposal.name === 'update_transaction') {
    const ev = store.events.find((e) => e.id === String(editedArgs.eventId || ''));
    if (!ev) throw new Error('Không tìm thấy giao dịch trong sổ cái.');
    const nextAmt = String(Math.max(1, Math.round(Number(editedArgs.amountVnd ?? ev.amount))));
    const nextDesc = cleanText(editedArgs.description ?? ev.description, ev.description, 80);
    const nextReason = cleanText(editedArgs.reason, 'Điều chỉnh qua AI', 240);
    if (nextAmt !== ev.amount || nextDesc !== ev.description) {
      await perform({
        kind: 'correct',
        key,
        version: store.version,
        data: {
          id: ev.id,
          amount: nextAmt,
          description: nextDesc,
          reason: nextReason,
        },
      });
    } else if (editedArgs.category) {
      await perform({
        kind: 'category',
        key,
        version: store.version,
        data: {
          id: ev.id,
          category: cleanText(editedArgs.category, 'Khác', 80),
          reason: cleanText(editedArgs.reason, 'Phân loại qua AI', 240),
        },
      });
    }
    return { executed: true, toolName: proposal.name };
  }

  if (proposal.name === 'delete_transaction') {
    const ev = store.events.find((e) => e.id === String(editedArgs.eventId || ''));
    if (!ev) throw new Error('Không tìm thấy giao dịch để xóa.');
    const cancelReason = cleanText(editedArgs.reason, 'Xóa giao dịch qua AI Agent', 240);
    await perform({
      kind: 'deleteEvent',
      key,
      version: store.version,
      data: {
        id: ev.id,
        reason: cancelReason,
      },
    });
    return { executed: true, toolName: proposal.name };
  }

  if (proposal.name === 'create_budget') {
    const month = String(editedArgs.month || today.slice(0, 7));
    const category = cleanText(editedArgs.category, 'Ăn uống', 80);
    const amount = String(Math.max(10000, Math.round(Number(editedArgs.amountVnd || 3000000))));
    const existing = store.monthlyBudgets?.find((b) => b.month === month);
    const cats = [...(existing?.categories ?? [])];
    const idx = cats.findIndex((c) => fold(c.category) === fold(category));
    if (idx >= 0) cats[idx] = { category: cats[idx].category, amount };
    else cats.push({ category, amount });
    await perform({
      kind: 'monthlyBudget',
      key,
      version: store.version,
      data: {
        payload: JSON.stringify({
          month,
          accountIds: store.accounts.filter((a) => !a.archived).map((a) => a.id),
          income: existing?.income ?? '25000000',
          reserve: existing?.reserve ?? '5000000',
          categories: cats,
        }),
      },
    });
    return { executed: true, toolName: proposal.name };
  }

  if (proposal.name === 'delete_budget') {
    const month = String(editedArgs.month || today.slice(0, 7));
    await perform({
      kind: 'monthlyBudget',
      key,
      version: store.version,
      data: {
        payload: JSON.stringify({
          month,
          accountIds: store.accounts.filter((a) => !a.archived).map((a) => a.id),
          income: '0',
          reserve: '0',
          categories: [{ category: '__DELETED__', amount: '0' }],
        }),
      },
    });
    return { executed: true, toolName: proposal.name };
  }

  if (proposal.name === 'update_plan_or_goal') {
    const targetType = editedArgs.targetType === 'plan' ? 'plan' : 'goal';
    if (targetType === 'plan') {
      const p = store.plans.find((x) => x.id === String(editedArgs.id || '')) ?? store.plans.find((x) => !x.archived);
      if (!p) throw new Error('Không tìm thấy kế hoạch cần điều chỉnh.');
      await perform({
        kind: 'plan',
        key,
        version: store.version,
        data: {
          id: p.id,
          name: cleanText(editedArgs.name ?? p.name, p.name, 80),
          kind: p.kind,
          amount: String(Math.max(1000, Math.round(Number(editedArgs.amountVnd ?? p.amount)))),
          account: p.account,
          date: p.date,
          end: p.end,
          recurrence: p.recurrence,
          day: String(p.day),
          category: p.category,
          reason: cleanText(editedArgs.reason, 'Điều chỉnh kế hoạch qua AI Agent', 240),
        },
      });
      return { executed: true, toolName: proposal.name };
    }
    const g = store.goals.find((x) => x.id === String(editedArgs.id || '')) ?? store.goals.find((x) => x.status === 'active');
    if (!g) throw new Error('Không tìm thấy mục tiêu cần điều chỉnh.');
    await perform({
      kind: 'goal',
      key,
      version: store.version,
      data: {
        id: g.id,
        name: cleanText(editedArgs.name ?? g.name, g.name, 80),
        target: String(Math.max(1000, Math.round(Number(editedArgs.amountVnd ?? g.target)))),
        due: typeof editedArgs.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(editedArgs.due) ? editedArgs.due : g.due,
        priority: String(g.priority ?? 1),
        reason: cleanText(editedArgs.reason, 'Điều chỉnh mục tiêu qua AI Agent', 240),
      },
    });
    return { executed: true, toolName: proposal.name };
  }

  if (proposal.name === 'create_plan_and_aim') {
    const rawGoal = (editedArgs.goalInput ?? {}) as Record<string, any>;
    const rawPlan = (editedArgs.planItemInput ?? {}) as Record<string, any>;
    const sched = rawGoal.contributionSchedule;
    const tomorrow = nextDayIso(today);
    const minStart = tomorrow >= store.tracking ? tomorrow : store.tracking;
    const rawSchedStart = typeof sched?.start === 'string' ? sched.start.slice(0, 10) : '';
    const contributionStart =
      rawSchedStart > today && rawSchedStart >= store.tracking ? rawSchedStart : minStart;
    const rawPlanStart = typeof rawPlan.start === 'string' ? rawPlan.start.slice(0, 10) : '';
    const pStart = rawPlanStart > today && rawPlanStart >= store.tracking ? rawPlanStart : minStart;
    const minDueFloor = new Date(Date.parse(pStart + 'T00:00:00Z') + 35 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const rawDue = typeof rawGoal.due === 'string' ? rawGoal.due.slice(0, 10) : '2030-12-31';
    const clampedDue =
      rawDue > pStart && rawDue > contributionStart ? rawDue : minDueFloor;
    const goalName = cleanText(rawGoal.name, 'Mục tiêu tài chính AI', 80);

    const afterGoal = (await perform({
      kind: 'goal',
      key: crypto.randomUUID(),
      version: store.version,
      data: {
        name: goalName,
        target: String(rawGoal.target?.value || '500000000'),
        due: clampedDue,
        priority: String(rawGoal.priority ?? 1),
        ...(sched
          ? {
            contribution: String(sched.amount?.value || '5000000'),
            contributionAccount: String(sched.accountId || activeAcc?.id || 'bank'),
            contributionStart,
            contributionDay: String(Math.min(28, Math.max(1, Number(sched.dayOfMonth || 15)))),
          }
          : {}),
        reason: 'Tạo Aim qua AI Assistant'.trim(),
      },
    })) as { version?: number } | undefined;

    await perform({
      kind: 'plan',
      key: crypto.randomUUID(),
      version: typeof afterGoal?.version === 'number' ? afterGoal.version : store.version + 1,
      data: {
        name: cleanText(rawPlan.name, `Góp ${goalName}`, 80),
        kind: String(rawPlan.kind || 'expense'),
        amount: String(rawPlan.amount?.value || sched?.amount?.value || '5000000'),
        account: String(rawPlan.accountId || activeAcc?.id || 'bank'),
        date: pStart,
        end: clampedDue > pStart ? clampedDue : minDueFloor,
        recurrence: String(rawPlan.recurrence || 'monthly'),
        day: String(Math.min(28, Math.max(1, Number(rawPlan.dayOfMonth || 15)))),
        category: cleanText(rawPlan.category, 'Khác', 80),
        reason: 'Tạo Plan định kỳ qua AI Assistant'.trim(),
      },
    });

    if (editedArgs.workbook) {
      await savePlanAimWorkbook({
        mode,
        workspaceId,
        workbook: editedArgs.workbook as PlanAimWorkbook,
      });
    }
    return { executed: true, toolName: proposal.name };
  }

  if (proposal.name === 'manage_debts_shared_funds') {
    const keyStorage = 'finweave.debts_shared.v1';
    try {
      const prev = JSON.parse(localStorage.getItem(keyStorage) || '[]');
      const next = [{ id: `debt-${Date.now()}`, ...editedArgs, status: 'open', createdAt: today }, ...(Array.isArray(prev) ? prev : [])];
      localStorage.setItem(keyStorage, JSON.stringify(next.slice(0, 50)));
    } catch {}
    return { executed: true, toolName: proposal.name };
  }

  if (proposal.name === 'manage_automation_rules') {
    const keyStorage = 'finweave.automation_rules.v1';
    try {
      const prev = JSON.parse(localStorage.getItem(keyStorage) || '[]');
      const next = [{ id: `rule-${Date.now()}`, ...editedArgs, enabled: true, createdAt: today }, ...(Array.isArray(prev) ? prev : [])];
      localStorage.setItem(keyStorage, JSON.stringify(next.slice(0, 30)));
    } catch {}
    return { executed: true, toolName: proposal.name };
  }

  if (proposal.name === 'configure_agent_wallet') {
    const cur = loadLocalAgentWallet();
    const cap = Math.round(Number(editedArgs.monthlyCapVnd));
    const perTx = Math.round(Number(editedArgs.perTxLimitVnd));
    if (!Number.isFinite(cap) || cap < 0 || !Number.isFinite(perTx) || perTx < 0 || perTx > cap) {
      throw new Error('Hạn mức ví không hợp lệ.');
    }
    // Paused (Kill-Switch) stays exactly as the user left it.
    saveLocalAgentWallet({ ...cur, enabled: true, monthlyCapVnd: cap, perTxLimitVnd: perTx });
    return { executed: true, toolName: proposal.name };
  }

  throw new Error(`Hàm không hỗ trợ: ${proposal.name}`);
}

export function buildOcrChatResponse(params: {
  fileName: string;
  scan: ScreenshotScan;
  proposals: ToolCallProposal[];
  userPrompt?: string;
}): AiAgentResponse {
  const { fileName, scan, proposals, userPrompt } = params;
  const dupCount = proposals.filter((p) => p.impactPreview.some((i) => i.label === 'Cảnh báo trùng')).length;
  const totalVnd = proposals.reduce((s, p) => s + Number(p.args?.amountVnd || 0), 0);
  const steps: ReasoningStep[] = [
    {
      stepNo: 1,
      toolName: 'prepare_ocr_image',
      title: 'Tiền xử lý & kiểm tra khung ảnh',
      thought: 'Chuẩn hóa độ phân giải, nén JPEG và nhận dạng hướng xoay ảnh hóa đơn / màn hình chuyển khoản.',
      inputSummary: `${fileName}`,
      outputSummary: 'Sẵn sàng gửi bộ OCR đa luồng',
      status: 'done',
    },
    {
      stepNo: 2,
      toolName: 'scan_receipt_ocr',
      title: 'Nhận diện văn bản OCR (Windows vi-VN / Gemini Vision)',
      thought: 'Trích xuất văn bản thô; tự động chuyển Gemini Vision nếu phát hiện ký tự lỗi dấu tiếng Việt.',
      inputSummary: `Engine ${scan.engine} · ${scan.language}`,
      outputSummary: `${scan.rawText.split(/\r?\n/).filter(Boolean).length} dòng văn bản thô`,
      status: 'done',
    },
    {
      stepNo: 3,
      toolName: 'parse_ocr_transactions',
      title: 'Phân tách 3 luồng (FujiMart / TPBank / ZaloPay) & lọc tên món',
      thought: 'Tách số tiền, loại thu/chi, ngày giao dịch, mã tham chiếu và làm sạch tên hàng hóa.',
      inputSummary: `${scan.rows.length} dòng raw từ parser`,
      outputSummary: `${proposals.length} giao dịch hợp lệ (${fmtVnd(totalVnd)})`,
      status: 'done',
    },
    {
      stepNo: 4,
      toolName: 'deduplicate_and_tag',
      title: 'Khớp Auto-Tag & kiểm tra chống trùng 2 lớp',
      thought: 'Gắn danh mục/#Tag tự động và đối chiếu giao dịch đã ghi sổ trong khoảng ±1 ngày.',
      inputSummary: `Đối chiếu ${proposals.length} đề xuất với sổ cái`,
      outputSummary: dupCount > 0 ? `Cảnh báo ${dupCount} dòng nghi trùng (±1 ngày)` : 'Không phát hiện trùng lặp · Sẵn sàng lưu',
      status: 'done',
    },
  ];

  const promptPrefix = userPrompt?.trim() ? `Theo yêu cầu "${userPrompt.trim()}": ` : '';
  const previewList = proposals
    .slice(0, 3)
    .map((p) => `${p.title} (${p.args.description})`)
    .join('; ');
  const conclusion = proposals.length
    ? `OCR (${scan.engine}) đọc được ${proposals.length} giao dịch từ ${fileName}${dupCount ? ` · ${dupCount} dòng nghi trùng` : ''}`
    : `Chưa trích xuất được giao dịch hợp lệ từ ${fileName}`;
  const narrative = proposals.length
    ? `${promptPrefix}Đã trích xuất ${proposals.length} giao dịch (tổng ${fmtVnd(totalVnd)})${dupCount ? `, trong đó ${dupCount} dòng nghi trùng với sổ cái (±1 ngày)` : ''}: ${previewList}${proposals.length > 3 ? ` và ${proposals.length - 3} dòng khác` : ''}. Kiểm tra tài khoản đích bên dưới rồi bấm Lưu tất cả hoặc Xác nhận từng dòng.`
    : `${promptPrefix}Không tìm thấy dòng thu/chi rõ ràng từ ${fileName}. Hãy thử chụp rõ phần số tiền và ngày giao dịch.`;

  return {
    mode: 'tool_proposal',
    turnId: `ocr-turn-${Date.now()}`,
    conclusion,
    narrative,
    model: `FinWeave Multimodal OCR (${scan.engine})`,
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    reasoningSteps: steps,
    thinkingMeta: {
      mode: 'interleaved_thinking',
      budgetTokens: 1024,
      thoughtSummary: `Pipeline OCR 4 bước (${scan.engine}, ${scan.language}): trích xuất ${proposals.length} giao dịch (${fmtVnd(totalVnd)}), phát hiện ${dupCount} dòng nghi trùng.`,
    },
    toolsUsed: proposals.length ? ['scan_receipt_ocr', 'add_transaction'] : ['scan_receipt_ocr'],
    toolCalls: proposals,
    suggestedFollowUps: ['Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?'],
  };
}

export function parseReceiptLineItemsFromRawText(
  rawText: string,
  totalAmountVnd: number,
): Array<{
  lineNo: number;
  skuCode: string;
  itemName: string;
  category: string;
  needTier: 'needs' | 'wants' | 'unexpected';
  quantity: number;
  unitPriceVnd: number;
  lineTotalVnd: number;
}> {
  const lines = String(rawText ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: Array<{
    lineNo: number;
    skuCode: string;
    itemName: string;
    category: string;
    needTier: 'needs' | 'wants' | 'unexpected';
    quantity: number;
    unitPriceVnd: number;
    lineTotalVnd: number;
  }> = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(\d{5,7})\s+(.+)$/);
    if (!m) continue;
    const skuCode = m[1];
    const rest = m[2].replace(/\b\d{1,3}(?:[.,]\d{3})+\b/g, '').replace(/\s+/g, ' ').trim();
    if (rest.length < 2) continue;
    const f = fold(rest);
    const needTier: 'needs' | 'wants' | 'unexpected' = /\b(?:nuoc\s*(?:khoang|suoi|dua)|sua|gao|rau|thit|ca|trung|banh\s*mi|thuoc)\b/.test(f)
      ? 'needs'
      : /\b(?:tra|bia|banh\s*quy|keo|snack|ca\s*phe|cool\s*air)\b/.test(f)
        ? 'wants'
        : 'needs';
    const priceNums = [...lines[i].matchAll(/\b(\d{1,3}(?:[.,]\d{3})+)\b/g)].map((pm) => Number(pm[1].replace(/[.,]/g, '')));
    const lineTotal = priceNums.length > 0 ? priceNums[priceNums.length - 1] : 0;
    out.push({
      lineNo: out.length + 1,
      skuCode,
      itemName: rest.slice(0, 140),
      category: 'Ăn uống',
      needTier,
      quantity: 1,
      unitPriceVnd: lineTotal,
      lineTotalVnd: lineTotal,
    });
  }
  const missing = out.filter((x) => x.lineTotalVnd <= 0);
  if (missing.length > 0 && totalAmountVnd > 0) {
    const explicit = out.reduce((s, x) => s + x.lineTotalVnd, 0);
    const rem = Math.max(0, Math.round(totalAmountVnd - explicit));
    const each = Math.floor(rem / missing.length);
    missing.forEach((item, idx) => {
      const share = idx === missing.length - 1 ? rem - each * (missing.length - 1) : each;
      item.lineTotalVnd = share;
      item.unitPriceVnd = share;
    });
  }
  return out;
}

export async function scanReceiptToToolProposals(params: {
  file: File;
  accountId: string;
  store: Store;
  signal: AbortSignal;
  userPrompt?: string;
}): Promise<{ scan: ScreenshotScan; proposals: ToolCallProposal[]; agentResponse: AiAgentResponse }> {
  const { file, accountId, store, signal, userPrompt } = params;
  const scan = await scanScreenshot(accountId, file, signal, {
    startDate: store.tracking,
    endDate: (store.clock || new Date().toISOString()).slice(0, 10),
  });
  const rules = loadTagRules();
  const accName = store.accounts.find((a) => a.id === accountId)?.name ?? 'Tài khoản';

  const clockDay = (store.clock || new Date().toISOString()).slice(0, 10);
  const proposals: ToolCallProposal[] = scan.rows
    .filter((r) => r.amount && Number(r.amount) > 0)
    .slice(0, 10)
    .map((r, idx) => {
      const matched = matchTagRule(r.description, r.kind, rules);
      const kind = r.kind === 'income' ? 'income' : 'expense';
      const category = cleanText(matched.rule?.category ?? (kind === 'income' ? 'Thu nhập' : guessCategory(r.description, 'expense')), 'Khác', 80);
      const rawDesc = matched.rule?.customTag
        ? formatDescriptionWithTag(r.description, matched.rule.customTag)
        : r.description;
      const description = cleanText(rawDesc, 'Giao dịch OCR', 80);
      const amountVnd = Number(r.amount);
      const txDate = r.date && r.date >= store.tracking && r.date <= clockDay ? r.date : clockDay;
      const similar = findSimilarPostedEvent(store.events, { accountId, kind, amountVnd, date: txDate });
      const rowHasDupWarn = (r.warnings ?? []).some((w) => /tr[uù]ng|duplicate/i.test(w));
      const isPossibleDup = Boolean(similar || rowHasDupWarn);
      const rawItems =
        (Array.isArray(r.lineItems) && r.lineItems.length > 0 ? r.lineItems : undefined) ??
        (idx === 0 && Array.isArray(scan.lineItems) && scan.lineItems.length > 0 ? scan.lineItems : undefined) ??
        (idx === 0 ? parseReceiptLineItemsFromRawText(scan.rawText, amountVnd) : []);
      const lineItems = rawItems && rawItems.length > 0 ? rawItems : undefined;
      return {
        id: `ocr-${Date.now()}-${idx}`,
        name: 'add_transaction',
        title: `OCR #${idx + 1}: ${kind === 'income' ? '+' : '-'}${fmtVnd(amountVnd)} · ${category}`,
        summary: `${description} (${r.date || 'chưa rõ ngày'}${r.bank ? ` · ${r.bank}` : ''})${lineItems ? ` · Tách ${lineItems.length} món` : ''}${isPossibleDup ? ' · Nghi trùng giao dịch đã có' : ''}`,
        requiresConfirmation: true,
        args: {
          accountId,
          kind,
          amountVnd,
          category,
          description,
          date: txDate,
          reference: r.reference ? cleanText(r.reference, '', 80) : undefined,
          ...(lineItems ? { lineItems } : {}),
        },
        impactPreview: [
          { label: 'Engine OCR', value: scan.engine, tone: 'info' },
          { label: 'Số tiền đọc được', value: fmtVnd(amountVnd), tone: kind === 'income' ? 'positive' : 'warning' },
          { label: 'Ngày GD', value: r.date || 'Theo hôm nay', tone: 'info' },
          { label: 'Tài khoản đích', value: accName, tone: 'info' },
          ...(lineItems ? [{ label: 'Số món tách dòng', value: `${lineItems.length} món`, tone: 'positive' as const }] : []),
          ...(isPossibleDup ? [{ label: 'Cảnh báo trùng', value: 'Nghi trùng giao dịch đã có (±1 ngày)', tone: 'risk' as const }] : []),
        ],
      };
    });

  const agentResponse = buildOcrChatResponse({
    fileName: file.name,
    scan,
    proposals,
    userPrompt,
  });

  return { scan, proposals, agentResponse };
}

function buildShoppingResponseFe(params: {
  turnId: string;
  query: string;
  budgetCapVnd: number | null;
  store: Store;
  clockIso: string;
  pii: { redactedCount: number; redactedTypes: string[] };
  edit?: { stepNo: number; instruction: string; priorSteps?: ReasoningStep[] };
}): AiAgentResponse {
  const { turnId, query, budgetCapVnd, store, clockIso, pii, edit } = params;
  const products = buildCuratedShoppingCatalog(query, budgetCapVnd);
  const picked = pickFeaturedProduct(products, budgetCapVnd) ?? products[0];
  const simulation = simulatePurchaseDecision(store, picked, { clockIso });
  const tier = simulation.tier;
  const tierLabel = tierDisplayLabel(tier);

  const steps: ReasoningStep[] = [
    ...(edit?.priorSteps?.filter((s) => s.stepNo < Math.min(edit.stepNo, 2)) ?? [
      {
        stepNo: 1,
        toolName: 'input_guardrail',
        title: 'Guardrail & Ẩn danh PII',
        thought: `Kiểm tra phân quyền workspace và ẩn danh ${pii.redactedCount} trường nhạy cảm trước khi tìm sản phẩm.`,
        inputSummary: query.slice(0, 120),
        outputSummary: 'Hợp lệ',
        status: 'done',
      },
    ]),
    {
      stepNo: 2,
      toolName: 'search_shopping_products',
      title: `Tìm & so sánh sản phẩm (${tierLabel})`,
      thought: `Lọc ${products.length} lựa chọn${budgetCapVnd ? ` dưới ${fmtVnd(budgetCapVnd)}` : ''}, đối chiếu lịch sử giá 90 ngày (Sale xịn / Sale ảo) và ưu đãi thẻ/ví.`,
      inputSummary: `${query.slice(0, 90)}${budgetCapVnd ? ` · Trần ${fmtVnd(budgetCapVnd)}` : ''}`,
      outputSummary: `${picked.title} (${fmtVnd(picked.priceVnd)}) · ${picked.priceSignal.label}`,
      editableHint: 'VD: Chỉ tìm dưới 2,5 triệu',
      status: edit && edit.stepNo === 2 ? 'edited' : 'done',
    },
    {
      stepNo: 3,
      toolName: 'evaluate_purchase_affordability',
      title: edit ? 'Đối chiếu Tiêu được & Mục tiêu (Đã chỉnh)' : 'Đối chiếu Tiêu được & Plan & Aim',
      thought: edit
        ? `Áp dụng chỉ dẫn "${edit.instruction}" và tính lại Affordability Score (0–100) + Ma trận 3 phương án từ sổ cái thật.`
        : 'Kiểm tra thanh khoản Tiêu được, hạn mức danh mục, gánh nặng trả góp và số ngày trễ mục tiêu.',
      inputSummary: `${picked.title} (${fmtVnd(picked.priceVnd)})`,
      outputSummary: `Điểm an toàn ${simulation.affordabilityScore}/100 (${simulation.verdictLabel}) · Trễ mục tiêu ~${simulation.goalDelayDays} ngày`,
      editableHint: 'Chỉ tìm dưới 2,5 triệu để không chậm mục tiêu',
      status: edit && edit.stepNo >= 3 ? 'edited' : 'done',
    },
    {
      stepNo: 4,
      toolName: 'manage_wishlist',
      title: 'Tạo Shopping & Decision Card tương tác',
      thought: 'Cho phép kéo thanh trượt số tháng trả góp hoặc lưu Wishlist canh giá ngay trong hội thoại.',
      inputSummary: `Ưu đãi tốt nhất: ${simulation.bestPerk.providerName} (-${fmtVnd(simulation.bestPerk.estimatedSavingVnd)})`,
      outputSummary: 'Sẵn sàng trên thẻ quyết định bên dưới',
      status: 'done',
    },
  ];

  const narrativePrefix = edit ? `[Đã tính lại từ Bước ${edit.stepNo}${budgetCapVnd ? ` · Trần ${fmtVnd(budgetCapVnd)}` : ''}] ` : '';
  return {
    mode: 'shopping_decision',
    turnId,
    conclusion: `${picked.title} (${fmtVnd(picked.priceVnd)}) — Điểm an toàn ${simulation.affordabilityScore}/100: ${simulation.verdictLabel}.`,
    narrative:
      `${narrativePrefix}Đã phân tích ${products.length} lựa chọn thuộc ${tierLabel}. ` +
      `Lựa chọn nổi bật: ${picked.title} (${fmtVnd(picked.priceVnd)} · ${picked.priceSignal.label}), ` +
      `tiết kiệm thêm ${fmtVnd(picked.bestPerk.estimatedSavingVnd)} qua ${picked.bestPerk.providerName}. ` +
      `Tiêu được hiện có ${fmtVnd(simulation.safeToSpendBeforeVnd)}, điểm an toàn ${simulation.affordabilityScore}/100 (có thể làm chậm mục tiêu ~${simulation.goalDelayDays} ngày nếu trả thẳng).`,
    model: edit ? 'FinWeave Interactive Shopping CoT' : 'FinWeave Shopping Copilot (3 Tiers)',
    piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
    outputVerified: true,
    citations: products.map((p) => ({ title: `${p.merchantName} · ${p.title}`, url: p.sourceUrl })),
    shoppingDecision: {
      query,
      budgetCapVnd,
      tier,
      tierLabel,
      products,
      selectedProductId: picked.id,
      simulation,
    },
    reasoningSteps: steps,
    thinkingMeta: {
      mode: edit ? 'interleaved_thinking' : 'extended_thinking',
      budgetTokens: 1024,
      thoughtSummary: `Tầng ${tier} · Tiêu được ${fmtVnd(simulation.safeToSpendBeforeVnd)} · Score ${simulation.affordabilityScore}/100`,
      ...(edit ? { recomputedFromStep: edit.stepNo } : {}),
    },
    toolsUsed: ['search_shopping_products', 'evaluate_purchase_affordability'],
    toolCalls: [],
    suggestedFollowUps: ['Chỉ tìm dưới 2,5 triệu để không chậm mục tiêu mua nhà', 'Lập kế hoạch mua nhà 2 tỷ trong 5 năm'],
  };
}

function buildKnowledgeRagResponseFe(params: {
  turnId: string;
  question: string;
  pii: { redactedCount: number; redactedTypes: string[] };
}): AiAgentResponse {
  const kbHits = searchLocalKnowledgeBase(params.question, 3);
  const aprParams = extractInstallmentAprParams(params.question);
  const pitParams = extractPersonalIncomeTaxParams(params.question);
  const citations: AiCitation[] = kbHits.map((k) => ({
    title: `[Tri thức FinWeave] ${k.title} — ${k.sectionTitle}`,
    url: `knowledge://${k.docId}#${k.chunkIndex}`,
    sourceType: 'knowledge_base',
    docId: k.docId,
    effectiveDate: k.effectiveDate,
    snippet: k.contentText.slice(0, 240),
  }));

  let computedCalculator: RagEvidencePayload['computedCalculator'];
  let conclusion = '';
  const detailLines: string[] = [];

  if (aprParams) {
    const apr = computeEffectiveInstallmentApr(aprParams.feePct, aprParams.months);
    const aprVn = apr.effectiveAprPct.toFixed(2).replace('.', ',');
    computedCalculator = {
      kind: 'installment_apr',
      summary: `Phí chuyển đổi ${apr.feePct}% / ${apr.months} tháng => Lãi thực APR ≈ ${aprVn}%/năm`,
      details: { feePct: apr.feePct, months: apr.months, effectiveAprPct: apr.effectiveAprPct },
    };
    conclusion = `Trả góp 0% nhưng thu phí chuyển đổi ${apr.feePct}% trong ${apr.months} tháng có lãi suất thực tế (APR) khoảng ${aprVn}%/năm (${apr.effectiveAprPct}%/năm).`;
    detailLines.push(
      `• Công thức chuẩn: APR = (${apr.feePct}% × 24) / (${apr.months} + 1) = ${aprVn}%/năm (do dư nợ gốc giảm dần từng tháng).`,
    );
  } else if (pitParams) {
    const pit = computeVnPersonalIncomeTax(pitParams.grossMonthlyVnd, pitParams.dependents);
    computedCalculator = {
      kind: 'vn_personal_income_tax',
      summary: `Thuế TNCN phải nộp: ${fmtVnd(pit.taxPayableVnd)}/tháng · Thực nhận: ${fmtVnd(pit.netMonthlyVnd)}`,
      details: {
        grossMonthlyVnd: pit.grossMonthlyVnd,
        insuranceVnd: pit.insuranceVnd,
        taxableIncomeVnd: pit.taxableIncomeVnd,
        taxPayableVnd: pit.taxPayableVnd,
        netMonthlyVnd: pit.netMonthlyVnd,
      },
    };
    conclusion = `Lương Gross ${fmtVnd(pit.grossMonthlyVnd)} với ${pitParams.dependents} người phụ thuộc: Thuế TNCN phải nộp là ${fmtVnd(pit.taxPayableVnd)}/tháng (${pit.bracketSummary}), lương thực nhận (Net) là ${fmtVnd(pit.netMonthlyVnd)}/tháng.`;
    detailLines.push(
      `• Bảo hiểm bắt buộc (10,5%): ${fmtVnd(pit.insuranceVnd)}`,
      `• Giảm trừ bản thân (${fmtVnd(pit.personalDeductionVnd)}) + người phụ thuộc (${fmtVnd(pit.dependentDeductionVnd)})`,
      `• Thu nhập tính thuế: ${fmtVnd(pit.taxableIncomeVnd)}`,
    );
  } else {
    const top = kbHits[0];
    conclusion = top ? `Theo [Tri thức FinWeave] "${top.title}": ${top.contentText}` : 'Chưa tìm thấy mục tri thức phù hợp.';
  }

  const narrative = [
    conclusion,
    ...detailLines,
    `Nguồn tham chiếu: ${kbHits.map((k) => `[Tri thức FinWeave: ${k.docId}]`).join(', ')}.`,
  ].join('\n');

  return {
    mode: 'rag_knowledge',
    turnId: params.turnId,
    conclusion,
    narrative,
    model: 'FinWeave Hybrid Knowledge RAG + Deterministic Math',
    piiRedaction: { redactedCount: params.pii.redactedCount, redactedTypes: params.pii.redactedTypes },
    outputVerified: true,
    citations,
    ragEvidence: {
      kind: 'knowledge_base',
      embeddingEngine: 'vn-ngram-concept-768d',
      redactedPiiCount: params.pii.redactedCount,
      knowledgeHits: kbHits,
      computedCalculator,
    },
    reasoningSteps: [
      {
        stepNo: 1,
        toolName: 'input_guardrail_and_pii',
        title: 'Kiểm tra an toàn & Ẩn danh hóa PII',
        thought: 'Loại bỏ toàn bộ thông tin định danh trước khi truy vấn RAG.',
        inputSummary: params.question.slice(0, 100),
        outputSummary: params.pii.redactedCount > 0 ? `Đã ẩn ${params.pii.redactedCount} PII` : 'An toàn',
        status: 'done',
      },
      {
        stepNo: 2,
        toolName: 'search_knowledge_base',
        title: 'Truy xuất Kho tri thức Tài chính Chuẩn VN',
        thought: 'Tìm kiếm Hybrid RRF trong 5 bộ tài liệu chuẩn Việt Nam.',
        inputSummary: params.question.slice(0, 120),
        outputSummary: `${kbHits.length} trích đoạn từ ${kbHits.map((k) => k.docId).join(', ')}`,
        status: 'done',
      },
      {
        stepNo: 3,
        title: 'Tính toán chuẩn xác & gắn trích dẫn nguồn',
        thought: 'Áp dụng công thức định lượng thay vì suy đoán ngôn ngữ.',
        inputSummary: computedCalculator ? computedCalculator.kind : 'Tổng hợp quy tắc',
        outputSummary: computedCalculator ? computedCalculator.summary : `Đính kèm ${citations.length} nguồn`,
        status: 'done',
      },
    ],
    thinkingMeta: { mode: 'deterministic_cot', budgetTokens: 0 },
    toolsUsed: ['search_knowledge_base'],
    toolCalls: [],
    suggestedFollowUps: [
      'Dạo này mình hay mua đồ uống giải khát gì nhất và tốn bao nhiêu?',
      'Thuế TNCN khi lương 30 triệu với 1 người phụ thuộc?',
    ],
  };
}

function buildSemanticMemoryResponseFe(params: {
  turnId: string;
  question: string;
  store: Store;
  pii: { redactedCount: number; redactedTypes: string[] };
}): AiAgentResponse {
  const memSearch = hybridRetrieveStoreMemory(params.store, params.question, 12);
  const { aggregation, hits } = memSearch;
  const topLabel = aggregation.topItem
    ? `${aggregation.topItem.label} (${aggregation.topItem.count} lần · ${fmtVnd(aggregation.topItem.totalVnd)})`
    : 'Chưa có khoản nổi bật';
  const conclusion =
    aggregation.matchCount > 0
      ? `Tìm thấy ${aggregation.matchCount} khoản khớp ngữ nghĩa với tổng chi chính xác ${fmtVnd(aggregation.totalAmountVnd)}. Nhóm mua nhiều nhất: ${topLabel}.`
      : 'Chưa ghi nhận giao dịch hoặc món hàng hóa đơn nào khớp chủ đề ngữ nghĩa bạn hỏi.';

  const narrative = [
    conclusion,
    ...hits.slice(0, 6).map((h) => `• ${h.label} (${h.date || 'gần đây'}): ${fmtVnd(h.amountVnd)}`),
  ].join('\n');

  return {
    mode: 'rag_memory',
    turnId: params.turnId,
    conclusion,
    narrative,
    model: 'FinWeave 3-Way Hybrid RAG (Vector + Lexical RRF -> SQL)',
    piiRedaction: { redactedCount: Math.max(params.pii.redactedCount, memSearch.redactedPiiCount), redactedTypes: params.pii.redactedTypes },
    outputVerified: true,
    ragEvidence: {
      kind: 'personal_memory',
      embeddingEngine: memSearch.embeddingEngine,
      redactedPiiCount: memSearch.redactedPiiCount,
      memorySearch: memSearch,
    },
    reasoningSteps: [
      {
        stepNo: 1,
        toolName: 'input_guardrail_and_pii',
        title: 'Kiểm tra an toàn & Ẩn danh hóa PII',
        thought: 'Làm sạch PII trước khi tìm kiếm vector ký ức.',
        inputSummary: params.question.slice(0, 100),
        outputSummary: memSearch.redactedPiiCount > 0 ? `Đã ẩn ${memSearch.redactedPiiCount} PII` : 'An toàn',
        status: 'done',
      },
      {
        stepNo: 2,
        toolName: 'semantic_search_memory',
        title: 'Truy xuất ký ức 3-Way Hybrid RRF (đã ẩn PII)',
        thought: 'Tìm theo nghĩa tự nhiên trên giao dịch & món hàng receipt_line_items, loại trừ trùng hóa đơn cha.',
        inputSummary: params.question.slice(0, 120),
        outputSummary: `Khớp ${aggregation.matchCount} khoản · Nhiều nhất: ${topLabel}`,
        status: 'done',
      },
      {
        stepNo: 3,
        toolName: 'query_personal_ledger_sql',
        title: 'Cộng tổng SQL từ IDs đã khử trùng (0 ₫ sai số)',
        thought: aggregation.sqlAuditQuery,
        inputSummary: `${aggregation.matchCount} dòng khớp ngữ nghĩa`,
        outputSummary: `Tổng cộng = ${fmtVnd(aggregation.totalAmountVnd)}`,
        status: 'done',
      },
    ],
    thinkingMeta: { mode: 'deterministic_cot', budgetTokens: 0 },
    toolsUsed: ['semantic_search_memory', 'query_personal_ledger_sql'],
    toolCalls: [],
    suggestedFollowUps: [
      'Trả góp 0% nhưng thu phí chuyển đổi 5% trong 6 tháng thì lãi thực là bao nhiêu?',
      'Thuế TNCN khi lương 30 triệu với 1 người phụ thuộc?',
    ],
  };
}

function buildPaymentIntentResponseFe(params: {
  turnId: string;
  question: string;
  store: Store;
  pii: { redactedCount: number; redactedTypes: string[] };
}): AiAgentResponse {
  const radar = computeStoreForecastRadar(params.store);
  const qFold = fold(params.question);
  const parsedMoney = parseMoneyAmount(params.question);
  let merchantCanonical = 'EVN Điện lực';
  let amountVnd = parsedMoney ?? 865_000;
  let expectedBaselineVnd: number | undefined;

  if (/\b(?:p2p|nguyen |tran |le |ca nhan|chuyen khoan cho)\b/.test(qFold)) {
    const mName = params.question.match(/(?:cho|toi)\s+([A-Za-zÀ-ỹ\s]{3,40})/i);
    merchantCanonical = mName ? mName[1].trim() : 'Chuyển khoản cá nhân P2P';
  } else if (/\b(?:vnpt|internet|mang)\b/.test(qFold)) {
    const creep = radar.recurringBills.priceCreepAlerts.find((a) => fold(a.merchant).includes('vnpt'));
    merchantCanonical = 'VNPT Internet';
    amountVnd = parsedMoney ?? creep?.latestAmountVnd ?? 265_000;
    expectedBaselineVnd = creep?.previousMedianVnd ?? 220_000;
  } else {
    const evnBill = radar.recurringBills.upcoming30d.find((b) => fold(b.merchant).includes('evn'));
    merchantCanonical = evnBill?.merchant ?? 'EVN Điện lực';
    amountVnd = parsedMoney ?? evnBill?.expectedAmountVnd ?? 865_000;
  }

  const paymentIntent = createLocalPaymentIntent({
    merchantCanonical,
    category: 'Hóa đơn',
    amountVnd,
    expectedBaselineVnd,
  });

  const conclusion =
    paymentIntent.allowed && paymentIntent.intent
      ? `Đã chuẩn bị lệnh thanh toán ${paymentIntent.intent.billCode} cho ${paymentIntent.intent.merchantCanonical} số tiền ${fmtVnd(paymentIntent.intent.amountVnd)}${paymentIntent.intent.requiresPasskey ? ' (yêu cầu xác thực WebAuthn Passkey)' : ''}.`
      : `Lệnh thanh toán cho "${merchantCanonical}" bị chặn (${paymentIntent.blockCode}): ${paymentIntent.blockReason}`;

  return {
    mode: 'payment_intent',
    turnId: params.turnId,
    conclusion,
    narrative: conclusion,
    model: 'FinWeave Agent Spend Envelope (5-Layer Policy + VietQR)',
    piiRedaction: { redactedCount: params.pii.redactedCount, redactedTypes: params.pii.redactedTypes },
    outputVerified: true,
    paymentIntent,
    reasoningSteps: [
      {
        stepNo: 1,
        toolName: 'forecast_financial_radar',
        title: 'Xác minh hóa đơn sắp đến hạn',
        thought: 'Đối chiếu số tiền hóa đơn dự kiến và kiểm tra bất thường > 20%.',
        inputSummary: merchantCanonical,
        outputSummary: fmtVnd(amountVnd),
        status: 'done',
      },
      {
        stepNo: 2,
        toolName: 'prepare_bill_or_checkout',
        title: 'Kiểm tra 5 lớp Policy & Cấp One-Time Token + VietQR',
        thought: 'Áp dụng Kill-Switch, Anti-P2P Whitelist, Monthly Cap, Price-Drop Guard & Passkey Step-Up.',
        inputSummary: `${merchantCanonical} · ${fmtVnd(amountVnd)}`,
        outputSummary: paymentIntent.allowed && paymentIntent.intent ? paymentIntent.intent.billCode : `BLOCKED: ${paymentIntent.blockCode}`,
        status: 'done',
      },
    ],
    thinkingMeta: { mode: 'deterministic_cot', budgetTokens: 0 },
    toolsUsed: ['forecast_financial_radar', 'prepare_bill_or_checkout'],
    toolCalls: [],
    suggestedFollowUps: [
      'Dự báo dòng tiền, ngày cháy túi và hóa đơn sắp đến hạn',
      'Thử chuyển khoản P2P cho Nguyen Van B 300k bằng Ví Ủy Quyền AI',
    ],
  };
}

function buildForecastRadarResponseFe(params: {
  turnId: string;
  question: string;
  store: Store;
  pii: { redactedCount: number; redactedTypes: string[] };
}): AiAgentResponse {
  const forecastRadar = computeStoreForecastRadar(params.store);
  const firstBill = forecastRadar.recurringBills.upcoming30d[0];
  const firstCreep = forecastRadar.recurringBills.priceCreepAlerts[0];
  const firstRepurchase = forecastRadar.repurchaseAlerts[0];
  const conclusion = `Radar 7 Mô hình Dự báo: Tiêu được ${fmtVnd(forecastRadar.cashflowForecast.safeToSpendVnd)} · Runway ${forecastRadar.runway.runwayDays} ngày (${forecastRadar.runway.zeroBalanceDate}) · ${forecastRadar.recurringBills.upcoming30d.length} hóa đơn sắp đến hạn.`;
  const narrative = [
    conclusion,
    firstBill ? `• Hóa đơn tới hạn: ${firstBill.merchant} ~${fmtVnd(firstBill.expectedAmountVnd)} (còn ${firstBill.daysUntilDue} ngày).` : null,
    firstCreep ? `• Cảnh báo tăng phí: ${firstCreep.merchant} tăng +${firstCreep.increasePct}% (${fmtVnd(firstCreep.previousMedianVnd)} → ${fmtVnd(firstCreep.latestAmountVnd)}).` : null,
    firstRepurchase ? `• Chu kỳ mua lại: ${firstRepurchase.itemName} dự kiến hết sau ${firstRepurchase.daysUntilDepletion} ngày.` : null,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    mode: 'forecast_radar',
    turnId: params.turnId,
    conclusion,
    narrative,
    model: 'FinWeave 7-Model Proactive Forecasting Radar',
    piiRedaction: { redactedCount: params.pii.redactedCount, redactedTypes: params.pii.redactedTypes },
    outputVerified: true,
    forecastRadar,
    reasoningSteps: [
      {
        stepNo: 1,
        toolName: 'forecast_financial_radar',
        title: 'Chạy Radar 7 Mô hình Dự báo (P10/P50/P90, Runway, Mua lại, Mùa vụ)',
        thought: 'Kết hợp Monte Carlo dòng tiền, hóa đơn lặp 30 ngày, chu kỳ receipt_line_items & Wishlist.',
        inputSummary: `Khả dụng ${fmtVnd(forecastRadar.runway.availableCashVnd)}`,
        outputSummary: `Runway ${forecastRadar.runway.runwayDays} ngày · ${forecastRadar.repurchaseAlerts.length} nhắc mua lại`,
        status: 'done',
      },
    ],
    thinkingMeta: { mode: 'deterministic_cot', budgetTokens: 0 },
    toolsUsed: ['forecast_financial_radar'],
    toolCalls: [],
    suggestedFollowUps: [
      'Thanh toán hóa đơn điện EVN sắp đến hạn bằng Ví Ủy Quyền AI',
      'Tìm giúp mình tai nghe chống ồn khoảng 4 triệu đáng mua nhất?',
    ],
  };
}

export { settleLocalPaymentIntent };

const WISHLIST_STORAGE_KEY = 'finweave.wishlist.v1';

export interface SavedWishlistEntry {
  id: string;
  title: string;
  tier: string;
  category: string;
  currentPriceVnd: number;
  targetPriceVnd: number;
  merchantName: string;
  sourceUrl: string;
  autoAlertEnabled: boolean;
  savedAt: string;
}

export function loadLocalWishlist(): SavedWishlistEntry[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveShoppingWishlistItem(params: {
  mode: 'backend' | 'synthetic_mock';
  item: ShoppingProductOption;
  targetPriceVnd?: number;
  autoAlertEnabled?: boolean;
}): Promise<SavedWishlistEntry> {
  const targetPriceVnd =
    params.targetPriceVnd && params.targetPriceVnd > 0
      ? Math.round(params.targetPriceVnd)
      : Math.round(params.item.priceVnd * 0.9);
  const entry: SavedWishlistEntry = {
    id: `wl-${params.item.id}-${Date.now()}`,
    title: params.item.title,
    tier: params.item.tier,
    category: params.item.category,
    currentPriceVnd: params.item.priceVnd,
    targetPriceVnd,
    merchantName: params.item.merchantName,
    sourceUrl: params.item.sourceUrl,
    autoAlertEnabled: params.autoAlertEnabled !== false,
    savedAt: new Date().toISOString(),
  };

  if (params.mode === 'backend') {
    const ws = activeWorkspace();
    const res = await fetch(`${apiBase()}/v2/commerce/wishlist`, {
      method: 'POST',
      credentials: 'include',
      headers: backendHeaders(),
      body: JSON.stringify({
        ...(ws ? { workspaceId: ws } : {}),
        title: entry.title,
        tier: entry.tier,
        category: entry.category,
        currentPriceVnd: entry.currentPriceVnd,
        targetPriceVnd: entry.targetPriceVnd,
        sourceUrl: entry.sourceUrl,
        merchantName: entry.merchantName,
        autoAlertEnabled: entry.autoAlertEnabled,
      }),
    });
    if (!res.ok) throw new Error(`Không thể lưu Wishlist (HTTP ${res.status})`);
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const prev = loadLocalWishlist().filter((x) => x.title !== entry.title);
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify([entry, ...prev].slice(0, 30)));
    }
  } catch {}
  return entry;
}

export async function loadWishlistItems(mode: 'backend' | 'synthetic_mock'): Promise<SavedWishlistEntry[]> {
  if (mode === 'backend') {
    try {
      const ws = activeWorkspace();
      const qs = ws ? `?workspaceId=${encodeURIComponent(ws)}` : '';
      const res = await fetch(`${apiBase()}/v2/commerce/wishlist${qs}`, {
        method: 'GET',
        credentials: 'include',
        headers: backendHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          return json.items.map((r: any) => ({
            id: String(r.id),
            title: String(r.title),
            tier: String(r.tier || 'tier1_retail'),
            category: String(r.category || 'Mua sắm'),
            currentPriceVnd: Number(r.currentPriceVnd || 0),
            targetPriceVnd: Number(r.targetPriceVnd || 0),
            merchantName: String(r.merchantName || ''),
            sourceUrl: String(r.sourceUrl || ''),
            autoAlertEnabled: r.autoAlertEnabled !== false,
            savedAt: String(r.createdAt || ''),
          }));
        }
      }
    } catch {
      // Fallback to localStorage below
    }
  }
  return loadLocalWishlist();
}

export async function deleteWishlistItem(mode: 'backend' | 'synthetic_mock', id: string): Promise<void> {
  if (mode === 'backend') {
    const ws = activeWorkspace();
    const qs = ws ? `?workspaceId=${encodeURIComponent(ws)}` : '';
    await fetch(`${apiBase()}/v2/commerce/wishlist/${encodeURIComponent(id)}${qs}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: backendHeaders(),
    }).catch(() => {});
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const next = loadLocalWishlist().filter((x) => x.id !== id);
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {}
}

export async function settleBackendPaymentIntent(params: {
  workspaceId?: string | null;
  intentToken: string;
  passkeyVerified?: boolean;
  passkeyProofToken?: string;
}): Promise<{ settled: boolean; code?: string; message: string; eventId?: string }> {
  const ws = params.workspaceId || activeWorkspace() || '';
  const res = await fetch(`${apiBase()}/v2/commerce/payment-intents/settle`, {
    method: 'POST',
    credentials: 'include',
    headers: backendHeaders(),
    body: JSON.stringify({
      ...(ws ? { workspaceId: ws } : {}),
      intentToken: params.intentToken,
      passkeyVerified: Boolean(params.passkeyVerified),
      ...(params.passkeyProofToken ? { passkeyProofToken: params.passkeyProofToken } : {}),
    }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((payload as any)?.message || `Thanh toán Ví AI thất bại (HTTP ${res.status})`);
  }
  return payload;
}
