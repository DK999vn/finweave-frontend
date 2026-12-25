import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { fail } from './errors.ts';
import { unitOfWork, type Tx } from './uow.ts';
import type { UndoSpec } from './ai-action-undo.ts';

export type ToolRiskLevel = 'low' | 'medium' | 'high';

export interface ToolOperationMetadata {
  toolName: string;
  operationId: string;
  contractOperation: string;
  xFwRisk: ToolRiskLevel;
  xFwUndoable: boolean;
  xFwStepUp: boolean;
  deepLink: string | null;
  nonUndoableNotice?: string;
}

export interface AssistantActionRecord {
  id: string;
  workspaceId: string;
  toolName: string;
  operationId: string;
  title: string;
  status: 'applied' | 'undone';
  idempotencyKey: string;
  createdAtIso: string;
  undoDeadlineIso: string;
  undoable: boolean;
  nonUndoableNotice?: string;
  undoneAtIso?: string;
  reversalEventId?: string;
  sourceEventId?: string;
  deepLink: string | null;
  summary: string;
}

export const TOOL_OPERATION_CATALOG: Record<string, ToolOperationMetadata> = {
  add_transaction: {
    toolName: 'add_transaction',
    operationId: 'assistant_add_transaction',
    contractOperation: 'postWorkspaceCommand(kind=event)',
    xFwRisk: 'low',
    xFwUndoable: true,
    xFwStepUp: false,
    deepLink: '/transactions',
  },
  update_transaction: {
    toolName: 'update_transaction',
    operationId: 'assistant_update_transaction',
    contractOperation: 'postWorkspaceCommand(kind=correct)',
    xFwRisk: 'medium',
    xFwUndoable: true,
    xFwStepUp: false,
    deepLink: '/transactions',
  },
  delete_transaction: {
    toolName: 'delete_transaction',
    operationId: 'assistant_reverse_transaction',
    contractOperation: 'postWorkspaceCommand(kind=reverse)',
    xFwRisk: 'high',
    xFwUndoable: true,
    xFwStepUp: true,
    deepLink: '/transactions',
  },
  create_budget: {
    toolName: 'create_budget',
    operationId: 'assistant_upsert_budget',
    contractOperation: 'putWorkspaceBudget',
    xFwRisk: 'low',
    xFwUndoable: true,
    xFwStepUp: false,
    deepLink: '/plan',
  },
  delete_budget: {
    toolName: 'delete_budget',
    operationId: 'assistant_delete_budget',
    contractOperation: 'deleteWorkspaceBudget',
    xFwRisk: 'high',
    xFwUndoable: true,
    xFwStepUp: true,
    deepLink: '/plan',
  },
  update_plan_or_goal: {
    toolName: 'update_plan_or_goal',
    operationId: 'assistant_update_plan_goal',
    contractOperation: 'postWorkspaceCommand(kind=plan|goal)',
    xFwRisk: 'medium',
    xFwUndoable: true,
    xFwStepUp: false,
    deepLink: '/plan/goals',
  },
  create_plan_and_aim: {
    toolName: 'create_plan_and_aim',
    operationId: 'assistant_save_plan_aim',
    contractOperation: 'savePlanAimWorkbook',
    xFwRisk: 'low',
    xFwUndoable: true,
    xFwStepUp: false,
    deepLink: '/plan/sheet',
  },
  manage_debts_shared_funds: {
    toolName: 'manage_debts_shared_funds',
    operationId: 'assistant_manage_shared_funds',
    contractOperation: 'manageDebtsSharedFunds',
    xFwRisk: 'high',
    xFwUndoable: true,
    xFwStepUp: true,
    deepLink: '/transactions',
  },
  manage_automation_rules: {
    toolName: 'manage_automation_rules',
    operationId: 'assistant_manage_automation',
    contractOperation: 'updateAutomationRules',
    xFwRisk: 'high',
    xFwUndoable: false,
    xFwStepUp: true,
    deepLink: '/me/privacy',
    nonUndoableNotice: 'Thao tác tự động hóa có hiệu ứng ngoài luồng nên không hoàn tác tự động sau khi chạy.',
  },
  configure_agent_wallet: {
    toolName: 'configure_agent_wallet',
    operationId: 'assistant_configure_wallet',
    contractOperation: 'configureAgentWallet',
    xFwRisk: 'high',
    xFwUndoable: false,
    xFwStepUp: true,
    deepLink: '/me/privacy',
    nonUndoableNotice: 'Cấu hình hạn mức ủy quyền Ví AI áp dụng tức thì và không hoàn tác tự động.',
  },
};

const idempotencyResults = new Map<string, { atMs: number; payload: Record<string, unknown> }>();
/** Chỉ dùng khi yêu cầu không có khóa idempotency; bình thường lịch sử nằm trong fw_finance.commands. */
const actionHistoryByWs = new Map<string, StoredAction[]>();
interface StoredAction { record: AssistantActionRecord; undo: UndoSpec | null }

export function requiresStepUpAuth(toolName: string, args: Record<string, unknown>): boolean {
  const meta = TOOL_OPERATION_CATALOG[toolName];
  if (meta?.xFwStepUp) return true;
  if (Boolean(args.bulk) || Boolean(args.destructive)) return true;
  if (Array.isArray(args.items) && args.items.length > 1) return true;
  if (Array.isArray(args.eventIds) && args.eventIds.length > 1) return true;
  return false;
}

export function getToolMetadata(toolName: string): ToolOperationMetadata {
  return (
    TOOL_OPERATION_CATALOG[toolName] ?? {
      toolName,
      operationId: `assistant_${toolName}`,
      contractOperation: toolName,
      xFwRisk: 'medium',
      xFwUndoable: true,
      xFwStepUp: false,
      deepLink: '/ai',
    }
  );
}

export async function executeGatedToolRequest(params: {
  res: FastifyReply;
  workspaceId: string;
  workspaceVersion: number;
  toolName: string;
  args: Record<string, unknown>;
  idempotencyKey?: string;
  stepUpConfirmed?: boolean;
  nowIso: string;
  /** `undo`: bản chụp để hoàn tác (ai-action-undo.ts); không có thì thao tác không hiện nút Hoàn tác. Không trả về trình duyệt. */
  runTool: () => Promise<Record<string, unknown> & { undo?: UndoSpec | null }>;
  /** G16, FR-AGT-03: có tx thì khóa idempotency lưu bền trong fw_finance.commands (cùng transaction với lần ghi). */
  tx?: Tx;
  subjectId?: string;
}): Promise<Record<string, unknown> | ReturnType<FastifyReply['send']>> {
  const { res, workspaceId, workspaceVersion, toolName, args, nowIso, tx, subjectId } = params;
  const idemKey = (params.idempotencyKey ?? (typeof args.idempotencyKey === 'string' ? args.idempotencyKey : '')).trim().slice(0, 200);
  const cacheKey = idemKey ? `${workspaceId}:${idemKey}` : '';
  const durable = Boolean(cacheKey && tx && subjectId);
  if (durable) {
    // Giữ chỗ trước khi chạy: lần bấm thứ hai cùng khóa phải chờ dòng này commit, rồi nhận lại kết quả cũ.
    const reserved = await tx!.query(
      `INSERT INTO fw_finance.commands(subject_id, workspace_id, operation, key, digest, result_ref, expires_at)
       VALUES ($1, $2, 'aiToolExecute', $3, $4, 'pending', clock_timestamp() + interval '1 day') ON CONFLICT DO NOTHING`,
      [subjectId, workspaceId, idemKey, toolName],
    );
    if ((reserved.rowCount ?? 0) === 0) {
      const prior = await tx!.one(
        `SELECT digest, result FROM fw_finance.commands WHERE subject_id = $1 AND workspace_id = $2 AND operation = 'aiToolExecute' AND key = $3`,
        [subjectId, workspaceId, idemKey],
      );
      if (prior?.digest !== toolName) fail('IDEMPOTENCY_CONFLICT', 409);
      if (prior?.result) return { ...withoutUndo(prior.result), idempotentReplay: true };
      fail('IDEMPOTENCY_CONFLICT', 409);
    }
  } else if (cacheKey) {
    const existing = idempotencyResults.get(cacheKey);
    if (existing && Date.now() - existing.atMs < 86_400_000) {
      return { ...existing.payload, idempotentReplay: true };
    }
  }
  // Không ghi gì (đề xuất cũ, cần xác thực lại) thì bỏ chỗ đã giữ để người dùng thử lại được với cùng khóa.
  const release = async () => {
    if (durable) {
      await tx!.query(
        `DELETE FROM fw_finance.commands WHERE subject_id = $1 AND workspace_id = $2 AND operation = 'aiToolExecute' AND key = $3 AND result IS NULL`,
        [subjectId, workspaceId, idemKey],
      );
    }
  };

  const expectedVer = args.expectedWorkspaceVersion ?? args.workspaceVersion;
  if (expectedVer !== undefined && Number.isFinite(Number(expectedVer)) && Number(expectedVer) !== workspaceVersion) {
    await release();
    return res.code(409).send({
      executed: false,
      code: 'STALE_PROPOSAL',
      message: `Dữ liệu sổ đã đổi sang phiên bản v${workspaceVersion} (đề xuất tạo ở v${expectedVer}). Hãy tạo lại đề xuất mới trước khi lưu.`,
      expectedVersion: Number(expectedVer),
      currentVersion: workspaceVersion,
      diff: { stale: true, expectedVersion: Number(expectedVer), currentVersion: workspaceVersion },
    });
  }

  if (requiresStepUpAuth(toolName, args) && !params.stepUpConfirmed && !args.stepUpConfirmed) {
    await release();
    return res.code(403).send({
      executed: false,
      code: 'STEP_UP_REQUIRED',
      stepUpRequired: true,
      message: 'Thao tác rủi ro cao / hàng loạt yêu cầu xác thực lại trước khi thực thi.',
    });
  }

  const ran = await params.runTool();
  if (res.sent) {
    await release();
    return ran;
  }
  const { undo = null, ...result } = ran;
  const meta = getToolMetadata(toolName);
  const undoable = meta.xFwUndoable && undo !== null;
  const createdMs = Date.parse(nowIso) || Date.now();
  const actionRecord: AssistantActionRecord = {
    id: `act-${createdMs}-${Math.random().toString(36).slice(2, 7)}`,
    workspaceId,
    toolName,
    operationId: meta.operationId,
    title: String(args.description ?? args.title ?? meta.operationId).slice(0, 100),
    status: 'applied',
    idempotencyKey: idemKey || `auto-${createdMs}`,
    createdAtIso: new Date(createdMs).toISOString(),
    undoDeadlineIso: new Date(createdMs + 86_400_000).toISOString(),
    undoable,
    ...(undoable ? {} : { nonUndoableNotice: meta.nonUndoableNotice ?? 'Loại giao dịch này không hoàn tác tự động được. Bạn mở Giao dịch để chỉnh tay.' }),
    sourceEventId: typeof result.eventId === 'string' ? result.eventId : typeof result.id === 'string' ? result.id : undefined,
    deepLink: meta.deepLink,
    summary: String(result.message ?? `Đã thực thi ${toolName} (v${workspaceVersion}).`).slice(0, 220),
  };
  const out = { ...result, actionRecord, deepLink: meta.deepLink, undoable };
  if (durable) {
    await tx!.query(
      `UPDATE fw_finance.commands SET result = $4::jsonb, result_ref = 'done'
       WHERE subject_id = $1 AND workspace_id = $2 AND operation = 'aiToolExecute' AND key = $3`,
      [subjectId, workspaceId, idemKey, JSON.stringify({ ...out, undo })],
    );
  } else {
    actionHistoryByWs.set(workspaceId, [{ record: actionRecord, undo }, ...(actionHistoryByWs.get(workspaceId) ?? [])].slice(0, 100));
    if (cacheKey) idempotencyResults.set(cacheKey, { atMs: Date.now(), payload: out });
  }
  return out;
}

function withoutUndo(stored: Record<string, unknown>): Record<string, unknown> {
  const { undo: _undo, ...rest } = stored;
  return rest;
}

/** Lịch sử việc Trợ lý đã làm: đọc từ CSDL để còn nguyên sau khi máy chủ khởi động lại (lỗi B28). */
export async function listWorkspaceAssistantActions(tx: Tx, subjectId: string, workspaceId: string): Promise<AssistantActionRecord[]> {
  const rows = (await tx.query(
    `SELECT result->'actionRecord' AS record, COALESCE(jsonb_typeof(result->'undo'), 'null') <> 'null' AS can_undo FROM fw_finance.commands
     WHERE subject_id = $1 AND workspace_id = $2 AND operation = 'aiToolExecute' AND result ? 'actionRecord'
     ORDER BY result->'actionRecord'->>'createdAtIso' DESC LIMIT 100`,
    [subjectId, workspaceId],
  )).rows.map((r: any): AssistantActionRecord => r.record.undoable && !r.can_undo && r.record.status !== 'undone'
    // Khoản ghi trước khi có bản chụp để hoàn tác: không hiện nút chắc chắn báo lỗi.
    ? { ...r.record, undoable: false, nonUndoableNotice: 'Khoản này không hoàn tác tự động được. Bạn mở Giao dịch để sửa hoặc xóa.' }
    : r.record);
  return [...rows, ...(actionHistoryByWs.get(workspaceId) ?? []).map((a) => a.record)]
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)).slice(0, 100);
}

export function registerAiAgentGatewayRoutes(
  app: FastifyInstance,
  deps: {
    config: { profile: string; origin: string };
    pool: Pool;
    identity: { actor: (tx: Tx, env: any, http: FastifyRequest) => Promise<any> };
    authorizeWorkspace: (tx: Tx, actor: any, req: any) => Promise<any>;
    ownedWorkspaceIds: (tx: Tx, identityId: string) => Promise<string[]>;
    undo: (tx: Tx, actor: any, workspace: any, spec: UndoSpec) => Promise<string | null>;
  },
): void {
  const env = (mutate: boolean) => ({ mutate, actorRequired: true });
  const withWs = async <T>(http: FastifyRequest, wsInput: string | undefined, mutate: boolean, fn: (wId: string, now: number, ctx: { tx: Tx; actor: any; workspace: any }) => Promise<T>) => {
    if (deps.config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== deps.config.origin)) fail('FORBIDDEN', 403);
    return unitOfWork(deps.pool, async (tx) => {
      const actor = await deps.identity.actor(tx, env(mutate), http);
      const wsId = (wsInput ?? '').trim() || (await deps.ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await deps.authorizeWorkspace(tx, actor, { ...env(false), workspaceId: wsId });
      await tx.context(actor.identity.id, String(w.id));
      return fn(String(w.id), actor.now, { tx, actor, workspace: w });
    });
  };

  app.get('/v2/ai/tool-catalog', async () => ({
    contractBaseRevision: 'v2-t1-r5',
    pendingContractPromotion: 'v2-t1-r6 (Stage B)',
    tools: Object.values(TOOL_OPERATION_CATALOG),
  }));

  app.get('/v2/ai/actions', async (http) => {
    const q = (http.query ?? {}) as { workspaceId?: string };
    return withWs(http, q.workspaceId, false, async (wsId, _now, { tx, actor }) => ({
      workspaceId: wsId,
      actions: await listWorkspaceAssistantActions(tx, actor.identity.id, wsId),
    }));
  });

  app.post('/v2/ai/actions/:id/undo', async (http, res) => {
    const p = (http.params ?? {}) as { id?: string };
    const body = (http.body ?? {}) as { workspaceId?: string };
    return withWs(http, body.workspaceId, true, async (wsId, now, { tx, actor, workspace }) => {
      // Khóa dòng: hai lần bấm Hoàn tác cùng lúc chỉ ghi một bút toán đảo.
      const row = await tx.one(
        `SELECT key, result FROM fw_finance.commands
         WHERE subject_id = $1 AND workspace_id = $2 AND operation = 'aiToolExecute' AND result->'actionRecord'->>'id' = $3 FOR UPDATE`,
        [actor.identity.id, wsId, p.id ?? ''],
      );
      const stored: StoredAction | undefined = row
        ? { record: (row.result as any).actionRecord, undo: (row.result as any).undo ?? null }
        : (actionHistoryByWs.get(wsId) ?? []).find((a) => a.record.id === p.id);
      const item = stored?.record;
      if (!stored || !item) return res.code(404).send({ undone: false, code: 'ACTION_NOT_FOUND' });
      if (item.status === 'undone') return { undone: true, action: item };
      if (!item.undoable || !stored.undo) {
        return res.code(400).send({ undone: false, code: 'NOT_UNDOABLE', message: item.nonUndoableNotice ?? 'Thao tác này không hoàn tác tự động được. Bạn mở Giao dịch hoặc Kế hoạch để chỉnh tay.' });
      }
      if (now > Date.parse(item.undoDeadlineIso)) {
        return res.code(409).send({
          undone: false,
          code: 'UNDO_WINDOW_EXPIRED',
          message: 'Đã quá 24 giờ nên không hoàn tác một chạm được nữa. Bạn mở Giao dịch để xóa hoặc sửa khoản này.',
          deepLink: '/transactions',
        });
      }
      const reversalEventId = await deps.undo(tx, actor, workspace, stored.undo);
      item.status = 'undone';
      item.undoneAtIso = new Date(now).toISOString();
      if (reversalEventId) item.reversalEventId = reversalEventId;
      if (row) {
        await tx.query(
          `UPDATE fw_finance.commands SET result = jsonb_set(result, '{actionRecord}', $4::jsonb)
           WHERE subject_id = $1 AND workspace_id = $2 AND operation = 'aiToolExecute' AND key = $3`,
          [actor.identity.id, wsId, row.key, JSON.stringify(item)],
        );
      }
      return { undone: true, action: item, deepLink: item.deepLink };
    });
  });
}
