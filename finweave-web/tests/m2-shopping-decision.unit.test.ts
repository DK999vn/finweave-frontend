import { describe, expect, it } from 'vitest';
import { fixture } from '../src/domain/fixtures';
import {
  analyzePriceSignal,
  classifyPurchaseTier,
  extractBudgetCapVnd,
  isShoppingDecisionQuery,
  simulatePurchaseDecision,
} from '../src/domain/shopping-decision';
import { askAiAgent, loadLocalWishlist, saveShoppingWishlistItem } from '../src/services/ai-agent';

describe('Sprint M2 Shopping Copilot, 3-Tier Affordability & Wishlist', () => {
  it('classifies all 3 tiers, detects Sale-Ao vs Mua ngay & simulates Tier 1/2/3 from F-MOMO-DEMO', () => {
    const store = fixture('F-MOMO-DEMO');
    expect(classifyPurchaseTier(890_000, 'Mua chuột gaming 890k')).toBe('tier1_retail');
    expect(classifyPurchaseTier(4_200_000, 'Tai nghe chống ồn Sony')).toBe('tier1_retail');
    expect(classifyPurchaseTier(6_200_000, 'Tai nghe chống ồn Sony')).toBe('tier2_lifestyle_travel');
    expect(classifyPurchaseTier(740_000_000, 'Mua ô tô Mazda CX-5')).toBe('tier3_major_asset');

    expect(analyzePriceSignal(3_690_000, [4_390_000, 4_290_000, 4_190_000, 4_250_000]).verdict).toBe('great_deal_buy_now');
    expect(analyzePriceSignal(5_100_000, [4_200_000, 4_300_000, 4_150_000, 4_250_000]).verdict).toBe('overpriced_wait');

    const sim6 = simulatePurchaseDecision(
      store,
      { title: 'Tai nghe Sony WH-CH720N', priceVnd: 3_490_000, category: 'Công nghệ' },
      { clockIso: store.clock, installmentMonths: 6, conversionFeePct: 3.5 },
    );
    const sim12 = simulatePurchaseDecision(
      store,
      { title: 'Tai nghe Sony WH-CH720N', priceVnd: 3_490_000, category: 'Công nghệ' },
      { clockIso: store.clock, installmentMonths: 12, conversionFeePct: 3.5 },
    );
    expect(sim6.options).toHaveLength(3);
    const inst6 = sim6.options.find((o) => o.id === 'installment_0pct')!;
    const inst12 = sim12.options.find((o) => o.id === 'installment_0pct')!;
    expect(inst12.monthlyPaymentVnd).toBeLessThan(inst6.monthlyPaymentVnd);
    expect(sim6.affordabilityScore).toBeGreaterThanOrEqual(0);
    expect(sim6.affordabilityScore).toBeLessThanOrEqual(100);

    const carSim = simulatePurchaseDecision(
      store,
      { title: 'Mazda CX-5 Deluxe', priceVnd: 749_000_000, category: 'Ô tô', query: 'Mua xe ô tô 749 triệu' },
      { clockIso: store.clock, installmentMonths: 48, downPaymentPct: 30 },
    );
    expect(carSim.tier).toBe('tier3_major_asset');
    expect(carSim.tco).toBeDefined();
    expect(carSim.tco!.rollingPriceVnd).toBeGreaterThan(749_000_000);
    expect(carSim.tco!.projectedDtiPct).toBeGreaterThan(0);
  });

  it('askAiAgent handles shopping prompt, Step 3 budget cap CoT edit & preserves goal_planning', async () => {
    const store = fixture('F-MOMO-DEMO');
    const q = 'Tìm giúp mình tai nghe chống ồn khoảng 4 triệu đáng mua nhất, xem tháng này ví mình mua nổi không?';
    const res = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: null,
      actorId: 'u1',
      store,
      question: q,
      clockIso: store.clock,
    });
    expect(res.mode).toBe('shopping_decision');
    // FR-SHOP-03: tối đa 10 thẻ, ít nhất 2 để so sánh (trước đây cắt cứng còn 3).
    expect(res.shoppingDecision?.products.length).toBeGreaterThanOrEqual(2);
    expect(res.shoppingDecision?.products.length).toBeLessThanOrEqual(10);

    const edited = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: null,
      actorId: 'u1',
      store,
      question: 'Sửa bước 3: Chỉ tìm dưới 2,5 triệu',
      clockIso: store.clock,
      editStep: {
        stepNo: 3,
        instruction: 'Chỉ tìm dưới 2,5 triệu',
        baseQuestion: q,
        priorSteps: res.reasoningSteps,
      },
    });
    expect(edited.mode).toBe('shopping_decision');
    expect(extractBudgetCapVnd('Chỉ tìm dưới 2,5 triệu')).toBe(2_500_000);
    expect(edited.shoppingDecision?.products.every((p) => p.priceVnd <= 2_500_000)).toBe(true);

    // Goal query must NOT route to shopping
    expect(isShoppingDecisionQuery('Lập kế hoạch mua nhà 2 tỷ trong 5 năm')).toBe(false);
    const goalRes = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: null,
      actorId: 'u1',
      store,
      question: 'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
      clockIso: store.clock,
    });
    expect(goalRes.mode).toBe('goal_planning');
  });

  it('saves shopping wishlist entry cleanly in synthetic_mock mode', async () => {
    const store = fixture('F-MOMO-DEMO');
    const mem: Record<string, string> = {};
    const prevStorage = (globalThis as any).localStorage;
    if (!prevStorage || typeof prevStorage.setItem !== 'function') {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
          getItem: (k: string) => (k in mem ? mem[k] : null),
          setItem: (k: string, v: string) => {
            mem[k] = String(v);
          },
          removeItem: (k: string) => {
            delete mem[k];
          },
        },
      });
    }
    const res = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: null,
      actorId: 'u1',
      store,
      // Câu "Tư vấn mua ..." giờ đi luồng shopping-advisor v2 (thẻ shoppingAdvisor). Wishlist nhận sản phẩm của
      // luồng shoppingDecision, nên dùng câu hỏi của luồng đó.
      question: 'Tìm giúp mình tai nghe chống ồn khoảng 4 triệu đáng mua nhất, xem tháng này ví mình mua nổi không?',
      clockIso: store.clock,
    });
    expect(res.shoppingDecision).toBeTruthy();
    const first = res.shoppingDecision!.products[0];
    const saved = await saveShoppingWishlistItem({
      mode: 'synthetic_mock',
      item: first,
      targetPriceVnd: Math.round(first.priceVnd * 0.9),
    });
    expect(saved.title).toBe(first.title);
    expect(saved.autoAlertEnabled).toBe(true);
    expect(loadLocalWishlist().length).toBeGreaterThanOrEqual(1);
    if (!prevStorage || typeof prevStorage.setItem !== 'function') {
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevStorage });
    }
  });
});
