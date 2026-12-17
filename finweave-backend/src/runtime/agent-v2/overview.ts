// Agent v2: công cụ financial_overview. Dùng đúng hàm bản tin (Tổng quan) để "Tiêu được" khớp với màn hình;
// phần thu nhập và quỹ dự phòng tính trên tháng TRỌN, không lấy chi nửa tháng làm chi cả tháng.
import type { ProactiveBriefingData } from '../ai-briefing.ts';
import { unwrapMoneyVnd } from '../ai-briefing.ts';
import { fmtVnDate, foldViText } from '../ai-routing-helpers.ts';
import { ledgerRows } from './ledger.ts';
import { moneyText, pctOf, pctText, type ToolArtifacts } from './artifacts.ts';

export interface OverviewInput {
  facts: any;
  clockIso: string;
  briefing: ProactiveBriefingData;
  balances: Array<{ id: string; name: string; kind: string; balanceVnd: number }>;
}

const monthLabel = (ym: string) => `tháng ${Number(ym.slice(5, 7))}/${ym.slice(0, 4)}`;
const shiftMonth = (ym: string, k: number) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1 + k, 1)).toISOString().slice(0, 7);
};

export function overviewSections(sections: string[], inp: OverviewInput, art: ToolArtifacts): Record<string, unknown> {
  const b = inp.briefing;
  const out: Record<string, unknown> = { tinh_den: fmtVnDate(b.asOfDate) };
  const curYm = b.asOfDate.slice(0, 7);
  for (const s of new Set(sections)) {
    if (s === 'balances') {
      out.so_du = {
        'Tiền hiện có': moneyText(art, b.availableCashVnd),
        theo_tai_khoan: inp.balances.map((a) => ({ tai_khoan: a.name, so_du: moneyText(art, a.balanceVnd) })),
      };
    } else if (s === 'safe_to_spend') {
      out.tieu_duoc = {
        'Tiêu được hôm nay': moneyText(art, b.safeToSpendTodayVnd),
        'Tiêu được (tới kỳ nhận tiền)': moneyText(art, b.safeToSpendVnd),
        'Còn sau hóa đơn': moneyText(art, b.afterBillsVnd),
        'Tiền hiện có': moneyText(art, b.availableCashVnd),
        ...(b.cycleInsights?.daysUntilPayday != null ? { so_ngay_toi_ngay_nhan_luong: b.cycleInsights.daysUntilPayday } : {}),
        nhip_chi_binh_quan_ngay: moneyText(art, Math.round(b.weightedDailyBurnVnd)),
      };
    } else if (s === 'upcoming_bills') {
      out.hoa_don_sap_toi = {
        tong_7_ngay: moneyText(art, b.upcomingBills7dTotalVnd),
        tong_30_ngay: moneyText(art, b.upcomingBills30dTotalVnd),
        danh_sach: b.upcomingBills30d.slice(0, 10).map((x) => ({ khoan: x.merchant, so_tien: moneyText(art, x.expectedAmountVnd), han: fmtVnDate(x.dueDate), con_ngay: x.daysUntilDue })),
      };
    } else if (s === 'budgets') {
      out.ngan_sach = budgets(inp, curYm, art);
    } else if (s === 'goals') {
      out.muc_tieu = goals(inp.facts, art);
    } else if (s === 'month_end_forecast') {
      const [y, m, d] = b.asOfDate.split('-').map(Number);
      const daysLeft = Math.max(0, new Date(Date.UTC(y!, m!, 0)).getUTCDate() - d!);
      const bills = b.upcomingBills30d.filter((x) => x.dueDate.startsWith(curYm) && x.dueDate > b.asOfDate).reduce((t, x) => t + x.expectedAmountVnd, 0);
      const daily = Math.round(b.weightedDailyBurnVnd * daysLeft);
      const end = Math.round(b.availableCashVnd - bills - daily);
      out.du_bao_cuoi_thang = {
        thang: monthLabel(curYm),
        so_ngay_con_lai: daysLeft,
        'Tiền hiện có': moneyText(art, b.availableCashVnd),
        hoa_don_con_lai_trong_thang: moneyText(art, bills),
        chi_sinh_hoat_du_kien: moneyText(art, daily),
        du_kien_cuoi_thang: end < 0 ? `âm ${moneyText(art, -end)}` : moneyText(art, end),
        cach_tinh: 'Tiền hiện có - hóa đơn còn lại trong tháng - nhịp chi bình quân ngày × số ngày còn lại',
      };
    } else if (s === 'income_profile') {
      out.thu_nhap_va_chi = incomeProfile(inp, curYm, art);
    }
  }
  return out;
}

function budgets(inp: OverviewInput, curYm: string, art: ToolArtifacts) {
  const list: any[] = inp.facts?.budgets ?? inp.facts?.monthlyBudgets ?? [];
  const raw = list.find((x) => (x?.payload?.month ?? x?.month) === curYm);
  const p = raw?.payload ?? raw;
  const cats = (Array.isArray(p?.categories) ? p.categories : []).filter((c: any) => c?.category && c.category !== '__DELETED__' && unwrapMoneyVnd(c.amount) > 0);
  if (!cats.length) return { thang: monthLabel(curYm), ghi_chu: 'Chưa đặt ngân sách cho tháng này.' };
  const spent = new Map<string, bigint>();
  for (const r of ledgerRows(inp.facts)) if (r.kind === 'expense' && r.date.startsWith(curYm)) spent.set(r.category, (spent.get(r.category) ?? 0n) + r.amount);
  return {
    thang: monthLabel(curYm),
    danh_muc: cats.map((c: any) => {
      const limit = BigInt(Math.round(unwrapMoneyVnd(c.amount)));
      const used = spent.get(c.category) ?? 0n;
      return {
        danh_muc: c.category,
        han_muc: moneyText(art, limit),
        da_chi: moneyText(art, used),
        con_lai: used > limit ? `vượt ${moneyText(art, used - limit)}` : moneyText(art, limit - used),
        da_dung: pctText(pctOf(used, limit)),
      };
    }),
  };
}

function goals(facts: any, art: ToolArtifacts) {
  const list = (facts?.goals ?? []).map((g: any) => ({ id: String(g.id), p: g.payload ?? g })).filter((g: any) => (g.p.status ?? 'active') === 'active');
  if (!list.length) return { ghi_chu: 'Chưa có mục tiêu nào đang chạy.' };
  return list.slice(0, 10).map(({ id, p }: any) => {
    const target = unwrapMoneyVnd(p.target ?? p.amount);
    const saved = (p.allocations ?? []).reduce((t: number, a: any) => t + unwrapMoneyVnd(a?.amount), 0);
    const monthly = unwrapMoneyVnd(p.contributionSchedule?.amount);
    const due = String(p.targetDate ?? p.deadline ?? '').slice(0, 10);
    return {
      id,
      ten: String(p.name ?? 'Mục tiêu'),
      muc_tieu: moneyText(art, target),
      da_co: moneyText(art, saved),
      ...(target > 0 ? { tien_do: pctText(Math.round((saved / target) * 1000) / 10) } : {}),
      ...(monthly > 0 ? { gop_moi_thang: moneyText(art, monthly) } : {}),
      ...(/^\d{4}-\d{2}-\d{2}$/.test(due) ? { han: fmtVnDate(due) } : {}),
    };
  });
}

/** "Tiết kiệm được tháng này" = thu − chi của tháng hiện tại, tính sẵn để model không phải tự trừ. */
function savedThisMonth(thu: bigint, chi: bigint, ym: string, art: ToolArtifacts) {
  const net = thu - chi;
  return {
    thang: monthLabel(ym),
    thu: moneyText(art, thu),
    chi: moneyText(art, chi),
    con_lai: net < 0n ? `âm ${moneyText(art, -net)}` : moneyText(art, net),
    cach_tinh: 'Tổng thu − tổng chi từ đầu tháng đến nay (không tính chuyển khoản giữa các tài khoản của bạn)',
  };
}

function incomeProfile(inp: OverviewInput, curYm: string, art: ToolArtifacts) {
  const income = new Map<string, bigint>();
  const expense = new Map<string, bigint>();
  for (const r of ledgerRows(inp.facts)) {
    const ym = r.date.slice(0, 7);
    if (r.kind === 'income') income.set(ym, (income.get(ym) ?? 0n) + r.amount);
    else if (r.kind === 'expense') expense.set(ym, (expense.get(ym) ?? 0n) + r.amount);
  }
  // Thu nhập tháng: tháng này nếu đã có, không thì tháng gần nhất có thu nhập (cùng cách với bảng 50/30/20 cũ).
  const incomeYm = (income.get(curYm) ?? 0n) > 0n ? curYm : [...income.keys()].sort().reverse()[0];
  const monthly = incomeYm ? income.get(incomeYm)! : 0n;
  // Chi bình quân một tháng: chỉ các tháng TRỌN trước tháng này (tối đa 3).
  const full = [1, 2, 3].map((k) => shiftMonth(curYm, -k)).filter((ym) => expense.has(ym));
  const avg = full.length ? full.reduce((t, ym) => t + expense.get(ym)!, 0n) / BigInt(full.length) : 0n;
  const fallbackAvg = BigInt(Math.round(inp.briefing.weightedDailyBurnVnd * 30));
  const baseAvg = avg > 0n ? avg : fallbackAvg;
  const target = BigInt(inp.briefing.cycleInsights?.emergencyMonthsTarget ?? 3);
  // "10% lương": khoản lương gần nhất, tách khỏi tổng thu nhập tháng (có thể gồm hoàn tiền, thưởng...).
  const salary = ledgerRows(inp.facts)
    .filter((r) => r.kind === 'income' && /\bluong\b/.test(foldViText(`${r.description} ${r.category}`)))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const out: Record<string, unknown> = {
    thu_nhap_thang: monthly > 0n ? moneyText(art, monthly) : 'chưa có khoản thu nào',
    ...(incomeYm ? { thu_nhap_cua: monthLabel(incomeYm) } : {}),
    ...(salary ? { luong_gan_nhat: { so_tien: moneyText(art, salary.amount), ngay: fmtVnDate(salary.date), mo_ta: salary.description } } : {}),
    chi_tu_dau_thang_den_nay: moneyText(art, expense.get(curYm) ?? 0n),
    tiet_kiem_duoc_thang_nay: savedThisMonth(income.get(curYm) ?? 0n, expense.get(curYm) ?? 0n, curYm, art),
    chi_binh_quan_mot_thang: moneyText(art, baseAvg),
    chi_binh_quan_tinh_tren: full.length ? full.map(monthLabel).join(', ') : 'nhịp chi 30 ngày gần đây (chưa có tháng trọn)',
    quy_du_phong_goi_y: {
      [`${target} tháng chi`]: moneyText(art, baseAvg * target),
      '6 tháng chi': moneyText(art, baseAvg * 6n),
    },
  };
  if (monthly > 0n) {
    const needs = (monthly * 50n) / 100n;
    const wants = (monthly * 30n) / 100n;
    out.quy_tac_50_30_20 = {
      'Thiết yếu (50%)': moneyText(art, needs),
      'Mong muốn (30%)': moneyText(art, wants),
      'Tiết kiệm/đầu tư (20%)': moneyText(art, monthly - needs - wants),
    };
  }
  return out;
}
