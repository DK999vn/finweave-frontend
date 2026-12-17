// Agent v2: thực thi công cụ. Mọi số tiền model nhận là chuỗi "1.234.567 ₫" do code tính (luật 7, 9) và được ghi vào
// `art.amounts` để đối chiếu với câu trả lời cuối. Công cụ ghi chỉ tạo thẻ đề xuất (luật 10).
import { Ajv } from 'ajv';
import type { AnalyticsChartPayload } from '../ai-analytics.ts';
import { moneyText, pctOf, pctText, type ToolArtifacts } from './artifacts.ts';
import { computeAccountBalances, fmtVnd, fmtVnDate, loadBriefingWithProfile } from '../ai-routing-helpers.ts';
import type { ToolCallProposal } from '../ai-function-calling.ts';
import { MAX_SHOPPING_PRODUCTS, simulatePurchaseDecision, tierDisplayLabel, type PaymentPerkRule, type ShoppingDecisionPayload } from '../shopping-decision.ts';
import { resolveShoppingOptions } from '../shopping-search.ts';
import { searchKnowledgeBase } from '../ai-rag.ts';
import { getPrivacyFactsPayload } from '../ai-safety-fallback.ts';
import { goldQuote, stockQuotes } from '../market-data.ts';
import { AGENT_TOOLS } from './tool-specs.ts';
import { filterRows, groupTotals, ledgerRows, previousPeriod, resolvePeriod, totalsOf, type GroupBy, type LedgerRow } from './ledger.ts';
import { proposePlanChange, proposeTransactionChange, proposeTransactionItem, type ProposalOutcome } from './proposals.ts';
import { runCalculator } from './calculators.ts';
import { overviewSections } from './overview.ts';
import { amountOnlyAnswer, guardTxProposal, sameCard } from './guards.ts';
import { moneyFigures } from './verify.ts';

export interface ToolEnv {
  facts: any;
  clockIso: string;
  workspaceId: string;
  question: string;
  perks: PaymentPerkRule[];
  readOnly: boolean;
  allowWebSearch: boolean;
  retailFetcher?: typeof fetch;
  marketProvider?: { goldQuote: typeof goldQuote; stockQuotes: typeof stockQuotes };
  /** Thẻ ghi của lượt trước chưa thấy trong sổ (state.ts pendingCards). */
  pending?: Array<Record<string, unknown>>;
}

const ajv = new Ajv({ strict: false, allErrors: true, coerceTypes: true, removeAdditional: true });
const validators = new Map(AGENT_TOOLS.map((t) => [t.function.name, ajv.compile<any>(t.function.parameters)]));

const KIND_VI: Record<string, string> = { expense: 'chi', income: 'thu', transfer: 'chuyển nội bộ', refund: 'hoàn tiền' };

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`${label}: quá ${ms / 1000}s`)), ms))]);
}

/** Chạy một công cụ. Lỗi tham số trả về cho model dạng {error} để nó tự sửa, không ném ra ngoài. */
export async function runTool(name: string, rawArgs: string, env: ToolEnv, art: ToolArtifacts): Promise<unknown> {
  const validate = validators.get(name);
  if (!validate) return { error: `Không có công cụ ${name}.` };
  let args: any;
  try {
    args = rawArgs?.trim() ? JSON.parse(rawArgs) : {};
  } catch {
    return { error: 'Tham số không phải JSON hợp lệ.' };
  }
  if (!validate(args)) return { error: `Tham số sai: ${ajv.errorsText(validate.errors, { separator: '; ' })}` };
  art.toolsUsed.push(name);
  try {
    switch (name) {
      case 'ledger_metrics':
        return ledgerMetrics(args, env, art);
      case 'ledger_transactions':
        return ledgerTransactions(args, env, art);
      case 'financial_overview': {
        const briefing = await loadBriefingWithProfile(null, env.workspaceId, env.facts, env.clockIso);
        return overviewSections(args.sections, { facts: env.facts, clockIso: env.clockIso, briefing, balances: computeAccountBalances(env.facts, briefing.asOfDate) }, art);
      }
      case 'finance_calculator':
        return runCalculator(args, art);
      case 'evaluate_purchase':
        return evaluatePurchase(args, env, art);
      case 'search_products':
        return await searchProducts(args, env, art);
      case 'search_knowledge':
        return await searchKnowledge(args, art);
      case 'market_prices':
        return await marketPrices(args, env, art);
      case 'propose_transactions':
        if (env.readOnly) return { error: 'Trợ lý AI đang ở chế độ chỉ đọc; không tạo được thẻ ghi.' };
        return { ket_qua: (args.items as any[]).map((it) => txItem(it, env, art)), luu_y: 'CHƯA ghi sổ. Người dùng phải bấm Xác nhận trên thẻ.' };
      case 'propose_transaction_change':
        if (env.readOnly) return { error: 'Trợ lý AI đang ở chế độ chỉ đọc; không tạo được thẻ sửa.' };
        if (env.pending?.length && amountOnlyAnswer(env.question))
          return { ket_qua: { trang_thai: 'lỗi', loi: 'Câu chỉ có số tiền và lượt trước còn thẻ ghi chưa xác nhận: đây là thông tin bổ sung cho thẻ đó. Gọi lại propose_transactions cho khoản đang chờ; không sửa giao dịch đã có trong sổ.' } };
        return { ket_qua: collect(proposeTransactionChange(args, ctxOf(env)), art), luu_y: 'CHƯA sửa sổ. Người dùng phải bấm Xác nhận trên thẻ.' };
      case 'propose_plan_change':
        if (env.readOnly) return { error: 'Trợ lý AI đang ở chế độ chỉ đọc; không tạo được thẻ.' };
        return { ket_qua: collect(proposePlanChange(args, ctxOf(env)), art), luu_y: 'CHƯA lưu. Người dùng phải bấm Xác nhận trên thẻ.' };
      case 'ask_user':
        art.needInput = { code: 'NEED_INPUT', missingFields: args.missing, prompt: String(args.question) };
        art.endTurn = true;
        return { ok: true };
      default:
        return { error: `Không có công cụ ${name}.` };
    }
  } catch (err: any) {
    return { error: `Công cụ ${name} lỗi: ${String(err?.message ?? err).slice(0, 200)}` };
  }
}

const ctxOf = (env: ToolEnv) => ({ facts: env.facts, clockIso: env.clockIso, question: env.question });

function proposalKey(p: ToolCallProposal): string {
  const a = p.args as Record<string, unknown>;
  return [p.name, a.kind, a.amountVnd, a.date, a.accountId, a.toAccountId, a.eventId, a.category, a.month, String(a.description ?? '').toLowerCase()].join('|');
}

/** Một khoản ghi: dựng thẻ rồi qua chốt chặn tất định (guards.ts) trước khi đưa lên màn hình. */
function txItem(it: any, env: ToolEnv, art: ToolArtifacts) {
  const out = proposeTransactionItem(it, ctxOf(env));
  if (out.kind !== 'proposal') return collect(out, art);
  const g = guardTxProposal(out.proposal, { question: env.question, pending: env.pending ?? [], toolAmounts: art.toolAmounts });
  if (g.ok) {
    // Model hay đề xuất cùng một khoản hai lần với mô tả khác nhau. Chỉ giữ nhiều thẻ giống hệt khi người dùng nói số đó từng ấy lần.
    const a = out.proposal.args as Record<string, unknown>;
    const same = art.proposals.filter((p) => p.name === out.proposal.name && sameCard(p.args as Record<string, unknown>, a)).length;
    const said = moneyFigures(env.question).filter((n) => n === Number(a.amountVnd)).length;
    if (same > 0 && same >= Math.max(1, said)) return { trang_thai: 'không tạo lại', ghi_chu: 'Lượt này đã có thẻ giống hệt; không tạo thẻ thứ hai.' };
    return collect(out, art);
  }
  if ('skip' in g) return { trang_thai: 'không tạo lại', ghi_chu: g.note };
  if ('needInput' in g) return collect({ kind: 'need_input', ...g.needInput }, art);
  return { trang_thai: 'lỗi', loi: g.error };
}

function collect(r: ProposalOutcome, art: ToolArtifacts) {
  if (r.kind === 'error') return { trang_thai: 'lỗi', loi: r.error };
  if (r.kind === 'need_input') {
    if (!art.needInput) art.needInput = { code: 'NEED_INPUT', missingFields: r.missingFields, prompt: r.prompt };
    return { trang_thai: 'thiếu thông tin', can_hoi: r.prompt, thieu: r.missingFields };
  }
  const key = proposalKey(r.proposal);
  if (!art.proposals.some((p) => proposalKey(p) === key)) art.proposals.push(r.proposal);
  if (r.goalRoadmap) art.goalRoadmap = r.goalRoadmap;
  const amt = Number((r.proposal.args as any).amountVnd ?? 0);
  if (amt > 0) art.amounts.add(amt);
  for (const i of r.proposal.impactPreview) for (const m of i.value.matchAll(/(\d{1,3}(?:\.\d{3})+) ₫/g)) art.amounts.add(Number(m[1]!.replace(/\./g, '')));
  return { trang_thai: 'đã tạo thẻ chờ xác nhận', the: r.proposal.title, chi_tiet: r.proposal.summary };
}

// ---------- Sổ cái ----------

function filtersOf(a: any) {
  return { kinds: a.kinds, categories: a.categories, accounts: a.accounts, keyword: a.keyword };
}

function changeText(art: ToolArtifacts, cur: number, prev: number): string {
  if (prev === 0) return cur === 0 ? 'không đổi' : `kỳ trước là 0 ₫`;
  const diff = BigInt(cur) - BigInt(prev);
  const pct = pctOf(diff, prev);
  if (diff === 0n) return 'không đổi';
  return `${diff > 0n ? 'tăng' : 'giảm'} ${pctText(Math.abs(pct))} (${diff > 0n ? 'thêm' : 'bớt'} ${moneyText(art, diff > 0n ? diff : -diff)})`;
}

function ledgerMetrics(a: any, env: ToolEnv, art: ToolArtifacts) {
  const period = resolvePeriod(a.period, env.clockIso);
  if ('error' in period) return period;
  const all = ledgerRows(env.facts);
  const f = filterRows(all, period, filtersOf(a));
  if (!f.ok) return { error: f.error };
  const metric: 'expense' | 'income' = a.metric === 'income' ? 'income' : 'expense';
  const groupBy: GroupBy = a.group_by && a.group_by !== 'none' ? a.group_by : a.chart ? 'category' : 'none';
  const totals = totalsOf(f.rows);
  const groups = groupBy !== 'none' ? groupTotals(f.rows, groupBy, metric).slice(0, 15) : [];
  const out: Record<string, unknown> = {
    ky: period.label,
    tong_chi: moneyText(art, totals.expense.vnd),
    tong_thu: moneyText(art, totals.income.vnd),
    chenh_lech_thu_tru_chi: moneyText(art, totals.net.vnd),
    so_giao_dich: totals.count,
  };
  if (f.note) out.ghi_chu = f.note;
  if (groups.length) out.nhom = groups.map((g) => ({ ten: g.group, so_tien: moneyText(art, g.total.vnd), so_giao_dich: g.count, ty_trong: pctText(g.sharePct) }));
  let prev: { label: string; total: number; byGroup: Map<string, number> } | undefined;
  if (a.compare_previous) {
    const pp = previousPeriod(period);
    const pf = filterRows(all, pp, filtersOf(a));
    if (pf.ok) {
      const pt = totalsOf(pf.rows);
      const pg = groupBy !== 'none' ? groupTotals(pf.rows, groupBy, metric) : [];
      prev = { label: pp.label, total: pt[metric].vnd, byGroup: new Map(pg.map((g) => [g.group, g.total.vnd])) };
      out.ky_truoc = {
        ky: pp.label,
        tong_chi: moneyText(art, pt.expense.vnd),
        tong_thu: moneyText(art, pt.income.vnd),
        thay_doi: changeText(art, totals[metric].vnd, pt[metric].vnd),
      };
    }
  }
  if (a.chart && groups.length) art.analyticsChart = chartOf(groups, groupBy, metric, period.label, totals[metric].vnd, prev);
  if (!f.rows.length) out.ghi_chu = f.note ?? 'Không có giao dịch nào khớp trong kỳ này.';
  return out;
}

function chartOf(
  groups: ReturnType<typeof groupTotals>,
  groupBy: GroupBy,
  metric: 'expense' | 'income',
  periodLabel: string,
  totalVnd: number,
  prev?: { label: string; total: number; byGroup: Map<string, number> },
): AnalyticsChartPayload {
  const isTime = groupBy === 'day' || groupBy === 'week' || groupBy === 'month';
  const by = { category: 'danh mục', account: 'tài khoản', day: 'ngày', week: 'tuần', month: 'tháng', none: '' }[groupBy];
  return {
    chartType: isTime ? 'trend' : 'bar',
    title: `${metric === 'income' ? 'Thu nhập' : 'Chi tiêu'} theo ${by}`,
    periodLabel,
    totalVnd,
    ...(prev ? { previousPeriodLabel: prev.label, previousTotalVnd: prev.total } : {}),
    series: groups.map((g) => ({
      label: g.group,
      amountVnd: g.total.vnd,
      sharePctText: pctText(g.sharePct),
      ...(prev && !isTime ? { previousAmountVnd: prev.byGroup.get(g.group) ?? 0 } : {}),
    })),
    tableHeaders: [by.charAt(0).toUpperCase() + by.slice(1), 'Số tiền', 'Tỷ trọng', 'Số giao dịch'],
    tableRows: groups.map((g) => [g.group, fmtVnd(g.total.vnd), pctText(g.sharePct), String(g.count)]),
  };
}

function ledgerTransactions(a: any, env: ToolEnv, art: ToolArtifacts) {
  const period = resolvePeriod(a.period, env.clockIso);
  if ('error' in period) return period;
  const f = filterRows(ledgerRows(env.facts), period, filtersOf(a));
  if (!f.ok) return { error: f.error };
  const cmp = (x: LedgerRow, y: LedgerRow) => (y.amount > x.amount ? 1 : y.amount < x.amount ? -1 : 0);
  const rows = a.sort === 'largest' ? [...f.rows].sort(cmp) : f.rows;
  return {
    ky: period.label,
    tong_so: f.rows.length,
    ...(f.note ? { ghi_chu: f.note } : {}),
    giao_dich: rows.slice(0, a.limit ?? 10).map((r) => ({
      id: r.id,
      ngay: fmtVnDate(r.date),
      loai: KIND_VI[r.kind] ?? r.kind,
      so_tien: moneyText(art, r.amount),
      danh_muc: r.category,
      mo_ta: r.description,
      tai_khoan: r.toAccountName ? `${r.accountName} → ${r.toAccountName}` : r.accountName,
    })),
  };
}

// ---------- Mua sắm ----------

function simulationView(sim: ReturnType<typeof simulatePurchaseDecision>, art: ToolArtifacts) {
  return {
    ket_luan: sim.verdictLabel,
    diem_kha_nang_chi_tra: `${sim.affordabilityScore}/100`,
    'Tiêu được trước khi mua': moneyText(art, sim.safeToSpendBeforeVnd),
    'Tiêu được sau khi mua': moneyText(art, sim.safeToSpendAfterVnd),
    thu_nhap_thang_uoc_tinh: moneyText(art, sim.monthlyIncomeVnd),
    lam_cham_muc_tieu: sim.goalDelayDays > 0 ? `${sim.goalDelayDays} ngày` : 'không',
    phuong_an: sim.options.map((o) => ({
      ten: o.label,
      tra_truoc: moneyText(art, o.upfrontVnd),
      moi_thang: moneyText(art, o.monthlyPaymentVnd),
      so_thang: o.months,
      tong_chi_phi: moneyText(art, o.totalCostVnd),
      ...(o.conversionFeeVnd ? { phi_chuyen_doi: moneyText(art, o.conversionFeeVnd), lai_thuc_nam: pctText(o.effectiveAprPct) } : {}),
      de_xuat: o.recommended,
      ghi_chu: o.note,
    })),
    ...(sim.bestPerk.estimatedSavingVnd > 0
      ? { uu_dai_cua_ban: `${sim.bestPerk.providerName}: ${sim.bestPerk.title} (tiết kiệm ${moneyText(art, sim.bestPerk.estimatedSavingVnd)})` }
      : {}),
  };
}

function evaluatePurchase(a: any, env: ToolEnv, art: ToolArtifacts) {
  if (!(a.price_vnd > 0)) return { error: 'price_vnd phải là số tiền dương.' };
  const sim = simulatePurchaseDecision(env.facts, { title: a.item, priceVnd: a.price_vnd, query: a.item }, {
    clockIso: env.clockIso,
    perks: env.perks,
    ...(a.installment_months ? { installmentMonths: a.installment_months } : {}),
    ...(a.conversion_fee_pct !== undefined ? { conversionFeePct: a.conversion_fee_pct } : {}),
  });
  return { mon: a.item, gia: moneyText(art, a.price_vnd), ...simulationView(sim, art), luu_y: 'FinWeave không đặt hàng hay thanh toán thay người dùng.' };
}

async function searchProducts(a: any, env: ToolEnv, art: ToolArtifacts) {
  const cap = a.max_price_vnd && a.max_price_vnd > 0 ? Number(a.max_price_vnd) : null;
  const res = await withTimeout(
    resolveShoppingOptions(a.query, cap, env.perks, env.allowWebSearch, { timeoutMs: 14_000, ...(env.retailFetcher ? { retailFetcher: env.retailFetcher } : {}) }),
    20_000, // tìm web thật mất 5–10 s; còn chỗ cho Tiki dự phòng
    'Tìm sản phẩm',
  );
  const products = res.products.filter((p) => !cap || p.priceVnd <= cap).slice(0, MAX_SHOPPING_PRODUCTS);
  if (!products.length) return { ket_qua: 'Không tìm thấy sản phẩm phù hợp với mức giá này.' };
  const selected = products[0]!;
  const sim = simulatePurchaseDecision(env.facts, { title: selected.title, priceVnd: selected.priceVnd, category: selected.category, query: a.query }, { clockIso: env.clockIso, perks: env.perks });
  art.shoppingDecision = { query: a.query, budgetCapVnd: cap, tier: sim.tier, tierLabel: tierDisplayLabel(sim.tier), products, selectedProductId: selected.id, simulation: sim };
  const source = res.source === 'google_search' ? 'Google Search' : res.source === 'tiki' ? 'Tiki' : 'danh mục tham khảo của FinWeave (giá ước lượng, không phải giá bán trực tiếp)';
  return {
    nguon: source,
    san_pham: products.map((p) => ({
      ten: p.title,
      cua_hang: p.merchantName,
      gia: moneyText(art, p.priceVnd),
      ...(p.ratingAverage ? { danh_gia: `${p.ratingAverage}/5` } : {}),
      tin_hieu_gia: p.priceSignal.label,
    })),
    danh_gia_mon_dau_tien: simulationView(sim, art),
    luu_y: 'Không dùng dữ liệu hoa hồng; FinWeave không đặt hàng hay thanh toán thay người dùng.',
  };
}

// ---------- Kiến thức, chính sách, thị trường ----------

async function searchKnowledge(a: any, art: ToolArtifacts) {
  if (a.scope === 'privacy_policy') {
    const p = getPrivacyFactsPayload();
    for (const x of p.processors) art.citations.push({ title: x.name, url: x.policyUrl, sourceType: 'knowledge_base' });
    return {
      che_thong_tin: p.piiRedactionNote,
      ben_xu_ly_du_lieu: p.processors.map((x) => ({ ten: x.name, noi_xu_ly: x.location, du_lieu_gui: x.dataSent, thoi_gian_luu: x.retention })),
      quan_ly_dong_y: 'Mục Quyền riêng tư (/me/privacy)',
    };
  }
  const hits = await searchKnowledgeBase(a.query, { topK: 3 });
  if (!hits.length) return { ket_qua: 'Kho kiến thức không có mục phù hợp.' };
  return {
    tai_lieu: hits.map((h) => {
      for (const m of h.contentText.matchAll(/(\d{1,3}(?:[.,]\d{3})+)\s*(?:₫|đ|đồng|VND)/gi)) art.amounts.add(Number(m[1]!.replace(/[.,]/g, '')));
      art.citations.push({ title: h.title, url: h.sourceReference, sourceType: 'knowledge_base', docId: h.docId, effectiveDate: h.effectiveDate, snippet: h.contentText.slice(0, 200) });
      return { tieu_de: h.title, muc: h.sectionTitle, hieu_luc_tu: h.effectiveDate ? fmtVnDate(h.effectiveDate) : '', noi_dung: h.contentText.slice(0, 900) };
    }),
  };
}

async function marketPrices(a: any, env: ToolEnv, art: ToolArtifacts) {
  const mp = env.marketProvider ?? { goldQuote, stockQuotes };
  const symbols = [...new Set(((a.stock_symbols ?? []) as string[]).map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z0-9]{3,5}$/.test(s)))];
  const tasks: Array<{ label: string; run: Promise<any> }> = [];
  if (a.gold || !symbols.length) tasks.push({ label: 'Vàng PNJ', run: mp.goldQuote('PNJ') });
  if (symbols.length) tasks.push({ label: `Cổ phiếu ${symbols.join(', ')}`, run: mp.stockQuotes(symbols) });
  const settled = await Promise.allSettled(tasks.map((t) => withTimeout(t.run, 6000, t.label)));
  const quotes: any[] = [];
  const errors: string[] = [];
  settled.forEach((s, i) => (s.status === 'fulfilled' ? quotes.push(...[s.value].flat()) : errors.push(`${tasks[i]!.label}: chưa lấy được giá`)));
  const priceText = (v: unknown) => (/^\d+$/.test(String(v ?? '')) ? moneyText(art, Number(v)) : String(v ?? ''));
  for (const q of quotes) {
    art.liveMarketQuotes.push({ label: q.symbol ? `${q.symbol} (${q.source})` : q.source, price: q.price, ...(q.sell ? { sell: q.sell } : {}), unit: q.unit, source: q.source, url: q.url, at: q.at });
  }
  return {
    gia: quotes.map((q) => ({
      ma: q.symbol ?? 'Vàng nhẫn 24K',
      gia_mua_vao: priceText(q.price),
      ...(q.sell ? { gia_ban_ra: priceText(q.sell) } : {}),
      don_vi: q.unit === 'chi' ? 'một chỉ' : 'một cổ phiếu',
      nguon: q.source,
      cap_nhat: String(q.at ?? '').slice(0, 16).replace('T', ' '),
    })),
    ...(errors.length ? { loi: errors } : {}),
    luu_y: 'Chỉ để tham khảo, không phải khuyến nghị mua bán.',
  };
}

