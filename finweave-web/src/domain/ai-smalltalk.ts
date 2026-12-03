import type { AiAgentResponse } from '../services/ai-agent';

/**
 * Câu chào và câu hỏi "bạn làm được gì" (phản hồi 01/12/2026: hỏi "Alo bạn có thể làm những gì cho tôi?"
 * mà Trợ lý trả về bảng dòng tiền). Trả lời ngắn, tự nhiên, không gọi công cụ và không đọc sổ.
 * Chỉ dùng ở chế độ dữ liệu mẫu; bản có backend để mô hình ngôn ngữ tự trả lời.
 */
const fold = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

const CAPABILITY_RE =
  /\b(?:ban|em|finweave|tro ly)?\s*(?:co the|lam duoc|giup duoc|biet)\s*(?:lam\s*)?(?:nhung\s*)?(?:gi|viec gi|chuyen gi)\b|\bban la ai\b|\bgioi thieu (?:ve )?ban\b|\bhuong dan (?:su dung|dung)\b/;
const GREETING_RE = /^(?:alo|a lo|xin chao|chao|hello|hi|hey|chao ban|chao em)[\s!.,?]*$/;
const THANKS_RE = /^(?:cam on|thank|thanks|cam on ban|ok cam on)[\s!.,a-z]*$/;
const FINANCE_SIGNAL_RE =
  /\b(?:tien|chi|thu|tieu|xai|ngan sach|muc tieu|ke hoach|so du|tai khoan|giao dich|hoa don|an uong|ca phe|di lai|mua sam|vang|co phieu|lai suat|thue|tra gop|vay|no|luong|du phong|plan|aim|ocr|tai nghe|laptop|iphone|spend|spent|income|expense|budget|balance|goal|gold|stock)\b|#[a-z0-9_-]+|\d+\s*(?:k|tr|trieu|ty|cu|lit|xi|canh|nghin|ngan|dong|vnd|₫|%)/u;
const META_CONFUSION_RE =
  /(?:\b(?:khong|ko|k)\s*hieu\s+(?:tao|minh|toi|em|anh|gi)\b|\b(?:khong|ko|k)\s*hieu\s*(?:noi\s*gi|a|ha|sao)\b|^(?:noi\s*(?:cai\s*)?gi\s*(?:vay|the|do)|la\s*sao|dua\s*(?:a|sao|nhau)|cai\s*gi\s*vay|gi\s*vay|sao\s*vay|ha|uhm|um|hmm|bot\s*ngao|ngao\s*a|ngu\s*(?:the|vay))[\s?!.,]*$)/u;

export function isUnclearOrGibberishInput(question: string): boolean {
  const raw = String(question ?? '').trim();
  if (!raw) return true;
  const f = fold(raw);
  const alnum = f.replace(/[^a-z0-9]/g, '');
  if (!alnum) return true;
  if (alnum.length <= 1 && !/\d/.test(alnum)) return true;
  if (FINANCE_SIGNAL_RE.test(f)) return false;
  const tokens = f.split(/[\s,.;:!?()[\]{}"'`~]+/).filter(Boolean);
  if (tokens.some((t) => /^[a-z]{8,}$/.test(t) && /[bcdfghjklmnpqrstvwxz]{6,}/.test(t))) return true;
  if (/(.)\1{4,}/.test(alnum) && tokens.length <= 2) return true;
  if (META_CONFUSION_RE.test(f)) return true;
  return false;
}

export function buildUnclearClarificationResponse(question: string): AiAgentResponse {
  const alnum = fold(question).replace(/[^a-z0-9]/g, '');
  const narrative = !alnum
    ? 'Mình đang nghe đây! Bạn muốn hỏi về chi tiêu tháng này, kiểm tra theo danh mục hay ghi nhanh một khoản thu/chi cứ nhắn tự nhiên nhé.'
    : 'Xin lỗi bạn, câu vừa rồi hơi khó giải mã nên mình chưa bắt được ý. Bạn nói rõ giúp mình đang cần gì nhé — ví dụ xem tổng chi tháng này, kiểm tra tiền ăn uống, hoặc ghi nhanh một khoản vừa chi (VD: "trưa ăn phở 45k").';
  return {
    mode: 'qa_general',
    turnId: `clarify-${Date.now()}`,
    conclusion: narrative.split('\n')[0] || narrative,
    narrative,
    model: 'finweave-local',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: [],
    toolCalls: [],
    suggestedFollowUps: ['Tháng này mình tiêu bao nhiêu tiền rồi?', 'Tháng này mình tiêu ăn uống bao nhiêu?', 'Trưa ăn phở 45k'],
  };
}

export function tryBuildSmallTalkResponse(question: string): AiAgentResponse | null {
  const q = fold(question);
  if (!q) return null;
  let narrative = '';
  if (THANKS_RE.test(q)) {
    narrative = 'Không có gì. Cần gì về tiền bạc cứ hỏi mình nhé.';
  } else if (GREETING_RE.test(q) || CAPABILITY_RE.test(q)) {
    narrative = [
      'Chào bạn, mình là Trợ lý FinWeave. Mình có thể giúp bạn:',
      '• Ghi chi tiêu bằng một câu, ví dụ "trưa ăn phở 45k".',
      '• Trả lời về tiền của bạn, ví dụ "tháng này ăn uống hết bao nhiêu?".',
      '• Xem trước khi mua: món này có làm lệch ngân sách không.',
      '• Lập kế hoạch tiết kiệm hoặc mục tiêu, ví dụ "để dành 50 triệu trong 1 năm".',
      '• Đọc ảnh hóa đơn hoặc ảnh chuyển khoản để ghi giúp bạn.',
      'Mọi thay đổi vào sổ đều chờ bạn xác nhận trước.',
    ].join('\n');
  } else {
    return null;
  }
  return {
    mode: 'qa_general',
    turnId: `smalltalk-${Date.now()}`,
    conclusion: narrative.split('\n')[0],
    narrative,
    model: 'finweave-local',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: [],
    toolCalls: [],
    suggestedFollowUps: ['Tháng này mình tiêu ăn uống bao nhiêu?', 'Trưa ăn phở 45k'],
  };
}
