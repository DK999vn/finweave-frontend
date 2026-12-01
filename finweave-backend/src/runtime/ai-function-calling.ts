import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Actor } from './identity.ts';
import type { Config } from './config.ts';
import type { Envelope } from './contracts.ts';
import { safeSubquery, type Tx } from './uow.ts';
import { unwrapMoneyVnd } from './ai-briefing.ts';
import { applyFinance } from './finance.ts';
import { applyBusiness, facts } from './business.ts';
import { eventRevision, group, history } from './finance-store.ts';
import { digest, open, seal, token } from './crypto.ts';
import { fail } from './errors.ts'; import { assertWorkbookNewer } from './plan-aim-version.ts';
import { goldQuote, stockQuotes, type MarketQuote } from './market-data.ts';
import {
  checkInputGuardrails,
  sanitizePiiForLlm,
  validateOutputGuardrails,
  type GuardrailDecision,
} from './ai-guardrails.ts';
import { verifyAnswerNumbers } from './ai-numeric-guard.ts'; import { FINWEAVE_CHAT_PERSONA } from './ai-persona.ts';
import {
  executeQueryOnFacts,
  generateAdHocSqlWithGemini,
  executeScopedLedgerSql,
  formatSqlQuerySummary,
  compileStructuredQuery,
  runAdHocSqlWithSelfHealing,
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
import {
  buildCuratedShoppingCatalog,
  extractBudgetCapVnd,
  groundedProductsToOptions,
  type GroundedProductSeed,
  type ShoppingProductOption,
  isShoppingDecisionQuery, MAX_SHOPPING_PRODUCTS,
  parseAgentWalletCapsFromText,
  simulatePurchaseDecision,
  tierDisplayLabel,
  type PaymentPerkRule,
  type ShoppingDecisionPayload,
} from './shopping-decision.ts';
import {
  computeEffectiveInstallmentApr,
  computeVnPersonalIncomeTax,
  extractInstallmentAprParams,
  extractPersonalIncomeTaxParams,
  hybridRetrieveMemory,
  indexWorkspaceMemory,
  isKnowledgeRagQuery,
  isSemanticMemoryQuery,
  searchKnowledgeBase,
  type RagEvidencePayload,
} from './ai-rag.ts';
import {
  computeFinancialForecastRadar,
  isForecastRadarQuery,
  type FinancialForecastRadar,
} from './ai-forecasting.ts';
import {
  getAgentWallet,
  isBillPaymentIntentQuery,
  type PaymentIntentCardPayload,
  agentPaymentIntent,
  vnMonth,
} from './agent-wallet.ts';
import { hasConsentPurpose, isReadOnlyAiPermission } from './data-governance.ts';
import { classifyNeedTier, normalizeMerchantName } from './data-hygiene.ts';
import { getModelChain } from './model-manifest.ts';

const GEMINI_URL = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
// Model trả 4xx/5xx (chưa mở cho khóa, hết hạn mức) hoặc treo quá giờ thì tạm bỏ qua 10 phút để câu sau không phải chờ lại.
const geminiModelCooldown = new Map<string, number>();
const GEMINI_MODEL_COOLDOWN_MS = 10 * 60_000;
// Model trả lời được gần nhất: gọi trước để không phải chờ model chính đang quá tải ở mỗi lượt.
let lastGoodGeminiModel: string | null = null;

/** Gọi Gemini theo chuỗi model 'chat' (chính rồi dự phòng); trả về phản hồi OK đầu tiên hoặc null. */
async function postGeminiChat(opts: {
  key: string;
  fetcher?: typeof fetch;
  body: (isFallback: boolean) => unknown;
  attemptTimeoutMs: number;
  deadline: number;
}): Promise<{ res: Response; model: string } | null> {
  const chain = getModelChain('chat');
  const now = Date.now();
  const usable = chain.filter((m) => (geminiModelCooldown.get(m) ?? 0) <= now);
  const order = usable.length ? usable : [...chain];
  if (lastGoodGeminiModel && order.includes(lastGoodGeminiModel)) {
    order.splice(order.indexOf(lastGoodGeminiModel), 1);
    order.unshift(lastGoodGeminiModel);
  }
  for (const model of order) {
    const remainingMs = opts.deadline - Date.now();
    if (remainingMs < 1500) break;
    try {
      const res = await (opts.fetcher ?? fetch)(GEMINI_URL(model), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.key },
        body: JSON.stringify(opts.body(model !== chain[0])),
        signal: AbortSignal.timeout(Math.min(opts.attemptTimeoutMs, remainingMs)),
      });
      if (res.ok) {
        geminiModelCooldown.delete(model);
        lastGoodGeminiModel = model;
        return { res, model };
      }
      geminiModelCooldown.set(model, Date.now() + GEMINI_MODEL_COOLDOWN_MS);
    } catch {
      // Hết giờ hoặc lỗi mạng: model treo cũng tạm bỏ qua, thử model kế tiếp trong thời gian còn lại.
      geminiModelCooldown.set(model, Date.now() + GEMINI_MODEL_COOLDOWN_MS);
    }
  }
  return null;
}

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
  sourceType?: 'knowledge_base' | 'web' | 'memory';
  docId?: string;
  effectiveDate?: string;
  snippet?: string;
}

export interface GroundingSearchSuggestions {
  renderedContent?: string;
  queries: string[];
  retrievedAt: string;
}

export function extractGroundingSearchSuggestions(
  candidate: any,
  retrievedAt: string,
  fallbackQuery?: string,
): GroundingSearchSuggestions | undefined {
  const gm = candidate?.groundingMetadata;
  if (!gm || typeof gm !== 'object') return undefined;

  const renderedRaw = typeof gm?.searchEntryPoint?.renderedContent === 'string' ? gm.searchEntryPoint.renderedContent.trim() : '';
  const rawQueries: unknown[] = Array.isArray(gm?.webSearchQueries) ? gm.webSearchQueries : [];
  const seen = new Set<string>();
  const queries: string[] = [];
  for (const q of rawQueries) {
    const clean = typeof q === 'string' ? q.trim().slice(0, 160) : '';
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      queries.push(clean);
      if (queries.length >= 8) break;
    }
  }

  const hasWebChunks = Array.isArray(gm?.groundingChunks)
    && gm.groundingChunks.some((c: any) => /^https?:\/\//i.test(String(c?.web?.uri ?? '')));

  if (!renderedRaw && !queries.length) {
    if (!hasWebChunks) return undefined;
    const fb = typeof fallbackQuery === 'string' ? fallbackQuery.trim().slice(0, 160) : '';
    if (fb) queries.push(fb);
    else return undefined;
  }

  return {
    ...(renderedRaw ? { renderedContent: renderedRaw } : {}),
    queries,
    retrievedAt,
  };
}

function mergeSearchSuggestions(
  current?: GroundingSearchSuggestions,
  incoming?: GroundingSearchSuggestions,
): GroundingSearchSuggestions | undefined {
  if (!incoming) return current;
  if (!current) return incoming;
  const queries = [...new Set([...current.queries, ...incoming.queries])].slice(0, 8);
  return {
    ...(incoming.renderedContent ?? current.renderedContent
      ? { renderedContent: incoming.renderedContent ?? current.renderedContent }
      : {}),
    queries,
    retrievedAt: incoming.retrievedAt || current.retrievedAt,
  };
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

export interface NeedInputResult {
  code: 'NEED_INPUT';
  missingFields: string[];
  prompt: string;
}

export function isNeedInput(value: unknown): value is NeedInputResult {
  return Boolean(
    value &&
      typeof value === 'object' &&
      (value as NeedInputResult).code === 'NEED_INPUT' &&
      Array.isArray((value as NeedInputResult).missingFields),
  );
}

function buildNeedInput(missingFields: string[], prompt: string): NeedInputResult {
  return { code: 'NEED_INPUT', missingFields, prompt };
}

function parsePositiveNumber(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function parsePositiveAmount(raw: unknown): number | null {
  const n = parsePositiveNumber(raw);
  return n === null ? null : Math.round(n);
}

function parseIsoDateOrNull(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

function parseIsoMonthOrNull(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return /^\d{4}-\d{2}$/.test(trimmed) ? trimmed : null;
}

export interface AiAgentResponse {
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
  piiRedaction: {
    redactedCount: number;
    redactedTypes: string[];
  };
  guardrail?: GuardrailDecision;
  outputVerified: boolean;
  needInput?: NeedInputResult;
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
        category: { type: 'STRING', description: 'Danh mục chi/thu (VD: Ăn uống, Đi lại, Mua sắm, Hóa đơn, Thu nhập); bỏ trống nếu người dùng chưa nêu, không tự bịa' },
        description: { type: 'STRING', description: 'Mô tả ngắn gọn khoản giao dịch' },
        date: { type: 'STRING', description: 'Ngày YYYY-MM-DD; bỏ trống nếu người dùng chưa nêu, không tự bịa' },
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
        category: { type: 'STRING', description: 'Tên danh mục cần đặt ngân sách; bỏ trống nếu người dùng chưa nêu, không tự bịa' },
        amountVnd: { type: 'NUMBER', description: 'Hạn mức VND cho danh mục hoặc tổng tháng' },
      },
      required: ['month', 'amountVnd'],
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

export const REACT_TOOL_DECLARATIONS = [
  {
    name: 'query_personal_ledger_sql',
    description:
      'Truy vấn SQL chỉ đọc trên sổ cái tài chính cá nhân (chi tiêu, thu nhập, so sánh MoM, lọc #Tag, giao dịch theo tài khoản).',
    parameters: {
      type: 'OBJECT',
      properties: {
        question: { type: 'STRING', description: 'Câu hỏi hoặc mô tả chỉ tiêu cần truy vấn trên sổ cái' },
      },
      required: ['question'],
    },
  },
  {
    name: 'get_portfolio_and_live_market',
    description:
      'Đọc số dư thực tế từng ví/ngân hàng, danh mục vàng/cổ phiếu, ngân sách tháng, mục tiêu tài chính VÀ lấy bảng giá vàng PNJ/BTMC + cổ phiếu VNDIRECT trực tuyến.',
    parameters: {
      type: 'OBJECT',
      properties: {
        includeGold: { type: 'BOOLEAN', description: 'Có lấy giá vàng PNJ mới nhất hay không' },
        stockSymbols: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: 'Danh sách mã cổ phiếu Việt Nam cần tra cứu giá (VD: FPT, VCB, HPG)',
        },
      },
    },
  },
  {
    name: 'search_financial_web',
    description:
      'Tìm kiếm tin tức tài chính, cổ phiếu quốc tế (NVDA, AAPL, AMD...), vàng thế giới, lãi suất ngân hàng qua Google Search Grounding kèm link nguồn.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'Truy vấn tìm kiếm thị trường tài chính' },
      },
      required: ['query'],
    },
  },
  {
    name: 'simulate_plan_aim',
    description:
      'Tính toán lộ trình tiết kiệm mục tiêu (mua nhà, mua xe, trả nợ, quỹ dự phòng) kèm PMT và bảng tính Plan & Aim 3 sheet.',
    parameters: {
      type: 'OBJECT',
      properties: {
        goalName: { type: 'STRING' },
        targetVnd: { type: 'NUMBER' },
        horizonMonths: { type: 'NUMBER' },
        monthlyIncomeVnd: { type: 'NUMBER' },
        monthlyExpenseVnd: { type: 'NUMBER' },
      },
    },
  },
  {
    name: 'propose_ledger_action',
    description:
      'Tạo thẻ đề xuất hành động thay đổi dữ liệu (KHÔNG tự ghi DB, luôn chờ người dùng bấm Xác nhận): add_transaction, update_transaction, delete_transaction, create_budget, create_plan_and_aim.',
    parameters: {
      type: 'OBJECT',
      properties: {
        action: { type: 'STRING', description: "'add_transaction' | 'update_transaction' | 'delete_transaction' | 'create_budget' | 'create_plan_and_aim'" },
        kind: { type: 'STRING', description: "'income' hoặc 'expense'" },
        amountVnd: { type: 'NUMBER' },
        category: { type: 'STRING' },
        description: { type: 'STRING' },
        date: { type: 'STRING' },
        targetQuery: { type: 'STRING' },
        reason: { type: 'STRING' },
        month: { type: 'STRING' },
        goalName: { type: 'STRING' },
        targetVnd: { type: 'NUMBER' },
        horizonMonths: { type: 'NUMBER' },
      },
      required: ['action'],
    },
  },
  {
    name: 'parse_attached_screenshot',
    description: 'Đọc các dòng giao dịch đã trích xuất từ ảnh hóa đơn / chuyển khoản đính kèm trong hội thoại (chờ xác nhận).',
    parameters: {
      type: 'OBJECT',
      properties: {
        note: { type: 'STRING', description: 'Ghi chú ngữ cảnh hóa đơn' },
      },
    },
  },
  {
    name: 'search_shopping_products',
    description:
      'Tìm kiếm và so sánh 3 sản phẩm/vé máy bay/mẫu xe uy tín theo nhu cầu và ngưỡng ngân sách, kèm lịch sử giá Sale-Ảo và ưu đãi hoàn tiền thẻ/ví.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'Sản phẩm/dịch vụ cần mua sắm' },
        budgetCapVnd: { type: 'NUMBER', description: 'Ngân sách tối đa VND (tùy chọn)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'evaluate_purchase_affordability',
    description:
      'Đối chiếu giá sản phẩm với Safe-to-Spend, ngân sách tháng, mục tiêu Plan & Aim để tính Affordability Score (0-100) và Ma trận 3 phương án (Trả thẳng / Trả góp 0% / Tiết kiệm đợi).',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        priceVnd: { type: 'NUMBER' },
        category: { type: 'STRING' },
        installmentMonths: { type: 'NUMBER' },
      },
      required: ['title', 'priceVnd'],
    },
  },
  {
    name: 'manage_wishlist',
    description:
      'Lưu hoặc cập nhật sản phẩm vào Wishlist theo dõi biến động giá và cảnh báo khi chạm giá mục tiêu.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        currentPriceVnd: { type: 'NUMBER' },
        targetPriceVnd: { type: 'NUMBER' },
        category: { type: 'STRING' },
        merchantName: { type: 'STRING' },
        sourceUrl: { type: 'STRING' },
      },
      required: ['title', 'currentPriceVnd'],
    },
  },
  {
    name: 'semantic_search_memory',
    description:
      'Tìm kiếm ngữ nghĩa 3-Way Hybrid RAG (pgvector + lexical + RRF) trên ký ức giao dịch, món hàng OCR và Wishlist đã ẩn danh, sau đó cộng tổng chính xác bằng SQL.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'Câu hỏi ngữ nghĩa cần truy xuất ký ức chi tiêu' },
        topK: { type: 'NUMBER', description: 'Số lượng kết quả tối đa' },
      },
      required: ['query'],
    },
  },
  {
    name: 'search_knowledge_base',
    description:
      'Tra cứu kho tri thức chuẩn Việt Nam (Thuế TNCN, bẫy trả góp APR, quy tắc 50/30/20, chống Sale Ảo, Nghị định 13/2023) kèm trích dẫn nguồn nội bộ.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'Chủ đề hoặc câu hỏi tài chính/pháp lý cần tra cứu' },
      },
      required: ['query'],
    },
  },
  {
    name: 'forecast_financial_radar',
    description:
      'Chạy Radar 7 mô hình dự báo tài chính chủ động: Dòng tiền P10/P50/P90, Ngày cháy túi (Runway), Hóa đơn định kỳ & Price-Creep, Chu kỳ mua lại tiêu dùng, Mùa vụ, Wishlist Sale-Ảo và Mục tiêu.',
    parameters: {
      type: 'OBJECT',
      properties: {
        horizonMonths: { type: 'NUMBER', description: 'Số tháng dự báo (khuyến nghị 3-12)' },
      },
      required: ['horizonMonths'],
    },
  },
  {
    name: 'prepare_bill_or_checkout',
    description:
      'Kiểm tra 5 lớp chính sách Ví Ủy Quyền AI (Kill-Switch, Whitelist/Anti-P2P, Monthly Cap, Price-Drop Guard, Passkey Step-Up), cấp One-Time Token 10 phút và sinh mã VietQR EMVCo động.',
    parameters: {
      type: 'OBJECT',
      properties: {
        merchantCanonical: { type: 'STRING', description: 'Tên đơn vị nhận thanh toán chuẩn hóa (VD: EVN Điện lực, VNPT Internet)' },
        amountVnd: { type: 'NUMBER', description: 'Số tiền thanh toán VND' },
        category: { type: 'STRING', description: 'Danh mục thanh toán; bỏ trống nếu người dùng chưa nêu, không tự bịa' },
      },
      required: ['merchantCanonical', 'amountVnd'],
    },
  },
  {
    name: 'manage_debts_shared_funds',
    description:
      'Ghi nhận hoặc tra cứu Sổ nợ cá nhân (Cho vay / Đi vay) và Quỹ nhóm (debts_and_shared_funds) trong workspace.',
    parameters: {
      type: 'OBJECT',
      properties: {
        action: { type: 'STRING', description: "'list' | 'create' | 'settle'" },
        kind: { type: 'STRING', description: "'lent' | 'borrowed' | 'shared_fund'" },
        counterparty: { type: 'STRING', description: 'Tên người vay/cho vay hoặc tên quỹ nhóm' },
        amountVnd: { type: 'NUMBER' },
        dueDate: { type: 'STRING', description: 'YYYY-MM-DD' },
        note: { type: 'STRING' },
      },
    },
  },
  {
    name: 'manage_automation_rules',
    description:
      'Tạo hoặc liệt kê các quy tắc tự động hóa tài chính (If-This-Then-That: thanh toán hóa đơn định kỳ, trích tự động vào mục tiêu, cảnh báo giảm giá Wishlist).',
    parameters: {
      type: 'OBJECT',
      properties: {
        action: { type: 'STRING', description: "'list' | 'create'" },
        ruleType: { type: 'STRING', description: "'recurring_bill' | 'price_drop' | 'auto_save'" },
        name: { type: 'STRING' },
        triggerKeyword: { type: 'STRING' },
        percentOrAmount: { type: 'NUMBER' },
      },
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

function detectCategoryFromText(text: string, kind: 'income' | 'expense'): string | null {
  if (kind === 'income') return 'Thu nhập';
  const q = fold(text);
  if (/ca phe|cafe|coffee|tra sua|an sang|an trua|an toi|com|pho|bun|nha hang|an uong/.test(q)) return 'Ăn uống';
  if (/grab|taxi|xang|xe|ve may bay|di lai/.test(q)) return 'Đi lại';
  if (/fujimart|sieu thi|winmart|coopmart|shopee|lazada|mua sam/.test(q)) return 'Mua sắm';
  if (/apple|google|icloud|netflix|spotify|dich vu so/.test(q)) return 'Dịch vụ số';
  if (/dien|nuoc|internet|wifi|tien nha|thue nha|hoa don/.test(q)) return 'Hóa đơn';
  return null;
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
  const systemInstruction =
    'Bạn là Trợ lý Tài chính Cá nhân FinWeave bằng tiếng Việt. Hãy phân tích khách quan 2 chiều (lợi thế, rủi ro, bối cảnh vĩ mô và đối chiếu quỹ dự phòng cá nhân) dựa trên dữ liệu đã ẩn danh được cung cấp, kèm ghi chú thông tin chỉ mang tính tham khảo. ' +
    'TUYỆT ĐỐI KHÔNG phím hàng mua/bán cổ phiếu cụ thể theo kiểu chắc thắng, không khuyến nghị margin, forex, phái sinh hay cam kết lợi nhuận. ' +
    'Khi người dùng yêu cầu thêm/sửa/xóa giao dịch, lập ngân sách hoặc tạo Plan & Aim, hãy gọi đúng tool declaration tương ứng.';

  try {
    const hit = await postGeminiChat({
      key,
      attemptTimeoutMs: 6000,
      deadline: Date.now() + 9000,
      body: () => ({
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
    });
    if (!hit) return null;
    const { res, model } = hit;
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

function summarizeHoldingsContext(factsPayload: any): string {
  const holdings = (factsPayload?.holdings ?? []).filter((h: any) => !(h.payload?.archived ?? h.archived));
  if (!holdings.length) return 'Danh mục đầu tư hiện chưa ghi nhận tài sản vàng hay cổ phiếu nào trong sổ.';
  let goldCount = 0;
  let stockCount = 0;
  for (const h of holdings) {
    const p = h.payload ?? h;
    const kind = fold(String(p.kind ?? ''));
    const name = fold(String(p.name ?? ''));
    if (kind === 'gold' || /\b(?:vang|pnj|btmc|sjc|9999)\b/.test(name)) goldCount += 1;
    else if (kind === 'stock' || p.symbol) stockCount += 1;
  }
  return `Danh mục hiện có ${holdings.length} tài sản đã ghi nhận (${goldCount} khoản vàng, ${stockCount} mã cổ phiếu; dữ liệu đã ẩn danh).`;
}

export function needsWebSearch(question: string): boolean {
  if (
    isKnowledgeRagQuery(question) ||
    isSemanticMemoryQuery(question) ||
    isForecastRadarQuery(question) ||
    isBillPaymentIntentQuery(question)
  ) {
    return false;
  }
  const q = fold(question);
  const hasMacroOrRateTopic =
    /\b(?:lai suat|tin tuc|moi nhat|hien nay|thi truong|vi mo|lam phat|cpi|gdp|fed|thue thu nhap|ty gia|ngan hang nao|vay mua|gui tiet kiem|gia vang hom nay|vnindex|nasdaq|sp500)\b/.test(
      q,
    );
  const hasMarketOrTickerTopic =
    /\b(?:co\s*phieu|chung\s*khoan|nvidia|nvda|apple|aapl|amd|tesla|tsla|msft|microsoft|google|googl|bitcoin|btc|eth|ethereum|dau\s*tu\s*vang|gia\s*vang|vang\s*sjc|vang\s*pnj|vang\s*btmc|vang\s*9999|vang\s*nhan)\b/.test(
      q,
    ) ||
    (/\b(?:vang|dau\s*tu)\b/.test(q) &&
      /\b(?:tot\s*hay\s*xau|co\s*nen|nen\s*khong|trien\s*vong|xu\s*huong|hom\s*nay|the\s*nao|so\s*sanh|phan\s*tich|dien\s*bien|rui\s*ro|tru\s*an|sinh\s*loi)\b/.test(
        q,
      ));
  const isPureToolWrite = /\b(?:them|ghi nhan|xoa|huy)\s+(?:giao dich|ngan sach)\b/.test(q);
  const isGoalPlan =
    /\b(?:lap\s*ke\s*hoach|tao\s*plan|tao\s*aim|muc\s*tieu|mua\s*nha|mua\s*xe|tra\s*no|quy\s*du\s*phong)\b/.test(q) &&
    !/\blai\s*suat\b/.test(q);
  const isPersonalPortfolioOnly =
    /\b(?:tong\s*tai\s*san|gia\s*von|danh\s*muc\s*cua\s*toi|lai\s*lo\s*(?:trong\s*so|cua\s*toi)|tai\s*san\s*(?:cua\s*toi|trong\s*so))\b/.test(
      q,
    ) && !hasMarketOrTickerTopic;
  return (hasMacroOrRateTopic || hasMarketOrTickerTopic) && !isPureToolWrite && !isGoalPlan && !isPersonalPortfolioOnly;
}

/**
 * Real product search via Gemini + Google Search grounding. Returns null when no key, on timeout,
 * or when the answer cannot be parsed into at least two priced products.
 */
export async function searchShoppingProductsGroundedWithSuggestions(
  query: string,
  budgetCapVnd: number | null,
  opts: { fetcher?: typeof fetch; timeoutMs?: number } = {},
): Promise<{ products: GroundedProductSeed[]; searchSuggestions?: GroundingSearchSuggestions } | null> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  const budgetLine = budgetCapVnd ? `Ngân sách tối đa khoảng ${budgetCapVnd} VND.` : '';
  const prompt =
    `Dùng Google Search tìm tối đa ${MAX_SHOPPING_PRODUCTS} sản phẩm khác nhau (ít nhất 2) đang được bán tại Việt Nam phù hợp yêu cầu: "${query.slice(0, 300)}". ${budgetLine}\n` +
    'Chỉ trả về DUY NHẤT một mảng JSON, không markdown, dạng ' +
    '[{"title":"...","priceVnd":12345000,"merchantName":"...","url":"https://...","pros":["...","..."],"cons":["..."]}]. ' +
    'priceVnd là giá niêm yết hiện tại (số nguyên VND), url là trang sản phẩm thật bạn vừa tìm thấy. Không bịa sản phẩm.';
  try {
    const attemptTimeoutMs = opts.timeoutMs ?? 9000;
    const hit = await postGeminiChat({
      key,
      fetcher: opts.fetcher,
      attemptTimeoutMs,
      deadline: Date.now() + attemptTimeoutMs + 4000,
      body: () => ({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 2400 }, // FR-SHOP-03: đủ cho 10 sản phẩm
      }),
    });
    if (!hit) return null;
    const { res } = hit;
    const json: any = await res.json();
    const candidate = json?.candidates?.[0];
    const text = (candidate?.content?.parts ?? []).map((p: any) => p?.text ?? '').join('\n');
    const start = text.indexOf('[');
    const end = text.lastIndexOf(']');
    if (start < 0 || end <= start) return null;
    const parsed = JSON.parse(text.slice(start, end + 1));
    if (!Array.isArray(parsed)) return null;
    const groundingUrls: string[] = (candidate?.groundingMetadata?.groundingChunks ?? [])
      .map((c: any) => String(c?.web?.uri ?? ''))
      .filter((u: string) => /^https:\/\//.test(u));
    const items: GroundedProductSeed[] = parsed
      .map((p: any, i: number) => ({
        title: String(p?.title ?? '').trim(),
        priceVnd: Math.round(Number(String(p?.priceVnd ?? '').toString().replace(/[^0-9]/g, ''))),
        merchantName: String(p?.merchantName ?? '').trim(),
        sourceUrl: /^https:\/\//.test(String(p?.url ?? '')) ? String(p.url) : groundingUrls[i] ?? '',
        pros: Array.isArray(p?.pros) ? p.pros.map(String) : [],
        cons: Array.isArray(p?.cons) ? p.cons.map(String) : [],
      }))
      .filter((p: GroundedProductSeed) => p.title && p.priceVnd >= 1000 && p.sourceUrl);
    if (items.length < 2) return null;
    const searchSuggestions = extractGroundingSearchSuggestions(candidate, new Date().toISOString(), query);
    return { products: items.slice(0, MAX_SHOPPING_PRODUCTS), ...(searchSuggestions ? { searchSuggestions } : {}) };
  } catch {
    return null;
  }
}

export async function searchShoppingProductsGrounded(
  query: string,
  budgetCapVnd: number | null,
  opts: { fetcher?: typeof fetch; timeoutMs?: number } = {},
): Promise<GroundedProductSeed[] | null> {
  const res = await searchShoppingProductsGroundedWithSuggestions(query, budgetCapVnd, opts);
  return res?.products ?? null;
}

/** Grounded products when Gemini is available, otherwise the curated catalogue / honest price-range fallback. */
export async function resolveShoppingOptions(
  query: string,
  budgetCapVnd: number | null,
  perks: readonly PaymentPerkRule[],
  allowGemini = true,
  opts: { fetcher?: typeof fetch; timeoutMs?: number } = {},
): Promise<{ products: ShoppingProductOption[]; grounded: boolean; searchSuggestions?: GroundingSearchSuggestions }> {
  if (allowGemini) {
    const grounded = await searchShoppingProductsGroundedWithSuggestions(query, budgetCapVnd, opts);
    if (grounded) {
      const products = groundedProductsToOptions(query, grounded.products, perks);
      if (products.length >= 2) {
        return {
          products,
          grounded: true,
          ...(grounded.searchSuggestions ? { searchSuggestions: grounded.searchSuggestions } : {}),
        };
      }
    }
  }
  return { products: buildCuratedShoppingCatalog(query, budgetCapVnd, perks), grounded: false };
}

/** "tháng này tốn bao nhiêu cà phê rồi tư vấn mua máy pha cà phê 3 triệu" -> [spending clause, shopping clause]. */
export function splitSpendingAndShopping(question: string): { spending: string; shopping: string } | null {
  const parts = question.split(/\s*(?:,\s*)?(?:rồi|roi|sau đó|sau do|và|va|;)\s+(?=(?:tư vấn|tu van|gợi ý|goi y|có nên|co nen|nên|nen|mua|tìm|tim))/i);
  if (parts.length < 2) return null;
  const [spending, ...rest] = parts;
  const f = fold(spending);
  if (!/\b(?:ton|tieu|chi|het|bao nhieu tien)\b/.test(f)) return null;
  const shopping = rest.join(' ').trim();
  if (!isShoppingDecisionQuery(shopping)) return null;
  return { spending: spending.trim(), shopping };
}

export async function callGeminiWithWebSearch(params: {
  sanitizedQuestion: string;
  clockIso: string;
  personalContextSummary: string;
  fetcher?: typeof fetch;
}): Promise<{ model: string; text: string; citations: AiCitation[]; searchSuggestions?: GroundingSearchSuggestions } | null> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  const systemInstruction =
    'Bạn là Trợ lý Tài chính Cá nhân FinWeave bằng tiếng Việt. ' +
    'Hãy sử dụng công cụ Google Search để tra cứu thông tin tài chính/thị trường mới nhất tại thời điểm hiện tại (ưu tiên kết quả gần nhất trước). ' +
    'Phân tích khách quan 2 chiều (lợi thế/cơ hội, rủi ro/biến động, bối cảnh vĩ mô) và đối chiếu với thu nhập, chi tiêu, quỹ dự phòng hoặc tỷ trọng tài sản đã ẩn danh của người dùng, kèm ghi chú miễn trừ trách nhiệm. ' +
    'TUYỆT ĐỐI KHÔNG phím hàng chắc thắng, không khuyến nghị margin, forex, đòn bẩy hay cam kết lợi nhuận.';

  try {
    const hit = await postGeminiChat({
      key,
      fetcher: params.fetcher,
      attemptTimeoutMs: 9000,
      deadline: Date.now() + 13_000,
      body: () => ({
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
        generationConfig: { temperature: 0.2, maxOutputTokens: 900 },
      }),
    });
    if (!hit) return null;
    const { res, model } = hit;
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
        citations.push({ title: title || uri, url: uri, sourceType: 'web' });
      }
    }
    const searchSuggestions = extractGroundingSearchSuggestions(
      candidate,
      params.clockIso || new Date().toISOString(),
      params.sanitizedQuestion,
    );
    return {
      model: `${model} + Google Search`,
      text,
      citations: citations.slice(0, 8),
      ...(searchSuggestions ? { searchSuggestions } : {}),
    };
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
  if (tx && config) return null; // G29: có DB thì chỉ đọc bản mã hóa; file chỉ dùng khi chạy không có DB
  const filePath = resolve(runtimeStateDir, `plan-aim-${safeSubject}-${safeWorkspace}.json`);
  try { const raw = await readFile(filePath, 'utf8');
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
  workbook: PlanAimWorkbook, opts: { checkVersion?: boolean } = {},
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
    if (opts.checkVersion) await assertWorkbookNewer(tx, config, scope, workbook.version); // M08-T05: lệch phiên bản thì 409
    const sealed = seal(config.replayKey, nextWb, scope);
    const dig = digest(config.pepper, 'plan-aim-workbook', sealed);
    await tx.query(
      "INSERT INTO fw_auth.replays(scope,operation,key,digest,body,expires_at) VALUES($1,'plan_aim_workbook','v1',$2,$3,'9999-12-31T23:59:59.000Z') ON CONFLICT(scope,operation,key) DO UPDATE SET digest=excluded.digest,body=excluded.body,expires_at=excluded.expires_at",
      [scope, dig, sealed],
    );
  }
  if (tx && config) return nextWb; // G29: Postgres (mã hóa) là bản duy nhất, không ghi bản rõ ra đĩa
  await mkdir(runtimeStateDir, { recursive: true }).catch(() => {}); const filePath = resolve(runtimeStateDir, `plan-aim-${safeSubject}-${safeWorkspace}.json`);
  await writeFile(filePath, JSON.stringify(nextWb, null, 2), { mode: 0o600 }).catch(() => {});
  return nextWb;
}

function computeAccountBalancesFromFacts(factsPayload: any): {
  accounts: { id: string; name: string; kind: string; balanceVnd: number }[];
  totalCashVnd: number;
  avgMonthlyExpenseVnd: number;
} {
  const rawAccounts = (factsPayload?.accounts ?? []).filter((a: any) => !(a.payload?.archived ?? a.archived));
  const lines: any[] = factsPayload?.lines ?? [];
  const events: any[] = (factsPayload?.events ?? []).filter((ev: any) => {
    const p = ev.payload ?? ev;
    return !p.reversalOf && !ev.reversal && p.posting === 'posted' && p.kind !== 'opening';
  });

  const balances: { id: string; name: string; kind: string; balanceVnd: number }[] = rawAccounts.map((acc: any) => {
    const p = acc.payload ?? acc;
    const id = String(acc.id ?? '');
    const name = String(p.name ?? 'Tài khoản');
    const kind = String(p.kind ?? 'bank');
    const accLines = lines.filter((l: any) => l.ledger_id === `asset:${id}`);
    let bal = 0n;
    if (accLines.length > 0) {
      for (const l of accLines) bal += BigInt(String(l.signed_amount ?? '0'));
    } else {
      bal = BigInt(String(p.openingBalance?.value ?? p.opening?.value ?? '0'));
      for (const ev of events) {
        const ep = ev.payload ?? ev;
        const amt = BigInt(String(ep.amount?.value ?? ep.amount ?? '0'));
        if (ep.kind === 'income' || ep.kind === 'refund') {
          if (ep.accountId === id) bal += amt;
        } else if (ep.kind === 'expense' || ep.kind === 'investment') {
          if (ep.accountId === id) bal -= amt;
        } else if (ep.kind === 'transfer') {
          if (ep.accountId === id) bal -= amt;
          if (ep.toAccountId === id && !ep.oneLeg) bal += amt;
        } else if (ep.kind === 'adjustment' && ep.accountId === id) {
          bal += BigInt(String(ep.signed ?? '0'));
        }
      }
    }
    return { id, name, kind, balanceVnd: Number(bal) };
  });

  const expenseMonths = new Map<string, number>();
  for (const ev of events) {
    const ep = ev.payload ?? ev;
    if (ep.kind !== 'expense') continue;
    const month = String(ep.date ?? '').slice(0, 7) || 'unknown';
    const amt = Number(ep.amount?.value ?? ep.amount ?? 0);
    expenseMonths.set(month, (expenseMonths.get(month) ?? 0) + amt);
  }
  const monthTotals = [...expenseMonths.values()].filter((v) => v > 0);
  const avgMonthlyExpenseVnd = monthTotals.length
    ? Math.round(monthTotals.reduce((s, v) => s + v, 0) / monthTotals.length)
    : 0;

  return {
    accounts: balances,
    totalCashVnd: balances.reduce((s, a) => s + a.balanceVnd, 0),
    avgMonthlyExpenseVnd,
  };
}

async function collectLiveMarket(
  marketProvider: { goldQuote: typeof goldQuote; stockQuotes: typeof stockQuotes },
  includeGold: boolean,
  stockSymbols: string[],
): Promise<{ quotes: MarketQuote[]; summaries: LiveMarketQuoteSummary[]; warnings: string[] }> {
  const quotes: MarketQuote[] = [];
  const warnings: string[] = [];
  const tasks: { label: string; run: Promise<MarketQuote | MarketQuote[]> }[] = [];
  if (includeGold) tasks.push({ label: 'Vàng PNJ', run: marketProvider.goldQuote('PNJ') });
  if (stockSymbols.length) tasks.push({ label: `Cổ phiếu ${stockSymbols.join(',')}`, run: marketProvider.stockQuotes(stockSymbols) });
  if (!tasks.length) return { quotes: [], summaries: [], warnings: [] };

  const settled = await Promise.allSettled(tasks.map((t) => t.run));
  settled.forEach((res, idx) => {
    if (res.status === 'fulfilled') {
      const val = res.value;
      if (Array.isArray(val)) quotes.push(...val);
      else quotes.push(val);
    } else {
      warnings.push(`${tasks[idx].label}: không lấy được giá trực tuyến (${String(res.reason?.message ?? 'offline')})`);
    }
  });

  const summaries: LiveMarketQuoteSummary[] = quotes.map((q) => ({
    label: q.symbol ? `${q.symbol} (${q.source})` : q.source,
    price: q.price,
    ...(q.sell ? { sell: q.sell } : {}),
    unit: q.unit,
    source: q.source,
    url: q.url,
    at: q.at,
  }));
  return { quotes, summaries, warnings };
}

function resolveAccountPairForTransfer(factsPayload: any, question: string): {
  fromAcc: any;
  toAcc: any;
} {
  const active = (factsPayload?.accounts ?? []).filter((a: any) => !(a.payload?.archived ?? a.archived));
  const matchAcc = (raw: string) => {
    const f = fold(raw).trim();
    if (!f) return null;
    return (
      active.find((a: any) => {
        const name = fold(String(a.payload?.name ?? a.name ?? ''));
        return name === f || name.includes(f) || f.includes(name);
      }) ??
      active.find((a: any) => {
        const kind = fold(String(a.payload?.kind ?? a.kind ?? ''));
        if (/\btien\s*mat\b/.test(f)) return kind === 'cash';
        if (/\bngan\s*hang\b/.test(f)) return kind === 'bank';
        if (/\bvi\b|\bzalo\b|\bmomo\b/.test(f)) return kind === 'wallet' || kind === 'ewallet';
        return false;
      }) ??
      null
    );
  };
  const pair = question.match(/\bt[uừ]\s+(.+?)\s+(?:sang|tới|đến|vào)\s+(.+?)(?=$|[,.?!]|\s+(?:ngày|hôm|với|số tiền))/i);
  const fromAcc = (pair ? matchAcc(pair[1]) : null) ?? active[0] ?? null;
  const toAcc =
    (pair ? matchAcc(pair[2]) : null) ??
    active.find((a: any) => a.id !== fromAcc?.id) ??
    null;
  return { fromAcc, toAcc };
}

function buildProposalFromActionArgs(
  actionName: AiToolName,
  args: Record<string, unknown>,
  question: string,
  factsPayload: any,
  clockIso: string,
): ToolCallProposal | NeedInputResult | null {
  const q = fold(question);
  const today = (clockIso || new Date().toISOString()).slice(0, 10);
  const curMonth = today.slice(0, 7);
  const primaryAcc = resolvePrimaryAccount(factsPayload);
  const primaryAccName = primaryAcc?.payload?.name ?? primaryAcc?.name ?? 'Tài khoản chính';

  if (actionName === 'add_transaction') {
    const amountVnd = parsePositiveAmount(args.amountVnd) ?? parseMoneyAmount(question);
    if (!amountVnd) {
      return buildNeedInput(['amountVnd'], 'Bạn muốn ghi số tiền bao nhiêu đồng?');
    }
    const wantsTransfer =
      args.kind === 'transfer' ||
      (/\b(?:chuyen\s*khoan|chuyen\s*tien)\b/.test(q) && /\b(?:tu\b.*\bsang\b)/.test(q));
    if (wantsTransfer) {
      const { fromAcc, toAcc } = resolveAccountPairForTransfer(factsPayload, question);
      const accountId = String(args.accountId || fromAcc?.id || primaryAcc?.id || '');
      const toAccountId = String(args.toAccountId || toAcc?.id || '');
      const fromName = fromAcc?.payload?.name ?? fromAcc?.name ?? primaryAccName;
      const toName = toAcc?.payload?.name ?? toAcc?.name ?? 'Tài khoản đích';
      const date = parseIsoDateOrNull(args.date) ?? today;
      const descClean =
        (typeof args.description === 'string' && args.description.trim()) ||
        `Chuyển khoản từ ${fromName} sang ${toName}`;
      return {
        id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: 'add_transaction',
        title: `Chuyển khoản: ${fmtVnd(amountVnd)} (${fromName} → ${toName})`,
        summary: `Tạo chuyển khoản ${fmtVnd(amountVnd)} từ ${fromName} sang ${toName} ngày ${date}.`,
        requiresConfirmation: true,
        args: {
          accountId,
          toAccountId,
          kind: 'transfer',
          amountVnd,
          category: 'Chuyển tiền',
          description: descClean.slice(0, 200),
          date,
        },
        impactPreview: [
          { label: 'Loại giao dịch', value: 'Chuyển khoản nội bộ', tone: 'info' },
          { label: 'Tài khoản nguồn (-)', value: fromName, tone: 'warning' },
          { label: 'Tài khoản đích (+)', value: toName, tone: 'positive' },
          { label: 'Số tiền', value: fmtVnd(amountVnd), tone: 'info' },
        ],
      };
    }

    const kind: 'income' | 'expense' =
      args.kind === 'income' || (!args.kind && /\b(?:luong|thu nhap|thu vao|nhan tien|tien thu|khoan thu)\b/.test(q))
        ? 'income'
        : 'expense';
    const category =
      typeof args.category === 'string' && args.category.trim()
        ? args.category.trim()
        : detectCategoryFromText(question, kind);
    if (!category) {
      return buildNeedInput(
        ['category'],
        'Khoản này thuộc danh mục nào (VD: Ăn uống, Đi lại, Mua sắm, Hóa đơn)?',
      );
    }
    const descClean =
      (typeof args.description === 'string' && args.description.trim()) ||
      question.replace(/^(?:hãy|vui lòng|giúp mình|cho mình)?\s*(?:thêm|ghi nhận|tạo|nhập)\s*(?:giao dịch|khoản chi|khoản thu)?/i, '').trim() ||
      `${category} qua AI`;
    const date = parseIsoDateOrNull(args.date) ?? today;
    return {
      id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: 'add_transaction',
      title: `Thêm giao dịch ${kind === 'income' ? 'Thu nhập' : 'Chi tiêu'}: ${fmtVnd(amountVnd)}`,
      summary: `Ghi nhận "${descClean}" (${category}) vào tài khoản ${primaryAccName} ngày ${date}.`,
      requiresConfirmation: true,
      args: { accountId: primaryAcc?.id ?? '', kind, amountVnd, category, description: descClean.slice(0, 200), date },
      impactPreview: [
        { label: 'Loại giao dịch', value: kind === 'income' ? 'Thu nhập (+)' : 'Chi tiêu (-)', tone: kind === 'income' ? 'positive' : 'warning' },
        { label: 'Số tiền', value: fmtVnd(amountVnd), tone: 'info' },
        { label: 'Danh mục', value: category, tone: 'info' },
        { label: 'Tài khoản', value: primaryAccName, tone: 'info' },
      ],
    };
  }

  if (actionName === 'update_transaction') {
    const target = findMatchingEvent(factsPayload, String(args.targetQuery ?? question));
    if (!target) return null;
    const tp = target.payload ?? target;
    const newAmt = Number(args.amountVnd) > 0 ? Number(args.amountVnd) : parseMoneyAmount(question);
    const explicitCat = ['Ăn uống', 'Đi lại', 'Mua sắm', 'Hóa đơn', 'Dịch vụ số', 'Phí', 'Thu nhập', 'Khác'].find((c) => q.includes(fold(c)));
    const newCat = (typeof args.category === 'string' && args.category.trim()) || explicitCat || tp.category || 'Khác';
    const oldAmt = Number(tp.amount?.value ?? tp.amount ?? 0);
    return {
      id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: 'update_transaction',
      title: `Cập nhật giao dịch: ${tp.description || target.id}`,
      summary: `Cập nhật danh mục thành "${newCat}"${newAmt ? ` và số tiền ${fmtVnd(newAmt)}` : ''} (ghi nhận lịch sử kiểm toán).`,
      requiresConfirmation: true,
      args: {
        eventId: target.id,
        category: newCat,
        amountVnd: newAmt ?? oldAmt,
        description: (typeof args.description === 'string' && args.description.trim()) || tp.description || 'Cập nhật qua AI',
        reason: (typeof args.reason === 'string' && args.reason.trim()) || 'Cập nhật qua AI Function Calling',
      },
      impactPreview: [
        { label: 'Giao dịch gốc', value: `${tp.description} (${fmtVnd(oldAmt)})`, tone: 'info' },
        { label: 'Danh mục mới', value: newCat, tone: 'positive' },
        ...(newAmt ? [{ label: 'Số tiền mới', value: fmtVnd(newAmt), tone: 'warning' as const }] : []),
      ],
    };
  }

  if (actionName === 'delete_transaction') {
    const target = findMatchingEvent(factsPayload, String(args.targetQuery ?? question));
    if (!target) return null;
    const tp = target.payload ?? target;
    const oldAmt = Number(tp.amount?.value ?? tp.amount ?? 0);
    return {
      id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: 'delete_transaction',
      title: `Hủy / Đảo bút toán: ${tp.description || target.id}`,
      summary: `Áp dụng đảo bút toán ghi sổ kép bất biến cho giao dịch ${fmtVnd(oldAmt)} ngày ${tp.date}, hoàn nguyên số dư ${primaryAccName}.`,
      requiresConfirmation: true,
      args: {
        eventId: target.id,
        reason: (typeof args.reason === 'string' && args.reason.trim()) || 'Xóa / Hủy theo yêu cầu AI Function Calling',
      },
      impactPreview: [
        { label: 'Giao dịch bị hủy', value: tp.description || target.id, tone: 'risk' },
        { label: 'Hoàn nguyên số dư', value: fmtVnd(oldAmt), tone: 'warning' },
        { label: 'Cơ chế DB', value: 'Bút toán đảo ngược bất biến', tone: 'info' },
      ],
    };
  }

  if (actionName === 'create_budget') {
    const amountVnd = parsePositiveAmount(args.amountVnd) ?? parseMoneyAmount(question);
    const explicitCat =
      (typeof args.category === 'string' && args.category.trim()) ||
      ['Ăn uống', 'Đi lại', 'Mua sắm', 'Hóa đơn', 'Dịch vụ số', 'Giải trí', 'Khác'].find((c) => q.includes(fold(c))) ||
      null;
    const missing: string[] = [];
    if (!amountVnd) missing.push('amountVnd');
    if (!explicitCat) missing.push('category');
    if (missing.length) {
      const prompt =
        missing.length === 2
          ? 'Bạn muốn đặt ngân sách cho danh mục nào và hạn mức bao nhiêu đồng?'
          : missing[0] === 'amountVnd'
            ? `Bạn muốn đặt hạn mức ngân sách ${explicitCat} bao nhiêu đồng?`
            : 'Bạn muốn đặt hạn mức ngân sách cho danh mục nào?';
      return buildNeedInput(missing, prompt);
    }
    const month = parseIsoMonthOrNull(args.month) ?? curMonth;
    return {
      id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: 'create_budget',
      title: `Thiết lập Ngân sách tháng ${month}: ${explicitCat} ${fmtVnd(amountVnd!)}`,
      summary: `Cập nhật hạn mức danh mục ${explicitCat} = ${fmtVnd(amountVnd!)} trong Ngân sách tháng ${month}.`,
      requiresConfirmation: true,
      args: { month, category: explicitCat, amountVnd: amountVnd! },
      impactPreview: [
        { label: 'Tháng áp dụng', value: month, tone: 'info' },
        { label: 'Danh mục', value: explicitCat!, tone: 'info' },
        { label: 'Hạn mức mới', value: fmtVnd(amountVnd!), tone: 'positive' },
      ],
    };
  }

  if (actionName === 'delete_budget') {
    const monthMatch = question.match(/\bth[aá]ng\s+(1[0-2]|0?[1-9])(?:\s*(?:năm|\/|-)\s*(\d{4}))?\b/i);
    const month =
      typeof args.month === 'string' && /^\d{4}-\d{2}$/.test(args.month)
        ? args.month
        : monthMatch
          ? `${monthMatch[2] || curMonth.slice(0, 4)}-${String(Number(monthMatch[1])).padStart(2, '0')}`
          : curMonth;
    return {
      id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: 'delete_budget',
      title: `Xóa Ngân sách tháng ${month}`,
      summary: `Xóa toàn bộ phân bổ ngân sách của tháng ${month} (qua sentinel __DELETED__).`,
      requiresConfirmation: true,
      args: { month, reason: (typeof args.reason === 'string' && args.reason.trim()) || 'Xóa ngân sách qua AI Function Calling' },
      impactPreview: [
        { label: 'Tháng bị xóa', value: month, tone: 'risk' },
        { label: 'Cơ chế', value: 'Lưu đánh dấu __DELETED__ (không ảnh hưởng sổ cái)', tone: 'info' },
      ],
    };
  }

  if (actionName === 'update_plan_or_goal') {
    const wantsPlan = /\b(?:ke\s*hoach|plan)\b/.test(q) && !/\bmuc\s*tieu|aim\b/.test(q);
    const activeGoals = (factsPayload?.goals ?? []).filter((g: any) => (g.payload?.status ?? g.status ?? 'active') === 'active');
    const activePlans = (factsPayload?.plans ?? []).filter((p: any) => !(p.payload?.archived ?? p.archived));
    const targetType: 'goal' | 'plan' = wantsPlan && activePlans.length ? 'plan' : 'goal';
    const list = targetType === 'plan' ? activePlans : activeGoals;
    const picked =
      list.find((x: any) => q.includes(fold(String(x.payload?.name ?? x.name ?? '')))) ??
      list[0] ??
      null;
    const curName = String(picked?.payload?.name ?? picked?.name ?? (targetType === 'plan' ? 'Kế hoạch định kỳ' : 'Mục tiêu tài chính'));
    const curAmt = Number(picked?.payload?.target?.value ?? picked?.payload?.amount?.value ?? picked?.target ?? picked?.amount ?? 0);
    const parsedAmt = parsePositiveAmount(args.amountVnd) ?? parseMoneyAmount(question);
    const amountVnd = parsedAmt ?? (curAmt > 0 ? curAmt : null);
    if (!amountVnd) {
      return buildNeedInput(['amountVnd'], `Bạn muốn điều chỉnh ${curName} thành số tiền bao nhiêu đồng?`);
    }
    return {
      id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: 'update_plan_or_goal',
      title: `Điều chỉnh ${targetType === 'plan' ? 'Kế hoạch' : 'Mục tiêu'}: ${curName}`,
      summary: `Cập nhật ${curName} thành ${fmtVnd(amountVnd)}${picked ? '' : ' (chưa có đối tượng phù hợp — kiểm tra trước khi lưu)'}.`,
      requiresConfirmation: true,
      args: {
        targetType,
        id: picked?.id ?? '',
        name: (typeof args.name === 'string' && args.name.trim()) || curName,
        amountVnd,
        reason: (typeof args.reason === 'string' && args.reason.trim()) || 'Điều chỉnh qua AI Function Calling',
      },
      impactPreview: [
        { label: targetType === 'plan' ? 'Kế hoạch' : 'Mục tiêu', value: curName, tone: 'info' },
        ...(curAmt ? [{ label: 'Giá trị cũ', value: fmtVnd(curAmt), tone: 'warning' as const }] : []),
        { label: 'Giá trị mới', value: fmtVnd(amountVnd), tone: 'positive' },
      ],
    };
  }

  if (actionName === 'create_plan_and_aim') {
    const sim = computeGoalRoadmapAndWorkbook(question, factsPayload, clockIso, {
      goalName: typeof args.goalName === 'string' ? args.goalName : undefined,
      targetVnd: Number(args.targetVnd) > 0 ? Number(args.targetVnd) : undefined,
      horizonMonths: Number(args.horizonMonths) > 0 ? Number(args.horizonMonths) : undefined,
    });
    return buildPlanAimToolProposal(factsPayload, clockIso, sim);
  }

  return null;
}

function resolveMultiTurnQuestion(
  question: string,
  history: ChatHistoryTurn[],
): { isFollowUp: boolean; priorTopic: string; isMultiTurnIdleCompare: boolean; enrichedQuestion: string } {
  const q = fold(question);
  const isFollowUp =
    history.length > 0 &&
    /\b(?:vay|the\s*con|so\s*voi|o\s*tren|tiep\s*theo|con\s*neu|nhu\s*vay|gia\s*su|nhan\s*roi|con\s*so|the\s*thi)\b/.test(q);
  if (!isFollowUp) {
    return { isFollowUp: false, priorTopic: '', isMultiTurnIdleCompare: false, enrichedQuestion: question };
  }

  let priorTopic = '';
  for (let i = history.length - 1; i >= 0; i--) {
    const h = fold(history[i].content);
    if (/\bnvidia|nvda\b/.test(h)) {
      priorTopic = 'cổ phiếu Nvidia ($NVDA)';
      break;
    }
    if (/\bvang\b/.test(h)) {
      priorTopic = 'đầu tư vàng';
      break;
    }
    if (/\bamd\b/.test(h)) {
      priorTopic = 'cổ phiếu AMD ($AMD)';
      break;
    }
    if (/\bapple|aapl\b/.test(h)) {
      priorTopic = 'cổ phiếu Apple ($AAPL)';
      break;
    }
    if (/\bca phe|cafe\b/.test(h)) {
      priorTopic = 'chi tiêu cà phê';
      break;
    }
    if (/\bmua nha|mua xe\b/.test(h)) {
      priorTopic = 'kế hoạch mục tiêu';
      break;
    }
  }

  const asksCashOrComparison = /\b(?:tien\s*nhan\s*roi|so\s*tien|tien\s*mat|so\s*voi|du\s*phong|hien\s*tai\s*cua\s*toi)\b/.test(q);
  const isMultiTurnIdleCompare = Boolean(priorTopic && asksCashOrComparison);
  const enrichedQuestion = priorTopic ? `${question} (ngữ cảnh lượt trước: ${priorTopic})` : question;
  return { isFollowUp, priorTopic, isMultiTurnIdleCompare, enrichedQuestion };
}

function isCashPlusMarketQuestion(question: string, factsPayload: any): boolean {
  const q = fold(question);
  const mentionsAccountOrCash =
    /\b(?:tien\s*mat|so\s*du|con\s*bao\s*nhieu|du\s*phong)\b/.test(q) ||
    (factsPayload?.accounts ?? []).some((a: any) => {
      const name = fold(String(a.payload?.name ?? a.name ?? ''));
      return name.length >= 3 && q.includes(name);
    });
  const mentionsMarketAsset = /\b(?:vang|pnj|btmc|co\s*phieu|vnindex|fpt|vcb|nvidia|nvda|chi\s*vang)\b/.test(q);
  return mentionsAccountOrCash && mentionsMarketAsset;
}

function isMultiToolQuestion(question: string, factsPayload: any): boolean {
  if (isCashPlusMarketQuestion(question, factsPayload)) return true;
  const q = fold(question);
  const hasMarket = /\b(?:nvidia|nvda|amd|apple|aapl|co\s*phieu|chung\s*khoan|vang|pnj|btmc|lai\s*suat|ty\s*gia)\b/.test(q);
  const hasLedger = /\b(?:cua\s*toi|trong\s*so|trong\s*vi|nhan\s*roi|so\s*du|du\s*phong|tien\s*mat|ngan\s*sach|chi\s*tieu)\b/.test(q);
  return hasMarket && hasLedger;
}

export function selectThinkingProfile(
  question: string,
  historyLength: number,
  isMultiTool: boolean,
  isEditStep: boolean,
): { mode: ThinkingMeta['mode']; budgetTokens: number } {
  const q = fold(question);
  if (isEditStep || isMultiTool || historyLength > 0) {
    return { mode: 'interleaved_thinking', budgetTokens: 2048 };
  }
  const isComplexAnalytical =
    /\b(?:mua\s*nha|mua\s*xe|tra\s*no|du\s*phong|lap\s*ke\s*hoach|mo\s*phong|phan\s*tich|so\s*sanh|tot\s*hay\s*xau|co\s*nen|nvidia|nvda|vang|co\s*phieu|lai\s*suat|phan\s*tram|%)\b/.test(
      q,
    ) || question.length > 75;
  if (isComplexAnalytical) {
    return { mode: 'extended_thinking', budgetTokens: 1024 };
  }
  return { mode: 'xml_structured', budgetTokens: 0 };
}

export function extractXmlThinkingAndAnswer(rawText: string): {
  xmlThoughts: string[];
  cleanAnswer: string;
} {
  const raw = String(rawText ?? '').trim();
  const thinkingMatches = [...raw.matchAll(/<thinking>([\s\S]*?)<\/thinking>/gi)];
  const xmlThoughts = thinkingMatches
    .flatMap((m) =>
      String(m[1] ?? '')
        .split(/\r?\n/)
        .map((line) => line.replace(/^\s*(?:\d+\.|[-*•])\s*/, '').trim())
        .filter((line) => line.length >= 4),
    )
    .slice(0, 6);

  const answerMatch = raw.match(/<answer>([\s\S]*?)<\/answer>/i);
  const cleanAnswer = answerMatch
    ? String(answerMatch[1] ?? '').trim()
    : raw
        .replace(/<instructions>[\s\S]*?<\/instructions>/gi, '')
        .replace(/<thinking>[\s\S]*?<\/thinking>/gi, '')
        .replace(/<\/?answer>/gi, '')
        .trim();

  return { xmlThoughts, cleanAnswer: cleanAnswer || raw };
}

export function parseStepEditIntent(question: string): { stepNo: number; instruction: string } | null {
  const m = question
    .trim()
    .match(/^(?:(?:hãy|vui lòng|giúp mình)\s+)?(?:sửa|chỉnh|ở|tại|đổi|cập nhật)?\s*bước\s+(\d{1,2})\s*(?:thành|là|nên|[:,.\-]|với)?\s+([\s\S]+)$/i);
  if (!m) return null;
  const stepNo = Number(m[1]);
  const instruction = String(m[2] ?? '').trim();
  if (!Number.isInteger(stepNo) || stepNo < 1 || stepNo > 10 || !instruction) return null;
  return { stepNo, instruction };
}

function parseGoalEditOverrides(instruction: string): {
  horizonMonths?: number;
  monthlyIncomeVnd?: number;
  monthlyExpenseVnd?: number;
  targetVnd?: number;
} {
  const out: { horizonMonths?: number; monthlyIncomeVnd?: number; monthlyExpenseVnd?: number; targetVnd?: number } = {};
  const yr = instruction.match(/(\d+(?:[.,]\d+)?)\s*(?:năm|nam)\b/i);
  const mo = instruction.match(/(\d+)\s*(?:tháng|thang)\b/i);
  if (yr) {
    const val = Math.round(Number(yr[1].replace(',', '.')) * 12);
    if (val > 0 && val <= 480) out.horizonMonths = val;
  } else if (mo) {
    const val = Number(mo[1]);
    if (val > 0 && val <= 480) out.horizonMonths = val;
  }
  const incM = instruction.match(/(?:thu\s*nhập|lương|kiếm)[^\d]{0,20}([\d.,]+\s*(?:tỷ|ty|triệu|trieu|tr|k|nghìn|nghin|đ|vnd|đồng|dong))/i);
  if (incM) {
    const amt = parseMoneyAmount(incM[1]);
    if (amt && amt > 0) out.monthlyIncomeVnd = amt;
  }
  const expM = instruction.match(/(?:chi\s*tiêu|giảm\s*chi|mức\s*chi)[^\d]{0,20}([\d.,]+\s*(?:tỷ|ty|triệu|trieu|tr|k|nghìn|nghin|đ|vnd|đồng|dong))/i);
  if (expM) {
    const amt = parseMoneyAmount(expM[1]);
    if (amt && amt > 0) out.monthlyExpenseVnd = amt;
  }
  const tgtM = instruction.match(/(?:mục\s*tiêu|mua\s*nhà|mua\s*xe|giá|trị\s*giá)[^\d]{0,20}([\d.,]+\s*(?:tỷ|ty|triệu|trieu|tr|k|nghìn|nghin|đ|vnd|đồng|dong))/i);
  if (tgtM) {
    const amt = parseMoneyAmount(tgtM[1]);
    if (amt && amt > 0) out.targetVnd = amt;
  }
  return out;
}

export async function runGeminiReActLoop(params: {
  tx?: Tx | null;
  workspaceId: string;
  turnId: string;
  clockIso: string;
  question: string;
  sanitizedQuestion: string;
  factsPayload: any;
  sensitiveList: string[];
  pii: { redactedCount: number; redactedTypes: string[] };
  history: ChatHistoryTurn[];
  selectedContext?: AiAgentSelectedContext;
  editStep?: AiStepEditRequest;
  attachments?: { fileName?: string; engine?: string; rows?: Record<string, unknown>[] }[];
  marketProvider: { goldQuote: typeof goldQuote; stockQuotes: typeof stockQuotes };
  reactFetcher?: typeof fetch;
  webSearchFetcher?: typeof fetch;
}): Promise<AiAgentResponse | null> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  let model = getModelChain('chat')[0];
  const fetcher = params.reactFetcher ?? fetch;

  const thinkingProfile = selectThinkingProfile(
    params.question,
    params.history.length,
    isMultiToolQuestion(params.question, params.factsPayload),
    Boolean(params.editStep),
  );
  const MAX_REACT_STEPS = 5;
  const reasoningSteps: ReasoningStep[] = [
    {
      stepNo: 1,
      toolName: 'input_guardrail',
      title: 'Guardrail & Ẩn danh PII',
      thought: `Đã kiểm tra phân quyền workspace và ẩn danh ${params.pii.redactedCount} trường nhạy cảm trước khi gọi Gemini (${thinkingProfile.mode}).`,
      inputSummary: params.sanitizedQuestion.slice(0, 140),
      outputSummary: 'Hợp lệ · Cho phép chạy ReAct Loop',
      status: 'done',
    },
  ];
  const toolsUsed = new Set<string>(); const toolPayloads: unknown[] = [];
  const citations: AiCitation[] = [];
  const toolCalls: ToolCallProposal[] = [];
  const liveMarketQuotes: LiveMarketQuoteSummary[] = [];
  const nativeThoughts: string[] = [];
  let sqlResult: StructuredQueryResult | undefined;
  let goalRoadmap: GoalRoadmapResult | undefined;
  let workbookPreview: PlanAimWorkbook | undefined;
  let evaluatedPreview: EvaluatedWorkbook | undefined;
  let shoppingDecision: ShoppingDecisionPayload | undefined;
  let ragEvidence: RagEvidencePayload | undefined;
  let forecastRadar: FinancialForecastRadar | undefined;
  let paymentIntent: PaymentIntentCardPayload | undefined;
  let groundingSearchSuggestions: GroundingSearchSuggestions | undefined;

  const contents: any[] = params.history.map((h) => ({
    role: h.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: sanitizePiiForLlm(h.content, params.sensitiveList).sanitized.slice(0, 1200) }],
  }));
  const contextLine = params.selectedContext?.route
    ? `[Ngữ cảnh màn hình: ${params.selectedContext.route}${params.selectedContext.selected ? ` · Đang chọn: ${params.selectedContext.selected.type}` : ''}]\n`
    : '';
  contents.push({
    role: 'user',
    parts: [
      {
        text:
          thinkingProfile.budgetTokens === 0
            ? `<instructions>Trả lời ngắn gọn bằng tiếng Việt từ dữ liệu thật; tách nháp suy luận vào <thinking> và kết luận vào <answer>.</instructions>\n${contextLine}Ngày: ${params.clockIso.slice(0, 10)}.\nCâu hỏi: ${params.sanitizedQuestion}`
            : `${contextLine}Ngày hệ thống: ${params.clockIso.slice(0, 10)}.\nCâu hỏi: ${params.sanitizedQuestion}`,
      },
    ],
  });

  // Claude-style prompting: explain rationale cleanly; omit redundant self-check boilerplate when extended thinking is active
  const systemInstruction =
    thinkingProfile.budgetTokens > 0
      ? FINWEAVE_CHAT_PERSONA + 'Cần số dư, giao dịch, ngân sách của người dùng thì gọi `query_personal_ledger_sql` hoặc `get_portfolio_and_live_market`; cần giá vàng hoặc giá cổ phiếu hiện tại thì gọi `get_portfolio_and_live_market` (includeGold, stockSymbols); cần tin tức, lãi suất, sự kiện hiện tại thì gọi `search_financial_web`; lập kế hoạch thì `simulate_plan_aim`.\n' +
        'Mọi con số về tiền của người dùng phải lấy từ công cụ, không tự bịa.\n' +
        'Với thao tác tạo/sửa/xóa dữ liệu, dùng `propose_ledger_action` để người dùng xem trước và xác nhận.'
      : FINWEAVE_CHAT_PERSONA + 'Khi trả lời, dùng thẻ `<thinking>...</thinking>` cho suy luận ngắn và `<answer>...</answer>` cho câu trả lời. Với thao tác ghi dữ liệu, gọi `propose_ledger_action` để chờ xác nhận.';

  // Whole-loop budget stays below Fastify's 30 s requestTimeout so the DB transaction is never orphaned.
  const reactDeadline = Date.now() + 20_000;
  for (let round = 0; round < MAX_REACT_STEPS; round++) {
    const remainingMs = reactDeadline - Date.now();
    if (remainingMs < 1500) break;
    let json: any;
    try {
      // Model dự phòng (bản lite) gọi không kèm thinkingConfig để tránh bị từ chối cấu hình.
      const hit = await postGeminiChat({
        key,
        fetcher,
        attemptTimeoutMs: 10000,
        deadline: reactDeadline,
        body: (isFallback) => ({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          tools: [{ functionDeclarations: REACT_TOOL_DECLARATIONS }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 1200,
            ...(!isFallback && thinkingProfile.budgetTokens > 0
              ? { thinkingConfig: { thinkingBudget: thinkingProfile.budgetTokens, includeThoughts: true } }
              : {}),
          },
        }),
      });
      if (!hit) return null;
      model = hit.model;
      json = await hit.res.json();
    } catch {
      return null;
    }

    const parts: any[] = json?.candidates?.[0]?.content?.parts ?? [];
    if (!parts.length) return null;
    for (const tp of parts) {
      if (tp?.thought === true && typeof tp.text === 'string' && tp.text.trim()) {
        nativeThoughts.push(sanitizePiiForLlm(tp.text.trim(), params.sensitiveList).sanitized.slice(0, 500));
      }
    }
    const fnParts = parts.filter((p) => p?.functionCall?.name);

    if (!fnParts.length) {
      const rawText = parts
        .filter((p) => p?.thought !== true)
        .map((p) => p.text)
        .filter(Boolean)
        .join('\n')
        .trim();
      if (!rawText) return null;
      const { xmlThoughts, cleanAnswer } = extractXmlThinkingAndAnswer(rawText);
      for (const xt of xmlThoughts) {
        reasoningSteps.push({
          stepNo: reasoningSteps.length + 1,
          toolName: 'structured_thinking',
          title: 'Phân tích CoT có cấu trúc (XML)',
          thought: sanitizePiiForLlm(xt, params.sensitiveList).sanitized,
          inputSummary: 'Structured <thinking>',
          outputSummary: 'Hoàn tất bước lập luận',
          status: 'done',
        });
      }
      const checked = verifyAnswerNumbers(validateOutputGuardrails(cleanAnswer), toolPayloads, params.question); // FR-AI-09
      const used = [...toolsUsed];
      const mode: AiAgentResponse['mode'] =
        used.length > 1
          ? 'react_agent'
          : paymentIntent
            ? 'payment_intent'
            : forecastRadar
              ? 'forecast_radar'
              : shoppingDecision
                ? 'shopping_decision'
                : ragEvidence
                  ? (ragEvidence.kind === 'knowledge_base' ? 'rag_knowledge' : 'rag_memory')
                  : toolCalls.length
                    ? 'tool_proposal'
                    : citations.length
                      ? 'web_search'
                      : goalRoadmap
                        ? 'goal_planning'
                        : sqlResult
                          ? 'text_to_sql'
                          : 'react_agent';
      return {
        mode,
        turnId: params.turnId,
        conclusion: checked.text.split('\n')[0] || 'Phân tích FinWeave AI Agent',
        narrative: checked.text,
        model: `${model} (${thinkingProfile.mode === 'interleaved_thinking' ? 'Interleaved ReAct' : 'Extended CoT'})`,
        piiRedaction: { redactedCount: params.pii.redactedCount, redactedTypes: params.pii.redactedTypes },
        outputVerified: checked.verified,
        ...(sqlResult ? { sqlResult } : {}),
        ...(goalRoadmap ? { goalRoadmap, workbookPreview, evaluatedPreview } : {}),
        ...(shoppingDecision ? { shoppingDecision } : {}),
        ...(ragEvidence ? { ragEvidence } : {}),
        ...(forecastRadar ? { forecastRadar } : {}),
        ...(paymentIntent ? { paymentIntent } : {}),
        ...(citations.length ? { citations } : {}),
        ...(groundingSearchSuggestions ? { groundingSearchSuggestions } : {}),
        ...(liveMarketQuotes.length ? { liveMarketQuotes } : {}),
        reasoningSteps,
        thinkingMeta: {
          mode: thinkingProfile.mode,
          budgetTokens: thinkingProfile.budgetTokens,
          ...(nativeThoughts.length ? { thoughtSummary: nativeThoughts.join('\n---\n').slice(0, 1200) } : {}),
        },
        toolsUsed: used,
        toolCalls,
        suggestedFollowUps: [
          'Lập kế hoạch quỹ dự phòng 6 tháng chi tiêu',
          'So sánh chi tiêu tháng này với tháng trước',
        ],
      };
    }

    contents.push({ role: 'model', parts });
    const responseParts: any[] = [];

    for (const fnPart of fnParts) {
      const name = String(fnPart.functionCall.name);
      const args = (fnPart.functionCall.args ?? {}) as Record<string, unknown>;
      toolsUsed.add(name);
      let outputPayload: Record<string, unknown> = {};
      let title = name;
      let summary = '';

      if (name === 'query_personal_ledger_sql') {
        const subQ = String(args.question ?? params.question);
        sqlResult = params.tx
          ? await runTextToSqlQuery(params.tx, params.workspaceId, params.factsPayload, subQ, params.clockIso)
          : executeQueryOnFacts(params.factsPayload, subQ, params.clockIso);
        title = 'Truy vấn SQL sổ cái cá nhân';
        summary = sanitizePiiForLlm(sqlResult.summary, params.sensitiveList).sanitized;
        outputPayload = {
          summary,
          metrics: sqlResult.metrics,
          rowCount: sqlResult.rows.length,
        };
      } else if (name === 'get_portfolio_and_live_market') {
        const snap = computeAccountBalancesFromFacts(params.factsPayload);
        const includeGold = Boolean(args.includeGold ?? /\bvang|pnj|btmc\b/.test(fold(params.question)));
        const symbols = Array.isArray(args.stockSymbols) ? args.stockSymbols.map((s) => String(s).toUpperCase()) : [];
        const market = await collectLiveMarket(params.marketProvider, includeGold, symbols);
        for (const s of market.summaries) {
          if (!liveMarketQuotes.some((x) => x.label === s.label && x.at === s.at)) liveMarketQuotes.push(s);
        }
        title = 'Đọc số dư tài khoản & giá thị trường thực tế';
        summary = `Tổng tiền mặt ${fmtVnd(snap.totalCashVnd)} (${snap.accounts.length} ví), giá live: ${market.summaries.length} mã.`;
        outputPayload = {
          totalCashVnd: snap.totalCashVnd,
          avgMonthlyExpenseVnd: snap.avgMonthlyExpenseVnd,
          reserve3MonthsVnd: snap.avgMonthlyExpenseVnd * 3,
          accounts: snap.accounts.map((a) => ({ label: a.kind, balanceVnd: a.balanceVnd })),
          holdingsSummary: summarizeHoldingsContext(params.factsPayload),
          liveMarketQuotes: market.summaries,
          warnings: market.warnings,
        };
      } else if (name === 'search_financial_web') {
        const subQ = sanitizePiiForLlm(String(args.query ?? params.sanitizedQuestion), params.sensitiveList).sanitized;
        const web = await callGeminiWithWebSearch({
          sanitizedQuestion: subQ,
          clockIso: params.clockIso,
          personalContextSummary: sqlResult?.summary ?? summarizeHoldingsContext(params.factsPayload),
          fetcher: params.webSearchFetcher ?? fetcher,
        });
        title = 'Tìm kiếm Google Search Grounding';
        if (web) {
          for (const c of web.citations) {
            if (!citations.some((x) => x.url === c.url)) citations.push(c);
          }
          groundingSearchSuggestions = mergeSearchSuggestions(groundingSearchSuggestions, web.searchSuggestions);
          summary = `Thu thập ${web.citations.length} nguồn trích dẫn tài chính.`;
          outputPayload = {
            summary: web.text,
            citations: web.citations,
            ...(web.searchSuggestions ? { searchSuggestions: web.searchSuggestions } : {}),
          };
        } else {
          const wantsGold = /\b(?:vang|pnj|sjc|btmc)\b/.test(fold(`${params.question} ${subQ}`));
          const market = wantsGold ? await collectLiveMarket(params.marketProvider, true, []) : null;
          if (market?.summaries.length) {
            for (const s of market.summaries) {
              if (!liveMarketQuotes.some((x) => x.label === s.label && x.at === s.at)) liveMarketQuotes.push(s);
            }
            summary = 'Google Search tạm chưa dùng được; lấy bảng giá vàng trực tiếp.';
            outputPayload = { available: false, liveMarketQuotes: market.summaries, warnings: market.warnings };
          } else {
            summary = 'Không lấy được kết quả Search trực tiếp.';
            outputPayload = { available: false };
          }
        }
      } else if (name === 'simulate_plan_aim') {
        const sim = computeGoalRoadmapAndWorkbook(params.question, params.factsPayload, params.clockIso, {
          goalName: typeof args.goalName === 'string' ? args.goalName : undefined,
          targetVnd: Number(args.targetVnd) > 0 ? Number(args.targetVnd) : undefined,
          horizonMonths: Number(args.horizonMonths) > 0 ? Number(args.horizonMonths) : undefined,
        });
        goalRoadmap = sim.roadmap;
        workbookPreview = sim.workbook;
        evaluatedPreview = sim.evaluated;
        title = 'Mô phỏng lộ trình Plan & Aim';
        summary = `${sim.roadmap.goalName}: cần góp ${fmtVnd(sim.roadmap.requiredMonthlySavingVnd)}/tháng.`;
        outputPayload = {
          goalName: sim.roadmap.goalName,
          targetVnd: sim.roadmap.targetVnd,
          horizonMonths: sim.roadmap.horizonMonths,
          requiredMonthlySavingVnd: sim.roadmap.requiredMonthlySavingVnd,
          actualMonthlySurplusVnd: sim.roadmap.actualMonthlySurplusVnd,
          feasible: sim.roadmap.feasible,
        };
      } else if (name === 'propose_ledger_action') {
        const actionName = String(args.action ?? 'add_transaction') as AiToolName;
        const proposal = buildProposalFromActionArgs(actionName, args, params.question, params.factsPayload, params.clockIso);
        title = `Đề xuất ${actionName} (chờ user xác nhận)`;
        if (isNeedInput(proposal)) {
          summary = proposal.prompt;
          outputPayload = { ...proposal, queuedForUserConfirmation: false };
        } else if (proposal) {
          toolCalls.push(proposal);
          summary = `Đã dựng thẻ preview ${proposal.name} (requiresConfirmation=true).`;
          outputPayload = { queuedForUserConfirmation: true, proposalTitle: proposal.title, requiresConfirmation: true };
        } else {
          summary = 'Không tìm thấy đối tượng phù hợp để đề xuất.';
          outputPayload = { queuedForUserConfirmation: false };
        }
      } else if (name === 'parse_attached_screenshot') {
        const att = params.attachments?.[0];
        const rows = att?.rows ?? [];
        const primaryAcc = resolvePrimaryAccount(params.factsPayload);
        const today = (params.clockIso || new Date().toISOString()).slice(0, 10);
        rows.slice(0, 5).forEach((r, idx) => {
          const amt = Number(r.amount ?? 0);
          if (amt > 0) {
            toolCalls.push({
              id: `ocr-react-${Date.now()}-${idx}`,
              name: 'add_transaction',
              title: `OCR #${idx + 1}: ${fmtVnd(amt)}`,
              summary: `${String(r.description ?? 'Giao dịch OCR')}`,
              requiresConfirmation: true,
              args: {
                accountId: primaryAcc?.id ?? '',
                kind: r.kind === 'income' ? 'income' : 'expense',
                amountVnd: amt,
                category: String(r.category ?? 'Khác'),
                description: String(r.description ?? 'Giao dịch OCR').slice(0, 120),
                date: String(r.date ?? today),
              },
              impactPreview: [{ label: 'Số tiền', value: fmtVnd(amt), tone: 'info' }],
            });
          }
        });
        title = 'Đọc giao dịch từ ảnh hóa đơn đính kèm';
        summary = `Trích xuất ${rows.length} dòng chờ xác nhận.`;
        outputPayload = { rowCount: rows.length, requiresConfirmation: true };
      } else if (name === 'search_shopping_products') {
        const subQ = String(args.query ?? params.question);
        const cap = Number(args.budgetCapVnd) > 0 ? Number(args.budgetCapVnd) : extractBudgetCapVnd(subQ);
        const perks = await loadWorkspacePaymentPerks(params.tx ?? null, params.workspaceId);
        const resolvedShop = await resolveShoppingOptions(subQ, cap, perks);
        const products = resolvedShop.products;
        groundingSearchSuggestions = mergeSearchSuggestions(groundingSearchSuggestions, resolvedShop.searchSuggestions);
        const picked = products[0];
        const simulation = simulatePurchaseDecision(params.factsPayload, picked, { clockIso: params.clockIso, perks });
        shoppingDecision = {
          query: subQ,
          budgetCapVnd: cap,
          tier: simulation.tier,
          tierLabel: tierDisplayLabel(simulation.tier),
          products,
          selectedProductId: picked.id,
          simulation,
        };
        for (const p of products) {
          if (!citations.some((c) => c.url === p.sourceUrl)) {
            citations.push({ title: `${p.merchantName} · ${p.title}`, url: p.sourceUrl, sourceType: 'web' });
          }
        }
        title = 'Tìm & so sánh sản phẩm Shopping Copilot';
        summary = `${products.length} lựa chọn · Nổi bật ${picked.title} (${fmtVnd(picked.priceVnd)} · Score ${simulation.affordabilityScore}/100).`;
        outputPayload = {
          tier: shoppingDecision.tierLabel,
          selectedProduct: picked.title,
          priceVnd: picked.priceVnd,
          affordabilityScore: simulation.affordabilityScore,
          verdictLabel: simulation.verdictLabel,
          products: products.map((p) => ({ title: p.title, priceVnd: p.priceVnd, merchantName: p.merchantName, signal: p.priceSignal.label })),
        };
      } else if (name === 'evaluate_purchase_affordability') {
        const prodTitle = String(args.title ?? args.itemTitle ?? params.question).trim();
        const priceVnd = parsePositiveAmount(args.priceVnd);
        const category = typeof args.category === 'string' && args.category.trim() ? args.category.trim() : null;
        if (!prodTitle || !priceVnd || !category) {
          const missing: string[] = [];
          if (!prodTitle) missing.push('title');
          if (!priceVnd) missing.push('priceVnd');
          if (!category) missing.push('category');
          const need = buildNeedInput(missing, 'Vui lòng cung cấp tên sản phẩm, giá tiền và danh mục để đánh giá khả năng chi trả.');
          title = 'Thiếu thông tin đánh giá mua sắm';
          summary = need.prompt;
          outputPayload = { ...need };
        } else {
          const perks = await loadWorkspacePaymentPerks(params.tx ?? null, params.workspaceId);
          const sim = simulatePurchaseDecision(
            params.factsPayload,
            { title: prodTitle, priceVnd, category, query: prodTitle },
            { clockIso: params.clockIso, installmentMonths: Number(args.installmentMonths) > 0 ? Number(args.installmentMonths) : undefined, perks },
          );
          const fallbackProducts = buildCuratedShoppingCatalog(`${prodTitle} ${priceVnd}`, priceVnd, perks);
          shoppingDecision = {
            query: prodTitle,
            budgetCapVnd: priceVnd,
            tier: sim.tier,
            tierLabel: tierDisplayLabel(sim.tier),
            products: fallbackProducts,
            selectedProductId: fallbackProducts[0]?.id ?? 'eval',
            simulation: sim,
          };
          title = 'Chấm điểm Affordability Score (0–100)';
          summary = `${prodTitle}: ${sim.affordabilityScore}/100 (${sim.verdictLabel}) · Trễ mục tiêu ~${sim.goalDelayDays} ngày.`;
          outputPayload = {
            affordabilityScore: sim.affordabilityScore,
            verdictLabel: sim.verdictLabel,
            safeToSpendBeforeVnd: sim.safeToSpendBeforeVnd,
            safeToSpendAfterVnd: sim.safeToSpendAfterVnd,
            goalDelayDays: sim.goalDelayDays,
          };
        }
      } else if (name === 'manage_wishlist') {
        const wlTitle = String(args.title ?? '').trim().slice(0, 160);
        const curPrice = parsePositiveAmount(args.currentPriceVnd);
        const wlCategory = typeof args.category === 'string' && args.category.trim() ? args.category.trim().slice(0, 80) : null;
        if (!wlTitle || !curPrice || !wlCategory) {
          const missing: string[] = [];
          if (!wlTitle) missing.push('title');
          if (!curPrice) missing.push('currentPriceVnd');
          if (!wlCategory) missing.push('category');
          const need = buildNeedInput(missing, 'Vui lòng cho biết tên sản phẩm, giá hiện tại và danh mục trước khi lưu Wishlist.');
          title = 'Thiếu thông tin lưu Wishlist';
          summary = need.prompt;
          outputPayload = { ...need, saved: false };
        } else {
          const tgtPrice = parsePositiveAmount(args.targetPriceVnd) ?? Math.round(curPrice * 0.9);
          let saved = false;
          const wishlistReadOnly = params.tx ? await isReadOnlyAiPermission(params.tx, params.workspaceId) : false;
          if (params.tx && !wishlistReadOnly) {
            saved = await safeSubquery(
              params.tx,
              'react_wishlist',
              async () => {
                const wlId = token();
                await params.tx!.query(
                  `INSERT INTO fw_commerce.shopping_watchlist(
                     workspace_id, id, title, tier, category, current_price_vnd, target_price_vnd, source_url, merchant_name, auto_alert_enabled
                   ) VALUES ($1,$2,$3,'tier1_retail',$4,$5,$6,$7,$8,true)`,
                  [
                    params.workspaceId,
                    wlId,
                    wlTitle,
                    wlCategory,
                    curPrice,
                    tgtPrice,
                    String(args.sourceUrl ?? '').slice(0, 400),
                    String(args.merchantName ?? 'TMĐT').slice(0, 120),
                  ],
                );
                await params.tx!.query(
                  `INSERT INTO fw_commerce.wishlist_price_history(workspace_id, id, watchlist_id, observed_price_vnd, source)
                   VALUES ($1,$2,$3,$4,'react_copilot')`,
                  [params.workspaceId, token(), wlId, curPrice],
                );
                return true;
              },
              false,
            );
          }
          title = 'Lưu sản phẩm vào Wishlist canh giá';
          summary = `${wlTitle} · Mục tiêu ${fmtVnd(tgtPrice)}${saved ? ' (Đã lưu DB)' : ''}`;
          outputPayload = { saved, title: wlTitle, currentPriceVnd: curPrice, targetPriceVnd: tgtPrice };
        }
      } else if (name === 'semantic_search_memory') {
        const subQ = sanitizePiiForLlm(String(args.query ?? params.sanitizedQuestion), params.sensitiveList).sanitized;
        const mem = await hybridRetrieveMemory({
          tx: params.tx,
          workspaceId: params.workspaceId,
          factsPayload: params.factsPayload,
          query: subQ,
          sensitiveNames: params.sensitiveList,
          topK: typeof args.topK === 'number' ? Number(args.topK) : 10,
        });
        ragEvidence = {
          kind: 'personal_memory',
          embeddingEngine: mem.embeddingEngine,
          redactedPiiCount: mem.redactedPiiCount,
          memorySearch: mem,
        };
        title = 'Tìm kiếm ký ức chi tiêu 3-Way Hybrid RAG';
        summary = `Khớp ${mem.aggregation.matchCount} khoản (Tổng ${fmtVnd(mem.aggregation.totalAmountVnd)}).`;
        outputPayload = {
          matchCount: mem.aggregation.matchCount,
          totalAmountVnd: mem.aggregation.totalAmountVnd,
          topItem: mem.aggregation.topItem,
          hits: mem.hits.slice(0, 6),
        };
      } else if (name === 'search_knowledge_base') {
        const subQ = String(args.query ?? params.sanitizedQuestion);
        const kbHits = await searchKnowledgeBase(subQ, { tx: params.tx, topK: 3 });
        for (const kb of kbHits) {
          const url = `knowledge://${kb.docId}#${kb.chunkIndex}`;
          if (!citations.some((c) => c.url === url)) {
            citations.push({
              title: `[Tri thức FinWeave] ${kb.title} — ${kb.sectionTitle}`,
              url,
              sourceType: 'knowledge_base',
              docId: kb.docId,
              effectiveDate: kb.effectiveDate,
              snippet: kb.contentText.slice(0, 220),
            });
          }
        }
        ragEvidence = {
          kind: 'knowledge_base',
          embeddingEngine: 'vn-ngram-concept-768d',
          redactedPiiCount: params.pii.redactedCount,
          knowledgeHits: kbHits,
        };
        title = 'Tra cứu Kho tri thức Tài chính Chuẩn VN';
        summary = `Tìm thấy ${kbHits.length} trích đoạn chuẩn nội bộ.`;
        outputPayload = {
          hits: kbHits.map((k) => ({
            docId: k.docId,
            title: k.title,
            sectionTitle: k.sectionTitle,
            effectiveDate: k.effectiveDate,
            excerpt: k.contentText.slice(0, 320),
          })),
        };
      } else if (name === 'forecast_financial_radar') {
        const radar = await computeFinancialForecastRadar(params.factsPayload, {
          tx: params.tx,
          workspaceId: params.workspaceId,
          clockIso: params.clockIso,
        });
        forecastRadar = radar;
        title = 'Radar 7 Mô hình Dự báo Tài chính Chủ động';
        summary = `Runway ${radar.runway.runwayDays} ngày (${radar.runway.zeroBalanceDate}), ${radar.recurringBills.upcoming30d.length} hóa đơn sắp tới.`;
        outputPayload = {
          safeToSpendVnd: radar.cashflowForecast.safeToSpendVnd,
          runwayDays: radar.runway.runwayDays,
          upcomingBills: radar.recurringBills.upcoming30d.length,
          priceCreepCount: radar.recurringBills.priceCreepAlerts.length,
          repurchaseCount: radar.repurchaseAlerts.length,
        };
      } else if (name === 'prepare_bill_or_checkout') {
        const merchantCanonical = typeof args.merchantCanonical === 'string' ? args.merchantCanonical.trim().slice(0, 120) : '';
        const amountVnd = parsePositiveAmount(args.amountVnd);
        const category = typeof args.category === 'string' && args.category.trim() ? args.category.trim() : null;
        if (!merchantCanonical || !amountVnd || !category) {
          const missing: string[] = [];
          if (!merchantCanonical) missing.push('merchantCanonical');
          if (!amountVnd) missing.push('amountVnd');
          if (!category) missing.push('category');
          const need = buildNeedInput(missing, 'Vui lòng cung cấp đơn vị nhận thanh toán, số tiền và danh mục.');
          title = 'Thiếu thông tin thanh toán hóa đơn';
          summary = need.prompt;
          outputPayload = { ...need };
        } else {
          const readOnly = params.tx ? await isReadOnlyAiPermission(params.tx, params.workspaceId) : false;
          const pi = await agentPaymentIntent(readOnly, {
                tx: params.tx,
                workspaceId: params.workspaceId,
                merchantCanonical,
                amountVnd,
                category,
              });
          paymentIntent = pi;
          title = 'Chuẩn bị One-Time Token & VietQR Ví Ủy Quyền AI';
          summary = pi.allowed && pi.intent ? `Phát hành ${pi.intent.billCode} (${fmtVnd(pi.intent.amountVnd)})` : `Bị chặn: ${pi.blockCode}`;
          outputPayload = pi as unknown as Record<string, unknown>;
        }
      } else if (name === 'manage_debts_shared_funds') {
        const action = String(args.action ?? 'list');
        if (action === 'create') {
          const counterparty = typeof args.counterparty === 'string' ? args.counterparty.trim() : '';
          const amountVnd = parsePositiveAmount(args.amountVnd);
          if (!counterparty || !amountVnd) {
            const missing: string[] = [];
            if (!counterparty) missing.push('counterparty');
            if (!amountVnd) missing.push('amountVnd');
            const need = buildNeedInput(missing, 'Vui lòng cho biết tên đối tác/quỹ và số tiền cần ghi sổ.');
            title = 'Thiếu thông tin Sổ nợ / Quỹ nhóm';
            summary = need.prompt;
            outputPayload = { ...need, queuedForUserConfirmation: false };
          } else {
            toolCalls.push({
              id: `debt-${Date.now()}`,
              name: 'manage_debts_shared_funds',
              title: `Ghi sổ nợ/quỹ: ${counterparty} (${fmtVnd(amountVnd)})`,
              summary: `Lưu vào Sổ nợ & Quỹ nhóm (${String(args.kind ?? 'lent')})`,
              requiresConfirmation: true,
              args: {
                action: 'create',
                kind: String(args.kind ?? 'lent'),
                counterparty,
                amountVnd,
                dueDate: parseIsoDateOrNull(args.dueDate) ?? '',
                note: String(args.note ?? ''),
              },
              impactPreview: [
                { label: 'Đối tác / Quỹ', value: counterparty, tone: 'info' },
                { label: 'Số tiền', value: fmtVnd(amountVnd), tone: 'warning' },
              ],
            });
            title = 'Đề xuất ghi Sổ nợ / Quỹ nhóm';
            summary = `Chờ xác nhận ghi ${counterparty} · ${fmtVnd(amountVnd)}`;
            outputPayload = { queuedForUserConfirmation: true };
          }
        } else {
          const rows = params.tx
            ? await safeSubquery(
                params.tx,
                'react_debts_list',
                async () =>
                  (
                    await params.tx!.query(
                      `SELECT id, kind, counterparty, amount_vnd, due_date, status, note FROM fw_commerce.debts_and_shared_funds WHERE workspace_id = $1 ORDER BY updated_at DESC LIMIT 20`,
                      [params.workspaceId],
                    )
                  ).rows,
                [],
              )
            : [];
          title = 'Tra cứu Sổ nợ & Quỹ nhóm';
          summary = `Tìm thấy ${rows.length} khoản trong Sổ nợ & Quỹ nhóm.`;
          outputPayload = { items: rows };
        }
      } else if (name === 'manage_automation_rules') {
        const action = String(args.action ?? 'list');
        if (action === 'create') {
          const ruleName = typeof args.name === 'string' ? args.name.trim() : '';
          const percentOrAmount = parsePositiveNumber(args.percentOrAmount);
          if (!ruleName || !percentOrAmount) {
            const missing: string[] = [];
            if (!ruleName) missing.push('name');
            if (!percentOrAmount) missing.push('percentOrAmount');
            const need = buildNeedInput(missing, 'Vui lòng nêu tên quy tắc và tỷ lệ (%) hoặc số tiền áp dụng.');
            title = 'Thiếu thông tin Quy tắc Tự động hóa';
            summary = need.prompt;
            outputPayload = { ...need, queuedForUserConfirmation: false };
          } else {
            toolCalls.push({
              id: `rule-${Date.now()}`,
              name: 'manage_automation_rules',
              title: `Tạo quy tắc tự động: ${ruleName}`,
              summary: `Loại: ${String(args.ruleType ?? 'auto_save')}`,
              requiresConfirmation: true,
              args: {
                action: 'create',
                ruleType: String(args.ruleType ?? 'auto_save'),
                name: ruleName,
                triggerKeyword: String(args.triggerKeyword ?? 'Lương'),
                percentOrAmount,
              },
              impactPreview: [
                { label: 'Quy tắc', value: ruleName, tone: 'positive' },
                { label: 'Loại', value: String(args.ruleType ?? 'auto_save'), tone: 'info' },
              ],
            });
            title = 'Đề xuất Quy tắc Tự động hóa';
            summary = `Chờ xác nhận bật quy tắc "${ruleName}"`;
            outputPayload = { queuedForUserConfirmation: true };
          }
        } else {
          const rows = params.tx
            ? await safeSubquery(
                params.tx,
                'react_rules_list',
                async () =>
                  (
                    await params.tx!.query(
                      `SELECT id, rule_type, name, config, enabled FROM fw_commerce.automation_rules WHERE workspace_id = $1 ORDER BY updated_at DESC LIMIT 20`,
                      [params.workspaceId],
                    )
                  ).rows,
                [],
              )
            : [];
          title = 'Tra cứu Quy tắc Tự động hóa';
          summary = `Đang có ${rows.length} quy tắc tự động hóa.`;
          outputPayload = { items: rows };
        }
      }

      reasoningSteps.push({
        stepNo: reasoningSteps.length + 1,
        toolName: name,
        title,
        thought: `Gọi tool ${name} với tham số đã ẩn danh.`,
        inputSummary: sanitizePiiForLlm(JSON.stringify(args), params.sensitiveList).sanitized.slice(0, 140),
        outputSummary: summary.slice(0, 180),
        status: 'done',
      });
      responseParts.push({ functionResponse: { name, response: outputPayload } }); toolPayloads.push(outputPayload);
    }

    contents.push({ role: 'user', parts: responseParts });
  }

  return null;
}

async function runOfflineMultiToolComposition(params: {
  tx?: Tx | null;
  workspaceId: string;
  turnId: string;
  clockIso: string;
  question: string;
  effectiveQuestion: string;
  resolvedContext: { isFollowUp: boolean; priorTopic: string; isMultiTurnIdleCompare: boolean };
  factsPayload: any;
  pii: { redactedCount: number; redactedTypes: string[] };
  baseGuardrailStep: ReasoningStep;
  allowGemini?: boolean;
  webSearchFetcher?: typeof fetch;
  marketProvider: { goldQuote: typeof goldQuote; stockQuotes: typeof stockQuotes };
}): Promise<AiAgentResponse> {
  const { tx, workspaceId, clockIso, question, factsPayload, pii } = params;
  const q = fold(question);
  const sqlResult = tx
    ? await runTextToSqlQuery(tx, workspaceId, factsPayload, 'tóm tắt thu nhập chi tiêu tháng này', clockIso)
    : executeQueryOnFacts(factsPayload, 'tóm tắt thu nhập chi tiêu tháng này', clockIso);

  const balances = computeAccountBalancesFromFacts(factsPayload);
  const matchedAccount = balances.accounts.find((a) => q.includes(fold(a.name)));
  const targetAccountName = matchedAccount ? matchedAccount.name : 'toàn bộ tài khoản';
  const targetCashVnd = matchedAccount ? matchedAccount.balanceVnd : balances.totalCashVnd;
  const reserve3MonthsVnd = balances.avgMonthlyExpenseVnd * 3;
  const idleCashVnd = Math.max(0, targetCashVnd - reserve3MonthsVnd);

  const wantsGold = /\b(?:vang|pnj|btmc|chi\s*vang)\b/.test(q);
  const market = await collectLiveMarket(params.marketProvider, wantsGold, []);
  const goldItem = market.summaries.find((m) => m.unit === 'chi');

  let webSummary = '';
  const citations: AiCitation[] = [];
  let groundingSearchSuggestions: GroundingSearchSuggestions | undefined;
  if (
    params.allowGemini !== false &&
    process.env.GEMINI_API_KEY?.trim() &&
    params.resolvedContext.priorTopic &&
    /\b(?:nvidia|nvda|amd|apple|co\s*phieu|vang)\b/.test(fold(`${question} ${params.resolvedContext.priorTopic}`))
  ) {
    const web = await callGeminiWithWebSearch({
      sanitizedQuestion: sanitizePiiForLlm(params.effectiveQuestion, []).sanitized,
      clockIso,
      personalContextSummary: `${sqlResult.summary}\nTiền khả dụng (${targetAccountName}): ${fmtVnd(targetCashVnd)}, quỹ dự phòng 3 tháng: ${fmtVnd(reserve3MonthsVnd)}.`,
      fetcher: params.webSearchFetcher,
    });
    if (web) {
      webSummary = web.text;
      citations.push(...web.citations);
      groundingSearchSuggestions = mergeSearchSuggestions(groundingSearchSuggestions, web.searchSuggestions);
    }
  }

  const lines: string[] = [];
  if (params.resolvedContext.priorTopic) {
    lines.push(`Tiếp nối ngữ cảnh ${params.resolvedContext.priorTopic} từ lượt trước:`);
  }
  lines.push(
    `• Số dư ${targetAccountName}: ${fmtVnd(targetCashVnd)} (${sqlResult.summary}).`,
    `• Ngưỡng dự phòng 3 tháng chi tiêu trung bình (${fmtVnd(balances.avgMonthlyExpenseVnd)}/tháng): ${fmtVnd(reserve3MonthsVnd)} → tiền nhàn rỗi vượt dự phòng ước tính ${fmtVnd(idleCashVnd)}.`,
  );

  if (wantsGold) {
    if (goldItem) {
      const unitPrice = Number(goldItem.sell || goldItem.price);
      const afterBuyCash = targetCashVnd - unitPrice;
      const keepsReserve = afterBuyCash >= reserve3MonthsVnd;
      lines.push(
        `• Giá vàng live (${goldItem.label}): mua vào ${fmtVnd(Number(goldItem.price))}/chỉ${goldItem.sell ? `, bán ra ${fmtVnd(Number(goldItem.sell))}/chỉ` : ''}.`,
        `• Nếu mua thêm 1 chỉ theo giá bán ${fmtVnd(unitPrice)}: tiền còn lại trong ${targetAccountName} là ${fmtVnd(afterBuyCash)} — ${
          keepsReserve
            ? `VẪN ĐỦ giữ quỹ dự phòng 3 tháng (dư thêm ${fmtVnd(afterBuyCash - reserve3MonthsVnd)}).`
            : `CHƯA ĐỦ giữ trọn quỹ dự phòng 3 tháng (thiếu ${fmtVnd(reserve3MonthsVnd - afterBuyCash)} so với mức ${fmtVnd(reserve3MonthsVnd)}).`
        }`,
      );
      if (goldItem.url && !citations.some((c) => c.url === goldItem.url)) {
        citations.push({ title: goldItem.label, url: goldItem.url });
      }
    } else {
      lines.push(
        '• Hiện chưa lấy được bảng giá vàng PNJ trực tuyến nên hệ thống giữ nguyên số liệu sổ cái cá nhân và không tự bịa giá vàng.',
      );
    }
  } else if (webSummary) {
    lines.push(webSummary);
  } else if (/\bamd|nvidia|nvda\b/.test(q)) {
    lines.push(
      '• Hiện ở chế độ ngoại tuyến nên chưa tải tin thị trường mới nhất về hiệu năng/định giá giữa các mã bán dẫn (không tự bịa giá cổ phiếu); bạn chỉ nên cân nhắc tài sản rủi ro bằng phần tiền nhàn rỗi sau khi giữ đủ quỹ dự phòng.',
    );
  }

  lines.push('Lưu ý: Phân tích chỉ mang tính tham khảo định lượng trên sổ cái, không phải khuyến nghị mua/bán hay cam kết lợi nhuận.');
  const checkedOut = validateOutputGuardrails(lines.join('\n'));

  const reasoningSteps: ReasoningStep[] = [
    params.baseGuardrailStep,
    {
      stepNo: 2,
      toolName: 'query_personal_ledger_sql',
      title: 'Truy vấn SQL dòng tiền tháng',
      thought: 'Tính thu nhập, chi tiêu tháng hiện tại để xác định chi tiêu bình quân & quỹ dự phòng.',
      inputSummary: 'tóm tắt thu nhập chi tiêu tháng này',
      outputSummary: sqlResult.summary,
      status: 'done',
    },
    {
      stepNo: 3,
      toolName: 'get_portfolio_and_live_market',
      title: 'Đối chiếu số dư ví & bảng giá live',
      thought: `Đọc số dư thật của ${targetAccountName} và giá thị trường${wantsGold ? ' vàng PNJ' : ''}.`,
      inputSummary: targetAccountName,
      outputSummary: `Số dư ${fmtVnd(targetCashVnd)} · Tiền nhàn rỗi ${fmtVnd(idleCashVnd)}${goldItem ? ` · Giá 1 chỉ ${fmtVnd(Number(goldItem.sell || goldItem.price))}` : ''}`,
      status: 'done',
    },
  ];
  if (webSummary) {
    reasoningSteps.push({
      stepNo: 4,
      toolName: 'search_financial_web',
      title: 'Tra cứu thông tin thị trường qua Google Search',
      thought: `Tra cứu ngữ cảnh ${params.resolvedContext.priorTopic} theo lượt trước.`,
      inputSummary: question.slice(0, 120),
      outputSummary: `${citations.length} nguồn trích dẫn`,
      status: 'done',
    });
  }

  const toolsUsed = reasoningSteps.map((s) => s.toolName!).filter((t) => t !== 'input_guardrail');
  return {
    mode: 'react_agent',
    turnId: params.turnId,
    conclusion: `${targetAccountName}: còn ${fmtVnd(targetCashVnd)} (nhàn rỗi ~${fmtVnd(idleCashVnd)})`,
    narrative: checkedOut.text,
    model: 'FinWeave Multi-Tool ReAct Orchestrator',
    piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
    outputVerified: checkedOut.verified,
    sqlResult,
    liveMarketQuotes: market.summaries,
    citations,
    ...(groundingSearchSuggestions ? { groundingSearchSuggestions } : {}),
    reasoningSteps,
    toolsUsed,
    toolCalls: [],
    suggestedFollowUps: [
      'Lập kế hoạch quỹ dự phòng 6 tháng chi tiêu',
      'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?',
    ],
  };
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
  webSearchFetcher?: typeof fetch;
  reactFetcher?: typeof fetch;
  conversationId?: string;
  history?: ChatHistoryTurn[];
  selectedContext?: AiAgentSelectedContext;
  editStep?: AiStepEditRequest;
  marketProvider?: {
    goldQuote: typeof goldQuote;
    stockQuotes: typeof stockQuotes;
  };
  attachments?: { fileName?: string; engine?: string; rows?: Record<string, unknown>[] }[];
}): Promise<AiAgentResponse> {
  const { tx, workspaceId, actorId, clockIso, question, factsPayload } = params;
  const turnId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  // AI permission tier is enforced on every write-capable path (chat, ReAct, tool execution).
  const aiReadOnly = tx ? await isReadOnlyAiPermission(tx, workspaceId) : false;

  // 1. Security, Tenant Isolation & Risk Compliance Guardrails
  const guardrail = checkInputGuardrails(question, { actorId, workspaceId });
  const accNames = (factsPayload?.accounts ?? []).map((a: any) => String(a.payload?.name ?? a.name ?? '')).filter(Boolean);
  const sensitiveList = [...(params.sensitiveNames ?? []), ...accNames];
  const pii = sanitizePiiForLlm(question, sensitiveList);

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
          title: 'Kiểm tra quyền & an toàn đầu vào',
          thought: 'Kiểm tra vi phạm vượt quyền workspace, SQL injection và rủi ro đầu tư.',
          inputSummary: pii.sanitized.slice(0, 140),
          outputSummary: `${guardrail.code ?? 'BLOCKED'}: Đã chặn an toàn.`,
          status: 'done',
        },
      ],
      toolsUsed: ['input_guardrail'],
      toolCalls: [],
      suggestedFollowUps: guardrail.safeAlternatives ?? [],
    };
  }

  const history = Array.isArray(params.history) ? params.history.slice(-8) : [];
  const marketProvider = params.marketProvider ?? { goldQuote, stockQuotes };
  const parsedEdit = params.editStep ?? parseStepEditIntent(question);
  const baseGuardrailStep: ReasoningStep = {
    stepNo: 1,
    toolName: 'input_guardrail',
    title: 'Guardrail & Ẩn danh PII',
    thought: `Kiểm tra phân quyền workspace và ẩn danh ${pii.redactedCount} trường nhạy cảm trước khi phân tích.`,
    inputSummary: pii.sanitized.slice(0, 140),
    outputSummary: guardrail.advisoryMode === 'balanced_market_analysis' ? 'Hợp lệ · Chế độ phân tích 2 chiều' : 'Hợp lệ',
    status: 'done',
  };

  // 1b. Interactive CoT: Recompute from Step i (via UI "Chỉnh bước này" button or chat prompt "Sửa bước i...")
  if (parsedEdit) {
    const stepNo = parsedEdit.stepNo;
    const instruction = parsedEdit.instruction;
    const baseQuestion =
      (params.editStep?.baseQuestion && params.editStep.baseQuestion.trim()) ||
      [...history].reverse().find((h) => h.role === 'user' && !parseStepEditIntent(h.content))?.content ||
      question;
    const priorSteps = (params.editStep?.priorSteps ?? []).filter((s) => s.stepNo < stepNo);
    const mergedText = `${baseQuestion} ${instruction}`.trim();
    const isSqlInstruction = /\b(?:chi\s*tieu|an\s*uong|ca\s*phe|so\s*sanh|giao\s*dich|chuyen\s*tien|ngan\s*sach|sql)\b/.test(
      fold(instruction),
    );
    const isGoalContext =
      !isSqlInstruction &&
      (/\b(?:mua\s*nha|mua\s*xe|tra\s*no|tat\s*toan|du\s*phong|khan\s*cap|lap\s*ke\s*hoach|plan\s*&?\s*aim)\b/.test(
        fold(baseQuestion),
      ) ||
        /\b(?:nam|thang|thu\s*nhap|muc\s*tieu)\b/.test(fold(instruction)));

    const isShoppingContext =
      !isSqlInstruction &&
      !isGoalContext &&
      (isShoppingDecisionQuery(baseQuestion) || extractBudgetCapVnd(instruction, { strict: true }) !== null);

    if (isShoppingContext) {
      const budgetCapVnd = extractBudgetCapVnd(instruction) ?? extractBudgetCapVnd(baseQuestion);
      const customPerks = await loadWorkspacePaymentPerks(tx ?? null, workspaceId);
      const res = buildBackendShoppingResponse({
        turnId,
        query: baseQuestion,
        budgetCapVnd,
        factsPayload,
        clockIso,
        pii,
        customPerks,
        baseGuardrailStep,
        edit: { stepNo, instruction, priorSteps },
      });
      return res;
    }

    if (isGoalContext) {
      const overrides = parseGoalEditOverrides(instruction);
      const sim = computeGoalRoadmapAndWorkbook(baseQuestion, factsPayload, clockIso, overrides);
      const r = sim.roadmap;
      const proposal = buildPlanAimToolProposal(factsPayload, clockIso, sim);
      const steps: ReasoningStep[] = [
        ...(priorSteps.length
          ? priorSteps
          : [
              baseGuardrailStep,
              {
                stepNo: 2,
                toolName: 'query_personal_ledger_sql',
                title: 'Đọc dòng tiền & số dư thực tế',
                thought: 'Lấy thu nhập và chi tiêu thực tế từ sổ cái làm nền mô phỏng.',
                inputSummary: baseQuestion.slice(0, 120),
                outputSummary: `Thu ${fmtVnd(r.monthlyIncomeActualVnd)}/tháng · Chi ${fmtVnd(r.monthlyExpenseActualVnd)}/tháng`,
                editableHint: 'Lương 40 triệu/tháng, giảm chi 10%',
                status: 'done' as const,
              },
            ]),
      ].filter((s) => s.stepNo < Math.max(stepNo, 3));

      if (stepNo <= 3) {
        steps.push({
          stepNo: 3,
          toolName: 'simulate_plan_aim',
          title: 'Mô phỏng mục tiêu & công thức PMT (Đã chỉnh)',
          thought: `Áp dụng chỉnh sửa Bước ${stepNo}: "${instruction}" trên mục tiêu ${fmtVnd(r.targetVnd)}.`,
          inputSummary: instruction.slice(0, 140),
          outputSummary: `Kỳ hạn mới ${r.horizonMonths} tháng · Thu nhập ${fmtVnd(r.monthlyIncomeActualVnd)}/tháng · Cần góp ${fmtVnd(r.requiredMonthlySavingVnd)}/tháng`,
          editableHint: instruction,
          status: 'edited',
        });
      }
      steps.push({
        stepNo: steps.length + 1,
        toolName: 'propose_ledger_action',
        title: 'Cập nhật thẻ Plan & Aim 3 Sheets',
        thought: 'Dựng lại Goal, PlanItem và Bảng tính Plan & Aim theo tham số vừa sửa.',
        inputSummary: r.goalName,
        outputSummary: r.feasible ? `Khả thi (dư ${fmtVnd(r.actualMonthlySurplusVnd)}/tháng)` : `Thiếu ${fmtVnd(r.shortfallPerMonthVnd)}/tháng`,
        status: 'done',
      });

      const checkedOut = validateOutputGuardrails(
        `Đã tính lại từ Bước ${stepNo} (giữ nguyên mục tiêu ${r.goalName} ${fmtVnd(r.targetVnd)}): kỳ hạn ${r.horizonMonths} tháng, thu nhập cơ sở ${fmtVnd(r.monthlyIncomeActualVnd)}/tháng, cần góp ${fmtVnd(r.requiredMonthlySavingVnd)}/tháng (${r.feasible ? 'KHẢ THI' : `thiếu ${fmtVnd(r.shortfallPerMonthVnd)}/tháng`}).`,
      );
      return {
        mode: 'goal_planning',
        turnId,
        conclusion: `${r.goalName} — ${r.horizonMonths} tháng · Cần góp ${fmtVnd(r.requiredMonthlySavingVnd)}/tháng`,
        narrative: checkedOut.text,
        model: 'FinWeave Interactive CoT + Goal Simulator',
        piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        outputVerified: checkedOut.verified,
        goalRoadmap: r,
        workbookPreview: sim.workbook,
        evaluatedPreview: sim.evaluated,
        reasoningSteps: steps,
        thinkingMeta: { mode: 'interleaved_thinking', budgetTokens: 2048, recomputedFromStep: stepNo },
        toolsUsed: ['query_personal_ledger_sql', 'simulate_plan_aim', 'propose_ledger_action'],
        toolCalls: [proposal],
        suggestedFollowUps: ['Ở bước 3 đổi thành 4 năm và thu nhập 60 triệu/tháng'],
      };
    }

    const sqlTargetQuestion = /\b(?:thang\s+\d+|ca\s*phe|an\s*uong|sieu\s*thi|#|chuyen)\b/.test(fold(instruction))
      ? instruction
      : mergedText;
    const sqlRes = tx
      ? await runTextToSqlQuery(tx, workspaceId, factsPayload, sqlTargetQuestion, clockIso)
      : executeQueryOnFacts(factsPayload, sqlTargetQuestion, clockIso);
    const steps: ReasoningStep[] = [
      ...(priorSteps.length ? priorSteps.filter((s) => s.stepNo < stepNo) : [baseGuardrailStep]),
      {
        stepNo,
        toolName: 'query_personal_ledger_sql',
        title: 'Truy vấn SQL sổ cái (Đã chỉnh bước)',
        thought: `Chạy lại truy vấn theo chỉ dẫn: "${instruction}".`,
        inputSummary: sqlTargetQuestion.slice(0, 140),
        outputSummary: sqlRes.summary,
        editableHint: instruction,
        status: 'edited',
      },
    ];
    const checkedOut = validateOutputGuardrails(
      `Đã tính lại từ Bước ${stepNo}: ${sqlRes.summary}`,
    );
    return {
      mode: 'text_to_sql',
      turnId,
      conclusion: sqlRes.summary,
      narrative: checkedOut.text,
      model: 'FinWeave Interactive CoT + Text-to-SQL',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: checkedOut.verified,
      sqlResult: sqlRes,
      reasoningSteps: steps,
      thinkingMeta: { mode: 'interleaved_thinking', budgetTokens: 2048, recomputedFromStep: stepNo },
      toolsUsed: ['query_personal_ledger_sql'],
      toolCalls: [],
      suggestedFollowUps: ['Sửa bước 2 so sánh chi tiêu cà phê tháng này với tháng trước'],
    };
  }

  const resolvedContext = resolveMultiTurnQuestion(question, history);
  const effectiveQuestion = resolvedContext.enrichedQuestion;

  if (isShoppingDecisionQuery(effectiveQuestion)) {
    const compound = splitSpendingAndShopping(effectiveQuestion);
    const shoppingQuery = compound?.shopping ?? effectiveQuestion;
    const budgetCapVnd = extractBudgetCapVnd(shoppingQuery);
    const customPerks = await loadWorkspacePaymentPerks(tx ?? null, workspaceId);
    const resolved = await resolveShoppingOptions(shoppingQuery, budgetCapVnd, customPerks, params.allowGemini !== false);
    const shoppingRes = buildBackendShoppingResponse({
      turnId,
      query: shoppingQuery,
      budgetCapVnd,
      factsPayload,
      clockIso,
      pii,
      customPerks,
      baseGuardrailStep,
      products: resolved.products,
    });
    if (resolved.grounded) {
      shoppingRes.model = `${shoppingRes.model} + Google Search`;
      if (resolved.searchSuggestions) {
        shoppingRes.groundingSearchSuggestions = resolved.searchSuggestions;
      }
    }
    if (!compound) return shoppingRes;
    // Compound question: answer the spending clause from the ledger first, then the shopping clause.
    const spendRes = tx
      ? await runTextToSqlQuery(tx, workspaceId, factsPayload, compound.spending, clockIso)
      : executeQueryOnFacts(factsPayload, compound.spending, clockIso);
    const spendSummary = sanitizePiiForLlm(spendRes.summary, sensitiveList).sanitized;
    const shopSteps = shoppingRes.reasoningSteps ?? [];
    return {
      ...shoppingRes,
      conclusion: `${spendSummary} ${shoppingRes.conclusion}`.trim(),
      narrative: `${spendSummary}\n\n${shoppingRes.narrative}`,
      sqlResult: spendRes,
      reasoningSteps: [
        ...shopSteps.slice(0, 1),
        {
          stepNo: 2,
          toolName: 'query_personal_ledger_sql',
          title: 'Tra sổ cái cho vế chi tiêu',
          thought: 'Câu hỏi có hai ý: trả lời phần chi tiêu từ sổ cái trước, rồi mới tư vấn mua sắm.',
          inputSummary: compound.spending.slice(0, 120),
          outputSummary: spendSummary.slice(0, 160),
          status: 'done',
        },
        ...shopSteps.slice(1).map((st, i) => ({ ...st, stepNo: i + 3 })),
      ],
      toolsUsed: ['query_personal_ledger_sql', ...(shoppingRes.toolsUsed ?? [])],
    };
  }

  if (isKnowledgeRagQuery(effectiveQuestion)) {
    const kbHits = await searchKnowledgeBase(effectiveQuestion, { tx, topK: 3 });
    const aprParams = extractInstallmentAprParams(effectiveQuestion);
    const pitParams = extractPersonalIncomeTaxParams(effectiveQuestion);
    const citations: AiCitation[] = kbHits.map((k) => ({
      title: `[Tri thức FinWeave] ${k.title} — ${k.sectionTitle}`,
      url: `knowledge://${k.docId}#${k.chunkIndex}`,
      sourceType: 'knowledge_base',
      docId: k.docId,
      effectiveDate: k.effectiveDate,
      snippet: k.contentText.slice(0, 240),
    }));

    let groundingSearchSuggestions: GroundingSearchSuggestions | undefined;
    if (params.allowGemini !== false && process.env.GEMINI_API_KEY?.trim() && params.webSearchFetcher) {
      const web = await callGeminiWithWebSearch({
        sanitizedQuestion: pii.sanitized,
        clockIso,
        personalContextSummary: kbHits.map((k) => k.title).join('; '),
        fetcher: params.webSearchFetcher,
      });
      if (web?.citations?.length) {
        for (const c of web.citations) {
          citations.push({ ...c, sourceType: 'web' });
        }
      }
      groundingSearchSuggestions = mergeSearchSuggestions(groundingSearchSuggestions, web?.searchSuggestions);
    }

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
      conclusion = top
        ? `Theo tài liệu [Tri thức FinWeave] "${top.title}": ${top.contentText.split('\n').slice(1, 4).join(' ')}`
        : 'Chưa tìm thấy mục tri thức khớp trực tiếp câu hỏi trong kho nội bộ.';
    }

    const sourceTags = kbHits.map((k) => `[Tri thức FinWeave: ${k.docId}]`).join(', ');
    const narrative = [conclusion, ...detailLines, `Nguồn tham chiếu: ${sourceTags}.`].join('\n');
    const checkedOut = validateOutputGuardrails(narrative);
    const ragEvidence: RagEvidencePayload = {
      kind: 'knowledge_base',
      embeddingEngine: 'vn-ngram-concept-768d',
      redactedPiiCount: pii.redactedCount,
      knowledgeHits: kbHits,
      computedCalculator,
    };

    return {
      mode: 'rag_knowledge',
      turnId,
      conclusion,
      narrative: checkedOut.text,
      model: 'FinWeave Hybrid Knowledge RAG + Deterministic Math',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: checkedOut.verified,
      citations,
      ...(groundingSearchSuggestions ? { groundingSearchSuggestions } : {}),
      ragEvidence,
      reasoningSteps: [
        baseGuardrailStep,
        {
          stepNo: 2,
          toolName: 'search_knowledge_base',
          title: 'Truy xuất Kho tri thức Tài chính Chuẩn VN',
          thought: 'Kết hợp Vector + Lexical RRF trên 5 bộ tài liệu chuẩn Việt Nam.',
          inputSummary: pii.sanitized.slice(0, 120),
          outputSummary: `${kbHits.length} trích đoạn từ ${kbHits.map((k) => k.docId).join(', ')}`,
          status: 'done',
        },
        {
          stepNo: 3,
          title: 'Tính toán chuẩn xác & gắn trích dẫn nguồn',
          thought: 'Áp dụng công thức định lượng trên tham số đã trích xuất (không ước lượng bằng LLM).',
          inputSummary: computedCalculator ? computedCalculator.kind : 'Tổng hợp quy tắc',
          outputSummary: computedCalculator ? computedCalculator.summary : `Đính kèm ${citations.length} trích dẫn`,
          status: 'done',
        },
      ],
      thinkingMeta: {
        mode: 'deterministic_cot',
        budgetTokens: 0,
        thoughtSummary: 'Knowledge RAG + công thức định lượng chuẩn Việt Nam.',
      },
      toolsUsed: ['search_knowledge_base'],
      toolCalls: [],
      suggestedFollowUps: [
        'Dạo này mình hay mua đồ uống giải khát gì nhất và tốn bao nhiêu?',
        'Tìm giúp mình tai nghe chống ồn khoảng 4 triệu đáng mua nhất?',
      ],
    };
  }

  if (isSemanticMemoryQuery(effectiveQuestion)) {
    const memSearch = await hybridRetrieveMemory({
      tx,
      workspaceId,
      factsPayload,
      query: effectiveQuestion,
      sensitiveNames: sensitiveList,
      topK: 12,
    });
    const { aggregation, hits } = memSearch;
    const topLabel = aggregation.topItem
      ? `${aggregation.topItem.label} (${aggregation.topItem.count} lần · ${fmtVnd(aggregation.topItem.totalVnd)})`
      : 'Chưa có khoản nổi bật';
    const conclusion =
      aggregation.matchCount > 0
        ? `Tìm thấy ${aggregation.matchCount} khoản khớp ngữ nghĩa với tổng chi chính xác ${fmtVnd(aggregation.totalAmountVnd)}. Nhóm mua nhiều nhất: ${topLabel}.`
        : 'Chưa ghi nhận giao dịch hoặc món hàng hóa đơn nào khớp chủ đề ngữ nghĩa bạn hỏi.';

    const itemLines = hits
      .slice(0, 6)
      .map((h) => `• ${h.label} (${h.date || 'gần đây'}): ${fmtVnd(h.amountVnd)} [${h.sourceType === 'receipt_line_item' ? 'Món hóa đơn OCR' : 'Giao dịch'}]`);
    const narrative = [conclusion, ...itemLines].join('\n');
    const checkedOut = validateOutputGuardrails(narrative);
    const ragEvidence: RagEvidencePayload = {
      kind: 'personal_memory',
      embeddingEngine: memSearch.embeddingEngine,
      redactedPiiCount: memSearch.redactedPiiCount,
      memorySearch: memSearch,
    };

    return {
      mode: 'rag_memory',
      turnId,
      conclusion,
      narrative: checkedOut.text,
      model: 'FinWeave 3-Way Hybrid RAG (Vector + Lexical RRF -> SQL)',
      piiRedaction: { redactedCount: Math.max(pii.redactedCount, memSearch.redactedPiiCount), redactedTypes: pii.redactedTypes },
      outputVerified: checkedOut.verified,
      ragEvidence,
      reasoningSteps: [
        baseGuardrailStep,
        {
          stepNo: 2,
          toolName: 'semantic_search_memory',
          title: 'Truy xuất ký ức 3-Way Hybrid RRF (đã ẩn PII)',
          thought: 'Tìm theo nghĩa tự nhiên trên giao dịch & từng món hàng receipt_line_items, loại trừ trùng hóa đơn cha.',
          inputSummary: pii.sanitized.slice(0, 120),
          outputSummary: `Khớp ${aggregation.matchCount} khoản · Nhiều nhất: ${topLabel}`,
          status: 'done',
        },
        {
          stepNo: 3,
          toolName: 'query_personal_ledger_sql',
          title: 'Xác minh & cộng tổng SQL chuẩn xác 0 ₫ sai số',
          thought: aggregation.sqlAuditQuery,
          inputSummary: `${aggregation.matchCount} IDs đã khử trùng cha-con`,
          outputSummary: `Tổng cộng = ${fmtVnd(aggregation.totalAmountVnd)}`,
          status: 'done',
        },
      ],
      thinkingMeta: {
        mode: 'deterministic_cot',
        budgetTokens: 0,
        thoughtSummary: 'Vector retrieval -> Parent-Child Deduplication -> SQL exact SUM.',
      },
      toolsUsed: ['semantic_search_memory', 'query_personal_ledger_sql'],
      toolCalls: [],
      suggestedFollowUps: [
        'Thuế TNCN khi lương 30 triệu với 1 người phụ thuộc?',
        'Trả góp 0% nhưng thu phí chuyển đổi 5% trong 6 tháng thì lãi thực là bao nhiêu?',
      ],
    };
  }

  if (/^(?:cap|dat|thiet lap|doi)\s+han\s*muc\b/i.test(fold(effectiveQuestion)) && /\bvi\b/i.test(fold(effectiveQuestion))) {
    const caps = parseAgentWalletCapsFromText(effectiveQuestion);
    const curWallet = await getAgentWallet(tx ?? null, workspaceId, vnMonth(clockIso));
    if (aiReadOnly) {
      const blocked = 'Quyền AI đang ở mức Chỉ đọc (Read-Only) nên AI không được đổi cấu hình Ví Ủy Quyền. Hãy đổi quyền tại /privacy-center hoặc chỉnh trực tiếp trong phần cài đặt ví.';
      return {
        mode: 'payment_intent',
        turnId,
        conclusion: blocked,
        narrative: blocked,
        model: 'FinWeave Agent Wallet Configurator',
        piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        outputVerified: true,
        reasoningSteps: [baseGuardrailStep],
        toolsUsed: [],
        toolCalls: [],
        suggestedFollowUps: [],
      };
    }
    const nextCap = caps.monthlyCapVnd ?? curWallet.monthlyCapVnd;
    const nextPerTx = caps.maxSingleTxVnd ?? curWallet.perTxLimitVnd;
    const prop: ToolCallProposal = {
      id: `wallet-${Date.now()}`,
      name: 'configure_agent_wallet',
      title: `Cập nhật Ví Ủy Quyền AI: ${fmtVnd(nextCap)}/tháng · ${fmtVnd(nextPerTx)}/lần`,
      summary: 'AI chỉ đề xuất. Hạn mức chỉ đổi sau khi bạn bấm Xác nhận; trạng thái tạm dừng (Kill-Switch) được giữ nguyên.',
      requiresConfirmation: true,
      args: { monthlyCapVnd: nextCap, perTxLimitVnd: nextPerTx },
      impactPreview: [
        { label: 'Hạn mức tháng', value: `${fmtVnd(curWallet.monthlyCapVnd)} → ${fmtVnd(nextCap)}`, tone: 'warning' },
        { label: 'Tối đa mỗi lần (trước Passkey)', value: `${fmtVnd(curWallet.perTxLimitVnd)} → ${fmtVnd(nextPerTx)}`, tone: 'warning' },
        { label: 'Kill-Switch', value: curWallet.paused ? 'Đang tạm dừng (giữ nguyên)' : 'Đang hoạt động', tone: 'info' },
      ],
    };
    return {
      mode: 'tool_proposal',
      turnId,
      conclusion: prop.title,
      narrative: `AI đã chuẩn bị thay đổi hạn mức Ví Ủy Quyền. Bấm Xác nhận thực thi nếu bạn đồng ý.`,
      model: 'FinWeave Agent Wallet Configurator',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: true,
      reasoningSteps: [
        baseGuardrailStep,
        {
          stepNo: 2,
          toolName: 'agent_wallet_config',
          title: 'Tách hạn mức tháng & trần mỗi lần từ ngôn ngữ tự nhiên',
          thought: 'Phân tích riêng monthlyCapVnd và maxSingleTxVnd, chờ người dùng xác nhận trước khi lưu Policy.',
          inputSummary: effectiveQuestion.slice(0, 120),
          outputSummary: `${fmtVnd(nextCap)}/tháng · ${fmtVnd(nextPerTx)}/lần (chờ xác nhận)`,
          status: 'done',
        },
      ],
      toolsUsed: ['agent_wallet_config'],
      toolCalls: [prop],
      suggestedFollowUps: ['Thanh toán hóa đơn điện EVN 865k bằng Ví Ủy Quyền AI'],
    };
  }

  if (/\b(?:so\s*no|cho\s*vay|di\s*vay|quy\s*nhom|no\s*nhom)\b/i.test(fold(effectiveQuestion)) && !/\bmua\s*nha\b/i.test(fold(effectiveQuestion))) {
    const qDebt = fold(effectiveQuestion);
    const parsedMoney = parseMoneyAmount(effectiveQuestion);
    if (/\b(?:ghi|tao|them)\b/.test(qDebt)) {
      const mName = effectiveQuestion.match(/(?:no|cho|vay)\s+([A-Za-zÀ-ỹ]{2,25})/i);
      const rawParty = mName ? mName[1].trim() : '';
      const counterparty =
        rawParty && !['so', 'no', 'vay', 'cho', 'tien', 'quy', 'nhom'].includes(fold(rawParty)) ? rawParty : '';
      if (!counterparty || !parsedMoney || parsedMoney <= 0) {
        const missing: string[] = [];
        if (!counterparty) missing.push('counterparty');
        if (!parsedMoney || parsedMoney <= 0) missing.push('amountVnd');
        const need = buildNeedInput(missing, 'Vui lòng cho biết tên người/quỹ và số tiền cần ghi vào Sổ nợ.');
        return {
          mode: 'qa_general',
          turnId,
          conclusion: need.prompt,
          narrative: need.prompt,
          model: 'FinWeave Debt & Shared Fund Assistant',
          piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
          outputVerified: true,
          needInput: need,
          reasoningSteps: [baseGuardrailStep],
          toolsUsed: ['manage_debts_shared_funds'],
          toolCalls: [],
          suggestedFollowUps: ['Ghi sổ nợ Hùng vay 2 triệu'],
        };
      }
      const prop: ToolCallProposal = {
        id: `debt-${Date.now()}`,
        name: 'manage_debts_shared_funds',
        title: `Ghi Sổ nợ: ${counterparty} (${fmtVnd(parsedMoney)})`,
        summary: 'Lưu khoản công nợ cá nhân vào fw_commerce.debts_and_shared_funds sau khi xác nhận.',
        requiresConfirmation: true,
        args: {
          action: 'create',
          kind: /\bdi\s*vay|muon\b/.test(qDebt) ? 'borrowed' : /\bquy\b/.test(qDebt) ? 'shared_fund' : 'lent',
          counterparty,
          amountVnd: parsedMoney,
          note: effectiveQuestion.slice(0, 140),
        },
        impactPreview: [
          { label: 'Đối tác', value: counterparty, tone: 'info' },
          { label: 'Số tiền', value: fmtVnd(parsedMoney), tone: 'warning' },
        ],
      };
      return {
        mode: 'tool_proposal',
        turnId,
        conclusion: prop.title,
        narrative: `AI đã chuẩn bị thẻ ghi Sổ nợ/Quỹ nhóm cho ${counterparty} (${fmtVnd(parsedMoney)}). Bấm Xác nhận thực thi để lưu vào PostgreSQL.`,
        model: 'FinWeave Debt & Shared Fund Assistant',
        piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        outputVerified: true,
        reasoningSteps: [baseGuardrailStep],
        toolsUsed: ['manage_debts_shared_funds'],
        toolCalls: [prop],
        suggestedFollowUps: ['Xem sổ nợ & quỹ nhóm hiện tại'],
      };
    }
    const debtRows = tx
      ? await safeSubquery(
          tx,
          'det_debts_list',
          async () =>
            (
              await tx.query(
                `SELECT id, kind, counterparty, amount_vnd, due_date, status FROM fw_commerce.debts_and_shared_funds WHERE workspace_id = $1 ORDER BY updated_at DESC LIMIT 20`,
                [workspaceId],
              )
            ).rows,
          [],
        )
      : [];
    const conclusion = `Sổ nợ & Quỹ nhóm hiện có ${debtRows.length} bản ghi${debtRows[0] ? ` (gần nhất: ${debtRows[0].counterparty} · ${fmtVnd(Number(debtRows[0].amount_vnd))})` : ''}.`;
    return {
      mode: 'qa_general',
      turnId,
      conclusion,
      narrative: conclusion,
      model: 'FinWeave Debt & Shared Fund Assistant',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: true,
      reasoningSteps: [baseGuardrailStep],
      toolsUsed: ['manage_debts_shared_funds'],
      toolCalls: [],
      suggestedFollowUps: ['Ghi sổ nợ Hùng vay 2 triệu'],
    };
  }

  if (/\b(?:quy\s*tac\s*tu\s*dong|automation\s*rule|khi\s*luong\s*ve.*trich|neu\s*luong\s*ve)\b/i.test(fold(effectiveQuestion))) {
    const qRule = fold(effectiveQuestion);
    if (/\b(?:tao|them|bat|neu|khi)\b/.test(qRule)) {
      const pctMatch = effectiveQuestion.match(/(\d+(?:[.,]\d+)?)\s*%/);
      const pct = pctMatch ? Number(pctMatch[1].replace(',', '.')) : parseMoneyAmount(effectiveQuestion);
      if (!pct || !Number.isFinite(pct) || pct <= 0) {
        const need = buildNeedInput(['percentOrAmount'], 'Bạn muốn trích bao nhiêu phần trăm (%) hoặc bao nhiêu đồng khi áp dụng quy tắc tự động?');
        return {
          mode: 'qa_general',
          turnId,
          conclusion: need.prompt,
          narrative: need.prompt,
          model: 'FinWeave Automation Rules Assistant',
          piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
          outputVerified: true,
          needInput: need,
          reasoningSteps: [baseGuardrailStep],
          toolsUsed: ['manage_automation_rules'],
          toolCalls: [],
          suggestedFollowUps: ['Tạo quy tắc tự động khi lương về trích 20%'],
        };
      }
      const prop: ToolCallProposal = {
        id: `rule-${Date.now()}`,
        name: 'manage_automation_rules',
        title: `Tạo quy tắc tự động: Trích ${pct}% khi lương về`,
        summary: 'Lưu quy tắc tự động hóa vào fw_commerce.automation_rules sau khi xác nhận.',
        requiresConfirmation: true,
        args: {
          action: 'create',
          ruleType: 'auto_save',
          name: `Trích ${pct}% khi có thu nhập lương`,
          triggerKeyword: 'Lương',
          percentOrAmount: pct,
        },
        impactPreview: [
          { label: 'Kích hoạt', value: 'Khi có giao dịch Lương', tone: 'info' },
          { label: 'Tỷ lệ trích', value: `${pct}%`, tone: 'positive' },
        ],
      };
      return {
        mode: 'tool_proposal',
        turnId,
        conclusion: prop.title,
        narrative: `AI đã chuẩn bị quy tắc tự động hóa "${prop.title}". Bấm Xác nhận để lưu vào cơ sở dữ liệu.`,
        model: 'FinWeave Automation Rules Assistant',
        piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        outputVerified: true,
        reasoningSteps: [baseGuardrailStep],
        toolsUsed: ['manage_automation_rules'],
        toolCalls: [prop],
        suggestedFollowUps: ['Xem các quy tắc tự động hiện có'],
      };
    }
    const ruleRows = tx
      ? await safeSubquery(
          tx,
          'det_rules_list',
          async () =>
            (
              await tx.query(
                `SELECT id, rule_type, name, enabled FROM fw_commerce.automation_rules WHERE workspace_id = $1 ORDER BY updated_at DESC LIMIT 20`,
                [workspaceId],
              )
            ).rows,
          [],
        )
      : [];
    const conclusion = `Hiện có ${ruleRows.length} quy tắc tự động hóa${ruleRows[0] ? ` (${ruleRows[0].name})` : ''}.`;
    return {
      mode: 'qa_general',
      turnId,
      conclusion,
      narrative: conclusion,
      model: 'FinWeave Automation Rules Assistant',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: true,
      reasoningSteps: [baseGuardrailStep],
      toolsUsed: ['manage_automation_rules'],
      toolCalls: [],
      suggestedFollowUps: ['Tạo quy tắc tự động khi lương về trích 20%'],
    };
  }

  if (isBillPaymentIntentQuery(effectiveQuestion)) {
    const radar = await computeFinancialForecastRadar(factsPayload, { tx, workspaceId, clockIso });
    const qBillFold = fold(effectiveQuestion);
    const parsedMoney = parseMoneyAmount(effectiveQuestion);
    let merchantCanonical = '';
    let amountVnd: number | null = parsedMoney;
    let expectedBaselineVnd: number | undefined;

    if (/\b(?:p2p|nguyen |tran |le |ca nhan|chuyen khoan cho)\b/.test(qBillFold)) {
      const mName = effectiveQuestion.match(/(?:cho|toi)\s+([A-Za-zÀ-ỹ\s]{3,40})/i);
      merchantCanonical = mName ? mName[1].trim() : 'Chuyển khoản cá nhân P2P';
    } else if (/\b(?:vnpt|internet|mang)\b/.test(qBillFold)) {
      const creep = radar.recurringBills.priceCreepAlerts.find((a) => fold(a.merchant).includes('vnpt'));
      const vnptBill = radar.recurringBills.upcoming30d.find((b) => fold(b.merchant).includes('vnpt'));
      merchantCanonical = vnptBill?.merchant ?? 'VNPT Internet';
      amountVnd = parsedMoney ?? creep?.latestAmountVnd ?? vnptBill?.expectedAmountVnd ?? null;
      expectedBaselineVnd = creep?.previousMedianVnd;
    } else if (/\b(?:evn|dien|hoa don dien)\b/.test(qBillFold)) {
      const evnBill = radar.recurringBills.upcoming30d.find((b) => fold(b.merchant).includes('evn'));
      merchantCanonical = evnBill?.merchant ?? 'EVN Điện lực';
      amountVnd = parsedMoney ?? evnBill?.expectedAmountVnd ?? null;
    } else {
      const nextBill = radar.recurringBills.upcoming30d[0];
      if (nextBill) {
        merchantCanonical = nextBill.merchant;
        amountVnd = parsedMoney ?? nextBill.expectedAmountVnd ?? null;
      }
    }

    if (!merchantCanonical || !amountVnd || amountVnd <= 0) {
      const missing: string[] = [];
      if (!merchantCanonical) missing.push('merchantCanonical');
      if (!amountVnd || amountVnd <= 0) missing.push('amountVnd');
      const need = buildNeedInput(
        missing,
        !merchantCanonical
          ? 'Bạn muốn thanh toán hóa đơn cho đơn vị nào và số tiền bao nhiêu đồng?'
          : `Chưa có số tiền kỳ này của ${merchantCanonical}. Bạn muốn thanh toán bao nhiêu đồng?`,
      );
      return {
        mode: 'qa_general',
        turnId,
        conclusion: need.prompt,
        narrative: need.prompt,
        model: 'FinWeave Agent Spend Envelope (5-Layer Policy + VietQR)',
        piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        outputVerified: true,
        needInput: need,
        reasoningSteps: [baseGuardrailStep],
        toolsUsed: ['forecast_financial_radar'],
        toolCalls: [],
        suggestedFollowUps: [],
      };
    }

    const wallet = await getAgentWallet(tx ?? null, workspaceId, vnMonth(clockIso));
    const paymentIntent: PaymentIntentCardPayload = await agentPaymentIntent(aiReadOnly, {
      tx,
      workspaceId,
      walletOverride: wallet,
      nowMs: Date.parse(clockIso) || undefined,
      merchantCanonical,
      category: 'Hóa đơn',
      amountVnd,
      expectedBaselineVnd,
    });

    const conclusion = paymentIntent.allowed && paymentIntent.intent
      ? `Đã chuẩn bị lệnh thanh toán ${paymentIntent.intent.billCode} cho ${paymentIntent.intent.merchantCanonical} số tiền khóa cứng ${fmtVnd(paymentIntent.intent.amountVnd)}${paymentIntent.intent.requiresPasskey ? ' (yêu cầu xác thực WebAuthn Passkey)' : ''}.`
      : paymentIntent.blockCode === 'PAYMENTS_OUT_OF_SCOPE' ? `Hóa đơn "${merchantCanonical}" dự kiến ${fmtVnd(amountVnd)}. ${paymentIntent.blockReason}` : `Lệnh thanh toán cho "${merchantCanonical}" bị chặn bởi chính sách bảo mật Ví Ủy Quyền AI (${paymentIntent.blockCode}): ${paymentIntent.blockReason}`;

    const checkedOut = validateOutputGuardrails(conclusion);
    return {
      mode: 'payment_intent',
      turnId,
      conclusion,
      narrative: checkedOut.text,
      model: 'FinWeave Agent Spend Envelope (5-Layer Policy + VietQR)',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: checkedOut.verified,
      paymentIntent,
      reasoningSteps: [
        baseGuardrailStep,
        {
          stepNo: 2,
          toolName: 'forecast_financial_radar',
          title: 'Xác minh hóa đơn đến hạn & lịch sử giá',
          thought: 'Đối chiếu hóa đơn sắp đến hạn trong 30 ngày và ngưỡng tăng phí bất thường.',
          inputSummary: merchantCanonical,
          outputSummary: `Số tiền dự kiến ${fmtVnd(amountVnd)}${expectedBaselineVnd ? ` (nền trước ${fmtVnd(expectedBaselineVnd)})` : ''}`,
          status: 'done',
        },
        {
          stepNo: 3,
          toolName: 'prepare_bill_or_checkout',
          title: 'Kiểm tra 5 lớp Policy & Cấp One-Time Token + VietQR',
          thought: 'Áp dụng Kill-Switch, Anti-P2P Whitelist, Monthly Cap, Price-Drop Guard & Passkey Step-Up.',
          inputSummary: `${merchantCanonical} · ${fmtVnd(amountVnd)}`,
          outputSummary: paymentIntent.allowed && paymentIntent.intent ? `${paymentIntent.intent.billCode} (${paymentIntent.intent.requiresPasskey ? 'Passkey Required' : 'Auto-Ready'})` : `BLOCKED: ${paymentIntent.blockCode}`,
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

  if (isForecastRadarQuery(effectiveQuestion)) {
    const forecastRadar = await computeFinancialForecastRadar(factsPayload, { tx, workspaceId, clockIso });
    const billsCount = forecastRadar.recurringBills.upcoming30d.length;
    const firstBill = forecastRadar.recurringBills.upcoming30d[0];
    const firstRepurchase = forecastRadar.repurchaseAlerts[0];
    const firstCreep = forecastRadar.recurringBills.priceCreepAlerts[0];

    const conclusion = `Radar 7 Mô hình Dự báo: Safe-to-Spend ${fmtVnd(forecastRadar.cashflowForecast.safeToSpendVnd)} · Runway ${forecastRadar.runway.runwayDays} ngày (đến ${forecastRadar.runway.zeroBalanceDate}) · ${billsCount} hóa đơn sắp đến hạn${firstBill ? ` (${firstBill.merchant} ${fmtVnd(firstBill.expectedAmountVnd)})` : ''}.`;
    const lines = [
      conclusion,
      firstCreep ? `• Cảnh báo tăng phí: ${firstCreep.merchant} tăng +${firstCreep.increasePct}% (${fmtVnd(firstCreep.previousMedianVnd)} → ${fmtVnd(firstCreep.latestAmountVnd)}).` : null,
      firstRepurchase ? `• Chu kỳ mua lại: ${firstRepurchase.itemName} dự kiến hết sau ${firstRepurchase.daysUntilDepletion} ngày (${firstRepurchase.nextExpectedDate}).` : null,
      forecastRadar.seasonalAlerts[0] ? `• Mùa vụ: ${forecastRadar.seasonalAlerts[0].eventName} — ${forecastRadar.seasonalAlerts[0].note}` : null,
    ].filter(Boolean) as string[];
    const checkedOut = validateOutputGuardrails(lines.join('\n'));

    return {
      mode: 'forecast_radar',
      turnId,
      conclusion,
      narrative: checkedOut.text,
      model: 'FinWeave 7-Model Proactive Forecasting Radar',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: checkedOut.verified,
      forecastRadar,
      reasoningSteps: [
        baseGuardrailStep,
        {
          stepNo: 2,
          toolName: 'forecast_financial_radar',
          title: 'Chạy 7 Mô hình Dự báo (Cashflow P10/P50/P90, Runway, Hóa đơn, Mua lại)',
          thought: 'Tổng hợp dòng tiền thực tế, chu kỳ tiêu dùng receipt_line_items và lịch sử Wishlist.',
          inputSummary: `Số dư khả dụng ${fmtVnd(forecastRadar.runway.availableCashVnd)}`,
          outputSummary: `Runway ${forecastRadar.runway.runwayDays} ngày · ${forecastRadar.repurchaseAlerts.length} nhắc mua lại · ${forecastRadar.seasonalAlerts.length} mùa vụ`,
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

  // 2. Try Agentic Multi-Tool ReAct Loop when Gemini API or mock reactFetcher is enabled
  const shouldTryReAct =
    params.allowGemini !== false &&
    Boolean(params.reactFetcher || process.env.GEMINI_API_KEY?.trim()) &&
    (params.reactFetcher !== undefined || history.length >= 0); // phản hồi 01/12/2026: luôn để Gemini trả lời

  if (shouldTryReAct) {
    const reactRes = await runGeminiReActLoop({
      tx,
      workspaceId,
      turnId,
      clockIso,
      question,
      sanitizedQuestion: pii.sanitized,
      factsPayload,
      sensitiveList,
      pii,
      history,
      selectedContext: params.selectedContext,
      editStep: params.editStep,
      attachments: params.attachments,
      marketProvider,
      reactFetcher: params.reactFetcher,
      webSearchFetcher: params.webSearchFetcher,
    });
    if (reactRes) return reactRes;
  }

  const q = fold(effectiveQuestion);
  const today = (clockIso || new Date().toISOString()).slice(0, 10);
  const curMonth = today.slice(0, 7);
  const primaryAcc = resolvePrimaryAccount(factsPayload);
  const primaryAccName = primaryAcc?.payload?.name ?? primaryAcc?.name ?? 'Tài khoản chính';

  // Offline / deterministic multi-turn + multi-tool composition path
  if (resolvedContext.isMultiTurnIdleCompare || isCashPlusMarketQuestion(question, factsPayload)) {
    const comp = await runOfflineMultiToolComposition({
      tx,
      workspaceId,
      turnId,
      clockIso,
      question,
      effectiveQuestion,
      resolvedContext,
      factsPayload,
      pii,
      baseGuardrailStep,
      allowGemini: params.allowGemini,
      webSearchFetcher: params.webSearchFetcher,
      marketProvider,
    });
    if (comp) return comp;
  }

  // 3. Detect Goal Planning / Plan & Aim Simulation vs Web Search
  const isWebQuery = needsWebSearch(effectiveQuestion);
  const isUpdatePlanOrGoalIntent = /\b(?:cap\s*nhat|sua|dieu\s*chinh)\s+(?:muc\s*tieu|ke\s*hoach|aim|plan)\b/.test(q);
  const isGoalPlanning =
    !isWebQuery &&
    !isUpdatePlanOrGoalIntent &&
    /\b(?:mua\s*nha|mua\s*xe|tra\s*no|tat\s*toan|du\s*phong|khan\s*cap|lo\s*trinh|muc\s*tieu|plan\s*&?\s*aim|tao\s*plan|tao\s*aim|lap\s*ke\s*hoach|mo\s*phong.*(?:nha|xe|no|du\s*phong|ti[eê]t\s*ki[eệ]m))\b/.test(
      q,
    );

  // 3. Detect Explicit Mutation / Function Calling intents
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
  const isUpdatePlanOrGoal = !isGoalPlanning && isUpdatePlanOrGoalIntent;

  if (isWebQuery) {
    const baselineSql = tx
      ? await runTextToSqlQuery(tx, workspaceId, factsPayload, 'tóm tắt thu nhập chi tiêu tháng này', clockIso)
      : executeQueryOnFacts(factsPayload, 'tóm tắt thu nhập chi tiêu tháng này', clockIso);
    const holdingsSummary = summarizeHoldingsContext(factsPayload);
    const personalContextSummary = `${baselineSql.summary}\n${holdingsSummary}`;

    const webRes =
      params.allowGemini !== false && process.env.GEMINI_API_KEY?.trim()
        ? await callGeminiWithWebSearch({
            sanitizedQuestion: pii.sanitized,
            clockIso,
            personalContextSummary,
            fetcher: params.webSearchFetcher,
          })
        : null;

    let goldLine = '';
    let goldQuotes: LiveMarketQuoteSummary[] = [];
    let goldCitation: AiCitation | null = null;
    if (!webRes && /\b(?:vang|pnj|sjc|btmc)\b/.test(q)) {
      const market = await collectLiveMarket(marketProvider, true, []);
      const g = market.summaries.find((m) => m.unit === 'chi');
      if (g) {
        goldQuotes = market.summaries;
        const at = new Date(g.at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
        goldLine = `Giá vàng ${g.label}: mua vào ${fmtVnd(Number(g.price))}/chỉ${g.sell ? `, bán ra ${fmtVnd(Number(g.sell))}/chỉ` : ''} (cập nhật ${at}).`;
        if (g.url) goldCitation = { title: g.label, url: g.url };
      }
    }

    const isGoldEvaluation =
      /\bvang\b/.test(q) && /\b(?:tot\s*hay\s*xau|co\s*nen|nen\s*khong|rui\s*ro|phan\s*tich|xu\s*huong|the\s*nao|dau\s*tu)\b/.test(q);
    const isEquityQuery =
      /\b(?:co\s*phieu|chung\s*khoan|nvidia|nvda|apple|aapl|amd|tesla|tsla|msft|vnindex|nasdaq|sp500|bitcoin|btc)\b/.test(q);

    let offlineFallback = `${baselineSql.summary} ${holdingsSummary} Hiện chưa có kết nối Internet/Gemini Search trực tiếp để tra cứu tin mới nhất nên hệ thống giữ nguyên số liệu sổ cái cá nhân (không tự bịa lãi suất hay tin thị trường).`;
    if (isGoldEvaluation) {
      offlineFallback =
        `${baselineSql.summary} ${holdingsSummary}\n` +
        'Phân tích khách quan 2 chiều về đầu tư vàng:\n' +
        '• Lợi thế: Vàng thường đóng vai trò tài sản trú ẩn bảo toàn giá trị trước lạm phát, biến động tỷ giá và rủi ro vĩ mô, có tính thanh khoản cao tại Việt Nam.\n' +
        '• Rủi ro & hạn chế: Vàng không tạo dòng tiền định kỳ (lãi suất/cổ tức), chênh lệch giá mua–bán trong nước (SJC/nhẫn 9999) thường lớn khiến lướt sóng ngắn hạn dễ lỗ và giá biến động mạnh theo chu kỳ lãi suất USD.\n' +
        '• Đối chiếu sổ cái: Trước khi tăng tỷ trọng vàng, cần bảo đảm đã có quỹ dự phòng 3–6 tháng chi tiêu; hiện chưa có kết nối Internet trực tiếp nên hệ thống không tự bịa giá vàng thị trường hôm nay.\n' +
        'Lưu ý: Thông tin chỉ mang tính tham khảo khách quan, không phải khuyến nghị mua/bán hay cam kết lợi nhuận.';
    } else if (isEquityQuery) {
      offlineFallback =
        `${baselineSql.summary} ${holdingsSummary}\n` +
        'Hiện chưa có kết nối Internet/Gemini Google Search trực tiếp nên hệ thống không tự bịa giá cổ phiếu hay diễn biến thị trường mới nhất.\n' +
        'Khung phân tích tham khảo khi tra cứu mã cổ phiếu: đối chiếu định giá (P/E, PEG), tăng trưởng doanh thu/biên lợi nhuận, dòng tiền tự do, rủi ro ngành và kiểm tra tỷ trọng đầu tư so với quỹ dự phòng cá nhân.\n' +
        'Lưu ý: Thông tin chỉ mang tính tham khảo khách quan, không phải khuyến nghị mua/bán hay cam kết lợi nhuận.';
    }

    if (goldLine) {
      offlineFallback = isGoldEvaluation
        ? `${goldLine}\n${offlineFallback.replace('; hiện chưa có kết nối Internet trực tiếp nên hệ thống không tự bịa giá vàng thị trường hôm nay', '')}`
        : `${goldLine}\n${holdingsSummary}\nLưu ý: Giá chỉ mang tính tham khảo, chênh lệch mua–bán vàng trong nước thường lớn nên lướt sóng ngắn hạn dễ lỗ.`;
    }
    const rawAnswer = webRes ? webRes.text : offlineFallback;
    const checkedOut = validateOutputGuardrails(rawAnswer);

    return {
      mode: 'web_search',
      turnId,
      conclusion: checkedOut.text.split('\n')[0] || baselineSql.summary,
      narrative: checkedOut.text,
      model: webRes?.model ?? (goldLine ? 'FinWeave · Bảng giá vàng trực tiếp' : 'FinWeave Quantitative Baseline (Offline Fallback)'),
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: checkedOut.verified,
      sqlResult: baselineSql,
      citations: webRes?.citations ?? (goldCitation ? [goldCitation] : []),
      ...(webRes?.searchSuggestions ? { groundingSearchSuggestions: webRes.searchSuggestions } : {}),
      ...(goldQuotes.length ? { liveMarketQuotes: goldQuotes } : {}),
      reasoningSteps: [
        baseGuardrailStep,
        {
          stepNo: 2,
          toolName: webRes ? 'search_financial_web' : 'query_personal_ledger_sql',
          title: webRes ? 'Tìm kiếm web & đối chiếu sổ cái' : 'Đối chiếu sổ cái (Offline)',
          thought: 'Lấy bối cảnh dòng tiền cá nhân và tra cứu thị trường.',
          inputSummary: pii.sanitized.slice(0, 120),
          outputSummary: webRes ? `${webRes.citations.length} nguồn trích dẫn` : goldLine ? 'Bảng giá vàng trực tiếp' : 'Chế độ ngoại tuyến (không tự bịa số)',
          status: 'done',
        },
      ],
      toolsUsed: webRes ? ['query_personal_ledger_sql', 'search_financial_web'] : ['query_personal_ledger_sql'],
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
      turnId,
      conclusion: `${r.goalName} — Cần tích lũy ${fmtVnd(r.requiredMonthlySavingVnd)}/tháng`,
      narrative: checkedOut.text,
      model: 'FinWeave Goal Simulator + Excel Formula Engine',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: checkedOut.verified,
      goalRoadmap: r,
      workbookPreview: sim.workbook,
      evaluatedPreview: sim.evaluated,
      reasoningSteps: [
        baseGuardrailStep,
        {
          stepNo: 2,
          toolName: 'query_personal_ledger_sql',
          title: 'Đọc dòng tiền thực tế từ sổ cái',
          thought: 'Lấy thu nhập và chi tiêu hàng tháng đã ghi nhận để tính thặng dư thực tế.',
          inputSummary: 'Dữ liệu thu nhập & chi tiêu trong sổ cái',
          outputSummary: `Thu ${fmtVnd(r.monthlyIncomeActualVnd)}/tháng · Chi ${fmtVnd(r.monthlyExpenseActualVnd)}/tháng · Thặng dư ${fmtVnd(r.actualMonthlySurplusVnd)}/tháng`,
          editableHint: 'Chỉ tính thu nhập từ tài khoản chính hoặc đổi mức thu nhập cơ sở',
          status: 'done',
        },
        {
          stepNo: 3,
          toolName: 'simulate_plan_aim',
          title: 'Mô phỏng mục tiêu & công thức PMT',
          thought: `Tính PMT và 3 sheet kịch bản cho ${r.goalName} với kỳ hạn ${r.horizonMonths} tháng.`,
          inputSummary: `Mục tiêu ${fmtVnd(r.targetVnd)} · Kỳ hạn ${r.horizonMonths} tháng`,
          outputSummary: `Cần góp ${fmtVnd(r.requiredMonthlySavingVnd)}/tháng (${r.horizonMonths} tháng)`,
          editableHint: 'Đổi thành 3 năm với thu nhập 50 triệu/tháng',
          status: 'done',
        },
        {
          stepNo: 4,
          toolName: 'propose_ledger_action',
          title: 'Tổng hợp lộ trình & thẻ đề xuất',
          thought: 'Đóng gói thẻ Preview Plan & Aim (chỉ lưu DB sau khi người dùng xác nhận).',
          inputSummary: toolProposal.title,
          outputSummary: r.feasible ? 'Khả thi theo dòng tiền hiện tại' : `Thiếu ${fmtVnd(r.shortfallPerMonthVnd)}/tháng`,
          status: 'done',
        },
      ],
      thinkingMeta: { mode: 'deterministic_cot', budgetTokens: 1024 },
      toolsUsed: ['query_personal_ledger_sql', 'simulate_plan_aim', 'propose_ledger_action'],
      toolCalls: [toolProposal],
      suggestedFollowUps: [
        'Giả sử thu nhập tăng lên 40 triệu thì mất bao lâu?',
        'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?',
        'Tạo ngân sách tháng cho nhóm Ăn uống 4 triệu',
      ],
    };
  }

  // Deterministic Tool Proposals (Function Calling)
  if (isAddTx || isUpdateTx || isDeleteTx || isCreateBudget || isDeleteBudget || isUpdatePlanOrGoal) {
    const actionToBuild: AiToolName = isAddTx
      ? 'add_transaction'
      : isUpdateTx
        ? 'update_transaction'
        : isDeleteTx
          ? 'delete_transaction'
          : isDeleteBudget
            ? 'delete_budget'
            : isUpdatePlanOrGoal
              ? 'update_plan_or_goal'
              : 'create_budget';
    const built = buildProposalFromActionArgs(actionToBuild, {}, question, factsPayload, clockIso);
    if (isNeedInput(built)) {
      return {
        mode: 'qa_general',
        turnId,
        conclusion: built.prompt,
        narrative: built.prompt,
        model: 'FinWeave Function Calling Engine',
        piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        outputVerified: true,
        needInput: built,
        reasoningSteps: [baseGuardrailStep],
        toolsUsed: ['propose_ledger_action'],
        toolCalls: [],
        suggestedFollowUps: [],
      };
    }
    if (built) {
      const proposals = [built];
      const checkedOut = validateOutputGuardrails(
        `AI đã chuẩn bị hàm hệ thống (${proposals[0].name}). Vui lòng kiểm tra thông số bên dưới và bấm Xác nhận thực thi để ghi vào cơ sở dữ liệu FinWeave.`,
      );
      return {
        mode: 'tool_proposal',
        turnId,
        conclusion: proposals[0].title,
        narrative: checkedOut.text,
        model: 'FinWeave Function Calling Engine',
        piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        outputVerified: checkedOut.verified,
        reasoningSteps: [
          baseGuardrailStep,
          {
            stepNo: 2,
            toolName: 'propose_ledger_action',
            title: `Chuẩn bị hàm ${proposals[0].name} (chờ xác nhận)`,
            thought: 'Trích xuất tham số và tạo thẻ preview bất biến.',
            inputSummary: pii.sanitized.slice(0, 120),
            outputSummary: proposals[0].title,
            status: 'done',
          },
        ],
        toolsUsed: ['propose_ledger_action'],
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
    /#[\p{L}0-9_]+/u.test(question) ||
    /\b(?:bao nhieu|phan tram|%|so voi thang|thang nay|thang truoc|tang|giam|nhom chi|danh muc|tong chi|tong thu|thu nhap|dong tien|liet ke|tim giao dich|giao dich|so du|tien mat|ca phe|tra sua|fujimart|sieu thi|an uong|di lai|chuyen tien|chuyen khoan|chuyen sang|ngan sach)\b/.test(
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
      `${sqlResult.summary}`,
    );

    return {
      mode: 'text_to_sql',
      turnId,
      conclusion: sqlResult.summary,
      narrative: checkedOut.text,
      model: 'FinWeave Text-to-SQL + Scoped PostgreSQL View',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: checkedOut.verified,
      sqlResult,
      reasoningSteps: [
        baseGuardrailStep,
        {
          stepNo: 2,
          toolName: 'query_personal_ledger_sql',
          title: 'Truy vấn SQL an toàn trên sổ cái',
          thought: `Biên dịch truy vấn chỉ đọc (${sqlResult.intent}).`,
          inputSummary: pii.sanitized.slice(0, 120),
          outputSummary: sqlResult.summary,
          editableHint: 'So sánh chi tiêu ăn uống tháng 10 thay vì tháng 11',
          status: 'done',
        },
      ],
      thinkingMeta: { mode: 'deterministic_cot', budgetTokens: 0 },
      toolsUsed: ['query_personal_ledger_sql'],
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
      const healed = await runAdHocSqlWithSelfHealing(tx, workspaceId, pii.sanitized, clockIso);
      if (healed) {
        const fallbackCompiled = compileStructuredQuery(question, clockIso);
        generatedSql = formatSqlQuerySummary(
          { ...fallbackCompiled, intent: 'adhoc_sql', sql: healed.sql, params: [] },
          healed.rows,
          [],
          healed.executionMs,
        );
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
  if (await isReadOnlyAiPermission(tx, w.id)) {
    fail('ACTION_NOT_ALLOWED', 403);
  }
  if (toolName === 'configure_agent_wallet') {
    const month = vnMonth(new Date(actor.now).toISOString());
    const cur = await getAgentWallet(tx, w.id, month);
    const cap = Math.round(Number(args.monthlyCapVnd));
    const perTx = Math.round(Number(args.perTxLimitVnd));
    if (!Number.isFinite(cap) || cap < 0 || cap > 1_000_000_000 || !Number.isFinite(perTx) || perTx < 0 || perTx > cap) {
      fail('VALIDATION', 400);
    }
    const { saveAgentWallet } = await import('./agent-wallet.ts');
    const saved = await saveAgentWallet(tx, { ...cur, enabled: true, monthlyCapVnd: cap, perTxLimitVnd: perTx });
    return { executed: true, toolName, wallet: saved };
  }
  const f = (await facts(tx, w)).payload;
  const versions = allVersions(f);

  if (toolName === 'add_transaction') {
    const acc = resolvePrimaryAccount(f, typeof args.accountId === 'string' ? args.accountId : undefined);
    if (!acc) fail('NOT_FOUND', 404);
    const kind = args.kind === 'transfer' ? 'transfer' : args.kind === 'income' ? 'income' : 'expense';
    const amountVal = parsePositiveAmount(args.amountVnd);
    if (!amountVal) fail('NEED_INPUT', 400);
    const rawDate = parseIsoDateOrNull(args.date);
    if (!rawDate) fail('NEED_INPUT', 400);
    const dateStr = rawDate < w.tracking_start ? w.tracking_start : rawDate;
    const toAcc =
      kind === 'transfer'
        ? resolvePrimaryAccount(f, typeof args.toAccountId === 'string' ? args.toAccountId : undefined)
        : null;
    if (kind === 'transfer' && (!toAcc || toAcc.id === acc.id)) fail('VALIDATION', 400);
    const descStr = String(args.description || 'Giao dịch từ AI Agent').slice(0, 300);
    const catStr =
      kind === 'transfer'
        ? 'Chuyển tiền'
        : typeof args.category === 'string' && args.category.trim()
          ? args.category.trim()
          : fail('NEED_INPUT', 400);
    const input = {
      kind,
      accountId: acc.id,
      ...(toAcc ? { toAccountId: toAcc.id } : {}),
      amount: { value: String(amountVal), currency: 'VND' },
      date: dateStr,
      description: descStr,
      category: catStr,
      posting: 'posted',
      reference: typeof args.reference === 'string' && args.reference ? args.reference.slice(0, 80) : null,
    };
    const delivery = await applyFinance(tx, actor, w, mkEnv(w.id, 'createEvent', input, w.version, versions));
    const affectedIds = Array.isArray(delivery.data?.affectedIds) ? (delivery.data.affectedIds as string[]) : [];
    const createdEventId = String(
      delivery.data?.id ??
        delivery.data?.event?.id ??
        affectedIds.find((id) => id !== acc.id && id !== toAcc?.id) ??
        '',
    );
    const rawLineItems = Array.isArray(args.lineItems) ? args.lineItems : [];
    if (createdEventId && rawLineItems.length > 0) {
      await safeSubquery(
        tx,
        'exec_receipt_lines',
        async () => {
          for (let idx = 0; idx < Math.min(30, rawLineItems.length); idx++) {
            const li = (rawLineItems[idx] ?? {}) as Record<string, unknown>;
            const itemName = String(li.itemName ?? li.name ?? '').trim().slice(0, 140);
            if (!itemName) continue;
            const itemCat = String(li.category ?? catStr).trim().slice(0, 80) || 'Chưa phân loại';
            const qty = Math.max(0.001, Number(li.quantity ?? 1) || 1);
            const lineTotal = Math.max(0, Math.round(Number(li.lineTotalVnd ?? li.amountVnd ?? 0)));
            const unitPrice = Math.max(0, Math.round(Number(li.unitPriceVnd ?? (qty > 0 ? lineTotal / qty : lineTotal))));
            const normItem = normalizeMerchantName(itemName).canonical.toLowerCase();
            const needTier = classifyNeedTier(itemCat, itemName);
            await tx.query(
              `INSERT INTO fw_commerce.receipt_line_items(
                 workspace_id, id, event_id, line_no, sku_code, item_name, normalized_item,
                 category, need_tier, quantity, unit_price_vnd, line_total_vnd, confidence_score
               ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
              [
                w.id,
                token(),
                createdEventId,
                idx + 1,
                String(li.skuCode ?? '').slice(0, 40),
                itemName,
                normItem,
                itemCat,
                needTier,
                qty,
                unitPrice,
                lineTotal,
                0.92,
              ],
            );
          }
        },
        undefined,
      );
    }
    await safeSubquery(
      tx,
      'exec_rag_reindex',
      async () => {
        if (await hasConsentPurpose(tx, w.id, 'semantic_memory_rag')) {
          const refreshed = (await facts(tx, w)).payload;
          await indexWorkspaceMemory({
            tx,
            workspaceId: w.id,
            factsPayload: refreshed,
            sensitiveNames: actor.identity.name ? [actor.identity.name] : [],
            allowRemoteEmbedding: false,
          });
        }
      },
      undefined,
    );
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
      const amountVal = parsePositiveAmount(args.amountVnd ?? p.amount?.value);
      if (!amountVal) fail('NEED_INPUT', 400);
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
    const month = parseIsoMonthOrNull(args.month);
    const category = typeof args.category === 'string' && args.category.trim() ? args.category.trim() : null;
    const amountVnd = parsePositiveAmount(args.amountVnd);
    if (!month || !category || !amountVnd) fail('NEED_INPUT', 400);
    const existing = (f.budgets ?? []).find((b: any) => b.payload?.month === month);
    const prevCats: { category: string; amount: string }[] = (existing?.payload?.categories ?? []).map((c: any) => ({
      category: String(c.category),
      amount: String(unwrapMoneyVnd(c.amount) || '0'),
    }));
    const idx = prevCats.findIndex((c) => fold(c.category) === fold(category));
    if (idx >= 0) prevCats[idx] = { category: prevCats[idx].category, amount: String(amountVnd) };
    else prevCats.push({ category, amount: String(amountVnd) });

    const activeAccountIds = (f.accounts ?? [])
      .filter((a: any) => !a.payload?.archived)
      .map((a: any) => a.id);
    const incomeNum = unwrapMoneyVnd(existing?.payload?.income);
    const reserveNum = unwrapMoneyVnd(existing?.payload?.reserve);
    const incomeStr = String(incomeNum > 0 ? incomeNum : parsePositiveAmount(args.incomeVnd) ?? 0);
    const reserveStr = String(reserveNum > 0 ? reserveNum : parsePositiveAmount(args.reserveVnd) ?? 0);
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

  if (toolName === 'delete_budget') {
    const month =
      typeof args.month === 'string' && /^\d{4}-\d{2}$/.test(args.month)
        ? args.month
        : new Date(aNow(actor)).toISOString().slice(0, 7);
    const existing = (f.budgets ?? []).find((b: any) => b.payload?.month === month);
    const activeAccountIds = (f.accounts ?? []).filter((a: any) => !a.payload?.archived).map((a: any) => a.id);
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
          income: '0',
          reserve: '0',
          categories: [{ category: '__DELETED__', amount: '0' }],
        },
        w.version,
        objVersions,
      ),
    );
    return { toolName, executed: true, data: delivery.data, workspaceVersion: delivery.version };
  }

  if (toolName === 'update_plan_or_goal') {
    const targetType = args.targetType === 'plan' ? 'plan' : 'goal';
    const targetId = String(args.id ?? '');
    const reason = String(args.reason || 'Cập nhật qua AI Agent');
    if (targetType === 'plan') {
      const p = (f.plans ?? []).find((x: any) => x.id === targetId) ?? (f.plans ?? []).find((x: any) => !x.payload?.archived);
      if (!p) fail('NOT_FOUND', 404);
      const amtStr = args.amountVnd ? String(Math.max(1000, Math.round(Number(args.amountVnd)))) : p.payload.amount?.value;
      const mergedItem = {
        name: String(args.name || p.payload.name).trim().slice(0, 80),
        kind: p.payload.kind,
        amount: { value: String(amtStr), currency: 'VND' },
        accountId: p.payload.accountId,
        start: p.payload.start,
        end: p.payload.end,
        recurrence: p.payload.recurrence,
        dayOfMonth: p.payload.dayOfMonth,
        category: p.payload.category,
        holdingId: p.payload.holdingId ?? null,
      };
      const delivery = await applyBusiness(
        tx,
        actor,
        w,
        mkEnv(w.id, 'updatePlanItem', { id: p.id, item: mergedItem, reason }, w.version, { ...versions, [p.id]: p.version }),
      );
      return { toolName, executed: true, data: delivery.data, workspaceVersion: delivery.version };
    }
    const g = (f.goals ?? []).find((x: any) => x.id === targetId) ?? (f.goals ?? []).find((x: any) => x.payload?.status === 'active');
    if (!g) fail('NOT_FOUND', 404);
    const targetValStr = args.amountVnd ? String(Math.max(1000, Math.round(Number(args.amountVnd)))) : g.payload.target?.value;
    const mergedGoal = {
      name: String(args.name || g.payload.name).trim().slice(0, 80),
      target: { value: String(targetValStr), currency: 'VND' },
      due: typeof args.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.due) ? args.due : g.payload.due,
      priority: g.payload.priority ?? 1,
      ...(g.payload.contributionSchedule ? { contributionSchedule: g.payload.contributionSchedule } : {}),
    };
    const delivery = await applyBusiness(
      tx,
      actor,
      w,
      mkEnv(w.id, 'updateGoal', { id: g.id, goal: mergedGoal, reason }, w.version, { ...versions, [g.id]: g.version }),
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
    const rawDue = parseIsoDateOrNull(rawGoal.due);
    const goalTargetVal = parsePositiveAmount(rawGoal.target?.value ?? rawGoal.target);
    const contribAmount = rawGoal.contributionSchedule?.amount ?? rawPlan.amount;
    const contribVal = parsePositiveAmount(contribAmount?.value ?? contribAmount);
    if (!rawDue || !goalTargetVal || !contribVal) fail('NEED_INPUT', 400);
    const clampedDue = rawDue > planStart && rawDue > schedStart ? rawDue : minDueFloor;

    const goalPayload = {
      name: String(rawGoal.name || 'Mục tiêu tài chính AI').trim().slice(0, 80) || 'Mục tiêu tài chính AI',
      target: { value: String(goalTargetVal), currency: 'VND' },
      due: clampedDue,
      priority: 1,
      contributionSchedule: rawGoal.contributionSchedule
        ? {
            ...rawGoal.contributionSchedule,
            start: schedStart,
            accountId: rawGoal.contributionSchedule.accountId || acc.id,
          }
        : {
            amount: { value: String(contribVal), currency: 'VND' },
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

  if (toolName === 'manage_debts_shared_funds') {
    const action = String(args.action ?? 'create');
    if (action === 'settle' && args.id) {
      await tx.query(
        `UPDATE fw_commerce.debts_and_shared_funds SET status = 'settled', updated_at = clock_timestamp()
         WHERE workspace_id = $1 AND id = $2`,
        [w.id, String(args.id)],
      );
      return { toolName, executed: true, data: { settled: true, id: String(args.id) }, workspaceVersion: w.version };
    }
    const id = token();
    const kind = ['lent', 'borrowed', 'shared_fund'].includes(String(args.kind)) ? String(args.kind) : 'lent';
    const counterparty = typeof args.counterparty === 'string' ? args.counterparty.trim().slice(0, 120) : '';
    const amountVnd = parsePositiveAmount(args.amountVnd);
    if (!counterparty || !amountVnd) fail('NEED_INPUT', 400);
    const dueDate = parseIsoDateOrNull(args.dueDate);
    const note = String(args.note ?? '').slice(0, 300);
    await tx.query(
      `INSERT INTO fw_commerce.debts_and_shared_funds(
         workspace_id, id, kind, counterparty, amount_vnd, due_date, status, note
       ) VALUES ($1,$2,$3,$4,$5,$6,'open',$7)`,
      [w.id, id, kind, counterparty, amountVnd, dueDate, note],
    );
    return { toolName, executed: true, data: { id, kind, counterparty, amountVnd, dueDate, status: 'open' }, workspaceVersion: w.version };
  }

  if (toolName === 'manage_automation_rules') {
    const id = token();
    const ruleType = ['recurring_bill', 'price_drop', 'auto_save'].includes(String(args.ruleType))
      ? String(args.ruleType)
      : 'auto_save';
    const name = typeof args.name === 'string' ? args.name.trim().slice(0, 140) : '';
    const percentOrAmount = parsePositiveNumber(args.percentOrAmount);
    if (!name || !percentOrAmount) fail('NEED_INPUT', 400);
    const configPayload = {
      triggerKeyword: String(args.triggerKeyword ?? 'Lương'),
      percentOrAmount,
    };
    await tx.query(
      `INSERT INTO fw_commerce.automation_rules(
         workspace_id, id, rule_type, name, config, enabled
       ) VALUES ($1,$2,$3,$4,$5::jsonb,true)`,
      [w.id, id, ruleType, name, JSON.stringify(configPayload)],
    );
    return { toolName, executed: true, data: { id, ruleType, name, config: configPayload, enabled: true }, workspaceVersion: w.version };
  }

  fail('ACTION_NOT_ALLOWED', 400);
}

function aNow(actor: Actor): number {
  return Number.isFinite(actor.now) ? actor.now : Date.now();
}

async function loadWorkspacePaymentPerks(tx: Tx | null, workspaceId: string): Promise<PaymentPerkRule[]> {
  if (!tx) return [];
  return safeSubquery(
    tx,
    'fc_payment_perks',
    async () => {
      const res = await tx.query(
        `SELECT id, provider_name, title, category_scope, cashback_rate, max_discount_vnd, min_spend_vnd
         FROM fw_commerce.payment_perks
         WHERE workspace_id = $1 AND active = true`,
        [workspaceId],
      );
      return res.rows.map((r: any) => ({
        id: r.id,
        providerName: r.provider_name,
        title: r.title,
        categoryScope: r.category_scope ?? 'all',
        cashbackRate: Number(r.cashback_rate ?? 0),
        maxDiscountVnd: Number(r.max_discount_vnd ?? 0),
        minSpendVnd: Number(r.min_spend_vnd ?? 0),
      }));
    },
    [],
  );
}

function buildBackendShoppingResponse(params: {
  turnId: string;
  query: string;
  budgetCapVnd: number | null;
  factsPayload: any;
  clockIso: string;
  pii: { redactedCount: number; redactedTypes: string[] };
  customPerks: readonly PaymentPerkRule[];
  baseGuardrailStep: ReasoningStep;
  edit?: { stepNo: number; instruction: string; priorSteps: ReasoningStep[] };
  products?: ShoppingProductOption[];
}): AiAgentResponse {
  const { turnId, query, budgetCapVnd, factsPayload, clockIso, pii, customPerks, baseGuardrailStep, edit } = params;
  const products = params.products && params.products.length > 0 ? params.products : buildCuratedShoppingCatalog(query, budgetCapVnd, customPerks);
  const picked = products[0];
  const simulation = simulatePurchaseDecision(factsPayload, picked, { clockIso, perks: customPerks });
  const tier = simulation.tier;
  const tierLabel = tierDisplayLabel(tier);

  const steps: ReasoningStep[] = [
    ...(edit?.priorSteps.filter((s) => s.stepNo < Math.min(edit.stepNo, 2)) ?? [baseGuardrailStep]),
    {
      stepNo: 2,
      toolName: 'search_shopping_products',
      title: `Tìm & so sánh sản phẩm (${tierLabel})`,
      thought: `Lọc ${products.length} lựa chọn${budgetCapVnd ? ` dưới ngưỡng ${fmtVnd(budgetCapVnd)}` : ''}, đối chiếu lịch sử giá 90 ngày (Sale xịn / Sale ảo) và ưu đãi thẻ/ví.`,
      inputSummary: `${query.slice(0, 90)}${budgetCapVnd ? ` · Trần ${fmtVnd(budgetCapVnd)}` : ''}`,
      outputSummary: `${picked.title} (${fmtVnd(picked.priceVnd)}) · ${picked.priceSignal.label}`,
      editableHint: 'VD: Chỉ tìm dưới 2,5 triệu',
      status: edit && edit.stepNo === 2 ? 'edited' : 'done',
    },
    {
      stepNo: 3,
      toolName: 'evaluate_purchase_affordability',
      title: edit ? 'Đối chiếu Safe-to-Spend & Mục tiêu (Đã chỉnh)' : 'Đối chiếu Safe-to-Spend & Plan & Aim',
      thought: edit
        ? `Áp dụng chỉ dẫn "${edit.instruction}" và tính lại Affordability Score (0–100) + Ma trận 3 phương án từ sổ cái thật.`
        : 'Kiểm tra thanh khoản Safe-to-Spend, hạn mức danh mục, gánh nặng trả góp và số ngày trễ mục tiêu.',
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

  const conclusion = `${picked.title} (${fmtVnd(picked.priceVnd)}) — Điểm an toàn ${simulation.affordabilityScore}/100: ${simulation.verdictLabel}.`;
  const narrativePrefix = edit ? `[Đã tính lại từ Bước ${edit.stepNo}${budgetCapVnd ? ` · Trần ${fmtVnd(budgetCapVnd)}` : ''}] ` : '';
  const rawNarrative =
    `${narrativePrefix}Đã phân tích ${products.length} lựa chọn thuộc ${tierLabel}. ` +
    `Lựa chọn nổi bật: ${picked.title} (${fmtVnd(picked.priceVnd)} · ${picked.priceSignal.label}), ` +
    `tiết kiệm thêm ${fmtVnd(picked.bestPerk.estimatedSavingVnd)} khi trả qua ${picked.bestPerk.providerName}. ` +
    `Đối chiếu sổ cái thực tế: Safe-to-Spend hiện có ${fmtVnd(simulation.safeToSpendBeforeVnd)}, điểm an toàn ${simulation.affordabilityScore}/100 (có thể làm chậm mục tiêu khoảng ${simulation.goalDelayDays} ngày nếu trả thẳng).`;
  const checkedOut = validateOutputGuardrails(rawNarrative);

  return {
    mode: 'shopping_decision',
    turnId,
    conclusion,
    narrative: checkedOut.text,
    model: edit ? 'FinWeave Interactive Shopping CoT' : 'FinWeave Shopping Copilot (3 Tiers + Grounding)',
    piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
    outputVerified: checkedOut.verified,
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
      thoughtSummary: `Tầng ${tier} · Safe-to-Spend ${fmtVnd(simulation.safeToSpendBeforeVnd)} · Score ${simulation.affordabilityScore}/100`,
      ...(edit ? { recomputedFromStep: edit.stepNo } : {}),
    },
    toolsUsed: ['search_shopping_products', 'evaluate_purchase_affordability'],
    toolCalls: [],
    suggestedFollowUps: ['Chỉ tìm dưới 2,5 triệu để không chậm mục tiêu mua nhà', 'Lập kế hoạch mua nhà 2 tỷ trong 5 năm'],
  };
}
