import type { Tx } from './uow.ts';
import type { AiAgentResponse, AiAgentSelectedContext, AiStepEditRequest, ChatHistoryTurn } from './ai-function-calling.ts';
import { runAiAgentOrchestrator } from './ai-function-calling.ts';
import { tryHandleWebSafetyFastpath } from './ai-web-safety.ts';
import { resolvePendingRecordFollowUp } from './ai-followup.ts';
import { evaluateTwoStepIntentRouting, SPECIALIST_INTENTS } from './ai-intent-router.ts';
import { tryHandleNaturalRecording } from './ai-natural-record.ts';
import { tryHandleLedgerQa } from './ai-qa-engine.ts';
import { tryHandleShoppingAdvisor } from './shopping-advisor.ts';
import { tryHandleChatAnalytics } from './ai-analytics.ts';
import { tryHandleProactiveRadarFastpath } from './ai-proactive.ts';
import { tryHandleMultiStepPlanFastpath } from './ai-multi-step-plan.ts';
import { tryHandleFinancialAdvisorFastpath } from './ai-financial-advisor.ts';
import { sanitizePiiForLlm } from './ai-guardrails.ts';
import {
  isThirdPartyTransferRequest,
  tryBuildDirectFinancialResponse,
  tryBuildThirdPartyTransferRefusal,
} from './ai-routing-helpers.ts';
import { tryBuildOutOfScopeResponse } from './ai-smalltalk.ts';
import { tryBuildPrivacyFactsResponse, tryBuildStockPickRefusalResponse } from './ai-safety-fallback.ts';

export interface ResolveAiAgentTurnParams {
  tx?: Tx | null;
  workspaceId: string;
  workspaceVersion: number;
  actorId: string;
  clockIso: string;
  question: string;
  effectiveQuestion: string;
  factsPayload: any;
  sensitiveNames?: string[];
  isReadOnly?: boolean;
  conversationId?: string;
  history?: ChatHistoryTurn[];
  selectedContext?: AiAgentSelectedContext;
  editStep?: AiStepEditRequest;
  allowGemini?: boolean;
  routerFetcher?: typeof fetch;
  replyFetcher?: typeof fetch;
  reactFetcher?: typeof fetch;
  webSearchFetcher?: typeof fetch;
  retailSearchFetcher?: typeof fetch;
}

export async function resolveAiAgentTurn(params: ResolveAiAgentTurnParams): Promise<AiAgentResponse> {
  const {
    tx,
    workspaceId,
    workspaceVersion,
    actorId,
    clockIso,
    question,
    effectiveQuestion,
    factsPayload,
    sensitiveNames = [],
    isReadOnly = false,
    conversationId,
    history,
    selectedContext,
    editStep,
  } = params;

  const hasEditStep = Boolean(editStep);
  const turnId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const pii = sanitizePiiForLlm(question, sensitiveNames);

  const safety = tryHandleWebSafetyFastpath({ workspaceId, question, clockIso, sensitiveNames });
  if (safety) return safety;

  const oos = tryBuildOutOfScopeResponse(question, turnId);
  if (oos) return oos;

  if (!hasEditStep) {
    const pendingFollowUp = resolvePendingRecordFollowUp(question, history);
    if (pendingFollowUp) {
      const resumed = await tryHandleNaturalRecording({
        tx,
        workspaceId,
        workspaceVersion,
        clockIso,
        question: pendingFollowUp.mergedQuestion,
        factsPayload,
        isReadOnly,
        routerHints: { forceRecord: true },
      });
      if (resumed) return resumed;
    }

    const privacy = tryBuildPrivacyFactsResponse({ question: effectiveQuestion, turnId, pii });
    if (privacy) return privacy;

    const stockRefusal = tryBuildStockPickRefusalResponse({ question: effectiveQuestion, turnId, pii });
    if (stockRefusal) return stockRefusal;

    if (isThirdPartyTransferRequest(question)) {
      return tryBuildThirdPartyTransferRefusal(turnId, pii);
    }
  }

  const routed = await evaluateTwoStepIntentRouting({
    tx,
    workspaceId,
    workspaceVersion,
    clockIso,
    question,
    effectiveQuestion,
    factsPayload,
    sensitiveNames,
    isReadOnly,
    history,
    hasEditStep,
    allowGemini: params.allowGemini,
    routerFetcher: params.routerFetcher,
    replyFetcher: params.replyFetcher,
  });
  if (routed.response) return routed.response;

  const runOrchestrator = () =>
    runAiAgentOrchestrator({
      tx,
      workspaceId,
      actorId,
      clockIso,
      question,
      factsPayload,
      sensitiveNames,
      allowGemini: params.allowGemini,
      reactFetcher: params.reactFetcher,
      webSearchFetcher: params.webSearchFetcher,
      retailSearchFetcher: params.retailSearchFetcher ?? fetch,
      conversationId,
      history,
      selectedContext,
      editStep,
    });

  // Nếu bộ phân loại đã chọn nhãn chuyên biệt: đi thẳng vào bộ xử lý chuyên biệt / ReAct, BỎ QUA regex ghi chép.
  if (routed.intent && SPECIALIST_INTENTS.has(routed.intent)) {
    if (routed.intent === 'dat_ngan_sach' || routed.intent === 'tao_muc_tieu' || routed.intent === 'sua_xoa_giao_dich') {
      return runOrchestrator();
    }
    if (routed.intent === 'mua_sam_so_sanh') {
      const shop = await tryHandleShoppingAdvisor({ tx, workspaceId, clockIso, question: effectiveQuestion, factsPayload, hasEditStep });
      if (shop) return shop;
      return runOrchestrator();
    }
    if (routed.intent === 'phan_tich_bieu_do') {
      const analytics = await tryHandleChatAnalytics({ tx, workspaceId, clockIso, question: effectiveQuestion, factsPayload, hasEditStep });
      if (analytics) return analytics;
      return runOrchestrator();
    }
  } else {
    // Router không khả dụng / lỗi mạng / không thuộc nhãn chuyên biệt -> kiểm tra tiền tệ tất định trước rồi mới tới regex ghi chép.
    if (!hasEditStep) {
      const direct = await tryBuildDirectFinancialResponse({ tx, workspaceId, question: effectiveQuestion, factsPayload, clockIso, isReadOnly, turnId, pii });
      if (direct) return direct;
    }
    const natural = await tryHandleNaturalRecording({ tx, workspaceId, workspaceVersion, clockIso, question, factsPayload, isReadOnly });
    if (natural) return natural;
  }

  if (!hasEditStep) {
    const direct = await tryBuildDirectFinancialResponse({ tx, workspaceId, question: effectiveQuestion, factsPayload, clockIso, isReadOnly, turnId, pii });
    if (direct) return direct;
  }
  const qa = await tryHandleLedgerQa({ tx, workspaceId, clockIso, question: effectiveQuestion, factsPayload, hasEditStep });
  if (qa) return qa;
  const shop = await tryHandleShoppingAdvisor({ tx, workspaceId, clockIso, question: effectiveQuestion, factsPayload, hasEditStep });
  if (shop) return shop;
  const analytics = await tryHandleChatAnalytics({ tx, workspaceId, clockIso, question: effectiveQuestion, factsPayload, hasEditStep });
  if (analytics) return analytics;
  const proactive = tryHandleProactiveRadarFastpath({ workspaceId, question: effectiveQuestion, factsPayload, clockIso });
  if (proactive) return proactive;
  const multiPlan = tryHandleMultiStepPlanFastpath({ workspaceId, question: effectiveQuestion, factsPayload });
  if (multiPlan) return multiPlan;
  const advisor = await tryHandleFinancialAdvisorFastpath({ tx: tx ?? undefined, workspaceId, question: effectiveQuestion, factsPayload, clockIso });
  if (advisor) return advisor as AiAgentResponse;
  return runOrchestrator();
}
