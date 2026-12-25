// Sổ nợ & quỹ nhóm (fw_commerce.debts_and_shared_funds). Trợ lý gọi khoản cho vay là 'lent', đi vay là 'borrowed';
// bảng lưu 'receivable' / 'payable'. Đổi tên ở một chỗ để lệnh ghi không lệch cột với bảng.
import { fail } from './errors.ts';
import { token } from './crypto.ts';
import type { Tx } from './uow.ts';

const KIND_IN: Record<string, string> = { lent: 'receivable', borrowed: 'payable', shared_fund: 'shared_fund' };
export const DEBT_KIND_LABEL: Record<string, string> = { receivable: 'Cho vay', payable: 'Đi vay', shared_fund: 'Quỹ nhóm' };

export async function listDebts(tx: Tx, workspaceId: string): Promise<any[]> {
  return (await tx.query(
    `SELECT id, kind, counterparty, title, amount_vnd, paid_vnd, due_date, status FROM fw_commerce.debts_and_shared_funds
     WHERE workspace_id = $1 AND status <> 'cancelled' ORDER BY updated_at DESC LIMIT 20`,
    [workspaceId],
  )).rows;
}

export async function saveDebt(tx: Tx, workspaceId: string, args: Record<string, unknown>, amountVnd: number | null, dueDate: string | null): Promise<Record<string, unknown>> {
  if (args.action === 'settle' && args.id) {
    const done = await tx.query(
      `UPDATE fw_commerce.debts_and_shared_funds SET status = 'settled', updated_at = clock_timestamp() WHERE workspace_id = $1 AND id = $2 AND status = 'open'`,
      [workspaceId, String(args.id)],
    );
    if (!done.rowCount) fail('NOT_FOUND', 404);
    return { settled: true, id: String(args.id) };
  }
  const counterparty = typeof args.counterparty === 'string' ? args.counterparty.trim().slice(0, 120) : '';
  if (!counterparty || !amountVnd) fail('NEED_INPUT', 400);
  const id = token(), kind = KIND_IN[String(args.kind)] ?? 'receivable';
  const title = String(args.note ?? '').trim().slice(0, 300) || `${DEBT_KIND_LABEL[kind]}: ${counterparty}`;
  await tx.query(
    `INSERT INTO fw_commerce.debts_and_shared_funds(workspace_id, id, kind, counterparty, title, amount_vnd, due_date, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'open')`,
    [workspaceId, id, kind, counterparty, title, amountVnd, dueDate],
  );
  return { id, kind, counterparty, title, amountVnd, dueDate, status: 'open' };
}
