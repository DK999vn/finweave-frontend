import { fmtVnd } from './ai-planning-engine.ts';
import { validateOutputGuardrails } from './ai-guardrails.ts';
import { searchTavilyWeb } from './ai-fallback-providers.ts';
import { buildLiveMarketFallbackLines, extractRequestedStockSymbols } from './ai-market-quote-fallback.ts';
import type { StructuredQueryResult } from './ai-text-to-sql.ts';
import type { FinancialForecastRadar } from './ai-forecasting.ts';
import type { AiAgentResponse, AiCitation, LiveMarketQuoteSummary, ReasoningStep } from './ai-function-calling.ts';
import {
  buildCuratedShoppingCatalog,
  simulatePurchaseDecision,
  tierDisplayLabel,
  type PaymentPerkRule,
  type ShoppingProductOption,
} from './shopping-decision.ts';
import { extractShoppingBudget, isDirectAffordabilityQuery, pickFeaturedProduct } from './shopping-helpers.ts';
import { extractShoppingKeyword } from './shopping-retail-search.ts';

const foldText = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();

export async function runReActWebSearchFallback(params: {
  subQ: string;
  fullQuestion: string;
  collectLiveMarket: (includeGold: boolean, stockSymbols: string[]) => Promise<{ quotes: any[]; summaries: LiveMarketQuoteSummary[]; warnings: string[] }>;
  fetcher?: typeof fetch;
  webSearchFetcher?: typeof fetch;
}): Promise<
  | { ok: true; summary: string; outputPayload: Record<string, unknown>; citations: AiCitation[]; liveMarketQuotes: LiveMarketQuoteSummary[] }
  | { ok: false; summary: string; outputPayload: Record<string, unknown> }
> {
  const f = foldText(`${params.fullQuestion} ${params.subQ}`);
  const wantsGold = /\b(?:vang|pnj|sjc|btmc)\b/.test(f);
  const stockSymbols = extractRequestedStockSymbols(`${params.fullQuestion} ${params.subQ}`);
  const liveQuotes: LiveMarketQuoteSummary[] = [];
  const webCitations: AiCitation[] = [];

  if (wantsGold || stockSymbols.length > 0) {
    const live = await buildLiveMarketFallbackLines({
      question: params.fullQuestion,
      wantsGold,
      stockSymbols,
      collectLiveMarket: params.collectLiveMarket,
    });
    liveQuotes.push(...live.quotes);
    if (live.citations.length) webCitations.push(...live.citations.map((c) => ({ ...c, sourceType: 'web' as const })));
    if (live.goldLine || live.stockLine) {
      return {
        ok: true,
        summary: 'Lấy giá thị trường trực tiếp từ nguồn PNJ/BTMC/VNDIRECT.',
        outputPayload: {
          __source: 'web',
          available: true,
          provider: 'live_market',
          summary: [live.goldLine, live.stockLine].filter(Boolean).join('\n'),
          citations: webCitations,
        },
        citations: webCitations,
        liveMarketQuotes: liveQuotes,
      };
    }
  }

  const tavily = await searchTavilyWeb({ query: params.subQ, fetcher: params.webSearchFetcher ?? params.fetcher });
  if (tavily && (tavily.answer || tavily.results.length > 0)) {
    for (const r of tavily.results) {
      webCitations.push({ title: r.title, url: r.url, sourceType: 'web', snippet: r.snippet });
    }
    return {
      ok: true,
      summary: `Thu thập ${tavily.results.length} nguồn web qua Tavily Search.`,
      outputPayload: {
        __source: 'web',
        available: true,
        provider: 'tavily',
        summary: tavily.answer || tavily.results.map((r) => `${r.title}: ${r.snippet}`).join(' | '),
        results: tavily.results.slice(0, 4).map((r) => ({ title: r.title, url: r.url, snippet: r.snippet })),
        citations: webCitations,
      },
      citations: webCitations,
      liveMarketQuotes: liveQuotes,
    };
  }

  return {
    ok: false,
    summary: 'Google Search và Tavily đều chưa tra được dữ liệu trực tuyến lúc này.',
    outputPayload: {
      __source: 'web',
      available: false,
      reason: 'live_search_unavailable',
      guidance:
        'Hiện chưa tra cứu được số liệu thị trường mới nhất từ nguồn trực tuyến. Trả lời tự nhiên bằng tiếng Việt, nêu rõ mình chưa tra được số liệu mới hôm nay và không bịa con số cụ thể.',
    },
  };
}

export function buildRadarDetailedLines(forecastRadar: FinancialForecastRadar): { conclusion: string; lines: string[] } {
  const bills = forecastRadar.recurringBills.upcoming30d;
  const creeps = forecastRadar.recurringBills.priceCreepAlerts;
  const firstRepurchase = forecastRadar.repurchaseAlerts[0];
  const firstBill = bills[0];
  const conclusion = `Radar dự báo: Tiêu được ${fmtVnd(forecastRadar.cashflowForecast.safeToSpendVnd)} · Đủ chi khoảng ${forecastRadar.runway.runwayDays} ngày (đến ${forecastRadar.runway.zeroBalanceDate.split('-').reverse().join('/')}) · ${bills.length} hóa đơn định kỳ sắp đến hạn${firstBill ? ` (gần nhất: ${firstBill.merchant} ~${fmtVnd(firstBill.expectedAmountVnd)} sau ${firstBill.daysUntilDue} ngày)` : ''}.`;
  const lines: string[] = [conclusion];
  if (bills.length) {
    lines.push('• Hóa đơn & khoản định kỳ sắp tới (30 ngày):');
    for (const b of bills.slice(0, 5)) {
      const [y, m, d] = b.dueDate.split('-');
      const vnDate = d && m ? `${d}/${m}/${y}` : b.dueDate;
      lines.push(`  - ${b.merchant}: dự kiến ${vnDate} (còn ${b.daysUntilDue} ngày) · ~${fmtVnd(b.expectedAmountVnd)}`);
    }
  } else {
    lines.push('• Hóa đơn định kỳ sắp tới: chưa phát hiện hóa đơn lặp lại trong 30 ngày tới.');
  }
  if (creeps.length) {
    for (const c of creeps.slice(0, 3)) {
      lines.push(`• Cảnh báo tăng phí: ${c.merchant} tăng +${c.increasePct.toFixed(1).replace('.', ',')}% (${fmtVnd(c.previousMedianVnd)} → ${fmtVnd(c.latestAmountVnd)}).`);
    }
  } else {
    lines.push('• Biến động phí ẩn: chưa ghi nhận hóa đơn tăng phí bất thường (>10%).');
  }
  if (firstRepurchase) {
    lines.push(`• Chu kỳ mua lại: ${firstRepurchase.itemName} dự kiến hết sau ${firstRepurchase.daysUntilDepletion} ngày (${firstRepurchase.nextExpectedDate}).`);
  }
  if (forecastRadar.seasonalAlerts[0]) {
    lines.push(`• Mùa vụ: ${forecastRadar.seasonalAlerts[0].eventName} — ${forecastRadar.seasonalAlerts[0].note}`);
  }
  return { conclusion, lines };
}

export function buildBackendShoppingResponse(params: {
  turnId: string;
  query: string;
  budgetCapVnd: number | null;
  factsPayload: any;
  clockIso: string;
  pii: { redactedCount: number; redactedTypes: string[] };
  customPerks: readonly PaymentPerkRule[];
  baseGuardrailStep: ReasoningStep;
  edit?: { stepNo: number; instruction: string; priorSteps: ReasoningStep[] };
  products?: ShoppingProductOption[];
  personalizedConsentGranted?: boolean;
}): AiAgentResponse {
  const { turnId, query, budgetCapVnd, factsPayload, clockIso, pii, customPerks, baseGuardrailStep, edit } = params;
  const products = params.products && params.products.length > 0 ? params.products : buildCuratedShoppingCatalog(query, budgetCapVnd, customPerks);
  const parsedBudget = extractShoppingBudget(query);
  const budgetMode = parsedBudget?.mode ?? 'max';
  const picked = pickFeaturedProduct(products, budgetCapVnd, { query, budgetMode }) ?? products[0];
  if (params.personalizedConsentGranted === false) {
    const consentNote =
      'Bạn chưa bật đồng ý "Cá nhân hóa tư vấn" trong Quyền riêng tư (/me/privacy), nên mình chỉ gợi ý sản phẩm tham khảo mà chưa đối chiếu với số tiền tiêu được trong sổ của bạn.';
    const rawNarrative = `Đã tổng hợp ${products.length} lựa chọn tham khảo cho "${query}".\n**Gợi ý nổi bật:** ${picked.title} (${fmtVnd(picked.priceVnd)} · ${picked.priceSignal.label}).\n${consentNote}`;
    const checkedOut = validateOutputGuardrails(rawNarrative);
    return {
      mode: 'shopping_decision',
      turnId,
      conclusion: `${picked.title} (${fmtVnd(picked.priceVnd)}) — Gợi ý tham khảo`,
      narrative: checkedOut.text,
      model: 'FinWeave Shopping Copilot (Public Catalog Only)',
      piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
      outputVerified: checkedOut.verified,
      citations: products.map((p) => ({ title: `${p.merchantName} · ${p.title}`, url: p.sourceUrl })),
      toolsUsed: ['search_shopping_products'],
      toolCalls: [],
      suggestedFollowUps: ['Mở Quyền riêng tư (/me/privacy) để bật Cá nhân hóa tư vấn'],
    };
  }
  const directAffordability = isDirectAffordabilityQuery(query, budgetCapVnd);
  const targetLabel = extractShoppingKeyword(query) || picked.title;
  const simInput = directAffordability && budgetCapVnd ? { ...picked, title: targetLabel, priceVnd: budgetCapVnd } : picked;
  const simulation = simulatePurchaseDecision(factsPayload, simInput, { clockIso, perks: customPerks });
  const tier = simulation.tier;
  const tierLabel = tierDisplayLabel(tier);

  const steps: ReasoningStep[] = [
    ...(edit?.priorSteps.filter((s) => s.stepNo < Math.min(edit.stepNo, 2)) ?? [baseGuardrailStep]),
    {
      stepNo: 2,
      toolName: 'search_shopping_products',
      title: `Tìm & so sánh sản phẩm (${tierLabel})`,
      thought: `Lọc ${products.length} lựa chọn${budgetCapVnd ? ` theo ngân sách ${fmtVnd(budgetCapVnd)}` : ''}, đối chiếu ưu đãi thẻ/ví.`,
      inputSummary: `${query.slice(0, 90)}${budgetCapVnd ? ` · Mức ${fmtVnd(budgetCapVnd)}` : ''}`,
      outputSummary: `${picked.title} (${fmtVnd(picked.priceVnd)}) · ${picked.priceSignal.label}`,
      editableHint: 'VD: Chỉ tìm dưới 2,5 triệu',
      status: edit && edit.stepNo === 2 ? 'edited' : 'done',
    },
    {
      stepNo: 3,
      toolName: 'evaluate_purchase_affordability',
      title: edit ? 'Đối chiếu Tiêu được & Mục tiêu (Đã chỉnh)' : 'Đối chiếu Tiêu được & Plan & Aim',
      thought: edit
        ? `Áp dụng chỉ dẫn "${edit.instruction}" và tính lại điểm an toàn từ sổ cái thật.`
        : 'Kiểm tra thanh khoản Tiêu được, hạn mức danh mục, gánh nặng trả góp và số ngày trễ mục tiêu.',
      inputSummary: `${simInput.title} (${fmtVnd(simInput.priceVnd)})`,
      outputSummary: `Điểm an toàn ${simulation.affordabilityScore}/100 (${simulation.verdictLabel}) · Trễ mục tiêu ~${simulation.goalDelayDays} ngày`,
      editableHint: 'Chỉ tìm dưới 2,5 triệu để không chậm mục tiêu',
      status: edit && edit.stepNo >= 3 ? 'edited' : 'done',
    },
    {
      stepNo: 4,
      toolName: 'manage_wishlist',
      title: 'Tạo thẻ so sánh & quyết định mua sắm',
      thought: 'Cho phép mô phỏng số tháng trả góp hoặc lưu danh sách theo dõi ngay trong hội thoại.',
      inputSummary:
        simulation.bestPerk.estimatedSavingVnd > 0
          ? `Ưu đãi tốt nhất: ${simulation.bestPerk.providerName} (-${fmtVnd(simulation.bestPerk.estimatedSavingVnd)})`
          : `Giá tham khảo: ${fmtVnd(simInput.priceVnd)}`,
      outputSummary: 'Sẵn sàng trên thẻ bên dưới',
      status: 'done',
    },
  ];

  const simPriceVnd = fmtVnd(simInput.priceVnd);
  const directLead =
    simulation.verdictTone === 'positive'
      ? `Có, bạn có thể mua ${directAffordability ? `${targetLabel} giá ${simPriceVnd}` : picked.title} vì sau khi trả thẳng vẫn còn ${fmtVnd(simulation.safeToSpendAfterVnd)} Tiêu được (từ ${fmtVnd(simulation.safeToSpendBeforeVnd)}, điểm an toàn ${simulation.affordabilityScore}/100, chỉ ảnh hưởng mục tiêu khoảng ${simulation.goalDelayDays} ngày).`
      : simulation.verdictTone === 'warning'
        ? `Cân nhắc trước khi mua ngay ${directAffordability ? `${targetLabel} giá ${simPriceVnd}` : picked.title}, vì trả thẳng sẽ kéo Tiêu được từ ${fmtVnd(simulation.safeToSpendBeforeVnd)} xuống ${fmtVnd(simulation.safeToSpendAfterVnd)} và làm chậm mục tiêu khoảng ${simulation.goalDelayDays} ngày (điểm an toàn ${simulation.affordabilityScore}/100).`
        : `Chưa nên mua ngay ${directAffordability ? `${targetLabel} giá ${simPriceVnd}` : picked.title}, vì khoản chi này vượt ngưỡng Tiêu được an toàn hiện tại (${fmtVnd(simulation.safeToSpendBeforeVnd)}, điểm an toàn ${simulation.affordabilityScore}/100, trễ mục tiêu ~${simulation.goalDelayDays} ngày).`;

  const conclusion = directAffordability
    ? directLead
    : `${picked.title} (${fmtVnd(picked.priceVnd)}) — Điểm an toàn ${simulation.affordabilityScore}/100: ${simulation.verdictLabel}.`;
  const narrativePrefix = edit ? `[Đã tính lại từ Bước ${edit.stepNo}${budgetCapVnd ? ` · Mức ${fmtVnd(budgetCapVnd)}` : ''}] ` : '';
  const perkText =
    picked.bestPerk.estimatedSavingVnd > 0
      ? `, tiết kiệm thêm ${fmtVnd(picked.bestPerk.estimatedSavingVnd)} qua ${picked.bestPerk.providerName}`
      : '';
  const rawNarrative = directAffordability
    ? `${narrativePrefix}${directLead}\n\nGợi ý sản phẩm thật tương ứng (${tierLabel}): **${picked.title}** (${fmtVnd(picked.priceVnd)} · ${picked.priceSignal.label})${perkText}.`
    : `${narrativePrefix}Đã phân tích ${products.length} lựa chọn thuộc ${tierLabel}.\n**Lựa chọn nổi bật:** ${picked.title} (${fmtVnd(picked.priceVnd)} · ${picked.priceSignal.label})${perkText}.\n**Sức khỏe tài chính:** ${directLead}`;
  const checkedOut = validateOutputGuardrails(rawNarrative);

  return {
    mode: 'shopping_decision',
    turnId,
    conclusion,
    narrative: checkedOut.text,
    model: edit ? 'FinWeave Interactive Shopping CoT' : 'FinWeave Shopping Copilot (3 Tiers + Grounding)',
    piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
    outputVerified: checkedOut.verified,
    citations: products.map((p) => ({ title: `${p.merchantName} · ${p.title}`, url: p.sourceUrl })),
    shoppingDecision: {
      query,
      budgetCapVnd,
      tier,
      tierLabel,
      products,
      selectedProductId: picked.id,
      simulation,
    },
    reasoningSteps: steps,
    thinkingMeta: {
      mode: edit ? 'interleaved_thinking' : 'extended_thinking',
      budgetTokens: 1024,
      thoughtSummary: `Tầng ${tier} · Tiêu được ${fmtVnd(simulation.safeToSpendBeforeVnd)} · Score ${simulation.affordabilityScore}/100`,
      ...(edit ? { recomputedFromStep: edit.stepNo } : {}),
    },
    toolsUsed: ['search_shopping_products', 'evaluate_purchase_affordability'],
    toolCalls: [],
    suggestedFollowUps: ['Chỉ tìm dưới 2,5 triệu để không chậm mục tiêu mua nhà', 'Lập kế hoạch mua nhà 2 tỷ trong 5 năm'],
  };
}

export function formatEnglishSqlSummary(sqlResult: StructuredQueryResult): string | null {
  const m0 = sqlResult.metrics[0];
  const m1 = sqlResult.metrics[1];
  const m2 = sqlResult.metrics[2];
  if (sqlResult.intent === 'mom_compare') {
    const txCount = Number(sqlResult.rows[0]?.['Số GD'] ?? 0);
    return `Spending (${m0?.label ?? 'this period'}): ${m0?.value ?? '0 ₫'} (${txCount} transactions). Previous period (${m1?.label ?? 'prior'}): ${m1?.value ?? '0 ₫'} (${m2?.value ?? '0%'}).`;
  }
  if (sqlResult.intent === 'cashflow_summary') {
    return `Cashflow summary — Income: ${m0?.value ?? '0 ₫'}, Spending: ${m1?.value ?? '0 ₫'}, Savings rate: ${m2?.value ?? 'N/A'}.`;
  }
  if (sqlResult.intent === 'largest_expense') {
    const top = sqlResult.rows[0];
    return `Largest expense: ${String(top?.['Mô tả'] ?? top?.['Danh mục'] ?? 'Expense')} — ${String(top?.['Số tiền'] ?? m0?.value ?? '0 ₫')} (${String(top?.['Ngày'] ?? '')}).`;
  }
  if (sqlResult.intent === 'account_balances') {
    return `Total balance across active accounts: ${m0?.value ?? '0 ₫'}.`;
  }
  if (sqlResult.intent === 'top_categories') {
    return `Total spending: ${m0?.value ?? '0 ₫'}${m1 ? ` (Top category: ${m1.label.replace(/^Top 1:\s*/i, '')} — ${m1.value})` : ''}.`;
  }
  if (sqlResult.intent === 'budget_status') {
    return `Budget status: ${sqlResult.metrics.map((m) => `${m.label}: ${m.value}`).join(' · ')}.`;
  }
  if (sqlResult.intent === 'monthly_spending') {
    return `Total spending: ${m0?.value ?? '0 ₫'}. By month — ${sqlResult.rows.map((r) => `${r['Tháng']}: ${r['Chi']}`).join('; ')}.`;
  }
  if (sqlResult.intent === 'search_transactions') {
    return `Found ${m0?.value ?? '0'} matching transactions, spending ${m1?.value ?? '0 ₫'}.`;
  }
  return null;
}
