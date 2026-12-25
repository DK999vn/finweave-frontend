// FR-PLAN-01 mục 3 (Hành vi §5.4): cảnh báo ngân sách ở 80% và 100%, mỗi danh mục một cảnh báo theo ngưỡng cao nhất
// đã chạm trong kỳ; từ ngày 10 dự báo ngày sẽ vượt theo tốc độ chi. Tiền là số nguyên VND dạng chuỗi, tính bằng bigint.
import type { Event } from './model';

export interface BudgetPayment { date: string; amount: string }
export interface BudgetRowLike { category: string; limit: string; spent: string; payments?: readonly BudgetPayment[] }
export interface BudgetAlert { category: string; level: 80 | 100; limit: bigint; spent: bigint; over: bigint }
export interface BudgetForecast { category: string; overrunDate: string; limit: bigint; spent: bigint }

const big = (v: string) => BigInt(/^-?\d+$/.test(v) ? v : '0');
const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;

/** Từng khoản đã chi của một dòng ngân sách, theo danh sách mã giao dịch mà `monthlyBudget` trả về. */
export function budgetPayments(events: readonly Event[], ids: readonly string[]): BudgetPayment[] {
  const wanted = new Set(ids);
  return events.filter((e) => wanted.has(e.id)).map((e) => ({ date: e.date.slice(0, 10), amount: (e.kind === 'refund' ? '-' : '') + e.amount }));
}

export function budgetAlerts(rows: readonly BudgetRowLike[]): BudgetAlert[] {
  const out: BudgetAlert[] = [];
  for (const r of rows) {
    const limit = big(r.limit), spent = big(r.spent);
    if (limit <= 0n) continue;
    if (spent >= limit) out.push({ category: r.category, level: 100, limit, spent, over: spent - limit });
    else if (spent * 5n >= limit * 4n) out.push({ category: r.category, level: 80, limit, spent, over: 0n });
  }
  return out;
}

/**
 * Từ ngày 10 của tháng: giữ tốc độ chi hiện tại thì ngày nào chạm hạn mức (chỉ khi rơi vào trong tháng).
 * Cần chi ở ít nhất 3 ngày khác nhau mới gọi là tốc độ. Một khoản chiếm từ nửa tổng chi trở lên (tiền nhà, học phí) là trả
 * một lần: vẫn tính vào số đã chi nhưng không nhân lên theo ngày.
 */
export function budgetForecasts(rows: readonly BudgetRowLike[], today: string, month: string): BudgetForecast[] {
  if (!today.startsWith(month) || Number(today.slice(8, 10)) < 10) return [];
  const daysElapsed = BigInt(Number(today.slice(8, 10)));
  const [y, m] = month.split('-').map(Number);
  const monthDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const out: BudgetForecast[] = [];
  for (const r of rows) {
    const limit = big(r.limit), spent = big(r.spent);
    if (limit <= 0n || spent <= 0n || spent >= limit) continue;
    const paid = (r.payments ?? []).map((p) => ({ date: p.date, amount: big(p.amount) })).filter((p) => p.amount > 0n);
    if (new Set(paid.map((p) => p.date)).size < 3) continue;
    const largest = paid.reduce((a, p) => (p.amount > a ? p.amount : a), 0n);
    const once = largest * 2n >= spent ? largest : 0n;
    const steady = spent - once;
    if (steady <= 0n) continue;
    // Ngày thứ d chạm hạn mức khi once + steady/daysElapsed × d ≥ limit.
    const day = Number(ceilDiv((limit - once) * daysElapsed, steady));
    if (day <= monthDays) out.push({ category: r.category, overrunDate: `${month}-${String(day).padStart(2, '0')}`, limit, spent });
  }
  return out;
}
