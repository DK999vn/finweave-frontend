import type { Tx } from './uow.ts';
import type { AiAgentResponse } from './ai-function-calling.ts';
import { executeScopedLedgerSql, extractTopicFilter } from './ai-text-to-sql.ts';
import { parseRelativePeriodVn, selectEvidenceCard, verifyNarrativeNumbers, type EvidenceCardPayload } from './ai-qa-engine.ts';

export interface AnalyticsBarPoint {
  label: string;
  amountVnd: number;
  previousAmountVnd?: number;
  deltaPctText?: string;
  sharePctText?: string;
}

export interface AnalyticsChartPayload {
  chartType: 'bar' | 'trend';
  title: string;
  periodLabel: string;
  previousPeriodLabel?: string;
  totalVnd: number;
  previousTotalVnd?: number;
  deltaPctText?: string;
  series: AnalyticsBarPoint[];
  tableHeaders: string[];
  tableRows: string[][];
  isForecastRange?: boolean;
  assumptionNote?: string;
}

export interface ChatAnalyticsResponse extends AiAgentResponse {
  analyticsChart: AnalyticsChartPayload;
  evidenceCard: EvidenceCardPayload;
}

const fold = (s: string): string =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const fmtVnd = (n: bigint | number): string =>
  `${new Intl.NumberFormat('vi-VN').format(typeof n === 'bigint' ? n : Math.round(n))} ₫`;

function prevPeriod(startIso: string, endIso: string): { label: string; start: string; end: string } {
  const sMs = Date.parse(`${startIso}T00:00:00Z`);
  const eMs = Date.parse(`${endIso}T00:00:00Z`);
  const days = Math.max(1, Math.round((eMs - sMs) / 86_400_000) + 1);
  if (startIso.endsWith('-01') && days >= 28 && days <= 31) {
    const y = Number(startIso.slice(0, 4));
    const m = Number(startIso.slice(5, 7));
    const py = m === 1 ? y - 1 : y;
    const pm = m === 1 ? 12 : m - 1;
    const pEnd = new Date(Date.UTC(py, pm, 0)).toISOString().slice(0, 10);
    return { label: `tháng ${pm}/${py}`, start: `${py}-${String(pm).padStart(2, '0')}-01`, end: pEnd };
  }
  const pEnd = new Date(sMs - 86_400_000).toISOString().slice(0, 10);
  const pStart = new Date(sMs - days * 86_400_000).toISOString().slice(0, 10);
  return { label: 'kỳ trước', start: pStart, end: pEnd };
}

function pctChangeText(cur: bigint, prev: bigint): string {
  if (prev <= 0n) return cur > 0n ? 'Mới phát sinh' : '0%';
  const tenths = Number(((cur - prev) * 1000n) / prev) / 10;
  const sign = tenths > 0 ? '+' : '';
  return `${sign}${tenths.toFixed(1).replace('.', ',')}%`;
}

interface CleanTxRow {
  id: string;
  date: string;
  kind: string;
  amount: bigint;
  category: string;
  description: string;
  accountName: string;
}

function extractCleanExpenseRowsFromFacts(factsPayload: any): CleanTxRow[] {
  const accounts = new Map<string, string>();
  for (const a of Array.isArray(factsPayload?.accounts) ? factsPayload.accounts : []) {
    accounts.set(String(a?.id ?? ''), String(a?.payload?.name ?? a?.name ?? a?.id ?? 'Tài khoản'));
  }
  const rawEvents: any[] = Array.isArray(factsPayload?.events) ? factsPayload.events : [];
  const reversed = new Set<string>();
  for (const e of rawEvents) {
    const p = e?.payload ?? e;
    if (p?.reversalOf) reversed.add(String(p.reversalOf));
  }
  const out: CleanTxRow[] = [];
  for (const e of rawEvents) {
    const p = e?.payload ?? e;
    const id = String(e?.id ?? p?.id ?? '');
    if (!p || p.posting !== 'posted') continue;
    if (p.reversalOf || (id && reversed.has(id))) continue;
    if (String(p.kind) !== 'expense') continue;
    const amt = BigInt(String(p.amount?.value ?? p.amount ?? '0').replace(/[^\d]/g, '') || '0');
    if (amt <= 0n) continue;
    out.push({
      id,
      date: String(p.date || '').slice(0, 10),
      kind: 'expense',
      amount: amt,
      category: String(p.category || 'Chưa phân loại'),
      description: String(p.description || ''),
      accountName: accounts.get(String(p.accountId || '')) ?? String(p.accountId || 'Tài khoản'),
    });
  }
  return out;
}

async function loadExpenseRows(
  tx: Tx | null | undefined,
  workspaceId: string,
  factsPayload: any,
  startIso: string,
  endIso: string,
): Promise<CleanTxRow[]> {
  if (tx && workspaceId) {
    const sql =
      `SELECT id, date::text AS date, kind, amount_vnd::text AS amount_vnd, category, description, account_name ` +
      `FROM ledger_transactions WHERE kind = 'expense' AND date >= $2::date AND date <= $3::date`;
    const r = await executeScopedLedgerSql(tx, workspaceId, sql, [startIso, endIso]);
    return r.rows.map((row) => ({
      id: String(row.id ?? ''),
      date: String(row.date ?? '').slice(0, 10),
      kind: 'expense',
      amount: BigInt(String(row.amount_vnd ?? '0').replace(/[^\d]/g, '') || '0'),
      category: String(row.category ?? 'Chưa phân loại'),
      description: String(row.description ?? ''),
      accountName: String(row.account_name ?? 'Tài khoản'),
    }));
  }
  return extractCleanExpenseRowsFromFacts(factsPayload).filter((r) => r.date >= startIso && r.date <= endIso);
}

const ANALYTICS_TRIGGER_RE =
  /\b(?:phan bo|co cau|bieu do|xu huong|theo danh muc|theo tai khoan|theo cua hang|top \d+|nhom chi nao|chi tieu.*thang truoc|tang bao nhieu|giam bao nhieu|tang hay giam|giam hay tang|tien di dau)\b|#[a-z0-9_-]+/u;
const ANALYTICS_LEDGER_COMPARE_RE =
  /\b(?:chi tieu|chi|thu|an uong|ca phe|di lai|hoa don|mua sam|ngan sach|thang nay|thang truoc|thang\s*\d|tuan nay|tuan truoc|quy nay|nam nay|danh muc|tai khoan|vi|cua hang|dong tien|tien)\b|#[a-z0-9_-]+/u;
const PRODUCT_COMPARE_BLOCK_RE =
  /\b(?:airpods|galaxy|buds|pixel|sony|wf-|wh-|iphone|macbook|ipad|xe\s+(?:vision|lead|sh|may|air)|goi\s+cuoc|viettel|vinaphone|mobifone|san\s+pham|dien\s+thoai|tai\s+nghe|laptop)\b/u;

export async function tryHandleChatAnalytics(params: {
  tx?: Tx | null;
  workspaceId: string;
  clockIso: string;
  question: string;
  factsPayload: any;
  hasEditStep?: boolean;
}): Promise<ChatAnalyticsResponse | null> {
  if (params.hasEditStep) return null;
  const f = fold(params.question);
  const isStrongTrigger = ANALYTICS_TRIGGER_RE.test(f);
  const isLedgerCompare = /\bso sanh\b/u.test(f) && ANALYTICS_LEDGER_COMPARE_RE.test(f) && !PRODUCT_COMPARE_BLOCK_RE.test(f);
  if (!isStrongTrigger && !isLedgerCompare) return null;
  if (/\b(?:du bao|chay tui|mua noi|tai nghe|laptop|iphone|vi uy quyen|lap ke hoach|muc tieu)\b/u.test(f)) return null;

  const monthMatches = [...f.matchAll(/\bthang\s*(1[0-2]|0?[1-9])(?:\s*[/-]\s*(\d{4}))?\b/g)];
  let period = parseRelativePeriodVn(params.question, params.clockIso);
  let prev = prevPeriod(period.start, period.end);
  if (monthMatches.length >= 2) {
    const p1 = parseRelativePeriodVn(monthMatches[0][0], params.clockIso);
    const p2 = parseRelativePeriodVn(monthMatches[1][0], params.clockIso);
    if (p1.start >= p2.start) {
      period = p1;
      prev = p2;
    } else {
      period = p2;
      prev = p1;
    }
  }
  const curRows = await loadExpenseRows(params.tx, params.workspaceId, params.factsPayload, period.start, period.end);
  const prevRows = await loadExpenseRows(params.tx, params.workspaceId, params.factsPayload, prev.start, prev.end);

  const byTag = /#([a-z0-9_-]+)/i.exec(params.question);
  const topic = extractTopicFilter(params.question);
  const byAccount = /\b(?:theo tai khoan|tai khoan nao|vi nao)\b/u.test(f);
  const byMerchant = /\b(?:theo cua hang|cua hang nao|quan nao|merchant)\b/u.test(f);
  const isTrend = /\b(?:xu huong|theo ngay|theo tuan|bieu do duong|tang bao nhieu|giam bao nhieu|tang hay giam|giam hay tang|so sanh)\b/u.test(f);

  const matchesTopic = (r: CleanTxRow) => {
    if (topic.isAllExpense) return true;
    const hay = fold(`${r.description} ${r.category}`);
    return topic.patterns.some((p) => hay.includes(fold(p)));
  };
  const filteredCur = curRows.filter(
    (r) => (!byTag || fold(r.description).includes(`#${fold(byTag[1]!)}`)) && matchesTopic(r),
  );
  const filteredPrev = prevRows.filter(
    (r) => (!byTag || fold(r.description).includes(`#${fold(byTag[1]!)}`)) && matchesTopic(r),
  );

  const groupMap = (rows: CleanTxRow[]) => {
    const m = new Map<string, bigint>();
    for (const r of rows) {
      const key = !topic.isAllExpense
        ? topic.label
        : byAccount
          ? r.accountName
          : byMerchant
            ? (r.description.split(/[·,-]/)[0]?.trim() || r.category).slice(0, 32)
            : r.category;
      m.set(key, (m.get(key) ?? 0n) + r.amount);
    }
    return m;
  };

  const curGroups = groupMap(filteredCur);
  const prevGroups = groupMap(filteredPrev);
  const totalCur = filteredCur.reduce((s, r) => s + r.amount, 0n);
  const totalPrev = filteredPrev.reduce((s, r) => s + r.amount, 0n);

  const allKeys = new Set([...curGroups.keys(), ...prevGroups.keys()]);
  const sortedKeys = [...allKeys]
    .map((label) => [label, curGroups.get(label) ?? 0n] as const)
    .sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0))
    .slice(0, 8);
  const series: AnalyticsBarPoint[] = sortedKeys.map(([label, amt]) => {
    const pAmt = prevGroups.get(label) ?? 0n;
    const shareTenths = totalCur > 0n ? Number((amt * 1000n) / totalCur) / 10 : 0;
    return {
      label,
      amountVnd: Number(amt),
      previousAmountVnd: Number(pAmt),
      deltaPctText: pctChangeText(amt, pAmt),
      sharePctText: `${shareTenths.toFixed(1).replace('.', ',')}%`,
    };
  });

  const deltaText = pctChangeText(totalCur, totalPrev);
  const topicSuffix = !topic.isAllExpense ? ` (${topic.label})` : '';
  const title = isTrend ? `So sánh chi tiêu${topicSuffix} ${period.label} và ${prev.label}` : `Phân bổ chi tiêu${topicSuffix} ${period.label}`;
  const summaryLine =
    filteredCur.length === 0 && filteredPrev.length === 0
      ? `Trong ${period.label} và ${prev.label}, chưa có giao dịch chi${topicSuffix} nào khớp (đã loại trừ chuyển khoản nội bộ và mua đầu tư).`
      : `Chi tiêu${topicSuffix} ${period.label} là ${fmtVnd(totalCur)} (${filteredCur.length} giao dịch), ${totalPrev > 0n ? `thay đổi ${deltaText} so với ${prev.label} (${fmtVnd(totalPrev)})` : `chưa có số liệu ${prev.label} để so sánh`}.`;

  const checked = verifyNarrativeNumbers(
    summaryLine,
    [totalCur, totalPrev, BigInt(filteredCur.length), deltaText.replace(/[+%]/g, '')],
    summaryLine,
  );
  const ev = selectEvidenceCard({
    intent: 'personal_data',
    usedTextToSql: true,
    coverageRatio: 1,
    evidenceKey: `ana:${period.start}:${period.end}:${byAccount ? 'acc' : byMerchant ? 'm' : 'cat'}`,
    title,
    lines: [`Nguồn: Sổ cái (${filteredCur.length} giao dịch · loại trừ chuyển khoản nội bộ & đầu tư)`],
  });

  return {
    mode: 'text_to_sql',
    turnId: `ana-${Date.now()}`,
    conclusion: title,
    narrative: checked.text,
    model: 'ledger-analytics-deterministic-v1',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    citations: [{ title: 'Tổng hợp sổ cái FinWeave', url: '/transactions', snippet: `${fmtVnd(totalCur)} · ${deltaText}` }],
    toolsUsed: ['ledger_analytics_aggregator', 'chart_builder'],
    toolCalls: [],
    suggestedFollowUps: ['Xem chi tiết tại Giao dịch', 'So sánh nhóm Ăn uống tháng trước'],
    analyticsChart: {
      chartType: isTrend ? 'trend' : 'bar',
      title,
      periodLabel: period.label,
      previousPeriodLabel: prev.label,
      totalVnd: Number(totalCur),
      previousTotalVnd: Number(totalPrev),
      deltaPctText: deltaText,
      series,
      tableHeaders: ['Nhóm', period.label, prev.label, 'Tỷ trọng', 'Thay đổi'],
      tableRows: series.map((s) => [
        s.label,
        fmtVnd(s.amountVnd),
        fmtVnd(s.previousAmountVnd ?? 0),
        s.sharePctText ?? '—',
        s.deltaPctText ?? '—',
      ]),
    },
    evidenceCard: ev,
  };
}
