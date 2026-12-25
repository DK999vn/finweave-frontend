import type { Command, Event, Store } from './model';
import { D, money, movement } from './selectors';
import { accountLedgerSummary } from './transaction-history';

/**
 * Câu cảnh báo khi giao dịch làm số dư một tài khoản xuống dưới 0. Chỉ nhắc, không chặn:
 * người dùng có thể chưa ghi khoản thu trước đó. Trả '' khi không có gì để nhắc.
 */
export function overdraftWarning(store: Store, command: Command): string {
  const d = command.data;
  if (!/^\d+$/.test(d.amount ?? '')) return '';
  let account: string, delta;
  if (command.kind === 'event') {
    if ((d.posting || 'posted') !== 'posted' || !['expense', 'investment', 'transfer'].includes(d.kind)) return '';
    account = d.account;
    delta = D(d.amount).plus(d.fee || 0).neg();
  } else if (command.kind === 'correct') {
    const old = store.events.find((e) => e.id === d.id);
    if (!old || old.posting !== 'posted') return '';
    // Sửa giảm khoản thu hoặc tăng khoản chi đều có thể làm âm tài khoản.
    const next: Event = { ...old, amount: (old.amount.startsWith('-') ? '-' : '') + d.amount };
    account = old.account;
    delta = movement(next, account).minus(movement(old, account));
  } else return '';
  if (!delta.isNegative()) return '';
  const after = D(accountLedgerSummary(store, account).balance).plus(delta);
  if (!after.isNegative()) return '';
  const name = store.accounts.find((a) => a.id === account)?.name ?? 'Tài khoản';
  return `Cảnh báo: ${name} sẽ âm ${money(after.abs().toFixed(0))}. Kiểm tra lại số tiền và tài khoản; nếu đúng, bạn vẫn lưu được.`;
}
