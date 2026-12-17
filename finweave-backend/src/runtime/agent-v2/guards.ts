// Agent v2: chốt chặn tất định cho thẻ ghi giao dịch, chạy sau khi model gọi propose_transactions.
// Model có thể đọc sai đơn vị, đoán ngày hay đề xuất lại thẻ cũ; ba việc này không để model tự quyết.
import { fmtVnd, foldViText } from '../ai-routing-helpers.ts';
import type { ToolCallProposal } from '../ai-function-calling.ts';
import { userStatedAmounts } from './verify.ts';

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

export function changeTargetMismatch(question: string, row: { description: string; category: string; amount: bigint }): string | null {
  const refPart = foldViText(question).split(/\s(?:thanh|sang|la|thay bang)\s/)[0] ?? '';
  const want = contentWords(refPart);
  if (!want.length || userStatedAmounts([question]).has(Number(row.amount))) return null;
  const have = new Set(contentWords(`${row.description} ${row.category}`));
  if (want.some((w) => have.has(w))) return null;
  return `Giao dịch "${row.description || row.category}" không khớp khoản người dùng nhắc tới. Tìm đúng giao dịch bằng ledger_transactions (keyword); không có thì nói rõ là không thấy khoản đó trong sổ, không chọn giao dịch khác.`;
}
