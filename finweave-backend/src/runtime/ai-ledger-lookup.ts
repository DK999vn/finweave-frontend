import type { Tx } from './uow.ts';
import {
  executeQueryOnFacts,
  executeScopedLedgerSql,
  runAdHocSqlWithSelfHealing,
  runTextToSqlQuery,
  validateSafeLedgerSql,
  type StructuredQueryResult,
} from './ai-text-to-sql.ts';

const foldVi = (s: string): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

const fmtVnd = (n: number): string => `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;

const fmtVnDate = (iso: string): string => {
  const m = String(iso ?? '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso ?? '').slice(0, 10);
};

function vnTodayAndYesterday(clockIso?: string): { today: string; yesterday: string } {
  const ms = Date.parse(clockIso || '') || Date.now();
  const vnMs = ms + 7 * 3600_000;
  return {
    today: new Date(vnMs).toISOString().slice(0, 10),
    yesterday: new Date(vnMs - 86_400_000).toISOString().slice(0, 10),
  };
}

export interface RecentLedgerTxItem {
  id: string;
  date: string;
  kind: string;
  amountVnd: number;
  category: string;
  description: string;
  accountName: string;
}

export async function listRecentLedgerTransactions(params: {
  tx?: Tx | null;
  workspaceId: string;
  factsPayload: any;
  limit?: number;
  dateFrom?: string;
  dateTo?: string;
  keyword?: string;
}): Promise<RecentLedgerTxItem[]> {
  const safeLimit = Math.max(1, Math.min(25, Math.round(params.limit ?? 10)));
  if (params.tx && params.workspaceId) {
    const conds: string[] = [];
    const sqlParams: unknown[] = [];
    if (params.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(params.dateFrom)) {
      sqlParams.push(params.dateFrom);
      conds.push(`date >= $${sqlParams.length + 1}::date`);
    }
    if (params.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(params.dateTo)) {
      sqlParams.push(params.dateTo);
      conds.push(`date <= $${sqlParams.length + 1}::date`);
    }
    if (params.keyword?.trim()) {
      sqlParams.push(`%${params.keyword.trim()}%`);
      const p = `$${sqlParams.length + 1}`;
      conds.push(`(description ILIKE ${p} OR category ILIKE ${p})`);
    }
    sqlParams.push(safeLimit);
    const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const sql = `SELECT id, to_char(date, 'YYYY-MM-DD') AS date, kind, amount_vnd::text AS amount_vnd, category, description, account_name FROM ledger_transactions ${whereClause} ORDER BY date DESC, id DESC LIMIT $${sqlParams.length + 1}`;
    const res = await executeScopedLedgerSql(params.tx, params.workspaceId, sql, sqlParams);
    return res.rows.map((r) => ({
      id: String(r.id ?? ''),
      date: String(r.date ?? '').slice(0, 10),
      kind: String(r.kind ?? 'expense'),
      amountVnd: Math.round(Number(String(r.amount_vnd ?? '0').replace(/[^\d-]/g, '') || '0')),
      category: String(r.category ?? 'Chưa phân loại'),
      description: String(r.description ?? ''),
      accountName: String(r.account_name ?? ''),
    }));
  }

  const accNames = new Map<string, string>();
  for (const a of params.factsPayload?.accounts ?? []) {
    accNames.set(String(a.id), String(a.payload?.name ?? a.name ?? a.id));
  }
  const kwFold = params.keyword ? foldVi(params.keyword) : '';
  const clean = (params.factsPayload?.events ?? [])
    .filter((e: any) => {
      const p = e.payload ?? e;
      if (p.kind === 'opening' || p.reversalOf || e.reversal || p.posting === 'reversed') return false;
      const d = String(p.date ?? '').slice(0, 10);
      if (params.dateFrom && d < params.dateFrom) return false;
      if (params.dateTo && d > params.dateTo) return false;
      if (kwFold) {
        const hay = foldVi(`${p.description ?? ''} ${p.category ?? ''}`);
        if (!hay.includes(kwFold)) return false;
      }
      return true;
    })
    .map((e: any) => {
      const p = e.payload ?? e;
      return {
        id: String(e.id),
        date: String(p.date ?? '').slice(0, 10),
        kind: String(p.kind ?? 'expense'),
        amountVnd: Math.round(Number(p.amount?.value ?? p.amount ?? 0)),
        category: String(p.category ?? 'Chưa phân loại'),
        description: String(p.description ?? ''),
        accountName: accNames.get(String(p.accountId ?? p.account ?? '')) ?? String(p.accountId ?? ''),
      };
    })
    .sort((a: RecentLedgerTxItem, b: RecentLedgerTxItem) => b.date.localeCompare(a.date));
  return clean.slice(0, safeLimit);
}

export type MatchEventResult =
  | { status: 'matched'; event: any }
  | { status: 'ambiguous'; candidates: any[]; prompt: string }
  | { status: 'not_found'; prompt: string };

const STOP_WORDS = new Set([
  'xoa', 'huy', 'bo', 'hoan', 'tac', 'dao', 'but', 'toan', 'sua', 'doi', 'thanh', 'vua', 'moi', 'ghi', 'luc',
  'nay', 'sang', 'trua', 'chieu', 'toi', 'hom', 'qua', 'giup', 'minh', 'voi', 'giao', 'dich', 'khoan', 'di', 'lai',
  'cai', 'danh', 'muc', 'cap', 'nhat', 'chinh', 'delete', 'undo', 'remove', 'roi', 'gan', 'nhat', 'tao', 'them', 'nhap',
]);

function extractLookupAmountVnd(text: string): number | null {
  const m = String(text ?? '').match(/(\d+(?:[.,]\d+)?)\s*(tỷ|tỉ|triệu|tr|củ|k|nghìn|ngàn)\b/i);
  if (!m) return null;
  const num = Number(m[1].replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return null;
  const u = m[2].toLowerCase();
  const mul = u.startsWith('t') && !u.startsWith('tr') ? 1_000_000_000 : u === 'tr' || u === 'triệu' || u === 'củ' ? 1_000_000 : 1_000;
  return Math.round(num * mul);
}

export function findMatchingEventDetailed(
  factsPayload: any,
  queryOrId: string,
  opts: {
    date?: string | null;
    amountVnd?: number | null;
    targetCategory?: string | null;
    clockIso?: string;
    action?: 'update' | 'delete';
  } = {},
): MatchEventResult {
  const events = (factsPayload?.events ?? []).filter((e: any) => {
    const p = e.payload ?? e;
    return p.kind !== 'opening' && !p.reversalOf && !e.reversal && p.posting !== 'reversed';
  });
  const byId = events.find((e: any) => e.id === queryOrId);
  if (byId) return { status: 'matched', event: byId };

  const q = foldVi(queryOrId);
  const { today, yesterday } = vnTodayAndYesterday(opts.clockIso);
  const explicitDateMatch = queryOrId.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  let targetDate: string | null = opts.date && /^\d{4}-\d{2}-\d{2}$/.test(opts.date) ? opts.date : explicitDateMatch?.[1] ?? null;
  if (!targetDate) {
    if (/\b(?:hom nay|sang nay|trua nay|chieu nay|toi nay)\b/.test(q)) targetDate = today;
    else if (/\bhom qua\b/.test(q)) targetDate = yesterday;
  }

  let pool = events;
  if (targetDate) {
    pool = pool.filter((e: any) => String((e.payload ?? e).date ?? '').slice(0, 10) === targetDate);
    if (pool.length === 0) {
      return {
        status: 'not_found',
        prompt: `Ngày ${fmtVnDate(targetDate)} chưa có giao dịch phù hợp đã ghi trong sổ (nếu là thẻ đề xuất chưa bấm Xác nhận thì khoản đó chưa vào sổ). Bạn muốn chọn giao dịch khác hay ghi mới?`,
      };
    }
  }

  if (opts.action === 'update' && opts.targetCategory) {
    const targetCatFold = foldVi(opts.targetCategory);
    const nonSameCat = pool.filter((e: any) => foldVi(String((e.payload ?? e).category ?? '')) !== targetCatFold);
    if (pool.length > 0 && nonSameCat.length === 0 && !opts.amountVnd) {
      return {
        status: 'not_found',
        prompt: `Các giao dịch khớp đều đã thuộc danh mục "${opts.targetCategory}" rồi. Bạn muốn đổi giao dịch cụ thể nào?`,
      };
    }
    if (nonSameCat.length > 0) pool = nonSameCat;
  }

  const newestFirst = [...pool].reverse().sort((a: any, b: any) => {
    const da = String((a.payload ?? a).date ?? '');
    const db = String((b.payload ?? b).date ?? '');
    return db.localeCompare(da);
  });

  const targetCatTokens = new Set(foldVi(opts.targetCategory ?? '').split(/\s+/).filter(Boolean));
  const terms = q
    .replace(/\d+(?:[.,]\d+)?\s*(?:ty|ti|trieu|tr|cu|k|nghin|ngan|d|vnd)?/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t) && !targetCatTokens.has(t));
  const targetAmt = opts.amountVnd && opts.amountVnd > 0 ? opts.amountVnd : extractLookupAmountVnd(queryOrId);
  const asksRecent = /\b(?:vua roi|(?:vua|moi) (?:ghi|tao|them|nhap)|gan day|moi nhat|luc nay)\b/.test(q);

  if (asksRecent && terms.length === 0 && !targetAmt) {
    const todayTx = newestFirst.filter((e: any) => String((e.payload ?? e).date ?? '').slice(0, 10) === today);
    if (todayTx.length === 1) return { status: 'matched', event: todayTx[0] };
    if (todayTx.length > 1) return { status: 'matched', event: todayTx[0] };
    const topList = newestFirst
      .slice(0, 4)
      .map((e: any) => {
        const p = e.payload ?? e;
        return `• ${p.description || p.category} — ${fmtVnd(Number(p.amount?.value ?? p.amount ?? 0))} (${fmtVnDate(p.date)})`;
      })
      .join('\n');
    return {
      status: 'ambiguous',
      candidates: newestFirst.slice(0, 4),
      prompt: topList
        ? `Hôm nay chưa có giao dịch vừa ghi nào. Bạn muốn chọn giao dịch gần đây nào sau đây?\n${topList}`
        : 'Hiện chưa tìm thấy giao dịch phù hợp trong sổ.',
    };
  }

  const scored = newestFirst.map((ev: any) => {
    const p = ev.payload ?? ev;
    const hay = foldVi(`${ev.id} ${p.description ?? ''} ${p.category ?? ''} ${p.date ?? ''}`);
    let score = 0;
    let kwHits = 0;
    for (const term of terms) {
      if (hay.includes(term) || ((term === 'cafe' || term === 'coffee') && hay.includes('ca phe'))) {
        score += 2;
        kwHits += 1;
      }
    }
    const evAmt = Math.round(Number(p.amount?.value ?? p.amount ?? 0));
    if (targetAmt !== null && targetAmt > 0) {
      if (evAmt === targetAmt) score += 4;
      else score -= 5;
    }
    if (targetDate && String(p.date ?? '').slice(0, 10) === targetDate) score += 1;
    return { ev, score, kwHits, date: String(p.date ?? '').slice(0, 10), evAmt };
  });

  scored.sort((a, b) => b.score - a.score || b.date.localeCompare(a.date));
  const best = scored[0];
  if (!best || best.score <= 0 || (terms.length > 0 && best.kwHits === 0 && !targetAmt)) {
    return {
      status: 'not_found',
      prompt: 'Chưa tìm thấy giao dịch khớp trong sổ (nếu là thẻ đề xuất chưa bấm Xác nhận thì khoản đó chưa vào sổ). Bạn nêu rõ tên, ngày hoặc số tiền giao dịch giúp mình nhé.',
    };
  }

  const tied = scored.filter((s) => s.score === best.score && s.ev.id !== best.ev.id);
  if (tied.length > 0 && best.date !== today) {
    const cands = [best, ...tied].slice(0, 4);
    const listText = cands
      .map((c) => {
        const p = c.ev.payload ?? c.ev;
        return `• ${p.description || p.category} — ${fmtVnd(c.evAmt)} (${fmtVnDate(c.date)})`;
      })
      .join('\n');
    return {
      status: 'ambiguous',
      candidates: cands.map((c) => c.ev),
      prompt: `Có ${cands.length} giao dịch cùng khớp thông tin, bạn muốn chọn khoản nào?\n${listText}`,
    };
  }

  return { status: 'matched', event: best.ev };
}

export async function executeReActLedgerQueryTool(params: {
  tx?: Tx | null;
  workspaceId: string;
  factsPayload: any;
  clockIso: string;
  subQ: string;
  explicitSql?: string;
  fetcher?: typeof fetch;
}): Promise<{
  sqlResult: StructuredQueryResult;
  adhocRows?: Record<string, unknown>[];
  summary: string;
}> {
  const directSql = params.explicitSql?.trim() || (/^\s*select\b/i.test(params.subQ) ? params.subQ.trim() : '');
  let sqlResult = params.tx
    ? await runTextToSqlQuery(params.tx, params.workspaceId, params.factsPayload, params.subQ, params.clockIso)
    : executeQueryOnFacts(params.factsPayload, params.subQ, params.clockIso);

  if (params.tx && directSql) {
    const v = validateSafeLedgerSql(directSql);
    if (v.valid) {
      try {
        const r = await executeScopedLedgerSql(params.tx, params.workspaceId, v.normalizedSql, []);
        sqlResult = { ...sqlResult, intent: 'adhoc_sql', sql: v.normalizedSql, executionMs: r.executionMs };
        return { sqlResult, adhocRows: r.rows, summary: `Tìm thấy ${r.rows.length} dòng dữ liệu theo truy vấn sổ cái.` };
      } catch {}
    }
  }
  if (
    params.tx &&
    sqlResult.intent === 'cashflow_summary' &&
    !/\b(?:dong\s*tien|thu\s*nhap|tong\s*chi|cashflow)\b/i.test(foldVi(params.subQ))
  ) {
    const healed = await runAdHocSqlWithSelfHealing(params.tx, params.workspaceId, params.subQ, params.clockIso, params.fetcher);
    if (healed) {
      sqlResult = { ...sqlResult, intent: 'adhoc_sql', sql: healed.sql, executionMs: healed.executionMs };
      return { sqlResult, adhocRows: healed.rows, summary: `Tìm thấy ${healed.rows.length} dòng dữ liệu.` };
    }
  }
  return { sqlResult, summary: sqlResult.summary };
}
