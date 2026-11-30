import type { Store } from './model';
import type { AiAgentResponse } from '../services/ai-agent';

export type PlanPriority = 'an_toan' | 'can_bang' | 'tang_toc';

export interface MultiStepPlanDraft {
  draftId: string;
  status: 'collecting_constraints' | 'draft_ready' | 'saved' | 'cancelled';
  questionTurn: number;
  maxQuestionTurns: 2;
  constraints: {
    goalName: string;
    goalAmountVnd: number;
    horizonMonths: number;
    emergencyMonths: number;
    priority: PlanPriority;
    hasAmountInput: boolean;
    hasHorizonInput: boolean;
    hasEmergencyInput: boolean;
    hasPriorityInput: boolean;
  };
  missingQuestions: string[];
  monthlyContributionVnd: number;
  emergencyTargetVnd: number;
  projectedEndBalanceVnd: number;
  feasible: boolean;
  revisions: string[];
  activePlanMutated: boolean;
  deepLink: '/plan/sheet';
}

const DRAFT_STORAGE_KEY = 'fw.multi_step_plan_draft.v1';
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function parseVnd(q: string): number | null {
  const mTy = q.match(/(\d+(?:[.,]\d+)?)\s*(?:ty|tỷ)/iu);
  if (mTy) return Math.round(Number(mTy[1].replace(',', '.')) * 1_000_000_000);
  const mTr = q.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|trieu|triệu|cu|củ)/iu);
  if (mTr) return Math.round(Number(mTr[1].replace(',', '.')) * 1_000_000);
  const mK = q.match(/(\d+(?:[.,]\d+)?)\s*k\b/iu);
  if (mK) return Math.round(Number(mK[1].replace(',', '.')) * 1_000);
  return null;
}

function parseMonths(q: string): number | null {
  const mY = q.match(/(\d+)\s*(?:nam|năm)/iu);
  if (mY) return Math.max(1, Number(mY[1]) * 12);
  const mM = q.match(/(\d+)\s*(?:thang|tháng)/iu);
  if (mM) return Math.max(1, Number(mM[1]));
  return null;
}

export function loadActivePlanDraft(): MultiStepPlanDraft | null {
  try {
    const raw = JSON.parse(localStorage.getItem(DRAFT_STORAGE_KEY) ?? 'null') as MultiStepPlanDraft | null;
    return raw && (raw.status === 'collecting_constraints' || raw.status === 'draft_ready') ? raw : null;
  } catch {
    return null;
  }
}

export function saveActivePlanDraft(draft: MultiStepPlanDraft | null): void {
  try {
    if (!draft || draft.status === 'cancelled' || draft.status === 'saved') localStorage.removeItem(DRAFT_STORAGE_KEY);
    else localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {}
}

export function reviseLocalPlanDraft(instruction: string, store: Store, prev?: MultiStepPlanDraft | null): MultiStepPlanDraft {
  const f = fold(instruction);
  const baseC = prev?.constraints;
  const amt = parseVnd(instruction);
  const months = parseMonths(instruction);
  const emgM = instruction.match(/quỹ\s*dự\s*phòng\s*(\d+)\s*tháng|du\s*phong\s*(\d+)/iu);
  const emg = emgM ? Math.max(1, Number(emgM[1] || emgM[2])) : null;
  const priority: PlanPriority = /an toan|du phong/.test(f) ? 'an_toan' : /tang toc/.test(f) ? 'tang_toc' : /can bang/.test(f) ? 'can_bang' : (baseC?.priority ?? 'can_bang');
  const goalName = /mua nha/.test(f) ? 'Mua nhà' : /mua xe/.test(f) ? 'Mua xe' : /du lich/.test(f) ? 'Quỹ du lịch' : (baseC?.goalName ?? 'Kế hoạch tích lũy');

  const c = {
    goalName,
    goalAmountVnd: amt ?? baseC?.goalAmountVnd ?? 120_000_000,
    horizonMonths: months ?? baseC?.horizonMonths ?? 24,
    emergencyMonths: emg ?? baseC?.emergencyMonths ?? 3,
    priority,
    hasAmountInput: amt !== null || Boolean(baseC?.hasAmountInput),
    hasHorizonInput: months !== null || Boolean(baseC?.hasHorizonInput),
    hasEmergencyInput: emg !== null || Boolean(baseC?.hasEmergencyInput),
    hasPriorityInput: /(an toan|tang toc|can bang)/.test(f) || Boolean(baseC?.hasPriorityInput),
  };

  const turn = prev ? Math.min(2, prev.questionTurn + 1) : 1;
  const missing: string[] = [];
  if (!c.hasAmountInput) missing.push('Mục tiêu số tiền cần đạt là bao nhiêu?');
  if (!c.hasHorizonInput) missing.push('Bạn dự kiến hoàn thành trong bao nhiêu tháng/năm?');
  if (!c.hasEmergencyInput) missing.push('Quỹ dự phòng muốn giữ mấy tháng chi tiêu?');
  if (!c.hasPriorityInput) missing.push('Ưu tiên: An toàn, Cân bằng hay Tăng tốc?');
  const ready = missing.length === 0 || turn >= 2;

  const exp = store.events.filter((e) => e.kind === 'expense' && !e.reversal && e.posting !== 'reversed').map((e) => Math.abs(Number(e.amount) || 0));
  const avgExp = exp.length ? Math.round(exp.reduce((s, v) => s + v, 0) / 3) : 10_000_000;
  const mult = c.priority === 'tang_toc' ? 1.15 : c.priority === 'an_toan' ? 0.9 : 1;
  const monthlyContributionVnd = Math.max(500_000, Math.round((c.goalAmountVnd / c.horizonMonths) * mult));
  const emergencyTargetVnd = Math.round(avgExp * c.emergencyMonths);

  const next: MultiStepPlanDraft = {
    draftId: prev?.draftId ?? `draft-${Date.now()}`,
    status: ready ? 'draft_ready' : 'collecting_constraints',
    questionTurn: turn,
    maxQuestionTurns: 2,
    constraints: c,
    missingQuestions: ready ? [] : missing.slice(0, 3),
    monthlyContributionVnd,
    emergencyTargetVnd,
    projectedEndBalanceVnd: monthlyContributionVnd * c.horizonMonths,
    feasible: monthlyContributionVnd <= avgExp * 1.5,
    revisions: prev ? [...prev.revisions, instruction.trim().slice(0, 80)] : [],
    activePlanMutated: false,
    deepLink: '/plan/sheet',
  };
  saveActivePlanDraft(next);
  return next;
}

export function tryBuildMockMultiStepPlanResponse(question: string, store: Store): AiAgentResponse | null {
  const f = fold(question);
  const cur = loadActivePlanDraft();
  if (cur && /(huy ban nhap|huy ke hoach|khong luu)/.test(f)) {
    const cancelled: MultiStepPlanDraft = { ...cur, status: 'cancelled', activePlanMutated: false };
    saveActivePlanDraft(cancelled);
    return {
      mode: 'goal_planning',
      turnId: `mplan-cancel-${Date.now()}`,
      conclusion: 'Đã hủy bản nháp kế hoạch. Kế hoạch đang dùng không thay đổi.',
      narrative: 'Bản nháp đa bước đã bị hủy. Kế hoạch & mục tiêu đang chạy của bạn không hề bị ghi đè.',
      model: 'finweave-multi-step-planner-local',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      outputVerified: true,
      multiStepPlan: cancelled,
      toolCalls: [],
      suggestedFollowUps: ['Dựng lại kế hoạch mới'],
    };
  }
  const triggered =
    /(dung ke hoach|ke hoach nhieu buoc|lap ke hoach tiet kiem|ke hoach tich luy|sua ban nhap ke hoach)/.test(f) ||
    (cur !== null && /(du phong|thang|nam|trieu|ty|uu tien|an toan|tang toc|can bang|sua)/.test(f));
  if (!triggered) return null;

  const draft = reviseLocalPlanDraft(question, store, cur);
  const narrative =
    draft.status === 'collecting_constraints'
      ? `Lượt ${draft.questionTurn}/2 — Chưa lưu gì vào kế hoạch đang dùng. Hãy bổ sung ràng buộc:\n${draft.missingQuestions.map((m) => `- ${m}`).join('\n')}`
      : `Bản nháp liên kết **${draft.constraints.goalName}** (chưa ghi đè kế hoạch hiện tại): góp **${draft.monthlyContributionVnd.toLocaleString('vi-VN')} ₫/tháng** trong ${draft.constraints.horizonMonths} tháng, giữ quỹ dự phòng ${draft.emergencyTargetVnd.toLocaleString('vi-VN')} ₫.`;

  return {
    mode: 'goal_planning',
    turnId: `mplan-local-${Date.now()}`,
    conclusion: draft.status === 'collecting_constraints' ? `Hỏi thêm ràng buộc (${draft.questionTurn}/2)` : `Bản nháp ${draft.constraints.goalName} (chưa lưu)`,
    narrative,
    model: 'finweave-multi-step-planner-local',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    multiStepPlan: draft,
    toolsUsed: ['multi_step_plan_simulator'],
    toolCalls: [],
    suggestedFollowUps: draft.status === 'collecting_constraints' ? ['Quỹ dự phòng 6 tháng, ưu tiên an toàn'] : ['Kéo dài thành 36 tháng', 'Tăng quỹ dự phòng lên 6 tháng'],
  };
}
