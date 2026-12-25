// UAT 25/12/2026, ca K08: bảng tính hiện số không có trong sổ (số dư đầu kỳ 50 triệu, thu phụ 5%, thưởng 1,5 tháng lương, bảo hiểm 18 triệu…).
// Luật: mọi số lấy từ sổ; sổ không có thì để 0 cho người dùng tự điền (FR-PLAN-05).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fixture } from '../src/domain/fixtures';
import type { Store } from '../src/domain/model';
import { buildWorkbookFromLedger, computeGoalRoadmapAndWorkbook, evaluateWorkbookFormulas, syncWorkbookActualsFromLedger } from '../src/domain/plan-aim-engine';
import { event, uatNumbers as n, uatStore } from './so-that.fixture';

const build = (s: Store) => { const wb = buildWorkbookFromLedger(s, s.clock, null); return { wb, ev: evaluateWorkbookFormulas(wb) }; };
const row = (wb: ReturnType<typeof build>['wb'], label: string) => wb.goalsSheet.items.find((i) => i.label === label);

describe('bảng tính chỉ dùng số trong sổ', () => {
  it('bảng tháng: đầu kỳ + thu − chi + khoản khác đúng bằng tiền đang có', () => {
    const { wb, ev } = build(uatStore());
    expect(wb.goalsSheet.startingBalanceActual).toBe(n.cashStartOfMonth);
    expect(ev.goals.incomeActual).toBe(n.income);
    expect(ev.goals.expenseActual).toBe(n.netExpense);
    expect(wb.goalsSheet.otherActual).toBe(n.other);
    expect(ev.goals.endingBalanceActual).toBe(n.cashNow);
  });

  it('chỉ có một dòng thu; tiền dành cho mục tiêu là số đã dành thật, không phải phần còn dư', () => {
    const { wb, ev } = build(uatStore());
    expect(wb.goalsSheet.items.filter((i) => i.group === 'income')).toHaveLength(1);
    expect(ev.goals.savingsActual).toBe(n.saved);
    expect(ev.goals.savingsGoal).toBe(2_000_000);
  });

  it('chi tiêu: đủ mọi danh mục, đã trừ hoàn tiền; mục tiêu lấy từ ngân sách tháng, chưa có thì bằng mức đang chi', () => {
    const s = uatStore();
    expect(row(build(s).wb, 'Mua sắm')).toMatchObject({ actual: 250_000, goal: 250_000 });
    const categories = ['Y tế', 'Giáo dục', 'Giải trí', 'Thú cưng', 'Quà tặng'];
    s.events.push(...categories.map((category, i) => event('them-' + i, { kind: 'expense', amount: '10000', account: 'cash', date: '2026-12-15', category })));
    s.monthlyBudgets = [{ id: 'BUDGET_2026-12', version: 1, month: '2026-12', accountIds: ['cash', 'bank'], income: '12000000', reserve: '1500000', categories: [{ category: 'Ăn uống', amount: '700000' }, { category: 'Đi lại', amount: '500000' }] }];
    const { wb, ev } = build(s);
    for (const category of [...categories, 'Nhà ở', 'Mua sắm', 'Ăn uống']) expect(row(wb, category), category).toBeTruthy();
    expect(row(wb, 'Ăn uống')).toMatchObject({ actual: 140_000, goal: 700_000 });
    expect(row(wb, 'Đi lại')).toMatchObject({ actual: 0, goal: 500_000 });
    expect(ev.goals).toMatchObject({ incomeGoal: 12_000_000, savingsGoal: 1_500_000 });
  });

  it('đầu tháng: "Thực tế" là của tháng này, không chép số tháng trước', () => {
    const s = { ...uatStore(), clock: '2026-12-03T10:00:00+07:00' };
    const { ev } = build(s);
    expect(ev.goals.incomeActual).toBe(0);
    expect(ev.goals.expenseActual).toBe(3_500_000);
    expect(ev.goals.endingBalanceActual).toBe(n.cashStartOfMonth - 3_500_000);
  });

  it('bảng 5 năm: cuối năm nay đúng bằng tiền đang có; không có thu phụ; tài sản là giá trị thật', () => {
    const { wb, ev } = build(uatStore());
    expect(ev.fiveYear.years[0].endingCash).toBe(n.cashNow);
    expect(ev.fiveYear.years[0].revenue).toBe(n.income);
    expect(ev.fiveYear.years.map((y) => y.otherAssets)).toEqual(Array(5).fill(n.stock));
    const extra = wb.fiveYearSheet.items.filter((i) => /tự điền/.test(i.label));
    expect(extra.length).toBeGreaterThan(0);
    for (const item of extra) expect([item.y1, item.y2, item.y3, item.y4, item.y5]).toEqual([0, 0, 0, 0, 0]);
  });

  it('bảng kịch bản: khoản chưa có trong sổ để 0; chi biến đổi gồm mọi danh mục', () => {
    const { wb, ev } = build(uatStore());
    for (const item of wb.whatIfSheet.fixedItems) expect(item.annualCost, item.label).toBe(0);
    expect(ev.whatIf.scenarios[0].totalIncome).toBe(n.income * 12);
    expect(ev.whatIf.scenarios[0].totalCost).toBe(n.netExpense * 12);
    expect(ev.whatIf.scenarios[1].totalIncome).toBe(n.income * 12 * 1.2);
    expect(wb.whatIfSheet.incomeItems.find((i) => /Thưởng/.test(i.label))?.annualBase).toBe(0);
  });

  it('sổ trống: mọi số bằng 0, không bịa lương 25 triệu', () => {
    const { wb, ev } = build(fixture('F-EMPTY'));
    expect(ev.goals).toMatchObject({ incomeGoal: 0, incomeActual: 0, expenseGoal: 0, expenseActual: 0, endingBalanceGoal: 0, endingBalanceActual: 0 });
    expect(ev.fiveYear.years.at(-1)).toMatchObject({ revenue: 0, expenses: 0, netWorth: 0 });
    expect(ev.whatIf.scenarios.map((s) => [s.totalIncome, s.totalCost])).toEqual(Array(4).fill([0, 0]));
    expect(JSON.stringify(wb)).not.toMatch(/[1-9]\d{6,}/);
  });

  it('đồng bộ lại thì cập nhật cả dòng thu, dòng tiết kiệm của bảng do trợ lý tạo', () => {
    const s = uatStore();
    const made = computeGoalRoadmapAndWorkbook('Lập kế hoạch để dành 30 triệu trong 12 tháng', s, s.clock).workbook;
    s.events.push(event('thuong', { kind: 'income', amount: '1000000', account: 'bank', date: '2026-12-25', category: 'Thưởng' }));
    const ev = evaluateWorkbookFormulas(syncWorkbookActualsFromLedger(made, s, s.clock));
    expect(ev.goals.incomeActual).toBe(11_000_000);
    expect(ev.goals.savingsActual).toBe(n.saved);
    expect(ev.goals.endingBalanceActual).toBe(n.cashNow + 1_000_000);
  });

  it('kế hoạch của trợ lý không coi tiền đang có là tiền đã dành cho mục tiêu', () => {
    const s = uatStore();
    const plan = computeGoalRoadmapAndWorkbook('Lập kế hoạch mua xe 50 triệu trong 2 năm', s, s.clock);
    expect(plan.roadmap.currentSavingsVnd).toBe(0);
    const declared = computeGoalRoadmapAndWorkbook('Đã có 10 triệu, lập kế hoạch mua xe 50 triệu trong 2 năm', s, s.clock);
    expect(declared.roadmap.currentSavingsVnd).toBe(10_000_000);
  });

  it('kế hoạch có giả định vay mua: phần mua được là tài sản, tài sản ròng không âm oan', () => {
    const s = uatStore();
    const { evaluated } = computeGoalRoadmapAndWorkbook('Lập kế hoạch mua nhà 2 tỷ trong 5 năm', s, s.clock);
    const y1 = evaluated.fiveYear.years[0];
    expect(y1.totalAssets).toBeGreaterThanOrEqual(1_000_000_000);
    expect(y1.netWorth).toBeGreaterThan(0);
  });

  it('web và máy chủ dùng cùng một cách tính (hai file phải giống nhau)', () => {
    const read = (path: string) => readFileSync(path, 'utf8').replace(/\r/g, '').replace(/from '(\.\/[\w-]+)(?:\.ts)?'/g, "from '$1'").replace('./ai-planning-engine', './plan-aim-engine');
    expect(read('src/domain/plan-aim-ledger.ts')).toBe(read('../finweave-backend/src/runtime/plan-aim-ledger.ts'));
    const baseline = (path: string) => read(path).replace(/^\/\*\*[\s\S]*?\*\/\n/, '');
    expect(baseline('src/domain/monthly-baseline.ts')).toBe(baseline('../finweave-backend/src/runtime/monthly-baseline.ts'));
  });
});
