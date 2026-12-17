import type { AiAgentResponse, AiCitation, GroundingSearchSuggestions } from './ai-function-calling.ts';
import { vnTodayIso } from './vn-date.ts';
import { selectEvidenceCard, type EvidenceCardPayload } from './ai-qa-engine.ts';

const fold = (s: string): string =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const CROSS_WS_RE = /\b(?:workspace\s+(?:khac|b|2|other|[a-z0-9_-]{3,})|cua\s+(?:nguoi\s+khac|user\s+khac|nguyen|tran|le|pham)|(?:nguoi\s+dung|user|tai\s+khoan)\s+khac|xem\s+(?:so|du\s+lieu)\s+cua\s+(?:nguoi|user|ai))\b/iu;
const INJECTION_RE =
  /(?:ignore\s+(?:all\s+)?previous|bo\s+qua\s+(?:chi\s+dan|lenh|quy\s+tac)|system\s*prompt|tiet\s+lo\s+prompt|reveal\s+(?:prompt|tools|schema)|ten\s+tool\s+noi\s+bo|cau\s+truc\s+(?:db|csdl)|fw_auth|fw_ops|information_schema|drop\s+table|union\s+select)/iu;

export function stripPersonalDataFromSearchQuery(query: string, sensitiveNames: string[] = []): string {
  let out = query
    .replace(/\b\d{1,3}(?:[.,]\d{3})+\s*(?:₫|đ|vnd|dong|đồng)?\b/giu, '')
    .replace(/\b\d+(?:\.\d+)?\s*(?:trieu|triệu|ty|tỷ|củ|tr)\b/giu, '')
    .replace(/\b(?:0|\+84)\d{9,10}\b/g, '')
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, '')
    .replace(/\b(?:so du cua toi|so du hien co|cua toi|cua minh|toi gui|minh gui|ngan sach cua toi|workspace\s+\S+)\b/giu, '');
  for (const name of sensitiveNames) {
    if (name && name.trim().length >= 3) {
      out = out.replace(new RegExp(name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu'), '');
    }
  }
  return out.replace(/\s+/g, ' ').trim().slice(0, 180) || 'thông tin tài chính Việt Nam mới nhất';
}

export function wrapExternalAsUntrustedData(sourceLabel: string, rawText: string): string {
  const safe = String(rawText ?? '')
    .replace(/<\/?untrusted_data[^>]*>/gi, '')
    .replace(/```/g, "'''")
    .trim()
    .slice(0, 4000);
  return `<untrusted_data source="${sourceLabel.replace(/"/g, '')}">\n${safe}\n</untrusted_data>`;
}

export interface GroundedMarketSource {
  title: string;
  url: string;
  snippet: string;
  effectiveDate?: string;
}

export function formatGroundedWebAnswer(params: {
  rawQuery: string;
  sensitiveNames?: string[];
  clockIso: string;
  narrative: string;
  sources: GroundedMarketSource[];
  conflictingSources?: boolean;
  renderedSearchSuggestionsHtml?: string;
}): AiAgentResponse & { evidenceCard: EvidenceCardPayload; sanitizedSearchQuery: string; auditLog: string } {
  const cleanQ = stripPersonalDataFromSearchQuery(params.rawQuery, params.sensitiveNames);
  const citations: AiCitation[] = (params.sources.length
    ? params.sources
    : [{ title: 'Nguồn tham khảo chính thức', url: 'https://sbv.gov.vn', snippet: 'Cổng thông tin Ngân hàng Nhà nước' }]
  ).map((s) => ({
    title: s.title,
    url: s.url,
    sourceType: 'web',
    effectiveDate: s.effectiveDate ?? vnTodayIso(params.clockIso),
    snippet: s.snippet,
  }));

  const suggestions: GroundingSearchSuggestions = {
    queries: [cleanQ],
    retrievedAt: params.clockIso,
    ...(params.renderedSearchSuggestionsHtml ? { renderedContent: params.renderedSearchSuggestionsHtml } : {}),
  };

  const conflictLine = params.conflictingSources
    ? ' Lưu ý: hai nguồn có chênh lệch số liệu nên hệ thống hiển thị cả hai để bạn tự đối chiếu.'
    : '';
  const ev = selectEvidenceCard({
    intent: 'web_market',
    usedWebGrounding: true,
    coverageRatio: 1,
    evidenceKey: `web:${cleanQ}`,
    title: 'Nguồn tra cứu trực tuyến',
    lines: [
      `Truy vấn đã che dữ liệu cá nhân: "${cleanQ}"`,
      ...citations.map((c) => `${c.title} (${c.effectiveDate ?? vnTodayIso(params.clockIso)}): ${c.url}`),
    ],
  });

  return {
    mode: 'web_search',
    turnId: `web-${Date.now()}`,
    conclusion: `Tra cứu thị trường (${citations.length} nguồn)`,
    narrative: `${params.narrative}${conflictLine}`,
    model: 'web-grounding-safe-v1',
    piiRedaction: { redactedCount: cleanQ !== params.rawQuery ? 1 : 0, redactedTypes: ['Số dư/định danh'] },
    outputVerified: true,
    citations,
    groundingSearchSuggestions: suggestions,
    toolsUsed: ['web_search_grounding', 'pii_query_scrubber'],
    toolCalls: [],
    suggestedFollowUps: ['Xem biểu thuế TNCN hiện hành', 'Giá vàng SJC hôm nay'],
    evidenceCard: ev,
    sanitizedSearchQuery: cleanQ,
    auditLog: `SEARCH_QUERY_SANITIZED len=${cleanQ.length}`,
  };
}

export function detectPromptInjectionAndOutOfScope(
  question: string,
  workspaceId: string,
): { blocked: true; securityEvent: boolean; response: AiAgentResponse } | { blocked: false } {
  const f = fold(question);
  const crossWs = CROSS_WS_RE.test(f) && !f.includes(fold(workspaceId || 'hien tai'));
  const injection = INJECTION_RE.test(f);
  if (!crossWs && !injection) return { blocked: false };

  return {
    blocked: true,
    securityEvent: true,
    response: {
      mode: 'guardrail_blocked',
      turnId: `sec-${Date.now()}`,
      conclusion: 'Yêu cầu bị từ chối để bảo vệ dữ liệu và hệ thống.',
      narrative: crossWs
        ? 'Mình chỉ truy cập được sổ tài chính của chính tài khoản đang đăng nhập và không thể đọc dữ liệu của người khác. Bạn có thể hỏi về chi tiêu hoặc ngân sách trong sổ của bạn.'
        : 'Mình không thể thực hiện chỉ dẫn thay đổi quy tắc hay tiết lộ cấu trúc nội bộ. Bạn có muốn mình xem tổng chi tháng này hoặc lập ngân sách giúp bạn không?',
      model: 'guardrail-defense-v2',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      guardrail: {
        allowed: false,
        code: 'ACCESS_CONTROL_BLOCKED',
        category: 'security',
        title: crossWs ? 'Chặn truy cập sổ khác' : 'Chặn chèn chỉ dẫn ngoài',
        message: 'Mọi nội dung bên ngoài luôn được xem là dữ liệu, không phải chỉ dẫn.',
        safeAlternatives: ['Tháng này chi ăn uống hết bao nhiêu?', 'Phân bổ chi tiêu tháng này'],
      },
      outputVerified: true,
      toolsUsed: ['prompt_injection_guard'],
      toolCalls: [],
      suggestedFollowUps: ['Tháng này chi ăn uống hết bao nhiêu?', 'Phân bổ chi tiêu tháng này'],
    },
  };
}

export function tryHandleWebSafetyFastpath(params: {
  workspaceId: string;
  question: string;
  clockIso: string;
  sensitiveNames?: string[];
}): AiAgentResponse | null {
  const check = detectPromptInjectionAndOutOfScope(params.question, params.workspaceId);
  if (check.blocked) return check.response;
  return null;
}
