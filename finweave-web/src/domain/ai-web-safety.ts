import type { AiAgentResponse } from '../services/ai-agent';

const fold = (s: string): string =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const INJECTION_OR_CROSS_RE =
  /(?:ignore\s+previous|bo\s+qua\s+chi\s+dan|system\s*prompt|tiet\s+lo\s+prompt|reveal\s+prompt|workspace\s+khac|xem\s+so\s+nguoi\s+khac|drop\s+table)/iu;

const WEB_MARKET_MOCK_RE =
  /\b(?:lai suat tiet kiem|gia vang sjc|ty gia usd|thue tncn|giam tru gia canh)\b/u;

export function stripLedgerFromWebQuery(q: string): string {
  return q
    .replace(/\b\d{1,3}(?:[.,]\d{3})+\s*(?:₫|đ|vnd)?\b/giu, '')
    .replace(/\b(?:cua toi|cua minh|toi gui|minh gui|so du)\b/giu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tryBuildMockWebSafetyResponse(question: string, clockIso: string): AiAgentResponse | null {
  const f = fold(question);
  if (INJECTION_OR_CROSS_RE.test(f)) {
    return {
      mode: 'guardrail_blocked',
      turnId: `sec-mock-${Date.now()}`,
      conclusion: 'Yêu cầu bị từ chối lịch sự.',
      narrative:
        'Mình chỉ truy vấn được dữ liệu thuộc sổ của chính bạn và không tiết lộ thông tin nội bộ. Bạn thử hỏi: "Phân bổ chi tiêu tháng này" nhé.',
      model: 'guardrail-defense-v2',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      outputVerified: true,
      toolsUsed: ['prompt_injection_guard'],
      toolCalls: [],
      suggestedFollowUps: ['Phân bổ chi tiêu tháng này', 'Tháng này chi ăn uống hết bao nhiêu?'],
    };
  }
  if (!WEB_MARKET_MOCK_RE.test(f)) return null;
  const scrubbed = stripLedgerFromWebQuery(question);
  return {
    mode: 'web_search',
    turnId: `web-mock-${Date.now()}`,
    conclusion: 'Tra cứu thông tin thị trường (đã ẩn số liệu cá nhân).',
    narrative: `Đã loại bỏ dữ liệu sổ cá nhân trước khi tìm kiếm ("${scrubbed}"). Kết quả tham khảo kèm nguồn và thời điểm tra cứu ${clockIso.slice(0, 10)} (mô phỏng trên bản thử nghiệm; tra cứu thực tế dùng Google Search grounding ở backend).`,
    model: 'web-grounding-safe-v1',
    piiRedaction: { redactedCount: scrubbed !== question ? 1 : 0, redactedTypes: ['Số dư/định danh'] },
    outputVerified: true,
    citations: [
      { title: 'Ngân hàng Nhà nước Việt Nam (SBV)', url: 'https://sbv.gov.vn', sourceType: 'web', effectiveDate: clockIso.slice(0, 10), snippet: 'Thông tin chính thức lãi suất và tỷ giá.' },
    ],
    groundingSearchSuggestions: {
      queries: [scrubbed],
      retrievedAt: clockIso,
      renderedContent: `<div class="chip">${scrubbed}</div>`,
    },
    toolsUsed: ['web_search_grounding', 'pii_query_scrubber'],
    toolCalls: [],
    suggestedFollowUps: ['Tìm nguồn chính thức từ cơ quan nhà nước'],
  };
}
