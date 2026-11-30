// FR-PLAN-01 mục 3 (Hành vi §5.4): cảnh báo ngân sách ở 80% và 100%, mỗi danh mục một cảnh báo theo ngưỡng cao nhất
// đã chạm trong kỳ; từ ngày 10 dự báo ngày sẽ vượt theo tốc độ chi. Tiền là số nguyên VND dạng chuỗi, tính bằng bigint.
export interface BudgetRowLike { category: string; limit: string; spent: string }
export interface BudgetAlert { category: string; level: 80 | 100; limit: bigint; spent: bigint }
export interface BudgetForecast { category: string; overrunDate: string; limit: bigint; spent: bigint }

const big = (v: string) => BigInt(/^-?\d+$/.test(v) ? v : '0');

export function budgetAlerts(rows: readonly BudgetRowLike[]): BudgetAlert[] {
  const out: BudgetAlert[] = [];
  for (const r of rows) {
    const limit = big(r.limit), spent = big(r.spent);
    if (limit <= 0n) continue;
    if (spent >= limit) out.push({ category: r.category, level: 100, limit, spent });
    else if (spent * 5n >= limit * 4n) out.push({ category: r.category, level: 80, limit, spent });
  }
  return out;
}

/** Từ ngày 10 của tháng: chi đều theo tốc độ hiện tại thì ngày nào chạm hạn mức (chỉ khi rơi vào trong tháng). */
export function budgetForecasts(rows: readonly BudgetRowLike[], today: string, month: string): BudgetForecast[] {
  if (!today.startsWith(month) || Number(today.slice(8, 10)) < 10) return [];
  const daysElapsed = BigInt(Number(today.slice(8, 10)));
  const [y, m] = month.split('-').map(Number);
  const monthDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const out: BudgetForecast[] = [];
  for (const r of rows) {
    const limit = big(r.limit), spent = big(r.spent);
    if (limit <= 0n || spent <= 0n || spent >= limit) continue;
    // Ngày thứ d đạt hạn mức khi spent/daysElapsed × d ≥ limit → d = ceil(limit × daysElapsed / spent).
    const day = Number((limit * daysElapsed + spent - 1n) / spent);
    if (day <= monthDays) out.push({ category: r.category, overrunDate: `${month}-${String(day).padStart(2, '0')}`, limit, spent });
  }
  return out;
}
