/**
 * Cơ chế điều hướng 2 tầng (Two-Step Routing) dùng Gemini Structured Outputs:
 *
 * Tầng 1 — Phân loại & Trích xuất bằng JSON Schema (Structured Outputs) trên model nhẹ (`lightweight`
 * trong `model-manifest.json`, mặc định `gemini-3.5-flash-lite`), ép trả đúng cấu trúc JSON:
 *   - intent: "them_chi_tieu" | "hoi_tong_chi" | "hoi_theo_danh_muc" | "hoi_dong_tien" | "khong_ro_y_dinh" | "chuc_nang_khac"
 *   - so_tien: number | null
 *   - danh_muc: string | null
 *   - thoi_gian: string | null (YYYY-MM hoặc cụm tương đối như "tháng này", "tháng trước", "tuần này", "hôm nay")
 *   - mo_ta: string | null
 *   - loai_giao_dich: "expense" | "income" | null
 *   - confidence: 0.0..1.0
 *
 * Tầng 2 — Điều hướng thông minh trong code:
 *   - Nếu intent rõ ràng (confidence >= 0.8) cho nhóm ghi/hỏi sổ cái: gọi đúng hàm tính toán/đề xuất
 *     Zero-Hallucination của FinWeave, rồi đưa số liệu thật cho Gemini viết câu trả lời tự nhiên
 *     (bắt buộc qua `verifyNarrativeNumbers` — mọi con số sai lệch bị chặn về bản chuẩn xác).
 *   - Nếu gặp câu vô nghĩa ("?", "khuodtkmhgnfzghgrnae...") hoặc `khong_ro_y_dinh` / độ tự tin thấp:
 *     bỏ qua hoàn toàn truy vấn sổ cái, để Gemini phản hồi thân thiện, tự nhiên (hoặc hỏi lại rõ ràng)
 *     — tuyệt đối KHÔNG xả báo cáo dòng tiền cứng nhắc.
 *   - Nếu `chuc_nang_khac` (Plan & Aim, mua sắm, dự báo, giá vàng/chứng khoán, thuế TNCN, sửa/xóa...):
 *     trả null để luồng chuyên biệt phía sau xử lý bình thường.
 */

import { aiProviderKey } from './openrouter-bridge.ts';
import type { Tx } from './uow.ts';
import type { AiAgentResponse, ChatHistoryTurn } from './ai-function-calling.ts';
import { postGeminiChat } from './gemini-chain.ts';
import { sanitizePiiForLlm, validateOutputGuardrails } from './ai-guardrails.ts';
import { tryHandleNaturalRecording } from './ai-natural-record.ts';
import { isPriorTransactionCorrectionRequest } from './ai-natural-parse.ts';
import {
  asksAvailableCash,
  asksEndOfMonthForecast,
  asksSafeToSpend,
  buildAvailableCashResponse,
  buildEndOfMonthForecastResponse,
  buildSafeToSpendResponse,
  formatIsoMonthsToVn,
  hasClearFinancialSignal,
  isInternalTransferOrAtmWithdrawal,
  isThirdPartyTransferRequest,
  tryBuildInternalTransferResponse,
  tryBuildThirdPartyTransferRefusal,
} from './ai-routing-helpers.ts';
import {
  answerPersonalLedgerQuestion,
  SKIP_QA_FASTPATH_RE,
  verifyNarrativeNumbers,
} from './ai-qa-engine.ts';
import { executeQueryOnFacts, runTextToSqlQuery } from './ai-text-to-sql.ts';
import {
  buildUnclearClarificationResponse,
  isUnclearOrGibberishInput,
  tryBuildOutOfScopeResponse,
  tryBuildSmallTalkResponse,
} from './ai-smalltalk.ts';
import { callGroqChatFallback } from './ai-fallback-providers.ts';

export const TWO_STEP_CONFIDENCE_THRESHOLD = 0.8;

export type TwoStepIntentLabel =
  | 'them_chi_tieu'
  | 'chuyen_noi_bo'
  | 'hoi_tong_chi'
  | 'hoi_theo_danh_muc'
  | 'hoi_dong_tien'
  | 'hoi_tien_hien_co'
  | 'hoi_tieu_duoc'
  | 'dat_ngan_sach'
  | 'tao_muc_tieu'
  | 'sua_xoa_giao_dich'
  | 'mua_sam_so_sanh'
  | 'phan_tich_bieu_do'
  | 'du_bao'
  | 'tu_van'
  | 'khong_ro_y_dinh'
  | 'chuc_nang_khac';

const ALLOWED_INTENTS = new Set<TwoStepIntentLabel>([
  'them_chi_tieu',
  'chuyen_noi_bo',
  'hoi_tong_chi',
  'hoi_theo_danh_muc',
  'hoi_dong_tien',
  'hoi_tien_hien_co',
  'hoi_tieu_duoc',
  'dat_ngan_sach',
  'tao_muc_tieu',
  'sua_xoa_giao_dich',
  'mua_sam_so_sanh',
  'phan_tich_bieu_do',
  'du_bao',
  'tu_van',
  'khong_ro_y_dinh',
  'chuc_nang_khac',
]);

export const SPECIALIST_INTENTS = new Set<TwoStepIntentLabel>([
  'chuc_nang_khac',
  'dat_ngan_sach',
  'tao_muc_tieu',
  'sua_xoa_giao_dich',
  'mua_sam_so_sanh',
  'phan_tich_bieu_do',
  'du_bao',
  'tu_van',
]);

export interface StructuredIntentClassification {
  intent: TwoStepIntentLabel;
  so_tien: number | null;
  danh_muc: string | null;
  thoi_gian: string | null;
  mo_ta: string | null;
  loai_giao_dich: 'expense' | 'income' | null;
  confidence: number;
  model: string;
}

export const INTENT_ROUTER_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    intent: {
      type: 'STRING',
      enum: [
        'them_chi_tieu',
        'chuyen_noi_bo',
        'hoi_tong_chi',
        'hoi_theo_danh_muc',
        'hoi_dong_tien',
        'hoi_tien_hien_co',
        'hoi_tieu_duoc',
        'dat_ngan_sach',
        'tao_muc_tieu',
        'sua_xoa_giao_dich',
        'mua_sam_so_sanh',
        'phan_tich_bieu_do',
        'du_bao',
        'tu_van',
        'khong_ro_y_dinh',
        'chuc_nang_khac',
      ],
      description: 'Nhãn ý định chính của tin nhắn người dùng.',
    },
    so_tien: {
      type: 'NUMBER',
      nullable: true,
      description: 'Số tiền VND nguyên dương nếu người dùng muốn ghi giao dịch (VD: 45000). Để null nếu không nêu số tiền.',
    },
    danh_muc: {
      type: 'STRING',
      nullable: true,
      description: 'Tên danh mục chuẩn (Ăn uống, Đi lại, Hóa đơn, Mua sắm, Sức khỏe, Giáo dục, Giải trí, Nhà ở, Thu nhập) nếu có.',
    },
    thoi_gian: {
      type: 'STRING',
      nullable: true,
      description: 'Kỳ thời gian người dùng hỏi (YYYY-MM như "2026-12", hoặc "hôm nay", "hôm qua", "tuần này", "tuần trước", "tháng trước", "năm nay").',
    },
    mo_ta: {
      type: 'STRING',
      nullable: true,
      description: 'Mô tả ngắn gọn khoản giao dịch nếu intent là them_chi_tieu.',
    },
    loai_giao_dich: {
      type: 'STRING',
      enum: ['expense', 'income'],
      nullable: true,
      description: 'expense (chi tiêu) hoặc income (thu nhập) nếu intent là them_chi_tieu.',
    },
    confidence: {
      type: 'NUMBER',
      description: 'Độ tự tin phân loại từ 0.0 đến 1.0.',
    },
  },
  required: ['intent', 'so_tien', 'danh_muc', 'thoi_gian', 'confidence'],
} as const;

const fold = (s: string): string =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

const ROUTER_SYSTEM_PROMPT = [
  'Bạn là bộ phân loại ý định (Tầng 1) cho trợ lý tài chính cá nhân FinWeave.',
  'Chỉ phân loại dựa trên câu chat của người dùng và trả về đúng JSON theo schema.',
  'Quy tắc chọn nhãn `intent`:',
  '- `them_chi_tieu`: Người dùng muốn GHI một khoản chi hoặc thu mới (VD: "trưa ăn phở 45k", "đổ xăng 80k", "mẹ cho 500k", "nhận lương 25 triệu"). KHÔNG dùng cho đặt ngân sách, tạo mục tiêu, sửa/xóa giao dịch, rút ATM hoặc câu hỏi.',
  '- `chuyen_noi_bo`: Rút tiền mặt ATM hoặc chuyển tiền giữa các tài khoản của chính người dùng (VD: "rút 1 triệu tiền mặt ở ATM", "chuyển 2 triệu từ TPBank sang ví MoMo").',
  '- `hoi_tong_chi`: Hỏi tổng số tiền ĐÃ chi trong kỳ (VD: "Tháng này tôi tiêu nhiêu tiền rồi", "tuần này chi hết bao nhiêu").',
  '- `hoi_theo_danh_muc`: Hỏi tổng chi theo một danh mục cụ thể (VD: "Tháng này mình tiêu ăn uống bao nhiêu?", "tháng 10 chi cho cà phê bao nhiêu").',
  '- `hoi_tien_hien_co`: Hỏi tổng số dư / còn bao nhiêu tiền hiện có (VD: "mình còn bao nhiêu tiền", "tổng số dư các ví").',
  '- `hoi_tieu_duoc`: Hỏi mức Tiêu được hôm nay hoặc còn tiêu được bao nhiêu (VD: "hôm nay mình tiêu được bao nhiêu").',
  '- `hoi_dong_tien`: Hỏi tổng quan thu - chi - dòng tiền ròng đã qua trong kỳ (VD: "dòng tiền tháng này sao rồi", "tóm tắt tuần này").',
  '- `dat_ngan_sach`: Đặt/tạo/xóa ngân sách hoặc hạn mức danh mục (VD: "đặt ngân sách ăn uống tháng này 3 triệu").',
  '- `tao_muc_tieu`: Tạo mục tiêu hoặc lập kế hoạch tiết kiệm/mua tài sản (VD: "tạo mục tiêu mua xe máy 30 triệu trong 1 năm", "lên kế hoạch tiết kiệm mua laptop 25 triệu").',
  '- `sua_xoa_giao_dich`: Sửa số tiền/danh mục, báo nhầm khoản vừa ghi, hoặc xóa/hoàn tác giao dịch (VD: "à nhầm cái cafe lúc nãy là 35k chứ không phải 25k", "xóa giao dịch vừa rồi").',
  '- `mua_sam_so_sanh`: Tư vấn mua sản phẩm cụ thể, tìm/so sánh 2 sản phẩm (VD: "so sánh AirPods Pro 2 với Galaxy Buds 3 Pro", "tìm nồi chiên không dầu dưới 2 triệu").',
  '- `phan_tich_bieu_do`: Vẽ biểu đồ, phân bổ, cơ cấu hoặc phân tích chi tiêu nhiều tháng (VD: "vẽ biểu đồ chi tiêu theo danh mục tháng này", "phân tích chi tiêu 3 tháng gần đây").',
  '- `du_bao`: Dự báo cuối tháng, nguy cơ âm tiền, hóa đơn sắp đến hạn (VD: "tháng này mình có bị âm tiền không", "dự báo cuối tháng còn bao nhiêu").',
  '- `tu_van`: Hỏi nên gửi tiết kiệm hay mua vàng, có đủ tiền đóng học phí không, mình có tiêu hoang không, quy tắc tài chính, giá vàng/cổ phiếu, thuế TNCN, chuyển tiền hộ.',
  '- `khong_ro_y_dinh`: Dấu câu đơn lẻ ("?", "..."), chuỗi gõ loạn phím, câu trách móc vô nghĩa, chào hỏi chung.',
  '- `chuc_nang_khac`: Nghiệp vụ khác hoặc câu nối tiếp ngữ cảnh ngắn.',
  'Không tự bịa `so_tien`: nếu người dùng không nói rõ số tiền thì bắt buộc để `so_tien: null`.',
].join('\n');

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      const parsed = JSON.parse(m[0]);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
}

export function parseStructuredIntentJson(rawText: string, model: string): StructuredIntentClassification | null {
  const obj = extractJsonObject(rawText);
  if (!obj) return null;
  const rawIntent = typeof obj.intent === 'string' ? obj.intent.trim() : '';
  if (!ALLOWED_INTENTS.has(rawIntent as TwoStepIntentLabel)) return null;

  const rawConf = Number(obj.confidence);
  const confidence = Number.isFinite(rawConf) ? Math.max(0, Math.min(1, rawConf)) : 0;
  const rawMoney = obj.so_tien === null || obj.so_tien === undefined ? null : Number(obj.so_tien);
  const so_tien = rawMoney !== null && Number.isFinite(rawMoney) && rawMoney > 0 && rawMoney <= 100_000_000_000_000 ? Math.round(rawMoney) : null;
  const danh_muc = typeof obj.danh_muc === 'string' && obj.danh_muc.trim() ? obj.danh_muc.trim().slice(0, 60) : null;
  const thoi_gian = typeof obj.thoi_gian === 'string' && obj.thoi_gian.trim() ? obj.thoi_gian.trim().slice(0, 40) : null;
  const mo_ta = typeof obj.mo_ta === 'string' && obj.mo_ta.trim() ? obj.mo_ta.trim().slice(0, 160) : null;
  const loai_giao_dich = obj.loai_giao_dich === 'income' || obj.loai_giao_dich === 'expense' ? obj.loai_giao_dich : null;

  return {
    intent: rawIntent as TwoStepIntentLabel,
    so_tien,
    danh_muc,
    thoi_gian,
    mo_ta,
    loai_giao_dich,
    confidence,
    model,
  };
}

/**
 * Tầng 1: Gửi câu chat đã ẩn danh PII cho model nhẹ của Gemini kèm JSON Schema (`responseSchema`)
 * để phân loại intent + trích xuất tham số. Trả `null` nếu không có API key hoặc lỗi mạng.
 */
export async function classifyUserIntentWithGemini(params: {
  sanitizedQuestion: string;
  clockIso: string;
  history?: ChatHistoryTurn[];
  fetcher?: typeof fetch;
}): Promise<StructuredIntentClassification | null> {
  const key = aiProviderKey();
  if (!key && !params.fetcher) return null;
  const apiKey = key || 'mock-router-key';
  const curMonth = (params.clockIso || new Date().toISOString()).slice(0, 7);
  const recentContext = (params.history ?? [])
    .slice(-2)
    .map((t) => `${t.role === 'user' ? 'Người dùng' : 'FinWeave'}: ${t.content.slice(0, 140)}`)
    .join('\n');
  const userPrompt = [
    `Ngày hiện tại: ${(params.clockIso || new Date().toISOString()).slice(0, 10)} (tháng hiện tại: ${curMonth}).`,
    recentContext ? `Ngữ cảnh gần nhất:\n${recentContext}` : '',
    `Câu chat gốc: ${params.sanitizedQuestion}`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const deadline = Date.now() + 4500;
    const hit = await postGeminiChat({
      key: apiKey,
      kind: 'chat',
      task: 'lightweight',
      fetcher: params.fetcher,
      attemptTimeoutMs: 3500,
      deadline,
      body: () => ({
        systemInstruction: { parts: [{ text: ROUTER_SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 220,
          responseMimeType: 'application/json',
          responseSchema: INTENT_ROUTER_RESPONSE_SCHEMA,
        },
      }),
    });
    if (!hit) return null;
    const json: any = await hit.res.json();
    const parts: any[] = json?.candidates?.[0]?.content?.parts ?? [];
    const text = parts
      .filter((p) => p?.thought !== true && typeof p?.text === 'string')
      .map((p) => p.text)
      .join('')
      .trim();
    if (!text) return null;
    return parseStructuredIntentJson(text, hit.model);
  } catch {
    return null;
  }
}

/**
 * Để Gemini tự phản hồi thân thiện, tự nhiên (có thể hài hước nhẹ khi gặp chuỗi vô nghĩa)
 * mà KHÔNG gọi SQL hay xả báo cáo dòng tiền cứng nhắc.
 */
export async function generateFriendlyClarificationWithGemini(params: {
  sanitizedQuestion: string;
  history?: ChatHistoryTurn[];
  fetcher?: typeof fetch;
}): Promise<{ text: string; model: string } | null> {
  const key = aiProviderKey();
  const sysPrompt = [
    'Bạn là trợ lý tài chính cá nhân FinWeave, nói chuyện thân thiện, tự nhiên, ngắn gọn (2–3 câu tiếng Việt).',
    'Người dùng vừa nhắn một câu chưa rõ ý định, dấu câu đơn lẻ (như "?") hoặc chuỗi ký tự vô nghĩa/gõ nhầm.',
    'Hãy phản hồi nhẹ nhàng, thân thiện (có thể dí dỏm vừa phải nếu họ gõ loạn phím hoặc hỏi "không hiểu à"), thừa nhận mình chưa rõ ý và hỏi lại họ cần giúp gì (ví dụ: xem tổng chi tháng này, kiểm tra tiền ăn uống, hay ghi nhanh một khoản chi).',
    'TUYỆT ĐỐI không bịa số tiền, không tự in báo cáo dòng tiền hay số dư.',
  ].join('\n');

  if (key || params.fetcher) {
    try {
      const deadline = Date.now() + 5000;
      const hit = await postGeminiChat({
        key: key || 'mock-router-key',
        kind: 'chat',
        task: 'lightweight',
        fetcher: params.fetcher,
        attemptTimeoutMs: 4000,
        deadline,
        body: () => ({
          systemInstruction: { parts: [{ text: sysPrompt }] },
          contents: [{ role: 'user', parts: [{ text: `Tin nhắn người dùng: ${params.sanitizedQuestion}` }] }],
          generationConfig: {
            temperature: 0.5,
            maxOutputTokens: 200,
          },
        }),
      });
      if (hit) {
        const json: any = await hit.res.json();
        const parts: any[] = json?.candidates?.[0]?.content?.parts ?? [];
        const raw = parts
          .filter((p) => p?.thought !== true && typeof p?.text === 'string')
          .map((p) => p.text)
          .join('\n')
          .trim();
        if (raw) {
          const checked = validateOutputGuardrails(raw);
          return { text: checked.text, model: hit.model };
        }
      }
    } catch {
      // Fallback sang Groq hoặc mẫu cục bộ
    }
  }

  const groq = await callGroqChatFallback({
    systemPrompt: sysPrompt,
    userPrompt: `Tin nhắn người dùng: ${params.sanitizedQuestion}`,
    fetcher: params.fetcher,
  });
  if (groq?.text) {
    const checked = validateOutputGuardrails(groq.text);
    return { text: checked.text, model: groq.model };
  }
  return null;
}

/**
 * Dùng Gemini viết lại câu trả lời tự nhiên từ số liệu đã tính chính xác bằng BigInt/SQL,
 * sau đó khóa chặt qua `verifyNarrativeNumbers` để bảo đảm 0% bịa số.
 */
async function polishLedgerAnswerWithGemini(params: {
  sanitizedQuestion: string;
  exactSummary: string;
  authoritativeValues: Array<bigint | number | string>;
  fetcher?: typeof fetch;
}): Promise<{ text: string; model: string } | null> {
  const key = aiProviderKey();
  if (!key && !params.fetcher) return null;
  try {
    const deadline = Date.now() + 4500;
    const hit = await postGeminiChat({
      key: key || 'mock-router-key',
      kind: 'chat',
      task: 'lightweight',
      fetcher: params.fetcher,
      attemptTimeoutMs: 3500,
      deadline,
      body: () => ({
        systemInstruction: {
          parts: [
            {
              text:
                'Bạn là trợ lý tài chính FinWeave. Viết lại kết quả từ sổ cái thành 1–2 câu tiếng Việt tự nhiên, thân thiện khớp với giọng hỏi của người dùng. ' +
                'BẮT BUỘC giữ nguyên chính xác từng con số tiền (₫) và số giao dịch được cung cấp, không tự tính thêm, không đổi đơn vị, không thêm số mới.',
            },
          ],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: `Câu hỏi: ${params.sanitizedQuestion}\nSố liệu chuẩn xác từ sổ: ${params.exactSummary}` }],
          },
        ],
        generationConfig: { temperature: 0.25, maxOutputTokens: 220 },
      }),
    });
    if (!hit) return null;
    const json: any = await hit.res.json();
    const parts: any[] = json?.candidates?.[0]?.content?.parts ?? [];
    const raw = parts
      .filter((p) => p?.thought !== true && typeof p?.text === 'string')
      .map((p) => p.text)
      .join('\n')
      .trim();
    if (!raw) return null;
    const safeOut = validateOutputGuardrails(raw).text;
    const verified = verifyNarrativeNumbers(safeOut, params.authoritativeValues, params.exactSummary);
    if (!verified.verified) return null;
    return { text: verified.text, model: hit.model };
  } catch {
    return null;
  }
}

export interface TwoStepRoutingEvaluation {
  response: AiAgentResponse | null;
  intent: TwoStepIntentLabel | null;
  classification: StructuredIntentClassification | null;
}

export async function evaluateTwoStepIntentRouting(params: {
  tx?: Tx | null;
  workspaceId: string;
  workspaceVersion: number;
  clockIso: string;
  question: string;
  effectiveQuestion?: string;
  factsPayload: any;
  sensitiveNames?: string[];
  isReadOnly?: boolean;
  history?: ChatHistoryTurn[];
  hasEditStep?: boolean;
  allowGemini?: boolean;
  routerFetcher?: typeof fetch;
  replyFetcher?: typeof fetch;
}): Promise<TwoStepRoutingEvaluation> {
  if (params.hasEditStep) return { response: null, intent: null, classification: null };
  const turnId = `route-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const rawQuestion = String(params.question ?? '').trim();
  const effectiveQ = String(params.effectiveQuestion ?? rawQuestion).trim();
  const pii = sanitizePiiForLlm(rawQuestion, params.sensitiveNames ?? []);

  const oos = tryBuildOutOfScopeResponse(rawQuestion, turnId);
  if (oos) return { response: oos, intent: 'chuc_nang_khac', classification: null };

  if (isThirdPartyTransferRequest(rawQuestion)) {
    return { response: tryBuildThirdPartyTransferRefusal(turnId, pii), intent: 'tu_van', classification: null };
  }

  if (isUnclearOrGibberishInput(rawQuestion)) {
    const friendly =
      params.allowGemini !== false
        ? await generateFriendlyClarificationWithGemini({
            sanitizedQuestion: pii.sanitized,
            history: params.history,
            fetcher: params.replyFetcher ?? params.routerFetcher,
          })
        : null;
    return {
      response: buildUnclearClarificationResponse(rawQuestion, turnId, {
        narrative: friendly?.text,
        model: friendly ? `${friendly.model} (Two-Step Clarification)` : 'FinWeave',
        pii: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      }),
      intent: 'khong_ro_y_dinh',
      classification: null,
    };
  }

  const canCallRouter =
    params.allowGemini !== false && (Boolean(aiProviderKey()) || Boolean(params.routerFetcher));
  if (!canCallRouter) return { response: null, intent: null, classification: null };

  const cls = await classifyUserIntentWithGemini({
    sanitizedQuestion: pii.sanitized,
    clockIso: params.clockIso,
    history: params.history?.map((t) => ({ ...t, content: sanitizePiiForLlm(t.content, params.sensitiveNames ?? []).sanitized })),
    fetcher: params.routerFetcher,
  });
  if (!cls) return { response: null, intent: null, classification: null };

  if (isPriorTransactionCorrectionRequest(rawQuestion)) {
    return { response: null, intent: 'sua_xoa_giao_dich', classification: cls };
  }

  if (cls.intent === 'chuyen_noi_bo' || (cls.intent === 'them_chi_tieu' && isInternalTransferOrAtmWithdrawal(rawQuestion))) {
    const xfer = tryBuildInternalTransferResponse({
      question: rawQuestion,
      factsPayload: params.factsPayload,
      clockIso: params.clockIso,
      isReadOnly: params.isReadOnly,
      overrideAmountVnd: cls.so_tien,
      turnId,
      pii,
    });
    if (xfer) return { response: xfer, intent: 'chuyen_noi_bo', classification: cls };
    return { response: null, intent: 'chuyen_noi_bo', classification: cls };
  }

  if (cls.intent === 'hoi_tien_hien_co' || (cls.intent === 'hoi_dong_tien' && asksAvailableCash(effectiveQ))) {
    const res = await buildAvailableCashResponse({ tx: params.tx, workspaceId: params.workspaceId, factsPayload: params.factsPayload, clockIso: params.clockIso, turnId, pii });
    return { response: res, intent: 'hoi_tien_hien_co', classification: cls };
  }

  if (cls.intent === 'hoi_tieu_duoc' || (cls.intent === 'hoi_tong_chi' && asksSafeToSpend(effectiveQ))) {
    const res = await buildSafeToSpendResponse({ tx: params.tx, workspaceId: params.workspaceId, factsPayload: params.factsPayload, clockIso: params.clockIso, turnId, pii });
    return { response: res, intent: 'hoi_tieu_duoc', classification: cls };
  }

  if (cls.intent === 'du_bao' || (cls.intent === 'hoi_dong_tien' && asksEndOfMonthForecast(effectiveQ))) {
    const res = await buildEndOfMonthForecastResponse({ tx: params.tx, workspaceId: params.workspaceId, factsPayload: params.factsPayload, clockIso: params.clockIso, turnId, pii });
    return { response: res, intent: 'du_bao', classification: cls };
  }

  if (SPECIALIST_INTENTS.has(cls.intent)) {
    return { response: null, intent: cls.intent, classification: cls };
  }

  if (cls.intent === 'khong_ro_y_dinh' || cls.confidence < TWO_STEP_CONFIDENCE_THRESHOLD) {
    if (hasClearFinancialSignal(rawQuestion)) {
      if (cls.intent === 'them_chi_tieu') {
        const direct = await tryHandleNaturalRecording({
          tx: params.tx,
          workspaceId: params.workspaceId,
          workspaceVersion: params.workspaceVersion,
          clockIso: params.clockIso,
          question: effectiveQ,
          factsPayload: params.factsPayload,
          isReadOnly: params.isReadOnly,
          routerHints: {
            amountVnd: cls.so_tien,
            category: cls.danh_muc,
            kind: cls.loai_giao_dich,
            description: cls.mo_ta,
            periodText: cls.thoi_gian,
            forceRecord: true,
          },
        });
        if (direct) return { response: direct, intent: cls.intent, classification: cls };
      }
      return { response: null, intent: 'chuc_nang_khac', classification: cls };
    }

    const st = tryBuildSmallTalkResponse(rawQuestion, turnId);
    const friendly = await generateFriendlyClarificationWithGemini({
      sanitizedQuestion: pii.sanitized,
      history: params.history,
      fetcher: params.replyFetcher ?? params.routerFetcher,
    });
    if (friendly) {
      return {
        response: buildUnclearClarificationResponse(rawQuestion, turnId, {
          narrative: friendly.text,
          model: `${friendly.model} (Two-Step Clarification)`,
          pii: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        }),
        intent: 'khong_ro_y_dinh',
        classification: cls,
      };
    }
    return {
      response: st ?? buildUnclearClarificationResponse(rawQuestion, turnId, { pii: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes } }),
      intent: 'khong_ro_y_dinh',
      classification: cls,
    };
  }

  if (cls.intent === 'them_chi_tieu') {
    const direct = await tryHandleNaturalRecording({
      tx: params.tx,
      workspaceId: params.workspaceId,
      workspaceVersion: params.workspaceVersion,
      clockIso: params.clockIso,
      question: effectiveQ,
      factsPayload: params.factsPayload,
      isReadOnly: params.isReadOnly,
      routerHints: {
        amountVnd: cls.so_tien,
        category: cls.danh_muc,
        kind: cls.loai_giao_dich,
        description: cls.mo_ta,
        periodText: cls.thoi_gian,
        forceRecord: true,
      },
    });
    return { response: direct, intent: direct ? cls.intent : 'chuc_nang_khac', classification: cls };
  }

  if (SKIP_QA_FASTPATH_RE.test(fold(effectiveQ))) {
    return { response: null, intent: 'chuc_nang_khac', classification: cls };
  }

  if (cls.intent === 'hoi_tong_chi' || cls.intent === 'hoi_theo_danh_muc') {
    const qaRes = await answerPersonalLedgerQuestion({
      tx: params.tx,
      workspaceId: params.workspaceId,
      clockIso: params.clockIso,
      question: effectiveQ,
      factsPayload: params.factsPayload,
      overrideCategory: cls.intent === 'hoi_theo_danh_muc' ? cls.danh_muc : null,
      overridePeriodText: cls.thoi_gian,
      overrideKind: 'expense',
      skipCategoryFromQuestion: cls.intent === 'hoi_tong_chi',
    });

    if (!qaRes.needInput && qaRes.sqlResult) {
      const authValues: Array<string | number> = [];
      for (const m of qaRes.sqlResult.metrics ?? []) authValues.push(m.value);
      for (const row of qaRes.sqlResult.rows ?? []) {
        for (const v of Object.values(row)) {
          if (typeof v === 'number' || typeof v === 'string') authValues.push(v);
        }
      }
      const polished = await polishLedgerAnswerWithGemini({
        sanitizedQuestion: pii.sanitized,
        exactSummary: qaRes.narrative,
        authoritativeValues: authValues,
        fetcher: params.replyFetcher ?? params.routerFetcher,
      });
      if (polished) {
        return {
          response: { ...qaRes, narrative: polished.text, model: `${polished.model} (Two-Step Verified Ledger)` },
          intent: cls.intent,
          classification: cls,
        };
      }
    }
    return { response: qaRes, intent: cls.intent, classification: cls };
  }

  if (cls.intent === 'hoi_dong_tien') {
    const normalizedHint = cls.thoi_gian
      ? cls.thoi_gian.replace(/\b(20\d{2})-(0?[1-9]|1[0-2])\b/, (_m, y, mo) => `tháng ${Number(mo)}/${y}`)
      : 'tháng này';
    const periodHint = ` ${normalizedHint}`;
    const sqlQueryText = `tóm tắt thu nhập chi tiêu${periodHint}`;
    const sqlRes = params.tx
      ? await runTextToSqlQuery(params.tx, params.workspaceId, params.factsPayload, sqlQueryText, params.clockIso)
      : executeQueryOnFacts(params.factsPayload, sqlQueryText, params.clockIso);

    const cleanSummary = formatIsoMonthsToVn(sqlRes.summary);
    sqlRes.summary = cleanSummary;
    const authValues: Array<string | number> = [];
    for (const m of sqlRes.metrics ?? []) authValues.push(m.value);
    for (const row of sqlRes.rows ?? []) {
      for (const v of Object.values(row)) {
        if (typeof v === 'number' || typeof v === 'string') authValues.push(v);
      }
    }
    const polished = await polishLedgerAnswerWithGemini({
      sanitizedQuestion: pii.sanitized,
      exactSummary: cleanSummary,
      authoritativeValues: authValues,
      fetcher: params.replyFetcher ?? params.routerFetcher,
    });
    const finalText = formatIsoMonthsToVn(polished?.text ?? cleanSummary);
    const checked = validateOutputGuardrails(finalText);
    return {
      response: {
        mode: 'text_to_sql',
        turnId,
        conclusion: cleanSummary,
        narrative: checked.text,
        model: polished ? `${polished.model} (Two-Step Verified Cashflow)` : 'FinWeave Text-to-SQL (Two-Step)',
        piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        outputVerified: checked.verified,
        sqlResult: sqlRes,
        reasoningSteps: [
          {
            stepNo: 1,
            toolName: 'two_step_intent_router',
            title: 'Phân loại ý định bằng Structured Outputs',
            thought: `Nhận diện intent=${cls.intent} (confidence=${cls.confidence.toFixed(2)}).`,
            inputSummary: pii.sanitized.slice(0, 120),
            outputSummary: `Điều hướng truy vấn dòng tiền (${normalizedHint})`,
            status: 'done',
          },
          {
            stepNo: 2,
            toolName: 'query_personal_ledger_sql',
            title: 'Truy vấn dòng tiền chỉ đọc trên sổ cái',
            thought: 'Tổng hợp thu nhập, chi tiêu và dòng tiền ròng thực tế.',
            inputSummary: sqlQueryText,
            outputSummary: cleanSummary,
            status: 'done',
          },
        ],
        toolsUsed: ['two_step_intent_router', 'query_personal_ledger_sql'],
        toolCalls: [],
        suggestedFollowUps: [
          'Tháng này mình tiêu ăn uống bao nhiêu?',
          'So sánh chi tiêu tháng này với tháng trước',
        ],
      },
      intent: cls.intent,
      classification: cls,
    };
  }

  return { response: null, intent: cls.intent, classification: cls };
}

export async function tryHandleTwoStepIntentRouting(params: {
  tx?: Tx | null;
  workspaceId: string;
  workspaceVersion: number;
  clockIso: string;
  question: string;
  effectiveQuestion?: string;
  factsPayload: any;
  sensitiveNames?: string[];
  isReadOnly?: boolean;
  history?: ChatHistoryTurn[];
  hasEditStep?: boolean;
  allowGemini?: boolean;
  routerFetcher?: typeof fetch;
  replyFetcher?: typeof fetch;
}): Promise<AiAgentResponse | null> {
  const evaluated = await evaluateTwoStepIntentRouting(params);
  return evaluated.response;
}
