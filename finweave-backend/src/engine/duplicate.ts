// Nghi trùng theo FR-REC-04: cùng tài khoản, loại, số tiền, ngày lệch tối đa 1, và mô tả giống nhau.
// Bản giống hệt ở finweave-web/src/domain/duplicate-check.ts; sửa một bên thì sửa cả hai.
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const wordsOf = (text: string) => fold(text).match(/[a-z0-9]+/g) ?? [];
// Từ chung chung: có trong hầu hết nội dung chuyển khoản nên không nói lên hai khoản giống nhau.
const COMMON = new Set(['chuyen', 'khoan', 'tien', 'thanh', 'toan', 'giao', 'dich', 'nhan', 'hang', 'hoan', 'thang', 'ngay', 'nhap', 'nguoi', 'ngan', 'vnpay', 'momo', 'zalopay']);

/** Độ giống nhau kiểu pg_trgm: tỉ lệ cụm 3 chữ chung trên tổng số cụm của hai câu. */
export function trigramSimilarity(a: string, b: string): number {
  const grams = (text: string) => new Set(wordsOf(text).flatMap((w) => { const padded = `  ${w} `; return Array.from({ length: padded.length - 2 }, (_, i) => padded.slice(i, i + 3)); }));
  const left = grams(a), right = grams(b);
  if (!left.size || !right.size) return 0;
  const shared = [...left].filter((g) => right.has(g)).length;
  return shared / (left.size + right.size - shared);
}

/** Giống từ 0,6, hoặc cùng nhắc một tên riêng (ảnh hóa đơn ghi "Siêu thị FujiMart (VnPay)", nhập tay ghi "đồ ăn FujiMart"). */
export function similarDescription(a: string, b: string): boolean {
  if (trigramSimilarity(a, b) >= 0.6) return true;
  const names = new Set(wordsOf(a).filter((w) => w.length >= 4 && !/^\d+$/.test(w) && !COMMON.has(w)));
  return wordsOf(b).some((w) => names.has(w));
}

const dayGap = (a: string, b: string) => Math.abs(Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86_400_000;

/** Trong các khoản cùng tài khoản, loại và số tiền: lấy khoản giống nhất gần ngày nhất. Chưa có mô tả thì chỉ xét ngày. */
export function pickDuplicate<T extends { date: string; description: string }>(rows: readonly T[], date: string, description?: string): T | undefined {
  return rows
    .filter((r) => dayGap(r.date, date) <= 1 && (!description?.trim() || similarDescription(r.description, description)))
    .sort((a, b) => dayGap(a.date, date) - dayGap(b.date, date) || trigramSimilarity(b.description, description ?? '') - trigramSimilarity(a.description, description ?? ''))[0];
}

export function duplicateWarning(row: { date: string; description: string; amount: string }): string {
  const amount = row.amount.replace(/^-/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `Có thể trùng: ngày ${row.date.split('-').reverse().join('/')} bạn đã ghi "${row.description.slice(0, 120)}", ${amount} ₫, cùng tài khoản này. Nếu là hai khoản khác nhau, cứ bấm Xác nhận.`;
}
