import type { Store } from './model';
import { safeToSpendFor } from './safe-to-spend';
import { paydayDay, readPayday } from '../services/payday';
import { loadGovernanceState } from './data-governance';
import type { AiAgentResponse } from '../services/ai-agent';
import type { CatalogProductItem } from './shopping-catalog';

export interface ShoppingClarificationQuestion {
  id: 'budget' | 'purpose' | 'priority' | 'timing';
  label: string;
  choices: string[];
}

export interface ShoppingAdvisorPayload {
  stage: 'clarification' | 'recommendations';
  query: string;
  clarificationTurn: number;
  questions?: ShoppingClarificationQuestion[];
  canSkipToSuggestions: boolean;
  context: {
    consentGranted: boolean;
    consentNote: string;
    freeCashVnd: number | null;
    safeToSpendVnd: number | null;
    safeToSpendTodayVnd: number | null;
    monthlySurplusVnd: number | null;
  };
  items: CatalogProductItem[];
  comparisonColumns: string[];
  disclaimer: string;
}

const fold = (s: string): string =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const SHOP_RE =
  /\b(?:mua tai nghe|tim tai nghe|mua laptop|tim laptop|mua dien thoai|mua iphone|tim mua|tu van mua|co nen mua|chon mua|so sanh gia|bo qua, goi y luon)\b/u;

export function budgetChoicesForQuery(foldedQuery: string): string[] {
  if (/\b(?:o\s*to|xe\s*hoi|xe\s*may|vinfast|sh|vespa|lead|vision|exciter|vario|air\s*blade)\b/.test(foldedQuery)) {
    return ['Dưới 30 triệu', '30–60 triệu', '60–120 triệu', 'Trên 120 triệu'];
  }
  if (/\b(?:laptop|macbook|pc|may\s*tinh|thinkpad|ultrabook|gaming\s*laptop)\b/.test(foldedQuery)) {
    return ['Dưới 15 triệu', '15–25 triệu', '25–40 triệu', 'Trên 40 triệu'];
  }
  if (/\b(?:dien\s*thoai|iphone|samsung|galaxy|xiaomi|oppo|smartphone|ipad|may\s*tinh\s*bang|tablet)\b/.test(foldedQuery)) {
    return ['Dưới 5 triệu', '5–12 triệu', '12–25 triệu', 'Trên 25 triệu'];
  }
  if (/\b(?:tai\s*nghe|headphone|earbud|airpods|chuot|ban\s*phim|loa|dong\s*ho|phu\s*kien)\b/.test(foldedQuery)) {
    return ['Dưới 500 nghìn', '500 nghìn – 2 triệu', '2–5 triệu', 'Trên 5 triệu'];
  }
  return ['Dưới 2 triệu', '2–5 triệu', '5–15 triệu', 'Trên 15 triệu'];
}

export function tryBuildMockShoppingAdvisorResponse(
  question: string,
  store: Store,
  clockIso: string,
): AiAgentResponse | null {
  const f = fold(question);
  if (/\b(?:lai\s*suat\s*thuc|apr|phi\s*chuyen\s*doi)\b/.test(f)) return null;
  if (!SHOP_RE.test(f)) return null;

  const hasBudget = /\d+\s*(?:k|tr|trieu|cu|nghin|ngan)\b/u.test(f) || /\bduoi\s+\d+/u.test(f);
  const hasPurpose = /\b(?:van phong|hoc tap|gaming|chay bo|chong on|the thao|di lam|gia dinh)\b/u.test(f);
  const skip = /\b(?:bo qua|goi y luon)\b/.test(f);

  const gov = loadGovernanceState();
  const consentGranted = gov.consents.includes('personalized_advice' as any);
  const consentNoteBase = consentGranted
    ? 'Đã gắn bối cảnh sổ cái theo đồng ý "Cá nhân hóa tư vấn".'
    : 'Chưa bật đồng ý "Cá nhân hóa tư vấn" trong Quyền riêng tư, nên chưa chấm điểm khả năng chi trả theo sổ.';

  let safeCtx = {
    consentGranted,
    consentNote: consentNoteBase,
    freeCashVnd: null as number | null,
    safeToSpendVnd: null as number | null,
    safeToSpendTodayVnd: null as number | null,
    monthlySurplusVnd: null as number | null,
  };

  // M04-T06: dùng đúng hàm của Tổng quan để số liệu đồng nhất.
  const payday = paydayDay(readPayday());
  if (consentGranted) {
    const sts = safeToSpendFor(store, payday);
    safeCtx = {
      consentGranted: true,
      consentNote: 'Đã gắn bối cảnh sổ cái theo đồng ý "Cá nhân hóa tư vấn".',
      freeCashVnd: Number(sts.tier3Free),
      safeToSpendVnd: Number(sts.safeToSpend),
      safeToSpendTodayVnd: Number(sts.safeToSpendToday),
      monthlySurplusVnd: sts.tier3Free > 0n ? Math.round(Number(sts.tier3Free) / 2) : 0,
    };
  }

  const questions: ShoppingClarificationQuestion[] = [];
  if (!hasBudget) {
    questions.push({ id: 'budget', label: 'Ngân sách dự kiến của bạn?', choices: budgetChoicesForQuery(f) });
  }
  if (!hasPurpose) {
    questions.push({ id: 'purpose', label: 'Mục đích chính khi dùng?', choices: ['Đi làm / học tập', 'Giải trí / thể thao'] });
  }
  if ((hasBudget && /\b(?:co on|co nen|mua noi|du tien|bay gio|luc nay|hien tai)\b/.test(f)) || skip || !(questions.length >= 2)) {
    return null;
  }
  return {
    mode: 'shopping_decision',
    turnId: `shop-mock-${Date.now()}`,
    conclusion: 'Làm rõ nhanh nhu cầu mua sắm.',
    narrative: `Bạn chọn giúp 1–2 tiêu chí bên dưới hoặc bấm "Bỏ qua, gợi ý luôn". ${safeCtx.consentGranted ? '' : safeCtx.consentNote}`.trim(),
    model: 'shopping-advisor-v2',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: ['shopping_clarify'],
    toolCalls: [],
    suggestedFollowUps: ['Bỏ qua, gợi ý luôn', ...questions[0]!.choices.slice(0, 2)],
    shoppingAdvisor: {
      stage: 'clarification',
      query: question,
      clarificationTurn: 1,
      questions: questions.slice(0, 3),
      canSkipToSuggestions: true,
      context: safeCtx,
      items: [],
      comparisonColumns: [],
      disclaimer: 'FinWeave không bán hàng, không nhận tiền để xếp hạng sản phẩm.',
    },
  };
}
