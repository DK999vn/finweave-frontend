// FR-DASH-01: ba con số chính (Còn sau hóa đơn, Tiêu được, Tiền rảnh).
// Công thức F4 "thác tiền 3 tầng": docs/domain/behavior.md §5.1, docs/domain/glossary.md §3.
// Hàm thuần, không phụ thuộc gói nào (code-structure.md D-CODE-01): chạy được ở Node, trình duyệt và Workers.
// Tiền là số nguyên VND kiểu bigint (AGENTS.md luật 7); không chặn ở 0.

/** Ngày dạng YYYY-MM-DD theo giờ Việt Nam. */
export type IsoDate = string;

export interface Obligation {
  /** Số tiền còn phải trả (VND). */
  amount: bigint;
  /** Ngày đến hạn. Chỉ khoản đến hạn trong kỳ H (từ hôm nay tới trước ngày nhận tiền) bị trừ. */
  due: IsoDate;
}

export interface SafeToSpendInput {
  today: IsoDate;
  /** Ngày nhận thu nhập kế tiếp, phải sau hôm nay. `null`: chưa biết, dùng 30 ngày cuốn chiếu. */
  nextIncomeDate: IsoDate | null;
  /** Số dư từng tài khoản chi tiêu được (tiền mặt, ngân hàng thanh toán, ví), đã trừ phần để dành cho mục tiêu. */
  spendableBalances: readonly bigint[];
  /** Dư nợ thẻ tín dụng hiện có, số không âm (đã quẹt tức là đã tiêu). */
  creditCardDebt: bigint;
  /** O: các khoản phải trả (tiền nhà, điện thoại, gói định kỳ, trả góp…). */
  obligations: readonly Obligation[];
  /** S: phần chưa để dành của kỳ này cho khoản chi không theo tháng. */
  sinkingUnfunded: bigint;
  /** G: phần chưa góp của kỳ này cho mục tiêu, gồm quỹ dự phòng. */
  goalUnfunded: bigint;
  /** Tiền thiết yếu dự kiến mỗi ngày (ăn uống, đi lại); E = số này × số ngày còn lại của H. */
  essentialPerDay: bigint;
  /**
   * Đã chi hôm nay (chi tiêu trừ hoàn tiền, ghi ngày hôm nay), đã nằm trong số dư ở trên.
   * "Tiêu được hôm nay" trừ thẳng khoản này thay vì chia cho số ngày (glossary §3: "tự giảm theo những gì đã chi hôm nay";
   * FR-REC-03: ghi 45.000 ₫ thì 230.000 → 185.000 ₫). Bỏ trống = 0.
   */
  spentToday?: bigint;
}

/** Đỏ: Tầng 1 < 0 (sẽ thiếu tiền trả hóa đơn). Vàng: Tầng 1 ≥ 0 nhưng Tầng 2 < 0. Xanh: Tầng 2 ≥ 0. */
export type SafeToSpendTone = 'red' | 'yellow' | 'green';

export interface SafeToSpendResult {
  today: IsoDate;
  /** Ngày nhận tiền (ngày đầu tiên không thuộc kỳ H). */
  periodEnd: IsoDate;
  /** Số ngày còn lại của H, tính cả hôm nay; luôn ≥ 1. */
  daysLeft: number;
  /** true khi chưa biết ngày nhận tiền và đang dùng 30 ngày cuốn chiếu. */
  rolling: boolean;
  /** B = Σ số dư chi tiêu được − dư nợ thẻ tín dụng. */
  spendable: bigint;
  /** O: tổng khoản phải trả đến hạn trong H. */
  obligationsDue: bigint;
  sinkingUnfunded: bigint;
  goalUnfunded: bigint;
  /** E cho số ngày còn lại. */
  essentialRemaining: bigint;
  /** Tầng 1, "Còn sau hóa đơn" = B − O. */
  tier1AfterBills: bigint;
  /** Tầng 2, "Tiêu được" = B − O − S − G. */
  safeToSpend: bigint;
  /** Đã chi hôm nay (xem `SafeToSpendInput.spentToday`). */
  spentToday: bigint;
  /**
   * "Tiêu được hôm nay" = (Tiêu được tính từ đầu ngày) ÷ số ngày còn lại − đã chi hôm nay,
   * với Tiêu được đầu ngày = Tiêu được + đã chi hôm nay. Chia làm tròn xuống (không bao giờ nói quá).
   */
  safeToSpendToday: bigint;
  /** Tầng 3, "Tiền rảnh" = Tiêu được − E. */
  tier3Free: bigint;
  tone: SafeToSpendTone;
  /** Số tiền thiếu tới ngày nhận tiền (đỏ: thiếu trả hóa đơn; vàng: thiếu góp mục tiêu); 0 khi xanh. */
  shortfall: bigint;
}

export const ROLLING_PERIOD_DAYS = 30;

const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function dateMs(date: IsoDate): number {
  if (!ISO_DATE.test(date)) throw Error('SAFE_TO_SPEND_DATE_INVALID');
  const ms = Date.parse(date + 'T00:00:00Z');
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== date) throw Error('SAFE_TO_SPEND_DATE_INVALID');
  return ms;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(dateMs(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((dateMs(to) - dateMs(from)) / DAY_MS);
}

/** Chia làm tròn xuống (về phía âm vô cùng) để số âm cũng không bị nói nhẹ đi. */
export function floorDiv(a: bigint, b: bigint): bigint {
  if (b <= 0n) throw Error('SAFE_TO_SPEND_DIVISOR_INVALID');
  const q = a / b;
  return a % b !== 0n && a < 0n ? q - 1n : q;
}

/** Kỳ H: từ hôm nay tới trước ngày nhận tiền; chưa biết ngày thì 30 ngày cuốn chiếu. */
export function resolvePeriod(today: IsoDate, nextIncomeDate: IsoDate | null): { periodEnd: IsoDate; daysLeft: number; rolling: boolean } {
  dateMs(today);
  if (nextIncomeDate === null) return { periodEnd: addDays(today, ROLLING_PERIOD_DAYS), daysLeft: ROLLING_PERIOD_DAYS, rolling: true };
  const daysLeft = daysBetween(today, nextIncomeDate);
  if (daysLeft < 1) throw Error('SAFE_TO_SPEND_NEXT_INCOME_NOT_AFTER_TODAY');
  return { periodEnd: nextIncomeDate, daysLeft, rolling: false };
}

const sum = (values: readonly bigint[]) => values.reduce((total, value) => total + value, 0n);

export function computeSafeToSpend(input: SafeToSpendInput): SafeToSpendResult {
  const { today } = input;
  const { periodEnd, daysLeft, rolling } = resolvePeriod(today, input.nextIncomeDate);
  if (input.creditCardDebt < 0n || input.sinkingUnfunded < 0n || input.goalUnfunded < 0n || input.essentialPerDay < 0n) {
    throw Error('SAFE_TO_SPEND_NEGATIVE_COMPONENT');
  }
  const spendable = sum(input.spendableBalances) - input.creditCardDebt;
  const obligationsDue = sum(input.obligations.filter(o => o.due >= today && o.due < periodEnd).map(o => o.amount));
  const essentialRemaining = input.essentialPerDay * BigInt(daysLeft);
  const tier1AfterBills = spendable - obligationsDue;
  const safeToSpend = tier1AfterBills - input.sinkingUnfunded - input.goalUnfunded;
  const tone: SafeToSpendTone = tier1AfterBills < 0n ? 'red' : safeToSpend < 0n ? 'yellow' : 'green';
  const spentToday = input.spentToday ?? 0n;
  return {
    today,
    periodEnd,
    daysLeft,
    rolling,
    spendable,
    obligationsDue,
    sinkingUnfunded: input.sinkingUnfunded,
    goalUnfunded: input.goalUnfunded,
    essentialRemaining,
    tier1AfterBills,
    safeToSpend,
    spentToday,
    safeToSpendToday: floorDiv(safeToSpend + spentToday, BigInt(daysLeft)) - spentToday,
    tier3Free: safeToSpend - essentialRemaining,
    tone,
    shortfall: tone === 'red' ? -tier1AfterBills : tone === 'yellow' ? -safeToSpend : 0n,
  };
}
