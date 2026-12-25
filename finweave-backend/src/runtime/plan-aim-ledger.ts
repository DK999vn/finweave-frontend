// FR-PLAN-05: dựng Bảng tính Kế hoạch từ sổ cái. Mọi số đều lấy từ sổ; sổ không có thì để 0 cho người dùng tự điền.
// File này có hai bản giống hệt nhau (web: src/domain, máy chủ: src/runtime) để bảng người dùng tự mở và bảng trợ lý tạo
// luôn ra cùng số; test bang-tinh-so-that.unit.test.ts so nội dung hai file. Sửa bản này thì sửa bản kia.
import { computeMonthlyBaseline } from './monthly-baseline.ts';
import type { PlanAimGoalItem, PlanAimWorkbook } from './ai-planning-engine.ts';

/** Dấu cho biết bảng được dựng theo cách tính từ sổ. Bảng lưu trước đó không có dấu này và có thể chứa số ước lượng. */
export const LEDGER_BASIS = 'ledger-2';
export const INCOME_GROWTH = 0.08;
export const EXPENSE_GROWTH = 0.05;

/** Giá trị vàng, cổ phiếu đang có. `unpriced` là số tài sản chưa có giá nên chưa tính được. */
export interface LedgerAssets {
  value: number;
  unpriced: number;
}

interface LedgerEvent {
  id: string;
  family: string;
  kind: string;
  account: string;
  to: string;
  amount: number;
  date: string;
  category: string;
  origin: string;
  oneLeg: boolean;
}

export interface CategoryRow {
  category: string;
  /** Đã chi trong tháng này, đã trừ hoàn tiền. */
  actual: number;
  /** Ngân sách tháng này; chưa đặt thì là mức đang chi. */
  goal: number;
  /** Mức chi một tháng dùng để lập kế hoạch. */
  monthly: number;
}

export interface LedgerSummary {
  curMonth: string;
  totalCash: number;
  cashAtMonthStart: number;
  cashAtYearStart: number;
  monthIncome: number;
  monthExpense: number;
  /** Tiền đổi mà không phải thu hay chi: mua vàng/cổ phiếu, chỉnh số dư, chuyển tiền chưa thấy vào. */
  monthOther: number;
  monthSaved: number;
  yearIncome: number;
  yearExpense: number;
  monthlyIncome: number;
  monthlyExpense: number;
  monthlySurplus: number;
  incomeGoal: number;
  savingsGoal: number;
  categories: CategoryRow[];
}

const whole = (v: unknown): number => {
  const n = Math.round(Number(v ?? 0));
  return Number.isFinite(n) ? n : 0;
};
const amountOf = (v: any): number => whole(v?.value ?? v);
const vnDay = (clockIso: string) =>
  new Date((Date.parse(clockIso || '') || Date.now()) + 7 * 3600_000).toISOString().slice(0, 10);

/** Đọc được cả dữ liệu trên web (Store) lẫn dữ liệu gốc của máy chủ (facts). */
function readEvents(source: any, today: string): LedgerEvent[] {
  const out: LedgerEvent[] = [];
  for (const raw of source?.events ?? []) {
    const p = raw.payload ?? raw;
    // Bản đã đảo và dòng đảo luôn triệt tiêu nhau nên bỏ cả hai; bản nháp, bản chờ chưa đụng tới tiền.
    if ((p.posting ?? raw.posting ?? 'posted') !== 'posted' || p.reversalOf || p.reversal || p.kind === 'opening') continue;
    const date = String(p.date ?? '').slice(0, 10);
    if (!date || date > today) continue;
    out.push({
      id: String(raw.id ?? ''),
      family: String(raw.family ?? raw.id ?? ''),
      kind: String(p.kind),
      account: String(p.accountId ?? p.account ?? ''),
      to: String(p.toAccountId ?? p.toAccount ?? p.to ?? ''),
      amount: p.kind === 'adjustment' && p.signed !== undefined ? whole(p.signed) : amountOf(p.amount),
      date,
      category: String(p.category || 'Chưa phân loại'),
      origin: String(p.originId ?? p.origin ?? ''),
      oneLeg: Boolean(p.oneLeg),
    });
  }
  return out;
}

/** Tiền đã dành và lịch góp trong tháng của các mục tiêu chưa lưu trữ. */
function readSavings(source: any, month: string, today: string): { saved: number; planned: number } {
  let saved = 0;
  let planned = 0;
  const inMonth = (date: unknown) => String(date ?? '').startsWith(month) && String(date).slice(0, 10) <= today;
  for (const raw of source?.goals ?? []) {
    const g = raw.payload ?? raw;
    if (g.status === 'archived') continue;
    for (const a of raw.allocations ?? []) if (inMonth(a.date)) saved += amountOf(a.amount);
    for (const a of source?.allocations ?? []) {
      if (a.goal_id === raw.id && a.active !== false && inMonth(a.business_date)) saved += amountOf(a.amount);
    }
    const c = g.contributionSchedule;
    const dueMonth = String(g.due ?? '').slice(0, 7);
    if (c && (g.status ?? 'active') === 'active' && String(c.start).slice(0, 7) <= month && (!dueMonth || month <= dueMonth) && !c.skipMonths?.includes(month)) {
      planned += amountOf(c.amount);
    }
  }
  return { saved, planned };
}

export function summarizeLedger(source: any, clockIso: string): LedgerSummary {
  const today = vnDay(clockIso);
  const curMonth = today.slice(0, 7);
  const monthStart = `${curMonth}-01`;
  const yearStart = `${curMonth.slice(0, 4)}-01-01`;

  const opened = new Map<string, string>();
  let totalCash = 0;
  for (const raw of source?.accounts ?? []) {
    const a = raw.payload ?? raw;
    const openedOn = String(a.openingDate ?? a.date ?? '').slice(0, 10);
    if (a.archived || openedOn > today) continue;
    opened.set(String(raw.id), openedOn);
    totalCash += amountOf(a.opening ?? a.openingBalance);
  }

  const events = readEvents(source, today);
  const categoryById = new Map<string, string>();
  for (const e of events) if (e.kind === 'expense') { categoryById.set(e.id, e.category); categoryById.set(e.family, e.category); }

  const buckets = new Map<string, { income: number; expense: number }>();
  const spentByMonth = new Map<string, Map<string, number>>();
  let monthFlow = 0;
  let yearIncome = 0;
  let yearExpense = 0;

  for (const e of events) {
    const own = opened.has(e.account) && e.date >= opened.get(e.account)!;
    const into = e.kind === 'transfer' && !e.oneLeg && opened.has(e.to) && e.date >= opened.get(e.to)!;
    const out = e.kind === 'expense' || e.kind === 'investment' || e.kind === 'transfer';
    const flow = (own ? (out ? -e.amount : e.amount) : 0) + (into ? e.amount : 0);
    totalCash += flow;
    if (e.date >= monthStart) monthFlow += flow;
    if (!own) continue;

    const month = e.date.slice(0, 7);
    const bucket = buckets.get(month) ?? { income: 0, expense: 0 };
    buckets.set(month, bucket);
    if (e.kind === 'income') {
      bucket.income += e.amount;
      if (e.date >= yearStart) yearIncome += e.amount;
    } else if (e.kind === 'expense' || (e.kind === 'refund' && e.origin)) {
      const amount = e.kind === 'expense' ? e.amount : -e.amount;
      const category = e.kind === 'expense' ? e.category : categoryById.get(e.origin) ?? e.category;
      bucket.expense += amount;
      if (e.date >= yearStart) yearExpense += amount;
      const byCategory = spentByMonth.get(month) ?? new Map<string, number>();
      byCategory.set(category, (byCategory.get(category) ?? 0) + amount);
      spentByMonth.set(month, byCategory);
    }
  }

  const current = buckets.get(curMonth) ?? { income: 0, expense: 0 };
  const baseline = computeMonthlyBaseline({
    allMonthBuckets: buckets,
    curMonth,
    curIncome: current.income,
    curNetExpense: current.expense,
    dayOfMonth: Number(today.slice(8, 10)),
  });

  const budgetRow = (source?.monthlyBudgets ?? source?.budgets ?? []).find((b: any) => (b.payload?.month ?? b.month) === curMonth);
  const budget = budgetRow?.payload ?? budgetRow;
  const limits = new Map<string, number>((budget?.categories ?? []).map((c: any) => [String(c.category), amountOf(c.amount)]));
  const savings = readSavings(source, curMonth, today);

  const spentNow = spentByMonth.get(curMonth) ?? new Map<string, number>();
  const usual = new Map<string, number>();
  for (const month of baseline.expenseMonths) for (const [category, amount] of spentByMonth.get(month) ?? []) usual.set(category, (usual.get(category) ?? 0) + amount);
  const names = new Set([...spentNow.keys(), ...usual.keys(), ...[...limits].filter(([, v]) => v > 0).map(([k]) => k)]);
  const categories = [...names]
    .map((category): CategoryRow => {
      const actual = spentNow.get(category) ?? 0;
      const monthly = Math.max(0, Math.round((usual.get(category) ?? 0) / Math.max(1, baseline.expenseMonths.length)));
      const limit = limits.get(category) ?? 0;
      return { category, actual, monthly, goal: limit > 0 ? limit : monthly };
    })
    .filter((c) => c.actual !== 0 || c.goal > 0)
    .sort((a, b) => Math.max(b.actual, b.goal) - Math.max(a.actual, a.goal) || a.category.localeCompare(b.category));

  const cashAtMonthStart = totalCash - monthFlow;
  return {
    curMonth,
    totalCash,
    cashAtMonthStart,
    cashAtYearStart: totalCash - yearIncome + yearExpense,
    monthIncome: current.income,
    monthExpense: current.expense,
    monthOther: monthFlow - current.income + current.expense,
    monthSaved: savings.saved,
    yearIncome,
    yearExpense,
    monthlyIncome: baseline.monthlyIncome,
    monthlyExpense: baseline.monthlyExpense,
    monthlySurplus: baseline.monthlyIncome - baseline.monthlyExpense,
    incomeGoal: amountOf(budget?.income) || baseline.monthlyIncome,
    savingsGoal: amountOf(budget?.reserve) || savings.planned,
    categories,
  };
}

/** Năm đầu là năm nay: phần đã ghi sổ cộng ước tính cho các tháng còn lại; các năm sau tăng đều theo giả định. */
function projectYears(sum: LedgerSummary, actualYear: number, actualMonth: number, monthly: number, growth: number) {
  const monthsLeft = 12 - Number(sum.curMonth.slice(5, 7));
  const year = monthly * 12;
  return {
    y1: Math.max(0, actualYear + Math.max(0, monthly - actualMonth) + monthly * monthsLeft),
    y2: Math.round(year * (1 + growth)),
    y3: Math.round(year * Math.pow(1 + growth, 2)),
    y4: Math.round(year * Math.pow(1 + growth, 3)),
    y5: Math.round(year * Math.pow(1 + growth, 4)),
  };
}

const empty = { y1: 0, y2: 0, y3: 0, y4: 0, y5: 0 };
const always = { s1: true, s2: true, s3: true, s4: true };

export function goalItems(sum: LedgerSummary): PlanAimGoalItem[] {
  return [
    { id: 'inc-salary', group: 'income', label: 'Thu nhập trong tháng', goal: sum.incomeGoal, actual: sum.monthIncome },
    { id: 'sav-reserve', group: 'savings', label: 'Đã dành cho mục tiêu', goal: sum.savingsGoal, actual: sum.monthSaved },
    ...sum.categories.map((c, i): PlanAimGoalItem => ({ id: `exp-${i + 1}`, group: 'expense', label: c.category, goal: c.goal, actual: c.actual })),
  ];
}

export function assetRow(assets: LedgerAssets) {
  const label = 'Vàng, cổ phiếu đang có (giữ nguyên giá hiện tại)' + (assets.unpriced ? ` — ${assets.unpriced} tài sản chưa có giá` : '');
  const v = Math.round(assets.value);
  return { id: 'ast-1', group: 'asset' as const, label, y1: v, y2: v, y3: v, y4: v, y5: v };
}

export function ledgerWorkbook(sum: LedgerSummary, assets: LedgerAssets, clockIso: string): PlanAimWorkbook {
  const annualIncome = sum.monthlyIncome * 12;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return {
    version: 1,
    updatedAt: clockIso || new Date().toISOString(),
    title: 'Bảng tính Kế hoạch & Mục tiêu',
    currency: 'VND',
    basis: LEDGER_BASIS,
    goalsSheet: {
      periodLabel: `Kỳ ${sum.curMonth}`,
      startingBalanceGoal: sum.cashAtMonthStart,
      startingBalanceActual: sum.cashAtMonthStart,
      otherActual: sum.monthOther,
      items: goalItems(sum),
    },
    fiveYearSheet: {
      startYear: Number(sum.curMonth.slice(0, 4)),
      inflationRate: 0.04,
      annualGrowthRate: INCOME_GROWTH,
      cashInBankY1: sum.cashAtYearStart,
      items: [
        { id: 'rev-1', group: 'revenue', label: `Thu nhập theo sổ (giả định tăng ${pct(INCOME_GROWTH)}/năm)`, ...projectYears(sum, sum.yearIncome, sum.monthIncome, sum.monthlyIncome, INCOME_GROWTH) },
        { id: 'rev-2', group: 'revenue', label: 'Thu nhập khác (tự điền)', ...empty },
        { id: 'opx-1', group: 'expense', label: `Chi tiêu theo sổ (giả định tăng ${pct(EXPENSE_GROWTH)}/năm)`, ...projectYears(sum, sum.yearExpense, sum.monthExpense, sum.monthlyExpense, EXPENSE_GROWTH) },
        { id: 'opx-2', group: 'expense', label: 'Khoản chi lớn dự kiến (tự điền)', ...empty },
        assetRow(assets),
        { id: 'lia-1', group: 'liability', label: 'Dư nợ (tự điền)', ...empty },
      ],
      loans: [
        { id: 'loan-1', name: 'Khoản vay (tự điền)', startYear: `Y${sum.curMonth.slice(0, 4)}`, principal: 0, annualRate: 0.085, months: 120 },
      ],
    },
    whatIfSheet: {
      scenarioNames: ['Như hiện tại', 'Giả định thu +20%', 'Giả định giảm chi 15%', 'Giả định chi tăng 20%'],
      fixedItems: [
        { id: 'fx-1', label: 'Bảo hiểm cả năm (tự điền)', annualCost: 0, ...always },
        { id: 'fx-2', label: 'Học tập, nâng cao kỹ năng (tự điền)', annualCost: 0, ...always },
        { id: 'fx-3', label: 'Du lịch, việc lớn trong năm (tự điền)', annualCost: 0, ...always },
      ],
      variableItems: sum.categories.filter((c) => c.monthly > 0).map((c, i) => ({
        id: `vr-${i + 1}`, label: c.category, monthlyBase: c.monthly, s1Pct: 1, s2Pct: 1, s3Pct: 0.85, s4Pct: 1.2,
      })),
      incomeItems: [
        { id: 'wi-1', label: 'Thu nhập cả năm theo mức hiện tại', annualBase: annualIncome, ...always },
        { id: 'wi-2', label: 'Thu thêm (giả định 20% thu nhập)', annualBase: Math.round(annualIncome * 0.2), s1: false, s2: true, s3: false, s4: false },
        { id: 'wi-3', label: 'Thưởng (tự điền)', annualBase: 0, ...always },
      ],
    },
    activeGoalPlan: null,
  };
}
