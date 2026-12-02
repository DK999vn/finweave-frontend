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
