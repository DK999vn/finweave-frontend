import { assetRow, EXPENSE_GROWTH, goalItems, INCOME_GROWTH, ledgerWorkbook, summarizeLedger, type LedgerAssets } from './plan-aim-ledger';
import { snapshot, periodPreset } from './selectors';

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
  /** Cách dựng bảng (xem LEDGER_BASIS); bảng lưu trước 25/12/2026 không có. */
  basis?: string;
  goalsSheet: {
    periodLabel: string;
    startingBalanceGoal: number;
    startingBalanceActual: number;
    /** Tiền đổi mà không phải thu hay chi: mua vàng/cổ phiếu, chỉnh số dư, chuyển tiền chưa thấy vào. */
    otherActual?: number;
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
  /** null: không có nợ nên không có tỷ lệ trả nợ. */
  currentRatio: number | null;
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

/** Giá trị vàng, cổ phiếu tính cùng cách với màn Tài sản. */
function ledgerAssets(store: any, clockIso: string): LedgerAssets {
  if (!store?.holdings?.length || !Array.isArray(store.holdings[0].quantities)) return { value: 0, unpriced: 0 };
  const s = { ...store, clock: store.clock ?? clockIso };
  const held = snapshot(s, periodPreset('month', s)).holdings.filter((h) => Number(h.quantityAt ?? 1) > 0);
  return { value: held.reduce((sum, h) => sum + Number(h.value ?? 0), 0), unpriced: held.filter((h) => h.value === null).length };
}

export function syncWorkbookActualsFromLedger(
  workbook: PlanAimWorkbook,
  storeOrFacts: any,
  clockIso: string,
): PlanAimWorkbook {
  const fresh = buildWorkbookFromLedger(storeOrFacts, clockIso, null);
  const firstOf = (group: PlanAimGoalItem['group']) => workbook.goalsSheet.items.find((x) => x.group === group)?.id;
  const main = { income: firstOf('income'), savings: firstOf('savings') };
  const items = workbook.goalsSheet.items.map((item) => {
    if (item.group !== 'expense') {
      return item.id === main[item.group] ? { ...item, actual: fresh.goalsSheet.items.find((x) => x.group === item.group)!.actual } : item;
    }
    const itemNorm = fold(item.label).trim();
    const matched = fresh.goalsSheet.items.find((x) => x.group === 'expense' && fold(x.label).trim() === itemNorm);
    return { ...item, actual: matched?.actual ?? 0 };
  });
  for (const fx of fresh.goalsSheet.items) {
    if (fx.group !== 'expense' || fx.actual === 0) continue;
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
      otherActual: fresh.goalsSheet.otherActual,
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

  return ledgerWorkbook(summarizeLedger(storeOrFacts, clockIso), ledgerAssets(storeOrFacts, clockIso), clockIso);
}

const GROUP_NAMES: Record<PlanAimGoalItem['group'], string> = { income: 'Thu nhập', savings: 'Dành cho mục tiêu', expense: 'Chi tiêu' };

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
    const pctAchieved = item.goal > 0 ? Math.round((item.actual / item.goal) * 100) : 0;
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
  const endingBalanceActual = wb.goalsSheet.startingBalanceActual + incomeActual - expenseActual + (wb.goalsSheet.otherActual ?? 0);

  setCell('Goals!C5', 'goals', 'Tổng Thu nhập (Mục tiêu)', incomeGoal, '=SUM(Thu nhập Mục tiêu)');
  setCell('Goals!D5', 'goals', 'Tổng Thu nhập (Thực tế)', incomeActual, '=SUM(Thu nhập Thực tế)');
  setCell('Goals!C6', 'goals', 'Tổng Tiết kiệm / Mục tiêu', savingsGoal, '=SUM(Tiết kiệm Mục tiêu)');
  setCell('Goals!D6', 'goals', 'Tổng Tiết kiệm (Thực tế)', savingsActual, '=SUM(Tiết kiệm Thực tế)');
  setCell('Goals!C7', 'goals', 'Tổng Chi tiêu (Mục tiêu)', expenseGoal, '=SUM(Chi tiêu Mục tiêu)');
  setCell('Goals!D7', 'goals', 'Tổng Chi tiêu (Thực tế)', expenseActual, '=SUM(Chi tiêu Thực tế)');
  setCell('Goals!C8', 'goals', 'Số dư cuối kỳ (Mục tiêu)', endingBalanceGoal, '=C3+C5-C7');
  setCell('Goals!D8', 'goals', 'Số dư cuối kỳ (Thực tế)', endingBalanceActual, '=D3+D5-D7+D9');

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
    const currentRatio = liabilities > 0 ? runningCash / Math.max(1, liabilities * 0.2) : null;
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
  const snap = summarizeLedger(storeOrFacts, clockIso);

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
    defaultTarget = snap.monthlyExpense > 0 ? snap.monthlyExpense * mRes : 60_000_000;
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

  // Tiền đang có không phải tiền đã dành cho mục tiêu: chỉ tính số người dùng tự khai trong câu hỏi.
  const declaredSavingsMatch = question.match(
    /(?:đã có|đang có|hiện có|có sẵn|vốn có|tích sẵn)\s+(\d+(?:[.,]\d+)?)\s*(tỷ|tỉ|triệu|tr|k|nghìn|ngàn|₫|đ|vnd)\b/iu,
  );
  const declaredSavingsVnd = declaredSavingsMatch
    ? Math.round(
        Number(declaredSavingsMatch[1].replace(',', '.')) *
          (/^t[ỷỉ]$/i.test(declaredSavingsMatch[2])
            ? 1_000_000_000
            : /^(?:triệu|tr)$/i.test(declaredSavingsMatch[2])
              ? 1_000_000
              : /^(?:k|nghìn|ngàn)$/i.test(declaredSavingsMatch[2])
                ? 1_000
                : 1),
      )
    : 0;
  const currentSavingsVnd =
    overrides?.currentSavingsVnd ?? (goalType === 'debt' ? 0 : Math.min(targetVnd, Math.max(0, declaredSavingsVnd)));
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

  const suggestedBudgetAdjustments = snap.categories.filter((c) => c.monthly > 0).slice(0, 4).map((c) => {
    const cutRatio = shortfallPerMonthVnd > 0 ? 0.15 : 0.05;
    const save = Math.round((c.monthly * cutRatio) / 10_000) * 10_000;
    return {
      category: c.category,
      currentVnd: c.monthly,
      suggestedVnd: Math.max(0, c.monthly - save),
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
  baseWb.goalsSheet.items = goalItems(snap).map((item) => {
    if (item.group === 'income') return { ...item, goal: Math.round(monthlyIncomeActualVnd) };
    if (item.group === 'savings') return { ...item, label: `Góp ${roadmap.goalName}`, goal: Math.round(requiredMonthlySavingVnd) };
    const cut = suggestedBudgetAdjustments.find((a) => a.category === item.label);
    return cut ? { ...item, goal: cut.suggestedVnd } : item;
  });

  // Cột năm của kế hoạch tính từ hôm nay: tiền đang có, rồi thu và chi 12 tháng mỗi cột. Tiền góp nằm trong tiền mặt, không cộng thêm lần nữa.
  const yearly = (monthly: number, growth: number) => {
    const at = (n: number) => Math.round(monthly * 12 * Math.pow(1 + growth, n));
    return { y1: at(0), y2: at(1), y3: at(2), y4: at(3), y5: at(4) };
  };
  baseWb.fiveYearSheet.cashInBankY1 = snap.totalCash;
  baseWb.fiveYearSheet.items = [
    { id: 'rev-salary', group: 'revenue', label: 'Thu nhập 12 tháng (giả định tăng 8%/năm)', ...yearly(monthlyIncomeActualVnd, INCOME_GROWTH) },
    { id: 'opx-living', group: 'expense', label: 'Chi tiêu 12 tháng (giả định tăng 5%/năm)', ...yearly(monthlyExpenseActualVnd, EXPENSE_GROWTH) },
    assetRow(ledgerAssets(storeOrFacts, clockIso)),
    { id: 'lia-goal', group: 'liability', label: 'Dư nợ khác (tự điền)', y1: 0, y2: 0, y3: 0, y4: 0, y5: 0 },
  ];
  if (goalType === 'house' || goalType === 'car' || goalType === 'debt') {
    const loanPrincipal = goalType === 'debt' ? targetVnd : Math.round(targetVnd * 0.5);
    // Vay để mua thì phần mua được cũng là tài sản; chỉ ghi nợ sẽ làm tài sản ròng âm sai.
    if (goalType !== 'debt') baseWb.fiveYearSheet.items.splice(3, 0, { id: 'ast-goal-loan', group: 'asset', label: 'Phần mua bằng khoản vay (giả định giữ giá)', y1: loanPrincipal, y2: loanPrincipal, y3: loanPrincipal, y4: loanPrincipal, y5: loanPrincipal });
    baseWb.fiveYearSheet.loans = [
      {
        id: 'loan-goal-1',
        name: goalType === 'debt' ? roadmap.goalName : `Giả định vay 50% (${roadmap.goalName})`,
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
    ...baseWb.whatIfSheet.fixedItems,
  ];

  baseWb.activeGoalPlan = roadmap;
  const evaluated = evaluateWorkbookFormulas(baseWb);

  const primaryAccId =
    storeOrFacts?.accounts?.find((a: any) => !(a.payload?.archived ?? a.archived))?.id ?? '';
  // Bản nháp gợi ý bắt đầu từ ngày mai để người dùng kịp xem lại; sổ cho phép bắt đầu từ hôm nay.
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

  lines.push(['[TRANG 1] MỤC TIÊU THÁNG NÀY', 'Nhóm', 'Mục tiêu (VND)', 'Thực tế (VND)', 'Chênh lệch (VND)', 'Đạt (%)'].map(esc).join(','));
  for (const item of ev.goals.itemsWithDiff) {
    lines.push([item.label, GROUP_NAMES[item.group], item.goal, item.actual, item.diff, item.goal > 0 ? `${item.pctAchieved}%` : ''].map(esc).join(','));
  }
  if (wb.goalsSheet.otherActual) lines.push(['Khoản khác: đầu tư, chỉnh số dư, chuyển ra ngoài', '', '', wb.goalsSheet.otherActual, '', ''].map(esc).join(','));
  lines.push(['Số dư cuối kỳ dự kiến / thực tế', '', ev.goals.endingBalanceGoal, ev.goals.endingBalanceActual, ev.goals.endingBalanceActual - ev.goals.endingBalanceGoal, ''].map(esc).join(','));
  lines.push('');

  lines.push(['[TRANG 2] KẾ HOẠCH 5 NĂM', ...ev.fiveYear.years.map((y) => y.yearLabel)].map(esc).join(','));
  lines.push(['Tổng thu nhập', ...ev.fiveYear.years.map((y) => y.revenue)].map(esc).join(','));
  lines.push(['Tổng chi phí', ...ev.fiveYear.years.map((y) => y.expenses)].map(esc).join(','));
  lines.push(['Còn dư sau lãi vay', ...ev.fiveYear.years.map((y) => y.netIncome)].map(esc).join(','));
  lines.push(['Tổng tài sản', ...ev.fiveYear.years.map((y) => y.totalAssets)].map(esc).join(','));
  lines.push(['Nợ phải trả', ...ev.fiveYear.years.map((y) => y.liabilities)].map(esc).join(','));
  lines.push(['Tài sản ròng', ...ev.fiveYear.years.map((y) => y.netWorth)].map(esc).join(','));
  lines.push(['Nợ trên tài sản (%)', ...ev.fiveYear.years.map((y) => `${(y.debtRatio * 100).toFixed(1).replace('.', ',')}%`)].map(esc).join(','));
  lines.push('');

  lines.push(['[TRANG 3] SO SÁNH 4 KỊCH BẢN', ...ev.whatIf.scenarios.map((s) => s.name)].map(esc).join(','));
  lines.push(['Thu nhập năm', ...ev.whatIf.scenarios.map((s) => s.totalIncome)].map(esc).join(','));
  lines.push(['Chi cố định đang bật (X)', ...ev.whatIf.scenarios.map((s) => s.fixedCost)].map(esc).join(','));
  lines.push(['Chi sinh hoạt cả năm', ...ev.whatIf.scenarios.map((s) => s.variableCost)].map(esc).join(','));
  lines.push(['Tổng chi phí năm', ...ev.whatIf.scenarios.map((s) => s.totalCost)].map(esc).join(','));
  lines.push(['Còn dư cả năm', ...ev.whatIf.scenarios.map((s) => s.margin)].map(esc).join(','));
  lines.push(['Còn dư trên thu nhập (%)', ...ev.whatIf.scenarios.map((s) => `${(s.marginPct * 100).toFixed(1).replace('.', ',')}%`)].map(esc).join(','));

  return '\uFEFF' + lines.join('\r\n');
}
