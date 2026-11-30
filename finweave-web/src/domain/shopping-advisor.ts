import type { Store } from './model';
import { computeSafeToSpend } from '../../../packages/domain/src/safe-to-spend';
import { loadGovernanceState } from './data-governance';
import type { AiAgentResponse } from '../services/ai-agent';
import { buildTenProductCards, rankAndAttachOptions, type CatalogProductItem } from './shopping-catalog';
import { applyAffiliateLayer, evaluatePrePurchaseWarnings, isAffiliateFlagEnabledLocal, rankProductsNeutrally } from './shopping-governance';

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

export function tryBuildMockShoppingAdvisorResponse(
  question: string,
  store: Store,
  clockIso: string,
): AiAgentResponse | null {
  const f = fold(question);
  if (!SHOP_RE.test(f)) return null;

  const hasBudget = /\d+\s*(?:k|tr|trieu|cu|nghin|ngan)\b/u.test(f) || /\bduoi\s+\d+/u.test(f);
  const hasPurpose = /\b(?:van phong|hoc tap|gaming|chay bo|chong on|the thao|di lam|gia dinh)\b/u.test(f);
  const skip = /\b(?:bo qua|goi y luon)\b/.test(f);

  const gov = loadGovernanceState();
  const consentGranted = gov.consents.includes('personalized_advice' as any);
  const today = (clockIso || store.clock).slice(0, 10);

  let safeCtx = {
    consentGranted,
    consentNote: consentGranted
      ? 'Đã gắn số liệu Tiêu được và Tiền rảnh từ sổ hiện tại.'
      : 'Chưa bật đồng ý "Cá nhân hóa tư vấn" trong Quyền riêng tư, nên chưa chấm điểm khả năng chi trả theo sổ.',
    freeCashVnd: null as number | null,
    safeToSpendVnd: null as number | null,
    safeToSpendTodayVnd: null as number | null,
    monthlySurplusVnd: null as number | null,
  };

  let spendableList: bigint[] = [];
  if (consentGranted) {
    spendableList = store.accounts
      .filter((a) => !a.archived && ['cash', 'bank', 'wallet'].includes(a.kind))
      .map((a) => {
        let b = BigInt(a.opening || '0');
        for (const e of store.events) {
          if (e.posting !== 'posted' || e.reversal) continue;
          const v = BigInt(e.amount || '0');
          if (e.account === a.id) b += e.kind === 'income' || e.kind === 'refund' ? v : -v;
          if (e.to === a.id && e.kind === 'transfer') b += v;
        }
        return b > 0n ? b : 0n;
      });
    const sts = computeSafeToSpend({
      today,
      nextIncomeDate: null,
      spendableBalances: spendableList,
      creditCardDebt: 0n,
      obligations: [],
      sinkingUnfunded: 0n,
      goalUnfunded: 0n,
      essentialPerDay: 150_000n,
    });
    safeCtx = {
      consentGranted: true,
      consentNote: 'Đã gắn bối cảnh sổ cái theo đồng ý "Cá nhân hóa tư vấn".',
      freeCashVnd: Number(sts.tier3Free),
      safeToSpendVnd: Number(sts.safeToSpend),
      safeToSpendTodayVnd: Number(sts.safeToSpendToday),
      monthlySurplusVnd: sts.tier3Free > 0n ? Math.round(Number(sts.tier3Free) / 2) : 0,
    };
  }

  const calcSafeToSpendTodayAfter = (priceVnd: bigint): bigint | null => {
    if (!consentGranted) return null;
    const stsAfter = computeSafeToSpend({
      today,
      nextIncomeDate: null,
      spendableBalances: [...spendableList, -priceVnd],
      creditCardDebt: 0n,
      obligations: [],
      sinkingUnfunded: 0n,
      goalUnfunded: 0n,
      essentialPerDay: 150_000n,
    });
    return stsAfter.safeToSpendToday;
  };

  const questions: ShoppingClarificationQuestion[] = [];
  if (!hasBudget) {
    questions.push({ id: 'budget', label: 'Ngân sách dự kiến của bạn?', choices: ['Dưới 2 triệu', '2–5 triệu', '5–15 triệu'] });
  }
  if (!hasPurpose) {
    questions.push({ id: 'purpose', label: 'Mục đích chính khi dùng?', choices: ['Đi làm / học tập', 'Giải trí / thể thao'] });
  }
  if (questions.length >= 2 && !skip) {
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

  const rawItems = rankAndAttachOptions(buildTenProductCards(question, clockIso), {
    consentGranted: safeCtx.consentGranted,
    todayIso: today,
    freeCashVnd: safeCtx.freeCashVnd,
    safeToSpendVnd: safeCtx.safeToSpendVnd,
    monthlySurplusVnd: safeCtx.monthlySurplusVnd,
    calcSafeToSpendTodayAfter,
  });
  const neutralOrder = rankProductsNeutrally(
    rawItems.map((it) => ({ ...it, rating: parseFloat(it.ratingText) || 4.5 })),
  ).map((r) => {
    const pre = evaluatePrePurchaseWarnings({
      priceVnd: r.item.referencePriceVnd,
      safeToSpendVnd: safeCtx.safeToSpendVnd,
      todayIso: today,
    });
    return {
      ...r.item,
      ...(pre.saleTag ? { badge: pre.saleTag } : {}),
      ...(pre.shouldDefer && r.item.verdict === 'Nên mua' ? { verdict: 'Nên đợi' as const } : {}),
      prePurchaseWarnings: pre.warnings,
    };
  });
  const items = applyAffiliateLayer(neutralOrder, { affiliateEnabled: isAffiliateFlagEnabledLocal() });
  return {
    mode: 'shopping_decision',
    turnId: `shop-mock-rec-${Date.now()}`,
    conclusion: consentGranted ? 'Đã nạp 10 lựa chọn kèm bối cảnh tài chính.' : '10 gợi ý tham khảo (chưa bật cá nhân hóa).',
    narrative: `${safeCtx.consentNote} Giá hiển thị là giá tham khảo kèm thời điểm tra cứu.`,
    model: 'shopping-advisor-v2',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: ['shopping_context_loader', 'shopping_catalog_10'],
    toolCalls: [],
    suggestedFollowUps: [],
    shoppingAdvisor: {
      stage: 'recommendations',
      query: question,
      clarificationTurn: 1,
      canSkipToSuggestions: false,
      context: safeCtx,
      items,
      comparisonColumns: ['Sản phẩm', 'Giá tham khảo', 'Nhà bán', 'Đánh giá', 'Độ phù hợp'],
      disclaimer: 'FinWeave không bán hàng, không nhận tiền để xếp hạng. Giá là giá tham khảo.',
    },
  };
}
