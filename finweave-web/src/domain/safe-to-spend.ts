// FR-DASH-01: dựng đầu vào cho hàm thuần packages/domain từ sổ của web (Store), không tự tính công thức ở đây.
// Ánh xạ theo behavior.md §5.1; những dữ liệu sổ chưa có được ghi rõ ở từng dòng.
import { computeSafeToSpend, resolvePeriod, type Obligation, type SafeToSpendResult } from '../../../packages/domain/src/safe-to-spend.ts';
import type { Store } from './model';
import { D, day, eligible, movement, occurrences, plannedRows } from './selectors';

/** Danh mục "thiết yếu" dùng ước lượng E (glossary §3: ăn, đi lại). Sổ chưa có cờ `categories.essential`. */
export const ESSENTIAL_CATEGORIES = ['ăn uống', 'đi lại', 'di chuyển'];
/** Cửa sổ ước lượng E: trung bình chi thiết yếu mỗi ngày trong 8 tuần trước hôm nay. */
export const ESSENTIAL_WINDOW_DAYS = 56;
/** Dưới 3 tuần dữ liệu thì E có độ tin cậy thấp (behavior.md §5.1). */
export const ESSENTIAL_MIN_DAYS = 21;

export type IncomeSource = 'plan' | 'payday' | 'rolling';
export interface SafeToSpendView extends SafeToSpendResult {
  incomeSource: IncomeSource;
  /** true khi có dưới 3 tuần dữ liệu để ước lượng E. */
  essentialLowConfidence: boolean;
}

const toBig = (value: string) => BigInt(D(value).toFixed(0));
const addDays = (date: string, n: number) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

/** Ngày `payday` (1–31) kế tiếp, sau hôm nay; tháng ngắn thì lấy ngày cuối tháng. */
export function nextPayday(today: string, payday: number): string {
  let [y, m] = today.split('-').map(Number);
  for (let i = 0; i < 3; i++) {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const date = `${y}-${String(m).padStart(2, '0')}-${String(Math.min(payday, last)).padStart(2, '0')}`;
    if (date > today) return date;
    m++; if (m === 13) { m = 1; y++; }
  }
  throw Error('PAYDAY_INVALID');
}

/** Ngày nhận tiền gần nhất sau hôm nay: từ khoản thu trong Kế hoạch, hoặc ngày lương người dùng đã trả lời. */
export function nextIncome(store: Store, today: string, payday: number | null): { date: string | null; source: IncomeSource } {
  const fromPlans = store.plans.filter(p => p.kind === 'income').flatMap(p => occurrences(p).map(o => o.date)).filter(d => d > today).sort()[0];
  const fromPayday = payday && payday >= 1 && payday <= 31 ? nextPayday(today, payday) : undefined;
  if (fromPlans && (!fromPayday || fromPlans <= fromPayday)) return { date: fromPlans, source: 'plan' };
  if (fromPayday) return { date: fromPayday, source: 'payday' };
  return { date: null, source: 'rolling' };
}

/** Số dư dùng được của từng tài khoản chưa lưu trữ tới hết hôm nay, trừ phần đã để dành cho mục tiêu (như `accountAvailable`, nhưng không chặn ở 0). */
export function accountAvailableBalances(store: Store, today: string): Map<string, bigint> {
  const allocations = store.goals.filter(g => g.status !== 'archived').flatMap(g => g.allocations);
  return new Map(store.accounts.filter(a => !a.archived).map(a => {
    let balance = a.date <= today ? D(a.opening) : D(0);
    for (const e of store.events) if (e.date >= a.date && e.date <= today) balance = balance.plus(movement(e, a.id));
    const allocated = allocations.filter(x => x.account === a.id).reduce((t, x) => t.plus(x.amount), D(0));
    return [a.id, toBig(balance.minus(allocated).toFixed(0))] as const;
  }));
}

export function spendableBalances(store: Store, today: string): bigint[] {
  return [...accountAvailableBalances(store, today).values()];
}

/** O: phần còn phải trả của từng lần chi trong Kế hoạch (đã trừ chi thực đã khớp); hàm thuần lọc theo kỳ H. */
export function plannedObligations(store: Store): Obligation[] {
  return store.plans.filter(p => p.kind === 'expense' && !p.archived)
    .flatMap(p => plannedRows(store, p))
    .filter(row => D(row.remaining).gt(0))
    .map(row => ({ amount: toBig(row.remaining), due: row.date }));
}

/** Các ngày góp theo lịch hằng tháng, từ tháng trước tới 2 tháng sau tháng của hôm nay (đủ cho kỳ H tối đa ~31 ngày). */
function scheduleDues(schedule: NonNullable<Store['goals'][number]['contributionSchedule']>, today: string): string[] {
  let [y, m] = today.split('-').map(Number);
  m--; if (m === 0) { m = 12; y--; }
  const dues: string[] = [];
  for (let i = 0; i < 4; i++) {
    const month = `${y}-${String(m).padStart(2, '0')}`;
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const due = `${month}-${String(Math.min(schedule.day, last)).padStart(2, '0')}`;
    if (due >= schedule.start && !schedule.skipMonths?.includes(month)) dues.push(due);
    m++; if (m === 13) { m = 1; y++; }
  }
  return dues;
}

/**
 * G: phần chưa góp của các lần góp theo lịch rơi vào kỳ H [today, periodEnd).
 * Khoản đã góp (allocation có ngày) từ sau lần đến hạn trước tới hết hôm nay được tính cho các lần này,
 * nên góp trước hạn vẫn làm G giảm đúng bằng số đã góp (tính chất ở behavior.md §5.1).
 */
export function goalUnfunded(store: Store, today: string, periodEnd: string): bigint {
  let total = 0n;
  for (const goal of store.goals.filter(g => g.status === 'active' && g.contributionSchedule)) {
    const schedule = goal.contributionSchedule!;
    const dues = scheduleDues(schedule, today);
    const inPeriod = dues.filter(d => d >= today && d < periodEnd);
    if (!inPeriod.length) continue;
    const previous = dues.filter(d => d < inPeriod[0]).at(-1);
    const funded = goal.allocations
      .filter(a => a.date && a.date <= today && (previous ? a.date > previous : a.date >= schedule.start))
      .reduce((t, a) => t + toBig(a.amount), 0n);
    const planned = toBig(schedule.amount) * BigInt(inPeriod.length);
    if (planned > funded) total += planned - funded;
  }
  return total;
}

/**
 * E mỗi ngày: trung bình chi thiết yếu mỗi ngày (tổng ÷ số ngày, làm tròn xuống) trong tối đa 8 tuần trước hôm nay,
 * không gồm hôm nay. Chủ repo chọn trung bình thay cho trung vị (Q5, 30/11/2026): người không ghi chép hằng ngày
 * có trung vị theo ngày bằng 0, làm Tiền rảnh bị nói quá.
 */
export function essentialPerDay(store: Store, today: string): { perDay: bigint; days: number } {
  const tracking = day(store.tracking) || today;
  const start = [addDays(today, -ESSENTIAL_WINDOW_DAYS), tracking].sort().at(-1)!;
  const totals = new Map<string, bigint>();
  for (let d = start; d < today; d = addDays(d, 1)) totals.set(d, 0n);
  for (const e of store.events) {
    if (!totals.has(e.date) || e.kind !== 'expense' || !eligible(e)) continue;
    if (!ESSENTIAL_CATEGORIES.includes(e.category.trim().toLocaleLowerCase('vi'))) continue;
    totals.set(e.date, totals.get(e.date)! + toBig(e.amount) * (e.reversal ? -1n : 1n));
  }
  if (!totals.size) return { perDay: 0n, days: 0 };
  const total = [...totals.values()].reduce((t, v) => t + v, 0n);
  return { perDay: total > 0n ? total / BigInt(totals.size) : 0n, days: totals.size };
}

/** Đã chi hôm nay: chi tiêu trừ hoàn tiền ghi ngày hôm nay, trên tài khoản chưa lưu trữ (đã nằm trong số dư B). */
export function spentToday(store: Store, today: string): bigint {
  const active = new Set(store.accounts.filter(a => !a.archived).map(a => a.id));
  let total = 0n;
  for (const e of store.events) {
    if (e.date !== today || !eligible(e) || !active.has(e.account)) continue;
    const sign = e.reversal ? -1n : 1n;
    if (e.kind === 'expense') total += toBig(e.amount) * sign;
    else if (e.kind === 'refund') total -= toBig(e.amount) * sign;
  }
  return total;
}

/** Ba con số chính cho Tổng quan. `payday`: ngày lương người dùng trả lời (1–31) hoặc null. */
export function safeToSpendFor(store: Store, payday: number | null = null): SafeToSpendView {
  const today = day(store.clock);
  const income = nextIncome(store, today, payday);
  const { periodEnd } = resolvePeriod(today, income.date);
  const essential = essentialPerDay(store, today);
  const result = computeSafeToSpend({
    today,
    nextIncomeDate: income.date,
    spendableBalances: spendableBalances(store, today),
    creditCardDebt: 0n, // Sổ chưa có loại tài khoản thẻ tín dụng.
    obligations: plannedObligations(store),
    sinkingUnfunded: 0n, // Sổ chưa có khoản chi không theo tháng (sinking fund).
    goalUnfunded: goalUnfunded(store, today, periodEnd),
    essentialPerDay: essential.perDay,
    spentToday: spentToday(store, today),
  });
  return { ...result, incomeSource: income.source, essentialLowConfidence: essential.days < ESSENTIAL_MIN_DAYS };
}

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
