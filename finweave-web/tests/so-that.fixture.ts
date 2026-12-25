// Sổ giống tình huống UAT 25/12/2026: mở sổ từ tháng 10, tháng 10 và 11 chỉ có vài khoản chi, lương mới ghi trong tháng 12.
// Số tiền tự đặt cho test, không lấy từ sổ của người thật.
import { fixture } from '../src/domain/fixtures';
import type { Event, Goal, Holding, Store } from '../src/domain/model';

export const event = (id: string, data: Partial<Event> & Pick<Event, 'kind' | 'amount' | 'date' | 'account'>): Event => ({
  id, category: 'Khác', description: id, posting: 'posted', reconciliation: 'clear', source: 'manual-owner', version: 1, history: [], ...data,
});

export function uatStore(): Store {
  const s = fixture('F-EMPTY');
  const holding: Holding = {
    id: 'hpg', name: 'HPG', kind: 'stock', market: 'HOSE', product: '', purity: '', unit: 'share', quantity: '100', date: '2026-12-10', source: 'server', archived: false,
    quantities: [{ quantity: '100', date: '2026-12-10', reason: 'Mua' }],
    quotes: [{ price: '26000', currency: 'VND', unit: 'share', date: '2026-12-20T10:00:00+07:00', source: 'manual-owner', compatible: true }],
  };
  const goal: Goal = {
    id: 'laptop', name: 'Mua laptop', target: '20000000', due: '2027-06-30', status: 'active', history: [],
    allocations: [{ id: 'al-1', account: 'bank', amount: '1000000', date: '2026-12-12' }],
    contributionSchedule: { amount: '2000000', account: 'bank', start: '2026-12-15', day: 15 },
  };
  return {
    ...s,
    clock: '2026-12-25T10:00:00+07:00',
    tracking: '2026-10-01',
    accounts: [
      { id: 'cash', name: 'Tiền mặt', kind: 'cash', opening: '1000000', date: '2026-10-01', archived: false, source: 'manual-owner' },
      { id: 'bank', name: 'Ngân hàng', kind: 'bank', opening: '20000000', date: '2026-10-01', archived: false, source: 'manual-owner' },
    ],
    events: [
      event('oct', { kind: 'expense', amount: '300000', account: 'cash', date: '2026-10-20', category: 'Ăn uống' }),
      event('nov', { kind: 'expense', amount: '500000', account: 'bank', date: '2026-11-18', category: 'Ăn uống' }),
      event('luong', { kind: 'income', amount: '10000000', account: 'bank', date: '2026-12-05', category: 'Lương' }),
      event('nha', { kind: 'expense', amount: '3500000', account: 'bank', date: '2026-12-02', category: 'Nhà ở' }),
      event('an-1', { kind: 'expense', amount: '60000', account: 'cash', date: '2026-12-08', category: 'Ăn uống' }),
      event('an-2', { kind: 'expense', amount: '80000', account: 'cash', date: '2026-12-22', category: 'Ăn uống' }),
      event('ao', { kind: 'expense', amount: '400000', account: 'bank', date: '2026-12-10', category: 'Mua sắm' }),
      event('ao-hoan', { kind: 'refund', amount: '150000', account: 'bank', date: '2026-12-11', category: 'Mua sắm', origin: 'ao' }),
      event('co-phieu', { kind: 'investment', amount: '2600000', account: 'bank', date: '2026-12-10', category: 'Đầu tư', holding: 'hpg' }),
      event('rut-tien', { kind: 'transfer', amount: '500000', account: 'bank', to: 'cash', date: '2026-12-09', category: 'Chuyển tiền' }),
      event('chinh', { kind: 'adjustment', amount: '-50000', account: 'cash', date: '2026-12-23', category: 'Điều chỉnh chưa xác định' }),
      event('nhap', { kind: 'expense', amount: '999000', account: 'cash', date: '2026-12-24', category: 'Ăn uống', posting: 'draft' }),
    ],
    holdings: [holding],
    goals: [goal],
    monthlyBudgets: [],
    reviews: [], plans: [], imports: [], sources: [],
  };
}

/** Các số đúng của sổ trên, tính bằng tay. */
export const uatNumbers = {
  cashNow: 21_000_000 - 300_000 - 500_000 + 10_000_000 - 3_500_000 - 140_000 - 250_000 - 2_600_000 - 50_000, // 23.660.000
  cashStartOfMonth: 20_200_000,
  income: 10_000_000,
  netExpense: 3_890_000, // 3.500.000 + 140.000 + (400.000 − 150.000)
  other: -2_650_000, // mua cổ phiếu 2.600.000 và chỉnh số dư −50.000
  saved: 1_000_000,
  stock: 2_600_000,
};
