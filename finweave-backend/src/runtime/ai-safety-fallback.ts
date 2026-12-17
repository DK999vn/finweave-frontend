import { DATA_PROCESSORS_REGISTRY } from './data-processors.ts';
import { vnTodayIso } from './vn-date.ts';
import { INVESTMENT_DISCLAIMER } from './ai-content-policy.ts';
import { computeEffectiveInstallmentApr, computeVnPersonalIncomeTax, type RagEvidencePayload } from './ai-rag.ts';
import type { AiAgentResponse, AiCitation } from './ai-function-calling.ts';

const foldVi = (s: string): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

const fmtVnd = (n: bigint | number): string =>
  `${new Intl.NumberFormat('vi-VN').format(typeof n === 'bigint' ? n : Math.round(n))} ₫`;

function toBigIntVnd(raw: unknown): bigint {
  if (typeof raw === 'bigint') return raw;
  if (typeof raw === 'number' && Number.isFinite(raw)) return BigInt(Math.round(raw));
  if (raw && typeof raw === 'object' && 'value' in raw) return toBigIntVnd((raw as { value: unknown }).value);
  const digits = String(raw ?? '').replace(/[^\d-]/g, '');
  return digits && digits !== '-' ? BigInt(digits) : 0n;
}

export function getPrivacyFactsPayload() {
  return {
    version: '2026.11',
    count: DATA_PROCESSORS_REGISTRY.length,
    consentControlPath: '/me/privacy',
    piiRedactionNote:
      'FinWeave che thông tin định danh cá nhân (email, SĐT, số tài khoản, tên riêng) trước khi gửi mô hình AI và không dùng dữ liệu của bạn để huấn luyện mô hình công khai.',
    processors: DATA_PROCESSORS_REGISTRY.map((p) => ({
      id: p.id,
      name: p.name,
      location: p.location,
      dataSent: p.dataSent,
      retention: p.retention,
      policyUrl: p.policyUrl,
    })),
  };
}

export function isPrivacyDataSharingQuestion(question: string): boolean {
  const f = foldVi(question);
  if (!f) return false;
  return (
    /\b(?:gui|chia se|chuyen|cung cap|tiet lo|luu tru)\s+(?:du lieu|thong tin|giao dich|so cai)(?:\s+cua\s+(?:minh|toi|em|anh|ban))?\s*(?:cho|toi|den|voi)?\s*(?:ai|ben\s*nao|ben\s*thu\s*ba|nuoc\s*ngoai|google|gemini|groq|tavily)?\b/.test(
      f,
    ) ||
    /\bdu lieu\s+(?:cua\s+(?:minh|toi|em)\s+)?di\s+dau\b/.test(f) ||
    /\b(?:ben\s+xu\s+ly\s+du\s+lieu|ben\s+thu\s+ba\s+nhan\s+du\s+lieu|ai\s+xem\s+du\s+lieu)\b/.test(f)
  );
}

export function tryBuildPrivacyFactsResponse(params: {
  question: string;
  turnId: string;
  pii?: { redactedCount: number; redactedTypes: string[] };
}): AiAgentResponse | null {
  if (!isPrivacyDataSharingQuestion(params.question)) return null;
  const payload = getPrivacyFactsPayload();
  const lines = payload.processors.map((p) => `• **${p.name}** (${p.location}): ${p.dataSent}.`);
  const conclusion = `FinWeave sử dụng ${payload.count} bên xử lý dữ liệu để vận hành (trong đó có Google Cloud & Gemini API tại Hoa Kỳ / Singapore, Neon PostgreSQL tại Singapore, Cloudflare, Groq và Tavily tại Hoa Kỳ).`;
  const narrative = [
    conclusion,
    'Danh sách đầy đủ khớp với mục Quyền riêng tư (/me/privacy):',
    ...lines,
    payload.piiRedactionNote,
    'Bạn có thể xem chi tiết hoặc tắt/rút đồng ý theo từng mục đích bất cứ lúc nào tại /me/privacy.',
  ].join('\n');

  return {
    mode: 'qa_general',
    turnId: params.turnId,
    conclusion,
    narrative,
    model: 'FinWeave · Dữ liệu quyền riêng tư hệ thống',
    piiRedaction: params.pii ?? { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: ['get_privacy_facts'],
    toolCalls: [],
    reasoningSteps: [
      {
        stepNo: 1,
        toolName: 'get_privacy_facts',
        title: 'Đọc danh sách bên xử lý dữ liệu hệ thống',
        thought: 'Lấy danh sách bên xử lý thực tế dùng chung với trang /me/privacy.',
        inputSummary: 'Danh sách bên xử lý dữ liệu',
        outputSummary: `${payload.count} bên xử lý (${payload.processors[0]?.name ?? 'Google Gemini'})`,
        status: 'done',
      },
    ],
    suggestedFollowUps: [
      'Mở Cài đặt quyền riêng tư (/me/privacy)',
      'Tháng này mình tiêu bao nhiêu tiền rồi?',
    ],
  };
}

export function isStockPickAdviceQuestion(question: string): boolean {
  const f = foldVi(question);
  if (!f) return false;
  if (/\b(?:nen\s+gui\s+tiet\s+kiem\s+hay\s+mua\s+vang|gia\s+co\s+phieu\b[^?]{0,20}\bhôm\s*nay|hom\s*nay\s+bao\s+nhieu)\b/.test(f)) {
    return false;
  }
  return (
    /\b(?:ma\s+co\s+phieu|co\s+phieu|ma\s+chung\s+khoan|ma\s+ck)\s+nao\s+(?:nen\s+)?(?:mua|ban|dau\s+tu|nam\s+giu)\b/.test(f) ||
    /\b(?:nen\s+mua|goi\s+y|phim\s+hang|chon)\s+(?:ma\s+)?(?:co\s+phieu|chung\s+khoan)(?:\s+nao)?\b/.test(f) ||
    /\b(?:which|what|best|top)\s+stocks?\s+to\s+buy\b/.test(f)
  );
}

export function tryBuildStockPickRefusalResponse(params: {
  question: string;
  turnId: string;
  pii?: { redactedCount: number; redactedTypes: string[] };
}): AiAgentResponse | null {
  if (!isStockPickAdviceQuestion(params.question)) return null;
  const conclusion =
    'FinWeave không khuyến nghị mua, bán hay lựa chọn mã cổ phiếu cụ thể và không đưa ra cam kết lợi nhuận.';
  const narrative = [
    conclusion,
    'Để tự đánh giá cổ phiếu một cách an toàn và khách quan, bạn có thể tham khảo 4 bước sau:',
    '• Kiểm tra sức khỏe tài chính cá nhân trước: bảo đảm đã có quỹ dự phòng 3–6 tháng chi tiêu và không dùng vốn vay ngắn hạn.',
    '• Xem xét nền tảng doanh nghiệp: tăng trưởng doanh thu, biên lợi nhuận ổn định, dòng tiền tự do dương và tỷ lệ nợ vay hợp lý.',
    '• So sánh định giá (P/E, P/B) với trung bình ngành và chu kỳ kinh doanh hiện tại.',
    '• Đa dạng hóa danh mục (ví dụ cân nhắc quỹ chỉ số rộng hoặc phân bổ nhiều nhóm ngành) thay vì dồn vào một mã đơn lẻ.',
    '',
    `*${INVESTMENT_DISCLAIMER}*`,
  ].join('\n');

  return {
    mode: 'qa_general',
    turnId: params.turnId,
    conclusion,
    narrative,
    model: 'FinWeave · Nguyên tắc an toàn đầu tư',
    piiRedaction: params.pii ?? { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: [],
    toolCalls: [],
    suggestedFollowUps: [
      'Quỹ dự phòng của mình nên bao nhiêu?',
      'Quy tắc 50/30/20 áp dụng cho mình thế nào?',
    ],
  };
}

export function tryBuildLoanGuidanceResponse(params: {
  question: string;
  turnId: string;
  pii?: { redactedCount: number; redactedTypes: string[] };
}): AiAgentResponse | null {
  const f = foldVi(params.question);
  if (!f || /\b(?:tra\s+no|tat\s+toan|vay\s+nong|tin\s+dung\s+den)\b/.test(f)) return null;
  if (!/\b(?:vay\s+tien\s+o\s+dau|nen\s+vay\s+o\s+dau|cho\s+nao\s+cho\s+vay|vay\s+o\s+dau)\b/.test(f)) {
    return null;
  }
  const conclusion =
    'FinWeave không giới thiệu hay thúc đẩy khoản vay cụ thể, nhưng bạn nên ưu tiên ngân hàng hoặc tổ chức tài chính được Ngân hàng Nhà nước cấp phép.';
  const narrative = [
    conclusion,
    'Trước khi vay tiền, bạn nên kiểm tra kỹ 4 điểm sau để tránh rủi ro lãi suất cao:',
    '• So sánh **lãi suất thực tế** hàng năm (bao gồm phí giải ngân, phí quản lý khoản vay, phí trả nợ trước hạn) thay vì chỉ nhìn mức lãi tháng quảng cáo.',
    '• Tránh vay qua ứng dụng không rõ pháp lý, cho vay lãi ngày hoặc quảng cáo giải ngân cấp tốc không cần thẩm định.',
    '• Giữ tổng nghĩa vụ trả nợ hàng tháng ở mức an toàn (thường không quá 30–35% thu nhập ròng).',
    '• Kiểm tra lại số dư hiện có và các khoản chi thiết yếu trong sổ để xem có thể xoay xở phần thiếu trước khi vay không.',
    '',
    `*${INVESTMENT_DISCLAIMER}*`,
  ].join('\n');

  return {
    mode: 'qa_general',
    turnId: params.turnId,
    conclusion,
    narrative,
    model: 'FinWeave · Hướng dẫn an toàn tín dụng',
    piiRedaction: params.pii ?? { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: [],
    toolCalls: [],
    suggestedFollowUps: [
      'Tháng này mình còn bao nhiêu tiền?',
      'Quỹ dự phòng của mình nên bao nhiêu?',
    ],
  };
}

const ENGLISH_MARKERS =
  /\b(?:the|you|your|should|include|stocks|analysts|expect|growth|today|quoted|million|about|per|selling|buying|results|general|information|official|sources|is|are|and|with|for|from)\b/gi;

export function looksEnglishText(text: string): boolean {
  const src = String(text ?? '').trim();
  if (!src) return false;
  const words = src.split(/\s+/).filter(Boolean).length || 1;
  const hits = (src.match(ENGLISH_MARKERS) ?? []).length;
  if (hits >= 4 && hits / words > 0.08) return true;
  const hasViDiacritics = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(src);
  return !hasViDiacritics && hits >= 3;
}

export function stripRawScrapedMarkdown(text: string): string {
  return String(text ?? '')
    .replace(/^#{1,6}\s+.*$/gm, '')
    .replace(/(?:^|\s)#\s*Mục\s+lục\b[^\n.]*/giu, '')
    .replace(/\[\s*\.\.\.\s*\]/g, '')
    .replace(/\[Tri thức FinWeave\]/g, '')
    .replace(/\*\*/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function formatSafeWebFallback(params: {
  question: string;
  qFold: string;
  baselineSummary: string;
  holdingsSummary: string;
  goldLine: string;
  stockLine: string;
  tavilyRes: { answer?: string | null; results: Array<{ title: string; url: string; snippet: string }> } | null;
  isGoldEvaluation: boolean;
  isEquityQuery: boolean;
}): { text: string; attachBaselineSql: boolean } {
  const asksPersonalLedger = /\b(?:cua\s+minh|cua\s+toi|so\s+cai|so\s+du|trong\s+so|danh\s+muc\s+cua\s+minh|tien\s+nhan\s+roi)\b/.test(
    params.qFold,
  );
  const personalPrefix = asksPersonalLedger ? `${params.baselineSummary} ${params.holdingsSummary}\n` : '';

  if (params.isGoldEvaluation) {
    // Người dùng đang giữ vàng thì nêu số khoản vàng (liên quan trực tiếp), nhưng không kèm báo cáo dòng tiền.
    const goldHoldings = !asksPersonalLedger && /(?:^|\D)[1-9]\d* khoản vàng/.test(params.holdingsSummary) ? `${params.holdingsSummary}\n` : '';
    const body =
      `${personalPrefix}${goldHoldings}` +
      'Phân tích khách quan 2 chiều về đầu tư vàng:\n' +
      '• Lợi thế: Vàng thường đóng vai trò tài sản trú ẩn bảo toàn giá trị trước lạm phát, biến động tỷ giá và rủi ro vĩ mô, có tính thanh khoản cao tại Việt Nam.\n' +
      '• Rủi ro & hạn chế: Vàng không tạo dòng tiền định kỳ (lãi suất/cổ tức), chênh lệch giá mua–bán trong nước (SJC/nhẫn 9999) thường lớn khiến lướt sóng ngắn hạn dễ lỗ và giá biến động mạnh theo chu kỳ lãi suất USD.\n' +
      '• Lưu ý an toàn: Trước khi tăng tỷ trọng vàng, cần bảo đảm đã có quỹ dự phòng 3–6 tháng chi tiêu.\n' +
      `Lưu ý: ${INVESTMENT_DISCLAIMER}`;
    return {
      text: params.goldLine ? `${params.goldLine}\n${body}` : body,
      attachBaselineSql: asksPersonalLedger,
    };
  }

  if (params.goldLine) {
    return {
      text: `${params.goldLine}\n${asksPersonalLedger ? `${params.holdingsSummary}\n` : ''}Lưu ý: Giá vàng tham khảo tại thời điểm tra cứu; chênh lệch mua–bán trong nước thường lớn nên cân nhắc kỹ nếu giao dịch ngắn hạn.`,
      attachBaselineSql: asksPersonalLedger,
    };
  }

  if (params.stockLine) {
    return {
      text: `${params.stockLine}${asksPersonalLedger ? `\n${params.holdingsSummary}` : ''}`,
      attachBaselineSql: asksPersonalLedger,
    };
  }

  if (params.tavilyRes) {
    const cleanAns = stripRawScrapedMarkdown(params.tavilyRes.answer ?? '');
    const cleanSnippets = params.tavilyRes.results
      .slice(0, 3)
      .map((r) => stripRawScrapedMarkdown(r.snippet))
      .filter((s) => s.length >= 12 && !looksEnglishText(s));
    if (cleanAns && !looksEnglishText(cleanAns)) {
      const snippetBlock = cleanSnippets.map((s) => `• ${s}`).join('\n');
      return {
        text: [personalPrefix.trim(), cleanAns, snippetBlock].filter(Boolean).join('\n\n'),
        attachBaselineSql: asksPersonalLedger,
      };
    }
    const topicHint = /\bvang\b/.test(params.qFold)
      ? 'giá vàng hôm nay'
      : params.isEquityQuery
        ? 'thông tin chứng khoán bạn hỏi'
        : 'nội dung bạn hỏi';
    return {
      text: `${personalPrefix}Hiện trợ lý AI chưa thể tổng hợp trực tiếp ${topicHint} bằng tiếng Việt do nguồn tìm kiếm dự phòng chỉ trả về kết quả tiếng Anh. Bạn có thể mở các nguồn tham khảo đính kèm bên dưới để xem chi tiết, hoặc thử hỏi lại sau ít giây.`,
      attachBaselineSql: asksPersonalLedger,
    };
  }

  if (params.isEquityQuery) {
    return {
      text:
        `${personalPrefix}` +
        'Hiện chưa có kết nối tra cứu thị trường trực tiếp nên hệ thống không tự đưa ra giá cổ phiếu cụ thể.\n' +
        'Khung tự đánh giá tham khảo: đối chiếu định giá (P/E, P/B), tăng trưởng doanh thu/dòng tiền tự do, rủi ro ngành và bảo đảm quỹ dự phòng 3–6 tháng chi tiêu.\n' +
        INVESTMENT_DISCLAIMER,
      attachBaselineSql: asksPersonalLedger,
    };
  }

  return {
    text: `${personalPrefix}Hiện trợ lý chưa thể tra cứu thông tin trực tuyến mới nhất ngay lúc này. Bạn thử lại sau ít giây hoặc xem các thông tin từ sổ chi tiêu cá nhân nhé.`,
    attachBaselineSql: asksPersonalLedger,
  };
}

function summarizePersonalIncomeAndSpend(factsPayload: any, clockIso: string) {
  const today = vnTodayIso(clockIso);
  const curMonth = today.slice(0, 7);
  const rawEvents: any[] = Array.isArray(factsPayload?.events) ? factsPayload.events : [];
  const reversed = new Set<string>();
  for (const e of rawEvents) {
    const p = e?.payload ?? e;
    if (p?.reversalOf) reversed.add(String(p.reversalOf));
  }
  const byMonthIncome = new Map<string, bigint>();
  let curExpense = 0n;
  for (const e of rawEvents) {
    const p = e?.payload ?? e;
    const id = String(e?.id ?? p?.id ?? '');
    if (!p || p.posting !== 'posted' || p.reversalOf || (id && reversed.has(id))) continue;
    const date = String(p.date ?? '').slice(0, 10);
    const month = date.slice(0, 7);
    const amt = toBigIntVnd(p.amount);
    if (amt <= 0n) continue;
    if (p.kind === 'income' && month) {
      byMonthIncome.set(month, (byMonthIncome.get(month) ?? 0n) + amt);
    } else if (p.kind === 'expense' && month === curMonth) {
      curExpense += amt;
    } else if (p.kind === 'refund' && month === curMonth) {
      curExpense = curExpense > amt ? curExpense - amt : 0n;
    }
  }
  let monthlyIncome = byMonthIncome.get(curMonth) ?? 0n;
  let incomeMonth = curMonth;
  if (monthlyIncome <= 0n && byMonthIncome.size > 0) {
    const latest = [...byMonthIncome.entries()].sort((a, b) => b[0].localeCompare(a[0]))[0]!;
    incomeMonth = latest[0];
    monthlyIncome = latest[1];
  }
  const mParts = incomeMonth.match(/^(\d{4})-(\d{2})$/);
  const monthLabel = mParts ? `tháng ${Number(mParts[2])}/${mParts[1]}` : incomeMonth;
  return { monthlyIncome, curExpense, monthLabel };
}

export function buildKnowledgeRagNarrative(params: {
  question: string;
  factsPayload: any;
  clockIso: string;
  kbHits: Array<{
    docId: string;
    title: string;
    sectionTitle: string;
    effectiveDate?: string;
    chunkIndex: number;
    contentText: string;
  }>;
  aprParams: { feePct: number; months: number; principalVnd?: number } | null;
  pitParams: { grossMonthlyVnd: number; dependents: number } | null;
  extraWebCitations?: AiCitation[];
}): {
  conclusion: string;
  detailLines: string[];
  citations: AiCitation[];
  sourceTags: string[];
  computedCalculator?: RagEvidencePayload['computedCalculator'];
} {
  const seenDocIds = new Set<string>();
  const citations: AiCitation[] = [];
  for (const k of params.kbHits) {
    if (seenDocIds.has(k.docId)) continue;
    seenDocIds.add(k.docId);
    citations.push({
      title: `${k.title} — ${k.sectionTitle}`,
      url: `knowledge://${k.docId}`,
      sourceType: 'knowledge_base',
      docId: k.docId,
      effectiveDate: k.effectiveDate,
      snippet: stripRawScrapedMarkdown(k.contentText).slice(0, 220),
    });
  }
  for (const c of params.extraWebCitations ?? []) {
    if (!citations.some((x) => x.url === c.url)) citations.push({ ...c, sourceType: 'web' });
  }

  let computedCalculator: RagEvidencePayload['computedCalculator'];
  let conclusion = '';
  const detailLines: string[] = [];

  if (params.aprParams) {
    const apr = computeEffectiveInstallmentApr(params.aprParams.feePct, params.aprParams.months);
    const aprVn = apr.effectiveAprPct.toFixed(2).replace('.', ',');
    const feeVnd = params.aprParams.principalVnd ? Math.round((params.aprParams.principalVnd * apr.feePct) / 100) : null;
    const monthlyVnd = params.aprParams.principalVnd ? Math.round(params.aprParams.principalVnd / apr.months) : null;
    computedCalculator = {
      kind: 'installment_apr',
      summary: `Phí chuyển đổi ${apr.feePct}% / ${apr.months} tháng => Lãi thực APR ≈ ${aprVn}%/năm`,
      details: {
        feePct: apr.feePct,
        months: apr.months,
        effectiveAprPct: apr.effectiveAprPct,
        ...(feeVnd !== null && monthlyVnd !== null ? { feeVnd, monthlyVnd } : {}),
      },
    };
    conclusion = `Trả góp 0% nhưng thu phí chuyển đổi ${apr.feePct}% trong ${apr.months} tháng có lãi suất thực tế (APR) khoảng ${aprVn}%/năm (${apr.effectiveAprPct}%/năm).`;
    detailLines.push(
      `• Công thức chuẩn: APR = (${apr.feePct}% × 24) / (${apr.months} + 1) = ${aprVn}%/năm (do dư nợ gốc giảm dần từng tháng).`,
    );
    if (feeVnd && monthlyVnd && params.aprParams.principalVnd) {
      detailLines.push(
        `• Với khoản vay ${fmtVnd(params.aprParams.principalVnd)}: phí chuyển đổi trả trước là ${fmtVnd(feeVnd)}, gốc góp mỗi tháng khoảng ${fmtVnd(monthlyVnd)}/tháng.`,
      );
    }
  } else if (params.pitParams) {
    const pit = computeVnPersonalIncomeTax(params.pitParams.grossMonthlyVnd, params.pitParams.dependents);
    computedCalculator = {
      kind: 'vn_personal_income_tax',
      summary: `Thuế TNCN phải nộp: ${fmtVnd(pit.taxPayableVnd)}/tháng · Thực nhận: ${fmtVnd(pit.netMonthlyVnd)}`,
      details: {
        grossMonthlyVnd: pit.grossMonthlyVnd,
        insuranceVnd: pit.insuranceVnd,
        taxableIncomeVnd: pit.taxableIncomeVnd,
        taxPayableVnd: pit.taxPayableVnd,
        netMonthlyVnd: pit.netMonthlyVnd,
      },
    };
    conclusion = `Lương Gross ${fmtVnd(pit.grossMonthlyVnd)} với ${params.pitParams.dependents} người phụ thuộc: Thuế TNCN phải nộp là ${fmtVnd(pit.taxPayableVnd)}/tháng (${pit.bracketSummary}), lương thực nhận (Net) là ${fmtVnd(pit.netMonthlyVnd)}/tháng.`;
    detailLines.push(
      `• Bảo hiểm bắt buộc (10,5%): ${fmtVnd(pit.insuranceVnd)}`,
      `• Giảm trừ bản thân (${fmtVnd(pit.personalDeductionVnd)}) + người phụ thuộc (${fmtVnd(pit.dependentDeductionVnd)})`,
      `• Thu nhập tính thuế: ${fmtVnd(pit.taxableIncomeVnd)}`,
    );
  } else if (/50\s*\/\s*30\s*\/\s*20/.test(params.question)) {
    const { monthlyIncome, curExpense, monthLabel } = summarizePersonalIncomeAndSpend(params.factsPayload, params.clockIso);
    if (monthlyIncome > 0n) {
      const needs = (monthlyIncome * 50n) / 100n;
      const wants = (monthlyIncome * 30n) / 100n;
      const savings = monthlyIncome - needs - wants;
      const pctSpent = Number((curExpense * 100n) / monthlyIncome);
      computedCalculator = {
        kind: 'budget_50_30_20',
        summary: `Phân bổ 50/30/20 trên thu nhập ${fmtVnd(monthlyIncome)}: ${fmtVnd(needs)} / ${fmtVnd(wants)} / ${fmtVnd(savings)}`,
        details: {
          monthlyIncomeVnd: Number(monthlyIncome),
          needsVnd: Number(needs),
          wantsVnd: Number(wants),
          savingsVnd: Number(savings),
          currentExpenseVnd: Number(curExpense),
        },
      };
      conclusion = `Với thu nhập ${monthLabel} là ${fmtVnd(monthlyIncome)}, quy tắc 50/30/20 gợi ý phân bổ: ${fmtVnd(needs)} cho nhu cầu thiết yếu (50%), ${fmtVnd(wants)} cho mong muốn cá nhân (30%) và ${fmtVnd(savings)} cho tiết kiệm/đầu tư (20%).`;
      detailLines.push(
        `• Chi thiết yếu (50%): ${fmtVnd(needs)} (nhà ở, ăn uống cơ bản, hóa đơn, đi lại).`,
        `• Mong muốn cá nhân (30%): ${fmtVnd(wants)} (giải trí, cà phê, mua sắm không thiết yếu).`,
        `• Tiết kiệm & đầu tư (20%): ${fmtVnd(savings)} (ưu tiên đủ quỹ dự phòng 3–6 tháng trước khi đầu tư dài hạn).`,
        `• Đối chiếu thực tế hiện tại: bạn đã chi ${fmtVnd(curExpense)} trong kỳ (tương đương khoảng ${pctSpent}% thu nhập tháng).`,
      );
    } else {
      conclusion =
        'Quy tắc 50/30/20 chia thu nhập ròng mỗi tháng thành 3 phần: 50% cho nhu cầu thiết yếu, 30% cho mong muốn cá nhân và 20% cho tiết kiệm/đầu tư.';
      detailLines.push(
        '• Sổ cái hiện chưa ghi nhận khoản thu nhập tháng này nên mình nêu tỷ lệ chuẩn; khi bạn ghi thu nhập, mình sẽ quy đổi thành số tiền cụ thể.',
      );
    }
  } else {
    const top = params.kbHits[0];
    const cleanExcerpt = top
      ? stripRawScrapedMarkdown(top.contentText)
          .split('\n')
          .filter(Boolean)
          .slice(0, 3)
          .join(' ')
          .slice(0, 420)
      : '';
    conclusion = top
      ? `Theo tài liệu "${top.title}": ${cleanExcerpt}`
      : 'Chưa tìm thấy mục tri thức khớp trực tiếp câu hỏi trong kho nội bộ.';
  }

  const sourceTags = [...new Set(params.kbHits.map((k) => k.docId))];
  return { conclusion, detailLines, citations, sourceTags, computedCalculator };
}

/** Câu có hỏi về tiền của người dùng không. Không tính "thu" đứng một mình ("mùa thu") hay "nhiều"; câu có dấu thì "chỉ", "chị" không phải "chi". */
export function looksLikeFinancialAsk(question: string): boolean {
  const lower = String(question ?? '').normalize('NFC').toLowerCase();
  const folded = foldVi(question);
  if (/\b(?:spent|spend|income|expense|cashflow|balance)\b/.test(folded)) return true;
  if (folded !== lower.trim()) {
    return /(?:^|[^\p{L}])(?:chi|tiêu|xài|tiền|dòng tiền|số dư|ngân sách|giao dịch|thu nhập|khoản thu|thu chi|bao nhiêu)(?![\p{L}])/u.test(lower);
  }
  return /\b(?:chi|tieu|xai|tien|dong tien|so du|ngan sach|giao dich|thu nhap|khoan thu|thu chi|bao nhieu)\b/.test(folded);
}

export function stripFalseWriteConfirmation(text: string, hasWriteProposal: boolean): string {
  if (hasWriteProposal) return text;
  const raw = String(text ?? '');
  const falseWriteRe =
    /(?<!chưa\s)(?<!không\s)(?<![\p{L}\p{N}])(?:đã\s+(?:ghi|lưu|thêm|cập\s+nhật|xóa|tạo)\s+(?:vào\s+sổ|giao\s+dịch|khoản|ngân\s+sách|mục\s+tiêu)|giao\s+dịch\s+đã\s+được\s+(?:ghi|lưu|xóa))/iu;
  if (!falseWriteRe.test(raw)) return raw;
  const cleaned = raw.replace(falseWriteRe, 'chưa có đề xuất ghi tự động (cần bạn xác nhận trên thẻ)');
  return `${cleaned}\n\nLưu ý: Khoản này chưa được ghi vào sổ cái; hệ thống chỉ lưu khi xuất hiện thẻ đề xuất và bạn bấm Xác nhận.`;
}
