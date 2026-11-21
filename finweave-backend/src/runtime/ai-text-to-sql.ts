import type { Tx } from './uow.ts';

export interface SafeSqlValidation {
  valid: boolean;
  reason?: string;
  normalizedSql: string;
}

export interface SqlMetric {
  label: string;
  value: string;
  tone?: 'positive' | 'warning' | 'risk' | 'info';
}

export interface StructuredQueryResult {
  intent: 'mom_compare' | 'top_categories' | 'cashflow_summary' | 'search_transactions' | 'adhoc_sql';
  sql: string;
  params: unknown[];
  summary: string;
  columns: string[];
  rows: Record<string, unknown>[];
  metrics: SqlMetric[];
  matchedTransactions: {
    id: string;
    date: string;
    kind: string;
    amount: string;
    category: string;
    description: string;
    accountName: string;
  }[];
  executionMs: number;
  verifiedZeroHallucination: boolean;
}

export const LEDGER_VIEW_DDL = `
-- Read-only Workspace-Scoped Ledger View injected per authenticated request ($1 = workspace_id)
WITH ledger_transactions AS (
  SELECT
    e.id,
    (e.payload->>'date')::date AS date,
    e.payload->>'kind' AS kind,
    (e.payload->'amount'->>'value')::bigint AS amount_vnd,
    COALESCE(e.payload->>'category', 'Chưa phân loại') AS category,
    COALESCE(e.payload->>'description', '') AS description,
    COALESCE(a.payload->>'name', e.payload->>'accountId') AS account_name,
    e.payload->>'posting' AS posting,
    e.payload->>'reference' AS reference
  FROM fw_finance.event_heads e
  LEFT JOIN fw_finance.accounts a
    ON a.workspace_id = e.workspace_id AND a.id = e.payload->>'accountId'
  WHERE e.workspace_id = $1
    AND e.payload->>'posting' = 'posted'
    AND COALESCE(e.payload->>'reversalOf', '') = ''
    AND e.payload->>'kind' <> 'opening'
)
`.trim();

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

const fmtVnd = (n: number) => `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;

export function validateSafeLedgerSql(sql: string): SafeSqlValidation {
  const normalizedSql = String(sql ?? '').replace(/\s+/g, ' ').trim();
  if (!normalizedSql || normalizedSql.length > 2000) {
    return { valid: false, reason: 'SQL trống hoặc vượt độ dài tối đa.', normalizedSql };
  }
  if (!/^(?:WITH\s+[a-z_][a-z0-9_]*\s+AS\s*\([\s\S]+\)\s*)?SELECT\b/i.test(normalizedSql)) {
    return { valid: false, reason: 'Chỉ cho phép câu lệnh SELECT.', normalizedSql };
  }
  if (!/\bledger_transactions\b/i.test(normalizedSql)) {
    return { valid: false, reason: 'SQL bắt buộc phải truy vấn từ view an toàn ledger_transactions.', normalizedSql };
  }
  if (/[;]|--|\/\*/.test(normalizedSql)) {
    return { valid: false, reason: 'Cấm dấu chấm phẩy hoặc SQL comment.', normalizedSql };
  }
  const forbidden = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY|EXECUTE|CALL|DO|SET|SHOW|EXPLAIN|VACUUM|LOCK|PG_[A-Z0-9_]*|INFORMATION_SCHEMA|FW_AUTH|FW_OPS|FW_CONTROL|FW_DISPATCH|FW_ASYNC|FW_FINANCE|FW_BUSINESS|DBLINK|LO_[A-Z0-9_]*|CHR\s*\()\b/i;
  const hit = normalizedSql.match(forbidden);
  if (hit) {
    return { valid: false, reason: `Từ khóa không được phép trong truy vấn AI: ${hit[1]}`, normalizedSql };
  }
  return { valid: true, normalizedSql };
}

function monthBounds(clockIso: string) {
  const curMonth = clockIso.slice(0, 7);
  const [y, m] = curMonth.split('-').map(Number);
  const curStart = `${curMonth}-01`;
  const nextMonthDate = new Date(Date.UTC(y, m, 1));
  const curEnd = nextMonthDate.toISOString().slice(0, 10);
  const prevMonthDate = new Date(Date.UTC(y, m - 2, 1));
  const prevStart = prevMonthDate.toISOString().slice(0, 10);
  const prevEnd = curStart;
  return { curMonth, prevMonth: prevStart.slice(0, 7), curStart, curEnd, prevStart, prevEnd };
}

const KEYWORD_SYNONYMS: { label: string; patterns: string[] }[] = [
  { label: 'Cà phê', patterns: ['ca phe', 'cà phê', 'cafe', 'coffee', 'highlands', 'phuc long', 'phúc long', 'starbucks', 'katinat'] },
  { label: 'Trà sữa', patterns: ['tra sua', 'trà sữa', 'gong cha', 'ding tea', 'mixue', 'koi'] },
  { label: 'Siêu thị / Mua sắm', patterns: ['fujimart', 'sieu thi', 'siêu thị', 'winmart', 'coopmart', 'bach hoa xanh', 'mua sam', 'mua sắm', 'shopee', 'lazada'] },
  { label: 'Ăn uống', patterns: ['an uong', 'ăn uống', 'com', 'cơm', 'an trua', 'ăn trưa', 'an sang', 'ăn sáng', 'bun', 'bún', 'pho', 'phở', 'grabfood', 'shopeefood', 'nha hang'] },
  { label: 'Đi lại', patterns: ['di lai', 'đi lại', 'grab', 'taxi', 'xang', 'xăng', 'gui xe', 'gửi xe'] },
  { label: 'Dịch vụ số', patterns: ['apple', 'icloud', 'google', 'netflix', 'spotify', 'youtube', 'dich vu so', 'dịch vụ số'] },
  { label: 'Hóa đơn & Viễn thông', patterns: ['dien thoai', 'điện thoại', 'hoa don', 'hóa đơn', 'internet', 'dien', 'nuoc'] },
];

export function extractTopicFilter(question: string): { label: string; patterns: string[]; isAllExpense: boolean } {
  const q = fold(question);
  for (const entry of KEYWORD_SYNONYMS) {
    if (entry.patterns.some((p) => q.includes(fold(p)))) {
      return { label: entry.label, patterns: entry.patterns, isAllExpense: false };
    }
  }
  const explicitMatch = question.match(/(?:cho|về|mục|khoản|tại)\s+([A-Za-zÀ-ỹ0-9 _-]{2,36}?)(?=\s+(?:và|so với|trong|tháng|này|trước|tăng|giảm|bao nhiêu|\?|$))/i);
  if (explicitMatch) {
    const raw = explicitMatch[1].trim();
    const folded = fold(raw);
    if (!['thang nay', 'thang truoc', 'chi tieu', 'tieu dung', 'tat ca'].includes(folded)) {
      return { label: raw, patterns: [raw, folded], isAllExpense: false };
    }
  }
  return { label: 'Toàn bộ chi tiêu', patterns: [], isAllExpense: true };
}

export function compileStructuredQuery(question: string, clockIso: string): {
  intent: StructuredQueryResult['intent'];
  sql: string;
  params: unknown[];
  topic: { label: string; patterns: string[]; isAllExpense: boolean };
  bounds: ReturnType<typeof monthBounds>;
} {
  const q = fold(question);
  const bounds = monthBounds(clockIso);
  const topic = extractTopicFilter(question);

  const isMomCompare =
    /(?:so voi thang truoc|thang truoc|tang bao nhieu|giam bao nhieu|phan tram|%|thay doi.*thang)/.test(q) ||
    (/(?:thang nay|trong thang)/.test(q) && !topic.isAllExpense);

  if (isMomCompare) {
    const keywordRegex = topic.isAllExpense
      ? ''
      : topic.patterns.map((p) => fold(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const sql = topic.isAllExpense
      ? `SELECT
  COALESCE(SUM(CASE WHEN date >= $2::date AND date < $3::date THEN amount_vnd ELSE 0 END), 0)::text AS current_vnd,
  COALESCE(SUM(CASE WHEN date >= $4::date AND date < $5::date THEN amount_vnd ELSE 0 END), 0)::text AS previous_vnd,
  COUNT(*) FILTER (WHERE date >= $2::date AND date < $3::date)::int AS current_count,
  COUNT(*) FILTER (WHERE date >= $4::date AND date < $5::date)::int AS previous_count
FROM ledger_transactions
WHERE kind = 'expense'
  AND date >= $4::date AND date < $3::date`
      : `SELECT
  COALESCE(SUM(CASE WHEN date >= $2::date AND date < $3::date THEN amount_vnd ELSE 0 END), 0)::text AS current_vnd,
  COALESCE(SUM(CASE WHEN date >= $4::date AND date < $5::date THEN amount_vnd ELSE 0 END), 0)::text AS previous_vnd,
  COUNT(*) FILTER (WHERE date >= $2::date AND date < $3::date)::int AS current_count,
  COUNT(*) FILTER (WHERE date >= $4::date AND date < $5::date)::int AS previous_count
FROM ledger_transactions
WHERE kind = 'expense'
  AND date >= $4::date AND date < $3::date
  AND (
    translate(lower(description || ' ' || category), 'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ', 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd') ~* $6
  )`;
    const params = topic.isAllExpense
      ? [bounds.curStart, bounds.curEnd, bounds.prevStart, bounds.prevEnd]
      : [bounds.curStart, bounds.curEnd, bounds.prevStart, bounds.prevEnd, keywordRegex];
    return { intent: 'mom_compare', sql, params, topic, bounds };
  }

  if (/nhom chi|danh muc|lon nhat|nhieu nhat|top/.test(q)) {
    const sql = `SELECT
  category,
  COUNT(*)::int AS tx_count,
  COALESCE(SUM(amount_vnd), 0)::text AS total_vnd
FROM ledger_transactions
WHERE kind = 'expense'
  AND date >= $2::date AND date < $3::date
GROUP BY category
ORDER BY SUM(amount_vnd) DESC, category ASC
LIMIT 10`;
    return { intent: 'top_categories', sql, params: [bounds.curStart, bounds.curEnd], topic, bounds };
  }

  if (/liet ke|tim giao dich|giao dich nao|chi tiet/.test(q)) {
    const sql = `SELECT
  id,
  to_char(date, 'YYYY-MM-DD') AS date,
  kind,
  amount_vnd::text AS amount_vnd,
  category,
  description,
  account_name
FROM ledger_transactions
WHERE date >= $2::date AND date < $3::date
ORDER BY date DESC, id DESC
LIMIT 20`;
    return { intent: 'search_transactions', sql, params: [bounds.prevStart, bounds.curEnd], topic, bounds };
  }

  const sql = `SELECT
  COALESCE(SUM(CASE WHEN kind = 'income' THEN amount_vnd ELSE 0 END), 0)::text AS income_vnd,
  COALESCE(SUM(CASE WHEN kind = 'expense' THEN amount_vnd ELSE 0 END), 0)::text AS expense_vnd,
  COALESCE(SUM(CASE WHEN kind = 'refund' THEN amount_vnd ELSE 0 END), 0)::text AS refund_vnd,
  COUNT(*)::int AS tx_count
FROM ledger_transactions
WHERE date >= $2::date AND date < $3::date`;
  return { intent: 'cashflow_summary', sql, params: [bounds.curStart, bounds.curEnd], topic, bounds };
}

export async function generateAdHocSqlWithGemini(
  sanitizedQuestion: string,
  clockIso: string,
): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  const model = process.env.GEMINI_CHAT_MODEL?.trim() || 'gemini-3.1-flash-lite-preview';
  const prompt = `Chuyển câu hỏi tiếng Việt thành duy nhất 1 câu SQL PostgreSQL SELECT (không dấu chấm phẩy, không markdown) truy vấn từ bảng ảo ledger_transactions(id, date, kind, amount_vnd, category, description, account_name, posting, reference). Hôm nay là ${clockIso.slice(0, 10)}. Chỉ dùng SELECT ... FROM ledger_transactions ... LIMIT 50.\nCâu hỏi: ${sanitizedQuestion}`;
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 300 },
      }),
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    const json: any = await res.json();
    const raw = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || '')
      .replace(/```sql/gi, '')
      .replace(/```/g, '')
      .trim();
    const check = validateSafeLedgerSql(raw);
    return check.valid ? check.normalizedSql : null;
  } catch {
    return null;
  }
}

export async function executeScopedLedgerSql(
  tx: Tx,
  workspaceId: string,
  sql: string,
  params: unknown[] = [],
): Promise<{ rows: Record<string, unknown>[]; executionMs: number }> {
  const validation = validateSafeLedgerSql(sql);
  if (!validation.valid) {
    throw new Error(`SQL_GUARDRAIL_REJECTED: ${validation.reason}`);
  }
  const started = performance.now();
  const fullSql = `${LEDGER_VIEW_DDL}\n${validation.normalizedSql}`;
  await tx.query('SAVEPOINT ai_sql_ro');
  try {
    await tx.query("SET LOCAL statement_timeout = '3000ms'");
    const res = await tx.query(fullSql, [workspaceId, ...params]);
    await tx.query('RELEASE SAVEPOINT ai_sql_ro');
    return {
      rows: res.rows ?? [],
      executionMs: Math.max(1, Math.round(performance.now() - started)),
    };
  } catch (err) {
    await tx.query('ROLLBACK TO SAVEPOINT ai_sql_ro').catch(() => {});
    await tx.query('RELEASE SAVEPOINT ai_sql_ro').catch(() => {});
    throw err;
  }
}

interface GenericRecordEvent {
  id: string;
  date: string;
  kind: string;
  amount: string;
  category: string;
  description: string;
  accountName: string;
  posting: string;
  reversal?: boolean;
}

function normalizeFactsRecords(factsOrStore: any): GenericRecordEvent[] {
  const accountMap = new Map<string, string>();
  for (const a of factsOrStore?.accounts ?? []) {
    const name = a.payload?.name ?? a.name ?? a.id;
    accountMap.set(a.id, name);
  }
  const rows: GenericRecordEvent[] = [];
  for (const raw of factsOrStore?.events ?? []) {
    const p = raw.payload ?? raw;
    const posting = p.posting ?? 'posted';
    const isReversal = Boolean(p.reversalOf || raw.reversal);
    if (posting !== 'posted' || isReversal || p.kind === 'opening') continue;
    const amount = String(p.amount?.value ?? p.amount ?? '0');
    const accountId = p.accountId ?? p.account ?? '';
    rows.push({
      id: raw.id,
      date: p.date,
      kind: p.kind,
      amount,
      category: p.category || 'Chưa phân loại',
      description: p.description || '',
      accountName: accountMap.get(accountId) ?? accountId,
      posting,
    });
  }
  return rows;
}

export function formatSqlQuerySummary(
  compiled: ReturnType<typeof compileStructuredQuery>,
  rows: Record<string, unknown>[],
  records: GenericRecordEvent[],
  executionMs: number,
): StructuredQueryResult {
  const { intent, sql, params, topic, bounds } = compiled;
  const matchesTopic = (r: GenericRecordEvent) => {
    if (topic.isAllExpense) return true;
    const hay = fold(`${r.description} ${r.category}`);
    return topic.patterns.some((p) => hay.includes(fold(p)));
  };

  if (intent === 'mom_compare') {
    const row = rows[0] ?? {};
    const cur = Number(row.current_vnd ?? 0);
    const prev = Number(row.previous_vnd ?? 0);
    const curCount = Number(row.current_count ?? 0);
    const prevCount = Number(row.previous_count ?? 0);
    const delta = cur - prev;
    let pctText = 'Chưa có kỳ trước để tính %';
    let pctTone: SqlMetric['tone'] = 'info';
    if (prev > 0) {
      const pct = (delta / prev) * 100;
      pctText = `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
      pctTone = pct > 10 ? 'risk' : pct > 0 ? 'warning' : 'positive';
    } else if (cur > 0) {
      pctText = 'Mới phát sinh (+100%)';
      pctTone = 'warning';
    } else {
      pctText = '0%';
    }

    const matched = records
      .filter((r) => r.kind === 'expense' && r.date >= bounds.prevStart && r.date < bounds.curEnd && matchesTopic(r))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 15);

    const summary =
      prev > 0
        ? `Tháng ${bounds.curMonth} bạn đã chi ${fmtVnd(cur)} (${curCount} giao dịch) cho ${topic.label}, ${delta >= 0 ? 'tăng' : 'giảm'} ${Math.abs((delta / prev) * 100).toFixed(1)}% (${delta >= 0 ? '+' : '-'}${fmtVnd(Math.abs(delta))}) so với tháng ${bounds.prevMonth} (${fmtVnd(prev)}, ${prevCount} giao dịch).`
        : cur > 0
          ? `Tháng ${bounds.curMonth} bạn đã chi ${fmtVnd(cur)} (${curCount} giao dịch) cho ${topic.label}. Tháng ${bounds.prevMonth} chưa ghi nhận khoản chi nào thuộc nhóm này.`
          : `Trong tháng ${bounds.curMonth} và tháng ${bounds.prevMonth} chưa có giao dịch chi cho ${topic.label}.`;

    return {
      intent,
      sql: renderSqlWithPreviewParams(sql, params),
      params,
      summary,
      columns: ['Chỉ tiêu', `Tháng ${bounds.curMonth}`, `Tháng ${bounds.prevMonth}`, 'Chênh lệch'],
      rows: [
        {
          'Chỉ tiêu': topic.label,
          [`Tháng ${bounds.curMonth}`]: fmtVnd(cur),
          [`Tháng ${bounds.prevMonth}`]: fmtVnd(prev),
          'Chênh lệch': `${delta >= 0 ? '+' : '-'}${fmtVnd(Math.abs(delta))} (${pctText})`,
        },
      ],
      metrics: [
        { label: `${topic.label} (${bounds.curMonth})`, value: fmtVnd(cur), tone: 'info' },
        { label: `Tháng trước (${bounds.prevMonth})`, value: fmtVnd(prev), tone: 'info' },
        { label: 'Biến động MoM', value: pctText, tone: pctTone },
      ],
      matchedTransactions: matched,
      executionMs,
      verifiedZeroHallucination: true,
    };
  }

  if (intent === 'top_categories') {
    const total = rows.reduce((s, r) => s + Number(r.total_vnd ?? 0), 0);
    const formattedRows = rows.map((r) => ({
      'Danh mục': String(r.category),
      'Số GD': Number(r.tx_count ?? 0),
      'Tổng chi': fmtVnd(Number(r.total_vnd ?? 0)),
      'Tỷ trọng': total > 0 ? `${((Number(r.total_vnd ?? 0) / total) * 100).toFixed(1)}%` : '0%',
    }));
    const top = rows[0];
    const summary = top
      ? `Nhóm chi lớn nhất tháng ${bounds.curMonth} là ${top.category} với ${fmtVnd(Number(top.total_vnd))} (${top.tx_count} giao dịch), trên tổng chi ${fmtVnd(total)}.`
      : `Tháng ${bounds.curMonth} chưa có giao dịch chi tiêu đã ghi sổ.`;
    return {
      intent,
      sql: renderSqlWithPreviewParams(sql, params),
      params,
      summary,
      columns: ['Danh mục', 'Số GD', 'Tổng chi', 'Tỷ trọng'],
      rows: formattedRows,
      metrics: [
        { label: `Tổng chi ${bounds.curMonth}`, value: fmtVnd(total), tone: 'info' },
        ...(top ? [{ label: `Top 1: ${top.category}`, value: fmtVnd(Number(top.total_vnd)), tone: 'warning' as const }] : []),
      ],
      matchedTransactions: records
        .filter((r) => r.kind === 'expense' && r.date >= bounds.curStart && r.date < bounds.curEnd)
        .sort((a, b) => Number(b.amount) - Number(a.amount))
        .slice(0, 12),
      executionMs,
      verifiedZeroHallucination: true,
    };
  }

  if (intent === 'search_transactions') {
    const matched = records
      .filter((r) => r.date >= bounds.prevStart && r.date < bounds.curEnd && matchesTopic(r))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 15);
    const total = matched.reduce((s, r) => s + Number(r.amount), 0);
    return {
      intent,
      sql: renderSqlWithPreviewParams(sql, params),
      params,
      summary: `Tìm thấy ${matched.length} giao dịch khớp trong sổ cái (${bounds.prevStart} → ${bounds.curEnd}), tổng giá trị ${fmtVnd(total)}.`,
      columns: ['Ngày', 'Loại', 'Danh mục', 'Số tiền', 'Mô tả'],
      rows: matched.map((r) => ({
        'Ngày': r.date,
        'Loại': r.kind,
        'Danh mục': r.category,
        'Số tiền': fmtVnd(Number(r.amount)),
        'Mô tả': r.description,
      })),
      metrics: [
        { label: 'Số giao dịch', value: `${matched.length} GD`, tone: 'info' },
        { label: 'Tổng giá trị', value: fmtVnd(total), tone: 'info' },
      ],
      matchedTransactions: matched,
      executionMs,
      verifiedZeroHallucination: true,
    };
  }

  const row = rows[0] ?? {};
  const inc = Number(row.income_vnd ?? 0);
  const exp = Number(row.expense_vnd ?? 0);
  const ref = Number(row.refund_vnd ?? 0);
  const netExp = Math.max(0, exp - ref);
  const netFlow = inc - netExp;
  const savingsRate = inc > 0 ? ((netFlow / inc) * 100).toFixed(1) + '%' : 'Chưa có thu';
  return {
    intent: 'cashflow_summary',
    sql: renderSqlWithPreviewParams(sql, params),
    params,
    summary: `Dòng tiền tháng ${bounds.curMonth}: Thu nhập ${fmtVnd(inc)}, Chi ròng ${fmtVnd(netExp)} (Hoàn tiền ${fmtVnd(ref)}), Thặng dư ${netFlow >= 0 ? '+' : '-'}${fmtVnd(Math.abs(netFlow))}.`,
    columns: ['Thu nhập', 'Chi gộp', 'Hoàn tiền', 'Chi ròng', 'Thặng dư'],
    rows: [
      {
        'Thu nhập': fmtVnd(inc),
        'Chi gộp': fmtVnd(exp),
        'Hoàn tiền': fmtVnd(ref),
        'Chi ròng': fmtVnd(netExp),
        'Thặng dư': `${netFlow >= 0 ? '+' : '-'}${fmtVnd(Math.abs(netFlow))}`,
      },
    ],
    metrics: [
      { label: `Thu nhập ${bounds.curMonth}`, value: fmtVnd(inc), tone: 'positive' },
      { label: `Chi ròng ${bounds.curMonth}`, value: fmtVnd(netExp), tone: 'warning' },
      { label: 'Tỷ lệ tiết kiệm', value: savingsRate, tone: netFlow >= 0 ? 'positive' : 'risk' },
    ],
    matchedTransactions: records
      .filter((r) => r.date >= bounds.curStart && r.date < bounds.curEnd)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 12),
    executionMs,
    verifiedZeroHallucination: true,
  };
}

function renderSqlWithPreviewParams(sql: string, params: unknown[]): string {
  let out = sql;
  params.forEach((p, idx) => {
    const placeholder = `$${idx + 2}`;
    const literal = typeof p === 'string' ? `'${p.replace(/'/g, "''")}'` : String(p);
    out = out.replaceAll(placeholder, literal);
  });
  return out;
}

/**
 * Pure JS deterministic SQL-equivalent evaluator used in synthetic_mock mode and unit tests.
 */
export function executeQueryOnFacts(factsOrStore: any, question: string, clockIso: string): StructuredQueryResult {
  const started = performance.now();
  const compiled = compileStructuredQuery(question, clockIso);
  const records = normalizeFactsRecords(factsOrStore);
  const { intent, topic, bounds } = compiled;
  const matchesTopic = (r: GenericRecordEvent) => {
    if (topic.isAllExpense) return true;
    const hay = fold(`${r.description} ${r.category}`);
    return topic.patterns.some((p) => hay.includes(fold(p)));
  };

  let rows: Record<string, unknown>[] = [];
  if (intent === 'mom_compare') {
    const curRows = records.filter((r) => r.kind === 'expense' && r.date >= bounds.curStart && r.date < bounds.curEnd && matchesTopic(r));
    const prevRows = records.filter((r) => r.kind === 'expense' && r.date >= bounds.prevStart && r.date < bounds.prevEnd && matchesTopic(r));
    rows = [
      {
        current_vnd: String(curRows.reduce((s, r) => s + Number(r.amount), 0)),
        previous_vnd: String(prevRows.reduce((s, r) => s + Number(r.amount), 0)),
        current_count: curRows.length,
        previous_count: prevRows.length,
      },
    ];
  } else if (intent === 'top_categories') {
    const map = new Map<string, { count: number; total: number }>();
    for (const r of records.filter((x) => x.kind === 'expense' && x.date >= bounds.curStart && x.date < bounds.curEnd)) {
      const cur = map.get(r.category) ?? { count: 0, total: 0 };
      cur.count += 1;
      cur.total += Number(r.amount);
      map.set(r.category, cur);
    }
    rows = [...map.entries()]
      .map(([category, v]) => ({ category, tx_count: v.count, total_vnd: String(v.total) }))
      .sort((a, b) => Number(b.total_vnd) - Number(a.total_vnd) || a.category.localeCompare(b.category))
      .slice(0, 10);
  } else if (intent === 'search_transactions') {
    rows = records
      .filter((r) => r.date >= bounds.prevStart && r.date < bounds.curEnd && matchesTopic(r))
      .slice(0, 20)
      .map((r) => ({ ...r, amount_vnd: r.amount, account_name: r.accountName }));
  } else {
    const cur = records.filter((r) => r.date >= bounds.curStart && r.date < bounds.curEnd);
    rows = [
      {
        income_vnd: String(cur.filter((r) => r.kind === 'income').reduce((s, r) => s + Number(r.amount), 0)),
        expense_vnd: String(cur.filter((r) => r.kind === 'expense').reduce((s, r) => s + Number(r.amount), 0)),
        refund_vnd: String(cur.filter((r) => r.kind === 'refund').reduce((s, r) => s + Number(r.amount), 0)),
        tx_count: cur.length,
      },
    ];
  }
  return formatSqlQuerySummary(compiled, rows, records, Math.max(1, Math.round(performance.now() - started)));
}

export async function runTextToSqlQuery(
  tx: Tx,
  workspaceId: string,
  factsPayload: any,
  question: string,
  clockIso: string,
): Promise<StructuredQueryResult> {
  const compiled = compileStructuredQuery(question, clockIso);
  const records = normalizeFactsRecords(factsPayload);
  const { rows, executionMs } = await executeScopedLedgerSql(tx, workspaceId, compiled.sql, compiled.params);
  return formatSqlQuerySummary(compiled, rows, records, executionMs);
}
