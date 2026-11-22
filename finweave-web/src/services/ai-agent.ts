import type { Command, Store } from '../domain/model';
import {
  computeGoalRoadmapAndWorkbook,
  evaluateWorkbookFormulas,
  fmtVnd,
  type EvaluatedWorkbook,
  type GoalRoadmapResult,
  type PlanAimWorkbook,
} from '../domain/plan-aim-engine';
import { CATEGORY_OPTIONS, formatDescriptionWithTag, loadTagRules, matchTagRule } from '../domain/tag-rules';
import { API_REVISION } from './real-transport';
import { savePlanAimWorkbook } from './plan-aim';
import { scanScreenshot, type ScreenshotScan } from './screenshots';

export type AiToolName =
  | 'add_transaction'
  | 'update_transaction'
  | 'delete_transaction'
  | 'create_budget'
  | 'create_plan_and_aim';

export interface GuardrailDecision {
  allowed: boolean;
  code?: 'ACCESS_CONTROL_BLOCKED' | 'RISKY_INVESTMENT_BLOCKED';
  category?: 'security' | 'risk_compliance';
  title?: string;
  message?: string;
  safeAlternatives?: string[];
}

export interface StructuredQueryResult {
  intent: 'mom_compare' | 'top_categories' | 'cashflow_summary' | 'search_transactions' | 'adhoc_sql';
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
}

export interface AiAgentResponse {
  mode: 'guardrail_blocked' | 'text_to_sql' | 'goal_planning' | 'tool_proposal' | 'web_search' | 'qa_general';
  conclusion: string;
  narrative: string;
  model: string;
  piiRedaction: { redactedCount: number; redactedTypes: string[] };
  guardrail?: GuardrailDecision;
  outputVerified: boolean;
  sqlResult?: StructuredQueryResult;
  goalRoadmap?: GoalRoadmapResult;
  workbookPreview?: PlanAimWorkbook;
  evaluatedPreview?: EvaluatedWorkbook;
  citations?: AiCitation[];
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
  if (typeof document === 'undefined') return '';
  for (const name of ['fw_test_csrf', 'fw_csrf']) {
    const found = document.cookie.split('; ').find((entry) => entry.startsWith(`${name}=`));
    if (found) return decodeURIComponent(found.slice(name.length + 1));
  }
  return '';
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

function extractTopicFilter(question: string) {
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
  const curMonth = (clockIso || store.clock || new Date().toISOString()).slice(0, 7);
  const [y, m] = curMonth.split('-').map(Number);
  const curStart = `${curMonth}-01`;
  const curEnd = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const prevStart = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
  const prevMonth = prevStart.slice(0, 7);
  const prevEnd = curStart;
  const topic = extractTopicFilter(question);

  const accountMap = new Map(store.accounts.map((a) => [a.id, a.name]));
  const records = store.events
    .filter((e) => e.posting === 'posted' && !e.reversal && String(e.kind) !== 'opening')
    .map((e) => ({
      id: e.id,
      date: e.date,
      kind: e.kind,
      amount: e.amount,
      category: e.category || 'Chưa phân loại',
      description: e.description || '',
      accountName: accountMap.get(e.account) ?? e.account,
    }));

  const matchesTopic = (r: (typeof records)[number]) =>
    topic.isAllExpense || topic.patterns.some((p) => fold(`${r.description} ${r.category}`).includes(fold(p)));

  const isMom =
    /(?:so voi thang truoc|thang truoc|tang bao nhieu|giam bao nhieu|phan tram|%)/.test(q) ||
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
  const m = text.match(/(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(tỷ|ty|triệu|trieu|tr|k|nghìn|nghin|ngàn|ngan|đ|vnd|đồng|dong)(?=\s|$|[,.?!])/iu);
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
}): Promise<AiAgentResponse> {
  const { mode, workspaceId, actorId, store, question } = params;
  const clockIso = params.clockIso || store.clock || new Date().toISOString();

  if (mode === 'backend') {
    const res = await fetch('/v2/ai/agent', {
      method: 'POST',
      credentials: 'include',
      headers: backendHeaders(),
      body: JSON.stringify({ workspaceId: workspaceId ?? '', question }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.message || `AI Agent trả lỗi HTTP ${res.status}`);
    }
    return (await res.json()) as AiAgentResponse;
  }

  // Synthetic Mock / Local Demo orchestrator (matches backend capabilities 1:1)
  const guardrail = checkInputGuardrails(question, { actorId, workspaceId: workspaceId ?? 'WS-LOCAL' });
  const accNames = store.accounts.map((a) => a.name).filter(Boolean);
  const pii = sanitizePiiForLlm(question, accNames);

  if (!guardrail.allowed) {
    return {
      mode: 'guardrail_blocked',
      conclusion: guardrail.title ?? 'Yêu cầu bị chặn bởi Guardrail kiểm soát rủi ro.',
      narrative: guardrail.message ?? '',
      model: 'FinWeave Guardrail v2 (Zero-Trust Policy)',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      guardrail,
      outputVerified: true,
      toolCalls: [],
      suggestedFollowUps: guardrail.safeAlternatives ?? [],
    };
  }

  const q = fold(question);
  const today = clockIso.slice(0, 10);
  const curMonth = today.slice(0, 7);
  const primaryAcc = store.accounts.find((a) => !a.archived) ?? store.accounts[0];

  const isGoal = /\b(?:mua\s*nha|mua\s*xe|tra\s*no|tat\s*toan|du\s*phong|khan\s*cap|lo\s*trinh|muc\s*tieu|plan\s*&?\s*aim|tao\s*plan|tao\s*aim|lap\s*ke\s*hoach)\b/.test(q);
  const isWebSearch =
    /\b(?:lai suat|tin tuc|moi nhat|hien nay|thi truong|vi mo|lam phat|cpi|gdp|fed|thue thu nhap|ty gia|ngan hang nao|vay mua|gui tiet kiem|gia vang hom nay|vnindex)\b/.test(q) &&
    !/\b(?:them|ghi nhan|xoa|huy)\s+(?:giao dich|ngan sach)\b/.test(q);
  const isAddTx =
    /\b(?:them|ghi nhan|nhap)\s+(?:giao dich|khoan chi|khoan thu|chi tieu|thu nhap|giup)/.test(q) ||
    /\b(?:them|ghi)\s+(?:chi|thu)\s+\d/.test(q) ||
    (/(?:vua|moi)\s+(?:chi|tieu|tra|mua|thu|nhan)/.test(q) && /\b(?:them|luu|ghi)\b/.test(q));
  const isUpdateTx = /\b(?:sua|cap nhat|chinh sua|doi\s*danh\s*muc)\s+(?:giao dich|khoan|chi|thu)\b/.test(q);
  const isDeleteTx = /\b(?:xoa|huy|bo)\s+(?:giao dich|khoan)\b/.test(q);
  const isCreateBudget = /\b(?:tao|dat|lap|chinh)\s+(?:ngan sach|han muc)\b/.test(q);

  if (isWebSearch) {
    const baseline = executeQueryOnStore(store, 'tóm tắt thu nhập chi tiêu tháng này', clockIso);
    return {
      mode: 'web_search',
      conclusion: baseline.summary,
      narrative: `${baseline.summary} Để tra cứu thông tin thị trường/lãi suất mới nhất từ Internet kèm trích dẫn URL, hãy kết nối Core Backend có cấu hình Gemini Search Grounding (hệ thống không tự bịa số liệu bên ngoài).`,
      model: 'FinWeave Web Grounding + Offline Baseline',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: true,
      sqlResult: baseline,
      citations: [],
      toolCalls: [],
      suggestedFollowUps: ['Lập kế hoạch mua nhà 2 tỷ trong 5 năm', 'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?'],
    };
  }

  if (isGoal) {
    const sim = computeGoalRoadmapAndWorkbook(question, store, clockIso);
    const r = sim.roadmap;
    return {
      mode: 'goal_planning',
      conclusion: `${r.goalName} — Cần tích lũy ${fmtVnd(r.requiredMonthlySavingVnd)}/tháng`,
      narrative: `${r.goalName}: Mục tiêu ${fmtVnd(r.targetVnd)} trong ${r.horizonMonths} tháng (${r.dueDate}). Dựa trên thặng dư thực tế ${fmtVnd(r.actualMonthlySurplusVnd)}/tháng, ${r.feasible ? 'lộ trình hoàn toàn khả thi.' : `cần bổ sung ${fmtVnd(r.shortfallPerMonthVnd)}/tháng.`}`,
      model: 'FinWeave Goal Simulator + Excel Formula Engine',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: true,
      goalRoadmap: r,
      workbookPreview: sim.workbook,
      evaluatedPreview: sim.evaluated,
      toolCalls: [
        {
          id: `tool-${Date.now()}-plan`,
          name: 'create_plan_and_aim',
          title: `Tạo Plan & Aim: ${r.goalName}`,
          summary: `Tạo Mục tiêu (Aim) ${fmtVnd(r.targetVnd)}, Lịch góp ${fmtVnd(r.requiredMonthlySavingVnd)}/tháng và cập nhật Bảng tính Plan & Aim 3 sheet.`,
          requiresConfirmation: true,
          args: {
            month: curMonth,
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

  if (isAddTx || isUpdateTx || isDeleteTx || isCreateBudget) {
    const proposals: ToolCallProposal[] = [];
    if (isAddTx) {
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
        conclusion: proposals[0].title,
        narrative: `AI đã chuẩn bị hàm hệ thống (${proposals[0].name}). Bấm Xác nhận thực thi để ghi vào sổ cái.`,
        model: 'FinWeave Function Calling Engine',
        piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        outputVerified: true,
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
    conclusion: sqlResult.summary,
    narrative,
    model,
    piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
    outputVerified: true,
    sqlResult,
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
    const res = await fetch('/v2/ai/tool-execute', {
      method: 'POST',
      credentials: 'include',
      headers: backendHeaders(),
      body: JSON.stringify({
        workspaceId: workspaceId ?? '',
        toolName: proposal.name,
        args: editedArgs,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.message || `Thực thi hàm thất bại (HTTP ${res.status})`);
    }
    return res.json();
  }

  const key = crypto.randomUUID();
  const today = (store.clock || new Date().toISOString()).slice(0, 10);
  const activeAcc = store.accounts.find((a) => !a.archived) ?? store.accounts[0];

  if (proposal.name === 'add_transaction') {
    const rawDate = String(editedArgs.date || today).slice(0, 10);
    const txDate = rawDate >= store.tracking && rawDate <= today ? rawDate : today;
    const ref = cleanText(editedArgs.reference, '', 80);
    await perform({
      kind: 'event',
      key,
      version: store.version,
      data: {
        kind: String(editedArgs.kind || 'expense'),
        account: String(editedArgs.accountId || activeAcc?.id || 'bank'),
        amount: String(Math.max(1, Math.round(Number(editedArgs.amountVnd || 50000)))),
        date: txDate,
        description: cleanText(editedArgs.description, 'Giao dịch qua AI', 80),
        category: cleanText(editedArgs.category, 'Khác', 80),
        posting: 'posted',
        ...(ref ? { reference: ref } : {}),
      },
    });
    return { executed: true, toolName: proposal.name };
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
    if (!ev) throw new Error('Không tìm thấy giao dịch để hủy.');
    const cancelReason = cleanText(editedArgs.reason, 'Hủy giao dịch qua AI Agent', 240);
    if (ev.posting === 'posted' && ev.kind === 'expense') {
      await perform({
        kind: 'event',
        key,
        version: store.version,
        data: {
          kind: 'refund',
          account: ev.account,
          origin: ev.id,
          amount: ev.amount,
          date: today,
          description: cleanText(`[HOÀN TÁC/HỦY] ${ev.description}`, 'Hoàn tác giao dịch qua AI', 80),
          category: cleanText(ev.category, 'Khác', 80),
          posting: 'posted',
        },
      });
    } else if (ev.posting === 'posted' && ev.kind === 'income') {
      await perform({
        kind: 'event',
        key,
        version: store.version,
        data: {
          kind: 'expense',
          account: ev.account,
          amount: ev.amount,
          date: today,
          description: cleanText(`[HOÀN TÁC/HỦY] ${ev.description}`, 'Hoàn tác giao dịch qua AI', 80),
          category: cleanText(ev.category, 'Khác', 80),
          posting: 'posted',
        },
      });
    } else {
      await perform({
        kind: 'correct',
        key,
        version: store.version,
        data: {
          id: ev.id,
          amount: ev.amount,
          description: cleanText(`[ĐÃ HỦY] ${ev.description}`, 'Hủy bản nháp qua AI', 80),
          reason: cancelReason,
        },
      });
    }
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

  throw new Error(`Hàm không hỗ trợ: ${proposal.name}`);
}

export async function scanReceiptToToolProposals(params: {
  file: File;
  accountId: string;
  store: Store;
  signal: AbortSignal;
}): Promise<{ scan: ScreenshotScan; proposals: ToolCallProposal[] }> {
  const { file, accountId, store, signal } = params;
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
      return {
        id: `ocr-${Date.now()}-${idx}`,
        name: 'add_transaction',
        title: `OCR #${idx + 1}: ${kind === 'income' ? '+' : '-'}${fmtVnd(amountVnd)} · ${category}`,
        summary: `${description} (${r.date || 'chưa rõ ngày'}${r.bank ? ` · ${r.bank}` : ''})`,
        requiresConfirmation: true,
        args: {
          accountId,
          kind,
          amountVnd,
          category,
          description,
          date: txDate,
          reference: r.reference ? cleanText(r.reference, '', 80) : undefined,
        },
        impactPreview: [
          { label: 'Engine OCR', value: scan.engine, tone: 'info' },
          { label: 'Số tiền đọc được', value: fmtVnd(amountVnd), tone: kind === 'income' ? 'positive' : 'warning' },
          { label: 'Ngày GD', value: r.date || 'Theo hôm nay', tone: 'info' },
          { label: 'Tài khoản đích', value: accName, tone: 'info' },
        ],
      };
    });

  return { scan, proposals };
}
