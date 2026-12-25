/**
 * Chuẩn hóa thu/chi hàng tháng cho lập kế hoạch & AI Insight:
 * Vào đầu tháng (ngày < 25), không lấy số chi mới cộng dồn vài ngày đầu tháng làm chi tiêu cả tháng;
 * ưu tiên trung bình các tháng trước đã hoàn tất (tối đa 3 tháng gần nhất).
 * Sổ chưa ghi thu (hoặc chi) thì trả 0, không điền số thay người dùng.
 */
export interface MonthBucket {
  income: number;
  expense: number;
}

export function computeMonthlyBaseline(params: {
  allMonthBuckets: ReadonlyMap<string, MonthBucket>;
  curMonth: string;
  curIncome: number;
  curNetExpense: number;
  dayOfMonth: number;
}): {
  monthlyIncome: number;
  monthlyExpense: number;
  usedPriorMonths: number;
  latestCompletedMonth: string | null;
  /** Các tháng đã dùng để ra mức chi: các tháng trước (lấy trung bình) hoặc chính tháng này. */
  expenseMonths: string[];
} {
  const completedKeys = [...params.allMonthBuckets.keys()]
    .filter((m) => m < params.curMonth && (params.allMonthBuckets.get(m)?.expense ?? 0) > 0)
    .sort()
    .slice(-3);

  const latestCompletedMonth = completedKeys.at(-1) ?? null;

  let incSum = 0;
  let expSum = 0;
  let incCount = 0;
  for (const m of completedKeys) {
    const b = params.allMonthBuckets.get(m)!;
    expSum += b.expense;
    if (b.income > 0) {
      incSum += b.income;
      incCount += 1;
    }
  }
  const avgPriorExpense = completedKeys.length > 0 ? Math.round(expSum / completedKeys.length) : 0;
  const avgPriorIncome = incCount > 0 ? Math.round(incSum / incCount) : 0;

  const isIncompleteMonth = params.dayOfMonth < 25;
  const monthlyIncome = isIncompleteMonth
    ? Math.max(params.curIncome, avgPriorIncome)
    : params.curIncome > 0
      ? params.curIncome
      : avgPriorIncome;
  const useCurrentExpense = params.curNetExpense > 0 && (!isIncompleteMonth || params.curNetExpense >= avgPriorExpense);

  return {
    monthlyIncome,
    monthlyExpense: useCurrentExpense ? params.curNetExpense : avgPriorExpense,
    usedPriorMonths: completedKeys.length,
    latestCompletedMonth,
    expenseMonths: useCurrentExpense ? [params.curMonth] : completedKeys,
  };
}
