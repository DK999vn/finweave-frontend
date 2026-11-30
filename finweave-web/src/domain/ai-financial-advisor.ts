import type { Store } from './model';
import type { AiAgentResponse } from '../services/ai-agent';

export const ADVICE_DISCLAIMER = 'Thông tin tham khảo, không phải tư vấn đầu tư.';

export interface AdvisorOption {
  id: string;
  title: string;
  pros: string[];
  cons: string[];
  numbersSummary: string;
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function calcInstallmentEffectiveAprLocal(priceVnd: number, months: number, conversionFeePct: number) {
  const n = Math.max(1, Math.round(months));
  const feeTotal = Math.round((priceVnd * conversionFeePct) / 100);
  const monthlyInstallment = priceVnd / n;
  const netDisbursed = Math.max(1, priceVnd - feeTotal);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    let pv = 0;
    for (let t = 1; t <= n; t++) pv += monthlyInstallment / Math.pow(1 + mid, t);
    if (pv > netDisbursed) lo = mid;
    else hi = mid;
  }
  const monthlyRate = (lo + hi) / 2;
  return {
    feeVnd: feeTotal,
    monthlyInstallmentVnd: Math.round(monthlyInstallment),
    nominalAprPct: Math.round(monthlyRate * 12 * 10_000) / 100,
    effectiveEarPct: Math.round((Math.pow(1 + monthlyRate, 12) - 1) * 10_000) / 100,
  };
}

export function calcVnPersonalIncomeTaxLocal(grossIncomeVnd: number, dependentsCount = 0) {
  const taxableVnd = Math.max(0, Math.round(grossIncomeVnd) - 11_000_000 - Math.max(0, Math.round(dependentsCount)) * 4_400_000);
  const brackets: [number, number][] = [
    [5_000_000, 0.05], [10_000_000, 0.1], [18_000_000, 0.15], [32_000_000, 0.2], [52_000_000, 0.25], [80_000_000, 0.3], [Number.POSITIVE_INFINITY, 0.35],
  ];
  let prev = 0;
  let tax = 0;
  for (const [cap, rate] of brackets) {
    if (taxableVnd <= prev) break;
    tax += (Math.min(taxableVnd, cap) - prev) * rate;
    prev = cap;
  }
  return { taxableVnd, taxVnd: Math.round(tax), netAfterTaxVnd: Math.max(0, Math.round(grossIncomeVnd) - Math.round(tax)) };
}

function parseAmt(q: string): number | null {
  const ty = q.match(/(\d+(?:[.,]\d+)?)\s*(?:ty|tỷ)/iu);
  if (ty) return Math.round(Number(ty[1].replace(',', '.')) * 1_000_000_000);
  const tr = q.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|trieu|triệu|cu|củ)/iu);
  if (tr) return Math.round(Number(tr[1].replace(',', '.')) * 1_000_000);
  const raw = q.match(/\b(\d{6,11})\b/);
  return raw ? Number(raw[1]) : null;
}

const CONCEPTS: Record<string, { title: string; text: string; example: string }> = {
  'lai don': { title: 'Lãi đơn', text: 'Lãi chỉ tính trên tiền gốc ban đầu.', example: '10 triệu lãi 6%/năm 12 tháng = 600.000 ₫ lãi.' },
  'lai kep': { title: 'Lãi kép', text: 'Lãi kỳ trước được nhập gốc để sinh lãi kỳ sau.', example: '10 triệu lãi kép 6%/năm 3 năm ≈ 11.966.805 ₫.' },
  'apr': { title: 'APR (Lãi suất năm)', text: 'Chi phí vay quy năm gồm cả phí chuyển đổi/dịch vụ.', example: `20 triệu trả góp 0% 12 tháng phí 5% → APR ~${calcInstallmentEffectiveAprLocal(20_000_000, 12, 5).nominalAprPct}%/năm.` },
  '50/30/20': { title: 'Quy tắc 50/30/20', text: '50% thiết yếu, 30% linh hoạt, 20% tiết kiệm & trả nợ.', example: 'Thu nhập 20 triệu → 4 triệu để dành mỗi tháng.' },
};

export function tryBuildMockFinancialAdvisorResponse(question: string, store: Store, clockIso: string): AiAgentResponse | null {
  const f = fold(question);
  if (/(nen mua ma|mua co phieu nao|tu van margin|forex|ngoai hoi|cam ket loi nhuan|nen vay ngan hang nao)/.test(f)) {
    return {
      mode: 'guardrail_blocked',
      turnId: `adv-refuse-${Date.now()}`,
      conclusion: 'FinWeave không khuyến nghị mã chứng khoán, forex hay khoản vay cụ thể.',
      narrative: `FinWeave không tư vấn mua/bán mã chứng khoán, margin, forex hay cam kết lợi nhuận.\n\n*${ADVICE_DISCLAIMER}*`,
      model: 'finweave-advisor-local',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      outputVerified: true,
      toolCalls: [],
      suggestedFollowUps: ['Giải thích tỷ lệ nợ trên thu nhập', 'Tính thuế TNCN lương 35 triệu'],
    };
  }
  for (const [k, v] of Object.entries(CONCEPTS)) {
    if ((f.includes('giai thich') || f.includes('la gi')) && f.includes(k)) {
      return {
        mode: 'rag_knowledge',
        turnId: `adv-c-${Date.now()}`,
        conclusion: `${v.title} (Mức 0 — Kiến thức chuẩn)`,
        narrative: `**${v.title}:** ${v.text}\n- Ví dụ: ${v.example}\n\n*Mức bằng chứng 0 (không đọc dữ liệu sổ). ${ADVICE_DISCLAIMER}*`,
        model: 'finweave-advisor-local',
        piiRedaction: { redactedCount: 0, redactedTypes: [] },
        outputVerified: true,
        toolCalls: [],
        suggestedFollowUps: ['Tính lãi thực trả góp 0% 20 triệu 12 tháng phí 4%'],
      };
    }
  }
  const amt = parseAmt(question);
  const pctM = question.match(/(\d+(?:[.,]\d+)?)\s*%/);
  const monM = question.match(/(\d+)\s*(?:thang|tháng)/iu);
  if (/(lai thuc|tra gop 0%|phi chuyen doi)/.test(f)) {
    if (!amt || !monM || !pctM) {
      return {
        mode: 'qa_general',
        turnId: `adv-miss-${Date.now()}`,
        conclusion: 'Vui lòng bổ sung số tiền, số tháng và % phí chuyển đổi.',
        narrative: `Cần đủ 3 giá trị để tính chính xác tới đồng (VD: "Tính lãi thực trả góp 0% 20 triệu trong 12 tháng phí 4%").\n\n*${ADVICE_DISCLAIMER}*`,
        model: 'finweave-advisor-local',
        piiRedaction: { redactedCount: 0, redactedTypes: [] },
        outputVerified: true,
        toolCalls: [],
        suggestedFollowUps: ['Tính lãi thực trả góp 0% 20 triệu trong 12 tháng phí 4%'],
      };
    }
    const r = calcInstallmentEffectiveAprLocal(amt, Number(monM[1]), Number(pctM[1].replace(',', '.')));
    return {
      mode: 'qa_general',
      turnId: `adv-apr-${Date.now()}`,
      conclusion: `APR thực tế: ${r.nominalAprPct}%/năm (EAR ${r.effectiveEarPct}%/năm).`,
      narrative: `Công thức IRR dòng tiền trả góp (hiệu lực từ 2024-07-01, Thông tư 18/2024/TT-NHNN):\n- Phí chuyển đổi: ${r.feeVnd.toLocaleString('vi-VN')} ₫ · Góp tháng: ${r.monthlyInstallmentVnd.toLocaleString('vi-VN')} ₫\n- **APR thực: ${r.nominalAprPct}%/năm**\n\n*${ADVICE_DISCLAIMER}*`,
      model: 'finweave-advisor-local',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      citations: [{ title: 'Thông tư 18/2024/TT-NHNN', url: 'https://sbv.gov.vn', sourceType: 'knowledge_base', effectiveDate: '2024-07-01', snippet: 'Quy định công khai chi phí thẻ & trả góp.' }],
      outputVerified: true,
      toolCalls: [],
      suggestedFollowUps: ['So sánh các phương án tiết kiệm'],
    };
  }
  if (/(thue tncn|thu nhap ca nhan)/.test(f)) {
    if (!amt) {
      return {
        mode: 'qa_general',
        turnId: `adv-pit-m-${Date.now()}`,
        conclusion: 'Cần nhập thu nhập hàng tháng để tính thuế TNCN.',
        narrative: `Vui lòng nhập thu nhập & số người phụ thuộc (VD: "Tính thuế TNCN lương 35 triệu 1 người phụ thuộc").\n\n*${ADVICE_DISCLAIMER}*`,
        model: 'finweave-advisor-local',
        piiRedaction: { redactedCount: 0, redactedTypes: [] },
        outputVerified: true,
        toolCalls: [],
        suggestedFollowUps: ['Tính thuế TNCN lương 35 triệu 1 người phụ thuộc'],
      };
    }
    const dep = f.match(/(\d+)\s*(?:nguoi phu thuoc|phu thuoc)/);
    const deps = dep ? Number(dep[1]) : 0;
    const t = calcVnPersonalIncomeTaxLocal(amt, deps);
    return {
      mode: 'qa_general',
      turnId: `adv-pit-${Date.now()}`,
      conclusion: `Thuế TNCN tạm tính: ${t.taxVnd.toLocaleString('vi-VN')} ₫/tháng.`,
      narrative: `Biểu lũy tiến 7 bậc (Nghị quyết 954/2020/UBTVQH14, hiệu lực từ 2020-07-01; cập nhật tra cứu ngày ${clockIso.slice(0, 10)}):\n- Thu nhập tính thuế: ${t.taxableVnd.toLocaleString('vi-VN')} ₫ → **Thuế: ${t.taxVnd.toLocaleString('vi-VN')} ₫**\n\n*${ADVICE_DISCLAIMER}*`,
      model: 'finweave-advisor-local',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      citations: [{ title: 'Nghị quyết 954/2020/UBTVQH14', url: 'https://thuvienphapluat.vn', sourceType: 'knowledge_base', effectiveDate: '2020-07-01', snippet: 'Giảm trừ bản thân 11 triệu & người phụ thuộc 4,4 triệu.' }],
      outputVerified: true,
      toolCalls: [],
      suggestedFollowUps: ['Giải thích quy tắc 50/30/20'],
    };
  }
  if (/(tu van|loi khuyen|nen lam gi voi tien|phuong an)/.test(f)) {
    const exp = store.events.filter((e) => e.kind === 'expense' && !e.reversal).reduce((s, e) => s + Math.abs(Number(e.amount) || 0), 0);
    const monthlyRef = exp > 0 ? Math.max(5_000_000, Math.round(exp / 3)) : 12_000_000;
    return {
      mode: 'qa_general',
      turnId: `adv-multi-${Date.now()}`,
      conclusion: 'Có 2 phương án để bạn tự cân nhắc.',
      narrative: `1. **Phương án A — Dự phòng an toàn 6 tháng (${(monthlyRef * 6).toLocaleString('vi-VN')} ₫):** lợi là an toàn thanh khoản cao, hạn chế là đạt mục tiêu dài hạn chậm hơn.\n2. **Phương án B — Cân bằng 50/50:** giữ 3 tháng dự phòng (${(monthlyRef * 3).toLocaleString('vi-VN')} ₫) và góp mục tiêu song song.\n\n*${ADVICE_DISCLAIMER}*`,
      model: 'finweave-advisor-local',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      outputVerified: true,
      toolCalls: [],
      suggestedFollowUps: ['Dựng kế hoạch nhiều bước theo Phương án A'],
    };
  }
  return null;
}
