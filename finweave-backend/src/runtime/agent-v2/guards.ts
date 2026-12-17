// Agent v2: chốt chặn tất định cho thẻ ghi giao dịch, chạy sau khi model gọi propose_transactions.
// Model có thể đọc sai đơn vị, đoán ngày hay đề xuất lại thẻ cũ; ba việc này không để model tự quyết.
import { fmtVnd, foldViText } from '../ai-routing-helpers.ts';
import { isShoppingDecisionQuery } from '../shopping-decision.ts';
import type { ToolCallProposal } from '../ai-function-calling.ts';
import { moneyFigures, userStatedAmounts } from './verify.ts';

/** Ngày mơ hồ: không có cách nào biết ngày cụ thể, phải hỏi lại (L-A4). So trên chữ đã bỏ dấu. */
const VAGUE_DATE = /\b(?:hom|bua) (?:truoc|no|bua)\b|\bmay (?:hom|bua|ngay) (?:truoc|nay)\b|\b(?:hoi|luc|dao) truoc\b|\btuan truoc\b/;
const EXPLICIT_DATE = /\d{1,2}\s*[/-]\s*\d{1,2}|\bngay \d|\bhom (?:nay|qua|kia)\b|\b(?:sang|trua|chieu|toi) (?:nay|qua)\b|\bthu (?:hai|ba|tu|nam|sau|bay|[2-7])\b|\bchu nhat\b/;

export function vagueDateIn(question: string): string | null {
  const q = foldViText(question);
  if (EXPLICIT_DATE.test(q)) return null;
  return q.match(VAGUE_DATE)?.[0] ?? null;
}

/** Hai thẻ ghi giống hệt nhau (cùng loại, số tiền, ngày, tài khoản, danh mục). Mô tả không tính vì model hay viết lại. */
export function sameCard(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const k = (x: Record<string, unknown>) => [x.kind, Number(x.amountVnd), x.date, x.accountId, x.toAccountId ?? '', x.category].join('|');
  return k(a) === k(b);
}

/** Câu kể từng khoản rồi nói "tổng ...": trả về các khoản cộng lại đúng bằng số tiền này (thẻ gộp), không có thì null. */
export function statedPartsOfTotal(question: string, amount: number): number[] | null {
  const q = foldViText(question);
  if (!/\b(?:tong|ca thay|tat ca|cong lai)\b/.test(q) || /\b(?:gop|ghi chung|chung mot)\b/.test(q)) return null;
  const figures = moneyFigures(question);
  if (!figures.includes(amount)) return null;
  const parts = figures.filter((n) => n > 0 && n < amount).slice(0, 10);
  for (let mask = 1; mask < 1 << parts.length; mask++) {
    const pick = parts.filter((_, i) => mask & (1 << i));
    if (pick.length >= 2 && pick.reduce((s, n) => s + n, 0) === amount) return pick;
  }
  return null;
}

export type TxGuard =
  | { ok: true }
  | { ok: false; skip: true; note: string }
  | { ok: false; needInput: { missingFields: string[]; prompt: string } }
  | { ok: false; error: string };

export interface TxGuardCtx {
  question: string;
  /** Thẻ ghi của lượt trước chưa thấy trong sổ: vẫn đang hiện trên màn hình. */
  pending: Array<Record<string, unknown>>;
  /** Số tiền công cụ đã đưa ra trong lượt này (kể cả khối trạng thái). */
  toolAmounts: Set<number>;
}

export function guardTxProposal(p: ToolCallProposal, ctx: TxGuardCtx): TxGuard {
  const a = p.args as Record<string, unknown>;
  const label = String(a.description ?? '') || 'này';
  const vague = vagueDateIn(ctx.question);
  if (vague) return { ok: false, needInput: { missingFields: ['date'], prompt: `Khoản ${label} vào ngày nào vậy bạn? Bạn nói "${vague}", mình cần ngày cụ thể để ghi đúng.` } };

  const amount = Number(a.amountVnd);
  const stated = userStatedAmounts([ctx.question]);
  if (ctx.pending.some((x) => sameCard(x, a)) && !stated.has(amount))
    return { ok: false, skip: true, note: 'Thẻ này vẫn đang hiện trên màn hình từ lượt trước; không tạo lại. Chỉ nhắc người dùng bấm Xác nhận trên thẻ đó nếu cần.' };

  const parts = statedPartsOfTotal(ctx.question, amount);
  if (parts)
    return {
      ok: false,
      error: `${fmtVnd(amount)} là tổng của các khoản người dùng đã kể (${parts.map((n) => fmtVnd(n)).join(' + ')}). Đề xuất mỗi khoản một item (${parts.map((n) => fmtVnd(n)).join(', ')}), không ghi khoản tổng.`,
    };

  const allowed = new Set([...stated, ...ctx.toolAmounts, ...ctx.pending.map((x) => Number(x.amountVnd))]);
  if (allowed.has(amount)) return { ok: true };
  if (!stated.size) return { ok: false, needInput: { missingFields: ['amountVnd'], prompt: `Khoản ${label} bao nhiêu tiền vậy bạn?` } };
  return {
    ok: false,
    error: `Số tiền ${fmtVnd(amount)} không khớp số người dùng nói (${[...stated].map((n) => fmtVnd(n)).join(', ')}). Đọc lại đơn vị: "k", "nghìn", "cành" = nghìn; "củ", "triệu", "tr" = triệu. Không tự nhân chia số tiền.`,
  };
}

// ---------- Sửa, hoàn tác giao dịch đã ghi ----------

const STOP = new Set(
  'doi sua xoa huy hoan tac giao dich khoan cai cua minh toi ban hom nay qua sang trua chieu luc vua roi danh muc so tien mo ta ghi lai cho voi va den nhe di giup nho the ve trong thang tuan nay kia do nham khong phai chu nao mot'.split(' '),
);
const SYNONYM: Array<[RegExp, string]> = [
  [/\b(?:ca phe|cafe|cf|coffee)\b/g, 'caphe'],
  [/\btra sua\b/g, 'trasua'],
];

function contentWords(s: string): string[] {
  let f = foldViText(s);
  for (const [re, to] of SYNONYM) f = f.replace(re, to);
  return f.split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && !STOP.has(w) && !/^\d/.test(w));
}

/**
 * Giao dịch model chọn để sửa/hoàn tác phải khớp khoản người dùng nhắc tới (phần câu trước "thành"/"sang"/"là").
 * Câu chỉ nói chung chung ("khoản vừa rồi") hoặc nêu đúng số tiền của giao dịch thì không chặn. Trả về lý do khi lệch.
 */
/** Câu chỉ nêu số tiền ("40k", "bốn lăm nghìn"), không nhắc khoản nào. */
export function amountOnlyAnswer(question: string): boolean {
  return userStatedAmounts([question]).size > 0 && contentWords(question.replace(/\d[\d.,]*\s*(?:k|nghìn|ngàn|cành|củ|triệu|tr|đ|₫|vnd)?/giu, ' ')).filter((w) => !/^(?:nghin|ngan|canh|cu|trieu|tr|tram|muoi|mot|hai|ba|bon|lam|nam|sau|bay|tam|chin|rui|ruoi)$/.test(w)).length === 0;
}

/**
 * Câu trả lời nói đã chuẩn bị thẻ cho một khoản người dùng nhắc tới nhưng lượt này không có thẻ nào khớp
 * (ví dụ "đã chuẩn bị thẻ cho xôi, trà đá và bao thuốc lá" khi thuốc lá chưa có giá). Trả về câu sai và tên khoản.
 */
export function claimedItemsWithoutCard(answer: string, question: string, cards: Array<Record<string, unknown>>): Array<{ sentence: string; item: string }> {
  const asked = new Set(contentWords(question));
  const have = new Set(cards.flatMap((c) => contentWords(`${String(c.description ?? '')} ${String(c.category ?? '')}`)));
  const out: Array<{ sentence: string; item: string }> = [];
  for (const sentence of answer.split(/(?<=[.!?])\s+|\n+/)) {
    if (!/thẻ/i.test(sentence) || !/chuẩn bị|tạo|lập|soạn/i.test(sentence)) continue;
    for (const seg of sentence.split(/[,;]|\s(?:và|với|cùng|cả)\s/)) {
      if (/xác nhận|kiểm tra|bấm/i.test(seg)) continue;
      const words = contentWords(seg).filter((w) => asked.has(w));
      if (!words.length || words.some((w) => have.has(w))) continue;
      const item = seg.replace(/\([^)]*\)?|\d[\d.,]*\s*₫?/g, ' ').replace(/^[\s(]*(?:cho|khoản|thêm)\s+/i, '').replace(/[\s().!?]+$/g, '').trim();
      if (item) out.push({ sentence, item });
    }
  }
  return out;
}

export function changeTargetMismatch(question: string, row: { description: string; category: string; amount: bigint }): string | null {
  const refPart = foldViText(question).split(/\s(?:thanh|sang|la|thay bang)\s/)[0] ?? '';
  const want = contentWords(refPart);
  if (!want.length || userStatedAmounts([question]).has(Number(row.amount))) return null;
  const have = new Set(contentWords(`${row.description} ${row.category}`));
  if (want.some((w) => have.has(w))) return null;
  return `Giao dịch "${row.description || row.category}" không khớp khoản người dùng nhắc tới. Tìm đúng giao dịch bằng ledger_transactions (keyword); không có thì nói rõ là không thấy khoản đó trong sổ, không chọn giao dịch khác.`;
}

/** Người dùng xin tìm shop/sản phẩm (không phải hỏi có đủ tiền mua không): phải có kết quả từ search_products. */
export function asksToFindProducts(question: string): boolean {
  const q = foldViText(question);
  if (/\b(?:shop|cua hang|cho nao ban|o dau ban|noi ban|goi y mau|mau nao)\b/.test(q)) return true;
  // "tìm" một mình còn dùng cho sổ ("tìm giao dịch cà phê"): chỉ tính khi câu là câu mua sắm.
  return /\b(?:tim|kiem)\b/.test(q) && isShoppingDecisionQuery(question);
}
