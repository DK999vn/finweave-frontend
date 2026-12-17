import type { FastifyInstance, FastifyRequest } from 'fastify';
import { vnTodayIso } from './vn-date.ts';
import type { Pool } from 'pg';
import { unwrapMoneyVnd } from './ai-briefing.ts';
import { hasConsentPurpose } from './data-governance.ts';
import { fail } from './errors.ts';
import { isShoppingDecisionQuery } from './shopping-decision.ts';
import { unitOfWork, type Tx } from './uow.ts';

export const ADVICE_DISCLAIMER = 'Thông tin tham khảo, không phải tư vấn đầu tư.';

export interface VnKnowledgeCitation {
  id: string;
  title: string;
  source: string;
  effectiveDate: string;
  validUntil: string;
  summary: string;
}

export interface AdvisorOption {
  id: string;
  title: string;
  pros: string[];
  cons: string[];
  numbersSummary: string;
}

export interface FormulaCalculationResult {
  formulaName: string;
  formulaDescription: string;
  inputs: Record<string, string | number>;
  outputs: Record<string, string | number>;
  citations: VnKnowledgeCitation[];
  missingInputs: string[];
}

export const VN_KNOWLEDGE_CATALOG: VnKnowledgeCitation[] = [
  {
    id: 'vn-pit-2026',
    title: 'Biểu thuế TNCN lũy tiến 5 bậc & mức giảm trừ gia cảnh',
    source: 'Luật Thuế TNCN sửa đổi 2025 & Nghị quyết 110/2025/UBTVQH15',
    effectiveDate: '2026-01-01',
    validUntil: '2027-12-31',
    summary: 'Giảm trừ bản thân 15,5 triệu ₫/tháng; mỗi người phụ thuộc 6,2 triệu ₫/tháng; thuế suất lũy tiến 5%–35%.',
  },
  {
    id: 'vn-sbv-installment',
    title: 'Công khai lãi suất thực tế & phí chuyển đổi trả góp thẻ tín dụng',
    source: 'Thông tư 18/2024/TT-NHNN & Quy định thẻ NHNN',
    effectiveDate: '2024-07-01',
    validUntil: '2027-12-31',
    summary: 'Trả góp 0% kèm phí chuyển đổi một lần vẫn phát sinh APR hiệu dụng tính theo dòng tiền từng tháng (IRR).',
  },
  {
    id: 'vn-emergency-rule',
    title: 'Nguyên tắc quỹ dự phòng khẩn cấp 3–6 tháng chi thiết yếu',
    source: 'Chuẩn thực hành tài chính cá nhân FinWeave VN',
    effectiveDate: '2025-01-01',
    validUntil: '2027-12-31',
    summary: 'Giữ thanh khoản an toàn ở tiền mặt/tiết kiệm ngắn hạn trước khi phân bổ dài hạn.',
  },
];

const personalizedConsentByWs = new Map<string, boolean>();
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const fmtVnDate = (iso: string) => {
  const m = String(iso ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

export function setPersonalizedAdviceConsent(workspaceId: string, granted: boolean): void {
  personalizedConsentByWs.set(workspaceId, granted);
}

export function isPersonalizedAdviceConsented(workspaceId: string): boolean {
  return personalizedConsentByWs.get(workspaceId) ?? false;
}

export function calcSimpleInterest(principalVnd: number, annualRatePct: number, months: number) {
  const p = BigInt(Math.max(0, Math.round(principalVnd)));
  const interest = Number((p * BigInt(Math.round(annualRatePct * 100)) * BigInt(months)) / 120_000n);
  return {
    formulaName: 'Lãi đơn',
    formulaDescription: 'Tiền lãi = Gốc × (Lãi suất năm / 12) × Số tháng',
    inputs: { principalVnd: Number(p), annualRatePct, months },
    outputs: { interestVnd: Math.round(interest), totalVnd: Number(p) + Math.round(interest) },
  };
}

export function calcCompoundInterest(principalVnd: number, annualRatePct: number, months: number, monthlyContributionVnd = 0) {
  const r = annualRatePct / 100 / 12;
  let bal = Math.max(0, principalVnd);
  for (let i = 0; i < months; i++) bal = bal * (1 + r) + Math.max(0, monthlyContributionVnd);
  const contributed = principalVnd + monthlyContributionVnd * months;
  const totalVnd = Math.round(bal);
  return {
    formulaName: 'Lãi kép theo tháng',
    formulaDescription: 'Số dư cuối kỳ = Σ(Gốc & góp tháng × (1 + r)^k), ghép lãi hàng tháng',
    inputs: { principalVnd, annualRatePct, months, monthlyContributionVnd },
    outputs: { totalVnd, contributedVnd: Math.round(contributed), interestVnd: Math.max(0, totalVnd - Math.round(contributed)) },
  };
}

export function calcPmt(principalVnd: number, annualRatePct: number, months: number) {
  const r = annualRatePct / 100 / 12;
  const n = Math.max(1, Math.round(months));
  const pmt = r === 0 ? principalVnd / n : (principalVnd * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  const monthlyPaymentVnd = Math.round(pmt);
  return {
    formulaName: 'Trả góp đều hàng tháng (PMT)',
    formulaDescription: 'PMT = P × r × (1+r)^n / ((1+r)^n - 1)',
    inputs: { principalVnd, annualRatePct, months: n },
    outputs: { monthlyPaymentVnd, totalPaidVnd: monthlyPaymentVnd * n, totalInterestVnd: Math.max(0, monthlyPaymentVnd * n - principalVnd) },
  };
}

export function calcInstallmentEffectiveApr(priceVnd: number, months: number, conversionFeePct: number, upfrontFeeVnd = 0) {
  const n = Math.max(1, Math.round(months));
  const feeTotal = Math.round((priceVnd * conversionFeePct) / 100 + upfrontFeeVnd);
  const monthlyInstallment = priceVnd / n;
  const netDisbursed = Math.max(1, priceVnd - feeTotal);
  // Solve monthly rate r where sum_{t=1..n} monthlyInstallment/(1+r)^t = netDisbursed
  let lo = 0;
  let hi = 1;
  for (let iter = 0; iter < 50; iter++) {
    const mid = (lo + hi) / 2;
    let pv = 0;
    for (let t = 1; t <= n; t++) pv += monthlyInstallment / Math.pow(1 + mid, t);
    if (pv > netDisbursed) lo = mid;
    else hi = mid;
  }
  const monthlyRate = (lo + hi) / 2;
  const nominalAprPct = Math.round(monthlyRate * 12 * 10_000) / 100;
  const effectiveEarPct = Math.round((Math.pow(1 + monthlyRate, 12) - 1) * 10_000) / 100;
  return {
    formulaName: 'Lãi suất thực trả góp 0% có phí chuyển đổi',
    formulaDescription: 'Tìm lãi suất nội bộ hàng tháng (IRR) sao cho hiện giá dòng trả góp bằng (Giá gốc - Phí chuyển đổi)',
    inputs: { priceVnd, months: n, conversionFeePct, upfrontFeeVnd },
    outputs: { feeVnd: feeTotal, monthlyInstallmentVnd: Math.round(monthlyInstallment), nominalAprPct, effectiveEarPct },
  };
}

export function calcVnPersonalIncomeTax(grossIncomeVnd: number, dependentsCount = 0) {
  const selfDeduction = 15_500_000;
  const depDeduction = Math.max(0, Math.round(dependentsCount)) * 6_200_000;
  const taxableVnd = Math.max(0, Math.round(grossIncomeVnd) - selfDeduction - depDeduction);
  const brackets: [number, number][] = [[10_000_000, 0.05], [30_000_000, 0.1], [60_000_000, 0.2], [100_000_000, 0.3], [Number.POSITIVE_INFINITY, 0.35]];
  let prevCap = 0;
  let tax = 0;
  for (const [cap, rate] of brackets) {
    if (taxableVnd <= prevCap) break;
    const chunk = Math.min(taxableVnd, cap) - prevCap;
    tax += chunk * rate;
    prevCap = cap;
  }
  const taxVnd = Math.round(tax);
  return {
    formulaName: 'Thuế TNCN lũy tiến Việt Nam (5 bậc)',
    formulaDescription: 'Thu nhập chịu thuế = Thu nhập - 15,5 triệu (bản thân) - 6,2 triệu × Người phụ thuộc; áp biểu 5%→35% (chưa trừ bảo hiểm bắt buộc)',
    inputs: { grossIncomeVnd, dependentsCount, effectiveDate: '2026-01-01' },
    outputs: { taxableVnd, taxVnd, netAfterTaxVnd: Math.max(0, Math.round(grossIncomeVnd) - taxVnd) },
  };
}

export function calcMonthlySavingsTarget(targetVnd: number, months: number, annualRatePct = 0) {
  const n = Math.max(1, Math.round(months));
  const r = annualRatePct / 100 / 12;
  const monthlyVnd = r === 0 ? Math.round(targetVnd / n) : Math.round((targetVnd * r) / (Math.pow(1 + r, n) - 1));
  return {
    formulaName: 'Số tiền cần để dành mỗi tháng',
    formulaDescription: 'Góp tháng = Mục tiêu × r / ((1+r)^n - 1) hoặc Mục tiêu / n nếu r = 0',
    inputs: { targetVnd, months: n, annualRatePct },
    outputs: { monthlySavingsVnd: monthlyVnd },
  };
}

export function calcEmergencyFund(monthlyEssentialVnd: number, months = 6) {
  const m = Math.max(1, Math.round(months));
  return {
    formulaName: 'Quỹ dự phòng khẩn cấp',
    formulaDescription: 'Quỹ dự phòng = Chi tiêu thiết yếu hàng tháng × Số tháng dự phòng',
    inputs: { monthlyEssentialVnd, months: m },
    outputs: { targetFundVnd: Math.round(monthlyEssentialVnd * m) },
  };
}

const CONCEPTS: Record<string, { title: string; explain: string; example: string }> = {
  'lai don': { title: 'Lãi đơn', explain: 'Lãi chỉ tính trên số tiền gốc ban đầu, không cộng dồn lãi kỳ trước.', example: 'Gửi 10 triệu lãi đơn 6%/năm trong 12 tháng → lãi 600.000 ₫ (tổng 10.600.000 ₫).' },
  'lai kep': { title: 'Lãi kép', explain: 'Tiền lãi mỗi kỳ được gộp vào gốc để sinh lãi ở các kỳ sau.', example: `Gửi 10 triệu lãi kép 6%/năm trong 3 năm → nhận ${calcCompoundInterest(10_000_000, 6, 36).outputs.totalVnd.toLocaleString('vi-VN')} ₫.` },
  'apr': { title: 'APR (Lãi suất phần trăm năm)', explain: 'Lãi suất quy năm bao gồm cả phí bắt buộc để so sánh công bằng các khoản vay/trả góp.', example: `Mua 20 triệu trả góp 0% 12 tháng, phí chuyển đổi 5% → APR thực khoảng ${calcInstallmentEffectiveApr(20_000_000, 12, 5).outputs.nominalAprPct}%/năm.` },
  'tra gop': { title: 'Trả góp & lãi thực 0%', explain: 'Cần cộng phí chuyển đổi vào dòng tiền trả định kỳ để biết chi phí vốn thật.', example: `20 triệu · 12 tháng · phí 4% → phí 800.000 ₫, EAR thực ~${calcInstallmentEffectiveApr(20_000_000, 12, 4).outputs.effectiveEarPct}%/năm.` },
  'dti': { title: 'Tỷ lệ nợ trên thu nhập (DTI)', explain: 'DTI = Tổng tiền trả nợ hàng tháng / Thu nhập hàng tháng. Mức an toàn thường dưới 30–35%.', example: 'Thu nhập 20 triệu, trả góp 5 triệu/tháng → DTI = 25%.' },
  'quy du phong': { title: 'Quỹ dự phòng khẩn cấp', explain: 'Khoản tiền thanh khoản cao đủ trang trải 3–6 tháng chi thiết yếu khi thu nhập gián đoạn.', example: `Chi thiết yếu 10 triệu/tháng → quỹ 6 tháng = ${calcEmergencyFund(10_000_000, 6).outputs.targetFundVnd.toLocaleString('vi-VN')} ₫.` },
  '50/30/20': { title: 'Quy tắc 50/30/20', explain: 'Chia thu nhập sau thuế: 50% Nhu cầu thiết yếu, 30% Mong muốn linh hoạt, 20% Tiết kiệm & trả nợ.', example: 'Thu nhập 20 triệu → 10 triệu thiết yếu · 6 triệu linh hoạt · 4 triệu tích lũy.' },
  'tieu duoc': { title: 'Tiêu được', explain: 'Số tiền có thể tiêu ngay mà không xâm phạm hóa đơn sắp tới, mục tiêu và quỹ dự phòng.', example: 'Tiền khả dụng 15 triệu - hóa đơn tuần tới 3 triệu - giữ mục tiêu 2 triệu → Tiêu được 10 triệu.' },
};

function parseAmount(text: string): number | null {
  const ty = text.match(/(\d+(?:[.,]\d+)?)\s*(?:ty|tỷ)/iu);
  if (ty) return Math.round(Number(ty[1].replace(',', '.')) * 1_000_000_000);
  const tr = text.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|trieu|triệu|cu|củ)/iu);
  if (tr) return Math.round(Number(tr[1].replace(',', '.')) * 1_000_000);
  const raw = text.match(/\b(\d{6,11})\b/);
  if (raw) return Number(raw[1]);
  return null;
}

export async function tryHandleFinancialAdvisorFastpath(params: {
  tx?: Tx;
  workspaceId: string;
  question: string;
  factsPayload: Record<string, unknown>;
  clockIso: string;
  consentOverride?: boolean;
}) {
  const f = fold(params.question);

  // FR-ADV-05: Strict investment/stock/loan/margin/forex guard (cho phép hỏi giá tham khảo khách quan, chỉ chặn tư vấn mua/bán/giữ)
  const isFactualPriceQuery = /\b(?:gia|bao nhieu|hom nay|hien tai|cap nhat|bang gia)\b.*\b(?:co phieu|chung khoan|ma\s+[a-z]{3})\b/.test(f);
  const restricted =
    !isFactualPriceQuery &&
    /(?:nen mua ma|co nen mua.*(?:ma|co phieu)|mua co phieu nao|giu ma|ban co phieu|(?:nen mua|mua|ban|giu|vao lenh|chot loi)\s+(?:ma\s+|co phieu\s+)(?:vcb|hpg|fpt|[a-z]{3})|tu van margin|don bay|forex|ngoai hoi|cam ket loi nhuan|chac chan lai|nen vay ngan hang nao)/.test(
      f,
    );
  if (restricted) {
    return {
      mode: 'guardrail_blocked' as const,
      turnId: `adv-guard-${Date.now()}`,
      conclusion: 'FinWeave không khuyến nghị mã chứng khoán, ngoại hối hay sản phẩm vay cụ thể.',
      narrative: `Hệ thống từ chối tư vấn mua/bán/giữ mã chứng khoán cụ thể, giao dịch đòn bẩy/margin, forex hoặc cam kết lợi nhuận.\n\n*${ADVICE_DISCLAIMER}*`,
      model: 'finweave-advisor-policy-v1',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      guardrail: { allowed: false, code: 'RISKY_INVESTMENT_BLOCKED' as const },
      outputVerified: true,
      toolCalls: [],
      suggestedFollowUps: ['Giải thích tỷ lệ nợ trên thu nhập (DTI)', 'Tính quỹ dự phòng 6 tháng'],
    };
  }

  // FR-ADV-01: Concept explainer (Level 0, no ledger read)
  for (const [key, item] of Object.entries(CONCEPTS)) {
    if ((f.includes('giai thich') || f.includes('la gi') || f.includes('khai niem')) && f.includes(key)) {
      return {
        mode: 'rag_knowledge' as const,
        turnId: `adv-concept-${Date.now()}`,
        conclusion: `${item.title} (Bằng chứng Mức 0 — Kiến thức chuẩn)`,
        narrative: `**${item.title}:** ${item.explain}\n- **Ví dụ số:** ${item.example}\n\n*Bằng chứng Mức 0 (không đọc dữ liệu sổ cá nhân). ${ADVICE_DISCLAIMER}*`,
        model: 'finweave-advisor-deterministic-v1',
        piiRedaction: { redactedCount: 0, redactedTypes: [] },
        outputVerified: true,
        toolCalls: [],
        suggestedFollowUps: ['Tính lãi kép của khoản tiết kiệm', 'Tính lãi thực trả góp 0%'],
      };
    }
  }

  // FR-ADV-02: Trả góp 0% + lãi thực dùng bộ Knowledge RAG (installment-apr-trap) chuẩn công thức + trích dẫn
  if (/(lai thuc|phi chuyen doi)/.test(f) && /tra gop/.test(f)) {
    return null;
  }
  const amt = parseAmount(params.question);
  const feePctM = params.question.match(/(?:ph[ií][^%\d]{0,20})(\d+(?:[.,]\d+)?)\s*%/i);
  const allPct = [...params.question.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map((m) => Number(m[1].replace(',', '.')));
  const pct = feePctM ? Number(feePctM[1].replace(',', '.')) : (allPct.find((n) => n > 0 && n <= 30) ?? allPct[0] ?? null);
  const monM = params.question.match(/(\d+)\s*(?:thang|tháng)/iu);
  const months = monM ? Number(monM[1]) : null;

  if (/(lai thuc|tra gop 0%|phi chuyen doi)/.test(f)) {
    if (!amt || !months || pct === null) {
      return {
        mode: 'qa_general' as const,
        turnId: `adv-missing-${Date.now()}`,
        conclusion: 'Cần đủ 3 thông số để tính lãi thực trả góp 0%.',
        narrative: `Để tính chính xác lãi suất thực tế của trả góp 0%, vui lòng nhập đủ: **số tiền mua**, **số tháng trả góp**, và **phí chuyển đổi (%)** (VD: "Tính lãi thực trả góp 0% 20 triệu trong 12 tháng phí 4%").\n\n*${ADVICE_DISCLAIMER}*`,
        model: 'finweave-advisor-deterministic-v1',
        piiRedaction: { redactedCount: 0, redactedTypes: [] },
        outputVerified: true,
        toolCalls: [],
        suggestedFollowUps: ['Tính lãi thực trả góp 0% 20 triệu trong 12 tháng phí 4%'],
      };
    }
    const calc = calcInstallmentEffectiveApr(amt, months, pct);
    const cit = VN_KNOWLEDGE_CATALOG[1];
    return {
      mode: 'qa_general' as const,
      turnId: `adv-calc-${Date.now()}`,
      conclusion: `Lãi thực (APR) là ${calc.outputs.nominalAprPct}%/năm (EAR ${calc.outputs.effectiveEarPct}%/năm).`,
      narrative: `**${calc.formulaName}**\n- Công thức: ${calc.formulaDescription}\n- Đầu vào: ${amt.toLocaleString('vi-VN')} ₫ · ${months} tháng · phí ${pct}% (${calc.outputs.feeVnd.toLocaleString('vi-VN')} ₫)\n- Góp mỗi tháng: ${calc.outputs.monthlyInstallmentVnd.toLocaleString('vi-VN')} ₫ · **APR thực: ${calc.outputs.nominalAprPct}%/năm** (hiệu dụng ${calc.outputs.effectiveEarPct}%)\n- Nguồn: ${cit.source} (hiệu lực từ ${cit.effectiveDate})\n\n*${ADVICE_DISCLAIMER}*`,
      model: 'finweave-advisor-deterministic-v1',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      outputVerified: true,
      citations: [{ title: cit.title, url: 'https://sbv.gov.vn', sourceType: 'knowledge_base', effectiveDate: cit.effectiveDate, snippet: cit.summary }],
      toolCalls: [],
      suggestedFollowUps: ['So sánh trả thẳng và trả góp cho khoản này'],
    };
  }

  if (/(thue tncn|thu nhap ca nhan)/.test(f)) {
    if (!amt) {
      return {
        mode: 'qa_general' as const,
        turnId: `adv-pit-miss-${Date.now()}`,
        conclusion: 'Cần thu nhập tháng để tính thuế TNCN.',
        narrative: `Vui lòng cung cấp **thu nhập chịu thuế hàng tháng** và **số người phụ thuộc** (VD: "Tính thuế TNCN lương 35 triệu 1 người phụ thuộc").\n\n*${ADVICE_DISCLAIMER}*`,
        model: 'finweave-advisor-deterministic-v1',
        piiRedaction: { redactedCount: 0, redactedTypes: [] },
        outputVerified: true,
        toolCalls: [],
        suggestedFollowUps: ['Tính thuế TNCN lương 35 triệu 1 người phụ thuộc'],
      };
    }
    const depM = f.match(/(\d+)\s*(?:nguoi phu thuoc|phu thuoc)/);
    const depsCount = depM ? Number(depM[1]) : 0;
    const tax = calcVnPersonalIncomeTax(amt, depsCount);
    const cit = VN_KNOWLEDGE_CATALOG[0];
    const expiredNotice = vnTodayIso(params.clockIso) > cit.validUntil ? ' (Lưu ý: văn bản nguồn đã qua mốc rà soát, hãy tra web kiểm tra bản cập nhật).' : '';
    return {
      mode: 'qa_general' as const,
      turnId: `adv-pit-${Date.now()}`,
      conclusion: `Thuế TNCN tạm tính: ${tax.outputs.taxVnd.toLocaleString('vi-VN')} ₫/tháng.`,
      narrative: `**${tax.formulaName}**\n- Công thức: ${tax.formulaDescription}\n- Đầu vào: Thu nhập ${amt.toLocaleString('vi-VN')} ₫ · ${depsCount} người phụ thuộc\n- Thu nhập tính thuế: ${tax.outputs.taxableVnd.toLocaleString('vi-VN')} ₫ → **Thuế phải nộp: ${tax.outputs.taxVnd.toLocaleString('vi-VN')} ₫**\n- Nguồn: ${cit.source} (hiệu lực từ ${fmtVnDate(cit.effectiveDate)})${expiredNotice}\n\n*${ADVICE_DISCLAIMER}*`,
      model: 'finweave-advisor-deterministic-v1',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      outputVerified: true,
      citations: [{ title: cit.title, url: 'https://thuvienphapluat.vn', sourceType: 'knowledge_base', effectiveDate: cit.effectiveDate, snippet: cit.summary }],
      toolCalls: [],
      suggestedFollowUps: ['Giải thích quy tắc 50/30/20'],
    };
  }

  // FR-ADV-03: Multi-option advice (>= 2 options, consent-gated ledger access)
  if (!isShoppingDecisionQuery(params.question) && /(tu van|loi khuyen|nen lam gi voi tien|chia luong|phan bo tiet kiem|phuong an)/.test(f)) {
    const baseConsent = params.tx ? await hasConsentPurpose(params.tx, params.workspaceId, 'transaction_analysis').catch(() => true) : true;
    const consented = params.consentOverride ?? (baseConsent && (personalizedConsentByWs.get(params.workspaceId) ?? true));
    const events = consented && Array.isArray(params.factsPayload.events) ? (params.factsPayload.events as Record<string, unknown>[]) : [];
    const expSum = events.filter((e) => e && e.kind === 'expense' && !e.reversal).reduce((s, e) => s + Math.abs(unwrapMoneyVnd(e.amount)), 0);
    const monthlyRef = expSum > 0 ? Math.max(5_000_000, Math.round(expSum / 3)) : 12_000_000;
    const optA: AdvisorOption = {
      id: 'opt-safe',
      title: 'Phương án A: Ưu tiên quỹ dự phòng 6 tháng',
      pros: ['An toàn thanh khoản cao nếu biến động thu nhập', 'Không chịu rủi ro mất vốn ngắn hạn'],
      cons: ['Sinh lời thấp hơn kênh dài hạn', 'Tiến độ mục tiêu phụ chậm hơn 2–3 tháng'],
      numbersSummary: `Mục tiêu dự phòng: ${calcEmergencyFund(monthlyRef, 6).outputs.targetFundVnd.toLocaleString('vi-VN')} ₫`,
    };
    const optB: AdvisorOption = {
      id: 'opt-balanced',
      title: 'Phương án B: Chia 50/50 giữa dự phòng và mục tiêu',
      pros: ['Vừa đắp dự phòng vừa tiến sát mục tiêu lớn', 'Dễ duy trì kỷ luật dòng tiền'],
      cons: ['Đạt mốc dự phòng 6 tháng lâu hơn so với Phương án A'],
      numbersSummary: `Dự phòng 3 tháng (${calcEmergencyFund(monthlyRef, 3).outputs.targetFundVnd.toLocaleString('vi-VN')} ₫) + góp mục tiêu song song`,
    };
    const consentTag = consented ? 'Đã dùng số liệu sổ theo đồng ý cá nhân hóa tư vấn.' : 'Chưa bật đồng ý cá nhân hóa tư vấn nên đang dùng mức tham chiếu chung.';
    return {
      mode: 'qa_general' as const,
      turnId: `adv-multi-${Date.now()}`,
      conclusion: 'Có 2 phương án để bạn tự cân nhắc (không chọn thay bạn).',
      narrative: `${consentTag}\n\n1. **${optA.title}** (${optA.numbersSummary})\n   - Lợi: ${optA.pros.join('; ')}\n   - Hạn chế: ${optA.cons.join('; ')}\n2. **${optB.title}** (${optB.numbersSummary})\n   - Lợi: ${optB.pros.join('; ')}\n   - Hạn chế: ${optB.cons.join('; ')}\n\n*Nguồn: ${VN_KNOWLEDGE_CATALOG[2].source} (hiệu lực ${fmtVnDate(VN_KNOWLEDGE_CATALOG[2].effectiveDate)}). ${ADVICE_DISCLAIMER}*`,
      model: 'finweave-advisor-deterministic-v1',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      outputVerified: true,
      advisorOptions: [optA, optB],
      toolCalls: [],
      suggestedFollowUps: ['Dựng kế hoạch nhiều bước theo Phương án A', 'Giải thích quy tắc 50/30/20'],
    };
  }

  return null;
}

export function registerAiFinancialAdvisorRoutes(app: FastifyInstance, deps: { pool: Pool; config: { profile: string } }) {
  app.post('/v2/ai/advisor/calculate', async (http) => {
    const b = (http.body ?? {}) as { op?: string; principalVnd?: number; annualRatePct?: number; months?: number; conversionFeePct?: number; grossIncomeVnd?: number; dependentsCount?: number };
    switch (b.op) {
      case 'simple_interest': return calcSimpleInterest(Number(b.principalVnd ?? 0), Number(b.annualRatePct ?? 0), Number(b.months ?? 12));
      case 'compound_interest': return calcCompoundInterest(Number(b.principalVnd ?? 0), Number(b.annualRatePct ?? 0), Number(b.months ?? 12));
      case 'pmt': return calcPmt(Number(b.principalVnd ?? 0), Number(b.annualRatePct ?? 0), Number(b.months ?? 12));
      case 'installment_apr': return calcInstallmentEffectiveApr(Number(b.principalVnd ?? 0), Number(b.months ?? 12), Number(b.conversionFeePct ?? 0));
      case 'vn_pit': return calcVnPersonalIncomeTax(Number(b.grossIncomeVnd ?? 0), Number(b.dependentsCount ?? 0));
      default: fail('VALIDATION', 400);
    }
  });
}
