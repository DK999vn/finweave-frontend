import type { Pool } from 'pg';
import type { FastifyRequest } from 'fastify';
import { safeSubquery, unitOfWork, type Tx } from './uow.ts';
import { fail } from './errors.ts';
import { getWorkspaceConsents, isReadOnlyAiPermission } from './data-governance.ts';
import { persistAgentTurn } from './ai-conversations.ts';
import { resolveFollowUpUtterance } from './ai-followup.ts';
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
import { tryBuildOutOfScopeResponse, tryBuildSmallTalkResponse } from './ai-smalltalk.ts';
import { tryBuildLoanGuidanceResponse, tryBuildPrivacyFactsResponse, tryBuildStockPickRefusalResponse } from './ai-safety-fallback.ts';
import { isKnowledgeRagQuery } from './ai-rag.ts';
import { agentV2Enabled, runAgentV2 } from './agent-v2/agent.ts';
import { recentTurnsFromMessages } from './agent-v2/state.ts';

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
  hasTransactionAnalysisConsent?: boolean;
  hasPersonalizedAdviceConsent?: boolean;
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

    if (params.hasTransactionAnalysisConsent === false) {
      const smallTalk = tryBuildSmallTalkResponse(question, turnId);
      if (smallTalk) return smallTalk;
      const loan = tryBuildLoanGuidanceResponse({ question: effectiveQuestion, turnId, pii });
      if (loan) return loan;
      const advisorGeneral = await tryHandleFinancialAdvisorFastpath({ tx: tx ?? undefined, workspaceId, question: effectiveQuestion, factsPayload, clockIso });
      if (advisorGeneral) return advisorGeneral as AiAgentResponse;
      if (isKnowledgeRagQuery(effectiveQuestion)) {
        return runAiAgentOrchestrator({
          tx: null,
          workspaceId,
          actorId,
          clockIso,
          question,
          factsPayload: { workspaceId, accounts: [], events: [] },
          sensitiveNames,
          allowGemini: params.allowGemini,
          conversationId,
          history,
        });
      }
      const consentPrompt =
        'Bạn chưa bật đồng ý "Phân tích bằng AI" trong Quyền riêng tư (/me/privacy), nên mình chưa đọc dữ liệu sổ cái hay ghi giao dịch. Bạn có thể bật mục này tại /me/privacy hoặc hỏi các câu kiến thức tài chính chung nhé.';
      return {
        mode: 'qa_general',
        turnId,
        conclusion: consentPrompt,
        narrative: consentPrompt,
        model: 'FinWeave · Yêu cầu đồng ý xử lý dữ liệu',
        piiRedaction: { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes },
        outputVerified: true,
        toolsUsed: [],
        toolCalls: [],
        suggestedFollowUps: ['Lãi kép là gì?', 'Quy tắc 50/30/20 là gì?', 'Mở Quyền riêng tư (/me/privacy)'],
      };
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

export async function executeAgentTurnThreePhase(params: {
  pool: Pool;
  http: FastifyRequest;
  identity: { actor: (tx: Tx, env: any, req: FastifyRequest) => Promise<any> };
  endpointEnvelope: (mutation: boolean) => any;
  ownedWorkspaceIds: (tx: Tx, subjectId: string) => Promise<string[]>;
  authorizeWorkspace: (tx: Tx, actor: any, env: any) => Promise<any>;
  loadWorkspaceFacts: (tx: Tx, w: any) => Promise<any>;
  requestedWs: string;
  question: string;
  history?: ChatHistoryTurn[];
  requestedConvId?: string;
  selectedContext?: AiAgentSelectedContext;
  editStep?: AiStepEditRequest;
}): Promise<AiAgentResponse & { conversationId: string }> {
  // Phase 1: short read-only transaction to snapshot facts, consents, profile, perks, and line items.
  const snap = await unitOfWork(params.pool, async (tx) => {
    const actor = await params.identity.actor(tx, params.endpointEnvelope(true), params.http);
    const wsId = params.requestedWs || (await params.ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
    if (!wsId) fail('NOT_FOUND', 404);
    const w = await params.authorizeWorkspace(tx, actor, { ...params.endpointEnvelope(false), workspaceId: wsId });
    await tx.context(actor.identity.id, w.id);
    const consents = await getWorkspaceConsents(tx, w.id);
    const hasAnalysisConsent = consents.includes('transaction_analysis');
    const hasPersonalizedConsent = consents.includes('personalized_advice');
    const rawFacts = hasAnalysisConsent
      ? (await params.loadWorkspaceFacts(tx, w)).payload
      : { workspaceId: w.id, accounts: [], events: [], budgets: [], goals: [], plans: [] };
    const isReadOnly = await isReadOnlyAiPermission(tx, w.id);
    const profileOpts = await safeSubquery(tx, 'agent_profile', async () => {
      const pr = await tx.one(
        `SELECT payday_of_month, default_statement_day, emergency_months_target FROM fw_commerce.user_finance_profile WHERE workspace_id = $1`,
        [w.id],
      );
      return pr
        ? {
            paydayOfMonth: pr.payday_of_month ? Number(pr.payday_of_month) : null,
            defaultStatementDay: pr.default_statement_day ? Number(pr.default_statement_day) : null,
            emergencyMonthsTarget: pr.emergency_months_target ? Number(pr.emergency_months_target) : 3,
          }
        : undefined;
    }, undefined);
    const paymentPerks = await safeSubquery(tx, 'agent_perks', async () => {
      const res = await tx.query(
        `SELECT id, provider_name, title, category_scope, cashback_rate, max_discount_vnd, min_spend_vnd FROM fw_commerce.payment_perks WHERE workspace_id = $1 AND active = true`,
        [w.id],
      );
      return res.rows.map((r: any) => ({
        id: r.id,
        providerName: r.provider_name,
        title: r.title,
        categoryScope: r.category_scope ?? 'all',
        cashbackRate: Number(r.cashback_rate ?? 0),
        maxDiscountVnd: Number(r.max_discount_vnd ?? 0),
        minSpendVnd: Number(r.min_spend_vnd ?? 0),
      }));
    }, []);
    const receiptLineItems = await safeSubquery(tx, 'agent_line_items', async () => {
      const res = await tx.query(
        `SELECT id, event_id, item_name, category, line_total_vnd FROM fw_commerce.receipt_line_items WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT 200`,
        [w.id],
      );
      return res.rows.map((r: any) => ({
        id: r.id,
        eventId: r.event_id,
        itemName: r.item_name,
        category: r.category,
        lineTotalVnd: Number(r.line_total_vnd ?? 0),
      }));
    }, []);
    // Agent v2 đọc thẻ của lượt trước (kèm tham số) để hiểu câu tiếp nối như "ví momo"; lịch sử từ web chỉ có chữ.
    const recentMessages = agentV2Enabled() && params.requestedConvId
      ? await safeSubquery(tx, 'agent_v2_recent_turns', async () => {
          const res = await tx.query(
            `SELECT payload FROM fw_assistant.messages WHERE workspace_id = $1 AND conversation_id = $2 ORDER BY payload->>'createdAt' DESC LIMIT 2`,
            [w.id, params.requestedConvId],
          );
          return res.rows.map((r: any) => r.payload);
        }, [] as any[])
      : [];
    return {
      actor,
      w,
      recentMessages,
      consents,
      hasAnalysisConsent,
      hasPersonalizedConsent,
      isReadOnly,
      factsPayload: {
        ...rawFacts,
        __consents: consents,
        __profile: profileOpts,
        __paymentPerks: paymentPerks,
        __receiptLineItems: receiptLineItems,
      },
    };
  });

  // Phase 2: execute AI turn WITHOUT holding any DB connection from the pool.
  const nowIso = new Date(snap.actor.now).toISOString();
  const effectiveQuestion = !params.editStep && params.history?.length
    ? resolveFollowUpUtterance(params.question, params.history)
    : params.question;
  const v2 = agentV2Enabled() && snap.hasAnalysisConsent && !params.editStep
    ? await runAgentV2({
        workspaceId: snap.w.id,
        clockIso: nowIso,
        question: params.question,
        factsPayload: snap.factsPayload,
        sensitiveNames: [snap.actor.identity.name, snap.actor.identity.email],
        isReadOnly: snap.isReadOnly,
        hasPersonalizedAdviceConsent: snap.hasPersonalizedConsent,
        history: params.history,
        recentTurns: recentTurnsFromMessages(snap.recentMessages),
        screen: params.selectedContext,
        retailFetcher: fetch,
      })
    : null;
  const result = v2 ?? await resolveAiAgentTurn({
    tx: null,
    workspaceId: snap.w.id,
    workspaceVersion: snap.w.version,
    actorId: snap.actor.identity.id,
    clockIso: nowIso,
    question: params.question,
    effectiveQuestion,
    factsPayload: snap.factsPayload,
    sensitiveNames: [snap.actor.identity.name, snap.actor.identity.email],
    isReadOnly: snap.isReadOnly,
    hasTransactionAnalysisConsent: snap.hasAnalysisConsent,
    hasPersonalizedAdviceConsent: snap.hasPersonalizedConsent,
    conversationId: params.requestedConvId,
    history: params.history,
    selectedContext: params.selectedContext,
    editStep: params.editStep,
  });

  // Phase 3: short transaction to persist conversation turn.
  const conversationId = await unitOfWork(params.pool, async (tx) => {
    await tx.context(snap.actor.identity.id, snap.w.id);
    return persistAgentTurn(tx, {
      workspaceId: snap.w.id,
      conversationId: params.requestedConvId,
      question: params.question,
      response: result,
      nowIso,
    });
  });
  return { ...result, conversationId };
}
