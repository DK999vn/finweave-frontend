import type { Store } from '../domain/model';
import type { AiAgentResponse } from './ai-agent';
import { errorMessage } from './error-messages';
import { tryBuildMockAnalyticsResponse, type AnalyticsChartPayload } from '../domain/ai-analytics';
import { tryBuildMockWebSafetyResponse } from '../domain/ai-web-safety';
import { tryBuildMockProactiveResponse, type ActionSuggestionChip } from '../domain/ai-proactive';
import { tryBuildMockMultiStepPlanResponse, type MultiStepPlanDraft } from '../domain/ai-multi-step-plan';
import { tryBuildMockFinancialAdvisorResponse } from '../domain/ai-financial-advisor';
import { isKnowledgeRagQuery } from '../domain/ai-rag';
import { tryBuildSmallTalkResponse } from '../domain/ai-smalltalk';

export interface AssistantActionHistoryEntry {
  id: string;
  toolName: string;
  operationId: string;
  title: string;
  status: 'applied' | 'undone';
  idempotencyKey: string;
  createdAtIso: string;
  undoDeadlineIso: string;
  undoable: boolean;
  nonUndoableNotice?: string;
  sourceEventId?: string;
  deepLink: string | null;
}

const TOOL_POLICY: Record<string, { operationId: string; undoable: boolean; stepUp: boolean; deepLink: string; nonUndoableNotice?: string }> = {
  add_transaction: { operationId: 'assistant_add_transaction', undoable: true, stepUp: false, deepLink: '/transactions' },
  update_transaction: { operationId: 'assistant_update_transaction', undoable: true, stepUp: false, deepLink: '/transactions' },
  delete_transaction: { operationId: 'assistant_reverse_transaction', undoable: true, stepUp: true, deepLink: '/transactions' },
  create_budget: { operationId: 'assistant_upsert_budget', undoable: true, stepUp: false, deepLink: '/plan' },
  delete_budget: { operationId: 'assistant_delete_budget', undoable: true, stepUp: true, deepLink: '/plan' },
  update_plan_or_goal: { operationId: 'assistant_update_plan_goal', undoable: true, stepUp: false, deepLink: '/plan/goals' },
  create_plan_and_aim: { operationId: 'assistant_save_plan_aim', undoable: true, stepUp: false, deepLink: '/plan/sheet' },
  manage_debts_shared_funds: { operationId: 'assistant_manage_shared_funds', undoable: true, stepUp: true, deepLink: '/transactions' },
  manage_automation_rules: { operationId: 'assistant_manage_automation', undoable: false, stepUp: true, deepLink: '/me/privacy', nonUndoableNotice: 'Thao tác tự động hóa có hiệu ứng ngoài luồng nên không hoàn tác tự động sau khi chạy.' },
  configure_agent_wallet: { operationId: 'assistant_configure_wallet', undoable: false, stepUp: true, deepLink: '/me/privacy', nonUndoableNotice: 'Cấu hình hạn mức ủy quyền Ví AI áp dụng tức thì và không hoàn tác tự động.' },
};

const ACTION_HISTORY_KEY = 'fw.ai.action_history.v1';
const EXECUTED_IDEMP_MAP = new Map<string, Record<string, unknown>>();

export function getToolOperationPolicy(toolName: string) {
  return TOOL_POLICY[toolName] ?? { operationId: `assistant_${toolName}`, undoable: true, stepUp: false, deepLink: '/ai' };
}

/** Khóa suy thẳng từ mã đề xuất: tải lại trang vẫn ra đúng khóa cũ, nên một thẻ không ghi được hai lần (lỗi B29, UAT 25/12/2026). */
export const toolIdempotencyKey = (proposalId: string): string => `ai-tool:${proposalId}`;

/** Thẻ nào đã ghi hoặc đã hoàn tác, đọc từ lịch sử việc Trợ lý đã làm để mở lại hội thoại vẫn hiện đúng trạng thái. */
export function toolStatesFromHistory(proposalIds: readonly string[], history: readonly AssistantActionHistoryEntry[]) {
  const byKey = new Map(history.map((entry) => [entry.idempotencyKey, entry]));
  const executed: Record<string, boolean> = {}, undone: Record<string, boolean> = {}, entries: Record<string, AssistantActionHistoryEntry> = {};
  for (const id of proposalIds) {
    // Hóa đơn tách theo từng món ghi bằng khóa "-split-N": có món đầu là thẻ gốc đã được ghi.
    const entry = byKey.get(toolIdempotencyKey(id)) ?? byKey.get(toolIdempotencyKey(`${id}-split-1`));
    if (!entry) continue;
    executed[id] = true;
    if (entry.idempotencyKey !== toolIdempotencyKey(id)) continue;
    undone[id] = entry.status === 'undone';
    if (entry.undoable) entries[id] = entry;
  }
  return { executed, undone, entries };
}

export function getExecutedIdempotencyResult(key: string): Record<string, unknown> | undefined {
  return EXECUTED_IDEMP_MAP.get(key);
}

export function saveExecutedIdempotencyResult(key: string, res: Record<string, unknown>): void {
  EXECUTED_IDEMP_MAP.set(key, res);
}

export function loadLocalActionHistory(): AssistantActionHistoryEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(ACTION_HISTORY_KEY) ?? '[]') as AssistantActionHistoryEntry[];
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function appendLocalActionHistory(toolName: string, title: string, idempotencyKey: string, sourceEventId?: string): AssistantActionHistoryEntry {
  const policy = getToolOperationPolicy(toolName);
  const now = Date.now();
  const entry: AssistantActionHistoryEntry = {
    id: `act-${now}-${Math.random().toString(36).slice(2, 6)}`,
    toolName,
    operationId: policy.operationId,
    title,
    status: 'applied',
    idempotencyKey,
    createdAtIso: new Date(now).toISOString(),
    undoDeadlineIso: new Date(now + 86_400_000).toISOString(),
    undoable: policy.undoable,
    ...(policy.nonUndoableNotice ? { nonUndoableNotice: policy.nonUndoableNotice } : {}),
    ...(sourceEventId ? { sourceEventId } : {}),
    deepLink: policy.deepLink,
  };
  try {
    const prev = loadLocalActionHistory().filter((x) => x.idempotencyKey !== idempotencyKey);
    localStorage.setItem(ACTION_HISTORY_KEY, JSON.stringify([entry, ...prev].slice(0, 50)));
  } catch {}
  return entry;
}

export function markLocalActionHistoryUndone(actionId: string): AssistantActionHistoryEntry[] {
  const next = loadLocalActionHistory().map((item) => (item.id === actionId ? { ...item, status: 'undone' as const } : item));
  try {
    localStorage.setItem(ACTION_HISTORY_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export async function postBackendToolExecuteIdempotent(params: {
  baseUrl: string;
  headers: Record<string, string>;
  workspaceId: string;
  toolName: string;
  proposalId: string;
  workspaceVersion: number;
  editedArgs: Record<string, unknown>;
}) {
  const idempotencyKey = String(params.editedArgs.idempotencyKey || toolIdempotencyKey(params.proposalId));
  const cached = getExecutedIdempotencyResult(idempotencyKey);
  if (cached) return { ...cached, idempotentReplay: true };
  const res = await fetch(`${params.baseUrl}/v2/ai/tool-execute`, {
    method: 'POST',
    credentials: 'include',
    headers: params.headers,
    body: JSON.stringify({
      workspaceId: params.workspaceId,
      toolName: params.toolName,
      idempotencyKey,
      stepUpConfirmed: Boolean(params.editedArgs.stepUpConfirmed),
      args: { ...params.editedArgs, expectedWorkspaceVersion: params.editedArgs.expectedWorkspaceVersion ?? params.workspaceVersion },
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(errorMessage(err?.message, err?.code));
  }
  const json = await res.json();
  saveExecutedIdempotencyResult(idempotencyKey, json);
  return json;
}

export interface StageAExtensionFields {
  analyticsChart?: AnalyticsChartPayload;
  actionSuggestions?: ActionSuggestionChip[];
  multiStepPlan?: MultiStepPlanDraft;
}

export function runStageAMockExtensions(
  question: string,
  store: Store,
  clockIso: string,
): AiAgentResponse | null {
  // Câu thuộc kho kiến thức (APR trả góp, thuế TNCN...) đi nhánh Knowledge RAG có trích dẫn văn bản,
  // không đi tìm web hay advisor tính tay. Bộ chặn prompt injection vẫn chạy trước.
  const knowledge = isKnowledgeRagQuery(question);
  const safety = tryBuildMockWebSafetyResponse(question, clockIso);
  if (safety && !(knowledge && safety.mode === 'web_search')) return safety;
  const smallTalk = tryBuildSmallTalkResponse(question);
  if (smallTalk) return smallTalk;
  const analytics = tryBuildMockAnalyticsResponse(question, store, clockIso);
  if (analytics) return analytics;
  const proactive = tryBuildMockProactiveResponse(question, store, clockIso);
  if (proactive) return proactive;
  const multiPlan = tryBuildMockMultiStepPlanResponse(question, store);
  if (multiPlan) return multiPlan;
  const advisor = knowledge ? null : tryBuildMockFinancialAdvisorResponse(question, store, clockIso);
  if (advisor) return advisor;
  return null;
}
