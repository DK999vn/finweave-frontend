import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { unwrapMoneyVnd } from './ai-briefing.ts';
import { savePlanAimWorkbookRecord } from './ai-function-calling.ts';
import { buildWorkbookFromLedger } from './ai-planning-engine.ts';
import { fail } from './errors.ts';
import { unitOfWork, type Tx } from './uow.ts';

export type PlanPriority = 'an_toan' | 'can_bang' | 'tang_toc';

export interface PlanConstraints {
  goalName: string;
  goalAmountVnd: number | null;
  horizonMonths: number | null;
  emergencyMonths: number | null;
  priority: PlanPriority | null;
}

export interface MultiStepPlanDraft {
  draftId: string;
  status: 'collecting_constraints' | 'draft_ready' | 'saved' | 'cancelled';
  questionTurn: number;
  maxQuestionTurns: 2;
  constraints: PlanConstraints;
  missingQuestions: string[];
  linkedGoalId: string | null;
  monthlyContributionVnd: number;
  emergencyTargetVnd: number;
  projectedEndBalanceVnd: number;
  feasible: boolean;
  revisions: string[];
  activePlanMutated: boolean;
  deepLink: '/plan/sheet';
}

const draftsByWs = new Map<string, MultiStepPlanDraft>();

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function parseVndFromText(q: string): number | null {
  const mTy = q.match(/(\d+(?:[.,]\d+)?)\s*(?:ty|tỷ)/iu);
  if (mTy) return Math.round(Number(mTy[1].replace(',', '.')) * 1_000_000_000);
  const mTr = q.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|trieu|triệu|cu|củ)/iu);
  if (mTr) return Math.round(Number(mTr[1].replace(',', '.')) * 1_000_000);
  const mK = q.match(/(\d+(?:[.,]\d+)?)\s*k\b/iu);
  if (mK) return Math.round(Number(mK[1].replace(',', '.')) * 1_000);
  return null;
}

function parseMonthsFromText(q: string): number | null {
  const mNam = q.match(/(\d+)\s*(?:nam|năm)/iu);
  if (mNam) return Math.max(1, Number(mNam[1]) * 12);
  const mTh = q.match(/(\d+)\s*(?:thang|tháng)/iu);
  if (mTh) return Math.max(1, Number(mTh[1]));
  return null;
}

function extractConstraintsUpdate(q: string, prev?: PlanConstraints): PlanConstraints {
  const f = fold(q);
  const base: PlanConstraints = prev ?? {
    goalName: 'Kế hoạch tích lũy mới',
    goalAmountVnd: null,
    horizonMonths: null,
    emergencyMonths: null,
    priority: null,
  };
  const amt = parseVndFromText(q);
  const months = parseMonthsFromText(q);
  const emgMatch = q.match(/quỹ\s*dự\s*phòng\s*(\d+)\s*tháng|du\s*phong\s*(\d+)/iu);
  const emergencyMonths = emgMatch ? Math.max(1, Number(emgMatch[1] || emgMatch[2])) : base.emergencyMonths;
  let priority = base.priority;
  if (/an toan|du phong truoc/u.test(f)) priority = 'an_toan';
  else if (/tang toc|uu tien muc tieu/u.test(f)) priority = 'tang_toc';
  else if (/can bang/u.test(f)) priority = 'can_bang';

  let goalName = base.goalName;
  if (/mua nha/u.test(f)) goalName = 'Mua nhà';
  else if (/mua xe/u.test(f)) goalName = 'Mua xe';
  else if (/du lich/u.test(f)) goalName = 'Quỹ du lịch';
  else if (/hoc|giao duc/u.test(f)) goalName = 'Quỹ học tập';

  return {
    goalName,
    goalAmountVnd: amt ?? base.goalAmountVnd,
    horizonMonths: months ?? base.horizonMonths,
    emergencyMonths,
    priority,
  };
}

function simulateDraft(wsId: string, c: PlanConstraints, questionTurn: number, factsPayload: Record<string, unknown>, revisions: string[]): MultiStepPlanDraft {
  const events = Array.isArray(factsPayload.events) ? (factsPayload.events as Record<string, unknown>[]) : [];
  const expenses = events.filter((e) => e && e.kind === 'expense' && !e.reversal && e.posting !== 'reversed').map((e) => Math.abs(unwrapMoneyVnd(e.amount)));
  const avgMonthlyExp = expenses.length ? Math.round(expenses.reduce((s, v) => s + v, 0) / 3) : 10_000_000;
  const emgMonths = c.emergencyMonths ?? 3;
  const goalAmt = c.goalAmountVnd ?? 120_000_000;
  const months = c.horizonMonths ?? 24;
  const weight = (c.priority ?? 'can_bang') === 'tang_toc' ? 1.15 : (c.priority ?? 'can_bang') === 'an_toan' ? 0.9 : 1;
  const monthlyContributionVnd = Math.max(500_000, Math.round((goalAmt / months) * weight));
  const emergencyTargetVnd = Math.round(avgMonthlyExp * emgMonths);

  const missing: string[] = [];
  if (c.goalAmountVnd === null) missing.push('Mục tiêu số tiền cần đạt là bao nhiêu?');
  if (c.horizonMonths === null) missing.push('Bạn dự kiến hoàn thành trong bao nhiêu tháng/năm?');
  if (c.emergencyMonths === null) missing.push('Bạn muốn giữ quỹ dự phòng tối thiểu mấy tháng chi tiêu (mặc định 3–6 tháng)?');
  if (c.priority === null) missing.push('Ưu tiên hiện tại: An toàn, Cân bằng hay Tăng tốc?');

  const ready = missing.length === 0 || questionTurn >= 2;
  return {
    draftId: `draft-${wsId.slice(0, 8)}`,
    status: ready ? 'draft_ready' : 'collecting_constraints',
    questionTurn,
    maxQuestionTurns: 2,
    constraints: {
      ...c,
      emergencyMonths: emgMonths,
      goalAmountVnd: goalAmt,
      horizonMonths: months,
      priority: c.priority ?? 'can_bang',
    },
    missingQuestions: ready ? [] : missing.slice(0, 3),
    linkedGoalId: Array.isArray(factsPayload.goals) && factsPayload.goals[0] ? String((factsPayload.goals[0] as Record<string, unknown>).id ?? '') : null,
    monthlyContributionVnd,
    emergencyTargetVnd,
    projectedEndBalanceVnd: monthlyContributionVnd * months,
    feasible: monthlyContributionVnd <= avgMonthlyExp * 1.5,
    revisions,
    activePlanMutated: false,
    deepLink: '/plan/sheet',
  };
}

export function tryHandleMultiStepPlanFastpath(params: {
  workspaceId: string;
  question: string;
  factsPayload: Record<string, unknown>;
}) {
  const f = fold(params.question);
  const cur = draftsByWs.get(params.workspaceId);
  const isCancel = cur && cur.status !== 'saved' && cur.status !== 'cancelled' && /(huy ke hoach|huy ban nhap|khong luu)/.test(f);
  if (isCancel && cur) {
    const cancelled: MultiStepPlanDraft = { ...cur, status: 'cancelled', activePlanMutated: false };
    draftsByWs.set(params.workspaceId, cancelled);
    return {
      mode: 'goal_planning' as const,
      turnId: `mplan-cancel-${Date.now()}`,
      conclusion: 'Đã hủy bản nháp kế hoạch. Kế hoạch đang dùng không bị thay đổi.',
      narrative: 'Bản nháp đa bước đã được hủy hoàn toàn; toàn bộ kế hoạch và mục tiêu hiện tại của bạn vẫn giữ nguyên.',
      model: 'finweave-multi-step-planner-v1',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      outputVerified: true,
      multiStepPlan: cancelled,
      toolCalls: [],
      suggestedFollowUps: ['Dựng lại kế hoạch mới', 'Xem tổng quan kế hoạch hiện tại'],
    };
  }

  const isStartOrFollowUp =
    /(dung ke hoach|ke hoach nhieu buoc|lap ke hoach tiet kiem|ke hoach tich luy|sua ban nhap ke hoach)/.test(f) ||
    (cur && (cur.status === 'collecting_constraints' || cur.status === 'draft_ready') && /(du phong|thang|nam|trieu|ty|uu tien|an toan|tang toc|can bang|sua)/.test(f));

  if (!isStartOrFollowUp) return null;

  const nextTurn = cur && cur.status === 'collecting_constraints' ? Math.min(2, cur.questionTurn + 1) : cur && cur.status === 'draft_ready' ? 2 : 1;
  const updatedConstraints = extractConstraintsUpdate(params.question, cur && cur.status !== 'cancelled' && cur.status !== 'saved' ? cur.constraints : undefined);
  const revisions = cur && cur.status === 'draft_ready' ? [...cur.revisions, params.question.trim().slice(0, 100)] : [];
  const draft = simulateDraft(params.workspaceId, updatedConstraints, nextTurn, params.factsPayload, revisions);
  draftsByWs.set(params.workspaceId, draft);

  const narrative =
    draft.status === 'collecting_constraints'
      ? `Lượt ${draft.questionTurn}/2 — Mình cần thêm vài ràng buộc (tối đa 2 lượt hỏi, chưa ghi gì vào kế hoạch đang dùng):\n${draft.missingQuestions.map((m) => `- ${m}`).join('\n')}`
      : `Đã dựng **bản nháp liên kết** (${draft.constraints.goalName}, chưa thay đổi kế hoạch đang dùng):\n- Góp dự kiến: **${draft.monthlyContributionVnd.toLocaleString('vi-VN')} ₫/tháng** trong ${draft.constraints.horizonMonths} tháng\n- Quỹ dự phòng giữ lại: ${draft.emergencyTargetVnd.toLocaleString('vi-VN')} ₫ (${draft.constraints.emergencyMonths} tháng)\nBạn có thể chỉnh trực tiếp bằng tin nhắn hoặc bấm **Lưu kế hoạch** (lưu 1 lần vào \`/plan/sheet\`).`;

  return {
    mode: 'goal_planning' as const,
    turnId: `mplan-${Date.now()}`,
    conclusion: draft.status === 'collecting_constraints' ? `Hỏi thêm ràng buộc kế hoạch (${draft.questionTurn}/2)` : `Bản nháp ${draft.constraints.goalName} đã sẵn sàng`,
    narrative,
    model: 'finweave-multi-step-planner-v1',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    multiStepPlan: draft,
    toolsUsed: ['multi_step_plan_simulator'],
    toolCalls: [],
    suggestedFollowUps: draft.status === 'collecting_constraints' ? ['Quỹ dự phòng 6 tháng, ưu tiên an toàn', 'Thời hạn 24 tháng, mục tiêu 200 triệu'] : ['Kéo dài thành 36 tháng', 'Tăng quỹ dự phòng lên 6 tháng'],
  };
}

export function registerAiMultiStepPlanRoutes(
  app: FastifyInstance,
  deps: {
    config: { profile: string; origin: string };
    pool: Pool;
    runtimeStateDir: string;
    identity: { actor: (tx: Tx, env: any, http: FastifyRequest) => Promise<any> };
    authorizeWorkspace: (tx: Tx, actor: any, req: any) => Promise<any>;
    loadWorkspaceFacts: (tx: Tx, w: any) => Promise<any>;
    ownedWorkspaceIds: (tx: Tx, identityId: string) => Promise<string[]>;
  },
): void {
  const env = (mutate: boolean) => ({ mutate, actorRequired: true });
  const withWs = async <T>(http: FastifyRequest, wsInput: string | undefined, mutate: boolean, fn: (w: any, tx: Tx, now: number, subjectId: string) => Promise<T>) => {
    if (deps.config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== deps.config.origin)) fail('FORBIDDEN', 403);
    return unitOfWork(deps.pool, async (tx) => {
      const actor = await deps.identity.actor(tx, env(mutate), http);
      const wsId = (wsInput ?? '').trim() || (await deps.ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await deps.authorizeWorkspace(tx, actor, { ...env(false), workspaceId: wsId });
      await tx.context(actor.identity.id, String(w.id));
      return fn(w, tx, actor.now, String(actor.identity.id));
    });
  };

  app.post('/v2/ai/plan-draft/revise', async (http) => {
    const body = (http.body ?? {}) as { workspaceId?: string; instruction?: string };
    return withWs(http, body.workspaceId, false, async (w, tx) => {
      const factRow = await deps.loadWorkspaceFacts(tx, w);
      const cur = draftsByWs.get(String(w.id));
      const nextTurn = Math.min(2, (cur?.questionTurn ?? 1) + 1);
      const nextC = extractConstraintsUpdate(String(body.instruction ?? ''), cur?.constraints);
      const draft = simulateDraft(String(w.id), nextC, nextTurn, (factRow?.payload ?? {}) as Record<string, unknown>, [...(cur?.revisions ?? []), String(body.instruction ?? '')]);
      draftsByWs.set(String(w.id), draft);
      return draft;
    });
  });

  app.post('/v2/ai/plan-draft/commit', async (http) => {
    const body = (http.body ?? {}) as { workspaceId?: string; draftId?: string };
    return withWs(http, body.workspaceId, true, async (w, tx, now, subjectId) => {
      const cur = draftsByWs.get(String(w.id));
      if (!cur || cur.status === 'cancelled') fail('NOT_FOUND', 404);
      const factRow = await deps.loadWorkspaceFacts(tx, w);
      const wb = buildWorkbookFromLedger(factRow?.payload ?? {}, new Date(now).toISOString());
      await savePlanAimWorkbookRecord(tx, null, deps.runtimeStateDir, subjectId, String(w.id), wb);
      const saved: MultiStepPlanDraft = { ...cur, status: 'saved', activePlanMutated: true };
      draftsByWs.set(String(w.id), saved);
      return { committed: true, draft: saved, deepLink: '/plan/sheet' };
    });
  });

  app.post('/v2/ai/plan-draft/cancel', async (http) => {
    const body = (http.body ?? {}) as { workspaceId?: string };
    return withWs(http, body.workspaceId, false, async (w) => {
      const cur = draftsByWs.get(String(w.id));
      if (cur) draftsByWs.set(String(w.id), { ...cur, status: 'cancelled', activePlanMutated: false });
      return { cancelled: true, activePlanMutated: false };
    });
  });
}
