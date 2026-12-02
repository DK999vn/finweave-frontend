// Hợp nhất ngữ cảnh cho các câu hỏi tiếp nối ngắn ("còn tháng 10 thì sao?", "thế còn tuần trước?", "what about last month?").
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

const TIME_EXPR_RE =
  /\b(?:th[aá]ng\s+(?:1[0-2]|0?[1-9])(?:\s*(?:năm|\/|-)\s*\d{4})?|th[aá]ng\s+n[aà]y|th[aá]ng\s+tr[uư][oớ]c|tu[aầ]n\s+n[aà]y|tu[aầ]n\s+tr[uư][oớ]c|h[oô]m\s+nay|h[oô]m\s+qua|qu[yý]\s+n[aà]y|n[aă]m\s+n[aà]y|this\s+month|last\s+month|this\s+week|last\s+week|today|yesterday)\b/gi;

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
