// FR-DASH-01: dựng đầu vào của `computeSafeToSpend` từ sổ. Web và backend cùng gọi `safeToSpendFromLedger`,
// để "Tiêu được" ở Tổng quan và trong câu trả lời của Trợ lý luôn là một con số (lỗi B30, UAT 25/12/2026:
// cùng công thức nhưng hai nơi tự dựng đầu vào nên lệch nhau đúng phần đã để dành cho mục tiêu).
// Ánh xạ theo docs/domain/behavior.md §5.1. Hàm thuần, tiền là bigint VND.
import { computeSafeToSpend, resolvePeriod, type IsoDate, type Obligation, type SafeToSpendResult } from './safe-to-spend.ts';

export interface LedgerAccount { id: string; opening: bigint; openingDate: IsoDate; archived: boolean }
export interface LedgerEvent {
  id: string;
  kind: string;
  /** Khoản điều chỉnh giảm mang số âm; các loại khác là số dương. */
  amount: bigint;
  date: IsoDate;
  account: string;
  to?: string;
  /** Chuyển tiền mà nơi nhận chưa nhận được. */
  oneLeg?: boolean;
  category: string;
  /** Đã ghi sổ và đang có hiệu lực (không phải bản nháp, bản đã đảo hay dòng đảo). */
  effective: boolean;
  plan?: string;
  /** Khoản chi gốc của một khoản hoàn tiền. */
  origin?: string;
  holding?: string;
}
export interface LedgerPlan {
  id: string;
  kind: string;
  amount: bigint;
  account: string;
  start: IsoDate;
  end: IsoDate;
  recurrence: string;
  day: number;
  archived: boolean;
  holding?: string;
}
export interface LedgerGoal {
  name?: string;
  target?: bigint;
  due?: IsoDate;
  status: string;
  allocations: { account: string; amount: bigint; date?: IsoDate }[];
  schedule?: { amount: bigint; start: IsoDate; day: number; skipMonths?: readonly string[] };
}
export interface Ledger {
  /** Ngày bắt đầu theo dõi; bỏ trống khi không biết. */
  tracking?: IsoDate;
  accounts: LedgerAccount[];
  events: LedgerEvent[];
  plans: LedgerPlan[];
  goals: LedgerGoal[];
}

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

const addDays = (date: IsoDate, n: number) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const isoDate = (year: number, month: number, day: number) => `${year}-${String(month).padStart(2, '0')}-${String(Math.min(day, lastDay(year, month))).padStart(2, '0')}`;

/** Ngày `payday` (1–31) kế tiếp, sau hôm nay; tháng ngắn thì lấy ngày cuối tháng. */
export function nextPayday(today: IsoDate, payday: number): IsoDate {
  let [y, m] = today.split('-').map(Number) as [number, number];
  for (let i = 0; i < 3; i++) {
    const date = isoDate(y, m, payday);
    if (date > today) return date;
    m++; if (m === 13) { m = 1; y++; }
  }
  throw Error('PAYDAY_INVALID');
}

/** Ảnh hưởng của một giao dịch lên số dư một tài khoản. */
export function movement(event: LedgerEvent, account: string): bigint {
  if (!event.effective) return 0n;
  if (event.kind === 'transfer') return (event.account === account ? -event.amount : 0n) + (event.to === account && !event.oneLeg ? event.amount : 0n);
  if (event.account !== account) return 0n;
  return event.kind === 'expense' || event.kind === 'investment' ? -event.amount : event.amount;
}

/** Các ngày của một khoản trong Kế hoạch. */
export function occurrenceDates(plan: Pick<LedgerPlan, 'archived' | 'recurrence' | 'start' | 'end' | 'day'>): IsoDate[] {
  if (plan.archived) return [];
  if (plan.recurrence === 'once') return [plan.start];
  const dates: IsoDate[] = [];
  let [y, m] = plan.start.split('-').map(Number) as [number, number];
  for (let i = 0; i < 360; i++) {
    const date = isoDate(y, m, plan.day);
    if (date.slice(0, 7) > plan.end.slice(0, 7)) break;
    if (date >= plan.start && date <= plan.end) dates.push(date);
    m++; if (m === 13) { m = 1; y++; }
  }
  return dates;
}

/** Thực tế đã ghi của từng lần trong Kế hoạch: mỗi giao dịch đã khớp chỉ tính cho một lần, nên chi quá tháng này không trả thay tháng sau. */
export function occurrenceActuals(ledger: Pick<Ledger, 'events'>, plan: LedgerPlan, today: IsoDate): { date: IsoDate; actual: bigint }[] {
  const rows = occurrenceDates(plan).map(date => ({ date, actual: 0n }));
  for (const event of ledger.events) {
    if (event.plan !== plan.id || !event.effective || event.date > today || event.account !== plan.account) continue;
    if (plan.kind === 'investment' && event.holding !== plan.holding) continue;
    if (event.kind !== plan.kind && !(plan.kind === 'expense' && event.kind === 'refund')) continue;
    if (event.date < plan.start || event.date > plan.end) continue;
    // Hoàn tiền tính cho đúng lần của khoản chi gốc, kể cả khi nhận về sau.
    const original = event.kind === 'refund' ? ledger.events.find(e => e.id === event.origin) : undefined;
    const row = rows.filter(r => r.date <= (original?.date ?? event.date)).at(-1);
    if (row) row.actual += event.kind === 'refund' ? -event.amount : event.amount;
  }
  return rows;
}

/** Ngày nhận tiền gần nhất sau hôm nay: từ khoản thu trong Kế hoạch, hoặc ngày lương người dùng đã trả lời. */
export function nextIncome(ledger: Pick<Ledger, 'plans'>, today: IsoDate, payday: number | null): { date: IsoDate | null; source: IncomeSource } {
  const fromPlans = ledger.plans.filter(p => p.kind === 'income').flatMap(occurrenceDates).filter(d => d > today).sort()[0];
  const fromPayday = payday && payday >= 1 && payday <= 31 ? nextPayday(today, payday) : undefined;
  if (fromPlans && (!fromPayday || fromPlans <= fromPayday)) return { date: fromPlans, source: 'plan' };
  if (fromPayday) return { date: fromPayday, source: 'payday' };
  return { date: null, source: 'rolling' };
}

/** Số dư dùng được của từng tài khoản chưa lưu trữ tới hết hôm nay, trừ phần đã để dành cho mục tiêu; không chặn ở 0. */
export function accountAvailableBalances(ledger: Pick<Ledger, 'accounts' | 'events' | 'goals'>, today: IsoDate): Map<string, bigint> {
  const allocations = ledger.goals.filter(g => g.status !== 'archived').flatMap(g => g.allocations);
  return new Map(ledger.accounts.filter(a => !a.archived).map(a => {
    let balance = a.openingDate <= today ? a.opening : 0n;
    for (const e of ledger.events) if (e.date >= a.openingDate && e.date <= today) balance += movement(e, a.id);
    for (const x of allocations) if (x.account === a.id) balance -= x.amount;
    return [a.id, balance] as const;
  }));
}

/** O: phần còn phải trả của từng lần chi trong Kế hoạch (đã trừ chi thực đã khớp); hàm thuần lọc theo kỳ H. */
export function plannedObligations(ledger: Pick<Ledger, 'plans' | 'events'>, today: IsoDate): Obligation[] {
  return ledger.plans.filter(p => p.kind === 'expense' && !p.archived)
    .flatMap(p => occurrenceActuals(ledger, p, today).map(row => ({ amount: p.amount - row.actual, due: row.date })))
    .filter(row => row.amount > 0n);
}

/** Các ngày góp theo lịch hằng tháng, từ tháng trước tới 2 tháng sau tháng của hôm nay (đủ cho kỳ H tối đa ~31 ngày). */
function scheduleDues(schedule: NonNullable<LedgerGoal['schedule']>, today: IsoDate): IsoDate[] {
  let [y, m] = today.split('-').map(Number) as [number, number];
  m--; if (m === 0) { m = 12; y--; }
  const dues: IsoDate[] = [];
  for (let i = 0; i < 4; i++) {
    const due = isoDate(y, m, schedule.day);
    if (due >= schedule.start && !schedule.skipMonths?.includes(due.slice(0, 7))) dues.push(due);
    m++; if (m === 13) { m = 1; y++; }
  }
  return dues;
}

/**
 * G: phần chưa góp của các lần góp theo lịch rơi vào kỳ H [today, periodEnd).
 * Khoản đã góp (allocation có ngày) từ sau lần đến hạn trước tới hết hôm nay được tính cho các lần này,
 * nên góp trước hạn vẫn làm G giảm đúng bằng số đã góp (tính chất ở behavior.md §5.1).
 */
export function goalUnfunded(ledger: Pick<Ledger, 'goals'>, today: IsoDate, periodEnd: IsoDate): bigint {
  let total = 0n;
  for (const goal of ledger.goals) {
    const schedule = goal.schedule;
    if (goal.status !== 'active' || !schedule) continue;
    const dues = scheduleDues(schedule, today);
    const inPeriod = dues.filter(d => d >= today && d < periodEnd);
    if (!inPeriod.length) continue;
    const previous = dues.filter(d => d < inPeriod[0]!).at(-1);
    const funded = goal.allocations
      .filter(a => a.date && a.date <= today && (previous ? a.date > previous : a.date >= schedule.start))
      .reduce((t, a) => t + a.amount, 0n);
    const planned = schedule.amount * BigInt(inPeriod.length);
    if (planned > funded) total += planned - funded;
  }
  return total;
}

/**
 * E mỗi ngày: trung bình chi thiết yếu mỗi ngày (tổng ÷ số ngày, làm tròn xuống) trong tối đa 8 tuần trước hôm nay,
 * không gồm hôm nay. Chủ repo chọn trung bình thay cho trung vị (Q5, 30/11/2026): người không ghi chép hằng ngày
 * có trung vị theo ngày bằng 0, làm Tiền rảnh bị nói quá.
 */
export function essentialPerDay(ledger: Pick<Ledger, 'events' | 'tracking'>, today: IsoDate): { perDay: bigint; days: number } {
  const windowStart = addDays(today, -ESSENTIAL_WINDOW_DAYS);
  const start = ledger.tracking && ledger.tracking > windowStart ? ledger.tracking : windowStart;
  const days = Math.max(0, Math.round((Date.parse(today) - Date.parse(start)) / 86_400_000));
  if (!days) return { perDay: 0n, days: 0 };
  let total = 0n;
  for (const e of ledger.events) {
    if (e.effective && e.kind === 'expense' && e.date >= start && e.date < today && ESSENTIAL_CATEGORIES.includes(e.category.trim().toLocaleLowerCase('vi'))) total += e.amount;
  }
  return { perDay: total > 0n ? total / BigInt(days) : 0n, days };
}

/** Đã chi hôm nay: chi tiêu trừ hoàn tiền ghi ngày hôm nay, trên tài khoản chưa lưu trữ (đã nằm trong số dư B). */
export function spentToday(ledger: Pick<Ledger, 'accounts' | 'events'>, today: IsoDate): bigint {
  const active = new Set(ledger.accounts.filter(a => !a.archived).map(a => a.id));
  let total = 0n;
  for (const e of ledger.events) {
    if (e.date !== today || !e.effective || !active.has(e.account)) continue;
    if (e.kind === 'expense') total += e.amount;
    else if (e.kind === 'refund') total -= e.amount;
  }
  return total;
}

/** Ba con số chính. `payday`: ngày lương người dùng trả lời (1–31) hoặc null. */
export function safeToSpendFromLedger(ledger: Ledger, today: IsoDate, payday: number | null = null): SafeToSpendView {
  const income = nextIncome(ledger, today, payday);
  const { periodEnd } = resolvePeriod(today, income.date);
  const essential = essentialPerDay(ledger, today);
  const result = computeSafeToSpend({
    today,
    nextIncomeDate: income.date,
    spendableBalances: [...accountAvailableBalances(ledger, today).values()],
    creditCardDebt: 0n, // Sổ chưa có loại tài khoản thẻ tín dụng.
    obligations: plannedObligations(ledger, today),
    sinkingUnfunded: 0n, // Sổ chưa có khoản chi không theo tháng (sinking fund).
    goalUnfunded: goalUnfunded(ledger, today, periodEnd),
    essentialPerDay: essential.perDay,
    spentToday: spentToday(ledger, today),
  });
  return { ...result, incomeSource: income.source, essentialLowConfidence: essential.days < ESSENTIAL_MIN_DAYS };
}

const vnd = (value: any): bigint => {
  const raw = value && typeof value === 'object' && 'value' in value ? value.value : value;
  if (typeof raw === 'bigint') return raw;
  const n = Number(raw ?? 0);
  return typeof raw === 'string' && /^-?\d+$/.test(raw.trim()) ? BigInt(raw.trim()) : BigInt(Number.isFinite(n) ? Math.round(n) : 0);
};
const text = (value: any): string => (value === null || value === undefined ? '' : String(value));

/**
 * Đổi bản chụp sổ của máy chủ (`fw_business.facts`: mỗi dòng có `payload`) sang `Ledger`.
 * Nhận cả dạng phẳng của web (`Store`) vì hai bản `computeProactiveBriefing` dùng chung đường này.
 */
export function ledgerFromFacts(facts: any): Ledger {
  const links = new Map<string, string>((facts?.links ?? []).filter((l: any) => l.active).map((l: any) => [text(l.event_family), text(l.plan_id)]));
  return {
    tracking: text(facts?.tracking).slice(0, 10) || undefined,
    accounts: (facts?.accounts ?? []).map((a: any) => {
      const p = a.payload ?? a;
      return { id: text(a.id), opening: vnd(p.openingBalance ?? p.opening), openingDate: text(p.openingDate ?? p.date), archived: Boolean(p.archived) };
    }),
    events: (facts?.events ?? []).map((e: any) => {
      const p = e.payload ?? e;
      return {
        id: text(e.id),
        kind: text(p.kind ?? 'expense'),
        amount: vnd(p.kind === 'adjustment' && p.signed !== undefined && p.signed !== null ? p.signed : p.amount),
        date: text(p.date).slice(0, 10),
        account: text(p.accountId ?? p.account),
        to: text(p.toAccountId ?? p.to) || undefined,
        oneLeg: Boolean(p.oneLeg),
        category: text(p.category),
        effective: (p.posting ?? 'posted') === 'posted' && !p.reversalOf && !p.reversal && p.kind !== 'opening',
        plan: p.plan ?? links.get(text(e.family ?? e.id)),
        origin: text(p.originId ?? p.origin) || undefined,
        holding: text(p.holdingId ?? p.holding) || undefined,
      };
    }),
    plans: (facts?.plans ?? []).flatMap((r: any) => {
      const p = r.payload ?? r, start = text(p.start ?? p.date).slice(0, 10);
      if (!start) return [];
      return [{
        id: text(r.id), kind: text(p.kind), amount: vnd(p.amount), account: text(p.accountId ?? p.account), start, end: text(p.end).slice(0, 10) || '9999-12-31',
        recurrence: text(p.recurrence), day: Number(p.dayOfMonth ?? p.day ?? start.slice(8)), archived: Boolean(p.archived), holding: text(p.holdingId ?? p.holding) || undefined,
      }];
    }),
    goals: (facts?.goals ?? []).map((r: any) => {
      const p = r.payload ?? r, schedule = p.contributionSchedule;
      const own = p.allocations ?? (facts?.allocations ?? []).filter((a: any) => a.active && a.goal_id === r.id);
      return {
        name: text(p.name), target: vnd(p.target), due: text(p.due ?? p.dueDate).slice(0, 10) || undefined,
        status: text(p.status),
        allocations: own.map((a: any) => ({ account: text(a.account_id ?? a.account), amount: vnd(a.amount), date: text(a.business_date ?? a.date).slice(0, 10) || undefined })),
        ...(schedule ? { schedule: { amount: vnd(schedule.amount), start: text(schedule.start).slice(0, 10), day: Number(schedule.dayOfMonth ?? schedule.day ?? 1), skipMonths: schedule.skipMonths ?? [] } } : {}),
      };
    }),
  };
}
