// FR-DASH-01: dựng đầu vào ba con số từ sổ của web (Store) và các tính chất ở mức sổ (behavior.md §5.1).
import { describe, expect, it } from 'vitest';
import type { Event, Goal, PlanItem, Store } from '../src/domain/model';
import { essentialPerDay, goalUnfunded, nextIncome, nextPayday, plannedObligations, safeToSpendFor, spendableBalances } from '../src/domain/safe-to-spend';
import { LEDGER_CHANNEL, announceLedgerChange, onLedgerChange } from '../src/services/ledger-sync';

const TODAY = '2026-11-30';
let n = 0;
const ev = (over: Partial<Event>): Event => ({ id: 'E' + ++n, kind: 'expense', amount: '0', date: TODAY, account: 'A1', category: 'Khác', description: 'test', posting: 'posted', reconciliation: 'clear', source: 'manual', version: 1, history: [], ...over });
const plan = (over: Partial<PlanItem>): PlanItem => ({ id: 'P' + ++n, name: 'plan', kind: 'expense', amount: '0', account: 'A1', date: '2026-01-01', end: '2027-12-31', recurrence: 'monthly', day: 1, category: 'Hóa đơn', archived: false, version: 1, baselineCash: null, baselineAssets: null, history: [], ...over });
const goal = (over: Partial<Goal>): Goal => ({ id: 'G' + ++n, name: 'goal', target: '10000000', due: '2027-12-31', status: 'active', allocations: [], history: [], ...over });
function store(over: Partial<Store> = {}): Store {
  return {
    version: 1, scenario: 'TEST', clock: TODAY + 'T09:00:00+07:00', tracking: '2026-10-01',
    accounts: [
      { id: 'A1', name: 'Ngân hàng', kind: 'bank', opening: '4200000', date: '2026-10-01', archived: false, source: 'manual' },
      { id: 'A2', name: 'Ví', kind: 'wallet', opening: '0', date: '2026-10-01', archived: false, source: 'manual' },
    ],
    events: [], holdings: [], sources: [], reviews: [], plans: [], goals: [], simulations: [], imports: [], audit: [], counter: 0, fault: 'none',
    ...over,
  };
}

describe('FR-DASH-01 đầu vào từ sổ', () => {
  it('FR-DASH-01 B: số dư tới hết hôm nay, bỏ giao dịch chờ, giao dịch tương lai, tài khoản lưu trữ; trừ phần để dành cho mục tiêu', () => {
    const s = store({
      accounts: [...store().accounts, { id: 'A3', name: 'Cũ', kind: 'cash', opening: '9000000', date: '2026-10-01', archived: true, source: 'manual' }],
      events: [ev({ amount: '300000', date: '2026-11-10' }), ev({ amount: '50000', posting: 'pending' }), ev({ amount: '70000', date: '2026-12-02' }), ev({ kind: 'transfer', amount: '200000', to: 'A2' })],
      goals: [goal({ allocations: [{ id: 'x', account: 'A1', amount: '400000', date: '2026-11-01' }] })],
    });
    expect(spendableBalances(s, TODAY)).toEqual([3_300_000n, 200_000n]);
  });

  it('FR-DASH-01 H: ngày nhận tiền gần nhất từ khoản thu trong Kế hoạch hoặc ngày lương đã trả lời; không có thì cuốn chiếu', () => {
    const withIncome = store({ plans: [plan({ kind: 'income', day: 10, amount: '8000000' })] });
    expect(nextIncome(withIncome, TODAY, null)).toEqual({ date: '2026-12-10', source: 'plan' });
    expect(nextIncome(withIncome, TODAY, 5)).toEqual({ date: '2026-12-05', source: 'payday' });
    expect(nextIncome(store(), TODAY, null)).toEqual({ date: null, source: 'rolling' });
    expect(nextIncome(store(), TODAY, 30)).toEqual({ date: '2026-12-30', source: 'payday' });
    expect(nextPayday('2027-01-31', 31)).toBe('2027-02-28');
    expect(safeToSpendFor(store())).toMatchObject({ rolling: true, daysLeft: 30, incomeSource: 'rolling' });
  });

  it('FR-DASH-01 O: phần còn phải trả của khoản chi trong Kế hoạch; lần đã khớp chi thực thì không trừ nữa', () => {
    const rent = plan({ day: 1, amount: '1500000' }), phone = plan({ day: 30, amount: '100000' });
    const s = store({ plans: [rent, phone], events: [ev({ amount: '100000', plan: phone.id })] });
    const obligations = plannedObligations(s);
    expect(obligations.find(o => o.due === '2026-12-01')?.amount).toBe(1_500_000n);
    expect(obligations.some(o => o.due === '2026-11-30')).toBe(false);
    s.plans.push(plan({ kind: 'income', day: 10, amount: '8000000' }));
    expect(safeToSpendFor(s).obligationsDue).toBe(1_500_000n);
  });

  it('FR-DASH-01 G: phần chưa góp của lần góp trong kỳ; góp trước hạn được trừ', () => {
    const schedule = { amount: '300000', account: 'A1', start: '2026-01-01', day: 5 };
    expect(goalUnfunded(store({ goals: [goal({ contributionSchedule: schedule })] }), TODAY, '2026-12-10')).toBe(300_000n);
    const partly = goal({ contributionSchedule: schedule, allocations: [{ id: 'a', account: 'A1', amount: '120000', date: TODAY }] });
    expect(goalUnfunded(store({ goals: [partly] }), TODAY, '2026-12-10')).toBe(180_000n);
    expect(goalUnfunded(store({ goals: [goal({ contributionSchedule: { ...schedule, skipMonths: ['2026-12'] } })] }), TODAY, '2026-12-10')).toBe(0n);
    expect(goalUnfunded(store({ goals: [goal({ contributionSchedule: schedule, status: 'archived' })] }), TODAY, '2026-12-10')).toBe(0n);
  });

  it('FR-DASH-01 E: trung bình chi ăn uống, đi lại mỗi ngày trước hôm nay (Q5); dưới 3 tuần dữ liệu thì độ tin cậy thấp', () => {
    const days = Array.from({ length: 10 }, (_, i) => `2026-11-${String(16 + i).padStart(2, '0')}`);
    const s = store({ tracking: '2026-11-16', events: [...days.map(d => ev({ amount: '100000', date: d, category: 'Ăn uống' })), ev({ amount: '9000000', date: '2026-11-20', category: 'Mua sắm' }), ev({ amount: '500000', category: 'Ăn uống' })] });
    // 14 ngày (16/11 → 29/11), tổng 1.000.000 ₫ → 71.428 ₫/ngày (làm tròn xuống); khoản hôm nay và Mua sắm không tính.
    expect(essentialPerDay(s, TODAY)).toEqual({ perDay: 71_428n, days: 14 });
    expect(safeToSpendFor(s).essentialLowConfidence).toBe(true);
  });

  it('FR-DASH-01 E: ghi chép thưa (ít hơn nửa số ngày) vẫn ra E khác 0, nên Tiền rảnh không bằng Tiêu được (Q5)', () => {
    const s = store({ events: ['2026-11-03', '2026-11-12', '2026-11-25'].map(d => ev({ amount: '140000', date: d, category: 'Đi lại' })) });
    // Cửa sổ 56 ngày (05/10 → 29/11, sau ngày bắt đầu theo dõi 01/10): 3 ngày có chi, 53 ngày bằng 0. Trung vị sẽ là 0.
    expect(essentialPerDay(s, TODAY)).toEqual({ perDay: 7_500n, days: 56 });
    const view = safeToSpendFor(s);
    expect(view.essentialRemaining).toBe(7_500n * 30n);
    expect(view.tier3Free).toBeLessThan(view.safeToSpend);
  });
});

describe('FR-DASH-01 tính chất ở mức sổ', () => {
  const base = () => store({
    plans: [plan({ kind: 'income', day: 12, amount: '8000000' }), plan({ day: 1, amount: '1500000' })],
    goals: [goal({ contributionSchedule: { amount: '300000', account: 'A1', start: '2026-01-01', day: 5 } })],
  });

  it('FR-DASH-01 ghi một khoản chi 45.000 ₫ hôm nay thì Tiêu được giảm đúng 45.000 ₫', () => {
    const before = safeToSpendFor(base()), s = base();
    s.events.push(ev({ amount: '45000', category: 'Ăn uống', description: 'Phở' }));
    const after = safeToSpendFor(s);
    expect(after.safeToSpend).toBe(before.safeToSpend - 45_000n);
    expect(after.safeToSpendToday).toBe(before.safeToSpendToday - 45_000n);
    expect(after.spentToday).toBe(45_000n);
  });

  it('FR-DASH-01 chuyển tiền giữa hai tài khoản chi tiêu được thì không đổi', () => {
    const s = base();
    s.events.push(ev({ kind: 'transfer', amount: '1000000', to: 'A2' }));
    expect(safeToSpendFor(s).safeToSpend).toBe(safeToSpendFor(base()).safeToSpend);
  });

  it('FR-DASH-01 góp cho mục tiêu của kỳ thì không đổi; góp vượt thì chỉ giảm phần vượt', () => {
    const before = safeToSpendFor(base()).safeToSpend;
    for (const [amount, drop] of [['300000', 0n], ['500000', 200_000n]] as const) {
      const s = base();
      s.goals[0].allocations.push({ id: 'g', account: 'A1', amount, date: TODAY });
      expect(safeToSpendFor(s).safeToSpend).toBe(before - drop);
    }
  });

  it('FR-DASH-01 thêm hóa đơn đến hạn trong kỳ thì Tiêu được không tăng', () => {
    const s = base();
    s.plans.push(plan({ day: 8, amount: '250000' }));
    expect(safeToSpendFor(s).safeToSpend).toBe(safeToSpendFor(base()).safeToSpend - 250_000n);
  });
});

describe('FR-DASH-01 tab khác cập nhật', () => {
  it('FR-DASH-01 ghi sổ ở tab A thì tab B cùng workspace nhận tin; tab A và workspace khác thì không', async () => {
    const got: string[] = [];
    const stopB = onLedgerChange('W1', v => got.push('B@' + v), 'tab-b');
    const stopA = onLedgerChange('W1', v => got.push('A@' + v), 'tab-a');
    const stopOther = onLedgerChange('W2', v => got.push('W2@' + v), 'tab-c');
    announceLedgerChange('W1', 7, 'tab-a');
    await new Promise(r => setTimeout(r, 100));
    stopA(); stopB(); stopOther();
    expect(got).toEqual(['B@7']);
    expect(LEDGER_CHANNEL).toBe('finweave-ledger-v1');
  });
});
