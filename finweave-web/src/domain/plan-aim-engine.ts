import { computeMonthlyBaseline } from './monthly-baseline';

export type PlanAimSheetKey = 'goals' | 'fiveYear' | 'whatIf';

export type PlanAimCellValue = string | number;

export interface PlanAimGoalItem {
  id: string;
  group: 'income' | 'savings' | 'expense';
  label: string;
  goal: number;
  actual: number;
}

export interface PlanAimYearRow {
  id: string;
  group: 'revenue' | 'expense' | 'asset' | 'liability';
  label: string;
  y1: number;
  y2: number;
  y3: number;
  y4: number;
  y5: number;
}

export interface PlanAimLoanRow {
  id: string;
  name: string;
  startYear: string;
  principal: number;
  annualRate: number;
  months: number;
}

export interface PlanAimWhatIfFixedItem {
  id: string;
  label: string;
  annualCost: number;
  s1: boolean;
  s2: boolean;
  s3: boolean;
  s4: boolean;
}

export interface PlanAimWhatIfVariableItem {
  id: string;
  label: string;
  monthlyBase: number;
  s1Pct: number;
  s2Pct: number;
  s3Pct: number;
  s4Pct: number;
}

export interface PlanAimWhatIfIncomeItem {
  id: string;
  label: string;
  annualBase: number;
  s1: boolean;
  s2: boolean;
  s3: boolean;
  s4: boolean;
}

export interface GoalMilestone {
  label: string;
  monthIndex: number;
  date: string;
  cumulativeSavedVnd: number;
  targetPct: number;
}

export interface GoalYearlySchedule {
  year: number;
  annualContributionVnd: number;
  annualReturnOrInterestVnd: number;
  endingBalanceVnd: number;
  progressPct: number;
}

export interface GoalRoadmapResult {
  goalType: 'house' | 'car' | 'debt' | 'emergency' | 'custom';
  goalName: string;
  targetVnd: number;
  currentSavingsVnd: number;
  remainingNeededVnd: number;
  horizonMonths: number;
  dueDate: string;
  monthlyIncomeActualVnd: number;
  monthlyExpenseActualVnd: number;
  actualMonthlySurplusVnd: number;
  requiredMonthlySavingVnd: number;
  pmtMonthlyVnd: number;
  annualReturnRate: number;
  feasible: boolean;
  shortfallPerMonthVnd: number;
  projectedCompletionMonths: number;
  assumptions: string[];
  recommendations: string[];
  milestones: GoalMilestone[];
  yearlySchedule: GoalYearlySchedule[];
  suggestedBudgetAdjustments: {
    category: string;
    currentVnd: number;
    suggestedVnd: number;
    monthlySaveVnd: number;
  }[];
}

export interface PlanAimWorkbook {
  version: number;
  updatedAt: string;
  title: string;
  currency: 'VND';
  goalsSheet: {
    periodLabel: string;
    startingBalanceGoal: number;
    startingBalanceActual: number;
    items: PlanAimGoalItem[];
  };
  fiveYearSheet: {
    startYear: number;
    inflationRate: number;
    annualGrowthRate: number;
    cashInBankY1: number;
    items: PlanAimYearRow[];
    loans: PlanAimLoanRow[];
  };
  whatIfSheet: {
    scenarioNames: [string, string, string, string];
    fixedItems: PlanAimWhatIfFixedItem[];
    variableItems: PlanAimWhatIfVariableItem[];
    incomeItems: PlanAimWhatIfIncomeItem[];
  };
  activeGoalPlan?: GoalRoadmapResult | null;
}

export interface EvaluatedCell {
  ref: string;
  sheet: PlanAimSheetKey;
  label: string;
  formula?: string;
  raw: PlanAimCellValue;
  formatted: string;
}

export interface EvaluatedScenarioSummary {
  key: 's1' | 's2' | 's3' | 's4';
  name: string;
  fixedCost: number;
  variableCost: number;
  totalCost: number;
  totalIncome: number;
  margin: number;
  marginPct: number;
  pctOfIncomeSpent: number;
}

export interface EvaluatedYearColumn {
  yearIndex: number;
  yearLabel: string;
  revenue: number;
  expenses: number;
  ebitda: number;
  interest: number;
  netIncome: number;
  savingsMarginPct: number;
  cash: number;
  otherAssets: number;
  totalAssets: number;
  liabilities: number;
  netWorth: number;
  debtRatio: number;
  currentRatio: number;
  workingCapital: number;
  assetsToEquity: number;
  debtToEquity: number;
  operatingCashFlow: number;
  financingCashFlow: number;
  endingCash: number;
}

export interface EvaluatedWorkbook {
  goals: {
    incomeGoal: number;
    incomeActual: number;
    savingsGoal: number;
    savingsActual: number;
    expenseGoal: number;
    expenseActual: number;
    netCashflowGoal: number;
    netCashflowActual: number;
    endingBalanceGoal: number;
    endingBalanceActual: number;
    itemsWithDiff: (PlanAimGoalItem & { diff: number; pctAchieved: number })[];
  };
  fiveYear: {
    years: EvaluatedYearColumn[];
    loans: (PlanAimLoanRow & { monthlyPayment: number; annualDebtService: number })[];
    totalAnnualDebtService: number;
  };
  whatIf: {
    scenarios: [
      EvaluatedScenarioSummary,
      EvaluatedScenarioSummary,
      EvaluatedScenarioSummary,
      EvaluatedScenarioSummary,
    ];
    totalFixedAll: number;
    totalIncomeAll: number;
  };
  cellsByRef: Record<string, EvaluatedCell>;
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

export const fmtVnd = (v: number): string =>
  `${new Intl.NumberFormat('vi-VN').format(Math.round(Number.isFinite(v) ? v : 0))} ₫`;

export function calcPmt(ratePerPeriod: number, nper: number, pv: number): number {
  if (!Number.isFinite(nper) || nper <= 0) return 0;
  if (!Number.isFinite(pv) || pv === 0) return 0;
  if (!Number.isFinite(ratePerPeriod) || Math.abs(ratePerPeriod) < 1e-12) {
    return -pv / nper;
  }
  const factor = Math.pow(1 + ratePerPeriod, nper);
  return -(pv * ratePerPeriod * factor) / (factor - 1);
}

export function calcSinkingFundMonthly(
  rateMonthly: number,
  nper: number,
  targetFv: number,
  currentPv: number,
): number {
  if (!Number.isFinite(nper) || nper <= 0) return Math.max(0, targetFv - currentPv);
  if (!Number.isFinite(rateMonthly) || rateMonthly <= 0) {
    return Math.max(0, targetFv - currentPv) / nper;
  }
  const fvCurrent = currentPv * Math.pow(1 + rateMonthly, nper);
  const gap = Math.max(0, targetFv - fvCurrent);
  if (gap <= 0) return 0;
  return (gap * rateMonthly) / (Math.pow(1 + rateMonthly, nper) - 1);
}

function summarizeLedgerSnapshot(storeOrFacts: any, clockIso: string) {
  const vnToday = new Date((Date.parse(clockIso || '') || Date.now()) + 7 * 3600_000).toISOString().slice(0, 10);
  const curMonth = vnToday.slice(0, 7);
  const dayOfMonth = Number(vnToday.slice(8, 10)) || 15;
  const accounts = (storeOrFacts?.accounts ?? []).filter(
    (a: any) => !(a.payload?.archived ?? a.archived),
  );
  const events = storeOrFacts?.events ?? [];
  const balances = new Map<string, number>();

  for (const a of accounts) {
    const id = a.id;
    const opening = Number(a.payload?.opening?.value ?? a.payload?.openingBalance?.value ?? a.opening ?? 0);
    balances.set(id, Number.isFinite(opening) ? opening : 0);
  }

  let curIncome = 0;
  let curExpense = 0;
  let curRefund = 0;
  const monthExpenseByCat = new Map<string, number>();
  const priorMonthExpenseByCat = new Map<string, Map<string, number>>();
  const allMonthBuckets = new Map<string, { income: number; expense: number }>();

  for (const raw of events) {
    const p = raw.payload ?? raw;
    const posting = p.posting ?? raw.posting ?? 'posted';
    const isReversal = Boolean(p.reversalOf || raw.reversal);
    if (posting !== 'posted' || isReversal) continue;

    const amt = Number(p.amount?.value ?? p.amount ?? 0);
    if (!Number.isFinite(amt)) continue;
    const accId = p.accountId ?? p.account ?? '';
    const toId = p.toAccountId ?? p.toAccount ?? '';

    if (p.kind === 'income' || p.kind === 'refund') {
      balances.set(accId, (balances.get(accId) ?? 0) + amt);
    } else if (p.kind === 'expense' || p.kind === 'investment') {
      balances.set(accId, (balances.get(accId) ?? 0) - amt);
    } else if (p.kind === 'transfer' && toId) {
      balances.set(accId, (balances.get(accId) ?? 0) - amt);
      balances.set(toId, (balances.get(toId) ?? 0) + amt);
    }

    if (p.kind === 'opening') continue;
    const dateStr = String(p.date ?? '');
    const mKey = dateStr.slice(0, 7);
    if (mKey) {
      const bucket = allMonthBuckets.get(mKey) ?? { income: 0, expense: 0 };
      if (p.kind === 'income') bucket.income += amt;
      if (p.kind === 'expense') {
        bucket.expense += amt;
        if (mKey < curMonth) {
          const catMap = priorMonthExpenseByCat.get(mKey) ?? new Map<string, number>();
          const cat = String(p.category || 'Chưa phân loại');
          catMap.set(cat, (catMap.get(cat) ?? 0) + amt);
          priorMonthExpenseByCat.set(mKey, catMap);
        }
      }
      if (p.kind === 'refund') bucket.expense = Math.max(0, bucket.expense - amt);
      allMonthBuckets.set(mKey, bucket);
    }

    if (mKey === curMonth) {
      if (p.kind === 'income') curIncome += amt;
      else if (p.kind === 'refund') curRefund += amt;
      else if (p.kind === 'expense') {
        curExpense += amt;
        const cat = String(p.category || 'Chưa phân loại');
        monthExpenseByCat.set(cat, (monthExpenseByCat.get(cat) ?? 0) + amt);
      }
    }
  }

  let totalCash = 0;
  for (const v of balances.values()) totalCash += v;
  totalCash = Math.max(0, totalCash);

  const curNetExpense = Math.max(0, curExpense - curRefund);
  const baseline = computeMonthlyBaseline({
    allMonthBuckets,
    curMonth,
    curIncome,
    curNetExpense,
    dayOfMonth,
  });
  const monthlyIncome = baseline.monthlyIncome;
  const monthlyExpense = baseline.monthlyExpense;

  const budgets = storeOrFacts?.monthlyBudgets ?? storeOrFacts?.budgets ?? [];
  const curBudget = budgets.find((b: any) => (b.payload?.month ?? b.month) === curMonth);
  const budgetCategories: { category: string; amount: number }[] = (
    curBudget?.payload?.categories ??
    curBudget?.categories ??
    []
  ).map((c: any) => ({
    category: String(c.category),
    amount: Number(c.amount ?? 0),
  }));

  const effectiveCatMap =
    dayOfMonth < 15 && baseline.latestCompletedMonth && priorMonthExpenseByCat.get(baseline.latestCompletedMonth)?.size
      ? priorMonthExpenseByCat.get(baseline.latestCompletedMonth)!
      : monthExpenseByCat;

  const categories = [...effectiveCatMap.entries()]
    .map(([category, actual]) => {
      const target = budgetCategories.find((b) => b.category === category)?.amount;
      return {
        category,
        actual,
        goal: target && target > 0 ? target : Math.round(actual * 0.9),
      };
    })
    .sort((a, b) => b.actual - a.actual);

  if (categories.length === 0) {
    categories.push(
      { category: 'Ăn uống', goal: 4_500_000, actual: Math.round(monthlyExpense * 0.34) },
      { category: 'Nhà ở & Hóa đơn', goal: 5_000_000, actual: Math.round(monthlyExpense * 0.32) },
      { category: 'Đi lại', goal: 2_000_000, actual: Math.round(monthlyExpense * 0.16) },
      { category: 'Mua sắm & Dịch vụ số', goal: 2_500_000, actual: Math.round(monthlyExpense * 0.18) },
    );
  }

  return {
    curMonth,
    totalCash,
    monthlyIncome,
    monthlyExpense,
    monthlySurplus: monthlyIncome - monthlyExpense,
    categories,
  };
}

export function syncWorkbookActualsFromLedger(
  workbook: PlanAimWorkbook,
  storeOrFacts: any,
  clockIso: string,
): PlanAimWorkbook {
  const fresh = buildWorkbookFromLedger(storeOrFacts, clockIso, null);
  const items = workbook.goalsSheet.items.map((item) => {
    const itemNorm = fold(item.label).trim();
    const matched =
      fresh.goalsSheet.items.find((x) => {
        if (x.group !== item.group) return false;
        if (item.group === 'expense') return fold(x.label).trim() === itemNorm;
        return x.id === item.id || fold(x.label).trim() === itemNorm;
      }) ?? null;
    return matched ? { ...item, actual: matched.actual } : item;
  });
  for (const fx of fresh.goalsSheet.items) {
    if (fx.group !== 'expense' || fx.actual <= 0) continue;
    const norm = fold(fx.label).trim();
    if (!items.some((it) => it.group === 'expense' && fold(it.label).trim() === norm)) {
      items.push({ ...fx, id: `sync-${norm.replace(/[^a-z0-9]+/g, '-')}` });
    }
  }
  return {
    ...workbook,
    goalsSheet: {
      ...workbook.goalsSheet,
      periodLabel: fresh.goalsSheet.periodLabel,
      startingBalanceActual: fresh.goalsSheet.startingBalanceActual,
      items,
    },
  };
}

export function buildWorkbookFromLedger(
  storeOrFacts: any,
  clockIso: string,
  existing?: PlanAimWorkbook | null,
): PlanAimWorkbook {
  if (existing && existing.goalsSheet && existing.fiveYearSheet && existing.whatIfSheet) {
    return existing;
  }

  const snap = summarizeLedgerSnapshot(storeOrFacts, clockIso);
  const startYear = Number((clockIso || '2026-01-01').slice(0, 4)) || 2026;
  const gRate = 0.08;
  const eRate = 0.05;
  const project5Y = (base: number, rate: number): [number, number, number, number, number] => [
    Math.round(base),
    Math.round(base * (1 + rate)),
    Math.round(base * Math.pow(1 + rate, 2)),
    Math.round(base * Math.pow(1 + rate, 3)),
    Math.round(base * Math.pow(1 + rate, 4)),
  ];

  const annualInc = snap.monthlyIncome * 12;
  const annualExp = snap.monthlyExpense * 12;
  const [r1, r2, r3, r4, r5] = project5Y(annualInc, gRate);
  const [b1, b2, b3, b4, b5] = project5Y(Math.round(annualInc * 0.12), 0.1);
  const [ex1, ex2, ex3, ex4, ex5] = project5Y(Math.round(annualExp * 0.6), eRate);
  const [lv1, lv2, lv3, lv4, lv5] = project5Y(Math.round(annualExp * 0.4), eRate);
  const cashStart = Math.max(snap.totalCash, 50_000_000);

  const items: PlanAimGoalItem[] = [
    {
      id: 'inc-salary',
      group: 'income',
      label: 'Thu nhập chính & Lương',
      goal: Math.round(snap.monthlyIncome),
      actual: Math.round(snap.monthlyIncome),
    },
    {
      id: 'inc-extra',
      group: 'income',
      label: 'Thưởng / Thu phụ / Hoàn tiền',
      goal: Math.round(snap.monthlyIncome * 0.1),
      actual: Math.round(snap.monthlyIncome * 0.05),
    },
    {
      id: 'sav-reserve',
      group: 'savings',
      label: 'Tích lũy Mục tiêu & Quỹ dự phòng',
      goal: Math.round(Math.max(snap.monthlyIncome * 0.25, snap.monthlySurplus)),
      actual: Math.round(Math.max(0, snap.monthlySurplus)),
    },
    ...snap.categories.slice(0, 6).map((c, idx) => ({
      id: `exp-${idx + 1}`,
      group: 'expense' as const,
      label: c.category,
      goal: Math.round(c.goal),
      actual: Math.round(c.actual),
    })),
  ];

  return {
    version: 1,
    updatedAt: clockIso || new Date().toISOString(),
    title: 'Bảng tính Plan & Aim Tài chính Cá nhân',
    currency: 'VND',
    goalsSheet: {
      periodLabel: `Kỳ ${snap.curMonth}`,
      startingBalanceGoal: cashStart,
      startingBalanceActual: cashStart,
      items,
    },
    fiveYearSheet: {
      startYear,
      inflationRate: 0.04,
      annualGrowthRate: gRate,
      cashInBankY1: cashStart,
      items: [
        { id: 'rev-1', group: 'revenue', label: 'Thu nhập chính (Lương & Hợp đồng)', y1: r1, y2: r2, y3: r3, y4: r4, y5: r5 },
        { id: 'rev-2', group: 'revenue', label: 'Thu nhập phụ & Lợi tức tích lũy', y1: b1, y2: b2, y3: b3, y4: b4, y5: b5 },
        { id: 'opx-1', group: 'expense', label: 'Chi phí thiết yếu (Nhà ở, Ăn uống, Hóa đơn)', y1: ex1, y2: ex2, y3: ex3, y4: ex4, y5: ex5 },
        { id: 'opx-2', group: 'expense', label: 'Chi tiêu sinh hoạt, Đi lại & Dịch vụ', y1: lv1, y2: lv2, y3: lv3, y4: lv4, y5: lv5 },
        { id: 'ast-1', group: 'asset', label: 'Tài sản tích lũy mục tiêu (Nhà / Xe / Quỹ)', y1: Math.round(cashStart * 0.4), y2: Math.round(cashStart * 0.8), y3: Math.round(cashStart * 1.4), y4: Math.round(cashStart * 2.1), y5: Math.round(cashStart * 3) },
        { id: 'lia-1', group: 'liability', label: 'Nghĩa vụ ngắn hạn & Dư nợ vay (nếu có)', y1: 0, y2: 0, y3: 0, y4: 0, y5: 0 },
      ],
      loans: [
        {
          id: 'loan-1',
          name: 'Khoản vay mục tiêu tham chiếu (chưa kích hoạt)',
          startYear: `Y${startYear}`,
          principal: 0,
          annualRate: 0.085,
          months: 120,
        },
      ],
    },
    whatIfSheet: {
      scenarioNames: ['Kịch bản Cơ sở', 'Tăng thu nhập (+20%)', 'Thắt chặt chi (-15%)', 'Lạm phát & Chi lớn'],
      fixedItems: [
        { id: 'fx-1', label: 'Bảo hiểm & Dự phòng y tế', annualCost: 18_000_000, s1: true, s2: true, s3: true, s4: true },
        { id: 'fx-2', label: 'Khóa học / Nâng cao kỹ năng nghề', annualCost: 15_000_000, s1: true, s2: true, s3: false, s4: true },
        { id: 'fx-3', label: 'Du lịch / Chi tiêu trải nghiệm năm', annualCost: 24_000_000, s1: true, s2: true, s3: false, s4: true },
        { id: 'fx-4', label: 'Góp quỹ mục tiêu tài sản lớn', annualCost: Math.max(24_000_000, Math.round(snap.monthlySurplus * 12)), s1: true, s2: true, s3: true, s4: true },
      ],
      variableItems: snap.categories.slice(0, 4).map((c, idx) => ({
        id: `vr-${idx + 1}`,
        label: c.category,
        monthlyBase: Math.round(c.actual),
        s1Pct: 1.0,
        s2Pct: 1.05,
        s3Pct: 0.85,
        s4Pct: 1.2,
      })),
      incomeItems: [
        { id: 'wi-1', label: 'Lương & Thu nhập cố định năm', annualBase: annualInc, s1: true, s2: true, s3: true, s4: true },
        { id: 'wi-2', label: 'Dự án freelance / Tăng thu +20%', annualBase: Math.round(annualInc * 0.2), s1: false, s2: true, s3: false, s4: true },
        { id: 'wi-3', label: 'Thưởng KPI cuối năm', annualBase: Math.round(snap.monthlyIncome * 1.5), s1: true, s2: true, s3: true, s4: false },
      ],
    },
    activeGoalPlan: null,
  };
}

export function evaluateWorkbookFormulas(wb: PlanAimWorkbook): EvaluatedWorkbook {
  const cellsByRef: Record<string, EvaluatedCell> = {};
  const setCell = (
    ref: string,
    sheet: PlanAimSheetKey,
    label: string,
    raw: PlanAimCellValue,
    formula?: string,
    isPct = false,
  ) => {
    cellsByRef[ref] = {
      ref,
      sheet,
      label,
      formula,
      raw,
      formatted:
        typeof raw === 'number'
          ? isPct
            ? `${(raw * 100).toFixed(1).replace('.', ',')}%`
            : fmtVnd(raw)
          : String(raw),
    };
  };

  const itemsWithDiff = wb.goalsSheet.items.map((item, idx) => {
    const rowNum = 10 + idx;
    const diff = item.group === 'expense' ? item.goal - item.actual : item.actual - item.goal;
    const pctAchieved = item.goal > 0 ? Math.round((item.actual / item.goal) * 100) : 100;
    setCell(`Goals!C${rowNum}`, 'goals', `${item.label} (Mục tiêu)`, item.goal);
    setCell(`Goals!D${rowNum}`, 'goals', `${item.label} (Thực tế)`, item.actual);
    setCell(
      `Goals!E${rowNum}`,
      'goals',
      `${item.label} (Chênh lệch)`,
      diff,
      item.group === 'expense' ? `=C${rowNum}-D${rowNum}` : `=D${rowNum}-C${rowNum}`,
    );
    return { ...item, diff, pctAchieved };
  });

  const sumGroup = (grp: PlanAimGoalItem['group'], field: 'goal' | 'actual') =>
    itemsWithDiff.filter((i) => i.group === grp).reduce((s, i) => s + (Number(i[field]) || 0), 0);

  const incomeGoal = sumGroup('income', 'goal');
  const incomeActual = sumGroup('income', 'actual');
  const savingsGoal = sumGroup('savings', 'goal');
  const savingsActual = sumGroup('savings', 'actual');
  const expenseGoal = sumGroup('expense', 'goal');
  const expenseActual = sumGroup('expense', 'actual');

  const netCashflowGoal = incomeGoal - expenseGoal - savingsGoal;
  const netCashflowActual = incomeActual - expenseActual - savingsActual;
  const endingBalanceGoal = wb.goalsSheet.startingBalanceGoal + incomeGoal - expenseGoal;
  const endingBalanceActual = wb.goalsSheet.startingBalanceActual + incomeActual - expenseActual;

  setCell('Goals!C5', 'goals', 'Tổng Thu nhập (Mục tiêu)', incomeGoal, '=SUM(Thu nhập Mục tiêu)');
  setCell('Goals!D5', 'goals', 'Tổng Thu nhập (Thực tế)', incomeActual, '=SUM(Thu nhập Thực tế)');
  setCell('Goals!C6', 'goals', 'Tổng Tiết kiệm / Mục tiêu', savingsGoal, '=SUM(Tiết kiệm Mục tiêu)');
  setCell('Goals!D6', 'goals', 'Tổng Tiết kiệm (Thực tế)', savingsActual, '=SUM(Tiết kiệm Thực tế)');
  setCell('Goals!C7', 'goals', 'Tổng Chi tiêu (Mục tiêu)', expenseGoal, '=SUM(Chi tiêu Mục tiêu)');
  setCell('Goals!D7', 'goals', 'Tổng Chi tiêu (Thực tế)', expenseActual, '=SUM(Chi tiêu Thực tế)');
  setCell('Goals!C8', 'goals', 'Số dư cuối kỳ (Mục tiêu)', endingBalanceGoal, '=C3+C5-C7');
  setCell('Goals!D8', 'goals', 'Số dư cuối kỳ (Thực tế)', endingBalanceActual, '=D3+D5-D7');

  const evaluatedLoans = wb.fiveYearSheet.loans.map((loan, idx) => {
    const monthlyPayment = Math.abs(
      loan.principal === 0 ? 0 : calcPmt(loan.annualRate / 12, Math.max(1, loan.months), loan.principal),
    );
    const annualDebtService = Math.round(monthlyPayment * 12);
    const r = 13 + idx;
    setCell(`FiveYear!J${r}`, 'fiveYear', `${loan.name} (Gốc vay)`, loan.principal);
    setCell(
      `FiveYear!M${r}`,
      'fiveYear',
      `${loan.name} (Trả góp/tháng)`,
      Math.round(monthlyPayment),
      `=ABS(IF(J${r}=0,0,PMT(K${r}/12,L${r},J${r})))`,
    );
    return {
      ...loan,
      monthlyPayment: Math.round(monthlyPayment),
      annualDebtService,
    };
  });
  const totalAnnualDebtService = evaluatedLoans.reduce((s, l) => s + l.annualDebtService, 0);
  const totalPrincipal = evaluatedLoans.reduce((s, l) => s + l.principal, 0);

  const yKeys = ['y1', 'y2', 'y3', 'y4', 'y5'] as const;
  const colLetters = ['C', 'D', 'E', 'F', 'G'] as const;
  let runningCash = wb.fiveYearSheet.cashInBankY1;
  const years: EvaluatedYearColumn[] = [];

  for (let i = 0; i < 5; i++) {
    const yKey = yKeys[i];
    const col = colLetters[i];
    const sumRows = (grp: PlanAimYearRow['group']) =>
      wb.fiveYearSheet.items
        .filter((it) => it.group === grp)
        .reduce((s, it) => s + (Number(it[yKey]) || 0), 0);

    const revenue = sumRows('revenue');
    const expenses = sumRows('expense');
    const otherAssets = sumRows('asset');
    const rawLiabilities = sumRows('liability');
    const ebitda = revenue - expenses;
    const interest = evaluatedLoans.reduce(
      (s, l) => s + (l.principal > 0 ? Math.round((l.principal * l.annualRate * Math.max(0, 5 - i)) / 5) : 0),
      0,
    );
    const financingCashFlow = -Math.min(
      totalAnnualDebtService,
      totalPrincipal > 0 ? totalAnnualDebtService : 0,
    );
    const netIncome = ebitda - interest;
    const operatingCashFlow = netIncome;
    runningCash = Math.max(0, Math.round(runningCash + operatingCashFlow + financingCashFlow));
    const totalAssets = runningCash + otherAssets;
    const remainingLoan = Math.max(0, Math.round(totalPrincipal * Math.max(0, (5 - i) / 5)));
    const liabilities = rawLiabilities + remainingLoan;
    const netWorth = totalAssets - liabilities;
    const debtRatio = totalAssets > 0 ? liabilities / totalAssets : 0;
    const currentRatio = liabilities > 0 ? runningCash / Math.max(1, liabilities * 0.2) : 5.0;
    const workingCapital = runningCash - Math.round(liabilities * 0.2);
    const assetsToEquity = netWorth > 0 ? totalAssets / netWorth : 1;
    const debtToEquity = netWorth > 0 ? liabilities / netWorth : 0;
    const savingsMarginPct = revenue > 0 ? ebitda / revenue : 0;
    const yearLabel = `${wb.fiveYearSheet.startYear + i}`;

    setCell(`FiveYear!${col}8`, 'fiveYear', `Tổng Thu (${yearLabel})`, revenue, `=SUM(${col}6:${col}7)`);
    setCell(`FiveYear!${col}12`, 'fiveYear', `Tổng Chi (${yearLabel})`, expenses, `=SUM(${col}10:${col}11)`);
    setCell(`FiveYear!${col}15`, 'fiveYear', `Thặng dư dòng tiền (${yearLabel})`, ebitda, `=${col}8-${col}12`);
    setCell(`FiveYear!${col}22`, 'fiveYear', `Tiền mặt cuối kỳ (${yearLabel})`, runningCash, `=EndingCash_${yearLabel}`);
    setCell(`FiveYear!${col}25`, 'fiveYear', `Tài sản ròng (${yearLabel})`, netWorth, `=${col}23-${col}24`);
    setCell(`FiveYear!${col}26`, 'fiveYear', `Tỷ số Nợ/Tài sản (${yearLabel})`, debtRatio, `=${col}24/${col}23`, true);

    years.push({
      yearIndex: i + 1,
      yearLabel,
      revenue,
      expenses,
      ebitda,
      interest,
      netIncome,
      savingsMarginPct,
      cash: runningCash,
      otherAssets,
      totalAssets,
      liabilities,
      netWorth,
      debtRatio,
      currentRatio,
      workingCapital,
      assetsToEquity,
      debtToEquity,
      operatingCashFlow,
      financingCashFlow,
      endingCash: runningCash,
    });
  }

  const scenarioDefs: { key: 's1' | 's2' | 's3' | 's4'; pctKey: 's1Pct' | 's2Pct' | 's3Pct' | 's4Pct'; col: string }[] = [
    { key: 's1', pctKey: 's1Pct', col: 'E' },
    { key: 's2', pctKey: 's2Pct', col: 'F' },
    { key: 's3', pctKey: 's3Pct', col: 'G' },
    { key: 's4', pctKey: 's4Pct', col: 'H' },
  ];

  const totalFixedAll = wb.whatIfSheet.fixedItems.reduce((s, i) => s + i.annualCost, 0);
  const totalIncomeAll = wb.whatIfSheet.incomeItems.reduce((s, i) => s + i.annualBase, 0);

  const scenarios = scenarioDefs.map((sc, idx) => {
    const name = wb.whatIfSheet.scenarioNames[idx];
    const fixedCost = wb.whatIfSheet.fixedItems
      .filter((f) => f[sc.key])
      .reduce((s, f) => s + f.annualCost, 0);
    const variableCost = wb.whatIfSheet.variableItems.reduce(
      (s, v) => s + Math.round(v.monthlyBase * 12 * v[sc.pctKey]),
      0,
    );
    const totalCost = fixedCost + variableCost;
    const totalIncome = wb.whatIfSheet.incomeItems
      .filter((inc) => inc[sc.key])
      .reduce((s, inc) => s + inc.annualBase, 0);
    const margin = totalIncome - totalCost;
    const marginPct = totalIncome > 0 ? margin / totalIncome : 0;
    const pctOfIncomeSpent = totalIncome > 0 ? totalCost / totalIncome : 0;

    setCell(`WhatIf!${sc.col}20`, 'whatIf', `${name} - Chi cố định`, fixedCost, `=SUM(IF(${sc.col}13="X",D13,0))`);
    setCell(`WhatIf!${sc.col}38`, 'whatIf', `${name} - Chi biến đổi năm`, variableCost, `=SUM(IFERROR(${sc.col}30*D30*12,0))`);
    setCell(`WhatIf!${sc.col}52`, 'whatIf', `${name} - Tổng thu nhập`, totalIncome, `=SUM(IF(${sc.col}47="X",D47,0))`);
    setCell(`WhatIf!${sc.col}55`, 'whatIf', `${name} - Tổng chi phí`, totalCost, `=${sc.col}20+${sc.col}38`);
    setCell(`WhatIf!${sc.col}56`, 'whatIf', `${name} - Thặng dư năm`, margin, `=${sc.col}52-${sc.col}55`);
    setCell(`WhatIf!${sc.col}57`, 'whatIf', `${name} - Biên tiết kiệm`, marginPct, `=${sc.col}56/${sc.col}52`, true);

    return {
      key: sc.key,
      name,
      fixedCost,
      variableCost,
      totalCost,
      totalIncome,
      margin,
      marginPct,
      pctOfIncomeSpent,
    };
  }) as EvaluatedWorkbook['whatIf']['scenarios'];

  return {
    goals: {
      incomeGoal,
      incomeActual,
      savingsGoal,
      savingsActual,
      expenseGoal,
      expenseActual,
      netCashflowGoal,
      netCashflowActual,
      endingBalanceGoal,
      endingBalanceActual,
      itemsWithDiff,
    },
    fiveYear: {
      years,
      loans: evaluatedLoans,
      totalAnnualDebtService,
    },
    whatIf: {
      scenarios,
      totalFixedAll,
      totalIncomeAll,
    },
    cellsByRef,
  };
}

function parseMoneyFromQuestion(q: string, keywordRegex?: RegExp): number | null {
  let candidates = q;
  if (keywordRegex) {
    const match = q.match(keywordRegex);
    if (!match?.[1]) return null;
    candidates = match[1];
  }
  const matches = [
    ...candidates.matchAll(
      /(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(tỷ|ty|triệu|trieu|tr|k|nghìn|nghin|ngàn|ngan|đ|vnd|đồng|dong)(?=\s|$|[,.?!])/giu,
    ),
  ];
  if (!matches.length) return null;
  const parsed = matches.map((m) => {
    const raw = m[1];
    const unit = fold(m[2]);
    const grouped = /^\d{1,3}(?:[.,]\d{3})+$/.test(raw);
    const num = Number(grouped ? raw.replace(/[.,]/g, '') : raw.replace(',', '.'));
    if (/^(ty)$/.test(unit)) return Math.round(num * 1_000_000_000);
    if (/^(trieu|tr)$/.test(unit)) return Math.round(num * 1_000_000);
    if (/^(k|nghin|ngan)$/.test(unit)) return Math.round(num * 1_000);
    return Math.round(num);
  });
  return parsed.filter((n) => n > 0)[0] ?? null;
}

function parseHorizonMonths(q: string, defaultMonths: number): number {
  const yr = q.match(/(\d+(?:[.,]\d+)?)\s*(?:năm|nam)\b/i);
  if (yr) {
    const val = Number(yr[1].replace(',', '.'));
    if (val > 0 && val <= 40) return Math.round(val * 12);
  }
  const mo = q.match(/(\d+)\s*(?:tháng|thang)\b/i);
  if (mo) {
    const val = Number(mo[1]);
    if (val > 0 && val <= 480) return val;
  }
  return defaultMonths;
}

export function computeGoalRoadmapAndWorkbook(
  question: string,
  storeOrFacts: any,
  clockIso: string,
  overrides?: {
    goalType?: GoalRoadmapResult['goalType'];
    goalName?: string;
    targetVnd?: number;
    horizonMonths?: number;
    monthlyIncomeVnd?: number;
    monthlyExpenseVnd?: number;
    currentSavingsVnd?: number;
    annualRatePct?: number;
  },
): {
  roadmap: GoalRoadmapResult;
  workbook: PlanAimWorkbook;
  evaluated: EvaluatedWorkbook;
  toolDraft: {
    goalInput: Record<string, unknown>;
    planItemInput: Record<string, unknown>;
  };
} {
  const q = fold(question);
  const snap = summarizeLedgerSnapshot(storeOrFacts, clockIso);

  let goalType: GoalRoadmapResult['goalType'] = overrides?.goalType ?? 'custom';
  let defaultName = 'Kế hoạch tích lũy mục tiêu tài chính';
  let defaultTarget = 500_000_000;
  let defaultMonths = 36;

  if (/\b(?:mua\s*nha|can\s*ho|chung\s*cu|dat\s*nen|xay\s*nha)\b/.test(q) || goalType === 'house') {
    goalType = 'house';
    defaultName = 'Mục tiêu mua nhà / căn hộ';
    defaultTarget = 2_000_000_000;
    defaultMonths = 60;
  } else if (/\b(?:mua\s*xe|o\s*to|xe\s*hoi|xe\s*may|sh)\b/.test(q) || goalType === 'car') {
    goalType = 'car';
    defaultName = 'Mục tiêu mua xe';
    defaultTarget = 600_000_000;
    defaultMonths = 36;
  } else if (/\b(?:tra\s*no|tat\s*toan|khoan\s*vay|the\s*tin\s*dung|no\s*ngan\s*hang)\b/.test(q) || goalType === 'debt') {
    goalType = 'debt';
    defaultName = 'Lộ trình trả nợ có kế hoạch';
    defaultTarget = 300_000_000;
    defaultMonths = 24;
  } else if (/\b(?:du\s*phong|khan\s*cap|phong\s*ho|an\s*toan)\b/.test(q) || goalType === 'emergency') {
    goalType = 'emergency';
    defaultName = 'Quỹ dự phòng khẩn cấp';
    const monthsReserveMatch = q.match(/(\d+)\s*thang\s*chi/);
    const mRes = monthsReserveMatch ? Number(monthsReserveMatch[1]) : 6;
    defaultTarget = Math.max(60_000_000, snap.monthlyExpense * mRes);
    defaultMonths = 12;
  } else if (/\bdu\s*lich\b/.test(q)) {
    goalType = 'custom';
    const dest = question.match(/du\s*lịch\s+([^\n,;.?!]{2,24})/i)?.[1]?.trim();
    defaultName = dest ? `Quỹ đi du lịch ${dest}` : 'Quỹ du lịch';
    defaultTarget = 50_000_000;
    defaultMonths = 12;
  } else if (/\b(?:de\s*danh|tiet\s*kiem|tich\s*luy)\b/.test(q)) {
    goalType = 'custom';
    defaultName = 'Quỹ tiết kiệm theo mục tiêu';
    defaultTarget = 50_000_000;
    defaultMonths = 12;
  }

  const hypoIncome =
    overrides?.monthlyIncomeVnd ??
    parseMoneyFromQuestion(question, /(?:thu\s*nhập|lương|kiếm)\s*(?:tăng|lên|là|mới|=)?\s*([^\n,;.]{3,28})/i);
  const hypoExpense =
    overrides?.monthlyExpenseVnd ??
    parseMoneyFromQuestion(question, /(?:chi\s*tiêu|giảm\s*chi|tiêu)\s*(?:xuống|còn|là|=)?\s*([^\n,;.]{3,28})/i);
  const goalPhraseTarget = parseMoneyFromQuestion(
    question,
    /(?:mua\s*nhà|căn\s*hộ|mua\s*xe|ô\s*tô|trả\s*nợ|tất\s*toán|mục\s*tiêu|tiết\s*kiệm|để\s*dành|tích\s*lũy|cần|trị\s*giá)\s*(?:khoảng|tầm|cỡ)?\s*([^\n,;.]{3,28})/i,
  );
  const explicitTarget =
    overrides?.targetVnd ??
    (goalType === 'emergency'
      ? null
      : goalPhraseTarget ??
        (() => {
          const fallback = parseMoneyFromQuestion(question);
          return fallback && fallback !== hypoIncome && fallback !== hypoExpense ? fallback : null;
        })());

  const targetVnd = explicitTarget && explicitTarget >= 1_000_000 ? explicitTarget : defaultTarget;
  const horizonMonths = Math.max(3, overrides?.horizonMonths ?? parseHorizonMonths(question, defaultMonths));
  const monthlyIncomeActualVnd = hypoIncome && hypoIncome >= 1_000_000 ? hypoIncome : snap.monthlyIncome;
  const monthlyExpenseActualVnd = hypoExpense && hypoExpense >= 500_000 ? hypoExpense : snap.monthlyExpense;
  const actualMonthlySurplusVnd = monthlyIncomeActualVnd - monthlyExpenseActualVnd;

  const currentSavingsVnd =
    overrides?.currentSavingsVnd ?? (goalType === 'debt' ? 0 : Math.min(targetVnd * 0.4, snap.totalCash));
  const remainingNeededVnd = Math.max(0, targetVnd - currentSavingsVnd);

  const annualRate =
    overrides?.annualRatePct !== undefined
      ? overrides.annualRatePct / 100
      : goalType === 'debt'
        ? 0.095
        : 0.06;
  const rMonth = annualRate / 12;

  const pmtMonthlyVnd =
    goalType === 'debt'
      ? Math.round(Math.abs(calcPmt(rMonth, horizonMonths, targetVnd)))
      : Math.round(calcSinkingFundMonthly(rMonth, horizonMonths, targetVnd, currentSavingsVnd));
  const requiredMonthlySavingVnd = Math.max(0, pmtMonthlyVnd);

  const feasible = actualMonthlySurplusVnd >= requiredMonthlySavingVnd && requiredMonthlySavingVnd > 0;
  const shortfallPerMonthVnd = Math.max(0, requiredMonthlySavingVnd - Math.max(0, actualMonthlySurplusVnd));

  const projectedCompletionMonths =
    actualMonthlySurplusVnd > 0
      ? Math.min(360, Math.ceil(remainingNeededVnd / Math.max(100_000, actualMonthlySurplusVnd)))
      : 999;

  const startDate = new Date((clockIso || new Date().toISOString()).slice(0, 10) + 'T00:00:00Z');
  const dueDateObj = new Date(startDate);
  dueDateObj.setUTCMonth(dueDateObj.getUTCMonth() + horizonMonths);
  const dueDate = dueDateObj.toISOString().slice(0, 10);

  const milestones: GoalMilestone[] = [0.25, 0.5, 0.75, 1].map((pct) => {
    const mIdx = Math.max(1, Math.round(horizonMonths * pct));
    const d = new Date(startDate);
    d.setUTCMonth(d.getUTCMonth() + mIdx);
    return {
      label: pct === 1 ? 'Hoàn thành mục tiêu (100%)' : `Cột mốc ${Math.round(pct * 100)}%`,
      monthIndex: mIdx,
      date: d.toISOString().slice(0, 10),
      cumulativeSavedVnd: Math.round(currentSavingsVnd + (targetVnd - currentSavingsVnd) * pct),
      targetPct: Math.round(pct * 100),
    };
  });

  const yearsCount = Math.min(5, Math.max(1, Math.ceil(horizonMonths / 12)));
  const yearlySchedule: GoalYearlySchedule[] = [];
  let bal = goalType === 'debt' ? targetVnd : currentSavingsVnd;
  for (let y = 1; y <= yearsCount; y++) {
    const monthsThisYear = Math.min(12, Math.max(0, horizonMonths - (y - 1) * 12));
    let yearlyContrib = 0;
    let yearlyInterest = 0;
    for (let m = 0; m < monthsThisYear; m++) {
      if (goalType === 'debt') {
        const interestM = bal * rMonth;
        const principalPaid = Math.max(0, Math.min(bal, requiredMonthlySavingVnd - interestM));
        bal = Math.max(0, bal - principalPaid);
        yearlyContrib += principalPaid;
        yearlyInterest += interestM;
      } else {
        const interestM = bal * rMonth;
        bal += interestM + requiredMonthlySavingVnd;
        yearlyContrib += requiredMonthlySavingVnd;
        yearlyInterest += interestM;
      }
    }
    const progressPct =
      goalType === 'debt'
        ? Math.round(((targetVnd - bal) / Math.max(1, targetVnd)) * 100)
        : Math.min(100, Math.round((bal / Math.max(1, targetVnd)) * 100));
    yearlySchedule.push({
      year: startDate.getUTCFullYear() + (y - 1),
      annualContributionVnd: Math.round(yearlyContrib),
      annualReturnOrInterestVnd: Math.round(yearlyInterest),
      endingBalanceVnd: Math.round(bal),
      progressPct,
    });
  }

  const suggestedBudgetAdjustments = snap.categories.slice(0, 4).map((c) => {
    const cutRatio = shortfallPerMonthVnd > 0 ? 0.15 : 0.05;
    const save = Math.round((c.actual * cutRatio) / 10_000) * 10_000;
    return {
      category: c.category,
      currentVnd: Math.round(c.actual),
      suggestedVnd: Math.max(0, Math.round(c.actual - save)),
      monthlySaveVnd: save,
    };
  });

  const roadmap: GoalRoadmapResult = {
    goalType,
    goalName: overrides?.goalName ?? defaultName,
    targetVnd,
    currentSavingsVnd,
    remainingNeededVnd,
    horizonMonths,
    dueDate,
    monthlyIncomeActualVnd,
    monthlyExpenseActualVnd,
    actualMonthlySurplusVnd,
    requiredMonthlySavingVnd,
    pmtMonthlyVnd,
    annualReturnRate: annualRate,
    feasible,
    shortfallPerMonthVnd,
    projectedCompletionMonths,
    assumptions: [
      `Thu nhập tháng cơ sở: ${fmtVnd(monthlyIncomeActualVnd)}.`,
      `Chi tiêu tháng cơ sở: ${fmtVnd(monthlyExpenseActualVnd)}.`,
      goalType === 'debt'
        ? `Lãi suất vay tham chiếu ${(annualRate * 100).toFixed(1).replace('.', ',')}%/năm (PMT).`
        : `Lãi suất tích lũy ${(annualRate * 100).toFixed(1).replace('.', ',')}%/năm.`,
    ],
    recommendations: feasible
      ? [
          `Thặng dư hiện tại (${fmtVnd(actualMonthlySurplusVnd)}/tháng) đủ đáp ứng ${fmtVnd(requiredMonthlySavingVnd)}/tháng.`,
          'Kích hoạt Plan & Aim và theo dõi biến động theo 4 kịch bản.',
        ]
      : [
          `Còn thiếu ${fmtVnd(shortfallPerMonthVnd)}/tháng để đạt đích đúng hạn ${horizonMonths} tháng.`,
          `Cân nhắc tối ưu chi tiêu linh hoạt hoặc tăng kỳ hạn lên ~${Math.min(180, projectedCompletionMonths)} tháng.`,
        ],
    milestones,
    yearlySchedule,
    suggestedBudgetAdjustments,
  };

  const baseWb = buildWorkbookFromLedger(storeOrFacts, clockIso, null);
  baseWb.title = `Plan & Aim: ${roadmap.goalName}`;
  baseWb.goalsSheet.items = [
    {
      id: 'inc-main',
      group: 'income',
      label: 'Thu nhập tháng kế hoạch',
      goal: Math.round(monthlyIncomeActualVnd),
      actual: Math.round(snap.monthlyIncome),
    },
    {
      id: 'sav-goal',
      group: 'savings',
      label: `Góp ${roadmap.goalName}`,
      goal: Math.round(requiredMonthlySavingVnd),
      actual: Math.round(Math.max(0, actualMonthlySurplusVnd)),
    },
    ...snap.categories.slice(0, 5).map((c, idx) => {
      const adj = suggestedBudgetAdjustments.find((a) => a.category === c.category);
      return {
        id: `exp-goal-${idx + 1}`,
        group: 'expense' as const,
        label: c.category,
        goal: adj ? adj.suggestedVnd : Math.round(c.goal),
        actual: Math.round(c.actual),
      };
    }),
  ];

  const annualGop = requiredMonthlySavingVnd * 12;
  baseWb.fiveYearSheet.cashInBankY1 = Math.round(currentSavingsVnd);
  baseWb.fiveYearSheet.items = [
    {
      id: 'rev-salary',
      group: 'revenue',
      label: 'Thu nhập hàng năm (dự kiến tăng 8%/năm)',
      y1: Math.round(monthlyIncomeActualVnd * 12),
      y2: Math.round(monthlyIncomeActualVnd * 12 * 1.08),
      y3: Math.round(monthlyIncomeActualVnd * 12 * 1.166),
      y4: Math.round(monthlyIncomeActualVnd * 12 * 1.26),
      y5: Math.round(monthlyIncomeActualVnd * 12 * 1.36),
    },
    {
      id: 'opx-living',
      group: 'expense',
      label: 'Chi phí sinh hoạt tối ưu theo lộ trình',
      y1: Math.round(monthlyExpenseActualVnd * 12),
      y2: Math.round(monthlyExpenseActualVnd * 12 * 1.04),
      y3: Math.round(monthlyExpenseActualVnd * 12 * 1.082),
      y4: Math.round(monthlyExpenseActualVnd * 12 * 1.125),
      y5: Math.round(monthlyExpenseActualVnd * 12 * 1.17),
    },
    {
      id: 'ast-goal',
      group: 'asset',
      label: `Quỹ tích lũy: ${roadmap.goalName}`,
      y1: Math.round(currentSavingsVnd + annualGop),
      y2: Math.round(currentSavingsVnd + annualGop * 2.06),
      y3: Math.round(currentSavingsVnd + annualGop * 3.18),
      y4: Math.round(currentSavingsVnd + annualGop * 4.37),
      y5: Math.round(targetVnd),
    },
    {
      id: 'lia-goal',
      group: 'liability',
      label: goalType === 'debt' ? 'Dư nợ còn lại' : 'Dư nợ dự kiến',
      y1: goalType === 'debt' ? Math.round(targetVnd * 0.6) : 0,
      y2: goalType === 'debt' ? Math.round(targetVnd * 0.2) : 0,
      y3: 0,
      y4: 0,
      y5: 0,
    },
  ];
  if (goalType === 'house' || goalType === 'car' || goalType === 'debt') {
    const loanPrincipal = goalType === 'debt' ? targetVnd : Math.round(targetVnd * 0.5);
    baseWb.fiveYearSheet.loans = [
      {
        id: 'loan-goal-1',
        name: goalType === 'debt' ? roadmap.goalName : `Phương án vay phần còn lại (${roadmap.goalName})`,
        startYear: `Y${startDate.getUTCFullYear()}`,
        principal: loanPrincipal,
        annualRate,
        months: horizonMonths,
      },
    ];
  }

  baseWb.whatIfSheet.fixedItems = [
    {
      id: 'fx-goal',
      label: `Góp ${roadmap.goalName} (${horizonMonths} tháng)`,
      annualCost: Math.round(requiredMonthlySavingVnd * 12),
      s1: true,
      s2: true,
      s3: true,
      s4: true,
    },
    ...baseWb.whatIfSheet.fixedItems.filter((x) => x.id !== 'fx-goal' && x.id !== 'fx-4').slice(0, 3),
  ];

  baseWb.activeGoalPlan = roadmap;
  const evaluated = evaluateWorkbookFormulas(baseWb);

  const primaryAccId =
    storeOrFacts?.accounts?.find((a: any) => !(a.payload?.archived ?? a.archived))?.id ?? '';
  // Plan & Goal contribution schedules must start strictly after current business clock day.
  const tomorrowDate = new Date(startDate.getTime() + 86_400_000);
  const startIso = tomorrowDate.toISOString().slice(0, 10);
  const safeDueDate = roadmap.dueDate > startIso
    ? roadmap.dueDate
    : new Date(tomorrowDate.getTime() + 35 * 86_400_000).toISOString().slice(0, 10);
  const toolDraft = {
    goalInput: {
      name: roadmap.goalName.trim().slice(0, 80),
      target: { value: String(roadmap.targetVnd), currency: 'VND' },
      due: safeDueDate,
      priority: 1,
      contributionSchedule: primaryAccId
        ? {
            amount: { value: String(roadmap.requiredMonthlySavingVnd), currency: 'VND' },
            accountId: primaryAccId,
            start: startIso,
            dayOfMonth: Math.min(28, Math.max(1, tomorrowDate.getUTCDate())),
            skipMonths: [],
          }
        : null,
    },
    planItemInput: {
      name: `Góp ${roadmap.goalName}`.trim().slice(0, 80),
      kind: 'expense',
      amount: { value: String(roadmap.requiredMonthlySavingVnd), currency: 'VND' },
      accountId: primaryAccId,
      start: startIso,
      end: safeDueDate,
      recurrence: 'monthly',
      dayOfMonth: Math.min(28, Math.max(1, tomorrowDate.getUTCDate())),
      category: 'Tiết kiệm mục tiêu',
      holdingId: null,
    },
  };

  return { roadmap, workbook: baseWb, evaluated, toolDraft };
}

export function exportWorkbookToCsv(wb: PlanAimWorkbook, ev: EvaluatedWorkbook): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines: string[] = [];

  lines.push([`BẢNG TÍNH PLAN & AIM - ${wb.title}`, `Cập nhật: ${wb.updatedAt}`].map(esc).join(','));
  lines.push('');

  lines.push(['[SHEET 1] FINANCIAL GOALS & ACTUAL', 'Nhóm', 'Mục tiêu (VND)', 'Thực tế (VND)', 'Chênh lệch (VND)', 'Đạt (%)'].map(esc).join(','));
  for (const item of ev.goals.itemsWithDiff) {
    lines.push([item.label, item.group, item.goal, item.actual, item.diff, `${item.pctAchieved}%`].map(esc).join(','));
  }
  lines.push(['Số dư cuối kỳ dự kiến / thực tế', 'summary', ev.goals.endingBalanceGoal, ev.goals.endingBalanceActual, ev.goals.endingBalanceActual - ev.goals.endingBalanceGoal, ''].map(esc).join(','));
  lines.push('');

  lines.push(['[SHEET 2] 5-YEAR FINANCIAL PLAN', ...ev.fiveYear.years.map((y) => y.yearLabel)].map(esc).join(','));
  lines.push(['Tổng Thu nhập', ...ev.fiveYear.years.map((y) => y.revenue)].map(esc).join(','));
  lines.push(['Tổng Chi phí', ...ev.fiveYear.years.map((y) => y.expenses)].map(esc).join(','));
  lines.push(['Thặng dư ròng (Net Income)', ...ev.fiveYear.years.map((y) => y.netIncome)].map(esc).join(','));
  lines.push(['Tổng Tài sản', ...ev.fiveYear.years.map((y) => y.totalAssets)].map(esc).join(','));
  lines.push(['Nợ phải trả', ...ev.fiveYear.years.map((y) => y.liabilities)].map(esc).join(','));
  lines.push(['Tài sản ròng (Net Worth)', ...ev.fiveYear.years.map((y) => y.netWorth)].map(esc).join(','));
  lines.push(['Tỷ số Nợ/Tài sản (%)', ...ev.fiveYear.years.map((y) => `${(y.debtRatio * 100).toFixed(1).replace('.', ',')}%`)].map(esc).join(','));
  lines.push('');

  lines.push(['[SHEET 3] WHAT-IF 4 SCENARIOS', ...ev.whatIf.scenarios.map((s) => s.name)].map(esc).join(','));
  lines.push(['Thu nhập năm', ...ev.whatIf.scenarios.map((s) => s.totalIncome)].map(esc).join(','));
  lines.push(['Chi cố định bật (X)', ...ev.whatIf.scenarios.map((s) => s.fixedCost)].map(esc).join(','));
  lines.push(['Chi biến đổi năm (%)', ...ev.whatIf.scenarios.map((s) => s.variableCost)].map(esc).join(','));
  lines.push(['Tổng chi phí năm', ...ev.whatIf.scenarios.map((s) => s.totalCost)].map(esc).join(','));
  lines.push(['Thặng dư / Biên tiết kiệm năm', ...ev.whatIf.scenarios.map((s) => s.margin)].map(esc).join(','));
  lines.push(['Tỷ suất thặng dư (%)', ...ev.whatIf.scenarios.map((s) => `${(s.marginPct * 100).toFixed(1).replace('.', ',')}%`)].map(esc).join(','));

  return '\uFEFF' + lines.join('\r\n');
}
