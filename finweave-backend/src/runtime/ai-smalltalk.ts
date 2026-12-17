// Câu chào, cảm ơn và "bạn làm được gì" khi không gọi được Gemini (không có khóa, quá tải, hết hạn mức).
// Trước đây các câu này rơi xuống nhánh tra sổ và nhận về bảng dòng tiền. Cùng nội dung với
// finweave-web/src/domain/ai-smalltalk.ts (bản dữ liệu mẫu), không đọc sổ và không gọi công cụ.
import type { AiAgentResponse } from './ai-function-calling.ts';

const fold = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

const CAPABILITY_RE =
  /\b(?:ban|em|finweave|tro ly)?\s*(?:co the|lam duoc|giup duoc|biet)\s*(?:lam\s*)?(?:nhung\s*)?(?:gi|viec gi|chuyen gi)\b|\bban la ai\b|\bgioi thieu (?:ve )?ban\b|\bhuong dan (?:su dung|dung)\b/;
const GREETING_RE = /^(?:alo|a lo|xin chao|chao|hello|hi|hey|chao ban|chao em)(?: ban| em| finweave| tro ly)?[\s!.,?]*$/;
const THANKS_RE = /^(?:cam on|thank|thanks|cam on ban|ok cam on)[\s!.,a-z]*$/;
const OUT_OF_SCOPE_CREATIVE_RE =
  /\b(?:viet|lam|sang tac|ke|hat|ve|dich)\b.{0,24}\b(?:bai tho|tho|truyen|bai hat|nhac|tieu thuyet|lap trinh|kich ban)\b|\b(?:ke chuyen cuoi|hat mot bai|viet code)\b/;
const OUT_OF_SCOPE_GENERAL_RE =
  /\b(?:thoi tiet|du bao thoi tiet|nhiet do|troi mua|troi nang|bong da|ti so|ket qua xo so|xo so|tu vi|cung hoang dao|xem boi|nau an|cong thuc mon|du lich o dau|phim hay)\b/;

const FINANCE_SIGNAL_RE =
  /\b(?:tien|chi|thu|tieu|xai|ngan sach|muc tieu|ke hoach|so du|tai khoan|giao dich|hoa don|an uong|ca phe|di lai|mua sam|vang|co phieu|lai suat|thue|tra gop|vay|no|luong|du phong|plan|aim|ocr|tai nghe|laptop|iphone|spend|spent|income|expense|budget|balance|goal|gold|stock)\b|#[a-z0-9_-]+|\d+\s*(?:k|tr|trieu|ty|cu|lit|xi|canh|nghin|ngan|dong|vnd|₫|%)/u;

const META_CONFUSION_RE =
  /(?:\b(?:khong|ko|k)\s*hieu\s+(?:tao|minh|toi|em|anh|gi)\b|\b(?:khong|ko|k)\s*hieu\s*(?:noi\s*gi|a|ha|sao)\b|^(?:noi\s*(?:cai\s*)?gi\s*(?:vay|the|do)|la\s*sao|dua\s*(?:a|sao|nhau)|cai\s*gi\s*vay|gi\s*vay|sao\s*vay|ha|uhm|um|hmm|bot\s*ngao|ngao\s*a|ngu\s*(?:the|vay))[\s?!.,]*$)/u;

/** Phát hiện đầu vào chỉ có dấu câu, chuỗi gõ loạn bàn phím, hoặc câu hỏi vặn mơ hồ không chứa yêu cầu tài chính. */
export function isUnclearOrGibberishInput(question: string): boolean {
  const raw = String(question ?? '').trim();
  if (!raw) return true;
  const f = fold(raw);
  const alnum = f.replace(/[^a-z0-9]/g, '');
  // Chỉ dấu câu / ký tự đặc biệt ("?", "???", "...") hoặc 1 ký tự chữ đơn lẻ không phải số.
  if (!alnum) return true;
  if (alnum.length <= 1 && !/\d/.test(alnum)) return true;

  const hasFinance = FINANCE_SIGNAL_RE.test(f);
  if (hasFinance) return false;

  // Chuỗi gõ loạn bàn phím: từ >= 8 chữ cái có từ 6 phụ âm liên tiếp (tiếng Việt/Anh tự nhiên không có).
  const tokens = f.split(/[\s,.;:!?()[\]{}"'`~]+/).filter(Boolean);
  const hasKeyboardMash = tokens.some(
    (t) => /^[a-z]{8,}$/.test(t) && /[bcdfghjklmnpqrstvwxz]{6,}/.test(t),
  );
  if (hasKeyboardMash) return true;

  // Một ký tự lặp liên tiếp >= 5 lần mà không có nội dung tài chính (VD: "aaaaa", "zzzzzz").
  if (/(.)\1{4,}/.test(alnum) && tokens.length <= 2) return true;

  // Câu hỏi vặn/bức xúc mơ hồ không kèm nghiệp vụ tài chính ("không hiểu tao nói gì à?", "đùa sao?").
  if (META_CONFUSION_RE.test(f)) return true;

  return false;
}

export function buildUnclearClarificationResponse(
  question: string,
  turnId: string,
  opts?: { narrative?: string; model?: string; pii?: { redactedCount: number; redactedTypes: string[] } },
): AiAgentResponse {
  const raw = String(question ?? '').trim();
  const alnum = fold(raw).replace(/[^a-z0-9]/g, '');
  const defaultNarrative = !alnum
    ? 'Mình đang nghe đây! Bạn muốn hỏi về chi tiêu tháng này, kiểm tra theo danh mục hay ghi nhanh một khoản thu/chi cứ nhắn tự nhiên nhé.'
    : 'Xin lỗi bạn, câu vừa rồi hơi khó giải mã nên mình chưa bắt được ý. Bạn nói rõ giúp mình đang cần gì nhé — ví dụ xem tổng chi tháng này, kiểm tra tiền ăn uống, hoặc ghi nhanh một khoản vừa chi (VD: "trưa ăn phở 45k").';
  const narrative = opts?.narrative?.trim() || defaultNarrative;
  return {
    mode: 'qa_general',
    turnId,
    conclusion: narrative.split('\n')[0] || narrative,
    narrative,
    model: opts?.model || 'FinWeave',
    piiRedaction: opts?.pii ?? { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: [],
    toolCalls: [],
    suggestedFollowUps: [
      'Tháng này mình tiêu bao nhiêu tiền rồi?',
      'Tháng này mình tiêu ăn uống bao nhiêu?',
      'Trưa ăn phở 45k',
    ],
  };
}

export function buildModelBusyResponse(
  turnId: string,
  pii?: { redactedCount: number; redactedTypes: string[] },
): AiAgentResponse {
  const narrative =
    'Hiện trợ lý AI đang tạm bận nên mình chưa thể xử lý trọn vẹn câu hỏi này ngay lúc này. Bạn thử gửi lại sau ít giây, hoặc hỏi trực tiếp về chi tiêu tháng này, số dư hiện có hay ghi nhanh một giao dịch nhé.';
  return {
    mode: 'qa_general',
    turnId,
    conclusion: narrative,
    narrative,
    model: 'FinWeave',
    piiRedaction: pii ?? { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: [],
    toolCalls: [],
    suggestedFollowUps: [
      'Tháng này mình tiêu bao nhiêu tiền rồi?',
      'Mình còn bao nhiêu tiền?',
      'Trưa ăn phở 45k',
    ],
  };
}

export function tryBuildOutOfScopeResponse(question: string, turnId: string): AiAgentResponse | null {
  const q = fold(question);
  if (!q || (!OUT_OF_SCOPE_CREATIVE_RE.test(q) && !OUT_OF_SCOPE_GENERAL_RE.test(q))) return null;
  if (FINANCE_SIGNAL_RE.test(q)) return null;
  const narrative = [
    'Mình là trợ lý tài chính cá nhân FinWeave nên chỉ hỗ trợ các câu hỏi về tài chính và sổ chi tiêu, chưa hỗ trợ chủ đề ngoài phạm vi như thời tiết, giải trí hay sáng tác.',
    'Bạn có thể nhờ mình làm những việc sau:',
    '• Xem chi tiêu tháng này hoặc so sánh với tháng trước.',
    '• Kiểm tra hóa đơn sắp đến hạn và cảnh báo tăng phí.',
    '• Lập kế hoạch tiết kiệm hoặc tư vấn trước khi mua sắm.',
  ].join('\n');
  return {
    mode: 'qa_general',
    turnId,
    conclusion: narrative.split('\n')[0],
    narrative,
    model: 'FinWeave',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: [],
    toolCalls: [],
    suggestedFollowUps: ['Tháng này mình tiêu ăn uống bao nhiêu?', 'Có hóa đơn nào sắp đến hạn hay bị tăng phí không?', 'để dành 50 triệu trong 1 năm'],
  };
}

export function tryBuildSmallTalkResponse(question: string, turnId: string): AiAgentResponse | null {
  const q = fold(question);
  if (!q || q.length > 80) return null;
  let narrative: string;
  if (THANKS_RE.test(q)) {
    narrative = 'Không có gì. Cần gì về tiền bạc cứ hỏi mình nhé.';
  } else if (GREETING_RE.test(q) || CAPABILITY_RE.test(q)) {
    narrative = [
      'Chào bạn, mình là Trợ lý FinWeave. Mình có thể giúp bạn:',
      '• Ghi chi tiêu bằng một câu, ví dụ "trưa ăn phở 45k".',
      '• Trả lời về tiền của bạn, ví dụ "tháng này ăn uống hết bao nhiêu?".',
      '• Xem trước khi mua: món này có làm lệch ngân sách không, kèm giá thật trên sàn.',
      '• Lập kế hoạch tiết kiệm hoặc mục tiêu, ví dụ "để dành 50 triệu trong 1 năm".',
      '• Đọc ảnh hóa đơn hoặc ảnh chuyển khoản để ghi giúp bạn.',
      'Mọi thay đổi vào sổ đều chờ bạn xác nhận trước.',
    ].join('\n');
  } else {
    return null;
  }
  return {
    mode: 'qa_general',
    turnId,
    conclusion: narrative.split('\n')[0],
    narrative,
    model: 'FinWeave',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: [],
    toolCalls: [],
    suggestedFollowUps: ['Tháng này mình tiêu ăn uống bao nhiêu?', 'Trưa ăn phở 45k', 'Tìm giúp mình tai nghe chống ồn khoảng 4 triệu'],
  };
}
