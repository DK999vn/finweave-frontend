// Hợp nhất ngữ cảnh cho các câu hỏi tiếp nối ngắn ("còn tháng 10 thì sao?", "thế còn tuần trước?", "ví momo", "40k").
import { parseVietnameseMoneyVnd } from './ai-natural-parse.ts';
import { namesPurchase } from './ai-natural-record.ts';

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

const TIME_EXPR_RE =
  /\b(?:th[aá]ng\s+(?:1[0-2]|0?[1-9])(?:\s*(?:năm|\/|-)\s*\d{4})?|th[aá]ng\s+n[aà]y|th[aá]ng\s+tr[uư][oớ]c|tu[aầ]n\s+n[aà]y|tu[aầ]n\s+tr[uư][oớ]c|h[oô]m\s+nay|h[oô]m\s+qua|qu[yý]\s+n[aà]y|n[aă]m\s+n[aà]y|this\s+month|last\s+month|this\s+week|last\s+week|today|yesterday)\b/gi;

export function resolvePendingRecordFollowUp(
  question: string,
  history?: ReadonlyArray<{ role: string; content: string }>,
): { mergedQuestion: string; kind: 'account' | 'amount' | 'category' | 'date' } | null {
  const clean = String(question ?? '').trim();
  if (!clean || !history?.length || clean.length > 60 || clean.includes('?')) return null;
  // "hôm qua đổ xăng 60k" có đủ món và tiền: là khoản mới, không ghép vào câu đang chờ.
  if (parseVietnameseMoneyVnd(clean) !== null && namesPurchase(clean)) return null;

  let lastAssistantIdx = -1;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i]?.role === 'assistant' && history[i]!.content.trim()) {
      lastAssistantIdx = i;
      break;
    }
  }
  if (lastAssistantIdx < 0 || lastAssistantIdx < history.length - 2) return null;
  const lastAssistant = history[lastAssistantIdx]!.content;
  let prevUser: string | null = null;
  for (let i = lastAssistantIdx - 1; i >= 0; i--) {
    if (history[i]?.role === 'user' && history[i]!.content.trim()) {
      prevUser = history[i]!.content.trim();
      break;
    }
  }
  if (!prevUser) return null;

  const laFold = fold(lastAssistant);
  const f = fold(clean);
  if (/\b(?:tu\s+tai\s+khoan\s+nao|tai\s+khoan\s+nao|vi\s+nao)\b/.test(laFold) && clean.length <= 40) {
    return { mergedQuestion: `${prevUser} bằng ${clean}`, kind: 'account' };
  }
  if (/\b(?:so\s+tien\s+bao\s+nhieu|bao\s+nhieu\s+dong)\b/.test(laFold) && parseVietnameseMoneyVnd(clean) !== null) {
    return { mergedQuestion: `${prevUser} ${clean}`, kind: 'amount' };
  }
  if (/\bthuoc\s+danh\s+muc\s+nao\b/.test(laFold) && clean.length <= 40 && parseVietnameseMoneyVnd(clean) === null) {
    return { mergedQuestion: `${prevUser} (danh mục ${clean})`, kind: 'category' };
  }
  if (
    /\b(?:phat\s+sinh\s+ngay\s+nao|ngay\s+nao\s+cu\s+the)\b/.test(laFold) &&
    /\b(?:hom\s+qua|hom\s+kia|hom\s+nay|ngay\s+\d|thu\s*[2-7]|chu\s+nhat|\d{1,2}[/-]\d{1,2})\b/.test(f)
  ) {
    const replaced = prevUser.replace(/\b(?:hôm\s+trước|bữa\s+trước|hôm\s+bữa|mấy\s+hôm\s+trước|vài\s+hôm\s+trước|hồi\s+trước|tuần\s+trước|tháng\s+trước)\b/iu, clean);
    return { mergedQuestion: replaced !== prevUser ? replaced : `${prevUser} ${clean}`, kind: 'date' };
  }
  return null;
}

export function resolveFollowUpUtterance(
  question: string,
  history: ReadonlyArray<{ role: string; content: string }>,
): string {
  const clean = question.trim();
  if (!clean || !history.length || clean.length > 72) return question;
  const f = fold(clean);

  const isElliptical =
    /^(?:con|the\s*con|vay\s*con|va\s*con|and|what\s*about|how\s*about)\b/.test(f) ||
    /\b(?:thi\s*sao|thi\s*the\s*nao)\b/.test(f);
  if (!isElliptical) return question;

  const newPeriod = clean.match(TIME_EXPR_RE)?.[0];
  if (!newPeriod) return question;

  // Tìm lượt hỏi gần nhất của người dùng (bỏ qua chính câu chào/tiếp nối ngắn trước đó nếu cần).
  const prevUser = [...history]
    .reverse()
    .find((h) => h.role === 'user' && h.content.trim().length > 8 && fold(h.content) !== f);
  if (!prevUser) return question;

  const prev = prevUser.content.trim();
  if (TIME_EXPR_RE.test(prev)) {
    return prev.replace(TIME_EXPR_RE, newPeriod).replace(/\s+/g, ' ').trim();
  }
  return `${prev.replace(/[?!.]+$/, '')} ${newPeriod}?`;
}
