// Agent v2: truy vấn sổ cái tất định trên dữ liệu đã nạp của workspace (luật 7, 9: tiền là bigint, số do code tính).
// Model chỉ chọn tham số (kỳ, danh mục, tài khoản, nhóm theo); mọi phép cộng trừ nằm ở đây.
import { fmtVnd, fmtVnDate, foldViText, vnTodayIso } from '../ai-routing-helpers.ts';

export interface LedgerRow {
  id: string;
  date: string;
  kind: string;
  amount: bigint;
  category: string;
  description: string;
  accountId: string;
  accountName: string;
  toAccountId: string;
  toAccountName: string;
  /** Lúc ghi vào sổ (bản lịch sử sớm nhất của giao dịch); rỗng nếu không có. */
  recordedAt: string;
}

export interface Money {
  vnd: number;
  text: string;
}

export const money = (v: bigint | number): Money => ({ vnd: Number(v), text: fmtVnd(v) });

const toBig = (v: unknown): bigint => {
  const raw = (v as any)?.value ?? v;
  const s = String(raw ?? '0').trim();
  return /^-?\d+$/.test(s) ? BigInt(s) : BigInt(Math.round(Number(s) || 0));
};

export function accountsOf(facts: any): Array<{ id: string; name: string; kind: string }> {
  return (facts?.accounts ?? [])
    .filter((a: any) => !(a?.payload?.archived ?? a?.archived))
    .map((a: any) => ({ id: String(a.id), name: String(a?.payload?.name ?? a?.name ?? a.id), kind: String(a?.payload?.kind ?? a?.kind ?? 'bank') }));
}

/** Giao dịch đã ghi sổ, bỏ bút toán đảo, giao dịch đã bị đảo, số dư đầu kỳ và giao dịch đã xóa. */
export function ledgerRows(facts: any): LedgerRow[] {
  const names = new Map(accountsOf(facts).map((a) => [a.id, a.name]));
  for (const a of facts?.accounts ?? []) if (!names.has(String(a.id))) names.set(String(a.id), String(a?.payload?.name ?? a.id));
  const events: any[] = Array.isArray(facts?.events) ? facts.events : [];
  const reversed = new Set(events.map((e) => (e?.payload ?? e)?.reversalOf).filter(Boolean).map(String));
  const recorded = new Map<string, string>();
  for (const h of Array.isArray(facts?.history) ? facts.history : []) {
    const id = String(h?.object_id ?? ''), at = String(h?.payload?.at ?? '');
    if (id && at && (!recorded.has(id) || at < recorded.get(id)!)) recorded.set(id, at);
  }
  const rows: LedgerRow[] = [];
  for (const raw of events) {
    const p = raw?.payload ?? raw;
    const description = String(p?.description ?? '');
    if ((p?.posting ?? 'posted') !== 'posted' || p?.reversalOf || raw?.reversal || reversed.has(String(raw.id))) continue;
    if (p?.kind === 'opening' || /^\[ĐÃ (?:XÓA|HỦY)\]/i.test(description)) continue;
    const accountId = String(p?.accountId ?? p?.account ?? '');
    const toAccountId = String(p?.toAccountId ?? p?.to ?? '');
    rows.push({
      id: String(raw.id),
      date: String(p?.date ?? '').slice(0, 10),
      kind: String(p?.kind ?? ''),
      amount: toBig(p?.amount),
      category: String(p?.category || 'Chưa phân loại'),
      description,
      accountId,
      accountName: names.get(accountId) ?? accountId,
      toAccountId,
      toAccountName: toAccountId ? names.get(toAccountId) ?? toAccountId : '',
      recordedAt: recorded.get(String(raw.id)) ?? '',
    });
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

// ---------- Kỳ thời gian (giờ Việt Nam, tuần bắt đầu thứ Hai) ----------

export const PERIOD_PRESETS = [
  'today', 'yesterday', 'this_week', 'last_week', 'this_month', 'last_month',
  'last_7_days', 'last_30_days', 'last_3_months', 'this_year', 'all_time',
] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

export interface Period {
  from: string;
  to: string;
  label: string;
}

const addDays = (d: string, k: number) => new Date(Date.parse(d + 'T00:00:00Z') + k * 86_400_000).toISOString().slice(0, 10);
const monthStartOf = (d: string) => d.slice(0, 8) + '01';
const monthEndOf = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y!, m!, 0)).toISOString().slice(0, 10);
};
const shiftMonth = (d: string, k: number) => {
  const [y, m] = d.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1 + k, 1)).toISOString().slice(0, 7);
};
const monday = (d: string) => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function rangeLabel(from: string, to: string): string {
  return from === to ? `ngày ${fmtVnDate(from)}` : `${fmtVnDate(from)} – ${fmtVnDate(to)}`;
}

/** `period` có thể là mốc định sẵn, "YYYY-MM" (một tháng) hoặc {from, to}. Kỳ hiện tại chỉ tính tới hôm nay. */
export function resolvePeriod(input: unknown, clockIso: string): Period | { error: string } {
  const today = vnTodayIso(clockIso);
  const p = input ?? 'this_month';
  if (typeof p === 'object' && p) {
    const from = String((p as any).from ?? '');
    const to = String((p as any).to ?? today);
    if (!ISO_DAY.test(from) || !ISO_DAY.test(to) || from > to) return { error: 'period.from/period.to phải là YYYY-MM-DD và from <= to' };
    return { from, to, label: rangeLabel(from, to) };
  }
  const s = String(p).trim();
  const range = s.match(/^(\d{4}-\d{2}-\d{2})\s*(?:\/|\.\.|đến|to)\s*(\d{4}-\d{2}-\d{2})$/);
  if (range || ISO_DAY.test(s)) {
    const from = range ? range[1]! : s;
    const to = range ? range[2]! : s;
    if (from > to) return { error: 'Kỳ "từ/đến" phải có ngày bắt đầu <= ngày kết thúc' };
    return { from, to: to > today ? today : to, label: rangeLabel(from, to > today ? today : to) };
  }
  if (/^\d{4}-\d{2}$/.test(s)) {
    const end = monthEndOf(s);
    const to = end > today && s === today.slice(0, 7) ? today : end;
    return { from: `${s}-01`, to, label: `tháng ${Number(s.slice(5))}/${s.slice(0, 4)}${to !== end ? ` (tính đến ${fmtVnDate(today)})` : ''}` };
  }
  switch (s as PeriodPreset) {
    case 'today':
      return { from: today, to: today, label: `hôm nay (${fmtVnDate(today)})` };
    case 'yesterday': {
      const y = addDays(today, -1);
      return { from: y, to: y, label: `hôm qua (${fmtVnDate(y)})` };
    }
    case 'this_week':
      return { from: monday(today), to: today, label: `tuần này (${rangeLabel(monday(today), today)})` };
    case 'last_week': {
      const from = addDays(monday(today), -7);
      return { from, to: addDays(from, 6), label: `tuần trước (${rangeLabel(from, addDays(from, 6))})` };
    }
    case 'this_month':
      return { from: monthStartOf(today), to: today, label: `tháng ${Number(today.slice(5, 7))}/${today.slice(0, 4)} (tính đến ${fmtVnDate(today)})` };
    case 'last_month': {
      const ym = shiftMonth(today, -1);
      return { from: `${ym}-01`, to: monthEndOf(ym), label: `tháng ${Number(ym.slice(5))}/${ym.slice(0, 4)}` };
    }
    case 'last_7_days':
      return { from: addDays(today, -6), to: today, label: `7 ngày qua (${rangeLabel(addDays(today, -6), today)})` };
    case 'last_30_days':
      return { from: addDays(today, -29), to: today, label: `30 ngày qua (${rangeLabel(addDays(today, -29), today)})` };
    case 'last_3_months': {
      const from = `${shiftMonth(today, -2)}-01`;
      return { from, to: today, label: `3 tháng gần đây (${rangeLabel(from, today)})` };
    }
    case 'this_year':
      return { from: `${today.slice(0, 4)}-01-01`, to: today, label: `năm ${today.slice(0, 4)} (tính đến ${fmtVnDate(today)})` };
    case 'all_time':
      return { from: '1970-01-01', to: today, label: 'toàn bộ thời gian' };
    default:
      return { error: `period không hợp lệ: ${s}. Dùng một trong ${PERIOD_PRESETS.join(', ')}, "YYYY-MM" hoặc {from, to}` };
  }
}

/** Kỳ liền trước, cùng độ dài (tháng thì lấy cả tháng trước). */
export function previousPeriod(p: Period): Period {
  const isMonthStart = p.from.endsWith('-01');
  if (isMonthStart && p.from.slice(0, 7) === p.to.slice(0, 7)) {
    const ym = shiftMonth(p.from, -1);
    return { from: `${ym}-01`, to: monthEndOf(ym), label: `tháng ${Number(ym.slice(5))}/${ym.slice(0, 4)}` };
  }
  const days = Math.round((Date.parse(p.to) - Date.parse(p.from)) / 86_400_000) + 1;
  const to = addDays(p.from, -1);
  const from = addDays(to, -(days - 1));
  return { from, to, label: rangeLabel(from, to) };
}

// ---------- Bộ lọc ----------

export interface LedgerFilter {
  kinds?: string[];
  categories?: string[];
  accounts?: string[];
  keyword?: string;
  minAmountVnd?: number;
}

export type FilterResult = { ok: true; rows: LedgerRow[]; note?: string } | { ok: false; error: string };

const KEYWORD_SYNONYMS: Array<[RegExp, string]> = [
  [/\b(?:ca phe|cafe|caphe|cf|coffee)\b/g, 'caphe'],
  [/\b(?:tra sua|trasua|milk tea)\b/g, 'trasua'],
];
const keywordFold = (s: string): string => KEYWORD_SYNONYMS.reduce((f, [re, to]) => f.replace(re, to), foldViText(s));

/** Lọc theo kỳ và bộ lọc. Tên danh mục/tài khoản không khớp thì trả lỗi kèm danh sách đúng để model tự sửa. */
export function filterRows(all: LedgerRow[], period: Period, f: LedgerFilter): FilterResult {
  let rows = all.filter((r) => r.date >= period.from && r.date <= period.to);
  if (f.kinds?.length) rows = rows.filter((r) => f.kinds!.includes(r.kind));
  if (f.categories?.length) {
    const known = [...new Set(all.map((r) => r.category))];
    const wanted = f.categories.map((c) => foldViText(c));
    const matched = known.filter((k) => wanted.includes(foldViText(k)));
    if (!matched.length) return { ok: false, error: `Không có danh mục ${f.categories.join(', ')}. Danh mục trong sổ: ${known.join(', ')}` };
    rows = rows.filter((r) => matched.includes(r.category));
  }
  if (f.accounts?.length) {
    const wanted = f.accounts.map((a) => foldViText(a));
    rows = rows.filter((r) => wanted.some((w) => foldViText(r.accountName).includes(w) || foldViText(r.toAccountName).includes(w)));
  }
  if (f.keyword?.trim()) {
    const k = keywordFold(f.keyword);
    rows = rows.filter((r) => keywordFold(`${r.description} ${r.category}`).includes(k));
  }
  if (f.minAmountVnd && f.minAmountVnd > 0) rows = rows.filter((r) => r.amount >= BigInt(Math.round(f.minAmountVnd!)));
  if (!rows.length && (f.keyword?.trim() || f.accounts?.length)) {
    // Model hay thêm từ khóa thừa ("cafe" khi danh mục là "Cà phê"): báo bộ lọc nào loại hết để nó gọi lại, không kết luận "không có".
    const loose = filterRows(all, period, { ...f, keyword: undefined, accounts: undefined });
    if (loose.ok && loose.rows.length) {
      const dropped = [f.keyword?.trim() ? `từ khóa "${f.keyword.trim()}"` : '', f.accounts?.length ? `tài khoản ${f.accounts.join(', ')}` : ''].filter(Boolean).join(' và ');
      return { ok: true, rows, note: `0 giao dịch khớp đủ bộ lọc, nhưng bỏ ${dropped} thì có ${loose.rows.length} giao dịch. Nếu người dùng không nhắc tới ${dropped}, gọi lại không kèm bộ lọc đó trước khi trả lời.` };
    }
  }
  return { ok: true, rows };
}

// ---------- Tổng hợp ----------

export const GROUP_BY = ['none', 'category', 'account', 'day', 'week', 'month'] as const;
export type GroupBy = (typeof GROUP_BY)[number];

function groupKey(r: LedgerRow, g: GroupBy): string {
  if (g === 'category') return r.category;
  if (g === 'account') return r.accountName;
  if (g === 'day') return fmtVnDate(r.date);
  if (g === 'week') return `tuần từ ${fmtVnDate(monday(r.date))}`;
  if (g === 'month') return `tháng ${Number(r.date.slice(5, 7))}/${r.date.slice(0, 4)}`;
  return 'tất cả';
}

export interface Totals {
  expense: Money;
  income: Money;
  net: Money;
  count: number;
}

export function totalsOf(rows: LedgerRow[]): Totals {
  let expense = 0n;
  let income = 0n;
  for (const r of rows) {
    if (r.kind === 'expense') expense += r.amount;
    else if (r.kind === 'income' || r.kind === 'refund') income += r.amount;
  }
  return { expense: money(expense), income: money(income), net: money(income - expense), count: rows.length };
}

export function groupTotals(rows: LedgerRow[], g: GroupBy, metric: 'expense' | 'income'): Array<{ group: string; total: Money; count: number; sharePct: number }> {
  const want = metric === 'income' ? ['income', 'refund'] : ['expense'];
  const isTime = g === 'day' || g === 'week' || g === 'month';
  const map = new Map<string, { total: bigint; count: number }>();
  let all = 0n;
  // rows xếp mới nhất trước; nhóm theo thời gian thì duyệt từ cũ tới mới để biểu đồ đi đúng chiều.
  for (const r of (isTime ? [...rows].reverse() : rows).filter((x) => want.includes(x.kind))) {
    const k = groupKey(r, g);
    const cur = map.get(k) ?? { total: 0n, count: 0 };
    cur.total += r.amount;
    cur.count += 1;
    map.set(k, cur);
    all += r.amount;
  }
  return [...map.entries()]
    .map(([group, v]) => ({ group, total: money(v.total), count: v.count, sharePct: all > 0n ? Number((v.total * 1000n) / all) / 10 : 0 }))
    .sort((a, b) => (isTime ? 0 : b.total.vnd - a.total.vnd));
}

export function rowView(r: LedgerRow) {
  return {
    id: r.id,
    date: fmtVnDate(r.date),
    kind: r.kind,
    amount: money(r.amount),
    category: r.category,
    description: r.description,
    account: r.toAccountName ? `${r.accountName} → ${r.toAccountName}` : r.accountName,
  };
}
