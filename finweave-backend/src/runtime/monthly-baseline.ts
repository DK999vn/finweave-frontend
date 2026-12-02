/**
 * Chuẩn hóa thu/chi hàng tháng cho lập kế hoạch & AI Insight:
 * Vào đầu tháng (ngày < 25), không lấy số chi mới cộng dồn vài ngày đầu tháng làm chi tiêu cả tháng;
 * ưu tiên trung bình các tháng trước đã hoàn tất (tối đa 3 tháng gần nhất).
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
} {
  const completedKeys = [...params.allMonthBuckets.keys()]
    .filter((m) => m < params.curMonth && (params.allMonthBuckets.get(m)?.expense ?? 0) > 0)
    .sort()
    .slice(-3);

  const latestCompletedMonth = completedKeys.at(-1) ?? null;

  if (completedKeys.length === 0) {
    const monthlyIncome = params.curIncome > 0 ? params.curIncome : 25_000_000;
    const monthlyExpense = params.curNetExpense > 0 ? params.curNetExpense : Math.round(monthlyIncome * 0.62);
    return { monthlyIncome, monthlyExpense, usedPriorMonths: 0, latestCompletedMonth };
  }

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
  const avgPriorExpense = Math.round(expSum / completedKeys.length);
  const avgPriorIncome = incCount > 0 ? Math.round(incSum / incCount) : 25_000_000;

  const monthlyIncome = params.curIncome > 0 ? params.curIncome : avgPriorIncome;
  const isIncompleteMonth = params.dayOfMonth < 25;
  const monthlyExpense = isIncompleteMonth
    ? Math.max(params.curNetExpense, avgPriorExpense)
    : params.curNetExpense > 0
      ? params.curNetExpense
      : avgPriorExpense;

  return {
    monthlyIncome,
    monthlyExpense,
    usedPriorMonths: completedKeys.length,
    latestCompletedMonth,
  };
}
