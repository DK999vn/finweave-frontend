// Hoàn tác thật cho thao tác Trợ lý đã ghi (AGENTS.md luật 10, FR-AGT-03; lỗi B28, UAT 25/12/2026).
// Lúc ghi: chụp lại đủ thông tin để trả về như cũ. Lúc hoàn tác: ghi bút toán đảo hoặc trả lại bản cũ qua đúng các lệnh của sổ,
// không sửa hay xóa bút toán đã niêm phong. Thao tác nào không trả lại được thì không có bản chụp và nút Hoàn tác không hiện.
import type { Config } from './config.ts';
import type { Actor } from './identity.ts';
import type { Tx } from './uow.ts';
import { applyBusiness, facts } from './business.ts';
import { ApiError } from './errors.ts';
import { allVersions, executeConfirmedToolCall, mkEnv, type AiToolName } from './ai-function-calling.ts';

/** Phiên bản các đối tượng ngay sau khi Trợ lý ghi; khác đi nghĩa là người dùng đã sửa tiếp. */
type Versions = Record<string, number>;

export type UndoSpec =
  | { type: 'reverse'; eventId: string }
  | { type: 'restore'; family: string; amountVnd: number; description: string; category: string; versions: Versions }
  | { type: 'recreate'; args: Record<string, unknown> }
  | { type: 'budget'; month: string; previous: Record<string, unknown> | null; versions: Versions }
  | { type: 'plan' | 'goal'; id: string; previous: Record<string, unknown>; versions: Versions }
  | { type: 'archive_created'; goalId: string | null; planItemId: string | null }
  | { type: 'debt'; id: string; status: 'open' | 'cancelled' };

const REASON = 'Hoàn tác thao tác của Trợ lý';
const DELETED_BUDGET = [{ category: '__DELETED__', amount: '0' }];
/** Khoản đã đổi sau đó: hoàn tác tự động sẽ đè lên việc người dùng làm sau, nên dừng lại. */
const changedSince = (): never => {
  const error = new ApiError('ACTION_NOT_ALLOWED', 409);
  error.message = 'Khoản này đã được sửa hoặc xóa sau khi Trợ lý ghi nên không hoàn tác được. Bạn mở Giao dịch hoặc Kế hoạch để chỉnh tay.';
  throw error;
};

/** Chụp thông tin để hoàn tác. `before`: sổ ngay trước khi ghi; `result`: kết quả của `executeConfirmedToolCall`. */
export function captureUndo(toolName: string, args: Record<string, any>, before: any, result: any): UndoSpec | null {
  const versions: Versions = result?.data?.objectVersions ?? {};
  const event = () => (before?.events ?? []).find((e: any) => e.id === String(args.eventId ?? ''));
  if (toolName === 'add_transaction') return result?.eventId ? { type: 'reverse', eventId: String(result.eventId) } : null;
  if (toolName === 'update_transaction') {
    const e = event();
    return e ? { type: 'restore', family: e.family, amountVnd: Number(e.payload.amount.value), description: String(e.payload.description ?? ''), category: String(e.payload.category ?? ''), versions } : null;
  }
  if (toolName === 'delete_transaction') {
    const e = event(), p = e?.payload;
    if (!p) return null;
    if (p.posting !== 'posted') return { type: 'restore', family: e.family, amountVnd: Number(p.amount.value), description: String(p.description ?? ''), category: String(p.category ?? ''), versions };
    if (!['expense', 'income', 'transfer'].includes(p.kind)) return null;
    return { type: 'recreate', args: { kind: p.kind, accountId: p.accountId, toAccountId: p.toAccountId, amountVnd: Number(p.amount.value), date: p.date, description: p.description, category: p.category, reference: p.reference } };
  }
  if (toolName === 'create_budget' || toolName === 'delete_budget') {
    const id = Object.keys(versions).find((key) => key.startsWith('BUDGET_'));
    return id ? { type: 'budget', month: id.slice('BUDGET_'.length), previous: (before?.budgets ?? []).find((b: any) => b.id === id)?.payload ?? null, versions } : null;
  }
  if (toolName === 'update_plan_or_goal') {
    const type = args.targetType === 'plan' ? 'plan' : 'goal';
    const row = (before?.[type + 's'] ?? []).find((r: any) => r.id in versions);
    return row ? { type, id: row.id, previous: row.payload, versions } : null;
  }
  if (toolName === 'create_plan_and_aim') return result?.goalId || result?.planItemId ? { type: 'archive_created', goalId: result.goalId ?? null, planItemId: result.planItemId ?? null } : null;
  if (toolName === 'manage_debts_shared_funds') return result?.data?.id ? { type: 'debt', id: String(result.data.id), status: result.data.settled ? 'open' : 'cancelled' } : null;
  return null;
}

/** Ghi phần hoàn tác vào sổ. Trả về id bút toán vừa ghi (nếu có). */
export async function applyUndo(ctx: { tx: Tx; config: Config; actor: Actor; workspace: any; runtimeStateDir: string }, spec: UndoSpec): Promise<string | null> {
  const { tx, actor } = ctx;
  let w = ctx.workspace;
  const run = async (toolName: AiToolName, args: Record<string, unknown>): Promise<any> => {
    const result: any = await executeConfirmedToolCall({ ...ctx, workspace: w, toolName, args: { ...args, reason: REASON }, isUndo: true });
    w = { ...w, version: result.workspaceVersion ?? w.version + 1 };
    return result;
  };
  const unchanged = async (table: 'budgets' | 'plans' | 'goals', id: string, versions: Versions) => {
    if ((await facts(tx, w)).payload[table].find((r: any) => r.id === id)?.version !== versions[id]) changedSince();
  };
  const business = async (op: string, input: Record<string, unknown>) => {
    const f = (await facts(tx, w)).payload;
    const delivery = await applyBusiness(tx, actor, w, mkEnv(w.id, op, input, w.version, allVersions(f)));
    w = { ...w, version: delivery.version ?? w.version + 1 };
  };
  if (spec.type === 'reverse') {
    const current = (await facts(tx, w)).payload.events.find((e: any) => e.id === spec.eventId);
    if (!current || current.payload.posting !== 'posted') changedSince();
    return (await run('delete_transaction', { eventId: spec.eventId })).data?.affectedIds?.at(-1) ?? null;
  }
  if (spec.type === 'restore') {
    const current = (await facts(tx, w)).payload.events.find((e: any) => e.family === spec.family && e.payload.posting !== 'reversed' && !e.payload.reversalOf);
    if (!current || current.version !== spec.versions[current.id]) changedSince();
    if (current.payload.category !== spec.category) {
      await run('update_transaction', { eventId: current.id, category: spec.category });
    }
    if (Number(current.payload.amount.value) !== spec.amountVnd || current.payload.description !== spec.description) {
      await run('update_transaction', { eventId: current.id, amountVnd: spec.amountVnd, description: spec.description });
    }
    return current.id;
  }
  if (spec.type === 'recreate') return (await run('add_transaction', spec.args)).eventId ?? null;
  if (spec.type === 'budget') {
    await unchanged('budgets', `BUDGET_${spec.month}`, spec.versions);
    const f = (await facts(tx, w)).payload, current = (f.budgets ?? []).find((b: any) => b.payload?.month === spec.month);
    const open = (f.accounts ?? []).filter((a: any) => !a.payload?.archived).map((a: any) => a.id);
    const previous = spec.previous ?? { month: spec.month, accountIds: current?.payload?.accountIds ?? open, income: '0', reserve: '0', categories: DELETED_BUDGET };
    await business('saveMonthlyBudget', { ...previous, accountIds: ((previous.accountIds as string[]) ?? open).filter((id) => open.includes(id)) });
    return null;
  }
  if (spec.type === 'archive_created') {
    if (spec.planItemId) await business('archivePlanItem', { id: spec.planItemId, reason: REASON });
    if (spec.goalId) await business('archiveGoal', { id: spec.goalId, reason: REASON });
    return null;
  }
  if (spec.type !== 'debt') {
    await unchanged(spec.type === 'plan' ? 'plans' : 'goals', spec.id, spec.versions);
    await (spec.type === 'plan' ? business('updatePlanItem', { id: spec.id, item: spec.previous, reason: REASON }) : business('updateGoal', { id: spec.id, goal: spec.previous, reason: REASON }));
    return null;
  }
  const changed = await tx.query(`UPDATE fw_commerce.debts_and_shared_funds SET status = $3, updated_at = clock_timestamp() WHERE workspace_id = $1 AND id = $2 AND status = $4`, [w.id, spec.id, spec.status, spec.status === 'open' ? 'settled' : 'open']);
  if (!changed.rowCount) changedSince();
  return null;
}
