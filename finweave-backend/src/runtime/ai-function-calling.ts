import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Actor } from './identity.ts';
import type { Config } from './config.ts';
import type { Envelope } from './contracts.ts';
import type { Tx } from './uow.ts';
import { applyFinance } from './finance.ts';
import { applyBusiness, facts } from './business.ts';
import { eventRevision, group, history } from './finance-store.ts';
import { digest, open, seal, token } from './crypto.ts';
import { fail } from './errors.ts';
import {
  checkInputGuardrails,
  sanitizePiiForLlm,
  validateOutputGuardrails,
  type GuardrailDecision,
} from './ai-guardrails.ts';
import {
  executeQueryOnFacts,
  generateAdHocSqlWithGemini,
  executeScopedLedgerSql,
  formatSqlQuerySummary,
  compileStructuredQuery,
  runTextToSqlQuery,
  type StructuredQueryResult,
} from './ai-text-to-sql.ts';
import {
  buildWorkbookFromLedger,
  computeGoalRoadmapAndWorkbook,
  evaluateWorkbookFormulas,
  fmtVnd,
  type EvaluatedWorkbook,
  type GoalRoadmapResult,
  type PlanAimWorkbook,
} from './ai-planning-engine.ts';

export type AiToolName =
  | 'add_transaction'
  | 'update_transaction'
  | 'delete_transaction'
  | 'create_budget'
  | 'create_plan_and_aim';

export interface ToolCallProposal {
  id: string;
  name: AiToolName;
  title: string;
  summary: string;
  requiresConfirmation: boolean;
  args: Record<string, unknown>;
  impactPreview: {
    label: string;
    value: string;
    tone?: 'positive' | 'warning' | 'risk' | 'info';
  }[];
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
  piiRedaction: {
    redactedCount: number;
    redactedTypes: string[];
  };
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

export const GEMINI_FUNCTION_DECLARATIONS = [
  {
    name: 'add_transaction',
    description:
      'Đề xuất thêm một giao dịch thu nhập hoặc chi tiêu mới vào sổ cái FinWeave của người dùng hiện tại.',
    parameters: {
      type: 'OBJECT',
      properties: {
        kind: { type: 'STRING', description: "'income' hoặc 'expense'" },
        amountVnd: { type: 'NUMBER', description: 'Số tiền VND nguyên dương' },
        category: { type: 'STRING', description: 'Danh mục chi/thu (VD: Ăn uống, Đi lại, Mua sắm, Hóa đơn, Thu nhập)' },
        description: { type: 'STRING', description: 'Mô tả ngắn gọn khoản giao dịch' },
        date: { type: 'STRING', description: 'Ngày YYYY-MM-DD' },
      },
      required: ['kind', 'amountVnd', 'description'],
    },
  },
  {
    name: 'update_transaction',
    description:
      'Đề xuất cập nhật danh mục, số tiền hoặc mô tả cho một giao dịch đã tồn tại trong sổ cái của người dùng.',
    parameters: {
      type: 'OBJECT',
      properties: {
        targetQuery: { type: 'STRING', description: 'Từ khóa tìm mô tả hoặc ID giao dịch cần sửa' },
        amountVnd: { type: 'NUMBER', description: 'Số tiền mới (nếu đổi)' },
        category: { type: 'STRING', description: 'Danh mục mới' },
        description: { type: 'STRING', description: 'Mô tả mới' },
      },
      required: ['targetQuery'],
    },
  },
  {
    name: 'delete_transaction',
    description:
      'Đề xuất hủy / hoàn tác bút toán một giao dịch theo nguyên tắc ghi sổ kép bất biến (tạo bút toán đảo ngược).',
    parameters: {
      type: 'OBJECT',
      properties: {
        targetQuery: { type: 'STRING', description: 'Từ khóa mô tả hoặc ID giao dịch cần xóa/hủy' },
        reason: { type: 'STRING', description: 'Lý do hủy giao dịch' },
      },
      required: ['targetQuery'],
    },
  },
  {
    name: 'create_budget',
    description: 'Đề xuất thiết lập ngân sách hàng tháng cho người dùng.',
    parameters: {
      type: 'OBJECT',
      properties: {
        month: { type: 'STRING', description: 'Tháng YYYY-MM' },
        category: { type: 'STRING', description: 'Tên danh mục cần đặt ngân sách' },
        amountVnd: { type: 'NUMBER', description: 'Hạn mức VND cho danh mục hoặc tổng tháng' },
      },
      required: ['amountVnd'],
    },
  },
  {
    name: 'create_plan_and_aim',
    description:
      'Tạo đồng bộ Mục tiêu tài chính (Aim), Lịch góp định kỳ (Plan) và lưu Bảng tính Plan & Aim 3 sheet (Financial Goals, 5-Year Plan, What-If).',
    parameters: {
      type: 'OBJECT',
      properties: {
        goalType: { type: 'STRING', description: "'house' | 'car' | 'debt' | 'emergency' | 'custom'" },
        goalName: { type: 'STRING' },
        targetVnd: { type: 'NUMBER' },
        horizonMonths: { type: 'NUMBER' },
        monthlyIncomeVnd: { type: 'NUMBER' },
        monthlyExpenseVnd: { type: 'NUMBER' },
      },
      required: ['goalName', 'targetVnd', 'horizonMonths'],
    },
  },
] as const;

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

function parseMoneyAmount(text: string): number | null {
  const m = text.match(
    /(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(tỷ|ty|triệu|trieu|tr|k|nghìn|nghin|ngàn|ngan|đ|vnd|đồng|dong)(?=\s|$|[,.?!])/iu,
  );
  if (!m) return null;
  const raw = m[1];
  const unit = fold(m[2]);
  const grouped = /^\d{1,3}(?:[.,]\d{3})+$/.test(raw);
  const val = Number(grouped ? raw.replace(/[.,]/g, '') : raw.replace(',', '.'));
  if (!Number.isFinite(val) || val <= 0) return null;
  if (unit === 'ty') return Math.round(val * 1_000_000_000);
  if (unit === 'trieu' || unit === 'tr') return Math.round(val * 1_000_000);
  if (unit === 'k' || unit === 'nghin' || unit === 'ngan') return Math.round(val * 1_000);
  return Math.round(val);
}

function guessCategoryFromText(text: string, kind: 'income' | 'expense'): string {
  if (kind === 'income') return 'Thu nhập';
  const q = fold(text);
  if (/ca phe|cafe|coffee|tra sua|an sang|an trua|an toi|com|pho|bun|nha hang|an uong/.test(q)) return 'Ăn uống';
  if (/grab|taxi|xang|xe|ve may bay|di lai/.test(q)) return 'Đi lại';
  if (/fujimart|sieu thi|winmart|coopmart|shopee|lazada|mua sam/.test(q)) return 'Mua sắm';
  if (/apple|google|icloud|netflix|spotify|dich vu so/.test(q)) return 'Dịch vụ số';
  if (/dien|nuoc|internet|wifi|tien nha|thue nha|hoa don/.test(q)) return 'Hóa đơn';
  return 'Khác';
}

function findMatchingEvent(factsPayload: any, queryOrId: string) {
  const events = (factsPayload?.events ?? []).filter((e: any) => {
    const p = e.payload ?? e;
    return p.kind !== 'opening' && !p.reversalOf && !e.reversal && p.posting !== 'reversed';
  });
  const byId = events.find((e: any) => e.id === queryOrId);
  if (byId) return byId;
  const q = fold(queryOrId).trim();
  const terms = q.split(/\s+/).filter((t) => t.length >= 2 && !['giao', 'dich', 'khoan', 'nay', 'giup', 'voi'].includes(t));
  let best: any = null;
  let bestScore = 0;
  for (const ev of events) {
    const p = ev.payload ?? ev;
    const hay = fold(`${ev.id} ${p.description ?? ''} ${p.category ?? ''} ${p.date ?? ''}`);
    let score = 0;
    for (const term of terms) {
      if (hay.includes(term)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = ev;
    }
  }
  return bestScore > 0 ? best : events[0] ?? null;
}

function resolvePrimaryAccount(factsPayload: any, preferredId?: string) {
  const accounts = (factsPayload?.accounts ?? []).filter(
    (a: any) => !(a.payload?.archived ?? a.archived),
  );
  if (preferredId) {
    const hit = accounts.find((a: any) => a.id === preferredId);
    if (hit) return hit;
  }
  return accounts[0] ?? null;
}

function buildPlanAimToolProposal(
  factsPayload: any,
  clockIso: string,
  sim: ReturnType<typeof computeGoalRoadmapAndWorkbook>,
): ToolCallProposal {
  const acc = resolvePrimaryAccount(factsPayload);
  const accName = acc?.payload?.name ?? acc?.name ?? 'Tài khoản chính';
  const curMonth = clockIso.slice(0, 7);
  const roadmap = sim.roadmap;

  return {
    id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: 'create_plan_and_aim',
    title: `Tạo Plan & Aim: ${roadmap.goalName}`,
    summary: `Lưu Mục tiêu ${fmtVnd(roadmap.targetVnd)} (${roadmap.horizonMonths} tháng), tạo lịch góp ${fmtVnd(roadmap.requiredMonthlySavingVnd)}/tháng qua ${accName} và cập nhật Bảng tính Plan & Aim 3 sheet.`,
    requiresConfirmation: true,
    args: {
      workspaceId: factsPayload?.workspaceId ?? '',
      month: curMonth,
      goalInput: sim.toolDraft.goalInput,
      planItemInput: sim.toolDraft.planItemInput,
      workbook: sim.workbook,
    },
    impactPreview: [
      { label: 'Mục tiêu (Aim)', value: fmtVnd(roadmap.targetVnd), tone: 'info' },
      { label: 'Góp cần thiết/tháng (PMT)', value: fmtVnd(roadmap.requiredMonthlySavingVnd), tone: 'warning' },
      {
        label: 'Tính khả thi hiện tại',
        value: roadmap.feasible
          ? `Khả thi (dư ${fmtVnd(roadmap.actualMonthlySurplusVnd)}/tháng)`
          : `Thiếu ${fmtVnd(roadmap.shortfallPerMonthVnd)}/tháng`,
        tone: roadmap.feasible ? 'positive' : 'risk',
      },
      { label: 'Bảng tính Plan & Aim', value: '3 Sheets + ECharts', tone: 'positive' },
    ],
  };
}

async function tryGeminiToolOrNarrative(params: {
  sanitizedQuestion: string;
  clockIso: string;
  contextSummary: string;
}): Promise<{
  model: string;
  functionCall?: { name: string; args: Record<string, unknown> };
  text?: string;
} | null> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  const model = process.env.GEMINI_CHAT_MODEL?.trim() || 'gemini-3.1-flash-lite-preview';

  const systemInstruction =
    'Bạn là Trợ lý Tài chính Cá nhân FinWeave bằng tiếng Việt. Chỉ tư vấn dựa trên dữ liệu đã ẩn danh trong ngữ cảnh được cung cấp. ' +
    'TUYỆT ĐỐI KHÔNG đưa lời khuyên mua/bán cổ phiếu cụ thể, margin, forex hay cam kết lợi nhuận. ' +
    'Khi người dùng yêu cầu thêm/sửa/xóa giao dịch, lập ngân sách hoặc tạo Plan & Aim, hãy gọi đúng tool declaration tương ứng.';

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [
            {
              role: 'user',
              parts: [{ text: `Ngữ cảnh đã ẩn danh:\n${params.contextSummary}\n\nYêu cầu (${params.clockIso.slice(0, 10)}): ${params.sanitizedQuestion}` }],
            },
          ],
          tools: [{ functionDeclarations: GEMINI_FUNCTION_DECLARATIONS }],
          generationConfig: { temperature: 0.15, maxOutputTokens: 500 },
        }),
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!res.ok) return null;
    const json: any = await res.json();
    const parts: any[] = json?.candidates?.[0]?.content?.parts ?? [];
    const fnPart = parts.find((p) => p.functionCall);
    if (fnPart?.functionCall?.name) {
      return {
        model,
        functionCall: {
          name: String(fnPart.functionCall.name),
          args: (fnPart.functionCall.args ?? {}) as Record<string, unknown>,
        },
      };
    }
    const text = parts
      .map((p) => p.text)
      .filter(Boolean)
      .join('\n')
      .trim();
    return text ? { model, text } : null;
  } catch {
    return null;
  }
}

export function needsWebSearch(question: string): boolean {
  const q = fold(question);
  const hasExternalTopic =
    /\b(?:lai suat|tin tuc|moi nhat|hien nay|thi truong|vi mo|lam phat|cpi|gdp|fed|thue thu nhap|ty gia|ngan hang nao|vay mua|gui tiet kiem|gia vang hom nay|vnindex)\b/.test(
      q,
    );
  const isPureToolWrite = /\b(?:them|ghi nhan|xoa|huy)\s+(?:giao dich|ngan sach)\b/.test(q);
  return hasExternalTopic && !isPureToolWrite;
}

async function callGeminiWithWebSearch(params: {
  sanitizedQuestion: string;
  clockIso: string;
  personalContextSummary: string;
}): Promise<{ model: string; text: string; citations: AiCitation[] } | null> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  const model = process.env.GEMINI_CHAT_MODEL?.trim() || 'gemini-2.5-flash';

  const systemInstruction =
    'Bạn là Trợ lý Tài chính Cá nhân FinWeave bằng tiếng Việt. ' +
    'Hãy sử dụng công cụ Google Search để tra cứu thông tin tài chính/thị trường mới nhất tại thời điểm hiện tại (ưu tiên kết quả gần nhất trước). ' +
    'Kết hợp đối chiếu với dữ liệu thu nhập/chi tiêu đã ẩn danh của người dùng để phân tích tính khả thi. ' +
    'TUYỆT ĐỐI KHÔNG đưa lời khuyên đầu tư cổ phiếu cụ thể, margin, forex hay cam kết lợi nhuận.';

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Ngày tham chiếu: ${params.clockIso.slice(0, 10)}\nDữ liệu cá nhân đã ẩn danh trong app:\n${params.personalContextSummary}\n\nCâu hỏi: ${params.sanitizedQuestion}`,
                },
              ],
            },
          ],
          tools: [{ google_search: {} }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 700 },
        }),
        signal: AbortSignal.timeout(9000),
      },
    );
    if (!res.ok) return null;
    const json: any = await res.json();
    const candidate = json?.candidates?.[0];
    const parts: any[] = candidate?.content?.parts ?? [];
    const text = parts
      .map((p) => p.text)
      .filter(Boolean)
      .join('\n')
      .trim();
    if (!text) return null;

    const chunks: any[] = candidate?.groundingMetadata?.groundingChunks ?? [];
    const seenUrls = new Set<string>();
    const citations: AiCitation[] = [];
    for (const c of chunks) {
      const uri = String(c?.web?.uri ?? '').trim();
      const title = String(c?.web?.title ?? uri).trim();
      if (/^https?:\/\//i.test(uri) && !seenUrls.has(uri)) {
        seenUrls.add(uri);
        citations.push({ title: title || uri, url: uri });
      }
    }
    return { model: `${model} + Google Search`, text, citations: citations.slice(0, 8) };
  } catch {
    return null;
  }
}

const safePathSegment = (raw: string) => String(raw ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) || 'default';

export async function loadPlanAimWorkbookRecord(
  tx: Tx | null,
  config: Config | null,
  runtimeStateDir: string,
  subjectId: string,
  workspaceId: string,
): Promise<PlanAimWorkbook | null> {
  const safeSubject = safePathSegment(subjectId);
  const safeWorkspace = safePathSegment(workspaceId);
  const scope = `plan-aim:${subjectId}:${workspaceId}`;
  if (tx && config) {
    const row = await tx.one(
      "SELECT body FROM fw_auth.replays WHERE scope=$1 AND operation='plan_aim_workbook' AND key='v1'",
      [scope],
    );
    if (typeof row?.body === 'string') {
      try {
        const opened = open<PlanAimWorkbook>(config.replayKey, row.body, scope);
        if (opened && typeof opened === 'object') return opened;
      } catch {
        // Fallback to local state file below
      }
    }
  }
  const filePath = resolve(runtimeStateDir, `plan-aim-${safeSubject}-${safeWorkspace}.json`);
  try {
    const raw = await readFile(filePath, 'utf8');
    return JSON.parse(raw) as PlanAimWorkbook;
  } catch {
    return null;
  }
}

export async function savePlanAimWorkbookRecord(
  tx: Tx | null,
  config: Config | null,
  runtimeStateDir: string,
  subjectId: string,
  workspaceId: string,
  workbook: PlanAimWorkbook,
): Promise<PlanAimWorkbook> {
  const nextWb: PlanAimWorkbook = {
    ...workbook,
    version: (workbook.version || 0) + 1,
    updatedAt: new Date().toISOString(),
  };
  const safeSubject = safePathSegment(subjectId);
  const safeWorkspace = safePathSegment(workspaceId);
  const scope = `plan-aim:${subjectId}:${workspaceId}`;
  if (tx && config) {
    const sealed = seal(config.replayKey, nextWb, scope);
    const dig = digest(config.pepper, 'plan-aim-workbook', sealed);
    await tx.query(
      "INSERT INTO fw_auth.replays(scope,operation,key,digest,body,expires_at) VALUES($1,'plan_aim_workbook','v1',$2,$3,'9999-12-31T23:59:59.000Z') ON CONFLICT(scope,operation,key) DO UPDATE SET digest=excluded.digest,body=excluded.body,expires_at=excluded.expires_at",
      [scope, dig, sealed],
    );
  }
  await mkdir(runtimeStateDir, { recursive: true });
  const filePath = resolve(runtimeStateDir, `plan-aim-${safeSubject}-${safeWorkspace}.json`);
  await writeFile(filePath, JSON.stringify(nextWb, null, 2), { mode: 0o600 });
  return nextWb;
}

export async function runAiAgentOrchestrator(params: {
  tx?: Tx | null;
  workspaceId: string;
  actorId: string;
  clockIso: string;
  question: string;
  factsPayload: any;
  sensitiveNames?: string[];
  allowGemini?: boolean;
}): Promise<AiAgentResponse> {
  const { tx, workspaceId, actorId, clockIso, question, factsPayload } = params;

  // 1. Security, Tenant Isolation & Risk Compliance Guardrails
  const guardrail = checkInputGuardrails(question, { actorId, workspaceId });
  const accNames = (factsPayload?.accounts ?? []).map((a: any) => String(a.payload?.name ?? a.name ?? '')).filter(Boolean);
  const pii = sanitizePiiForLlm(question, [...(params.sensitiveNames ?? []), ...accNames]);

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
  const today = (clockIso || new Date().toISOString()).slice(0, 10);
  const curMonth = today.slice(0, 7);
  const primaryAcc = resolvePrimaryAccount(factsPayload);
  const primaryAccName = primaryAcc?.payload?.name ?? primaryAcc?.name ?? 'Tài khoản chính';

  // 2. Detect Goal Planning / Plan & Aim Simulation vs Web Search
  const isWebQuery = needsWebSearch(question);
  const isGoalPlanning =
    !isWebQuery &&
    /\b(?:mua\s*nha|mua\s*xe|tra\s*no|tat\s*toan|du\s*phong|khan\s*cap|lo\s*trinh|muc\s*tieu|plan\s*&?\s*aim|tao\s*plan|tao\s*aim|lap\s*ke\s*hoach|mo\s*phong.*(?:nha|xe|no|du\s*phong|ti[eê]t\s*ki[eệ]m))\b/.test(
      q,
    );

  // 3. Detect Explicit Mutation / Function Calling intents
  const isAddTx =
    /\b(?:them|ghi nhan|nhap)\s+(?:giao dich|khoan chi|khoan thu|chi tieu|thu nhap|giup)/.test(q) ||
    /\b(?:them|ghi)\s+(?:chi|thu)\s+\d/.test(q) ||
    (/(?:vua|moi)\s+(?:chi|tieu|tra|mua|thu|nhan)/.test(q) && /\b(?:them|luu|ghi)\b/.test(q));
  const isUpdateTx = /\b(?:sua|cap nhat|chinh sua|doi\s*danh\s*muc)\s+(?:giao dich|khoan|chi|thu)\b/.test(q);
  const isDeleteTx = /\b(?:xoa|huy|bo)\s+(?:giao dich|khoan)\b/.test(q);
  const isCreateBudget = /\b(?:tao|dat|lap|chinh)\s+(?:ngan sach|han muc)\b/.test(q);

  if (isWebQuery) {
    const baselineSql = tx
      ? await runTextToSqlQuery(tx, workspaceId, factsPayload, 'tóm tắt thu nhập chi tiêu tháng này', clockIso)
      : executeQueryOnFacts(factsPayload, 'tóm tắt thu nhập chi tiêu tháng này', clockIso);

    const webRes =
      params.allowGemini !== false && process.env.GEMINI_API_KEY?.trim()
        ? await callGeminiWithWebSearch({
            sanitizedQuestion: pii.sanitized,
            clockIso,
            personalContextSummary: baselineSql.summary,
          })
        : null;

    const rawAnswer = webRes
      ? webRes.text
      : `${baselineSql.summary} Hiện chưa có kết nối Internet/Gemini Search trực tiếp để tra cứu tin mới nhất nên hệ thống giữ nguyên số liệu sổ cái cá nhân (không tự bịa lãi suất hay tin thị trường).`;
    const checkedOut = validateOutputGuardrails(rawAnswer);

    return {
      mode: 'web_search',
      conclusion: checkedOut.text.split('\n')[0] || baselineSql.summary,
      narrative: checkedOut.text,
      model: webRes?.model ?? 'FinWeave Quantitative Baseline (Offline Fallback)',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: checkedOut.verified,
      sqlResult: baselineSql,
      citations: webRes?.citations ?? [],
      toolCalls: [],
      suggestedFollowUps: [
        'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
        'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?',
      ],
    };
  }

  if (isGoalPlanning) {
    const sim = computeGoalRoadmapAndWorkbook(question, factsPayload, clockIso);
    const toolProposal = buildPlanAimToolProposal(factsPayload, clockIso, sim);
    const r = sim.roadmap;
    const rawNarrative =
      `${r.goalName}: Mục tiêu ${fmtVnd(r.targetVnd)} trong ${r.horizonMonths} tháng (đáo hạn ${r.dueDate}). ` +
      `Cần góp ${fmtVnd(r.requiredMonthlySavingVnd)}/tháng so với thặng dư thực tế ${fmtVnd(r.actualMonthlySurplusVnd)}/tháng. ` +
      (r.feasible
        ? 'Kế hoạch KHẢ THI với dòng tiền hiện tại.'
        : `Đang thiếu ${fmtVnd(r.shortfallPerMonthVnd)}/tháng; cần tối ưu chi tiêu hoặc kéo dài kỳ hạn.`);
    const checkedOut = validateOutputGuardrails(rawNarrative);

    return {
      mode: 'goal_planning',
      conclusion: `${r.goalName} — Cần tích lũy ${fmtVnd(r.requiredMonthlySavingVnd)}/tháng`,
      narrative: checkedOut.text,
      model: 'FinWeave Goal Simulator + Excel Formula Engine',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: checkedOut.verified,
      goalRoadmap: r,
      workbookPreview: sim.workbook,
      evaluatedPreview: sim.evaluated,
      toolCalls: [toolProposal],
      suggestedFollowUps: [
        'Giả sử thu nhập tăng lên 40 triệu thì mất bao lâu?',
        'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?',
        'Tạo ngân sách tháng cho nhóm Ăn uống 4 triệu',
      ],
    };
  }

  // Deterministic Tool Proposals (Function Calling)
  if (isAddTx || isUpdateTx || isDeleteTx || isCreateBudget) {
    const proposals: ToolCallProposal[] = [];

    if (isAddTx) {
      const amountVnd = parseMoneyAmount(question) ?? 50_000;
      const kind: 'income' | 'expense' = /\b(?:luong|thu nhap|thu vao|nhan tien|tien thu|khoan thu)\b/.test(q) ? 'income' : 'expense';
      const category = guessCategoryFromText(question, kind);
      const descClean = question
        .replace(/^(?:hãy|vui lòng|giúp mình|cho mình)?\s*(?:thêm|ghi nhận|tạo|nhập)\s*(?:giao dịch|khoản chi|khoản thu)?/i, '')
        .trim() || `${category} qua AI`;
      proposals.push({
        id: `tool-${Date.now()}-add`,
        name: 'add_transaction',
        title: `Thêm giao dịch ${kind === 'income' ? 'Thu nhập' : 'Chi tiêu'}: ${fmtVnd(amountVnd)}`,
        summary: `Ghi nhận "${descClean}" (${category}) vào tài khoản ${primaryAccName} ngày ${today}.`,
        requiresConfirmation: true,
        args: {
          accountId: primaryAcc?.id ?? '',
          kind,
          amountVnd,
          category,
          description: descClean.slice(0, 200),
          date: today,
        },
        impactPreview: [
          { label: 'Loại giao dịch', value: kind === 'income' ? 'Thu nhập (+)' : 'Chi tiêu (-)', tone: kind === 'income' ? 'positive' : 'warning' },
          { label: 'Số tiền', value: fmtVnd(amountVnd), tone: 'info' },
          { label: 'Danh mục', value: category, tone: 'info' },
          { label: 'Tài khoản', value: primaryAccName, tone: 'info' },
        ],
      });
    } else if (isUpdateTx) {
      const target = findMatchingEvent(factsPayload, question);
      if (target) {
        const tp = target.payload ?? target;
        const newAmt = parseMoneyAmount(question);
        const explicitCat = ['Ăn uống', 'Đi lại', 'Mua sắm', 'Hóa đơn', 'Dịch vụ số', 'Phí', 'Thu nhập', 'Khác'].find((c) =>
          q.includes(fold(c)),
        );
        const newCat = explicitCat ?? tp.category ?? 'Khác';
        const oldAmt = Number(tp.amount?.value ?? tp.amount ?? 0);
        proposals.push({
          id: `tool-${Date.now()}-upd`,
          name: 'update_transaction',
          title: `Cập nhật giao dịch: ${tp.description || target.id}`,
          summary: `Cập nhật danh mục thành "${newCat}"${newAmt ? ` và số tiền ${fmtVnd(newAmt)}` : ''} (ghi nhận lịch sử kiểm toán).`,
          requiresConfirmation: true,
          args: {
            eventId: target.id,
            category: newCat,
            amountVnd: newAmt ?? oldAmt,
            description: tp.description || 'Cập nhật qua AI',
            reason: 'Cập nhật qua AI Function Calling',
          },
          impactPreview: [
            { label: 'Giao dịch gốc', value: `${tp.description} (${fmtVnd(oldAmt)})`, tone: 'info' },
            { label: 'Danh mục mới', value: newCat, tone: 'positive' },
            ...(newAmt ? [{ label: 'Số tiền mới', value: fmtVnd(newAmt), tone: 'warning' as const }] : []),
          ],
        });
      }
    } else if (isDeleteTx) {
      const target = findMatchingEvent(factsPayload, question);
      if (target) {
        const tp = target.payload ?? target;
        const oldAmt = Number(tp.amount?.value ?? tp.amount ?? 0);
        proposals.push({
          id: `tool-${Date.now()}-del`,
          name: 'delete_transaction',
          title: `Hủy / Đảo bút toán: ${tp.description || target.id}`,
          summary: `Áp dụng đảo bút toán ghi sổ kép bất biến cho giao dịch ${fmtVnd(oldAmt)} ngày ${tp.date}, hoàn nguyên số dư ${primaryAccName}.`,
          requiresConfirmation: true,
          args: {
            eventId: target.id,
            reason: 'Xóa / Hủy theo yêu cầu AI Function Calling',
          },
          impactPreview: [
            { label: 'Giao dịch bị hủy', value: tp.description || target.id, tone: 'risk' },
            { label: 'Hoàn nguyên số dư', value: fmtVnd(oldAmt), tone: 'warning' },
            { label: 'Cơ chế DB', value: 'Bút toán đảo ngược bất biến', tone: 'info' },
          ],
        });
      }
    } else if (isCreateBudget) {
      const amountVnd = parseMoneyAmount(question) ?? 4_000_000;
      const explicitCat =
        ['Ăn uống', 'Đi lại', 'Mua sắm', 'Hóa đơn', 'Dịch vụ số', 'Giải trí', 'Khác'].find((c) => q.includes(fold(c))) ??
        'Ăn uống';
      proposals.push({
        id: `tool-${Date.now()}-bud`,
        name: 'create_budget',
        title: `Thiết lập Ngân sách tháng ${curMonth}: ${explicitCat} ${fmtVnd(amountVnd)}`,
        summary: `Cập nhật hạn mức danh mục ${explicitCat} = ${fmtVnd(amountVnd)} trong Ngân sách tháng ${curMonth}.`,
        requiresConfirmation: true,
        args: {
          month: curMonth,
          category: explicitCat,
          amountVnd,
        },
        impactPreview: [
          { label: 'Tháng áp dụng', value: curMonth, tone: 'info' },
          { label: 'Danh mục', value: explicitCat, tone: 'info' },
          { label: 'Hạn mức mới', value: fmtVnd(amountVnd), tone: 'positive' },
        ],
      });
    }

    if (proposals.length > 0) {
      const checkedOut = validateOutputGuardrails(
        `AI đã chuẩn bị hàm hệ thống (${proposals[0].name}). Vui lòng kiểm tra thông số bên dưới và bấm Xác nhận thực thi để ghi vào cơ sở dữ liệu FinWeave.`,
      );
      return {
        mode: 'tool_proposal',
        conclusion: proposals[0].title,
        narrative: checkedOut.text,
        model: 'FinWeave Function Calling Engine',
        piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        outputVerified: checkedOut.verified,
        toolCalls: proposals,
        suggestedFollowUps: [
          'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
          'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?',
        ],
      };
    }
  }

  // 4. Text-to-SQL Cashflow Q&A (Zero Hallucination)
  const isCashflowOrSql =
    /\b(?:bao nhieu|phan tram|%|so voi thang|thang nay|thang truoc|tang|giam|nhom chi|danh muc|tong chi|tong thu|thu nhap|dong tien|liet ke|tim giao dich|giao dich|so du|tien mat|ca phe|tra sua|fujimart|sieu thi|an uong|di lai)\b/.test(
      q,
    );

  if (isCashflowOrSql) {
    let sqlResult: StructuredQueryResult;
    if (tx) {
      sqlResult = await runTextToSqlQuery(tx, workspaceId, factsPayload, question, clockIso);
    } else {
      sqlResult = executeQueryOnFacts(factsPayload, question, clockIso);
    }

    const checkedOut = validateOutputGuardrails(
      `${sqlResult.summary} Toàn bộ con số được tính trực tiếp từ câu lệnh SQL chỉ đọc trong phạm vi Workspace của bạn (Zero-Hallucination).`,
    );

    return {
      mode: 'text_to_sql',
      conclusion: sqlResult.summary,
      narrative: checkedOut.text,
      model: 'FinWeave Text-to-SQL + Scoped PostgreSQL View',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: checkedOut.verified,
      sqlResult,
      toolCalls: [],
      suggestedFollowUps: [
        'Lập kế hoạch quỹ dự phòng 6 tháng chi tiêu',
        'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
        'Thêm giao dịch chi 65k uống cà phê hôm nay',
      ],
    };
  }

  // 5. Optional Ad-hoc Gemini + Tool check / Fallback summary
  let modelName = 'FinWeave Deterministic Advisor';
  let rawText = '';
  let generatedSql: StructuredQueryResult | undefined;

  if (params.allowGemini !== false && process.env.GEMINI_API_KEY?.trim()) {
    // Check if Gemini wants an ad-hoc safe SQL or Function Call or Answer using ONLY redacted input
    if (tx) {
      const adhoc = await generateAdHocSqlWithGemini(pii.sanitized, clockIso);
      if (adhoc) {
        try {
          const { rows, executionMs } = await executeScopedLedgerSql(tx, workspaceId, adhoc, []);
          const fallbackCompiled = compileStructuredQuery(question, clockIso);
          generatedSql = formatSqlQuerySummary({ ...fallbackCompiled, intent: 'adhoc_sql', sql: adhoc, params: [] }, rows, [], executionMs);
        } catch {
          // Ignore invalid adhoc SQL cleanly
        }
      }
    }
    const gem = await tryGeminiToolOrNarrative({
      sanitizedQuestion: pii.sanitized,
      clockIso,
      contextSummary: `Workspace hiện có ${(factsPayload?.accounts ?? []).length} tài khoản, ${(factsPayload?.events ?? []).length} giao dịch.`,
    });
    if (gem?.functionCall?.name === 'create_plan_and_aim') {
      const args = gem.functionCall.args;
      const sim = computeGoalRoadmapAndWorkbook(question, factsPayload, clockIso, {
        goalName: typeof args.goalName === 'string' ? args.goalName : undefined,
        targetVnd: Number(args.targetVnd) > 0 ? Number(args.targetVnd) : undefined,
        horizonMonths: Number(args.horizonMonths) > 0 ? Number(args.horizonMonths) : undefined,
      });
      const checkedOut = validateOutputGuardrails(
        `Đã dựng lộ trình ${sim.roadmap.goalName}: cần góp ${fmtVnd(sim.roadmap.requiredMonthlySavingVnd)}/tháng.`,
      );
      return {
        mode: 'goal_planning',
        conclusion: `${sim.roadmap.goalName} — Cần góp ${fmtVnd(sim.roadmap.requiredMonthlySavingVnd)}/tháng`,
        narrative: checkedOut.text,
        model: `${gem.model} + Goal Simulator`,
        piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        outputVerified: checkedOut.verified,
        goalRoadmap: sim.roadmap,
        workbookPreview: sim.workbook,
        evaluatedPreview: sim.evaluated,
        toolCalls: [buildPlanAimToolProposal(factsPayload, clockIso, sim)],
        suggestedFollowUps: ['Xem bảng tính Plan & Aim', 'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?'],
      };
    }
    if (gem?.text) {
      modelName = gem.model;
      rawText = gem.text;
    }
  }

  if (!rawText) {
    const sqlRes = tx
      ? await runTextToSqlQuery(tx, workspaceId, factsPayload, 'tóm tắt thu nhập chi tiêu tháng này', clockIso)
      : executeQueryOnFacts(factsPayload, 'tóm tắt thu nhập chi tiêu tháng này', clockIso);
    generatedSql = sqlRes;
    rawText = `${sqlRes.summary} Bạn có thể hỏi phân tích chi tiết (VD: tiền cà phê tăng giảm %), quét hóa đơn OCR, hoặc tạo Plan & Aim (mua nhà, mua xe, trả nợ, quỹ dự phòng).`;
  }

  const checkedOut = validateOutputGuardrails(rawText);
  return {
    mode: generatedSql ? 'text_to_sql' : 'qa_general',
    conclusion: generatedSql ? generatedSql.summary : checkedOut.text.split('\n')[0] || 'Phân tích FinWeave AI',
    narrative: checkedOut.text,
    model: modelName,
    piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
    outputVerified: checkedOut.verified,
    ...(generatedSql ? { sqlResult: generatedSql } : {}),
    toolCalls: [],
    suggestedFollowUps: [
      'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?',
      'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
      'Thêm giao dịch chi 55k trà sữa hôm nay',
    ],
  };
}

function mkEnv(
  workspaceId: string,
  op: string,
  input: any,
  expectedWorkspaceVersion: number,
  expectedObjectVersions: Record<string, number> = {},
): Envelope {
  return {
    contractVersion: '2.0.0',
    requestId: 'ai-req-' + token(),
    operationId: op,
    workspaceId,
    input,
    mutation: {
      idempotencyKey: 'ai-key-' + token(),
      expectedWorkspaceVersion,
      expectedObjectVersions,
      previewToken: null,
    },
  };
}

function allVersions(f: any): Record<string, number> {
  return Object.fromEntries(
    [
      ...(f?.accounts ?? []),
      ...(f?.events ?? []),
      ...(f?.budgets ?? []),
      ...(f?.goals ?? []),
      ...(f?.plans ?? []),
    ]
      .filter((x: any) => x?.id !== undefined && typeof x?.version === 'number')
      .map((x: any) => [x.id, x.version]),
  );
}

/**
 * Executes a confirmed Function Calling action atomically inside PostgreSQL `unitOfWork`.
 * Supports add_transaction, update_transaction, delete_transaction, create_budget, create_plan_and_aim.
 */
export async function executeConfirmedToolCall(params: {
  tx: Tx;
  config: Config;
  actor: Actor;
  workspace: any;
  runtimeStateDir: string;
  toolName: AiToolName;
  args: Record<string, unknown>;
}) {
  const { tx, config, actor, workspace: w, runtimeStateDir, toolName, args } = params;
  const f = (await facts(tx, w)).payload;
  const versions = allVersions(f);

  if (toolName === 'add_transaction') {
    const acc = resolvePrimaryAccount(f, typeof args.accountId === 'string' ? args.accountId : undefined);
    if (!acc) fail('NOT_FOUND', 404);
    const kind = args.kind === 'income' ? 'income' : 'expense';
    const amountVal = Math.max(1, Math.round(Number(args.amountVnd ?? 0)));
    const rawDate =
      typeof args.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.date)
        ? args.date
        : new Date(aNow(actor)).toISOString().slice(0, 10);
    const dateStr = rawDate < w.tracking_start ? w.tracking_start : rawDate;
    const input = {
      kind,
      accountId: acc.id,
      amount: { value: String(amountVal), currency: 'VND' },
      date: dateStr,
      description: String(args.description || 'Giao dịch từ AI Agent').slice(0, 300),
      category: String(args.category || (kind === 'income' ? 'Thu nhập' : 'Khác')),
      posting: 'posted',
      reference: typeof args.reference === 'string' && args.reference ? args.reference.slice(0, 80) : null,
    };
    const delivery = await applyFinance(tx, actor, w, mkEnv(w.id, 'createEvent', input, w.version, versions));
    return { toolName, executed: true, data: delivery.data, workspaceVersion: delivery.version };
  }

  if (toolName === 'update_transaction') {
    const eventId = String(args.eventId ?? '');
    const ev = (f.events ?? []).find((e: any) => e.id === eventId);
    if (!ev) fail('NOT_FOUND', 404);
    const p = ev.payload ?? ev;
    const reason = String(args.reason || 'Cập nhật qua AI Agent');
    const objVersions = { ...versions, [ev.id]: ev.version };

    if (p.posting === 'draft' || p.posting === 'pending') {
      const amountVal = Math.max(1, Math.round(Number(args.amountVnd ?? p.amount?.value ?? 1)));
      const delivery = await applyFinance(
        tx,
        actor,
        w,
        mkEnv(
          w.id,
          'updateDraft',
          {
            id: ev.id,
            amount: { value: String(amountVal), currency: 'VND' },
            description: String(args.description ?? p.description ?? 'Bản nháp đã cập nhật'),
            reason,
          },
          w.version,
          objVersions,
        ),
      );
      return { toolName, executed: true, data: delivery.data, workspaceVersion: delivery.version };
    }

    const oldAmt = Number(p.amount?.value ?? 0);
    const nextAmt = args.amountVnd !== undefined ? Math.max(1, Math.round(Number(args.amountVnd))) : oldAmt;
    const nextDesc = String(args.description ?? p.description ?? '');
    const nextCat = args.category ? String(args.category) : String(p.category ?? 'Khác');

    if (nextAmt === oldAmt && nextDesc === String(p.description ?? '')) {
      const delivery = await applyFinance(
        tx,
        actor,
        w,
        mkEnv(w.id, 'updateCategory', { id: ev.id, category: nextCat, reason }, w.version, objVersions),
      );
      return { toolName, executed: true, data: delivery.data, workspaceVersion: delivery.version };
    }

    const delivery = await applyFinance(
      tx,
      actor,
      w,
      mkEnv(
        w.id,
        'correctPostedEvent',
        {
          id: ev.id,
          amount: { value: String(nextAmt), currency: 'VND' },
          description: nextDesc || p.description || 'Điều chỉnh giao dịch',
          reason,
        },
        w.version,
        objVersions,
      ),
    );
    return { toolName, executed: true, data: delivery.data, workspaceVersion: delivery.version };
  }

  if (toolName === 'delete_transaction') {
    const eventId = String(args.eventId ?? '');
    const ev = (f.events ?? []).find((e: any) => e.id === eventId);
    if (!ev) fail('NOT_FOUND', 404);
    const p = ev.payload ?? ev;
    if (p.posting === 'reversed' || p.reversalOf) fail('ACTION_NOT_ALLOWED', 409);
    const reason = String(args.reason || 'Hủy giao dịch qua AI Agent');

    if (p.posting === 'posted') {
      if (p.kind === 'expense') {
        const linkedRefund = (f.events ?? []).some(
          (x: any) =>
            x.payload?.kind === 'refund' &&
            x.payload?.posting === 'posted' &&
            x.payload?.originId === ev.family,
        );
        if (linkedRefund) fail('ACTION_NOT_ALLOWED', 409);
      }
      const related = (
        await tx.query(
          'SELECT * FROM fw_finance.entry_groups WHERE workspace_id=$1 AND event_id=$2 AND reversal_of IS NULL AND sealed ORDER BY id',
          [w.id, ev.id],
        )
      ).rows;
      if (!related.length) fail('VALIDATION', 400);

      await eventRevision(tx, w.id, ev.id, ev.version + 1, { ...p, posting: 'reversed' }, ev.family);
      const revId = token();
      await eventRevision(
        tx,
        w.id,
        revId,
        0,
        {
          ...p,
          kind: 'adjustment',
          reversalOf: ev.id,
          posting: 'posted',
          description: `[ĐÃ HỦY] ${p.description || ev.id}`,
        },
        ev.family,
      );
      for (const g of related) {
        const pl = (
          await tx.query(
            'SELECT ledger_id, signed_amount::text FROM fw_finance.posting_lines WHERE workspace_id=$1 AND group_id=$2 ORDER BY line_no',
            [w.id, g.id],
          )
        ).rows;
        await group(
          tx,
          w.id,
          revId,
          0,
          pl.map((row: any) => ({
            ledger: row.ledger_id,
            amount: (-BigInt(String(row.signed_amount))).toString(),
          })),
          g.id,
        );
      }
      await history(tx, actor, w.id, ev.id, ev.version + 1, 'aiDeleteTransaction', reason);
      await history(tx, actor, w.id, revId, 0, 'reversal', reason);
      await tx.query('UPDATE fw_finance.workspaces SET version=version+1 WHERE id=$1', [w.id]);
      return {
        toolName,
        executed: true,
        data: { operationId: 'deleteTransaction', workspaceVersion: w.version + 1, affectedIds: [ev.id, revId] },
        workspaceVersion: w.version + 1,
      };
    }

    // Draft / pending has no sealed posting group; update description safely without violating posted_event_commit
    const delivery = await applyFinance(
      tx,
      actor,
      w,
      mkEnv(
        w.id,
        'updateDraft',
        {
          id: ev.id,
          amount: p.amount ?? { value: '1', currency: 'VND' },
          description: `[ĐÃ HỦY] ${p.description || ev.id}`,
          reason,
        },
        w.version,
        { ...versions, [ev.id]: ev.version },
      ),
    );
    return { toolName, executed: true, data: delivery.data, workspaceVersion: delivery.version };
  }

  if (toolName === 'create_budget') {
    const month =
      typeof args.month === 'string' && /^\d{4}-\d{2}$/.test(args.month)
        ? args.month
        : new Date(aNow(actor)).toISOString().slice(0, 7);
    const category = String(args.category || 'Ăn uống');
    const amountVnd = Math.max(10_000, Math.round(Number(args.amountVnd ?? 3_000_000)));
    const existing = (f.budgets ?? []).find((b: any) => b.payload?.month === month);
    const prevCats: { category: string; amount: string }[] = (existing?.payload?.categories ?? []).map((c: any) => ({
      category: String(c.category),
      amount: String(c.amount),
    }));
    const idx = prevCats.findIndex((c) => fold(c.category) === fold(category));
    if (idx >= 0) prevCats[idx] = { category: prevCats[idx].category, amount: String(amountVnd) };
    else prevCats.push({ category, amount: String(amountVnd) });

    const activeAccountIds = (f.accounts ?? [])
      .filter((a: any) => !a.payload?.archived)
      .map((a: any) => a.id);
    const incomeStr = existing?.payload?.income ?? '25000000';
    const reserveStr = existing?.payload?.reserve ?? '5000000';
    const objVersions = existing ? { ...versions, [existing.id]: existing.version } : versions;

    const delivery = await applyBusiness(
      tx,
      actor,
      w,
      mkEnv(
        w.id,
        'saveMonthlyBudget',
        {
          month,
          accountIds: activeAccountIds,
          income: String(incomeStr),
          reserve: String(reserveStr),
          categories: prevCats,
        },
        w.version,
        objVersions,
      ),
    );
    return { toolName, executed: true, data: delivery.data, workspaceVersion: delivery.version };
  }

  if (toolName === 'create_plan_and_aim') {
    const acc = resolvePrimaryAccount(f);
    if (!acc) fail('NOT_FOUND', 404);
    const rawGoal = (args.goalInput ?? {}) as Record<string, any>;
    const rawPlan = (args.planItemInput ?? {}) as Record<string, any>;
    const clockIso = new Date(aNow(actor)).toISOString();
    const today = clockIso.slice(0, 10);
    const tomorrowDate = new Date(Date.parse(today + 'T00:00:00Z') + 86_400_000);
    const tomorrow = tomorrowDate.toISOString().slice(0, 10);
    const minStart = tomorrow < w.tracking_start ? w.tracking_start : tomorrow;
    const rawSchedStart =
      typeof rawGoal.contributionSchedule?.start === 'string'
        ? rawGoal.contributionSchedule.start.slice(0, 10)
        : minStart;
    const schedStart = rawSchedStart > today && rawSchedStart >= minStart ? rawSchedStart : minStart;
    const rawPlanStart =
      typeof rawPlan.start === 'string' ? rawPlan.start.slice(0, 10) : minStart;
    const planStart = rawPlanStart > today && rawPlanStart >= minStart ? rawPlanStart : minStart;
    const minDueFloor = new Date(Date.parse(planStart + 'T00:00:00Z') + 35 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const rawDue = typeof rawGoal.due === 'string' ? rawGoal.due.slice(0, 10) : '2030-12-31';
    const clampedDue = rawDue > planStart && rawDue > schedStart ? rawDue : minDueFloor;

    const goalPayload = {
      name: String(rawGoal.name || 'Mục tiêu tài chính AI').trim().slice(0, 80) || 'Mục tiêu tài chính AI',
      target: rawGoal.target ?? { value: '500000000', currency: 'VND' },
      due: clampedDue,
      priority: 1,
      contributionSchedule: rawGoal.contributionSchedule
        ? {
            ...rawGoal.contributionSchedule,
            start: schedStart,
            accountId: rawGoal.contributionSchedule.accountId || acc.id,
          }
        : {
            amount: rawPlan.amount ?? { value: '5000000', currency: 'VND' },
            accountId: acc.id,
            start: schedStart,
            dayOfMonth: Math.min(28, Math.max(1, tomorrowDate.getUTCDate())),
            skipMonths: [],
          },
    };
    const goalDelivery = await applyBusiness(tx, actor, w, mkEnv(w.id, 'createGoal', goalPayload, w.version, versions));
    const goalId = goalDelivery.data?.affectedIds?.[0] ?? null;
    const wAfterGoal = { ...w, version: goalDelivery.version ?? w.version + 1 };
    const fAfterGoal = (await facts(tx, wAfterGoal)).payload;
    const versionsAfterGoal = allVersions(fAfterGoal);

    const rawEnd = typeof rawPlan.end === 'string' ? rawPlan.end.slice(0, 10) : clampedDue;
    const planEnd = rawEnd > planStart ? rawEnd : clampedDue;
    const planKind = rawPlan.kind === 'income' || rawPlan.kind === 'investment' ? rawPlan.kind : 'expense';
    const planPayload = {
      name: String(rawPlan.name || `Góp ${goalPayload.name}`).trim().slice(0, 80) || `Góp ${goalPayload.name}`.slice(0, 80),
      kind: planKind,
      amount: rawPlan.amount ?? goalPayload.contributionSchedule.amount,
      accountId: rawPlan.accountId || acc.id,
      start: planStart,
      end: planEnd,
      recurrence: rawPlan.recurrence === 'once' ? 'once' : 'monthly',
      dayOfMonth: Math.min(28, Math.max(1, Number(rawPlan.dayOfMonth) || 15)),
      category: String(rawPlan.category || 'Tiết kiệm mục tiêu').trim().slice(0, 80) || 'Tiết kiệm mục tiêu',
      holdingId: null,
    };
    const planDelivery = await applyBusiness(
      tx,
      actor,
      wAfterGoal,
      mkEnv(w.id, 'createPlanItem', planPayload, wAfterGoal.version, versionsAfterGoal),
    );

    const workbookToSave =
      (args.workbook as PlanAimWorkbook | undefined) ??
      buildWorkbookFromLedger(fAfterGoal, clockIso, null);
    const savedWorkbook = await savePlanAimWorkbookRecord(
      tx,
      config,
      runtimeStateDir,
      actor.identity.id,
      w.id,
      workbookToSave,
    );

    return {
      toolName,
      executed: true,
      goalId,
      planItemId: planDelivery.data?.affectedIds?.[0] ?? null,
      workbook: savedWorkbook,
      evaluated: evaluateWorkbookFormulas(savedWorkbook),
      workspaceVersion: planDelivery.version,
    };
  }

  fail('ACTION_NOT_ALLOWED', 400);
}

function aNow(actor: Actor): number {
  return Number.isFinite(actor.now) ? actor.now : Date.now();
}
