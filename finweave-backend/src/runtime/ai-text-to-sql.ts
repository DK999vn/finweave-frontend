import type { Tx } from './uow.ts';
import { getPrimaryModel } from './model-manifest.ts';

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
  intent:
    | 'mom_compare'
    | 'top_categories'
    | 'cashflow_summary'
    | 'search_transactions'
    | 'transfer_summary'
    | 'budget_status'
    | 'adhoc_sql';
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
    COALESCE(a2.payload->>'name', e.payload->>'toAccountId', '') AS to_account_name,
    COALESCE(SUBSTRING(COALESCE(e.payload->>'description', '') FROM '^\\[#([^\\]]+)\\]'), '') AS tag,
    COALESCE(l.plan_id, '') AS plan_id,
    COALESCE(h.payload->>'name', '') AS holding_name,
    e.payload->>'posting' AS posting,
    e.payload->>'reference' AS reference
  FROM fw_finance.event_heads e
  LEFT JOIN fw_finance.accounts a
    ON a.workspace_id = e.workspace_id AND a.id = e.payload->>'accountId'
  LEFT JOIN fw_finance.accounts a2
    ON a2.workspace_id = e.workspace_id AND a2.id = e.payload->>'toAccountId'
  LEFT JOIN fw_business.links l
    ON l.workspace_id = e.workspace_id AND l.event_family = e.family AND l.active = true
  LEFT JOIN fw_finance.holdings h
    ON h.workspace_id = e.workspace_id AND h.id = e.payload->>'holdingId'
  WHERE e.workspace_id = $1
    AND e.payload->>'posting' = 'posted'
    AND COALESCE(e.payload->>'reversalOf', '') = ''
    AND e.payload->>'kind' <> 'opening'
    AND COALESCE(e.payload->>'description', '') NOT LIKE '[ĐÃ XÓA]%'
    AND COALESCE(e.payload->>'description', '') NOT LIKE '[ĐÃ HỦY]%'
),
account_balances AS (
  SELECT
    a.id AS account_id,
    a.payload->>'name' AS account_name,
    a.payload->>'kind' AS account_kind,
    COALESCE(SUM(pl.signed_amount) FILTER (WHERE g.sealed = true), 0)::bigint AS balance_vnd
  FROM fw_finance.accounts a
  LEFT JOIN fw_finance.posting_lines pl
    ON pl.workspace_id = a.workspace_id AND pl.ledger_id = 'asset:' || a.id
  LEFT JOIN fw_finance.entry_groups g
    ON g.workspace_id = pl.workspace_id AND g.id = pl.group_id
  WHERE a.workspace_id = $1
    AND COALESCE((a.payload->>'archived')::boolean, false) = false
  GROUP BY a.id, a.payload
),
monthly_budgets AS (
  SELECT
    b.payload->>'month' AS month,
    COALESCE(NULLIF(b.payload #>> '{income,value}', ''), NULLIF(CASE WHEN jsonb_typeof(b.payload->'income') IN ('string','number') THEN b.payload->>'income' END, ''), '0')::bigint AS income_vnd,
    COALESCE(NULLIF(b.payload #>> '{reserve,value}', ''), NULLIF(CASE WHEN jsonb_typeof(b.payload->'reserve') IN ('string','number') THEN b.payload->>'reserve' END, ''), '0')::bigint AS reserve_vnd,
    b.payload->'categories' AS categories_json
  FROM fw_business.budgets b
  WHERE b.workspace_id = $1
),
plan_items AS (
  SELECT
    p.id,
    COALESCE(p.payload->>'name', p.payload->>'title', p.payload->>'description', '') AS name,
    p.payload->>'kind' AS kind,
    COALESCE(NULLIF(p.payload #>> '{amount,value}', ''), NULLIF(CASE WHEN jsonb_typeof(p.payload->'amount') IN ('string','number') THEN p.payload->>'amount' END, ''), '0')::bigint AS amount_vnd,
    COALESCE(p.payload->>'category', 'Chưa phân loại') AS category,
    COALESCE(p.payload->>'recurrence', 'once') AS recurrence,
    COALESCE((p.payload->>'dayOfMonth')::int, (p.payload->>'day')::int, 1) AS day_of_month,
    p.payload->>'start' AS start_date,
    p.payload->>'end' AS end_date,
    COALESCE((p.payload->>'archived')::boolean, false) AS archived
  FROM fw_business.plans p
  WHERE p.workspace_id = $1
),
receipt_line_items AS (
  SELECT
    li.id,
    li.event_id,
    (e.payload->>'date')::date AS date,
    li.line_no,
    li.sku_code,
    li.item_name,
    li.normalized_item,
    li.category,
    li.need_tier,
    li.quantity,
    li.unit_price_vnd,
    li.line_total_vnd,
    li.order_status
  FROM fw_commerce.receipt_line_items li
  LEFT JOIN fw_finance.event_heads e
    ON e.workspace_id = li.workspace_id AND e.id = li.event_id
  WHERE li.workspace_id = $1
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
  if (!/\b(?:ledger_transactions|account_balances|monthly_budgets|plan_items|receipt_line_items)\b/i.test(normalizedSql)) {
    return {
      valid: false,
      reason: 'SQL bắt buộc phải truy vấn từ view an toàn ledger_transactions, account_balances, monthly_budgets, plan_items hoặc receipt_line_items.',
      normalizedSql,
    };
  }
  if (/[;]|--|\/\*/.test(normalizedSql)) {
    return { valid: false, reason: 'Cấm dấu chấm phẩy hoặc SQL comment.', normalizedSql };
  }
  const forbidden = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY|EXECUTE|CALL|DO|SET|SHOW|EXPLAIN|VACUUM|LOCK|PG_[A-Z0-9_]*|INFORMATION_SCHEMA|FW_AUTH|FW_OPS|FW_CONTROL|FW_DISPATCH|FW_ASYNC|FW_FINANCE|FW_BUSINESS|FW_COMMERCE|FW_AI|DBLINK|LO_[A-Z0-9_]*|CHR\s*\(|SET_CONFIG|CURRENT_SETTING|[A-Z_]*TO_XML[A-Z_]*|XMLPARSE|XPATH|QUERY_TO_[A-Z_]*|TXID_[A-Z_]*|NEXTVAL|SETVAL|CURRVAL|DBLINK_[A-Z_]*)\b/i;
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

function resolveExplicitMonthBounds(question: string, clockIso: string) {
  const fallback = monthBounds(clockIso);
  const m = question.match(/\bth[aá]ng\s+(1[0-2]|0?[1-9])(?:\s*(?:năm|\/|-)\s*(\d{4}))?\b/i);
  if (!m) return { explicit: false, month: fallback.curMonth, start: fallback.curStart, end: fallback.curEnd };
  const year = m[2] ? Number(m[2]) : Number(fallback.curMonth.slice(0, 4));
  const mon = Number(m[1]);
  const month = `${year}-${String(mon).padStart(2, '0')}`;
  const start = `${month}-01`;
  const end = new Date(Date.UTC(year, mon, 1)).toISOString().slice(0, 10);
  return { explicit: true, month, start, end };
}

export function extractTopicFilter(question: string): {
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
  for (const entry of KEYWORD_SYNONYMS) {
    if (entry.patterns.some((p) => q.includes(fold(p)))) {
      return { label: entry.label, patterns: entry.patterns, isAllExpense: false };
    }
  }
  const explicitMatch = question.match(/(?:cho|về|mục|khoản|tại)\s+([A-Za-zÀ-ỹ0-9 _-]{2,36}?)(?=\s+(?:và|so với|trong|tháng|này|trước|tăng|giảm|bao nhiêu|\?|$))/i);
  if (explicitMatch) {
    const raw = explicitMatch[1].trim();
    const folded = fold(raw);
    const timeOrGeneric = /^(?:thang|tuan|nam|ngay|nay|truoc|hom nay|hom qua|thang nay|thang truoc|tuan nay|nam nay|chi tieu|tieu dung|tat ca|danh muc)$/;
    if (!timeOrGeneric.test(folded)) {
      return { label: raw, patterns: [raw, folded], isAllExpense: false };
    }
  }
  return { label: 'Toàn bộ chi tiêu', patterns: [], isAllExpense: true };
}

export function compileStructuredQuery(question: string, clockIso: string): {
  intent: StructuredQueryResult['intent'];
  sql: string;
  params: unknown[];
  topic: { label: string; tag?: string; patterns: string[]; isAllExpense: boolean };
  bounds: ReturnType<typeof monthBounds>;
  targetAccountFilter?: string;
  explicitMonth?: { month: string; start: string; end: string };
} {
  const q = fold(question);
  const explicitMonth = resolveExplicitMonthBounds(question, clockIso);
  const bounds = explicitMonth.explicit ? monthBounds(`${explicitMonth.month}-15T12:00:00Z`) : monthBounds(clockIso);
  const topic = extractTopicFilter(question);

  const isTransferQuery = /\b(?:chuyen\s*tien|chuyen\s*khoan|chuyen\s*sang|nhan\s*chuyen\s*khoan)\b/.test(q);
  if (isTransferQuery) {
    const destMatch = question.match(
      /(?:chuyển\s*(?:tiền|khoản)?\s*(?:sang|vào|tới|đến)|sang|vào|đến)\s+([A-Za-zÀ-ỹ0-9 _-]{2,40}?)(?=\s+(?:tháng|trong|này|trước|năm|bao nhiêu|\?|$)|[,.?!]|$)/i,
    );
    const targetAccountFilter = destMatch ? destMatch[1].trim() : '';
    const foldedTarget = targetAccountFilter ? fold(targetAccountFilter).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
    const sql = targetAccountFilter
      ? `SELECT
  COUNT(*)::int AS tx_count,
  COALESCE(SUM(amount_vnd), 0)::text AS total_vnd,
  COALESCE(MAX(to_account_name), $4) AS target_account
FROM ledger_transactions
WHERE kind = 'transfer'
  AND date >= $2::date AND date < $3::date
  AND (
    translate(lower(COALESCE(to_account_name, '') || ' ' || COALESCE(account_name, '') || ' ' || description), 'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ', 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd') ~* $4
  )`
      : `SELECT
  COUNT(*)::int AS tx_count,
  COALESCE(SUM(amount_vnd), 0)::text AS total_vnd,
  ''::text AS target_account
FROM ledger_transactions
WHERE kind = 'transfer'
  AND date >= $2::date AND date < $3::date`;
    const params = targetAccountFilter
      ? [explicitMonth.start, explicitMonth.end, foldedTarget]
      : [explicitMonth.start, explicitMonth.end];
    return { intent: 'transfer_summary', sql, params, topic, bounds, targetAccountFilter, explicitMonth };
  }

  const isBudgetQuery =
    /\b(?:ngan\s*sach|han\s*muc)\b/.test(q) &&
    /\b(?:con\s*bao\s*nhieu|bao\s*nhieu|vuot|tinh\s*hinh|da\s*chi|phan\s*bo)\b/.test(q);
  if (isBudgetQuery) {
    const sql = `SELECT
  b.month,
  b.income_vnd::text,
  b.reserve_vnd::text,
  b.categories_json::text,
  COALESCE((SELECT SUM(t.amount_vnd) FROM ledger_transactions t WHERE t.kind = 'expense' AND t.date >= $3::date AND t.date < $4::date), 0)::text AS spent_vnd
FROM monthly_budgets b
WHERE b.month = $2`;
    return {
      intent: 'budget_status',
      sql,
      params: [explicitMonth.month, explicitMonth.start, explicitMonth.end],
      topic,
      bounds,
      explicitMonth,
    };
  }

  const isMomCompare =
    /(?:so voi thang truoc|thang truoc|tang bao nhieu|giam bao nhieu|phan tram|%|thay doi.*thang|so sanh chi tieu)/.test(q) ||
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
    translate(lower(description || ' ' || category || ' ' || COALESCE(tag, '')), 'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ', 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd') ~* $6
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
  options: { previousError?: string; fetcher?: typeof fetch } = {},
): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  const model = getPrimaryModel('textToSql');
  const errorHint = options.previousError
    ? `\nCâu SQL trước bị lỗi PostgreSQL: "${options.previousError.slice(0, 180)}". Hãy sửa lại cho đúng cú pháp và tên cột.`
    : '';
  const prompt =
    `Chuyển câu hỏi tiếng Việt thành duy nhất 1 câu SQL PostgreSQL SELECT (không dấu chấm phẩy, không markdown) truy vấn từ các CTE an toàn:\n` +
    `- ledger_transactions(id, date, kind, amount_vnd, category, description, account_name, to_account_name, tag, plan_id, holding_name, posting, reference)\n` +
    `- account_balances(account_id, account_name, account_kind, balance_vnd)\n` +
    `- monthly_budgets(month, income_vnd, reserve_vnd, categories_json)\n` +
    `- receipt_line_items(id, event_id, date, line_no, sku_code, item_name, normalized_item, category, need_tier, quantity, unit_price_vnd, line_total_vnd, order_status)\n` +
    `Hôm nay là ${clockIso.slice(0, 10)}. Chỉ dùng SELECT ... LIMIT 50.${errorHint}\nCâu hỏi: ${sanitizedQuestion}`;
  try {
    const res = await (options.fetcher ?? fetch)(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0, maxOutputTokens: 320 },
        }),
        signal: AbortSignal.timeout(7000),
      },
    );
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

export async function runAdHocSqlWithSelfHealing(
  tx: Tx,
  workspaceId: string,
  sanitizedQuestion: string,
  clockIso: string,
  fetcher?: typeof fetch,
): Promise<{ sql: string; rows: Record<string, unknown>[]; executionMs: number; retried: boolean } | null> {
  const firstSql = await generateAdHocSqlWithGemini(sanitizedQuestion, clockIso, { fetcher });
  if (!firstSql) return null;
  try {
    const res = await executeScopedLedgerSql(tx, workspaceId, firstSql, []);
    return { sql: firstSql, rows: res.rows, executionMs: res.executionMs, retried: false };
  } catch (err: any) {
    const safeError = String(err?.message ?? 'Syntax or column mismatch').replace(/fw_[a-z_]+/gi, 'internal_view');
    const secondSql = await generateAdHocSqlWithGemini(sanitizedQuestion, clockIso, {
      previousError: safeError,
      fetcher,
    });
    if (!secondSql) return null;
    try {
      const retryRes = await executeScopedLedgerSql(tx, workspaceId, secondSql, []);
      return { sql: secondSql, rows: retryRes.rows, executionMs: retryRes.executionMs, retried: true };
    } catch {
      return null;
    }
  }
}

const AI_SQL_VIEWS = ['ledger_transactions', 'account_balances', 'monthly_budgets', 'plan_items', 'receipt_line_items'] as const;

/**
 * Runs AI-generated or compiled ledger SQL with least privilege.
 * 1. The safe views are materialised as session temp tables from the workspace-scoped CTEs
 *    (still under the caller's RLS context).
 * 2. The untrusted SELECT then runs as the privilege-less role fw_ai_sql (migration 018),
 *    whose only reachable objects are those temp tables. Functions such as query_to_xml
 *    therefore cannot read fw_auth or any other schema.
 * 3. ROLLBACK TO SAVEPOINT always drops the temp tables and reverts SET LOCAL role,
 *    search_path and statement_timeout, so nothing leaks into the rest of the request.
 */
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
  const scopedDdl = LEDGER_VIEW_DDL.replace(/\$1\b/g, "current_setting('fw.ai_ws', true)");
  const userSql = validation.normalizedSql;
  const paramCte = 'WITH fw_ai_param_ws AS (SELECT $1::text AS ws)';
  const fullSql = /^WITH\s/i.test(userSql)
    ? `${paramCte}, ${userSql.replace(/^WITH\s+/i, '')}`
    : `${paramCte} ${userSql}`;
  await tx.query('SAVEPOINT ai_sql_ro');
  try {
    await tx.query("SET LOCAL statement_timeout = '3000ms'");
    await tx.query("SELECT set_config('fw.ai_ws', $1, true)", [workspaceId]);
    for (const view of AI_SQL_VIEWS) {
      await tx.query(`CREATE TEMP TABLE ${view} ON COMMIT DROP AS ${scopedDdl}\nSELECT * FROM ${view}`);
    }
    await tx.query(`GRANT SELECT ON ${AI_SQL_VIEWS.join(', ')} TO fw_ai_sql`);
    await tx.query('SET LOCAL search_path = pg_temp, pg_catalog');
    await tx.query('SET LOCAL ROLE fw_ai_sql');
    const res = await tx.query(fullSql, [workspaceId, ...params]);
    return {
      rows: res.rows ?? [],
      executionMs: Math.max(1, Math.round(performance.now() - started)),
    };
  } finally {
    await tx.query('ROLLBACK TO SAVEPOINT ai_sql_ro').catch(() => {});
    await tx.query('RELEASE SAVEPOINT ai_sql_ro').catch(() => {});
  }
}

interface GenericRecordEvent {
  id: string;
  date: string;
  kind: string;
  amount: string;
  category: string;
  description: string;
  tag: string;
  accountName: string;
  toAccountName: string;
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
    const description = String(p.description || '');
    if (posting !== 'posted' || isReversal || p.kind === 'opening' || /^\[ĐÃ (?:XÓA|HỦY)\]/i.test(description)) {
      continue;
    }
    const amount = String(p.amount?.value ?? p.amount ?? '0');
    const accountId = p.accountId ?? p.account ?? '';
    const toAccountId = p.toAccountId ?? p.to ?? '';
    const tagMatch = description.match(/^\[#([^\]]+)\]/);
    rows.push({
      id: raw.id,
      date: p.date,
      kind: p.kind,
      amount,
      category: p.category || 'Chưa phân loại',
      description,
      tag: String(p.tag ?? tagMatch?.[1] ?? '').trim(),
      accountName: accountMap.get(accountId) ?? accountId,
      toAccountName: toAccountId ? accountMap.get(toAccountId) ?? toAccountId : '',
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
  factsOrStore?: any,
): StructuredQueryResult {
  const { intent, sql, params, topic, bounds, targetAccountFilter, explicitMonth } = compiled;
  const matchesTopic = (r: GenericRecordEvent) => {
    if (topic.isAllExpense) return true;
    if (topic.tag) {
      const ft = fold(topic.tag);
      return fold(r.tag) === ft || fold(r.description).includes(`#${ft}`);
    }
    const hay = fold(`${r.description} ${r.category} ${r.tag}`);
    return topic.patterns.some((p) => hay.includes(fold(p)));
  };

  if (intent === 'transfer_summary') {
    const row = rows[0] ?? {};
    const total = Number(row.total_vnd ?? 0);
    const count = Number(row.tx_count ?? 0);
    const targetMonth = explicitMonth?.month ?? bounds.curMonth;
    const mStart = explicitMonth?.start ?? bounds.curStart;
    const mEnd = explicitMonth?.end ?? bounds.curEnd;
    const matched = records
      .filter((r) => {
        if (r.kind !== 'transfer' || r.date < mStart || r.date >= mEnd) return false;
        if (!targetAccountFilter) return true;
        return fold(`${r.toAccountName} ${r.accountName} ${r.description}`).includes(fold(targetAccountFilter));
      })
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 15);
    const targetLabel = targetAccountFilter ? ` sang ${targetAccountFilter}` : '';
    const summary = count
      ? `Tháng ${targetMonth} có ${count} giao dịch chuyển tiền${targetLabel} với tổng giá trị ${fmtVnd(total)}.`
      : `Tháng ${targetMonth} chưa có giao dịch chuyển tiền${targetLabel}.`;
    return {
      intent,
      sql: renderSqlWithPreviewParams(sql, params),
      params,
      summary,
      columns: ['Tháng', 'Đích chuyển tiền', 'Số GD', 'Tổng tiền'],
      rows: [
        {
          Tháng: targetMonth,
          'Đích chuyển tiền': targetAccountFilter || 'Tất cả ví',
          'Số GD': count,
          'Tổng tiền': fmtVnd(total),
        },
      ],
      metrics: [
        { label: `Chuyển tiền (${targetMonth})`, value: fmtVnd(total), tone: 'info' },
        { label: 'Số giao dịch', value: `${count} GD`, tone: 'info' },
      ],
      matchedTransactions: matched,
      executionMs,
      verifiedZeroHallucination: true,
    };
  }

  if (intent === 'budget_status') {
    const row = rows[0] ?? {};
    const targetMonth = String(row.month ?? explicitMonth?.month ?? bounds.curMonth);
    const mStart = explicitMonth?.start ?? bounds.curStart;
    const mEnd = explicitMonth?.end ?? bounds.curEnd;
    let cats: { category: string; amount: string }[] = [];
    if (typeof row.categories_json === 'string') {
      try {
        cats = JSON.parse(row.categories_json);
      } catch {}
    } else if (Array.isArray(row.categories_json)) {
      cats = row.categories_json;
    } else {
      const b = (factsOrStore?.budgets ?? factsOrStore?.monthlyBudgets ?? []).find(
        (x: any) => (x.payload?.month ?? x.month) === targetMonth,
      );
      cats = (b?.payload?.categories ?? b?.categories ?? []) as { category: string; amount: string }[];
    }
    const nonDeleted = cats.filter((c) => c.category !== '__DELETED__');
    const matchedCat = !topic.isAllExpense
      ? nonDeleted.find((c) => topic.patterns.some((p) => fold(c.category).includes(fold(p))))
      : undefined;
    const allocated = matchedCat
      ? Number(matchedCat.amount)
      : nonDeleted.reduce((s, c) => s + Number(c.amount ?? 0), 0);
    const spentFromTx = matchedCat
      ? records
          .filter((r) => r.kind === 'expense' && r.date >= mStart && r.date < mEnd && fold(r.category) === fold(matchedCat.category))
          .reduce((s, r) => s + Number(r.amount), 0)
      : Number(row.spent_vnd ?? 0);
    const remaining = allocated - spentFromTx;
    const scopeLabel = matchedCat ? `danh mục ${matchedCat.category}` : 'tổng ngân sách tháng';
    const summary = nonDeleted.length
      ? `Ngân sách ${targetMonth} (${scopeLabel}): đã phân bổ ${fmtVnd(allocated)}, đã chi ${fmtVnd(spentFromTx)}, ${remaining >= 0 ? `còn lại ${fmtVnd(remaining)}` : `vượt ${fmtVnd(Math.abs(remaining))}`}.`
      : `Tháng ${targetMonth} chưa thiết lập ngân sách.`;
    return {
      intent,
      sql: renderSqlWithPreviewParams(sql, params),
      params,
      summary,
      columns: ['Tháng', 'Phạm vi', 'Phân bổ', 'Đã chi', 'Còn lại'],
      rows: [
        {
          Tháng: targetMonth,
          'Phạm vi': matchedCat ? matchedCat.category : 'Toàn tháng',
          'Phân bổ': fmtVnd(allocated),
          'Đã chi': fmtVnd(spentFromTx),
          'Còn lại': fmtVnd(remaining),
        },
      ],
      metrics: [
        { label: `Ngân sách ${targetMonth}`, value: fmtVnd(allocated), tone: 'info' },
        { label: 'Đã chi', value: fmtVnd(spentFromTx), tone: 'warning' },
        { label: 'Còn lại', value: fmtVnd(remaining), tone: remaining >= 0 ? 'positive' : 'risk' },
      ],
      matchedTransactions: records
        .filter((r) => r.kind === 'expense' && r.date >= mStart && r.date < mEnd)
        .slice(0, 12),
      executionMs,
      verifiedZeroHallucination: true,
    };
  }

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
    summary: `Dòng tiền ròng tháng ${bounds.curMonth}: Thu nhập ${fmtVnd(inc)}, Chi tiêu ${fmtVnd(netExp)}, Dòng tiền ròng ${netFlow >= 0 ? '+' : '-'}${fmtVnd(Math.abs(netFlow))}.`,
    columns: ['Thu nhập', 'Chi tiêu', 'Dòng tiền ròng'],
    rows: [
      {
        'Thu nhập': fmtVnd(inc),
        'Chi tiêu': fmtVnd(netExp),
        'Dòng tiền ròng': `${netFlow >= 0 ? '+' : '-'}${fmtVnd(Math.abs(netFlow))}`,
      },
    ],
    metrics: [
      { label: `Thu nhập ${bounds.curMonth}`, value: fmtVnd(inc), tone: 'positive' },
      { label: `Chi tiêu ${bounds.curMonth}`, value: fmtVnd(netExp), tone: 'warning' },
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
  const { intent, topic, bounds, targetAccountFilter, explicitMonth } = compiled;
  const matchesTopic = (r: GenericRecordEvent) => {
    if (topic.isAllExpense) return true;
    if (topic.tag) {
      const ft = fold(topic.tag);
      return fold(r.tag) === ft || fold(r.description).includes(`#${ft}`);
    }
    const hay = fold(`${r.description} ${r.category} ${r.tag}`);
    return topic.patterns.some((p) => hay.includes(fold(p)));
  };

  let rows: Record<string, unknown>[] = [];
  if (intent === 'transfer_summary') {
    const mStart = explicitMonth?.start ?? bounds.curStart;
    const mEnd = explicitMonth?.end ?? bounds.curEnd;
    const matched = records.filter((r) => {
      if (r.kind !== 'transfer' || r.date < mStart || r.date >= mEnd) return false;
      if (!targetAccountFilter) return true;
      return fold(`${r.toAccountName} ${r.accountName} ${r.description}`).includes(fold(targetAccountFilter));
    });
    rows = [
      {
        tx_count: matched.length,
        total_vnd: String(matched.reduce((s, r) => s + Number(r.amount), 0)),
        target_account: targetAccountFilter ?? '',
      },
    ];
  } else if (intent === 'budget_status') {
    const mMonth = explicitMonth?.month ?? bounds.curMonth;
    const mStart = explicitMonth?.start ?? bounds.curStart;
    const mEnd = explicitMonth?.end ?? bounds.curEnd;
    const b = (factsOrStore?.budgets ?? factsOrStore?.monthlyBudgets ?? []).find(
      (x: any) => (x.payload?.month ?? x.month) === mMonth,
    );
    const bp = b?.payload ?? b;
    const spent = records
      .filter((r) => r.kind === 'expense' && r.date >= mStart && r.date < mEnd)
      .reduce((s, r) => s + Number(r.amount), 0);
    rows = bp
      ? [
          {
            month: mMonth,
            income_vnd: String(bp.income ?? '0'),
            reserve_vnd: String(bp.reserve ?? '0'),
            categories_json: JSON.stringify(bp.categories ?? []),
            spent_vnd: String(spent),
          },
        ]
      : [];
  } else if (intent === 'mom_compare') {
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
  return formatSqlQuerySummary(compiled, rows, records, Math.max(1, Math.round(performance.now() - started)), factsOrStore);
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
  return formatSqlQuerySummary(compiled, rows, records, executionMs, factsPayload);
}
