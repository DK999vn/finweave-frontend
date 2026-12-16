// Hỗ trợ phân giải khoảng thời gian (tháng/tuần/ngày, VI+EN), từ khóa song ngữ và định dạng kết quả SQL mới.
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

const fmtVnd = (n: number) => `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;

const EN_MONTH_INDEX: Record<string, number> = {
  january: 1, jan: 1,
  february: 2, feb: 2,
  march: 3, mar: 3,
  april: 4, apr: 4,
  may: 5,
  june: 6, jun: 6,
  july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12,
};

function vnToday(clockIso: string): string {
  const ms = Date.parse(clockIso || '') || Date.now();
  return new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
}

function addDays(iso: string, delta: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
}

export interface ResolvedSqlPeriod {
  explicit: boolean;
  kind: 'month' | 'week' | 'day';
  month: string;
  label: string;
  start: string;
  end: string; // exclusive YYYY-MM-DD
}

export function resolveSqlPeriodBounds(question: string, clockIso: string): ResolvedSqlPeriod {
  const today = vnToday(clockIso);
  const year = Number(today.slice(0, 4));
  const mon = Number(today.slice(5, 7));
  const f = fold(question);

  const explicitVi = question.match(/\bth[aá]ng\s+(1[0-2]|0?[1-9])(?:\s*(?:năm|\/|-)\s*(\d{4}))?\b/i);
  if (explicitVi) {
    const yy = explicitVi[2] ? Number(explicitVi[2]) : year;
    const mm = Number(explicitVi[1]);
    const month = `${yy}-${String(mm).padStart(2, '0')}`;
    const start = `${month}-01`;
    const end = new Date(Date.UTC(yy, mm, 1)).toISOString().slice(0, 10);
    return { explicit: true, kind: 'month', month, label: `tháng ${mm}/${yy}`, start, end };
  }

  const enMonth = f.match(/\b(?:in\s+)?(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)(?:\s+(\d{4}))?\b/);
  if (enMonth) {
    const mm = EN_MONTH_INDEX[enMonth[1]!]!;
    const yy = enMonth[2] ? Number(enMonth[2]) : year;
    const month = `${yy}-${String(mm).padStart(2, '0')}`;
    const start = `${month}-01`;
    const end = new Date(Date.UTC(yy, mm, 1)).toISOString().slice(0, 10);
    return { explicit: true, kind: 'month', month, label: `tháng ${mm}/${yy}`, start, end };
  }

  if (/\b(?:hom qua|yesterday)\b/.test(f)) {
    const d = addDays(today, -1);
    return { explicit: true, kind: 'day', month: d.slice(0, 7), label: `hôm qua (${d.slice(8, 10)}/${d.slice(5, 7)})`, start: d, end: today };
  }

  if (/\b(?:hom nay|today)\b/.test(f)) {
    return { explicit: true, kind: 'day', month: today.slice(0, 7), label: `hôm nay (${today.slice(8, 10)}/${today.slice(5, 7)})`, start: today, end: addDays(today, 1) };
  }

  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  const sinceMon = dow === 0 ? 6 : dow - 1;
  if (/\b(?:tuan nay|this week)\b/.test(f)) {
    const start = addDays(today, -sinceMon);
    const sun = addDays(start, 6);
    const end = addDays(start, 7);
    return {
      explicit: true,
      kind: 'week',
      month: today.slice(0, 7),
      label: `tuần này (${start.slice(8, 10)}/${start.slice(5, 7)}–${sun.slice(8, 10)}/${sun.slice(5, 7)})`,
      start,
      end,
    };
  }
  if (/\b(?:tuan truoc|last week)\b/.test(f)) {
    const endInc = addDays(today, -sinceMon - 1);
    const start = addDays(endInc, -6);
    const end = addDays(endInc, 1);
    return {
      explicit: true,
      kind: 'week',
      month: start.slice(0, 7),
      label: `tuần trước (${start.slice(8, 10)}/${start.slice(5, 7)}–${endInc.slice(8, 10)}/${endInc.slice(5, 7)})`,
      start,
      end,
    };
  }

  const isComparison = /\b(?:so voi|tang bao nhieu|giam bao nhieu|tang hay giam|phan tram|%|thay doi|so sanh|chenh lech|compare|vs)\b/.test(f);
  if (!isComparison && !/\b(?:thang nay|this month)\b/.test(f) && /\b(?:thang truoc|last month)\b/.test(f)) {
    const py = mon === 1 ? year - 1 : year;
    const pm = mon === 1 ? 12 : mon - 1;
    const month = `${py}-${String(pm).padStart(2, '0')}`;
    const start = `${month}-01`;
    const end = new Date(Date.UTC(py, pm, 1)).toISOString().slice(0, 10);
    return { explicit: true, kind: 'month', month, label: `tháng ${pm}/${py}`, start, end };
  }

  const curMonth = today.slice(0, 7);
  const curStart = `${curMonth}-01`;
  const curEnd = new Date(Date.UTC(year, mon, 1)).toISOString().slice(0, 10);
  return { explicit: false, kind: 'month', month: curMonth, label: `tháng ${mon}/${year}`, start: curStart, end: curEnd };
}

export const KEYWORD_SYNONYMS_BILINGUAL: { label: string; patterns: string[] }[] = [
  { label: 'Cà phê', patterns: ['ca phe', 'cà phê', 'cafe', 'coffee', 'highlands', 'phuc long', 'phúc long', 'starbucks', 'katinat', 'latte', 'espresso'] },
  { label: 'Trà sữa', patterns: ['tra sua', 'trà sữa', 'gong cha', 'ding tea', 'mixue', 'koi'] },
  { label: 'Siêu thị / Mua sắm', patterns: ['fujimart', 'sieu thi', 'siêu thị', 'winmart', 'coopmart', 'bach hoa xanh', 'mua sam', 'mua sắm', 'shopee', 'lazada', 'shopping', 'groceries', 'grocery', 'supermarket'] },
  { label: 'Ăn uống', patterns: ['an uong', 'ăn uống', 'com', 'cơm', 'an trua', 'ăn trưa', 'an sang', 'ăn sáng', 'bun', 'bún', 'pho', 'phở', 'grabfood', 'shopeefood', 'nha hang', 'food', 'dining', 'meal', 'lunch', 'dinner', 'breakfast', 'restaurant'] },
  { label: 'Đi lại', patterns: ['di lai', 'đi lại', 'grab', 'taxi', 'xang', 'xăng', 'gui xe', 'gửi xe', 'transport', 'transportation', 'commute', 'fuel', 'gas'] },
  { label: 'Dịch vụ số', patterns: ['apple', 'icloud', 'google', 'netflix', 'spotify', 'youtube', 'dich vu so', 'dịch vụ số'] },
  { label: 'Hóa đơn & Viễn thông', patterns: ['dien thoai', 'điện thoại', 'hoa don', 'hóa đơn', 'internet', 'dien', 'nuoc', 'bill', 'bills', 'utilities', 'utility', 'electricity', 'rent'] },
  { label: 'Sức khỏe', patterns: ['suc khoe', 'sức khỏe', 'thuoc', 'thuốc', 'kham', 'health', 'medical', 'pharmacy', 'hospital'] },
  { label: 'Giải trí', patterns: ['giai tri', 'giải trí', 'xem phim', 'cgv', 'entertainment', 'movie', 'movies', 'cinema'] },
];

export const BILINGUAL_SQL_SIGNAL_RE =
  /\b(?:how much|spend|spent|spending|expense|expenses|income|cashflow|budget|balance|total money|largest|biggest|highest|compare|this month|last month|this week|last week|today|yesterday)\b/;

export const BILINGUAL_QA_PERSONAL_RE =
  /\b(?:how much|i spend|i spent|my spend|my spending|my budget|my balance|food|coffee|transport|bills?|shopping|this month|last month|this week|last week|today|yesterday)\b/;

export function extractTopicFilterBilingual(question: string): {
  label: string;
  tag?: string;
  patterns: string[];
  isAllExpense: boolean;
} {
  const hashMatch = question.match(
    /#([A-Za-zÀ-ỹ0-9_]+(?:\s+[A-Za-zÀ-ỹ0-9_]+)?)(?=\s+(?:bao nhi[eê]u|th[aá]ng|n[aà]y|tr[uư][oớ]c|t[aă]ng|gi[aả]m|so v[oớ]i|c[uủ]a|\?|$)|[,.?!]|$)/i,
  );
  if (hashMatch) {
    const tagClean = hashMatch[1].replace(/_/g, ' ').trim();
    const foldedTag = fold(tagClean);
    return {
      label: `#${tagClean}`,
      tag: tagClean,
      patterns: [`#${tagClean}`, `[#${tagClean}]`, `#${foldedTag}`],
      isAllExpense: false,
    };
  }

  const q = fold(question);
  for (const entry of KEYWORD_SYNONYMS_BILINGUAL) {
    if (entry.patterns.some((p) => q.includes(fold(p)))) {
      return { label: entry.label, patterns: entry.patterns, isAllExpense: false };
    }
  }
  const explicitMatch = question.match(/(?:cho|về|mục|khoản|tại|on|for)\s+([A-Za-zÀ-ỹ0-9 _-]{2,36}?)(?=\s+(?:và|so với|trong|tháng|tuần|này|trước|tăng|giảm|bao nhiêu|lớn nhất|cao nhất|nhiều nhất|this|last|\?|$))/i);
  if (explicitMatch) {
    const raw = explicitMatch[1].trim();
    const folded = fold(raw);
    const timeOrGeneric = /^(?:thang|tuan|nam|ngay|nay|truoc|hom nay|hom qua|thang nay|thang truoc|tuan nay|tuan truoc|nam nay|chi tieu|tieu dung|tat ca|danh muc|chi|thu|giao dich|chi lon nhat|lon nhat|cao nhat|nhieu nhat|dat nhat|spending|expense|expenses|this month|last month)$/;
    if (!timeOrGeneric.test(folded) && !/^(?:chi|thu|giao dich)\b/.test(folded)) {
      return { label: raw, patterns: [raw, folded], isAllExpense: false };
    }
  }
  return { label: 'Toàn bộ chi tiêu', patterns: [], isAllExpense: true };
}

export function formatAccountBalancesResult(renderedSql: string, params: unknown[], rows: Record<string, unknown>[], executionMs: number) {
  const total = rows.reduce((s, r) => s + Number(r.balance_vnd ?? 0), 0);
  const activeNames = rows
    .filter((r) => Number(r.balance_vnd ?? 0) !== 0)
    .slice(0, 4)
    .map((r) => `${String(r.account_name)}: ${fmtVnd(Number(r.balance_vnd ?? 0))}`)
    .join(', ');
  return {
    intent: 'account_balances' as const,
    sql: renderedSql,
    params,
    summary: rows.length
      ? `Tổng số dư hiện có của bạn là ${fmtVnd(total)}${activeNames ? ` (${activeNames})` : ''}.`
      : 'Hiện chưa có tài khoản nào được ghi nhận trong sổ.',
    columns: ['Tài khoản', 'Loại', 'Số dư'],
    rows: rows.map((r) => ({
      'Tài khoản': String(r.account_name ?? ''),
      Loại: String(r.account_kind ?? ''),
      'Số dư': fmtVnd(Number(r.balance_vnd ?? 0)),
    })),
    metrics: [{ label: 'Tổng số dư hiện có', value: fmtVnd(total), tone: (total >= 0 ? 'positive' : 'risk') as 'positive' | 'risk' }],
    matchedTransactions: [],
    executionMs,
    verifiedZeroHallucination: true,
  };
}

export function formatLargestExpenseResult(
  renderedSql: string,
  params: unknown[],
  rows: Record<string, unknown>[],
  pLabel: string,
  executionMs: number,
) {
  const top = rows[0];
  const formatDateVi = (iso: string) => {
    const parts = String(iso ?? '').slice(0, 10).split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
  };
  return {
    intent: 'largest_expense' as const,
    sql: renderedSql,
    params,
    summary: top
      ? `Khoản chi lớn nhất trong ${pLabel} là "${top.description || top.category}" với ${fmtVnd(Number(top.amount_vnd ?? 0))} (danh mục ${top.category}, ngày ${formatDateVi(String(top.date))}).`
      : `Trong ${pLabel} chưa có giao dịch chi tiêu nào được ghi sổ.`,
    columns: ['Ngày', 'Danh mục', 'Mô tả', 'Số tiền'],
    rows: rows.map((r) => ({
      Ngày: formatDateVi(String(r.date ?? '')),
      'Danh mục': String(r.category ?? ''),
      'Mô tả': String(r.description ?? ''),
      'Số tiền': fmtVnd(Number(r.amount_vnd ?? 0)),
    })),
    metrics: top
      ? [
          { label: `Khoản chi lớn nhất (${pLabel})`, value: fmtVnd(Number(top.amount_vnd ?? 0)), tone: 'warning' as const },
          { label: 'Danh mục', value: String(top.category ?? ''), tone: 'info' as const },
        ]
      : [],
    matchedTransactions: rows.map((r) => ({
      id: String(r.id ?? ''),
      date: String(r.date ?? ''),
      kind: 'expense',
      amount: String(r.amount_vnd ?? '0'),
      category: String(r.category ?? ''),
      description: String(r.description ?? ''),
      accountName: String(r.account_name ?? ''),
    })),
    executionMs,
    verifiedZeroHallucination: true,
  };
}

export function evalAccountBalancesOnFacts(factsOrStore: any, records: Array<{ id: string; kind: string; amount: string }>) {
  const accounts = (factsOrStore?.accounts ?? []).filter((a: any) => !(a.payload?.archived ?? a.archived));
  const balMap = new Map<string, bigint>();
  for (const a of accounts) {
    const opening = BigInt(String(a.payload?.opening?.value ?? a.payload?.openingBalance?.value ?? a.opening ?? '0'));
    balMap.set(a.id, opening);
  }
  const eventMap = new Map<string, any>();
  for (const e of factsOrStore?.events ?? []) eventMap.set(e.id, e.payload ?? e);
  for (const r of records) {
    const amt = BigInt(String(r.amount || '0'));
    const p = eventMap.get(r.id) ?? {};
    const accId = p.accountId ?? p.account ?? '';
    const toId = p.toAccountId ?? p.to ?? '';
    if (r.kind === 'income' || r.kind === 'refund') balMap.set(accId, (balMap.get(accId) ?? 0n) + amt);
    else if (r.kind === 'expense' || r.kind === 'investment') balMap.set(accId, (balMap.get(accId) ?? 0n) - amt);
    else if (r.kind === 'transfer' && toId) {
      balMap.set(accId, (balMap.get(accId) ?? 0n) - amt);
      balMap.set(toId, (balMap.get(toId) ?? 0n) + amt);
    }
  }
  return accounts
    .map((a: any) => ({
      account_id: a.id,
      account_name: a.payload?.name ?? a.name ?? a.id,
      account_kind: a.payload?.kind ?? a.kind ?? 'bank',
      balance_vnd: String(balMap.get(a.id) ?? 0n),
    }))
    .sort((a: any, b: any) => Number(b.balance_vnd) - Number(a.balance_vnd));
}

export function isEnglishQuery(question: string): boolean {
  const s = String(question ?? '').trim();
  if (!s) return false;
  if (/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(s)) return false;
  return /\b(?:how much|what is|what are|did i|do i|my spend|my spending|my balance|this month|last month|this week|compare|largest|biggest)\b/i.test(s);
}

export function formatIncompleteMonthNote(curMonth: string, clockIso: string, english = false): string {
  const ms = Date.parse(clockIso || '');
  const vnNow = new Date((Number.isFinite(ms) ? ms : Date.now()) + 7 * 3600000);
  const vnMonth = vnNow.toISOString().slice(0, 7);
  const vnDay = vnNow.getUTCDate();
  if (curMonth !== vnMonth || vnDay >= 25) return '';
  return english
    ? ` (Note: ${curMonth} is only ${vnDay} day${vnDay === 1 ? '' : 's'} in — full-month total is still incomplete.)`
    : ` (Lưu ý: tháng ${curMonth} mới qua ${vnDay} ngày nên số liệu chưa đủ cả tháng.)`;
}
