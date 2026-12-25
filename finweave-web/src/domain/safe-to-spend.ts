// FR-DASH-01: đổi sổ của web (Store) sang dạng chung rồi gọi packages/domain; không tự tính công thức ở đây.
// Máy chủ (runtime/ai-briefing.ts) gọi cùng hàm `safeToSpendFromLedger`, nên Trợ lý và Tổng quan luôn nói một con số.
import * as shared from '../../../packages/domain/src/ledger-safe-to-spend.ts';
import type { Ledger, SafeToSpendView } from '../../../packages/domain/src/ledger-safe-to-spend.ts';
import type { Store } from './model';
import { D, day, eligible } from './selectors';

export { ESSENTIAL_CATEGORIES, ESSENTIAL_MIN_DAYS, ESSENTIAL_WINDOW_DAYS, nextPayday, type IncomeSource, type SafeToSpendView } from '../../../packages/domain/src/ledger-safe-to-spend.ts';

const toBig = (value: string) => BigInt(D(value).toFixed(0));

export function ledgerOf(store: Store): Ledger {
  return {
    tracking: day(store.tracking) || day(store.clock),
    accounts: store.accounts.map(a => ({ id: a.id, opening: toBig(a.opening), openingDate: a.date, archived: a.archived })),
    events: store.events.map(e => ({
      id: e.id, kind: e.kind, amount: toBig(e.amount), date: e.date, account: e.account, to: e.to, oneLeg: e.oneLeg,
      category: e.category, effective: eligible(e), plan: e.plan, origin: e.origin, holding: e.holding,
    })),
    plans: store.plans.map(p => ({
      id: p.id, kind: p.kind, amount: toBig(p.amount), account: p.account, start: p.date, end: p.end,
      recurrence: p.recurrence, day: p.day, archived: p.archived, holding: p.holding,
    })),
    goals: store.goals.map(g => ({
      status: g.status,
      allocations: g.allocations.map(a => ({ account: a.account, amount: toBig(a.amount), date: a.date })),
      ...(g.contributionSchedule ? { schedule: { ...g.contributionSchedule, amount: toBig(g.contributionSchedule.amount) } } : {}),
    })),
  };
}

export const nextIncome = (store: Store, today: string, payday: number | null) => shared.nextIncome(ledgerOf(store), today, payday);
/** Số dư dùng được của từng tài khoản chưa lưu trữ, trừ phần đã để dành cho mục tiêu (như `accountAvailable`, nhưng không chặn ở 0). */
export const accountAvailableBalances = (store: Store, today: string) => shared.accountAvailableBalances(ledgerOf(store), today);
export const spendableBalances = (store: Store, today: string) => [...accountAvailableBalances(store, today).values()];
export const plannedObligations = (store: Store) => shared.plannedObligations(ledgerOf(store), day(store.clock));
export const goalUnfunded = (store: Store, today: string, periodEnd: string) => shared.goalUnfunded(ledgerOf(store), today, periodEnd);
export const essentialPerDay = (store: Store, today: string) => shared.essentialPerDay(ledgerOf(store), today);
export const spentToday = (store: Store, today: string) => shared.spentToday(ledgerOf(store), today);

/** Ba con số chính cho Tổng quan. `payday`: ngày lương người dùng trả lời (1–31) hoặc null. */
export const safeToSpendFor = (store: Store, payday: number | null = null): SafeToSpendView => shared.safeToSpendFromLedger(ledgerOf(store), day(store.clock), payday);

/** Giao dịch chưa ghi mà Trợ lý đề xuất (Tool Card `add_transaction`). */
export interface ProposedTransaction { kind: string; amountVnd: number | string; accountId?: string; date?: string; category?: string }

/**
 * FR-REC-03 mục 3, FR-DEMO-07 bước 1: "Tiêu được hôm nay" trước và sau nếu ghi giao dịch đề xuất.
 * Tính bằng đúng hàm của Tổng quan trên bản sao của sổ, không ghi gì. Trả null nếu không áp được (thiếu số tiền, loại khác).
 */
export function safeToSpendImpact(store: Store, proposal: ProposedTransaction, payday: number | null = null): { before: SafeToSpendView; after: SafeToSpendView } | null {
  const amount = Math.round(Number(proposal.amountVnd));
  if (!['expense', 'income', 'refund'].includes(proposal.kind) || !Number.isFinite(amount) || amount <= 0) return null;
  const today = day(store.clock);
  const account = store.accounts.find(a => a.id === proposal.accountId && !a.archived) ?? store.accounts.find(a => !a.archived);
  if (!account) return null;
  const date = proposal.date && /^\d{4}-\d{2}-\d{2}$/.test(proposal.date) && proposal.date <= today ? proposal.date : today;
  const hypothetical = {
    id: 'safe-to-spend-preview', kind: proposal.kind as Store['events'][number]['kind'], amount: String(amount), date, account: account.id,
    category: proposal.category ?? 'Khác', description: 'Xem trước', posting: 'posted' as const, reconciliation: 'clear' as const,
    source: 'preview', version: 1, history: [],
  };
  return { before: safeToSpendFor(store, payday), after: safeToSpendFor({ ...store, events: [...store.events, hypothetical] }, payday) };
}
