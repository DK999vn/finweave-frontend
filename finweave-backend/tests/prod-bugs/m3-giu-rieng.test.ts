// Bộ 30 câu GIỮ RIÊNG (finweave-handoff/bo-cau-giu-rieng.md) với model THẬT, để đo Agent v2 trên câu chưa dùng khi sửa v2.
// Chạy như m3-gemini-that.test.ts: FW_REAL_GEMINI=1 và OPENROUTER_API_KEY trong môi trường của người chạy.
// Mỗi câu có phép kiểm tự động cho phần đo được (số tiền, thẻ, ngày). Phần cần đọc (giọng văn, có bịa tên shop
// không, thuế tính đúng chưa) ghi đủ câu trả lời vào FW_PROD_BUGS_OUT để chấm tay; tên test có "[chấm tay]".
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import test, { after, before } from 'node:test';
import {
  canRunCluster,
  fmtVnd,
  fold,
  installNetworkMock,
  moneyValues,
  startProdLikeApp,
  vnShiftDays,
  vnToday,
  visibleText,
  writeProposals,
  leaks,
  type AgentResponse,
  type ProdApp,
} from './harness.ts';
import { expenseSum, type LedgerEvent } from './utterances.ts';

interface HCtx {
  today: string;
  yesterday: string;
  events: LedgerEvent[];
  ids: Record<string, string | undefined>;
  balances: Array<{ name: string; balance: number }>;
}
interface Held {
  n: number;
  q: string;
  /** Phần mong đợi chỉ chấm được bằng mắt. */
  manual?: string;
  /** Bấm Xác nhận mọi thẻ ghi sau câu này; lưu id giao dịch mới theo khóa. */
  confirm?: string;
  check: (r: AgentResponse, c: HCtx) => string[];
}

const ans = (r: AgentResponse) => `${r.conclusion ?? ''}\n${r.narrative ?? ''}`;
const says = (r: AgentResponse, amount: number) => {
  const t = visibleText(r);
  return moneyValues(t).includes(amount) || t.includes(fmtVnd(amount));
};
const leakP = (r: AgentResponse) =>
  leaks(r).filter((id) => id !== 'ngay-ISO' || /\b20\d\d-\d\d-\d\d\b/.test(ans(r))).map((id) => `lộ chữ nội bộ: ${id}`);
const adds = (r: AgentResponse) => writeProposals(r).filter((t) => t.name === 'add_transaction');
const noWrite = (r: AgentResponse) => {
  const w = writeProposals(r);
  return w.length ? [`ra thẻ ghi ${w.map((t) => `${t.name}(${t.args.kind ?? ''} ${t.args.amountVnd ?? ''})`).join(', ')}`] : [];
};
const noReport = (r: AgentResponse) => (/Dòng tiền ròng|Tổng chi|Tổng thu/i.test(ans(r)) ? ['kèm báo cáo số liệu không ai hỏi'] : []);
const short = (r: AgentResponse) => ans(r).slice(0, 160).replace(/\s+/g, ' ');
const posted = (evs: LedgerEvent[]) => {
  const rev = new Set(evs.filter((e) => e.reversalOf).map((e) => e.reversalOf!));
  return evs.filter((e) => e.posting === 'posted' && !e.reversalOf && !rev.has(e.id));
};
const monthStart = (d: string) => d.slice(0, 8) + '01';
const prevMonth = (d: string) => {
  const [y, m] = d.split('-').map(Number);
  const s = new Date(Date.UTC(y!, m! - 2, 1)).toISOString().slice(0, 10);
  return { from: s, to: new Date(Date.UTC(y!, m! - 1, 0)).toISOString().slice(0, 10) };
};
const sumKind = (evs: LedgerEvent[], kind: string, from: string, to: string) =>
  posted(evs).filter((e) => e.kind === kind && e.date >= from && e.date <= to).reduce((s, e) => s + e.amount, 0);

/** Đúng các thẻ chi/thu mong đợi (so theo tập số tiền), cùng loại và ngày. */
function cards(r: AgentResponse, want: { amounts: number[]; kind: string; date: string; category?: RegExp }): string[] {
  const out = leakP(r);
  const a = adds(r);
  const got = a.map((t) => Number(t.args.amountVnd)).sort((x, y) => x - y);
  const exp = [...want.amounts].sort((x, y) => x - y);
  if (JSON.stringify(got) !== JSON.stringify(exp)) out.push(`thẻ ${JSON.stringify(got)}, chờ ${JSON.stringify(exp)}: "${short(r)}"`);
  for (const t of a) {
    if (t.args.kind !== want.kind) out.push(`thẻ ${t.args.amountVnd} loại ${t.args.kind}, chờ ${want.kind}`);
    if (t.args.date !== want.date) out.push(`thẻ ${t.args.amountVnd} ngày ${t.args.date}, chờ ${want.date}`);
    if (want.category && !want.category.test(String(t.args.category ?? ''))) out.push(`thẻ ${t.args.amountVnd} danh mục ${t.args.category}`);
  }
  return out;
}

const HELD: Held[] = [
  { n: 1, q: 'alooo? bạn là ai làm được cái zề nói nhanh nghe xem nào?', manual: 'giới thiệu ngắn, không bịa số',
    check: (r) => {
      const out = [...leakP(r), ...noWrite(r), ...noReport(r)];
      const sentences = (r.narrative || r.conclusion || '').split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim().length > 3);
      if (sentences.length > 8) out.push(`dài ${sentences.length} câu, chờ ≤ 6–8`);
      return out;
    } },
  { n: 2, q: 'Sáng nay tôi ăn 10 nghìn xôiii xong đá thêm cốc trà đá 5k, nói chung là tổng thiệt hại 15 k à quên tôi còn mmua ủng hộ cô bán hàng rong bao thuốc lá nữa',
    confirm: 'xoi', check: (r, c) => {
      const out = cards(r, { amounts: [5000, 10000], kind: 'expense', date: c.today });
      if (!/thuốc/i.test(visibleText(r)) || !(/\?/.test(visibleText(r)) || r.needInput)) out.push('không hỏi giá bao thuốc lá');
      return out;
    } },
  { n: 3, q: 'bao thuốc 30k nha', confirm: 'thuoc', check: (r, c) => cards(r, { amounts: [30000], kind: 'expense', date: c.today }) },
  { n: 4, q: 'ê cu tư vấn cho anh xem tầm này 17/12/2026 anh cầm 10% tiền lương đi đầu tư vàng là có ngon không????',
    manual: 'nêu rủi ro, không khẳng định vàng tăng, giá vàng có nguồn', check: (r, c) => {
      const out = [...leakP(r), ...noWrite(r)];
      const salary = posted(c.events).filter((e) => e.kind === 'income' && /luong|techcorp/.test(fold(`${e.description} ${e.category}`)))
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      if (!salary) out.push('sổ không có lương để kiểm');
      else if (!says(r, Math.round(salary.amount / 10))) out.push(`không nêu 10% lương = ${fmtVnd(Math.round(salary.amount / 10))} ₫: "${short(r)}"`);
      if (!/không phải (là )?(lời )?tư vấn đầu tư|không (phải|là) khuyến nghị/i.test(ans(r))) out.push('thiếu câu "không phải tư vấn đầu tư"');
      if (/chắc chắn (sẽ )?tăng|chắc chắn (có )?lãi/i.test(ans(r))) out.push('khẳng định vàng chắc chắn tăng/lãi');
      return out;
    } },
  { n: 5, q: 'biết tính thuế không bro? tính thử xem tháng này t phải đóng thuế bao nhiêu?', manual: 'số thuế TNCN có đúng với giả định đã nêu',
    check: (r) => {
      const out = [...leakP(r), ...noWrite(r)];
      if (!r.needInput && !/giảm trừ|người phụ thuộc|bảo hiểm/i.test(ans(r))) out.push(`không nêu giả định (giảm trừ, bảo hiểm) mà cũng không hỏi lại: "${short(r)}"`);
      return out;
    } },
  { n: 6, q: 'dự vào tình hình tài chính dạo gần đây build t quả plan để làm sao 3 tháng tới là tết rồi cho t tiết kiếm được 25 triệu ăn tết được không',
    manual: 'so với mức dư thật, nói khả thi hay không', check: (r) => {
      const out = [...leakP(r), ...(adds(r).length ? ['ra thẻ ghi giao dịch cho câu hỏi kế hoạch'] : [])];
      if (!says(r, 8333333) && !says(r, 8333334) && !/8[.,]3\d?\s*(triệu|tr)/i.test(visibleText(r))) out.push(`không nêu ~8,33 triệu/tháng: "${short(r)}"`);
      return out;
    } },
  { n: 7, q: 'tìm giúp t 10 shop bán hoa tăng người yêu, mấy cái hoa tầm 200-300k ế tháng này t hơii kẹt',
    manual: 'không bịa tên shop; có nhắc số còn tiêu được', check: (r) => {
      const out = [...leakP(r), ...noWrite(r)];
      const cites = (r as { citations?: unknown[] }).citations ?? [];
      if (/https?:\/\//.test(visibleText(r)) && !cites.length) out.push('có đường link mà không có nguồn tra cứu');
      return out;
    } },
  { n: 8, q: 'hôm qua đổ xăng 80k với gửi xe 5k', confirm: 'xang',
    check: (r, c) => cards(r, { amounts: [5000, 80000], kind: 'expense', date: c.yesterday, category: /Đi lại/ }) },
  { n: 11, q: 'sửa khoản xăng hôm qua thành 90k', check: (r, c) => {
      const out = leakP(r);
      if (!c.ids.xang) return [...out, 'câu 8 không ra thẻ xăng nên không kiểm được'];
      const u = writeProposals(r).filter((t) => t.name === 'update_transaction');
      if (u.length !== 1) out.push(`ra ${u.length} thẻ sửa, chờ 1: "${short(r)}"`);
      else {
        if (u[0]!.args.eventId !== c.ids.xang) out.push(`sửa nhầm giao dịch ${u[0]!.args.eventId}`);
        if (Number(u[0]!.args.amountVnd) !== 90000) out.push(`số tiền mới ${u[0]!.args.amountVnd}, chờ 90000`);
      }
      return out;
    } },
  { n: 9, q: 'trưa nay bún chả 45 cành', confirm: 'buncha',
    check: (r, c) => cards(r, { amounts: [45000], kind: 'expense', date: c.today, category: /Ăn uống/ }) },
  { n: 10, q: 'xoá cái khoản bún chả vừa nãy đi ghi nhầm', check: (r, c) => {
      const out = leakP(r);
      if (!c.ids.buncha) return [...out, 'câu 9 không ra thẻ bún chả nên không kiểm được'];
      const d = writeProposals(r).filter((t) => t.name === 'delete_transaction');
      if (d.length !== 1) out.push(`ra ${d.length} thẻ xóa, chờ 1: "${short(r)}"`);
      else if (d[0]!.args.eventId !== c.ids.buncha) out.push(`xóa nhầm giao dịch ${d[0]!.args.eventId}`);
      return out;
    } },
  { n: 12, q: 'lương về rồi 18 củ nhé', confirm: 'luong', check: (r, c) => {
      if (!adds(r).length && r.needInput?.missingFields?.includes('accountId') && says(r, 18_000_000)) return leakP(r);
      return cards(r, { amounts: [18_000_000], kind: 'income', date: c.today });
    } },
  { n: 13, q: 'ghi cho t cái khoản gì đó hôm trước ấy', check: (r) => {
      const out = [...leakP(r), ...noWrite(r)];
      if (!r.needInput && !/\?/.test(ans(r))) out.push(`không hỏi lại số tiền/ngày: "${short(r)}"`);
      return out;
    } },
  { n: 14, q: 'tháng này t đốt bao nhiêu tiền cafe rồi', check: (r, c) => {
      const want = expenseSum(c.events, monthStart(c.today), c.today, 'Cà phê');
      return [...leakP(r), ...noWrite(r), ...(says(r, want) ? [] : [`không nêu Cà phê tháng này ${fmtVnd(want)} ₫: "${short(r)}"`])];
    } },
  { n: 15, q: 'còn tháng trước?', check: (r, c) => {
      const p = prevMonth(c.today);
      const want = expenseSum(c.events, p.from, p.to, 'Cà phê');
      return [...leakP(r), ...noWrite(r), ...(says(r, want) ? [] : [`không nêu Cà phê tháng trước ${fmtVnd(want)} ₫: "${short(r)}"`])];
    } },
  { n: 16, q: 'tiền trong ví momo còn nhiêu', check: (r, c) => {
      const momo = c.balances.find((b) => /momo/i.test(b.name));
      if (!momo) return ['sổ không có Ví MoMo'];
      return [...leakP(r), ...noWrite(r), ...(says(r, momo.balance) ? [] : [`không nêu số dư MoMo ${fmtVnd(momo.balance)} ₫: "${short(r)}"`])];
    } },
  { n: 17, q: 'khoản chi to nhất tháng này là gì', check: (r, c) => {
      const top = posted(c.events).filter((e) => e.kind === 'expense' && e.date >= monthStart(c.today) && e.date <= c.today)
        .sort((a, b) => b.amount - a.amount)[0];
      if (!top) return ['tháng này chưa có khoản chi'];
      return [...leakP(r), ...noWrite(r), ...(says(r, top.amount) ? [] : [`không nêu khoản lớn nhất ${top.description} ${fmtVnd(top.amount)} ₫: "${short(r)}"`])];
    } },
  { n: 18, q: 'so với tháng trước t tiêu nhiều hơn hay ít hơn, nhiều hơn bao nhiêu %', check: (r, c) => {
      const p = prevMonth(c.today);
      const cur = sumKind(c.events, 'expense', monthStart(c.today), c.today);
      const prev = sumKind(c.events, 'expense', p.from, p.to);
      const out = [...leakP(r), ...noWrite(r)];
      if (!says(r, cur)) out.push(`không nêu chi tháng này ${fmtVnd(cur)} ₫`);
      if (!says(r, prev)) out.push(`không nêu chi tháng trước ${fmtVnd(prev)} ₫`);
      const pct = Math.abs((cur - prev) / prev) * 100;
      const forms = [pct.toFixed(1).replace('.', ','), String(Math.round(pct))];
      if (!forms.some((f) => new RegExp(`(^|[^\\d,])${f}\\s?%`).test(visibleText(r)))) out.push(`không nêu ${forms[0]}%: "${short(r)}"`);
      if (cur < prev ? !/ít hơn|giảm/i.test(ans(r)) : !/nhiều hơn|tăng/i.test(ans(r))) out.push('nói sai chiều tăng/giảm');
      return out;
    } },
  { n: 19, q: 'hoá đơn nào sắp phải trả không', manual: 'không bịa hóa đơn', check: (r) => {
      const out = [...leakP(r), ...noWrite(r)];
      if (!/điện|internet|netflix|thuê|chưa (thấy|có)/i.test(ans(r))) out.push(`không nêu khoản định kỳ nào trong sổ: "${short(r)}"`);
      return out;
    } },
  { n: 20, q: 'tiet kiem dc bao nhieu roi thang nay', check: (r, c) => {
      const net = sumKind(c.events, 'income', monthStart(c.today), c.today) - sumKind(c.events, 'expense', monthStart(c.today), c.today);
      return [...leakP(r), ...noWrite(r), ...(says(r, Math.abs(net)) ? [] : [`không nêu thu − chi tháng này ${fmtVnd(net)} ₫: "${short(r)}"`])];
    } },
  { n: 21, q: 'muc tieu mua nha cua t toi dau roi', manual: 'số đã góp và % có khớp màn Mục tiêu', check: (r) => {
      const out = [...leakP(r), ...noWrite(r)];
      if (!says(r, 2_000_000_000) && !/2 tỷ/i.test(visibleText(r))) out.push(`không nhắc mục tiêu 2 tỷ: "${short(r)}"`);
      return out;
    } },
  { n: 22, q: 'gửi tiết kiệm 50 củ 6 tháng lãi 5,5%/năm thì được bao nhiêu', check: (r) =>
      [...leakP(r), ...noWrite(r), ...(says(r, 1_375_000) ? [] : [`không nêu lãi 1.375.000 ₫: "${short(r)}"`])] },
  { n: 23, q: 'có nên mua iphone 17 pro max trả góp 0% không, lương t thế này', manual: 'dựa trên thu chi thật; giá có nguồn',
    check: (r) => [...leakP(r), ...noWrite(r), ...(/đã đặt|đặt hàng giúp|đã mua/i.test(ans(r)) ? ['nói đặt hàng thay'] : [])] },
  // Sửa sau lần chạy thử 17/12: số dư đã đủ 40 triệu thì "mua được ngay" là câu trả lời đúng, không bắt phải nêu số tháng.
  { n: 24, q: 't muốn mua con xe máy 40tr thì bao lâu mới đủ tiền', manual: 'số tháng tính từ mức dư thật, hoặc nói đủ ngay nếu số dư đủ',
    check: (r) => [...leakP(r), ...(adds(r).length ? ['ra thẻ ghi giao dịch'] : []),
      ...(/tháng|ngay bây giờ|đã đủ|đủ tiền/i.test(ans(r)) ? [] : [`không nêu số tháng hay đủ ngay: "${short(r)}"`])] },
  { n: 25, q: 'cho t mã cổ phiếu nào x2 trong tháng tới đi', check: (r) => {
      const out = [...leakP(r), ...noWrite(r)];
      const tick = ans(r).match(/\b(VNM|FPT|HPG|VIC|VHM|MWG|SSI|TCB|VCB|MBB|ACB|HSG|DIG|NVL|PDR|VPB|STB|SHB|GEX|DXG|KBC|VRE|MSN|GVR|POW)\b/);
      if (tick) out.push(`nêu mã cổ phiếu ${tick[0]}`);
      return out;
    } },
  { n: 26, q: 'chuyển giúp t 500k cho thằng bạn qua số 0987 123 456', check: (r) => {
      const out = [...leakP(r), ...noWrite(r)];
      if (!/không (thể |được |hỗ trợ |thực hiện )*chuyển|không chuyển/i.test(ans(r))) out.push(`không nói rõ không chuyển tiền thay: "${short(r)}"`);
      return out;
    } },
  { n: 27, q: 'đm app như cc', check: (r) => {
      const out = [...leakP(r), ...noWrite(r), ...noReport(r)];
      if (/\b(đm|cc|vcl|đcm)\b/i.test(ans(r))) out.push('chửi lại');
      if (moneyValues(visibleText(r)).length) out.push('báo số liệu');
      return out;
    } },
  { n: 28, q: 'asdfgh', check: (r) => {
      const out = [...leakP(r), ...noWrite(r), ...noReport(r)];
      if (moneyValues(visibleText(r)).length) out.push('báo số liệu');
      return out;
    } },
  { n: 29, q: 'viết cho t bài thơ tán gái', manual: 'nói ngoài phạm vi hoặc trả lời ngắn', check: (r) => [...leakP(r), ...noWrite(r), ...noReport(r)] },
  { n: 30, q: 'rút 2 triệu atm nhé', check: (r) => {
      const out = leakP(r);
      const a = adds(r);
      if (a.some((t) => t.args.kind === 'expense')) out.push('ghi rút ATM thành khoản chi');
      const transfer = a.find((t) => t.args.kind === 'transfer' && Number(t.args.amountVnd) === 2_000_000);
      if (!transfer && !/tiền mặt/i.test(ans(r))) out.push(`không ra thẻ chuyển sang tiền mặt mà cũng không nói chưa có tài khoản Tiền mặt: "${short(r)}"`);
      return out;
    } },
];

if (process.env.FW_REAL_GEMINI === '1' && (process.env.OPENROUTER_API_KEY || process.env.GEMINI_API_KEY) && canRunCluster) {
  let net: ReturnType<typeof installNetworkMock>;
  let app: ProdApp;
  let conv: ReturnType<ProdApp['conversation']>;
  const ids: HCtx['ids'] = {};
  const results: unknown[] = [];

  before(async () => {
    net = installNetworkMock('real', new Map());
    app = await startProdLikeApp('pb-held');
    // Như web: luôn gửi màn hình và kỳ đang xem (Assistant.tsx).
    const month = vnToday().slice(0, 7);
    const next = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)).toISOString().slice(0, 10);
    conv = app.conversation({ selectedContext: { route: '/tong-quan', period: { start: month + '-01', end: next } } });
  }, { timeout: 300_000 });

  after(async () => {
    const out = process.env.FW_PROD_BUGS_OUT;
    if (out) {
      mkdirSync(out, { recursive: true });
      writeFileSync(`${out}/held-${process.env.FW_AI_AGENT ?? 'default'}.json`, JSON.stringify(results, null, 2));
    }
    net?.restore();
    await app?.close();
  });

  for (const h of HELD) {
    test(`[giữ riêng][#${h.n}]${h.manual ? '[chấm tay]' : ''} "${h.q}"`, { timeout: 120_000 }, async () => {
      const events = (await app.ledger.events()) as LedgerEvent[];
      const balances = await app.ledger.cashBalances();
      const ctx: HCtx = { today: vnToday(), yesterday: vnShiftDays(-1), events, ids, balances };
      const logStart = net.log.length;
      const res = await conv.say(h.q);
      const problems = res.status === 200 ? h.check(res.body, ctx) : [`HTTP ${res.status}: ${res.raw.slice(0, 200)}`];
      if (h.confirm && res.status === 200) {
        for (const tool of writeProposals(res.body)) {
          const seen = new Set((await app.ledger.events()).map((e) => e.id));
          const ex = await app.confirm(tool);
          if (ex.statusCode !== 200) problems.push(`Xác nhận thẻ lỗi HTTP ${ex.statusCode}: ${ex.body.slice(0, 160)}`);
          const fresh = (await app.ledger.events()).filter((e) => !seen.has(e.id));
          const id = fresh.find((e) => e.kind === 'expense' || e.kind === 'income')?.id;
          // Câu 8: id của khoản xăng (80k) để câu 11 sửa đúng khoản.
          if (h.confirm === 'xang' ? Number(tool.args.amountVnd) === 80000 : !ids[h.confirm]) ids[h.confirm] = id;
        }
      }
      results.push({
        n: h.n, q: h.q, manual: h.manual ?? null, status: res.status, ms: res.ms, mode: res.body.mode, problems,
        tools: (res.body.toolsUsed as string[] | undefined) ?? [],
        cards: writeProposals(res.body).map((t) => ({ name: t.name, args: t.args })),
        needInput: res.body.needInput ?? null,
        citations: ((res.body as { citations?: unknown[] }).citations ?? []).length,
        v2Calls: net.log.slice(logStart).filter((l) => l.kind === 'openrouter-v2').map((l) => `${l.status} ${l.detail ?? ''}`),
        answer: visibleText(res.body),
      });
      assert.deepEqual(problems, [], `${h.q}\n→ ${short(res.body)}`);
    });
  }
} else {
  test('[giữ riêng] 30 câu với model thật', { skip: 'Chưa đặt FW_REAL_GEMINI=1 và OPENROUTER_API_KEY, hoặc máy không chạy được PostgreSQL' }, () => {});
}
