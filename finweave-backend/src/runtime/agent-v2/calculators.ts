// Agent v2: máy tính tài chính. Dùng lại các hàm tất định đã có; model chỉ đưa tham số (luật 9).
import {
  calcCompoundInterest,
  calcEmergencyFund,
  calcInstallmentEffectiveApr,
  calcMonthlySavingsTarget,
  calcPmt,
  calcSimpleInterest,
} from '../ai-financial-advisor.ts';
import { computeVnPersonalIncomeTax } from '../ai-rag.ts';
import { moneyText, pctText, type ToolArtifacts } from './artifacts.ts';

const NEED: Record<string, string[]> = {
  simple_interest: ['principal_vnd', 'annual_rate_pct', 'months'],
  compound_interest: ['principal_vnd', 'annual_rate_pct', 'months'],
  loan_payment: ['principal_vnd', 'annual_rate_pct', 'months'],
  installment_real_rate: ['principal_vnd', 'months', 'conversion_fee_pct'],
  personal_income_tax: ['gross_income_vnd'],
  monthly_savings_target: ['target_vnd', 'months'],
  emergency_fund: ['monthly_essential_vnd'],
  percent_of: ['base_vnd', 'pct'],
};

/** Đổi đầu ra của hàm tính: khóa *Vnd thành chuỗi tiền, khóa *Pct thành phần trăm. */
function present(outputs: Record<string, unknown>, art: ToolArtifacts): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(outputs)) {
    if (typeof v !== 'number') continue;
    out[k] = /Vnd$/.test(k) ? moneyText(art, v) : /Pct$/.test(k) ? pctText(v) : v;
  }
  return out;
}

export function runCalculator(a: any, art: ToolArtifacts): unknown {
  const missing = (NEED[a.formula] ?? []).filter((k) => a[k] === undefined || a[k] === null);
  if (missing.length) return { error: `Công thức ${a.formula} cần thêm: ${missing.join(', ')}` };
  const r = Number(a.annual_rate_pct ?? 0);
  switch (a.formula) {
    case 'simple_interest': {
      const x = calcSimpleInterest(a.principal_vnd, r, a.months);
      return { cong_thuc: x.formulaDescription, ket_qua: present({ tienLaiVnd: x.outputs.interestVnd, tongNhanVnd: x.outputs.totalVnd }, art) };
    }
    case 'compound_interest': {
      const x = calcCompoundInterest(a.principal_vnd, r, a.months, a.monthly_contribution_vnd ?? 0);
      return { cong_thuc: x.formulaDescription, ket_qua: present({ tongCuoiKyVnd: x.outputs.totalVnd, tongDaGopVnd: x.outputs.contributedVnd, tienLaiVnd: x.outputs.interestVnd }, art) };
    }
    case 'loan_payment': {
      const x = calcPmt(a.principal_vnd, r, a.months);
      return { cong_thuc: x.formulaDescription, ket_qua: present({ traMoiThangVnd: x.outputs.monthlyPaymentVnd, tongTraVnd: x.outputs.totalPaidVnd, tongLaiVnd: x.outputs.totalInterestVnd }, art) };
    }
    case 'installment_real_rate': {
      const x = calcInstallmentEffectiveApr(a.principal_vnd, a.months, a.conversion_fee_pct);
      return {
        cong_thuc: x.formulaDescription,
        ket_qua: present({ phiChuyenDoiVnd: x.outputs.feeVnd, gopMoiThangVnd: x.outputs.monthlyInstallmentVnd, laiThucDanhNghiaNamPct: x.outputs.nominalAprPct, laiThucQuyNamPct: x.outputs.effectiveEarPct }, art),
      };
    }
    case 'personal_income_tax': {
      const x = computeVnPersonalIncomeTax(a.gross_income_vnd, a.dependents ?? 0);
      return {
        cong_thuc: 'Thu nhập tính thuế = Lương gộp - bảo hiểm bắt buộc 10,5% - giảm trừ bản thân - giảm trừ người phụ thuộc; áp biểu lũy tiến từng phần.',
        ket_qua: present(
          {
            luongGopVnd: x.grossMonthlyVnd,
            baoHiemBatBuocVnd: x.insuranceVnd,
            giamTruBanThanVnd: x.personalDeductionVnd,
            giamTruNguoiPhuThuocVnd: x.dependentDeductionVnd,
            thuNhapTinhThueVnd: x.taxableIncomeVnd,
            thueTncnMoiThangVnd: x.taxPayableVnd,
            thucNhanMoiThangVnd: x.netMonthlyVnd,
          },
          art,
        ),
        bac_thue: x.bracketSummary,
        gia_dinh: `Coi ${moneyText(art, x.grossMonthlyVnd)} là lương gộp (trước bảo hiểm và thuế), ${Number(a.dependents ?? 0)} người phụ thuộc. Khoản lương về tài khoản thường là lương thực nhận (đã trừ bảo hiểm, thuế), khi đó thuế thật khác số này. Nói rõ hai giả định này với người dùng.`,
      };
    }
    case 'monthly_savings_target': {
      const x = calcMonthlySavingsTarget(a.target_vnd, a.months, r);
      return { cong_thuc: x.formulaDescription, ket_qua: present({ canDeDanhMoiThangVnd: x.outputs.monthlySavingsVnd }, art) };
    }
    case 'emergency_fund': {
      const months = a.months ?? 6;
      const x = calcEmergencyFund(a.monthly_essential_vnd, months);
      const three = calcEmergencyFund(a.monthly_essential_vnd, 3);
      return {
        cong_thuc: x.formulaDescription,
        ket_qua: present({ quy3ThangVnd: three.outputs.targetFundVnd, [`quy${months}ThangVnd`]: x.outputs.targetFundVnd }, art),
      };
    }
    case 'percent_of': {
      const pct = Number(a.pct);
      return {
        cong_thuc: `Kết quả = số gốc × ${pctText(pct)}`,
        ket_qua: present({ soGocVnd: Number(a.base_vnd), ketQuaVnd: Math.round((Number(a.base_vnd) * pct) / 100) }, art),
      };
    }
    default:
      return { error: `Không có công thức ${a.formula}.` };
  }
}
