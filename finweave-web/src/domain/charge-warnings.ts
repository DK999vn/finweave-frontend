// FR-PLAN-02 mục 4: báo trước ngày trừ khi tài khoản bị trừ không đủ tiền
// ("Ngày mai Netflix trừ 260.000 ₫, ví MoMo chỉ còn 120.000 ₫"). Xét các khoản chi định kỳ đến hạn hôm nay hoặc ngày mai
// còn phần chưa trả; số dư dùng được là số dư trừ phần đã để dành cho mục tiêu.
import type { Store } from './model';
import { D, day, plannedRows } from './selectors';
import { accountAvailableBalances } from './safe-to-spend';

export interface ChargeWarning { planId: string; name: string; due: string; account: string; accountName: string; amount: bigint; available: bigint }

const addDays = (date: string, n: number) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

export function upcomingChargeWarnings(store: Store): ChargeWarning[] {
  const today = day(store.clock);
  const tomorrow = addDays(today, 1);
  const balances = accountAvailableBalances(store, today);
  // Nhiều khoản trừ cùng tài khoản: cộng dồn theo thứ tự ngày để không báo thiếu sót.
  const due = store.plans.filter(p => p.kind === 'expense' && !p.archived)
    .flatMap(p => plannedRows(store, p).filter(r => r.date >= today && r.date <= tomorrow && D(r.remaining).gt(0)).map(r => ({ p, r })))
    .sort((a, b) => a.r.date.localeCompare(b.r.date));
  const used = new Map<string, bigint>();
  const out: ChargeWarning[] = [];
  for (const { p, r } of due) {
    const available = balances.get(p.account);
    if (available === undefined) continue;
    const amount = BigInt(D(r.remaining).toFixed(0));
    const before = available - (used.get(p.account) ?? 0n);
    used.set(p.account, (used.get(p.account) ?? 0n) + amount);
    if (before < amount) {
      out.push({ planId: p.id, name: p.name, due: r.date, account: p.account, accountName: store.accounts.find(a => a.id === p.account)?.name ?? p.account, amount, available: before });
    }
  }
  return out;
}
