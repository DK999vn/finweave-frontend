import type { Store } from './model';
import type { AiAgentResponse } from '../services/ai-agent';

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

const fold = (s: string): string =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const fmtVnd = (n: bigint | number): string =>
  `${new Intl.NumberFormat('vi-VN').format(typeof n === 'bigint' ? n : Math.round(n))} ₫`;

const ANALYTICS_RE =
  /\b(?:phan bo|co cau|bieu do|xu huong|theo danh muc|theo tai khoan|theo cua hang|top \d+|nhom chi nao|tien di dau|so sanh chi)\b/u;

export function tryBuildMockAnalyticsResponse(question: string, store: Store, clockIso: string): AiAgentResponse | null {
  const f = fold(question);
  if (!ANALYTICS_RE.test(f)) return null;
  if (/\b(?:du bao|chay tui|mua noi|tai nghe|laptop|iphone|vi uy quyen|lap ke hoach)\b/u.test(f)) return null;

  const curMonth = clockIso.slice(0, 7);
  const y = Number(curMonth.slice(0, 4));
  const m = Number(curMonth.slice(5, 7));
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  const prevMonth = `${py}-${String(pm).padStart(2, '0')}`;

  const accMap = new Map(store.accounts.map((a) => [a.id, a.name]));
  const validExp = store.events.filter((e) => e.posting === 'posted' && e.kind === 'expense' && !e.reversal);
  const curRows = validExp.filter((e) => e.date.startsWith(curMonth));
  const prevRows = validExp.filter((e) => e.date.startsWith(prevMonth));

  const byAcc = /\b(?:theo tai khoan|tai khoan nao)\b/u.test(f);
  const byMerch = /\b(?:theo cua hang|cua hang)\b/u.test(f);
  const groupFn = (rows: typeof curRows) => {
    const g = new Map<string, bigint>();
    for (const r of rows) {
      const k = byAcc ? (accMap.get(r.account) ?? r.account) : byMerch ? (r.description.split(/[·,-]/)[0]?.trim() || r.category) : r.category;
      g.set(k, (g.get(k) ?? 0n) + BigInt(r.amount || '0'));
    }
    return g;
  };
  const cg = groupFn(curRows);
  const pg = groupFn(prevRows);
  const totalCur = curRows.reduce((s, r) => s + BigInt(r.amount || '0'), 0n);
  const totalPrev = prevRows.reduce((s, r) => s + BigInt(r.amount || '0'), 0n);
  const pct = (c: bigint, p: bigint) =>
    p > 0n ? `${c >= p ? '+' : ''}${(Number(((c - p) * 1000n) / p) / 10).toFixed(1).replace('.', ',')}%` : c > 0n ? 'Mới' : '0%';

  const series: AnalyticsBarPoint[] = [...cg.entries()]
    .sort((a, b) => (b[1] > a[1] ? 1 : -1))
    .slice(0, 8)
    .map(([label, amt]) => ({
      label,
      amountVnd: Number(amt),
      previousAmountVnd: Number(pg.get(label) ?? 0n),
      deltaPctText: pct(amt, pg.get(label) ?? 0n),
      sharePctText: `${(totalCur > 0n ? Number((amt * 1000n) / totalCur) / 10 : 0).toFixed(1).replace('.', ',')}%`,
    }));

  const deltaText = pct(totalCur, totalPrev);
  const title = `Phân bổ chi tiêu tháng ${m}/${y}`;
  const chart: AnalyticsChartPayload = {
    chartType: /\bxu huong|so sanh\b/u.test(f) ? 'trend' : 'bar',
    title,
    periodLabel: `tháng ${m}/${y}`,
    previousPeriodLabel: `tháng ${pm}/${py}`,
    totalVnd: Number(totalCur),
    previousTotalVnd: Number(totalPrev),
    deltaPctText: deltaText,
    series,
    tableHeaders: ['Nhóm', `Tháng ${m}/${y}`, `Tháng ${pm}/${py}`, 'Tỷ trọng', 'Thay đổi'],
    tableRows: series.map((s) => [s.label, fmtVnd(s.amountVnd), fmtVnd(s.previousAmountVnd ?? 0), s.sharePctText ?? '—', s.deltaPctText ?? '—']),
  };

  return {
    mode: 'text_to_sql',
    turnId: `ana-mock-${Date.now()}`,
    conclusion: title,
    narrative: curRows.length
      ? `Tổng chi sinh hoạt tháng ${m}/${y} là ${fmtVnd(totalCur)} (${curRows.length} giao dịch), ${deltaText} so với tháng ${pm}/${py} (${fmtVnd(totalPrev)}). Đã loại trừ chuyển khoản nội bộ và mua đầu tư.`
      : `Tháng ${m}/${y} chưa có giao dịch chi sinh hoạt nào khớp.`,
    model: 'ledger-analytics-deterministic-v1',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: ['ledger_analytics_aggregator', 'chart_builder'],
    toolCalls: [],
    suggestedFollowUps: ['Xem giao dịch chi tiết'],
    analyticsChart: chart,
  };
}
