import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/domain/commands';
import { fixture } from '../src/domain/fixtures';
import type { Store } from '../src/domain/model';
import { periodPreset, snapshot } from '../src/domain/selectors';
import { accountLedgerSummary } from '../src/domain/transaction-history';

const run = (store: Store, kind: string, data: Record<string, unknown>) =>
  applyCommand(store, { kind, data, version: store.version, key: `XOA-${kind}-${store.version}` } as never);
const cash = (store: Store) => accountLedgerSummary(store, 'cash').balance;
const month = (store: Store) => { const s = snapshot(store, periodPreset('month', store)); return { cash: s.cash, income: s.income, gross: s.gross, net: s.net, flow: s.flow, pending: s.pending }; };
const find = (store: Store, description: string) => store.events.find((e) => e.description === description && !e.reversal)!;

describe('Xóa giao dịch không làm lệch số dư', () => {
  for (const posting of ['draft', 'pending']) for (const kind of ['expense', 'income'])
    it(`xóa khoản ${kind} ở trạng thái ${posting}: mọi số như chưa từng ghi`, () => {
      const before = fixture();
      const added = run(before, 'event', { kind, account: 'cash', amount: '70000', date: before.clock.slice(0, 10), description: 'Khoản thử', posting });
      expect(cash(added)).toBe(cash(before));
      const removed = run(added, 'deleteEvent', { id: find(added, 'Khoản thử').id, reason: 'Ghi nhầm' });
      expect(cash(removed)).toBe(cash(before));
      expect(month(removed)).toEqual(month(before));
    });

  it('xóa hoặc sửa khoản đã ghi sổ vẫn cho số đúng', () => {
    const before = fixture();
    const added = run(before, 'event', { kind: 'expense', account: 'cash', amount: '70000', date: before.clock.slice(0, 10), description: 'Khoản thử', posting: 'posted' });
    expect(BigInt(cash(before)) - BigInt(cash(added))).toBe(70000n);
    const id = find(added, 'Khoản thử').id;
    const edited = run(added, 'correct', { id, amount: '90000', description: 'Khoản đã sửa', reason: 'Nhập sai' });
    expect(BigInt(cash(before)) - BigInt(cash(edited))).toBe(90000n);
    const removed = run(added, 'deleteEvent', { id, reason: 'Ghi nhầm' });
    expect(month(removed)).toEqual(month(before));
  });
});
