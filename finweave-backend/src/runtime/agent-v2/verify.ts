// Agent v2: kiểm câu trả lời cuối, tất định, sau model và trước người dùng.
// - Số tiền trong câu phải có nguồn: kết quả công cụ, hoặc chính người dùng nói ra (luật 9).
// - Không được nói như đã ghi sổ: chỉ có thẻ chờ Xác nhận (luật 10).
// - Chuẩn hóa cách viết ngày, tiền theo quy ước giao diện; không che hay ẩn cả câu (lỗi L-A9 của bản cũ).
import { parseVietnameseMoneyVnd } from '../ai-natural-parse.ts';
import { fmtVnd } from '../ai-routing-helpers.ts';

const UNIT: Record<string, number> = { k: 1e3, nghìn: 1e3, ngàn: 1e3, nghin: 1e3, cành: 1e3, tr: 1e6, triệu: 1e6, củ: 1e6, tỷ: 1e9, tỉ: 1e9 };

const toNum = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));

/** Các số tiền (VND) xuất hiện trong một đoạn chữ: "1.234.567 ₫", "45.000đ", "3,5 triệu", "80k". */
export function moneyFigures(text: string): number[] {
  const out: number[] = [];
  const t = String(text ?? '');
  for (const m of t.matchAll(/(\d{1,3}(?:\.\d{3})+|\d+)\s*(?:₫|đồng|VND|đ(?![\p{L}]))/giu)) out.push(toNum(m[1]!));
  for (const m of t.matchAll(/(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|cành|tr|triệu|củ|tỷ|tỉ)(?![\p{L}])/giu)) {
    out.push(Math.round(Number(m[1]!.replace(',', '.')) * UNIT[m[2]!.toLowerCase()]!));
  }
  return out.filter((n) => Number.isFinite(n) && n > 0);
}

/** Số tiền chính người dùng đã nói (câu hỏi và các lượt trước), kể cả cách nói "hai củ rưỡi". */
export function userStatedAmounts(texts: string[]): Set<number> {
  const s = new Set<number>();
  for (const t of texts) {
    for (const n of moneyFigures(t)) s.add(n);
    const spoken = parseVietnameseMoneyVnd(t);
    if (spoken && spoken > 0n) s.add(Number(spoken));
  }
  return s;
}

export function unverifiedAmounts(answer: string, known: Set<number>, user: Set<number>): number[] {
  return [...new Set(moneyFigures(answer))].filter((n) => !known.has(n) && !user.has(n));
}

// "đã ghi", "vừa lưu", "đã được xóa"... nhưng không bắt "bạn đã ghi 5 giao dịch" (nói về sổ của người dùng).
const WRITE_CLAIM = /(?<!bạn\s)(?<!bạn\s\s)(?<![\p{L}])(?:đã|vừa)\s+(?:được\s+)?(?:ghi(?:\s+(?:lại|nhận|vào))?|lưu|thêm|xóa|xoá|cập\s+nhật|sửa|hoàn\s+tác|chuyển)(?![\p{L}])/iu;

// "đã chuẩn bị thẻ", "mình tạo 2 thẻ": chỉ đúng khi lượt này thật sự có thẻ.
const CARD_CLAIM = /(?:đã|vừa)\s+(?:chuẩn bị|tạo|soạn|lập)\s+(?:sẵn\s+)?(?:\d+\s+|các\s+|hai\s+|ba\s+)?thẻ/i;

export function claimsCard(answer: string): boolean {
  return CARD_CLAIM.test(answer);
}

export function dropCardClaims(answer: string): string {
  return answer
    .split(/(?<=[.!?])\s+|\n/)
    .filter((s) => !CARD_CLAIM.test(s))
    .join(' ')
    .trim();
}

export function claimsWrite(answer: string): boolean {
  return WRITE_CLAIM.test(answer);
}

/** Bỏ các câu nói như đã ghi sổ (dùng khi model vẫn nói sai sau một lần sửa). */
export function dropWriteClaims(answer: string): string {
  return answer
    .split(/(?<=[.!?])\s+|\n/)
    .filter((s) => !WRITE_CLAIM.test(s))
    .join(' ')
    .trim();
}

/** Chuẩn hóa cách viết: ngày dd/mm/yyyy, tiền "1.234.567 ₫", bỏ tiêu đề markdown và từ kỹ thuật nội bộ. */
export function normalizeAnswer(text: string): string {
  return String(text ?? '')
    .replace(/\btháng\s+(20\d\d)-(\d\d)\b/g, (_m, y, mo) => `tháng ${Number(mo)}/${y}`)
    .replace(/\b(20\d\d)-(\d\d)-(\d\d)\b/g, (_m, y, mo, d) => `${d}/${mo}/${y}`)
    .replace(/(?<![\d.])(\d{4,})\s?(?:đ|₫|đồng|VND)(?![\p{L}])/gu, (_m, n) => fmtVnd(Number(n)))
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/Text-to-SQL/gi, 'truy vấn sổ')
    .replace(/\bSQL\b/g, 'truy vấn sổ')
    .replace(/\bRunway\b/gi, 'số ngày đủ tiền')
    .replace(/P10\s*\/\s*P50\s*\/\s*P90/gi, 'các kịch bản')
    .replace(/Price-Creep/gi, 'tăng giá âm thầm')
    .trim();
}

/** Câu đầu tiên (kết luận) cho trường `conclusion`. */
export function firstSentence(text: string): string {
  const first = text.split(/\n|(?<=[.!?])\s+/).find((s) => s.trim().length > 0) ?? text;
  return first.trim().slice(0, 280);
}

/** Bỏ các câu có số tiền không có nguồn (FR-AI-09, sau khi model đã được sửa một lần mà vẫn sai). */
export function dropSentencesWith(answer: string, bad: number[]): string {
  return answer
    .split(/(?<=[.!?])\s+|\n/)
    .filter((s) => !moneyFigures(s).some((n) => bad.includes(n)))
    .join(' ')
    .trim();
}

const DIGEST_LABELS: Record<string, string> = {
  ky: 'Kỳ',
  tong_chi: 'Tổng chi',
  tong_thu: 'Tổng thu',
  chenh_lech_thu_tru_chi: 'Thu trừ chi',
  thay_doi: 'Thay đổi so với kỳ trước',
  thu_nhap_thang: 'Thu nhập tháng',
  chi_tu_dau_thang_den_nay: 'Chi từ đầu tháng đến nay',
  chi_binh_quan_mot_thang: 'Chi bình quân một tháng',
  du_kien_cuoi_thang: 'Dự kiến cuối tháng',
  gia: 'Giá',
  ket_luan: 'Kết luận',
};

/** Câu mẫu điền số thẳng từ kết quả công cụ: các cặp "nhãn: giá trị" có tiền hoặc phần trăm. */
export function digestOf(out: unknown, limit = 8): string[] {
  const lines: string[] = [];
  const walk = (v: unknown, depth: number) => {
    if (lines.length >= limit || depth > 3 || !v || typeof v !== 'object') return;
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (lines.length >= limit) return;
      const label = DIGEST_LABELS[k] ?? (/[^\x00-\x7F]/.test(k) ? k : '');
      if (typeof val === 'string' && label && (/₫|%/.test(val) || k === 'ky' || k === 'ket_luan')) lines.push(`${label}: ${val}`);
      else if (val && typeof val === 'object' && !Array.isArray(val)) walk(val, depth + 1);
    }
  };
  walk(out, 0);
  return lines;
}
