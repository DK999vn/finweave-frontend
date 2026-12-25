// Câu hỏi trải nhiều tháng ("ba tháng gần đây", "quý này", "từ 01/10 đến 25/12") và danh sách giao dịch.
// Tổng luôn tính trên toàn bộ giao dịch khớp, tách chi / thu / chuyển, không cộng từ trang đã cắt (lỗi B32, UAT 25/12).
import type { StructuredQueryResult } from './ai-text-to-sql.ts';

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const fmtVnd = (n: number) => `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;
const vnDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const vnMonth = (month: string) => `${month.slice(5, 7)}/${month.slice(0, 4)}`;
const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const addMonths = (month: string, n: number) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);
const today = (clockIso: string) => new Date((Date.parse(clockIso || '') || Date.now()) + 7 * 3600_000).toISOString().slice(0, 10);

export interface LedgerRange {
  start: string;
  /** Không gồm ngày này. */
  end: string;
  /** Các tháng YYYY-MM nằm trong khoảng, cũ trước. */
  months: string[];
  label: string;
}

const NUMBER_WORDS: Record<string, number> = { hai: 2, ba: 3, bon: 4, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10, may: 3, vai: 3 };

function rangeOf(start: string, endInclusive: string, clockIso: string, label?: string): LedgerRange | null {
  const now = today(clockIso);
  const last = endInclusive > now && start <= now ? now : endInclusive;
  if (start > last) return null;
  const months: string[] = [];
  for (let m = start.slice(0, 7); m <= last.slice(0, 7) && months.length < 24; m = addMonths(m, 1)) months.push(m);
  return { start, end: addDays(last, 1), months, label: label ?? `từ ${vnDate(start)} đến ${vnDate(last)}` };
}

const wholeMonths = (first: string, last: string, clockIso: string) => rangeOf(`${first}-01`, addDays(`${addMonths(last, 1)}-01`, -1), clockIso);

/** Khoảng thời gian dài hơn một tháng mà câu hỏi nêu ra; null nếu câu hỏi không nêu. */
export function resolveLedgerRange(question: string, clockIso: string): LedgerRange | null {
  const q = fold(question).replace(/\bmuc tieu\b/g, ' ');
  if (/\b(?:du phong|tra gop|dinh ky)\b/.test(q) || !/\b(?:chi|tieu|thu|dong tien|giao dich|spend|spending|spent|income|expenses?|transactions?)\b/.test(q)) return null;
  const now = today(clockIso), month = now.slice(0, 7), year = now.slice(0, 4);

  const dates = [...q.matchAll(/\b(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?)\b/g)].map((m) => {
    const iso = m[1] ? `${m[1]}-${m[2]}-${m[3]}` : `${m[6] ?? year}-${m[5]!.padStart(2, '0')}-${m[4]!.padStart(2, '0')}`;
    return Number.isFinite(Date.parse(`${iso}T00:00:00Z`)) ? iso : null;
  }).filter((d): d is string => d !== null);
  if (dates.length === 2 && dates[0]! < dates[1]!) return rangeOf(dates[0]!, dates[1]!, clockIso);

  const listed = q.match(/\bthang\s+(1[0-2]|0?[1-9])(?:\s*\/\s*(\d{4}))?(?:\s*(?:,|-|va|den|toi)\s*(?:thang\s+)?(1[0-2]|0?[1-9])(?!\d)(?:\s*\/\s*(\d{4}))?)+(?:\s*(?:nam|\/)\s*(\d{4}))?/);
  if (listed) {
    const lastYear = listed[5] ?? listed[4] ?? year;
    const from = Number(listed[1]), to = Number(listed[3]);
    const last = `${lastYear}-${String(to).padStart(2, '0')}`;
    const first = `${listed[2] ?? (from > to ? Number(lastYear) - 1 : lastYear)}-${String(from).padStart(2, '0')}`;
    if (first < last) return wholeMonths(first, last, clockIso);
  }

  const counted = q.match(/\b(\d{1,2}|hai|ba|bon|sau|bay|tam|chin|muoi|may|vai|last|past)\s+(?:(\d{1,2})\s+)?(?:thang|months?)\b(?!\s*(?:\d|toi|sap|nua|sau|ke tiep|next))/);
  if (counted) {
    const n = Number(counted[2] ?? NUMBER_WORDS[counted[1]!] ?? counted[1]);
    if (n >= 2 && n <= 24) return wholeMonths(addMonths(month, 1 - n), month, clockIso);
  }

  const quarterStart = `${year}-${String(Math.floor((Number(month.slice(5)) - 1) / 3) * 3 + 1).padStart(2, '0')}`;
  if (/\bquy nay\b|\bthis quarter\b/.test(q)) return wholeMonths(quarterStart, month, clockIso);
  if (/\bquy truoc\b|\blast quarter\b/.test(q)) return wholeMonths(addMonths(quarterStart, -3), addMonths(quarterStart, -1), clockIso);
  if (/\bnam nay\b|\btu dau nam\b|\bthis year\b/.test(q)) return wholeMonths(`${year}-01`, month, clockIso);
  if (/\b(?:tung thang|theo thang|cac thang|moi thang|by month|monthly)\b/.test(q)) return wholeMonths(addMonths(month, -2), month, clockIso);
  return null;
}

export const MONTHLY_SPENDING_SQL = `SELECT to_char(date, 'YYYY-MM') AS month, kind, category, COUNT(*)::int AS tx_count, SUM(amount_vnd)::text AS total_vnd FROM ledger_transactions WHERE kind IN ('income', 'expense', 'refund') AND date >= $2::date AND date < $3::date GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`;

interface LedgerRecord { id: string; date: string; kind: string; amount: string; category: string; description: string; accountName: string }
type Formatted = Omit<StructuredQueryResult, 'intent' | 'sql' | 'params' | 'executionMs' | 'verifiedZeroHallucination'>;

const inRange = (r: LedgerRecord, range: { start: string; end: string }) => r.date >= range.start && r.date < range.end;

/** Dòng tổng hợp giống MONTHLY_SPENDING_SQL, dùng khi không có CSDL hoặc khi câu hỏi lọc theo một món ("cà phê"). */
export function monthlyRowsFromRecords(records: LedgerRecord[], range: LedgerRange, matches: (r: any) => boolean): Record<string, unknown>[] {
  const groups = new Map<string, { month: string; kind: string; category: string; tx_count: number; total_vnd: number }>();
  for (const r of records) {
    if (!inRange(r, range) || !['income', 'expense', 'refund'].includes(r.kind) || !matches(r)) continue;
    const key = [r.date.slice(0, 7), r.kind, r.category].join('|');
    const g = groups.get(key) ?? { month: r.date.slice(0, 7), kind: r.kind, category: r.category, tx_count: 0, total_vnd: 0 };
    g.tx_count += 1;
    g.total_vnd += Number(r.amount);
    groups.set(key, g);
  }
  return [...groups.values()];
}

export function formatMonthlySpending(rows: Record<string, unknown>[], records: LedgerRecord[], range: LedgerRange, topic: { label: string; isAllExpense: boolean }, matches: (r: any) => boolean, clockIso: string): Formatted {
  const sum = (kind: string, where: (r: Record<string, unknown>) => boolean = () => true) =>
    rows.filter((r) => r.kind === kind && where(r)).reduce((s, r) => s + Number(r.total_vnd ?? 0), 0);
  const spentIn = (where?: (r: Record<string, unknown>) => boolean) => Math.max(0, sum('expense', where) - sum('refund', where));
  const now = today(clockIso);
  const perMonth = range.months.map((month) => ({
    month,
    label: month === now.slice(0, 7) && range.end <= addDays(now, 1) ? `${vnMonth(month)} (đến ${vnDate(now).slice(0, 5)})` : vnMonth(month),
    income: sum('income', (r) => r.month === month),
    spent: spentIn((r) => r.month === month),
    count: rows.filter((r) => r.month === month && r.kind === 'expense').reduce((s, r) => s + Number(r.tx_count ?? 0), 0),
  }));
  const categories = [...new Set(rows.filter((r) => r.kind === 'expense').map((r) => String(r.category)))]
    .map((category) => ({ category, spent: spentIn((r) => String(r.category) === category) }))
    .sort((a, b) => b.spent - a.spent || a.category.localeCompare(b.category));
  const total = spentIn(), income = sum('income'), count = perMonth.reduce((s, m) => s + m.count, 0);
  const what = topic.isAllExpense ? 'Tổng chi' : `Tổng chi cho ${topic.label}`;
  const summary = count === 0
    ? `Khoảng ${range.label} chưa có khoản chi nào${topic.isAllExpense ? '' : ` cho ${topic.label}`} trong sổ.`
    : `${what} ${range.label} là ${fmtVnd(total)} (${count} khoản chi, không tính chuyển tiền giữa các tài khoản). ` +
      `Theo tháng: ${perMonth.map((m) => `${m.label}: ${fmtVnd(m.spent)}`).join('; ')}.` +
      (topic.isAllExpense ? ` Nhóm chi nhiều nhất: ${categories.slice(0, 3).map((c) => `${c.category} ${fmtVnd(c.spent)}`).join(', ')}. Tổng thu: ${fmtVnd(income)}.` : '');
  return {
    summary,
    columns: topic.isAllExpense ? ['Tháng', 'Chi', 'Số khoản chi', 'Thu'] : ['Tháng', 'Chi', 'Số khoản chi'],
    rows: perMonth.map((m) => ({ 'Tháng': m.label, 'Chi': fmtVnd(m.spent), 'Số khoản chi': m.count, ...(topic.isAllExpense ? { 'Thu': fmtVnd(m.income) } : {}) })),
    metrics: [
      { label: what, value: fmtVnd(total), tone: 'info' },
      ...perMonth.slice(-3).map((m) => ({ label: `Chi ${m.label}`, value: fmtVnd(m.spent), tone: 'info' as const })),
    ],
    matchedTransactions: records.filter((r) => r.kind === 'expense' && inRange(r, range) && matches(r))
      .sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, 12),
  };
}

const KIND_LABEL: Record<string, string> = { expense: 'Chi', income: 'Thu', refund: 'Hoàn tiền', transfer: 'Chuyển', investment: 'Đầu tư', adjustment: 'Điều chỉnh' };

/** Danh sách giao dịch: hiện 15 dòng mới nhất nhưng tổng lấy trên mọi giao dịch khớp. */
export function formatTransactionList(records: LedgerRecord[], range: { start: string; end: string }, matches: (r: any) => boolean): Formatted {
  const matched = records.filter((r) => inRange(r, range) && matches(r)).sort((a, b) => b.date.localeCompare(a.date));
  const shown = matched.slice(0, 15);
  const of = (kind: string) => matched.filter((r) => r.kind === kind).reduce((s, r) => s + Number(r.amount), 0);
  const spent = Math.max(0, of('expense') - of('refund')), income = of('income'), moved = of('transfer');
  const parts = [`chi ${fmtVnd(spent)}`, ...(income ? [`thu ${fmtVnd(income)}`] : []), ...(moved ? [`chuyển giữa các tài khoản ${fmtVnd(moved)}`] : [])];
  return {
    summary: matched.length
      ? `Có ${matched.length} giao dịch từ ${vnDate(range.start)} đến ${vnDate(addDays(range.end, -1))}: ${parts.join(', ')}.${matched.length > shown.length ? ` Đang liệt kê ${shown.length} giao dịch mới nhất.` : ''}`
      : `Chưa có giao dịch nào khớp từ ${vnDate(range.start)} đến ${vnDate(addDays(range.end, -1))}.`,
    columns: ['Ngày', 'Loại', 'Danh mục', 'Số tiền', 'Mô tả'],
    rows: shown.map((r) => ({ 'Ngày': r.date, 'Loại': KIND_LABEL[r.kind] ?? r.kind, 'Danh mục': r.category, 'Số tiền': fmtVnd(Number(r.amount)), 'Mô tả': r.description })),
    metrics: [
      { label: 'Số giao dịch', value: `${matched.length} GD`, tone: 'info' },
      { label: 'Tổng chi', value: fmtVnd(spent), tone: 'info' },
    ],
    matchedTransactions: shown,
  };
}
