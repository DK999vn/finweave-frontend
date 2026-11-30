import type { Tx } from './uow.ts';
import type { AiAgentResponse } from './ai-function-calling.ts';
import { safeSubquery } from './uow.ts';
import { buildTenProductCards, rankAndAttachOptions, type CatalogProductItem } from './shopping-catalog.ts';
import { applyAffiliateLayer, evaluatePrePurchaseWarnings, isAffiliateFlagEnabled, rankProductsNeutrally } from './shopping-governance.ts';

function computeSafeToSpendSnapshot(spendableBalances: readonly bigint[]): {
  safeToSpend: bigint;
  safeToSpendToday: bigint;
  tier3Free: bigint;
} {
  const daysLeft = 30n;
  const essentialPerDay = 150_000n;
  const spendable = spendableBalances.reduce((s, v) => s + v, 0n);
  const safeToSpend = spendable;
  const q = safeToSpend / daysLeft;
  const safeToSpendToday = safeToSpend % daysLeft !== 0n && safeToSpend < 0n ? q - 1n : q;
  return { safeToSpend, safeToSpendToday, tier3Free: safeToSpend - essentialPerDay * daysLeft };
}

export interface ShoppingClarificationQuestion {
  id: 'budget' | 'purpose' | 'priority' | 'timing';
  label: string;
  choices: string[];
}

export interface ShoppingFinancialContext {
  consentGranted: boolean;
  consentNote: string;
  todayIso: string;
  freeCashVnd: bigint | null;
  safeToSpendVnd: bigint | null;
  safeToSpendTodayVnd: bigint | null;
  monthlySurplusVnd: bigint | null;
  categoryBudgetRemainingVnd: bigint | null;
  activeGoalCount: number;
  wishlistCount: number;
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

export interface ShoppingAdvisorResponse extends AiAgentResponse {
  shoppingAdvisor: ShoppingAdvisorPayload;
}

const fold = (s: string): string =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const SHOPPING_QUERY_RE =
  /\b(?:mua tai nghe|tim tai nghe|mua laptop|tim laptop|mua dien thoai|mua iphone|tim mua|tu van mua|co nen mua|chon mua|so sanh gia|nen mua .* khong|bo qua, goi y luon|goi y luon)\b/u;

export function looksLikeShoppingAdvisorQuery(question: string): boolean {
  return SHOPPING_QUERY_RE.test(fold(question));
}

export function buildShoppingClarification(
  question: string,
  turn = 1,
): { needsClarification: boolean; questions: ShoppingClarificationQuestion[] } {
  const f = fold(question);
  if (turn > 2 || /\b(?:bo qua|goi y luon)\b/.test(f)) {
    return { needsClarification: false, questions: [] };
  }
  const hasBudget = /\d+\s*(?:k|tr|trieu|cu|nghin|ngan|dong|₫|đ)\b/u.test(f) || /\bduoi\s+\d+/u.test(f);
  const hasPurpose = /\b(?:van phong|hoc tap|choi game|gaming|chay bo|chong on|the thao|di lam|chup anh|nha bep)\b/u.test(f);
  const hasTiming = /\b(?:ngay|hom nay|tuan nay|thang sau|doi sale|chua gap|khong gap)\b/u.test(f);

  const questions: ShoppingClarificationQuestion[] = [];
  if (!hasBudget) {
    questions.push({
      id: 'budget',
      label: 'Ngân sách dự kiến của bạn là bao nhiêu?',
      choices: ['Dưới 2 triệu', '2–5 triệu', '5–15 triệu', 'Trên 15 triệu'],
    });
  }
  if (!hasPurpose) {
    questions.push({
      id: 'purpose',
      label: 'Mục đích sử dụng chính là gì?',
      choices: ['Đi làm / học tập', 'Giải trí / thể thao', 'Dùng gia đình'],
    });
  }
  if (!hasTiming && questions.length < 3) {
    questions.push({
      id: 'timing',
      label: 'Bạn cần mua gấp không?',
      choices: ['Cần tuần này', 'Chờ được tới lương / đợt giảm giá'],
    });
  }
  return { needsClarification: questions.length >= 2, questions: questions.slice(0, 3) };
}

export async function loadShoppingFinancialContext(
  tx: Tx | null | undefined,
  workspaceId: string,
  clockIso: string,
  factsPayload: any,
): Promise<ShoppingFinancialContext> {
  const todayIso = (clockIso || new Date().toISOString()).slice(0, 10);
  let consentGranted = Boolean(factsPayload?.consents?.includes?.('personalized_advice'));
  if (tx && workspaceId) {
    const row = await safeSubquery(
      tx,
      'shop_consent',
      async () => {
        const res = await tx.query(
          `SELECT purposes FROM fw_ai.user_data_consents WHERE workspace_id = $1 ORDER BY granted_at DESC LIMIT 1`,
          [workspaceId],
        );
        return res.rows[0]?.purposes as string[] | undefined;
      },
      undefined,
    );
    if (Array.isArray(row)) consentGranted = row.includes('personalized_advice');
  }

  if (!consentGranted) {
    return {
      consentGranted: false,
      consentNote:
        'Chưa bật đồng ý "Cá nhân hóa tư vấn" trong Quyền riêng tư (/me/privacy), nên trợ lý chỉ gợi ý sản phẩm tham khảo và chưa chấm điểm khả năng chi trả theo sổ của bạn.',
      todayIso,
      freeCashVnd: null,
      safeToSpendVnd: null,
      safeToSpendTodayVnd: null,
      monthlySurplusVnd: null,
      categoryBudgetRemainingVnd: null,
      activeGoalCount: 0,
      wishlistCount: 0,
    };
  }

  const accounts: any[] = Array.isArray(factsPayload?.accounts) ? factsPayload.accounts : [];
  const spendableBalances: bigint[] = [];
  for (const a of accounts) {
    const p = a?.payload ?? a;
    if (p?.archived) continue;
    if (!['cash', 'bank', 'wallet'].includes(String(p?.kind ?? 'bank'))) continue;
    let bal = BigInt(String(p?.opening?.value ?? p?.openingBalance?.value ?? p?.opening ?? '0').replace(/[^\d-]/g, '') || '0');
    for (const ev of Array.isArray(factsPayload?.events) ? factsPayload.events : []) {
      const ep = ev?.payload ?? ev;
      if (ep?.posting !== 'posted' || ep?.reversalOf) continue;
      const amt = BigInt(String(ep?.amount?.value ?? ep?.amount ?? '0').replace(/[^\d]/g, '') || '0');
      if (ep?.accountId === a.id || ep?.account === a.id) {
        if (ep?.kind === 'income' || ep?.kind === 'refund') bal += amt;
        else if (ep?.kind === 'expense' || ep?.kind === 'transfer') bal -= amt;
      }
      if ((ep?.toAccountId === a.id || ep?.to === a.id) && ep?.kind === 'transfer') bal += amt;
    }
    if (bal > 0n) spendableBalances.push(bal);
  }
  const sts = computeSafeToSpendSnapshot(spendableBalances);
  return {
    consentGranted: true,
    consentNote: 'Đã áp dụng bối cảnh sổ cái theo đồng ý "Cá nhân hóa tư vấn".',
    todayIso,
    freeCashVnd: sts.tier3Free,
    safeToSpendVnd: sts.safeToSpend,
    safeToSpendTodayVnd: sts.safeToSpendToday,
    monthlySurplusVnd: sts.tier3Free > 0n ? sts.tier3Free / 2n : 0n,
    categoryBudgetRemainingVnd: null,
    activeGoalCount: Array.isArray(factsPayload?.goals) ? factsPayload.goals.length : 0,
    wishlistCount: Array.isArray(factsPayload?.wishlist) ? factsPayload.wishlist.length : 0,
  };
}

export async function tryHandleShoppingAdvisor(params: {
  tx?: Tx | null;
  workspaceId: string;
  clockIso: string;
  question: string;
  factsPayload: any;
  clarificationTurn?: number;
  hasEditStep?: boolean;
}): Promise<ShoppingAdvisorResponse | null> {
  if (params.hasEditStep || !looksLikeShoppingAdvisorQuery(params.question)) return null;
  const clar = buildShoppingClarification(params.question, params.clarificationTurn ?? 1);
  const ctx = await loadShoppingFinancialContext(params.tx, params.workspaceId, params.clockIso, params.factsPayload);

  if (clar.needsClarification) {
    return {
      mode: 'shopping_decision',
      turnId: `shop-clar-${Date.now()}`,
      conclusion: 'Làm rõ nhanh nhu cầu mua sắm (tối đa 3 câu).',
      narrative: `Để gợi ý 10 lựa chọn sát nhu cầu nhất, bạn chọn giúp vài tiêu chí bên dưới hoặc bấm "Bỏ qua, gợi ý luôn". ${ctx.consentGranted ? '' : ctx.consentNote}`.trim(),
      model: 'shopping-advisor-v2',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      outputVerified: true,
      toolsUsed: ['shopping_clarify'],
      toolCalls: [],
      suggestedFollowUps: ['Bỏ qua, gợi ý luôn', ...clar.questions[0]!.choices.slice(0, 2)],
      shoppingAdvisor: {
        stage: 'clarification',
        query: params.question,
        clarificationTurn: params.clarificationTurn ?? 1,
        questions: clar.questions,
        canSkipToSuggestions: true,
        context: {
          consentGranted: ctx.consentGranted,
          consentNote: ctx.consentNote,
          freeCashVnd: ctx.freeCashVnd !== null ? Number(ctx.freeCashVnd) : null,
          safeToSpendVnd: ctx.safeToSpendVnd !== null ? Number(ctx.safeToSpendVnd) : null,
          safeToSpendTodayVnd: ctx.safeToSpendTodayVnd !== null ? Number(ctx.safeToSpendTodayVnd) : null,
          monthlySurplusVnd: ctx.monthlySurplusVnd !== null ? Number(ctx.monthlySurplusVnd) : null,
        },
        items: [],
        comparisonColumns: [],
        disclaimer: 'FinWeave không bán hàng, không nhận tiền để xếp hạng sản phẩm.',
      },
    };
  }

  const rawItems = rankAndAttachOptions(buildTenProductCards(params.question, params.clockIso), {
    consentGranted: ctx.consentGranted,
    todayIso: ctx.todayIso,
    freeCashVnd: ctx.freeCashVnd,
    safeToSpendVnd: ctx.safeToSpendVnd,
    monthlySurplusVnd: ctx.monthlySurplusVnd,
  });
  const safeVnd = ctx.safeToSpendVnd !== null ? Number(ctx.safeToSpendVnd) : null;
  const catRemVnd = ctx.categoryBudgetRemainingVnd !== null ? Number(ctx.categoryBudgetRemainingVnd) : null;
  const neutralOrder = rankProductsNeutrally(
    rawItems.map((it) => ({ ...it, rating: parseFloat(it.ratingText) || 4.5 })),
  ).map((r) => {
    const pre = evaluatePrePurchaseWarnings({
      priceVnd: r.item.referencePriceVnd,
      safeToSpendVnd: safeVnd,
      categoryRemainingBudgetVnd: catRemVnd,
      todayIso: ctx.todayIso,
    });
    return {
      ...r.item,
      ...(pre.saleTag ? { badge: pre.saleTag } : {}),
      ...(pre.shouldDefer && r.item.verdict === 'Nên mua' ? { verdict: 'Nên đợi' as const } : {}),
      prePurchaseWarnings: pre.warnings,
    };
  });
  const items = applyAffiliateLayer(neutralOrder, { affiliateEnabled: isAffiliateFlagEnabled() });
  return {
    mode: 'shopping_decision',
    turnId: `shop-rec-${Date.now()}`,
    conclusion: ctx.consentGranted
      ? 'Đã tổng hợp 10 lựa chọn phù hợp kèm bảng so sánh.'
      : '10 gợi ý tham khảo (chưa bật cá nhân hóa theo sổ).',
    narrative: `${ctx.consentNote} Giá hiển thị là giá tham khảo kèm thời điểm tra cứu.`,
    model: 'shopping-advisor-v2',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: ['shopping_context_loader', 'shopping_catalog_10'],
    toolCalls: [],
    suggestedFollowUps: [],
    shoppingAdvisor: {
      stage: 'recommendations',
      query: params.question,
      clarificationTurn: params.clarificationTurn ?? 1,
      canSkipToSuggestions: false,
      context: {
        consentGranted: ctx.consentGranted,
        consentNote: ctx.consentNote,
        freeCashVnd: ctx.freeCashVnd !== null ? Number(ctx.freeCashVnd) : null,
        safeToSpendVnd: ctx.safeToSpendVnd !== null ? Number(ctx.safeToSpendVnd) : null,
        safeToSpendTodayVnd: ctx.safeToSpendTodayVnd !== null ? Number(ctx.safeToSpendTodayVnd) : null,
        monthlySurplusVnd: ctx.monthlySurplusVnd !== null ? Number(ctx.monthlySurplusVnd) : null,
      },
      items,
      comparisonColumns: ['Sản phẩm', 'Giá tham khảo', 'Nhà bán', 'Đánh giá', 'Độ phù hợp'],
      disclaimer: 'FinWeave không bán hàng, không nhận tiền để xếp hạng. Mọi mức giá là giá tham khảo.',
    },
  };
}
